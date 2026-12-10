/**
 * `runSeed`: brings a demo organization to the state its story declares, through the platform's
 * public API only (no database writes, no balance edits: every point comes from a rule, brief S1, I3).
 *
 * - Refuses any organization that is not a demo (DEMO tier and a `demo-` code) before any write (S6, I1).
 * - Refuses a story whose history is bunched up (S3) before any write.
 * - The anchor date is stored in the organization at the first seed and reused after (S8).
 * - Customers are found by external id and events sent with fixed keys, so any number of runs, from
 *   any machine, end in the same state (S2, S9, I4).
 * - Per persona, each event is sent only once the previous one has settled, in time order (S7);
 *   personas run in parallel.
 */

import {
  FAILED_EVENT_STATUSES,
  NO_RULES_EVENT_STATUS,
  PENDING_EVENT_STATUSES,
  SeedHttpError,
  type SeedApi,
  type SeedOrganization,
} from "./api.js";
import { utcToday } from "./dates.js";
import { planSeed, type PlannedPersona } from "./plan.js";
import { realSleep, withRetry, type Sleep } from "./retry.js";
import { checkSpread } from "./spread.js";
import { parseStory, type Story } from "./story.js";

export const DEMO_TIER = "DEMO";
export const DEMO_CODE_PREFIX = "demo-";
export const DEFAULT_CONCURRENCY = 4;

export class SeedRefusedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SeedRefusedError";
  }
}

export interface SeedOptions {
  /** Today's date, YYYY-MM-DD (UTC); the anchor of a first seed. */
  today?: string;
  sleep?: Sleep;
  concurrency?: number;
  /** Progress lines for a person watching. */
  log?: (line: string) => void;
  /** How many times to read a pending event before giving up. */
  maxStatusPolls?: number;
}

export interface SeedResult {
  anchor: string;
  customersCreated: number;
  customersFound: number;
  eventsSent: number;
  eventsAlreadySent: number;
  /** Keys of events that ended FAILED, SKIPPED, NO_CUSTOMER_ENTITY or CANCELLED. */
  eventsFailed: string[];
  /** Keys of events that ran but matched no rule. */
  eventsWithoutRules: string[];
}

/** Brief I1/S6: only a DEMO-tier organization with a demo- code is ever written to. */
/** A DEMO-tier organization whose code starts with demo-: the only kind demo tooling writes to (I1). */
export function isDemoOrganization(organization: SeedOrganization): boolean {
  return organization.tier === DEMO_TIER && organization.code.startsWith(DEMO_CODE_PREFIX);
}

export function assertDemoOrganization(organization: SeedOrganization): void {
  if (!isDemoOrganization(organization)) {
    throw new SeedRefusedError(
      `${organization.code} is not a demo organization (tier ${organization.tier}); seeding writes only to ` +
        `DEMO-tier organizations whose code starts with ${DEMO_CODE_PREFIX}. Nothing was written.`
    );
  }
}

/** Waits until an event leaves QUEUED/PROCESSING and returns its final status. */
export async function settle(
  api: SeedApi,
  eventId: string,
  status: string,
  sleep: Sleep,
  maxPolls = 120
): Promise<string> {
  let current = status;
  for (let poll = 0; PENDING_EVENT_STATUSES.has(current); poll++) {
    if (poll >= maxPolls)
      throw new Error(
        `Event ${eventId} is still ${current}; stopping so nothing is sent out of order.`
      );
    if (poll > 0) await sleep(Math.min(250 * poll, 2_000));
    current = await withRetry(() => api.eventStatus(eventId), sleep);
  }
  return current;
}

/**
 * Refuses a story that names an event type the organization lacks. The platform accepts such an
 * event and runs no rules on it, and its key is then spent, so seeding before `treadle apply`
 * would leave a demo with empty history that a rerun can't fill.
 */
export async function assertEventTypes(
  api: SeedApi,
  codes: Iterable<string>,
  sleep: Sleep
): Promise<void> {
  const missing: string[] = [];
  for (const code of [...new Set(codes)].sort()) {
    if (!(await withRetry(() => api.eventTypeExists(code), sleep))) missing.push(code);
  }
  if (missing.length > 0) {
    throw new SeedRefusedError(
      `The organization has no event type ${missing.join(", ")}. Run treadle apply with the archetype first. Nothing was written.`
    );
  }
}

