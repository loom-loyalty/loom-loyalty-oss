/**
 * `runMoment`: a live moment in a demo, run on cue by the presenter (brief S4, S5). It refuses when its
 * precondition no longer holds (already run, or the month rolled over) and then submits nothing;
 * otherwise it submits exactly its events, dated now, and says what changed in plain words.
 */

import { FAILED_EVENT_STATUSES, type Progress, type SeedApi } from "./api.js";
import { utcToday } from "./dates.js";
import {
  assertDemoOrganization,
  assertEventTypes,
  SeedRefusedError,
  settle,
  type SeedOptions,
} from "./engine.js";
import { customerExternalId } from "./plan.js";
import { realSleep, withRetry } from "./retry.js";
import { parseStory, type MomentReport, type Story } from "./story.js";

export interface MomentResult {
  /** One line per reported persona, like "Dana: +250 points, 1,500 / 2,000 to Gold". */
  lines: string[];
}

const number = (value: number) => value.toLocaleString("en-US");

export function describeChange(
  firstName: string,
  report: MomentReport,
  before: Progress,
  after: Progress
): string {
  const parts: string[] = [];
  if (before.balance !== undefined && after.balance !== undefined) {
    const delta = after.balance - before.balance;
    parts.push(`${delta >= 0 ? "+" : "-"}${number(Math.abs(delta))} ${report.unit}`);
  }
  if (after.target) {
    parts.push(
      `${number(after.target.current)} / ${number(after.target.goal)} to ${after.target.label}`
    );
  }
  return `${firstName}: ${parts.length > 0 ? parts.join(", ") : "no change"}`;
}

/** Whether any reported figure has not moved yet: points post a moment after target progress. */
const unchanged = (before: Progress, after: Progress): boolean =>
  (after.balance !== undefined && before.balance === after.balance) ||
  (after.target !== undefined && before.target?.current === after.target.current);

export async function runMoment(
  api: SeedApi,
  input: Story,
  name: string,
  options: SeedOptions & {
    now?: Date;
    /** How many more times to read a report line that has not moved yet, a second apart. */
    reportPolls?: number;
  } = {}
): Promise<MomentResult> {
  const story = parseStory(input);
  const sleep = options.sleep ?? realSleep;
  const moment = story.moments.find((candidate) => candidate.name === name);
  if (!moment) {
    throw new SeedRefusedError(
      `The story has no moment ${name}. Its moments: ${story.moments.map((m) => m.name).join(", ") || "none"}.`
    );
  }
  assertDemoOrganization(await withRetry(() => api.organization(), sleep));

  const record = await withRetry(() => api.readSeedRecord(story.story), sleep);
  if (!record)
    throw new SeedRefusedError(
      `Run treadle seed for ${story.story} before its moments. Nothing was sent.`
    );
  if (record.moments.includes(name)) {
    throw new SeedRefusedError(`Moment ${name} already ran in this demo. Nothing was sent.`);
  }
  const today = options.today ?? utcToday();
  if (moment.sameMonthAsAnchor && today.slice(0, 7) !== record.anchor.slice(0, 7)) {
    throw new SeedRefusedError(
      `Moment ${name} only works in the month the demo was seeded (${record.anchor.slice(0, 7)}); it is ${today.slice(0, 7)}. Nothing was sent.`
    );
  }

  await assertEventTypes(
    api,
    moment.events.map((event) => event.eventTypeCode),
    sleep
  );

  const customers = new Map<string, string>();
  for (const persona of new Set([...moment.events, ...moment.report].map((item) => item.persona))) {
    const id = await withRetry(
      () => api.findCustomer(customerExternalId(story.story, persona)),
      sleep
    );
    if (!id)
      throw new SeedRefusedError(
        `${persona} has not been seeded yet. Run treadle seed first. Nothing was sent.`
      );
    customers.set(persona, id);
  }

  const before = await Promise.all(
    moment.report.map((line) =>
      withRetry(() => api.progress(customers.get(line.persona)!, line), sleep)
    )
  );
  const now = (options.now ?? new Date()).toISOString();
  const warnings: string[] = [];
  for (const [i, event] of moment.events.entries()) {
    const sent = await withRetry(
      () =>
        api.submitEvent({
          customerId: customers.get(event.persona)!,
          key: `${story.story}:moment:${name}:${i + 1}`,
          eventTypeCode: event.eventTypeCode,
          eventDateTime: now,
          data: event.data,
        }),
      sleep
    );
    if (sent.eventId && !sent.duplicate) {
      const status = await settle(api, sent.eventId, sent.status, sleep, options.maxStatusPolls);
      if (FAILED_EVENT_STATUSES.has(status)) {
        warnings.push(
          `${event.eventTypeCode} for ${event.persona} ended ${status}: it changed nothing.`
        );
      }
    }
  }
  await withRetry(
    () => api.writeSeedRecord(story.story, { ...record, moments: [...record.moments, name] }),
    sleep
  );

  const lines: string[] = [];
  for (const [i, line] of moment.report.entries()) {
    // The platform posts points just after an event settles, so a first read can still miss them.
    // Read again for a few seconds until every reported figure has moved; one that never moves just waits.
    const read = () => withRetry(() => api.progress(customers.get(line.persona)!, line), sleep);
    let after = await read();
    for (
      let poll = 1;
      poll <= (options.reportPolls ?? 10) && unchanged(before[i]!, after);
      poll++
    ) {
      await sleep(1_000);
      after = await read();
    }
    const persona = story.personas.find((p) => p.key === line.persona)!;
    lines.push(describeChange(persona.firstName, line, before[i]!, after));
  }
  return { lines: [...lines, ...warnings] };
}
