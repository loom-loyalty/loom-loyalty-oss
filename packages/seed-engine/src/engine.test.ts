import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { runSeed, SeedRefusedError } from "./engine.js";
import { FakeSeedApi } from "./test-support/fake-api.js";
import { sampleStory } from "./test-support/story-fixture.js";

const fast = { today: "2026-12-08", sleep: async () => {} };

describe("runSeed", () => {
  it("S1: creates each persona and sends every event, dated from the anchor", async () => {
    const api = new FakeSeedApi();
    const result = await runSeed(api, sampleStory(), fast);
    expect(result).toMatchObject({ customersCreated: 2, eventsSent: 12, eventsAlreadySent: 0 });
    expect([...api.customers.keys()].sort()).toEqual(["sample:dana", "sample:maria"]);
    expect(
      api.events.map((e) => e.eventDateTime).every((t) => t < "2026-12-08T12:00:00.000Z")
    ).toBe(true);
  });

  it("S2: a second run writes nothing", async () => {
    const api = new FakeSeedApi();
    await runSeed(api, sampleStory(), fast);
    const writes = api.writes;
    const again = await runSeed(api, sampleStory(), fast);
    expect(api.writes).toBe(writes);
    expect(again).toMatchObject({ customersCreated: 0, customersFound: 2, eventsSent: 0 });
  });

  it("S6: refuses an organization that is not a demo before any write", async () => {
    for (const [tier, code] of [
      ["TURNKEY", "demo-sample"],
      ["DEMO", "sample"],
    ] as const) {
      const api = new FakeSeedApi();
      api.tier = tier;
      api.code = code;
      await expect(runSeed(api, sampleStory(), fast)).rejects.toBeInstanceOf(SeedRefusedError);
      expect(api.writes).toBe(0);
    }
  });

  it("refuses, before any write, a story whose event types the organization lacks (apply first)", async () => {
    const api = new FakeSeedApi();
    api.eventTypes = new Set(["refund"]);
    const refused = runSeed(api, sampleStory(), fast);
    await expect(refused).rejects.toBeInstanceOf(SeedRefusedError);
    await expect(runSeed(api, sampleStory(), fast)).rejects.toThrow(/treadle apply/);
    expect(api.writes).toBe(0);
  });

  it("S7: sends a persona's next event only once the previous one has settled", async () => {
    const api = new FakeSeedApi();
    await runSeed(api, sampleStory(), fast);
    expect(api.unsettledSends).toEqual([]);
    for (const customer of new Set(api.events.map((e) => e.customerId))) {
      const times = api.events.filter((e) => e.customerId === customer).map((e) => e.eventDateTime);
      expect([...times].sort()).toEqual(times);
    }
  });

  it("S8: the anchor stored at the first seed is reused the next day", async () => {
    const api = new FakeSeedApi();
    await runSeed(api, sampleStory(), fast);
    expect(api.record?.anchor).toBe("2026-12-08");
    const result = await runSeed(api, sampleStory(), { ...fast, today: "2026-12-09" });
    expect(result.anchor).toBe("2026-12-08");
    expect(result.eventsSent).toBe(0);
  });

  it("S9: a run killed partway is finished by a fresh run that sends only the rest", async () => {
    const api = new FakeSeedApi();
    api.crashOnCustomer = 2;
    await expect(runSeed(api, sampleStory(), { ...fast, concurrency: 1 })).rejects.toThrow(
      /process killed/
    );
    const sentBefore = api.events.length;
    expect(sentBefore).toBeGreaterThan(0);
    api.crashOnCustomer = null;
    const result = await runSeed(api, sampleStory(), fast);
    expect(result.eventsSent).toBe(12 - sentBefore);
    expect(api.events).toHaveLength(12);
  });

  it("S10: backs off on 429 and finishes with the declared state", async () => {
    const api = new FakeSeedApi();
    api.throttle = 3;
    const delays: number[] = [];
    const result = await runSeed(api, sampleStory(), {
      ...fast,
      sleep: async (ms) => void delays.push(ms),
    });
    expect(delays.length).toBe(3);
    expect(result.eventsSent).toBe(12);
  });

  it("S3: refuses a story whose history is bunched up, before any write", async () => {
    const api = new FakeSeedApi();
    const story = sampleStory();
    story.events = story.events.map((event) => ({ ...event, at: "-2d" }));
    await expect(runSeed(api, story, fast)).rejects.toThrow(/weeks|10%/);
    expect(api.writes).toBe(0);
  });

  it("S1/S9: a run that dies after creating a customer still gives it its contacts on the next run", async () => {
    const api = new FakeSeedApi();
    api.contactsFailOnce = true;
    await expect(runSeed(api, sampleStory(), fast)).rejects.toThrow();
    await runSeed(api, sampleStory(), fast);
    const story = sampleStory();
    for (const persona of story.personas) {
      const id = api.customers.get(`${story.story}:${persona.key}`)!;
      expect(api.contacts.get(id)).toEqual({ email: persona.email, phone: persona.phone });
    }
  });

  it("counts an event the platform skipped as failed, and one no rule matched as unmatched", async () => {
    const api = new FakeSeedApi();
    const story = sampleStory();
    api.finalStatus = (key) =>
      key.endsWith(":1") ? "SKIPPED" : key.endsWith(":2") ? "NO_EVENT_RULES" : "PROCESSED";
    const result = await runSeed(api, story, fast);
    expect(result.eventsFailed.every((key) => key.endsWith(":1"))).toBe(true);
    expect(result.eventsFailed.length).toBeGreaterThan(0);
    expect(result.eventsWithoutRules.every((key) => key.endsWith(":2"))).toBe(true);
    expect(result.eventsWithoutRules.length).toBeGreaterThan(0);
  });

  it("S7: a send whose reply was lost (retried into a duplicate) still settles before the next", async () => {
    const api = new FakeSeedApi();
    api.loseReplyFor = new Set(["sample:dana:1"]);
    await runSeed(api, sampleStory(), fast);
    expect(api.unsettledSends).toEqual([]);
  });

  it("S7/S9: a rerun after a run killed before an event settled waits for it before the next", async () => {
    const api = new FakeSeedApi();
    await runSeed(api, sampleStory(), { ...fast, concurrency: 1 });
    // As if the run was killed right after Dana's first event landed: it is still queued, the rest unsent.
    const dana = api.events.find((e) => e.key === "sample:dana:1")!;
    const unsent = api.events.filter((e) => e.customerId === dana.customerId && e !== dana);
    for (const e of unsent) api.events.splice(api.events.indexOf(e), 1);
    dana.status = "QUEUED";
    const result = await runSeed(api, sampleStory(), fast);
    expect(api.unsettledSends).toEqual([]);
    expect(result.eventsSent).toBe(unsent.length);
  });

  it("a rerun reports an earlier event that failed, instead of counting it as sent", async () => {
    const api = new FakeSeedApi();
    api.finalStatus = (key) => (key === "sample:dana:2" ? "SKIPPED" : "PROCESSED");
    const first = await runSeed(api, sampleStory(), fast);
    expect(first.eventsFailed).toEqual(["sample:dana:2"]);
    const again = await runSeed(api, sampleStory(), fast);
    expect(again.eventsFailed).toEqual(["sample:dana:2"]);
    expect(again.eventsAlreadySent).toBe(12);
  });

  it("stops a persona, rather than send its next event, when a duplicate can't be found yet", async () => {
    const api = new FakeSeedApi();
    await runSeed(api, sampleStory(), { ...fast, concurrency: 1 });
    const dana = api.events.find((e) => e.key === "sample:dana:1")!;
    const unsent = api.events.filter((e) => e.customerId === dana.customerId && e !== dana);
    for (const e of unsent) api.events.splice(api.events.indexOf(e), 1);
    api.unrecorded.add(dana.key);
    await expect(runSeed(api, sampleStory(), fast)).rejects.toThrow(/sample:dana:1/);
    expect(api.events.filter((e) => e.customerId === dana.customerId)).toHaveLength(1);
  });

  it("I1: writes only to a DEMO-tier organization whose code starts with demo-", async () => {
    const tiers = fc.constantFrom(
      "DEMO",
      "TURNKEY",
      "TEST",
      "BASE",
      "FREE",
      "ENTERPRISE_L1",
      "demo"
    );
    const codes = fc.oneof(
      fc.constantFrom("demo-acme", "demo-", "acme", "DEMO-acme", "xdemo-acme"),
      fc.string()
    );
    await fc.assert(
      fc.asyncProperty(tiers, codes, async (tier, code) => {
        const api = new FakeSeedApi();
        api.tier = tier;
        api.code = code;
        const allowed = tier === "DEMO" && code.startsWith("demo-");
        const run = runSeed(api, sampleStory(), fast);
        if (allowed) await run;
        else await expect(run).rejects.toBeInstanceOf(SeedRefusedError);
        expect(api.writes > 0).toBe(allowed);
      })
    );
  });
});