/** Runs `work` over `items` with at most `limit` in flight; the first failure stops new work. */
export async function inPool<T>(
  items: T[],
  limit: number,
  work: (item: T) => Promise<void>
): Promise<void> {
  let next = 0;
  let failure: unknown;
  const worker = async () => {
    while (failure === undefined && next < items.length) {
      const item = items[next++]!;
      try {
        await work(item);
      } catch (error) {
        failure ??= error;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker));
  if (failure !== undefined) throw failure;
}

export async function runSeed(
  api: SeedApi,
  input: Story,
  options: SeedOptions = {}
): Promise<SeedResult> {
  const story = parseStory(input);
  const sleep = options.sleep ?? realSleep;
  const log = options.log ?? (() => {});

  assertDemoOrganization(await withRetry(() => api.organization(), sleep));
  await assertEventTypes(
    api,
    [
      ...story.events.map((event) => event.eventTypeCode),
      ...(story.moments ?? []).flatMap((moment) => moment.events.map((e) => e.eventTypeCode)),
    ],
    sleep
  );

  const existing = await withRetry(() => api.readSeedRecord(story.story), sleep);
  const anchor = existing?.anchor ?? options.today ?? utcToday();
  const plan = planSeed(story, anchor);
  const spread = checkSpread(plan);
  if (spread.length > 0) {
    throw new SeedRefusedError(
      `The story's history is not spread out enough. Nothing was written.\n  ${spread.join("\n  ")}`
    );
  }
  if (!existing) {
    await withRetry(() => api.writeSeedRecord(story.story, { anchor, moments: [] }), sleep);
    log(`Anchored ${story.story} at ${anchor}.`);
  }

  const result: SeedResult = {
    anchor,
    customersCreated: 0,
    customersFound: 0,
    eventsSent: 0,
    eventsAlreadySent: 0,
    eventsFailed: [],
    eventsWithoutRules: [],
  };

  await inPool(
    plan,
    options.concurrency ?? DEFAULT_CONCURRENCY,
    async (planned: PlannedPersona) => {
      let customerId = await withRetry(() => api.findCustomer(planned.externalId), sleep);
      if (customerId) {
        result.customersFound++;
      } else {
        customerId = await withRetry(
          () => api.createCustomer({ externalId: planned.externalId, persona: planned.persona }),
          sleep
        );
        result.customersCreated++;
      }
      const id = customerId;
      // Every run, not only on create: a run killed after the customer was made still fills them in.
      await withRetry(() => api.ensureContacts(id, planned.persona), sleep);
      for (const submission of planned.submissions) {
        let attempts = 0;
        let sent = await withRetry(() => {
          attempts++;
          return api.submitEvent({ customerId: id, ...submission });
        }, sleep);
        // A retry that hit a duplicate means the first try landed but its reply was lost; a duplicate
        // on the first try means an earlier run sent it. Either way find it and let it settle before
        // the next event (S7), and read how it ended, so a rerun never hides an earlier failure.
        const landedEarlier = sent.duplicate && attempts === 1;
        if (sent.duplicate) {
          const found = await withRetry(async () => {
            const event = await api.findEvent(
              id,
              submission.eventTypeCode,
              submission.eventDateTime
            );
            if (!event?.eventId) {
              // Retryable: the platform lists an event only once a worker has recorded it.
              throw new SeedHttpError(
                `Event ${submission.key} was accepted but can't be found yet; stopping ${planned.persona.firstName} so nothing is sent out of order. Run the seed again in a minute.`
              );
            }
            return event;
          }, sleep);
          sent = found;
        }
        if (!sent.eventId)
          throw new SeedHttpError(`Sending ${submission.key} returned no event id`, 500);
        if (landedEarlier) result.eventsAlreadySent++;
        else result.eventsSent++;
        const status = await settle(api, sent.eventId, sent.status, sleep, options.maxStatusPolls);
        if (FAILED_EVENT_STATUSES.has(status)) result.eventsFailed.push(submission.key);
        if (status === NO_RULES_EVENT_STATUS) result.eventsWithoutRules.push(submission.key);
      }
      log(`${planned.persona.firstName}: ${planned.submissions.length} events.`);
    }
  );
  return result;
}
