/**
 * Turns a story into what to send: per persona, its customer's external id and its events in time
 * order, each with a key that names it for good (`<story>:<persona>:<n>`), so a resend is a duplicate
 * the platform refuses (brief S2, S9). The plan depends only on the story's content and the anchor,
 * never on the order the story lists things in (I4).
 */

import { resolveAt } from "./dates.js";
import { parseStory, type Persona, type Story } from "./story.js";

export interface PlannedSubmission {
  key: string;
  eventTypeCode: string;
  eventDateTime: string;
  data: Record<string, unknown>;
}

export interface PlannedPersona {
  persona: Persona;
  externalId: string;
  submissions: PlannedSubmission[];
}

/** JSON with sorted object keys, so equal content always compares equal. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) =>
    inner && typeof inner === "object" && !Array.isArray(inner)
      ? Object.fromEntries(
          Object.entries(inner as Record<string, unknown>).sort(([a], [b]) =>
            a < b ? -1 : a > b ? 1 : 0
          )
        )
      : inner
  );
}

export function customerExternalId(story: string, persona: string): string {
  return `${story}:${persona}`;
}

export function planSeed(input: Story, anchor: string): PlannedPersona[] {
  const story = parseStory(input);
  return [...story.personas]
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .map((persona) => {
      const events = story.events
        .filter((event) => event.persona === persona.key)
        .map((event) => ({
          eventTypeCode: event.eventTypeCode,
          eventDateTime: resolveAt(event.at, anchor).toISOString(),
          data: event.data,
        }))
        .map((event) => ({ event, sortKey: `${event.eventDateTime}|${canonicalJson(event)}` }))
        .sort((a, b) => (a.sortKey < b.sortKey ? -1 : a.sortKey > b.sortKey ? 1 : 0))
        .map(({ event }, i) => ({ key: `${story.story}:${persona.key}:${i + 1}`, ...event }));
      return {
        persona,
        externalId: customerExternalId(story.story, persona.key),
        submissions: events,
      };
    });
}
