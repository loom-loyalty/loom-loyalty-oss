/** `-45d` or `-45d 14:30`: days before the anchor date, at a UTC time (noon if none). `0d` is the anchor day. */
export const RELATIVE_AT = /^(?:-(\d+)|0)d(?: ([01]\d|2[0-3]):([0-5]\d))?$/;

const ANCHOR = /^\d{4}-\d{2}-\d{2}$/;

/** The absolute time of a relative date, counted back from `anchor` (YYYY-MM-DD). */
export function resolveAt(at: string, anchor: string): Date {
  const match = RELATIVE_AT.exec(at);
  if (!match) throw new Error(`"${at}" is not a relative date like "-45d" or "-45d 14:00"`);
  if (!ANCHOR.test(anchor)) throw new Error(`"${anchor}" is not a date like 2026-12-08`);
  const [, days, hours, minutes] = match;
  const date = new Date(`${anchor}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - Number(days ?? 0));
  date.setUTCHours(hours === undefined ? 12 : Number(hours), Number(minutes ?? 0), 0, 0);
  return date;
}

/** Today's date (YYYY-MM-DD) in UTC. */
export function utcToday(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}
