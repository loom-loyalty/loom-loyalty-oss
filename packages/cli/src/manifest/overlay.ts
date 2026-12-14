/**
 * Reads a prospect overlay file. The overlay rules themselves live in `@loom-loyalty/seed-engine`, shared with
 * the dashboard's demo build.
 */

import { readFile } from "node:fs/promises";

import { parseOverlay, type Overlay } from "@loom-loyalty/seed-engine";
import { parse as parseYaml } from "yaml";

export {
  applyOverlay,
  DISPLAY_FIELDS,
  OVERLAY_SCHEMA,
  parseOverlay,
  type Overlay,
  type OverlayResult,
} from "@loom-loyalty/seed-engine";

export async function loadOverlay(path: string): Promise<Overlay> {
  return parseOverlay(parseYaml(await readFile(path, "utf-8")));
}
