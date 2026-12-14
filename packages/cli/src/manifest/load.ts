/**
 * Reads `loom-loyalty-config.yaml` and checks it against `loom-loyalty-config.v1` before any API call.
 */

import { readFile } from "node:fs/promises";

import { parseManifest, type LoadResult } from "@loom-loyalty/seed-engine/manifest";

export { parseManifest, type LoadResult } from "@loom-loyalty/seed-engine/manifest";

/** Reads and validates the manifest at `path`. A missing or unreadable file is a problem, not a throw. */
export async function loadManifest(path: string): Promise<LoadResult> {
  let text: string;
  try {
    text = await readFile(path, "utf-8");
  } catch (error) {
    const reason = (error as NodeJS.ErrnoException).code === "ENOENT" ? "not found" : String(error);
    return { ok: false, problems: [`${path}: ${reason}`] };
  }
  return parseManifest(text);
}
