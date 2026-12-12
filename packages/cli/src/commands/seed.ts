/**
 * `treadle seed --story <file>`: seeds a demo organization from a story (loom-loyalty-seed.v1).
 * `treadle seed moment <name> --story <file>`: runs one of the story's live moments.
 *
 * Both refuse any organization that is not a demo (DEMO tier, demo- code) before writing anything,
 * and both can be rerun safely: what already exists is found on the platform and skipped.
 */

import { readFile } from "node:fs/promises";

import { runMoment, runSeed, SeedRefusedError, type Story } from "@loom-loyalty/seed-engine";
import { parse as parseYaml } from "yaml";

import { PlatformSeedApi } from "../api/seed-api.js";
import { defaultDeployment, DEPLOYMENTS, getApiUrl, signInClient } from "../utils/deployment.js";
import { colors } from "../utils/output.js";

export interface SeedOptions {
  story: string;
  moment?: string;
  deployment: string;
  token?: string;
  organization?: string;
}

export function parseSeedArgs(args: string[]): SeedOptions | { error: string } | { help: true } {
  const options: Partial<SeedOptions> = {};
  let rest = args;
  if (rest[0] === "moment") {
    const name = rest[1];
    if (!name || name.startsWith("-"))
      return { error: "treadle seed moment needs the moment's name" };
    options.moment = name;
    rest = rest.slice(2);
  }
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i]!;
    const value = () => {
      const next = rest[i + 1];
      if (next === undefined || next.startsWith("-")) return undefined;
      i++;
      return next;
    };
    switch (arg) {
      case "-s":
      case "--story": {
        const story = value();
        if (!story) return { error: `${arg} requires a path` };
        options.story = story;
        break;
      }
      case "--deployment": {
        const deployment = value();
        if (!deployment || !(DEPLOYMENTS as readonly string[]).includes(deployment)) {
          return { error: `--deployment must be one of ${DEPLOYMENTS.join(", ")}` };
        }
        options.deployment = deployment;
        break;
      }
      case "--org": {
        const organization = value();
        if (!organization) return { error: "--org requires the demo's organization id" };
        options.organization = organization;
        break;
      }
      case "-t":
      case "--token": {
        const token = value();
        if (!token) return { error: `${arg} requires a token` };
        options.token = token;
        break;
      }
      case "-h":
      case "--help":
        return { help: true };
      default:
        return { error: `Unknown option: ${arg}` };
    }
  }
  if (!options.story) return { error: "--story <file> is required" };
  if (!options.deployment) {
    try {
      options.deployment = defaultDeployment();
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
  }
  return options as SeedOptions;
}

export async function loadStory(path: string): Promise<Story> {
  const text = await readFile(path, "utf-8");
  return (path.endsWith(".json") ? JSON.parse(text) : parseYaml(text)) as Story;
}

function printSeedHelp(): void {
  console.log(`
treadle seed — fill a demo organization from a story

Usage:
  treadle seed --story <file>                 Create the story's personas and send their history
  treadle seed moment <name> --story <file>   Run one live moment and show what changed

Options:
  -s, --story <file>     The story (loom-loyalty-seed.v1, YAML or JSON)
  --org <id>             The demo's organization id, when the sign-in sees several
  -t, --token <key>      A build key of the demo (else LOOM_API_TOKEN or a browser login)
  --deployment <name>    ${DEPLOYMENTS.join(", ")}

Only a demo organization (DEMO tier, code demo-...) is ever written to. Rerunning is safe.
`);
}

export async function runSeedCommand(args: string[]): Promise<number> {
  const parsed = parseSeedArgs(args);
  if ("help" in parsed) {
    printSeedHelp();
    return 0;
  }
  if ("error" in parsed) {
    console.error(`${colors.red}${parsed.error}${colors.reset}`);
    return 1;
  }
  try {
    const story = await loadStory(parsed.story);
    const signedIn = await signInClient(parsed.deployment, parsed.token, parsed.organization);
    const api = new PlatformSeedApi({
      baseUrl: getApiUrl(parsed.deployment),
      token: signedIn.token,
      organizationId: parsed.organization,
      // Only treadle's own sign-in is made into --org; a token stays in its own tenant.
      pinned: signedIn.via !== "token",
    });
    const log = (line: string) => console.log(`${colors.dim}${line}${colors.reset}`);
    if (parsed.moment) {
      const result = await runMoment(api, story, parsed.moment, { log });
      for (const line of result.lines) console.log(line);
      console.log(`${colors.green}Moment ${parsed.moment} ran.${colors.reset}`);
      return 0;
    }
    const result = await runSeed(api, story, { log });
    console.log(
      `${colors.green}Seeded (anchor ${result.anchor}):${colors.reset} ${result.customersCreated} customers created, ` +
        `${result.customersFound} found; ${result.eventsSent} events sent, ${result.eventsAlreadySent} already there.`
    );
    if (result.eventsWithoutRules.length > 0) {
      console.log(
        `${colors.dim}${result.eventsWithoutRules.length} events matched no rule (fine for events a flow or audience reads): ${result.eventsWithoutRules.join(", ")}${colors.reset}`
      );
    }
    if (result.eventsFailed.length > 0) {
      console.error(
        `${colors.yellow}${result.eventsFailed.length} events changed nothing (failed, skipped or no customer): ${result.eventsFailed.join(", ")}. ` +
          `Their keys are spent, so a rerun won't resend them: fix the archetype or story and seed a fresh demo organization.${colors.reset}`
      );
      return 1;
    }
    return 0;
  } catch (error) {
    const refused = error instanceof SeedRefusedError;
    console.error(
      `${colors.red}${refused ? "Refused" : "Failed"}:${colors.reset} ${error instanceof Error ? error.message : error}`
    );
    return 1;
  }
}
