/**
 * The seed engine's view of the Platform API (`SeedApi`), over plain fetch with the same bearer token
 * as plan and apply. Node-free: treadle and the dashboard's demo build Workflow both use it. Everything a seed needs to resume is read back
 * from the organization: customers by external id, events by their Idempotency-Key, and the story's
 * anchor date and moments run as `DEMO_SEED` metadata entries.
 */

import {
  SeedHttpError,
  type Progress,
  type SeedApi,
  type SeedOrganization,
  type SeedRecord,
  type SubmittedEvent,
} from "./api.js";
import type { DemoCheckApi } from "./check.js";
import type { MomentReport, Persona } from "./story.js";

export const SEED_METADATA_TYPE = "DEMO_SEED";

/** One record of a manifest install plan: what the install would do to it, and why. */
export interface ManifestPlanRecord {
  kind: string;
  code: string;
  /** CREATE, UPDATE, UNCHANGED, CONFLICT, BLOCKED... */
  action: string;
  reason?: string | null;
}

/** The answer to `POST /package-installations`: a plan (`dryRun`) or an apply. */
export interface ManifestInstallResult {
  dryRun: boolean;
  applied: boolean;
  conflicted: boolean;
  packages: Array<{ packageCode: string; records: ManifestPlanRecord[] }>;
}
const MOMENT_SEPARATOR = "--";

export interface PlatformSeedApiOptions {
  baseUrl: string;
  token: string;
  /** The organization to seed, when the credentials can see more than one. */
  organizationId?: string;
  /**
   * True when the sign-in itself was made into `organizationId` (treadle's browser sign-in with
   * --org). A raw token or key works in its own tenant whatever --org says, so without this a token
   * that sees several organizations is refused rather than trusted to be the one picked.
   */
  pinned?: boolean;
}

interface Envelope<T> {
  data?: T;
  /** A refusal's reason, from the problem detail. */
  message?: string;
  detail?: string;
}

/** " (the API's reason)" for an error line, or nothing when the API gave none. */
const reason = (message?: string): string => (message ? `: ${message}` : "");

type Page<T> = { content?: T[] } | T[];

const items = <T>(page: Page<T> | undefined): T[] =>
  Array.isArray(page) ? page : (page?.content ?? []);

const PAGE_SIZE = 100;
/** A ceiling on pages read, so an API that ignores paging can't loop forever. */
const MAX_PAGES = 100;

export class PlatformSeedApi implements SeedApi, DemoCheckApi {
  private readonly baseUrl: string;

  constructor(private readonly options: PlatformSeedApiOptions) {
    this.baseUrl = options.baseUrl.replace(/\/$/, "");
  }

  /**
   * Plans (`dryRun`) or applies a tenant manifest in the key's own environment: `POST
   * /package-installations` with the manifest inline. A conflicted plan comes back as a result with
   * `conflicted` set (the Platform answers it with 409 and the plan); any other refusal throws.
   */
  async installManifest(input: {
    code: string;
    manifest: unknown;
    dryRun: boolean;
  }): Promise<ManifestInstallResult> {
    const { status, data, message } = await this.call<ManifestInstallResult>(
      "POST",
      "/package-installations",
      input
    );
    if (status === 409 && data?.conflicted === true && Array.isArray(data.packages)) return data;
    if (status >= 400 || !data) {
      throw new SeedHttpError(
        `POST /package-installations answered ${status}${reason(message)}`,
        status
      );
    }
    return data;
  }

  /**
   * Deletes the API key this client calls with (`DELETE /clients/{id}`), found by the key's public
   * id (`llk_<keyId>`, the key without its secret). Answers `gone` when the key no longer
   * authenticates or its client was deleted meanwhile; throws when it can't find its own client or
   * on any other refusal. It never touches another client.
   */
  async revokeOwnKey(): Promise<"revoked" | "gone"> {
    const match = /^(llk_[^_]+)_.+$/.exec(this.options.token);
    if (!match) throw new SeedHttpError("The token is not an API key (llk_<id>_<secret>).");
    const clientId = match[1];
    let clients: Array<{ m2mClientId?: string; clientId?: string }>;
    try {
      clients = (await this.listAll<{ m2mClientId?: string; clientId?: string }>("/clients")) ?? [];
    } catch (error) {
      if (error instanceof SeedHttpError && error.status === 401) return "gone";
      throw error;
    }
    const own = clients.find((client) => client.clientId === clientId);
    // The key still authenticates, so a client it can't find is a lookup that missed, not a deletion.
    if (!own?.m2mClientId) throw new SeedHttpError("The key's own client is not in GET /clients.");
    const { status, message } = await this.call("DELETE", `/clients/${own.m2mClientId}`);
    if (status === 401 || status === 404) return "gone";
    if (status >= 400) {
      throw new SeedHttpError(`DELETE /clients answered ${status}${reason(message)}`, status);
    }
    return "revoked";
  }

