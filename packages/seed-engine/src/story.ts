/**
 * The seed story format, `loom-loyalty-seed.v1`: who the demo's members are, what they did and when
 * (relative to the day the demo was first seeded), and the live moments a presenter can run.
 *
 * Persona contacts are reserved: email at example.com, phone a 555 number (brief I5), so a demo can
 * never reach a real person even if messaging were on.
 */

import { z } from "zod";

import { RELATIVE_AT } from "./dates.js";

export const SEED_FORMAT = "loom-loyalty-seed.v1";

const code = z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "lowercase letters, digits and hyphens");

export const personaSchema = z.object({
  key: code,
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  email: z.string().regex(/^[^@\s]+@example\.com$/i, "a persona's email must be at example.com"),
  phone: z
    .string()
    .regex(/^\+1\d{3}555\d{4}$/, "a persona's phone must be a 555 number, like +15555550101"),
  attributes: z.record(z.string(), z.unknown()).optional(),
});

export const storyEventSchema = z.object({
  persona: code,
  at: z
    .string()
    .regex(RELATIVE_AT, 'a relative date before the anchor, like "-45d" or "-45d 14:00"'),
  eventTypeCode: z.string().min(1),
  data: z.record(z.string(), z.unknown()).default({}),
});

export const momentReportSchema = z.object({
  persona: code,
  /** The currency whose balance change is reported. */
  currencyCode: z.string().min(1).optional(),
  /** What to call the currency in the line, like "points". */
  unit: z.string().min(1).default("points"),
  /** The target whose progress is reported, like the next tier's qualifying target. */
  targetCode: z.string().min(1).optional(),
});

export const momentSchema = z.object({
  name: code,
  description: z.string().optional(),
  /** The moment only makes sense in the month the demo was seeded (a monthly target, say). */
  sameMonthAsAnchor: z.boolean().default(false),
  events: z
    .array(
      z.object({
        persona: code,
        eventTypeCode: z.string().min(1),
        data: z.record(z.string(), z.unknown()).default({}),
      })
    )
    .min(1),
  report: z.array(momentReportSchema).default([]),
});

export const storySchema = z
  .object({
    format: z.literal(SEED_FORMAT),
    story: code,
    personas: z.array(personaSchema).min(1),
    events: z.array(storyEventSchema),
    moments: z.array(momentSchema).default([]),
    /** Features the demo shows that are flag-off or roadmap: the demo check lists them, to be labelled illustrative (C1). */
    illustrative: z
      .array(z.object({ feature: z.string().min(1), why: z.string().min(1) }))
      .default([]),
  })
  .superRefine((story, ctx) => {
    const keys = new Set<string>();
    story.personas.forEach((persona, i) => {
      if (keys.has(persona.key)) {
        ctx.addIssue({
          code: "custom",
          path: ["personas", i, "key"],
          message: `persona ${persona.key} appears twice`,
        });
      }
      keys.add(persona.key);
    });
    const known = (persona: string, path: (string | number)[]) => {
      if (!keys.has(persona))
        ctx.addIssue({ code: "custom", path, message: `no persona ${persona}` });
    };
    story.events.forEach((event, i) => known(event.persona, ["events", i, "persona"]));
    const names = new Set<string>();
    story.moments.forEach((moment, i) => {
      if (names.has(moment.name)) {
        ctx.addIssue({
          code: "custom",
          path: ["moments", i, "name"],
          message: `moment ${moment.name} appears twice`,
        });
      }
      names.add(moment.name);
      moment.events.forEach((event, j) =>
        known(event.persona, ["moments", i, "events", j, "persona"])
      );
      moment.report.forEach((line, j) =>
        known(line.persona, ["moments", i, "report", j, "persona"])
      );
    });
  });

export type Story = z.input<typeof storySchema>;
export type ParsedStory = z.output<typeof storySchema>;
export type Persona = z.output<typeof personaSchema>;
export type Moment = z.output<typeof momentSchema>;
export type MomentReport = z.output<typeof momentReportSchema>;

/** Parses a story, throwing one error that lists every problem with its path. */
export function parseStory(input: unknown): ParsedStory {
  const result = storySchema.safeParse(input);
  if (!result.success) {
    const problems = result.error.issues.map(
      (issue) => `${issue.path.join(".")}: ${issue.message}`
    );
    throw new Error(`Invalid seed story:\n  ${problems.join("\n  ")}`);
  }
  return result.data;
}
