/**
 * Brief S3: a demo's history must look lived-in, not bulk-loaded: it spans at least 8 distinct weeks,
 * and no single day holds more than 10% of it. Checked before anything is written.
 */

import type { PlannedPersona } from "./plan.js";

export const MIN_WEEKS = 8;
export const MAX_DAY_SHARE = 0.1;

/** The ISO week a UTC timestamp falls in, like 2026-W49. */
function isoWeek(iso: string): string {
  const date = new Date(iso.slice(0, 10) + "T00:00:00.000Z");
  const day = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - day + 3);
  const firstThursday = new Date(Date.UTC(date.getUTCFullYear(), 0, 4));
  const week =
    1 +
    Math.round(
      ((date.getTime() - firstThursday.getTime()) / 86_400_000 -
        3 +
        ((firstThursday.getUTCDay() + 6) % 7)) /
        7
    );
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** What is wrong with the plan's spread, in plain words; empty when it is fine. */
export function checkSpread(plan: PlannedPersona[]): string[] {
  const times = plan.flatMap((persona) => persona.submissions.map((s) => s.eventDateTime));
  if (times.length === 0) return [];
  const problems: string[] = [];
  const weeks = new Set(times.map(isoWeek));
  if (weeks.size < MIN_WEEKS) {
    problems.push(`History spans ${weeks.size} weeks; a demo needs at least ${MIN_WEEKS}.`);
  }
  const perDay = new Map<string, number>();
  for (const time of times) perDay.set(time.slice(0, 10), (perDay.get(time.slice(0, 10)) ?? 0) + 1);
  for (const [day, count] of [...perDay].sort()) {
    if (count / times.length > MAX_DAY_SHARE && count > 1) {
      problems.push(`${day} holds ${count} of ${times.length} events, over 10% of history.`);
    }
  }
  return problems;
}
