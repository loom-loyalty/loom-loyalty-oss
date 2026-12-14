/**
 * A prospect overlay, `loom-loyalty-overlay.v1`: the display layer of a demo archetype for one
 * prospect. It may rename and redescribe records the archetype already has, and set the hub's colors
 * and logo, and hide story moments; nothing else (brief O1, O2). Rules, expressions, actions, amounts and new records are
 * refused, listed by key, so an overlay can never change how a demo behaves. Overlays name real
 * prospects, so they live in a private repository, never this one (I7).
 */

import { z } from "zod";

import { RECORD_SECTIONS, type TenantManifest } from "./schema.js";

export const OVERLAY_SCHEMA = "loom-loyalty-overlay.v1";

/** Fields an overlay may set on a record: what a person reads, never what the platform acts on. */
export const DISPLAY_FIELDS = [
  "name",
  "description",
  "displayName",
  "shortName",
  "imageUrl",
  "iconUrl",
] as const;

/** Sections whose records an overlay may rename: every record section, plus event types, whose names Hub shows. */
const OVERLAY_SECTIONS: readonly string[] = [...RECORD_SECTIONS, "eventTypes"];

/** Theme keys an overlay may set on the hub: colors and images. */
const THEME_KEY = /(color|colour|logo|image|icon|favicon)/i;

const overlaySchema = z.strictObject({
  schema: z.literal(OVERLAY_SCHEMA, { error: `schema must be ${OVERLAY_SCHEMA}` }),
  /** The manifest's own name. */
  name: z.string().optional(),
  /** Section, then record code, then display fields. */
  records: z
    .record(z.string(), z.record(z.string(), z.record(z.string(), z.unknown())))
    .default({}),
  hub: z.record(z.string(), z.unknown()).optional(),
  /** Story moments the presenter won't run for this prospect: hidden from the demo, never run (D2). */
  hiddenMoments: z
    .array(
      z
        .string()
        .regex(/^[a-z0-9][a-z0-9-]*$/, "a moment name: lowercase letters, digits and hyphens")
    )
    .optional(),
});

export type Overlay = z.output<typeof overlaySchema>;

export function parseOverlay(input: unknown): Overlay {
  const parsed = overlaySchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(
      `Not a ${OVERLAY_SCHEMA} overlay:\n  ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n  ")}`
    );
  }
  return parsed.data;
}

export interface OverlayResult {
  /** The archetype with the overlay applied; absent when anything was refused. */
  manifest?: TenantManifest;
  /** Every refused key, like "eventRules.earn.expression: not a display field". */
  problems: string[];
}

/** Applies `overlay` to a copy of `manifest`, or refuses it whole with every reason. */
export function applyOverlay(manifest: TenantManifest, overlay: Overlay): OverlayResult {
  const result = structuredClone(manifest) as TenantManifest & Record<string, unknown>;
  const problems: string[] = [];
  const display = new Set<string>(DISPLAY_FIELDS);

  for (const [section, records] of Object.entries(overlay.records)) {
    const list = OVERLAY_SECTIONS.includes(section)
      ? (result[section] as Array<Record<string, unknown>> | undefined)
      : undefined;
    for (const [code, fields] of Object.entries(records)) {
      const target = list?.find((record) => record["code"] === code);
      if (!target) {
        problems.push(
          `${section}.${code}: the archetype has no such record; an overlay can't add one`
        );
        continue;
      }
      for (const [field, value] of Object.entries(fields)) {
        if (!display.has(field)) {
          problems.push(
            `${section}.${code}.${field}: not a display field (${DISPLAY_FIELDS.join(", ")})`
          );
        } else {
          target[field] = value;
        }
      }
    }
  }

  if (overlay.hub) {
    for (const [key, value] of Object.entries(overlay.hub)) {
      if (key !== "theme" || typeof value !== "object" || value === null) {
        problems.push(`hub.${key}: an overlay sets only the hub's theme colors and images`);
        continue;
      }
      const theme = { ...((result.hub?.theme as Record<string, unknown> | undefined) ?? {}) };
      for (const [themeKey, themeValue] of Object.entries(value as Record<string, unknown>)) {
        if (!THEME_KEY.test(themeKey)) {
          problems.push(`hub.theme.${themeKey}: an overlay sets only colors and images`);
        } else {
          theme[themeKey] = themeValue;
        }
      }
      result.hub = { ...(result.hub ?? {}), theme };
    }
  }

  if (overlay.name !== undefined) result.name = overlay.name;
  return problems.length > 0 ? { problems } : { manifest: result, problems };
}
