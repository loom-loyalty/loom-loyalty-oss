import { afterEach, describe, expect, it, vi } from "vitest";

import { SeedHttpError } from "./api.js";
import { PlatformSeedApi } from "./platform-api.js";

interface Call {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: unknown;
}

/** A fetch that answers from a list of (method path-prefix) routes and records each call. */
function fakeFetch(routes: Array<[string, number, unknown]>) {
  const calls: Call[] = [];
  const fn = vi.fn(async (url: string, init: RequestInit) => {
    const method = init.method ?? "GET";
    const path = url.replace("https://api.example.com", "");
    calls.push({
      method,
      url: path,
      headers: init.headers as Record<string, string>,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    });
    const route = routes.find(([key]) => `${method} ${path}`.startsWith(key));
    if (!route) return new Response("not found", { status: 404 });
    const [, status, data] = route;
    return new Response(JSON.stringify({ success: status < 400, data }), { status });
  });
  vi.stubGlobal("fetch", fn);
  return calls;
}

const api = () =>
  new PlatformSeedApi({ baseUrl: "https://api.example.com", token: "llk_key_secret" });

afterEach(() => vi.unstubAllGlobals());

describe("PlatformSeedApi", () => {
  it("reads no account yet (a member who never earned) as a zero balance", async () => {
    fakeFetch([]);
    await expect(
      api().progress("cust_2", { persona: "casey", currencyCode: "partner-points", unit: "points" })
    ).resolves.toEqual({ balance: 0 });
  });

  it("reads an event type as missing when its configuration is not found", async () => {
    fakeFetch([["GET /event-type-configurations/by-code/plan.sold", 200, { code: "plan.sold" }]]);
    await expect(api().eventTypeExists("plan.sold")).resolves.toBe(true);
    await expect(api().eventTypeExists("no.such")).resolves.toBe(false);
  });

  it("reads a moment's progress from the customer's asset account and its target", async () => {
    const calls = fakeFetch([
      [
        "GET /program-accounts/by-program-account-entity/CUSTOMER_ASSET/cust_1",
        200,
        {
          programAccountType: "CUSTOMER_ASSET",
          programLedgerBalances: {
            "partner-points": { available: 34860 },
            "plans-sold": { available: 14 },
          },
        },
      ],
      [
        "GET /CUSTOMER/cust_1/targets/by-code/partner-gold-target",
        200,
        [
          {
            target: { name: "Gold Partner Target" },
            cycles: [{ currentCycleValue: 14, targetCycleValue: 15 }],
          },
        ],
      ],
    ]);
    await expect(
      api().progress("cust_1", {
        persona: "avery",
        currencyCode: "partner-points",
        unit: "points",
        targetCode: "partner-gold-target",
      })
    ).resolves.toEqual({
      balance: 34860,
      target: { current: 14, goal: 15, label: "Gold Partner Target" },
    });
    expect(calls.map((c) => c.url)).toEqual([
      "/program-accounts/by-program-account-entity/CUSTOMER_ASSET/cust_1?includeProgramLedgerBalances=true",
      "/CUSTOMER/cust_1/targets/by-code/partner-gold-target",
    ]);
  });

  it("reads an accepted event that is not recorded yet (404) as still queued", async () => {
    fakeFetch([]);
    await expect(api().eventStatus("evt_1")).resolves.toBe("QUEUED");
  });

  it("says why the API refused an event, so the presenter can fix the story", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ status: 400, message: "eventData.description: must not be blank" }),
            { status: 400 }
          )
      )
    );
    await expect(
      api().submitEvent({
        customerId: "cust_1",
        key: "b2b2c:elena:1",
        eventTypeCode: "membership.joined",
        eventDateTime: "2026-09-29T12:00:00.000Z",
        data: {},
      })
    ).rejects.toThrow("Event b2b2c:elena:1 answered 400: eventData.description: must not be blank");
  });

  it("submits an event for the customer with the key as Idempotency-Key, and its date", async () => {
    const calls = fakeFetch([["POST /events", 200, { eventId: "evt_1", status: "QUEUED" }]]);
    const sent = await api().submitEvent({
      customerId: "cus_1",
      key: "story:dana:1",
      eventTypeCode: "purchase",
      eventDateTime: "2026-10-24T12:00:00.000Z",
      data: { amount: 10 },
    });
    expect(sent).toEqual({ eventId: "evt_1", status: "QUEUED", duplicate: false });
    expect(calls[0]!.url).toBe("/events?entityType=CUSTOMER&entityId=cus_1");
    expect(calls[0]!.headers["Idempotency-Key"]).toBe("story:dana:1");
    expect(calls[0]!.body).toEqual({
      eventTypeCode: "purchase",
      eventDateTime: "2026-10-24T12:00:00.000Z",
      amount: 10,
    });
  });

  it("reads a 409 as already sent, and a 429 as a retryable error", async () => {
    fakeFetch([["POST /events", 409, null]]);
    const duplicate = await api().submitEvent({
      customerId: "c",
      key: "k",
      eventTypeCode: "t",
      eventDateTime: "2026-01-01T00:00:00.000Z",
      data: {},
    });
    expect(duplicate.duplicate).toBe(true);

    fakeFetch([["GET /events/evt_1", 429, null]]);
    await expect(api().eventStatus("evt_1")).rejects.toMatchObject({ status: 429 });
    await expect(api().eventStatus("evt_1")).rejects.toBeInstanceOf(SeedHttpError);
  });

  const dana = {
    key: "dana",
    firstName: "Dana",
    lastName: "Advisor",
    email: "dana@example.com",
    phone: "+15555550101",
  };

  it("finds a customer by external id, and creates only the customer", async () => {
    const calls = fakeFetch([
      [
        "GET /customers?externalId=story%3Adana",
        200,
        { content: [{ customerId: "cus_other", externalId: "else" }] },
      ],
      ["POST /customers", 200, { customerId: "cus_9" }],
    ]);
    expect(await api().findCustomer("story:dana")).toBeNull();
    expect(await api().createCustomer({ externalId: "story:dana", persona: dana })).toBe("cus_9");
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      "GET /customers?externalId=story%3Adana&page=0&size=1",
      "POST /customers",
    ]);
    expect(calls[1]!.body).toMatchObject({
      externalId: "story:dana",
      identity: { firstName: "Dana", lastName: "Advisor" },
    });
  });

  it("adds only the contacts a customer lacks", async () => {
    const calls = fakeFetch([
      ["GET /customers/cus_9/email-addresses", 200, [{ emailAddress: "dana@example.com" }]],
      ["GET /customers/cus_9/phone-numbers", 200, []],
      ["POST /customers/cus_9/phone-numbers", 200, {}],
    ]);
    await api().ensureContacts("cus_9", dana);
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      "GET /customers/cus_9/email-addresses",
      "GET /customers/cus_9/phone-numbers",
      "POST /customers/cus_9/phone-numbers",
    ]);
    expect(calls[2]!.body).toMatchObject({ typeCode: "MOBILE", number: "+15555550101" });
  });

  it("finds a customer's event by type and time, for a send whose reply was lost", async () => {
    const calls = fakeFetch([
      [
        "GET /CUSTOMER/cus_9/events",
        200,
        {
          content: [{ eventId: "evt_7", eventDateTime: "2026-12-04T10:00:00Z", status: "QUEUED" }],
        },
      ],
    ]);
    await expect(
      api().findEvent("cus_9", "plan.updated", "2026-12-04T10:00:00.000Z")
    ).resolves.toEqual({ eventId: "evt_7", status: "QUEUED", duplicate: false });
    expect(calls[0]!.url).toContain("eventTypeCode=plan.updated");
  });

  it("picks the organization named by --org: its id, its code or one of its environments", async () => {
    const org = (id: string, code: string, env: string) => ({
      organizationId: id,
      code,
      tier: "DEMO",
      organizationEnvironments: [{ organizationEnvironmentId: env }],
    });
    fakeFetch([
      [
        "GET /organizations",
        200,
        [org("org_1", "demo-a", "env_1"), org("org_2", "demo-b", "env_2")],
      ],
    ]);
    for (const wanted of ["org_2", "demo-b", "env_2"]) {
      const picked = await new PlatformSeedApi({
        baseUrl: "https://api.example.com",
        token: "t",
        organizationId: wanted,
        pinned: true,
      }).organization();
      expect(picked.organizationId).toBe("org_2");
    }
  });

  it("refuses a raw token that sees several organizations: --org can't move a token to another one", async () => {
    const org = (id: string, code: string) => ({ organizationId: id, code, tier: "DEMO" });
    fakeFetch([["GET /organizations", 200, [org("org_1", "demo-a"), org("org_2", "demo-b")]]]);
    const picked = new PlatformSeedApi({
      baseUrl: "https://api.example.com",
      token: "platform_admin_token",
      organizationId: "demo-b",
    }).organization();
    await expect(picked).rejects.toThrow(/build key/);
  });

  it("finds --org on a later page of organizations", async () => {
    const many = Array.from({ length: 100 }, (_, i) => ({
      organizationId: `org_${i}`,
      code: `c-${i}`,
      tier: "TURNKEY",
    }));
    fakeFetch([
      ["GET /organizations?page=0&size=100", 200, { content: many }],
      [
        "GET /organizations?page=1&size=100",
        200,
        { content: [{ organizationId: "org_demo", code: "demo-late", tier: "DEMO" }] },
      ],
    ]);
    const picked = await new PlatformSeedApi({
      baseUrl: "https://api.example.com",
      token: "t",
      organizationId: "demo-late",
      pinned: true,
    }).organization();
    expect(picked.organizationId).toBe("org_demo");
  });

  it("reads the anchor and moments from every page of DEMO_SEED entries", async () => {
    const filler = Array.from({ length: 100 }, (_, i) => ({ code: `other-${i}`, name: "x" }));
    fakeFetch([
      ["GET /metadata/by-type/DEMO_SEED?page=0&size=100", 200, { content: filler }],
      [
        "GET /metadata/by-type/DEMO_SEED?page=1&size=100",
        200,
        {
          content: [
            { code: "story", name: "2026-12-08" },
            { code: "story--late-moment", name: "late-moment" },
          ],
        },
      ],
    ]);
    expect(await api().readSeedRecord("story")).toEqual({
      anchor: "2026-12-08",
      moments: ["late-moment"],
    });
  });

  it("reads a target the customer has not started yet as no progress", async () => {
    fakeFetch([]);
    await expect(
      api().progress("cust_2", {
        persona: "casey",
        unit: "points",
        targetCode: "partner-gold-target",
      })
    ).resolves.toEqual({});
  });

  it("keeps the anchor and the moments run as DEMO_SEED metadata entries", async () => {
    const calls = fakeFetch([
      ["GET /metadata-types/by-code/DEMO_SEED", 404, null],
      ["POST /metadata-types", 200, {}],
      ["POST /metadata", 200, {}],
      [
        "GET /metadata/by-type/DEMO_SEED",
        200,
        [
          { code: "story", name: "2026-12-08" },
          { code: "story--dana-plan-completed", name: "dana-plan-completed" },
          { code: "other", name: "2026-11-01" },
        ],
      ],
    ]);
    expect(await api().readSeedRecord("story")).toEqual({
      anchor: "2026-12-08",
      moments: ["dana-plan-completed"],
    });
    await api().writeSeedRecord("story", {
      anchor: "2026-12-08",
      moments: ["dana-plan-completed", "next"],
    });
    const posts = calls.filter((c) => c.method === "POST").map((c) => [c.url, c.body]);
    expect(posts).toEqual([
      ["/metadata-types", { category: "METADATA", code: "DEMO_SEED", name: "Demo seed" }],
      ["/metadata", { typeCode: "DEMO_SEED", code: "story--next", name: "next" }],
    ]);
  });
});

