import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { checkSpread, parseStory, planSeed } from "@loom-loyalty/seed-engine";
import { describe, expect, it } from "vitest";
import { parse as parseYaml } from "yaml";

import { loadManifest } from "../../src/manifest/load.js";
import { applyOverlay, loadOverlay } from "../../src/manifest/overlay.js";
import type { TenantManifest } from "../../src/manifest/schema.js";

const archetypeDir = (name: string) =>
  fileURLToPath(new URL(`../../../../config/archetypes/${name}/`, import.meta.url));

async function load(name: string) {
  const dir = archetypeDir(name);
  const loaded = await loadManifest(`${dir}loom-loyalty-config.yaml`);
  if (!loaded.ok) throw new Error(loaded.problems.join("\n"));
  const story = parseStory(parseYaml(await readFile(`${dir}story.yaml`, "utf-8")));
  return { dir, manifest: loaded.manifest, story };
}

const codes = (manifest: TenantManifest, section: string): Set<string> =>
  new Set(
    ((manifest as Record<string, unknown>)[section] as Array<{ code: string }> | undefined)?.map(
      (record) => record.code
    ) ?? []
  );

describe("the b2b2c archetype", () => {
  it("is a valid manifest and story whose history looks lived-in", async () => {
    const { story } = await load("b2b2c");
    expect(checkSpread(planSeed(story, "2026-12-08"))).toEqual([]);
  });

  it("names only event types, currencies and targets the manifest declares", async () => {
    const { manifest, story } = await load("b2b2c");
    const eventTypes = codes(manifest, "eventTypes");
    const currencies = codes(manifest, "programCurrencies");
    const targets = codes(manifest, "targets");
    const used = [
      ...story.events.map((e) => e.eventTypeCode),
      ...(story.moments ?? []).flatMap((m) => m.events.map((e) => e.eventTypeCode)),
    ];
    expect(used.filter((code) => !eventTypes.has(code))).toEqual([]);
    for (const report of (story.moments ?? []).flatMap((m) => m.report)) {
      if (report.currencyCode) expect(currencies).toContain(report.currencyCode);
      if (report.targetCode) expect(targets).toContain(report.targetCode);
    }
  });

  it("issues every tier from a rule, and every promotion on target.achieved (I3)", async () => {
    const { manifest } = await load("b2b2c");
    const rules = (manifest.eventRules ?? []) as Array<Record<string, unknown>>;
    const issued = new Set(
      rules.flatMap(
        (rule) =>
          JSON.stringify(rule.eventActionsExpression ?? {})
            .match(/"tierCode":"([^"]+)"/g)
            ?.map((m) => m.slice(12, -1)) ?? []
      )
    );
    expect([...codes(manifest, "tiers")].filter((tier) => !issued.has(tier))).toEqual([]);
    for (const rule of rules.filter((r) => r.category === "PROMOTION")) {
      expect(rule.eventTypeCode).toBe("target.achieved");
    }
  });

  it("takes its example overlay with no problems", async () => {
    const { dir, manifest } = await load("b2b2c");
    const result = applyOverlay(manifest, await loadOverlay(`${dir}overlay.example.yaml`));
    expect(result.problems).toEqual([]);
    expect(result.manifest?.programs?.map((p) => p.name)).toContain("Harborline Partner Circle");
  });

  it("contacts only reserved addresses and numbers (I5)", async () => {
    const { story } = await load("b2b2c");
    for (const persona of story.personas) {
      expect(persona.email).toMatch(/@example\.com$/);
      expect(persona.phone).toMatch(/^\+1\d{3}555\d{4}$/);
    }
  });
});
