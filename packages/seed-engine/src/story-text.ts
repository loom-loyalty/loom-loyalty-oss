import { parse as parseYaml } from "yaml";

import type { Story } from "./story.js";

/** A story file's text (YAML, or JSON, which is valid YAML 1.2), as the engine takes it; `runSeed` validates it. */
export function storyFromText(text: string): Story {
  return parseYaml(text) as Story;
}