describe("PlatformSeedApi.installManifest", () => {
  const plan = (conflicted: boolean, applied = false) => ({
    dryRun: !applied,
    applied,
    conflicted,
    packages: [
      { packageCode: "b2b2c", records: [{ kind: "TIER", code: "gold", action: "CREATE" }] },
    ],
  });

  it("sends the manifest inline and returns the plan", async () => {
    const calls = fakeFetch([["POST /package-installations", 200, plan(false)]]);
    const result = await api().installManifest({
      code: "b2b2c",
      manifest: { code: "b2b2c" },
      dryRun: true,
    });
    expect(result.packages[0]!.records[0]!.action).toBe("CREATE");
    expect(calls[0]!.body).toEqual({ code: "b2b2c", manifest: { code: "b2b2c" }, dryRun: true });
  });

  it("returns a conflicted plan (409 with the plan) instead of throwing", async () => {
    fakeFetch([["POST /package-installations", 409, plan(true)]]);
    const result = await api().installManifest({ code: "b2b2c", manifest: {}, dryRun: true });
    expect(result.conflicted).toBe(true);
  });

  it("throws on any other refusal, with the status", async () => {
    fakeFetch([["POST /package-installations", 403, null]]);
    await expect(
      api().installManifest({ code: "b2b2c", manifest: {}, dryRun: false })
    ).rejects.toMatchObject({ status: 403 });
  });
});

