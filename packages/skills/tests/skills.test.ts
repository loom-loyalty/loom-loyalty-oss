import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { listSkills, readFrontmatter, SKILLS_DIR } from "../src/index.js";

/** Agent Skills caps `description` at 1024 characters. */
const MAX_DESCRIPTION = 1024;

function markdownFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return markdownFiles(path);
    return entry.name.endsWith(".md") ? [path] : [];
  });
}

/** Relative link targets in a markdown file, without anchors. */
function relativeLinks(markdown: string): string[] {
  return [...markdown.matchAll(/\]\(([^)\s]+)\)/g)]
    .map((match) => match[1] ?? "")
    .filter((target) => !/^[a-z]+:/i.test(target) && !target.startsWith("#"))
    .map((target) => target.split("#")[0] ?? "");
}

const skillDirs = readdirSync(SKILLS_DIR, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => join(SKILLS_DIR, entry.name));

describe("readFrontmatter", () => {
  it("reads single-line fields and strips quotes", () => {
    expect(readFrontmatter('---\nname: a-b\ndescription: "Does x."\n---\nbody')).toEqual({
      name: "a-b",
      description: "Does x.",
    });
  });

  it("returns nothing without a frontmatter block", () => {
    expect(readFrontmatter("# Title")).toEqual({});
  });
});

describe.each(skillDirs.map((dir) => [basename(dir), dir]))("%s", (folder, dir) => {
  const skillFile = join(dir, "SKILL.md");

  it("has a SKILL.md", () => {
    expect(existsSync(skillFile)).toBe(true);
  });

  it("names itself after its folder and has only the Agent Skills fields", () => {
    const fields = readFrontmatter(readFileSync(skillFile, "utf8"));
    expect(fields.name).toBe(folder);
    expect(Object.keys(fields).sort()).toEqual(["description", "license", "name"]);
    expect(fields.license).toBe("Apache-2.0");
  });

  it("has a description within the length limit", () => {
    const { description = "" } = readFrontmatter(readFileSync(skillFile, "utf8"));
    expect(description.length).toBeGreaterThan(20);
    expect(description.length).toBeLessThanOrEqual(MAX_DESCRIPTION);
  });

  it("has no broken relative links", () => {
    const broken = markdownFiles(dir).flatMap((file) =>
      relativeLinks(readFileSync(file, "utf8"))
        .filter((target) => target && !existsSync(resolve(dirname(file), target)))
        .map((target) => `${file.slice(dir.length + 1)} -> ${target}`)
    );
    expect(broken).toEqual([]);
  });
});

describe("listSkills", () => {
  it("lists every skill folder", () => {
    expect(listSkills().map((skill) => skill.name)).toEqual(
      skillDirs.map((dir) => basename(dir)).sort()
    );
  });
});

/**
 * The Loom mechanics every skill must state the same way, so AI builders and
 * Weave chat give the same answer (brief teach-weave-loom-rules). Engine
 * sources: tier rank in CustomerTiersResponseModel, explicit awards in
 * loom-loyalty-api's ExplicitAwardArchitectureTest, expiry types in
 * IssueProgramCurrencyEventHandler and ProgramPendingExpiryServiceImpl.
 */
describe("Loom mechanics in the skills", () => {
  const all = skillDirs.flatMap(markdownFiles).map((file) => ({
    file: file.slice(SKILLS_DIR.length + 1),
    text: readFileSync(file, "utf8"),
  }));
  const programDesign = readFileSync(
    join(SKILLS_DIR, "loom-loyalty-program-design", "SKILL.md"),
    "utf8"
  );

  it("never says rank 1 or a lower rank is the top tier", () => {
    const wrong = all.filter(({ text }) =>
      /rank 1 is the (top|highest)|lower rank (number )?is (the )?higher|lower numbers are higher/i.test(
        text
      )
    );
    expect(wrong.map(({ file }) => file)).toEqual([]);
  });

  it("says a higher rank is the higher tier", () => {
    expect(programDesign).toMatch(/higher rank number is higher status/i);
  });

  it("says tiers come only from an explicit rule, never a threshold on the tier", () => {
    expect(programDesign).toMatch(/never issues points, tiers or badges on its own/i);
    expect(programDesign).toMatch(/never by a threshold set on the tier/i);
  });

  /** A line that calls rolling period "after earning" without saying inactivity. */
  const rollingAsAfterEarning = (line: string) =>
    /rolling[ _]period/i.test(line) &&
    /after (it was |they('re| are) |being )?earn(ed|ing)|each (award|earning|balance)/i.test(
      line
    ) &&
    !/inactiv|last activity|no activity/i.test(line);

  it("flags rolling period described as expiry after earning", () => {
    expect(
      rollingAsAfterEarning(
        "| Rolling period | Each balance expires a set time after it was earned |"
      )
    ).toBe(true);
    expect(
      rollingAsAfterEarning("ROLLING_PERIOD: points expire 12 months after they're earned")
    ).toBe(true);
    expect(
      rollingAsAfterEarning("Rolling period expires the whole balance after the last activity")
    ).toBe(false);
  });

  it("maps expiry after earning to fixed period and inactivity to rolling period", () => {
    expect(all.length).toBeGreaterThan(0);
    expect(programDesign).toMatch(/"12 months after earning" is fixed period/i);
    expect(programDesign).toMatch(/"12 months of inactivity" is rolling period/i);
    const wrong = all.flatMap(({ file, text }) =>
      text
        .split("\n")
        .filter(rollingAsAfterEarning)
        .map((line) => `${file}: ${line.trim()}`)
    );
    expect(wrong).toEqual([]);
  });
});
