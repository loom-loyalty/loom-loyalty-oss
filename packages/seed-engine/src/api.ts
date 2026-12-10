/**
 * What the seed engine needs from the platform. The CLI implements it over the Platform API with a
 * build key; tests implement it in memory. Every method reads or writes the platform itself: nothing
 * about a seed's progress is kept on the machine running it (brief S9).
 */

import type { MomentReport, Persona } from "./story.js";

export interface SeedOrganization {
  organizationId: string;
  code: string;
  tier: string;
}

/** Kept in the demo organization: the anchor date of the story, and the moments already run (S5, S8). */
export interface SeedRecord {
  anchor: string;
  moments: string[];
}

export interface SubmittedEvent {
  /** Null for a duplicate: the platform already holds an event with this key. */
  eventId: string | null;
  status: string;
  duplicate: boolean;
}

export interface Progress {
  balance?: number;
  target?: { current: number; goal: number; label: string };
}

export interface SeedApi {
  /** The organization the credentials act in. */
  organization(): Promise<SeedOrganization>;
  /** Whether the organization has this event type; the platform accepts events of unknown types. */
  eventTypeExists(code: string): Promise<boolean>;
  readSeedRecord(story: string): Promise<SeedRecord | null>;
  writeSeedRecord(story: string, record: SeedRecord): Promise<void>;
  /** The customer id with this external id, or null. */
  findCustomer(externalId: string): Promise<string | null>;
  /** Creates the customer only; its contacts come from `ensureContacts`, so a run killed between them recovers. */
  createCustomer(input: { externalId: string; persona: Persona }): Promise<string>;
  /** Adds the persona's email and phone where the customer lacks them; does nothing when both are there. */
  ensureContacts(customerId: string, persona: Persona): Promise<void>;
  /** The customer's event of this type at this time, for a send whose reply was lost; null if none. */
  findEvent(
    customerId: string,
    eventTypeCode: string,
    eventDateTime: string
  ): Promise<SubmittedEvent | null>;
  /** Submits an event; `key` is the idempotency key, so a resubmit comes back as a duplicate. */
  submitEvent(input: {
    customerId: string;
    key: string;
    eventTypeCode: string;
    eventDateTime: string;
    data: Record<string, unknown>;
  }): Promise<SubmittedEvent>;
  eventStatus(eventId: string): Promise<string>;
  progress(customerId: string, report: MomentReport): Promise<Progress>;
}

/** A platform answer with an HTTP status; 429 and 5xx are worth retrying. */
export class SeedHttpError extends Error {
  constructor(
    message: string,
    readonly status?: number
  ) {
    super(message);
    this.name = "SeedHttpError";
  }
}

/** Statuses an event moves on from by itself; every other status is final. */
export const PENDING_EVENT_STATUSES = new Set(["QUEUED", "PROCESSING"]);

/** Final statuses that mean the event did nothing: a demo built on it would be missing history. */
export const FAILED_EVENT_STATUSES = new Set([
  "FAILED",
  "SKIPPED",
  "NO_CUSTOMER_ENTITY",
  "CANCELLED",
]);

/** The final status of an event that ran but matched no rule: fine for an event a flow reads later. */
export const NO_RULES_EVENT_STATUS = "NO_EVENT_RULES";