describe("PlatformSeedApi demo check reads", () => {
  const persona = {
    key: "ana",
    firstName: "Ana",
    lastName: "Diaz",
    email: "ana@example.com",
    phone: "+15555550101",
  };

  it("has contacts only when both the email and the phone are on the customer", async () => {
    fakeFetch([
      ["GET /customers/c1/email-addresses", 200, [{ emailAddress: "ANA@example.com" }]],
      ["GET /customers/c1/phone-numbers", 200, []],
    ]);
    expect(await api().hasContacts("c1", persona)).toBe(false);
    vi.unstubAllGlobals();
    fakeFetch([
      ["GET /customers/c1/email-addresses", 200, [{ emailAddress: "ANA@example.com" }]],
      ["GET /customers/c1/phone-numbers", 200, [{ number: "+15555550101" }]],
    ]);
    expect(await api().hasContacts("c1", persona)).toBe(true);
  });

  it("sums a metric's series, and reads a refusal as null rather than throwing", async () => {
    const calls = fakeFetch([
      [
        "GET /organization-metrics/by-code/customer.created.total/data",
        200,
        { code: "customer.created.total", series: [{ values: [{ value: 3 }, { value: 9 }] }] },
      ],
    ]);
    expect(
      await api().metricTotal(
        "customer.created.total",
        "2026-10-01T00:00:00Z",
        "2026-12-01T00:00:00Z"
      )
    ).toBe(12);
    expect(calls[0]!.url).toContain("startDateTime=2026-10-01T00%3A00%3A00Z");
    vi.unstubAllGlobals();
    fakeFetch([]);
    expect(await api().metricTotal("customer.created.total", "a", "b")).toBeNull();
  });
  describe("revokeOwnKey (api#3437)", () => {
    const own = (over: Record<string, unknown> = {}) => ({
      m2mClientId: "m2m-own",
      clientId: "llk_key",
      ...over,
    });

    it("finds its own client by the key's public id and deletes it", async () => {
      const calls = fakeFetch([
        [
          "GET /clients",
          200,
          { content: [own({ m2mClientId: "m2m-other", clientId: "llk_other" }), own()] },
        ],
        ["DELETE /clients/m2m-own", 200, null],
      ]);
      await expect(api().revokeOwnKey()).resolves.toBe("revoked");
      expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
        "GET /clients?page=0&size=100",
        "DELETE /clients/m2m-own",
      ]);
    });

    it("never deletes another client, and throws when it can't find its own", async () => {
      const calls = fakeFetch([
        [
          "GET /clients",
          200,
          { content: [own({ m2mClientId: "m2m-other", clientId: "llk_other" })] },
        ],
      ]);
      await expect(api().revokeOwnKey()).rejects.toThrow(/own client/);
      expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    });

    it("reads a key that no longer authenticates, or a client already deleted, as gone", async () => {
      fakeFetch([["GET /clients", 401, null]]);
      await expect(api().revokeOwnKey()).resolves.toBe("gone");
      fakeFetch([
        ["GET /clients", 200, { content: [own()] }],
        ["DELETE /clients/m2m-own", 404, null],
      ]);
      await expect(api().revokeOwnKey()).resolves.toBe("gone");
    });

    it("throws on any other refusal, without the key's secret in the message", async () => {
      fakeFetch([
        ["GET /clients", 200, { content: [own()] }],
        ["DELETE /clients/m2m-own", 403, null],
      ]);
      const error = await api()
        .revokeOwnKey()
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(SeedHttpError);
      expect(String((error as Error).message)).not.toContain("secret");
    });

    it("refuses a token that isn't an API key, before calling the Platform", async () => {
      const calls = fakeFetch([]);
      const bearer = new PlatformSeedApi({ baseUrl: "https://api.example.com", token: "eyJ.jwt" });
      await expect(bearer.revokeOwnKey()).rejects.toThrow(/not an API key/);
      expect(calls).toHaveLength(0);
    });
  });
});
