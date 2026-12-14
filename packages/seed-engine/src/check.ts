/**
 * The demo check (brief C1): after a seed, a plain pass or fail line for each thing a presenter
 * would trip over in front of a prospect. It reads the organization; it changes nothing.
 */

import { customerExternalId, planSeed } from "./plan.js";
import { checkSpread } from "./spread.js";
import { parseStory, type Persona, type Story } from "./story.js";

/** What the check reads from the platform, beyond the seed API. */
export interface DemoCheckApi {
  /** The customer id with this external id, or null. */
  findCustomer(externalId: string): Promise<string | null>;
  /** Whether the customer has the persona's email and phone. */
  hasContacts(customerId: string, persona: Persona): Promise<boolean>;
  /** The sum of a metric's values over a window, or null when analytics can't be read. */
  metricTotal(code: string, startDateTime: string, endDateTime: string): Promise<number | null>;
}

export interface DemoCheckLine {
  name: "spread" | "contacts" | "analytics" | "illustrative";
  ok: boolean;
  detail: string;
}

export interface DemoCheckResult {
  passed: boolean;
  lines: DemoCheckLine[];
}

/** The metric the analytics line reads: every seeded persona is a customer created in the window. */
export const DEMO_CHECK_METRIC = "customer.created.total";

/** The history, contacts and illustrative lines: the parts of C1 that don't wait for analytics. */
export async function checkSeededDemo(
  api: DemoCheckApi,
  input: Story,
  anchor: string
): Promise<DemoCheckLine[]> {
  const story = parseStory(input);
  const spread = checkSpread(planSeed(input, anchor));
  const missing: string[] = [];
  for (const persona of story.personas) {
    const customerId = await api.findCustomer(customerExternalId(story.story, persona.key));
    if (!customerId || !(await api.hasContacts(customerId, persona))) {
      missing.push(`${persona.firstName} ${persona.lastName}`);
    }
  }
  return [
    {
      name: "spread",
      ok: spread.length === 0,
      detail:
        spread.length === 0 ? "History is spread over enough weeks and days." : spread.join(" "),
    },
    {
      name: "contacts",
      ok: missing.length === 0,
      detail:
        missing.length === 0
          ? `All ${story.personas.length} personas have an email and a phone.`
          : `Missing a customer, email or phone: ${missing.join(", ")}.`,
    },
    {
      // A listing for the presenter, not a failure: the demo still works, it just shows a feature early.
      name: "illustrative",
      ok: true,
      detail:
        story.illustrative.length === 0
          ? "Every feature in this demo is live: nothing to label illustrative."
          : `Label illustrative: ${story.illustrative.map(({ feature, why }) => `${feature} (${why})`).join("; ")}.`,
    },
  ];
}

/**
 * The analytics line: whether the platform's analytics show the seeded customers yet. Analytics
 * arrive a few minutes after the events, so the caller polls this (C1: up to 5 minutes).
 */
export async function checkDemoAnalytics(
  api: DemoCheckApi,
  startDateTime: string,
  endDateTime: string
): Promise<DemoCheckLine> {
  const total = await api.metricTotal(DEMO_CHECK_METRIC, startDateTime, endDateTime);
  if (total === null)
    return { name: "analytics", ok: false, detail: "Analytics could not be read." };
  return total > 0
    ? { name: "analytics", ok: true, detail: `Analytics show ${total} customers created.` }
    : { name: "analytics", ok: false, detail: "Analytics show no customers yet." };
}

export function demoCheckResult(lines: DemoCheckLine[]): DemoCheckResult {
  return { passed: lines.length > 0 && lines.every((line) => line.ok), lines };
}