  private async call<T>(
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {}
  ): Promise<{ status: number; data: T | undefined; message?: string }> {
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${this.options.token}`,
          "Content-Type": "application/json",
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (error) {
      // No answer at all: retryable, like a 5xx.
      throw new SeedHttpError(
        `Could not reach ${this.baseUrl}: ${error instanceof Error ? error.message : error}`
      );
    }
    const text = await response.text();
    let json: Envelope<T> | undefined;
    try {
      json = text ? (JSON.parse(text) as Envelope<T>) : undefined;
    } catch {
      json = undefined;
    }
    return {
      status: response.status,
      data: json?.data,
      message: response.ok ? undefined : (json?.message ?? json?.detail),
    };
  }

  private async expect<T>(method: string, path: string, body?: unknown): Promise<T | undefined> {
    const { status, data, message } = await this.call<T>(method, path, body);
    if (status >= 400) {
      throw new SeedHttpError(`${method} ${path} answered ${status}${reason(message)}`, status);
    }
    return data;
  }

  /** Every item of a paged list: reads pages of 100 until one comes back short. */
  private async listAll<T>(path: string, missing?: "empty-on-404"): Promise<T[] | null> {
    const all: T[] = [];
    for (let page = 0; page < MAX_PAGES; page++) {
      const separator = path.includes("?") ? "&" : "?";
      const url = `${path}${separator}page=${page}&size=${PAGE_SIZE}`;
      const { status, data, message } = await this.call<Page<T>>("GET", url);
      if (status === 404 && missing) return null;
      if (status >= 400) {
        throw new SeedHttpError(`GET ${path} answered ${status}${reason(message)}`, status);
      }
      const batch = items(data);
      all.push(...batch);
      // A plain array is the whole list; a page shorter than asked for is the last one.
      if (Array.isArray(data) || batch.length < PAGE_SIZE) return all;
    }
    return all;
  }

  async organization(): Promise<SeedOrganization> {
    type Listed = SeedOrganization & {
      organizationEnvironments?: Array<{ organizationEnvironmentId?: string }>;
    };
    const organizations = (await this.listAll<Listed>("/organizations")) ?? [];
    if (!this.options.pinned && organizations.length > 1) {
      // A token works in its own tenant: picking another organization from the list would seed the
      // token's organization while checking a different one.
      throw new SeedHttpError(
        `These credentials see ${organizations.length} organizations, and a token can't be pointed at one of them. ` +
          `Use the demo's build key, or leave out the token so treadle signs in to --org.`,
        403
      );
    }
    // --org names the demo by its id, its code, or one of its environments (what a sign-in pins).
    const wanted = this.options.organizationId;
    const match = wanted
      ? organizations.find(
          (organization) =>
            organization.organizationId === wanted ||
            organization.code === wanted ||
            (organization.organizationEnvironments ?? []).some(
              (environment) => environment.organizationEnvironmentId === wanted
            )
        )
      : organizations.length === 1
        ? organizations[0]
        : undefined;
    if (!match) {
      throw new SeedHttpError(
        wanted
          ? `These credentials can't see organization ${wanted}.`
          : `These credentials see ${organizations.length} organizations; pass --org with the demo's organization id or code.`,
        403
      );
    }
    return { organizationId: match.organizationId, code: match.code, tier: match.tier };
  }

  async readSeedRecord(story: string): Promise<SeedRecord | null> {
    const entries = await this.listAll<{ code: string; name: string }>(
      `/metadata/by-type/${SEED_METADATA_TYPE}`,
      "empty-on-404"
    );
    if (!entries) return null;
    const anchor = entries.find((entry) => entry.code === story);
    if (!anchor) return null;
    const prefix = `${story}${MOMENT_SEPARATOR}`;
    const moments = entries
      .filter((entry) => entry.code.startsWith(prefix))
      .map((entry) => entry.name);
    return { anchor: anchor.name, moments };
  }

  async writeSeedRecord(story: string, record: SeedRecord): Promise<void> {
    const type = await this.call("GET", `/metadata-types/by-code/${SEED_METADATA_TYPE}`);
    if (type.status === 404) {
      await this.expect("POST", "/metadata-types", {
        category: "METADATA",
        code: SEED_METADATA_TYPE,
        name: "Demo seed",
      });
    } else if (type.status >= 400) {
      throw new SeedHttpError(
        `Reading the ${SEED_METADATA_TYPE} type answered ${type.status}`,
        type.status
      );
    }
    const existing = await this.readSeedRecord(story);
    if (!existing) {
      await this.expect("POST", "/metadata", {
        typeCode: SEED_METADATA_TYPE,
        code: story,
        name: record.anchor,
      });
    }
    for (const moment of record.moments) {
      if (existing?.moments.includes(moment)) continue;
      await this.expect("POST", "/metadata", {
        typeCode: SEED_METADATA_TYPE,
        code: `${story}${MOMENT_SEPARATOR}${moment}`,
        name: moment,
      });
    }
  }

  async findCustomer(externalId: string): Promise<string | null> {
    const query = new URLSearchParams({ externalId, page: "0", size: "1" });
    const page = await this.expect<Page<{ customerId: string; externalId?: string }>>(
      "GET",
      `/customers?${query}`
    );
    // Only an exact match counts: a list that ignored the filter must never hand back someone else.
    const match = items(page).find((customer) => customer.externalId === externalId);
    return match?.customerId ?? null;
  }

  async createCustomer(input: { externalId: string; persona: Persona }): Promise<string> {
    const { persona } = input;
    const created = await this.expect<{ customerId: string }>("POST", "/customers", {
      externalId: input.externalId,
      identity: { firstName: persona.firstName, lastName: persona.lastName },
      ...(persona.attributes ? { properties: persona.attributes } : {}),
    });
    const customerId = created?.customerId;
    if (!customerId) throw new SeedHttpError("Creating a customer returned no customerId", 500);
    return customerId;
  }

  async ensureContacts(customerId: string, persona: Persona): Promise<void> {
    const emails = items(
      await this.expect<Page<{ emailAddress?: string }>>(
        "GET",
        `/customers/${customerId}/email-addresses`
      )
    );
    if (!emails.some((e) => e.emailAddress?.toLowerCase() === persona.email.toLowerCase())) {
      await this.expect("POST", `/customers/${customerId}/email-addresses`, {
        typeCode: "HOME",
        emailAddress: persona.email,
        status: "ACTIVE",
        primary: true,
      });
    }
    const phones = items(
      await this.expect<Page<{ number?: string }>>("GET", `/customers/${customerId}/phone-numbers`)
    );
    if (!phones.some((p) => p.number === persona.phone)) {
      await this.expect("POST", `/customers/${customerId}/phone-numbers`, {
        typeCode: "MOBILE",
        number: persona.phone,
        status: "ACTIVE",
        primary: true,
      });
    }
  }

  /** Whether the customer has the persona's email and phone (the demo check, C1). */
  async hasContacts(customerId: string, persona: Persona): Promise<boolean> {
    const emails = items(
      await this.expect<Page<{ emailAddress?: string }>>(
        "GET",
        `/customers/${customerId}/email-addresses`
      )
    );
    const phones = items(
      await this.expect<Page<{ number?: string }>>("GET", `/customers/${customerId}/phone-numbers`)
    );
    return (
      emails.some((e) => e.emailAddress?.toLowerCase() === persona.email.toLowerCase()) &&
      phones.some((p) => p.number === persona.phone)
    );
  }

  /**
   * The sum of a metric's values over a window (`GET /organization-metrics/by-code/{code}/data`),
   * or null when analytics can't be read, so the demo check reports it instead of failing the build.
   */
  async metricTotal(
    code: string,
    startDateTime: string,
    endDateTime: string
  ): Promise<number | null> {
    const query = new URLSearchParams({ startDateTime, endDateTime });
    const { status, data } = await this.call<{
      series?: Array<{ values?: Array<{ value?: number }> }>;
    }>("GET", `/organization-metrics/by-code/${encodeURIComponent(code)}/data?${query.toString()}`);
    if (status >= 400 || !data) return null;
    return (data.series ?? [])
      .flatMap((series) => series.values ?? [])
      .reduce((sum, point) => sum + (typeof point.value === "number" ? point.value : 0), 0);
  }

  async findEvent(
    customerId: string,
    eventTypeCode: string,
    eventDateTime: string
  ): Promise<SubmittedEvent | null> {
    const query = new URLSearchParams({
      eventTypeCode,
      eventStartDateTime: eventDateTime,
      eventEndDateTime: eventDateTime,
      page: "0",
      size: "20",
    });
    const events = items(
      await this.expect<Page<{ eventId?: string; eventDateTime?: string; status?: string }>>(
        "GET",
        `/CUSTOMER/${customerId}/events?${query}`
      )
    );
    const at = Date.parse(eventDateTime);
    const found = events.find((e) => e.eventId && Date.parse(e.eventDateTime ?? "") === at);
    return found
      ? { eventId: found.eventId!, status: found.status ?? "QUEUED", duplicate: false }
      : null;
  }

  async submitEvent(input: {
    customerId: string;
    key: string;
    eventTypeCode: string;
    eventDateTime: string;
    data: Record<string, unknown>;
  }): Promise<SubmittedEvent> {
    const query = new URLSearchParams({ entityType: "CUSTOMER", entityId: input.customerId });
    const { status, data, message } = await this.call<{ eventId?: string; status?: string }>(
      "POST",
      `/events?${query}`,
      { eventTypeCode: input.eventTypeCode, eventDateTime: input.eventDateTime, ...input.data },
      { "Idempotency-Key": input.key }
    );
    if (status === 409) return { eventId: null, status: "DUPLICATE", duplicate: true };
    if (status >= 400)
      throw new SeedHttpError(`Event ${input.key} answered ${status}${reason(message)}`, status);
    return {
      eventId: data?.eventId ?? null,
      status: data?.status ?? "PROCESSED",
      duplicate: false,
    };
  }

  async eventTypeExists(code: string): Promise<boolean> {
    const { status, message } = await this.call(
      "GET",
      `/event-type-configurations/by-code/${encodeURIComponent(code)}`
    );
    if (status === 404) return false;
    if (status >= 400) {
      throw new SeedHttpError(
        `Reading event type ${code} answered ${status}${reason(message)}`,
        status
      );
    }
    return true;
  }

  async eventStatus(eventId: string): Promise<string> {
    // An accepted event is recorded once a worker picks it up; until then its id reads as 404.
    // Still queued, then: the engine's poll limit stops a wait for one that never appears.
    const { status, data, message } = await this.call<{ status?: string }>(
      "GET",
      `/events/${eventId}`
    );
    if (status === 404) return "QUEUED";
    if (status >= 400) {
      throw new SeedHttpError(
        `GET /events/${eventId} answered ${status}${reason(message)}`,
        status
      );
    }
    return data?.status ?? "PROCESSED";
  }

  async progress(customerId: string, report: MomentReport): Promise<Progress> {
    const progress: Progress = {};
    if (report.currencyCode) {
      // A customer's points sit in its CUSTOMER_ASSET account: one account, balances by currency.
      // It is opened by the first points posted, so a member who never earned has none (404).
      type Account = { programLedgerBalances?: Record<string, { available?: number }> };
      const path = `/program-accounts/by-program-account-entity/CUSTOMER_ASSET/${customerId}?includeProgramLedgerBalances=true`;
      const { status, data: found, message } = await this.call<Account | Account[]>("GET", path);
      if (status >= 400 && status !== 404) {
        throw new SeedHttpError(`GET ${path} answered ${status}${reason(message)}`, status);
      }
      const accounts = Array.isArray(found) ? found : found ? [found] : [];
      progress.balance = accounts
        .flatMap((account) => Object.entries(account.programLedgerBalances ?? {}))
        .filter(([ledger]) => ledger === report.currencyCode)
        .reduce((sum, [, balance]) => sum + (balance.available ?? 0), 0);
    }
    if (report.targetCode) {
      type EntityTarget = {
        target?: { name?: string };
        cycles?: Array<{ currentCycleValue?: number; targetCycleValue?: number }>;
      };
      // A target the customer has not started yet reads as 404: no progress to show.
      const path = `/CUSTOMER/${customerId}/targets/by-code/${encodeURIComponent(report.targetCode)}`;
      const answer = await this.call<EntityTarget[]>("GET", path);
      if (answer.status >= 400 && answer.status !== 404) {
        throw new SeedHttpError(
          `GET ${path} answered ${answer.status}${reason(answer.message)}`,
          answer.status
        );
      }
      const targets = answer.status === 404 ? [] : (answer.data ?? []);
      const latest = targets[targets.length - 1];
      const cycle = latest?.cycles?.[latest.cycles.length - 1];
      if (latest && cycle) {
        progress.target = {
          current: cycle.currentCycleValue ?? 0,
          goal: cycle.targetCycleValue ?? 0,
          label: latest.target?.name ?? report.targetCode,
        };
      }
    }
    return progress;
  }
}
