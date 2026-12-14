import { SeedHttpError, type SeedApi, type SeedRecord, type SubmittedEvent } from "../api.js";
import type { DemoCheckApi } from "../check.js";
import type { Persona } from "../story.js";

interface FakeEvent {
  eventId: string;
  customerId: string;
  key: string;
  eventDateTime: string;
  amount: number;
  status: string;
}

/**
 * An in-memory platform: customers by external id, events keyed like the Idempotency-Key (a resubmit
 * is a duplicate), events that stay QUEUED until read once, and a 429 on the first `throttle` calls.
 */
export class FakeSeedApi implements SeedApi, DemoCheckApi {
  /** What the analytics metric answers: a total, or null when analytics can't be read. */
  metric: number | null = 0;
  tier = "DEMO";
  code = "demo-sample";
  throttle = 0;
  /** Fail the n-th createCustomer call (1-based) with a 500 that is not retried away: simulates a crash. */
  crashOnCustomer: number | null = null;
  writes = 0;
  readonly customers = new Map<string, string>();
  readonly events: FakeEvent[] = [];
  /** Out-of-order sends: a persona's event sent while its previous one had not settled. */
  readonly unsettledSends: string[] = [];
  record: SeedRecord | null = null;
  /** Contacts by customer id, as the platform holds them. */
  readonly contacts = new Map<string, { email?: string; phone?: string }>();
  /** Fail the first ensureContacts call with an error that is not retried: a run killed there. */
  contactsFailOnce = false;
  /** The status an event ends in, by key; PROCESSED by default. */
  finalStatus: (key: string) => string = () => "PROCESSED";
  /** Keys whose first send lands but whose reply is lost (a 502), so the retry is a duplicate. */
  loseReplyFor = new Set<string>();
  /** Keys of events that landed but that findEvent can't see yet (not recorded). */
  unrecorded = new Set<string>();
  /** The organization's event types; null means every type the story names exists. */
  eventTypes: Set<string> | null = null;
  /** Balance reads after each send that still miss it, as the platform posts points after the event. */
  ledgerLag = 0;
  private customerCalls = 0;
  private eventCount = 0;
  private lagReads = 0;
  private postedUpTo = 0;

  private gate(): void {
    if (this.throttle > 0) {
      this.throttle--;
      throw new SeedHttpError("Too Many Requests", 429);
    }
  }

  async eventTypeExists(code: string) {
    this.gate();
    return this.eventTypes === null || this.eventTypes.has(code);
  }

  async organization() {
    this.gate();
    return { organizationId: "org_1", code: this.code, tier: this.tier };
  }

  async readSeedRecord() {
    this.gate();
    return this.record ? { ...this.record, moments: [...this.record.moments] } : null;
  }

  async writeSeedRecord(_story: string, record: SeedRecord) {
    this.gate();
    this.writes++;
    this.record = { ...record, moments: [...record.moments] };
  }

  async findCustomer(externalId: string) {
    this.gate();
    return this.customers.get(externalId) ?? null;
  }

  async createCustomer(input: { externalId: string }) {
    this.gate();
    this.customerCalls++;
    if (this.crashOnCustomer === this.customerCalls) {
      throw new Error("process killed");
    }
    this.writes++;
    const id = `cus_${this.customers.size + 1}`;
    this.customers.set(input.externalId, id);
    return id;
  }

  async ensureContacts(customerId: string, persona: { email: string; phone: string }) {
    this.gate();
    if (this.contactsFailOnce) {
      this.contactsFailOnce = false;
      throw new Error("process killed");
    }
    const held = this.contacts.get(customerId) ?? {};
    if (!held.email || !held.phone) {
      this.writes++;
      this.contacts.set(customerId, {
        email: held.email ?? persona.email,
        phone: held.phone ?? persona.phone,
      });
    }
  }

  async findEvent(customerId: string, eventTypeCode: string, eventDateTime: string) {
    this.gate();
    void eventTypeCode;
    const event = this.events.find(
      (e) =>
        e.customerId === customerId &&
        e.eventDateTime === eventDateTime &&
        !this.unrecorded.has(e.key)
    );
    return event ? { eventId: event.eventId, status: event.status, duplicate: false } : null;
  }

  async submitEvent(input: {
    customerId: string;
    key: string;
    eventDateTime: string;
    data: Record<string, unknown>;
  }): Promise<SubmittedEvent> {
    this.lagReads = this.ledgerLag;
    this.gate();
    if (this.events.some((e) => e.key === input.key)) {
      return { eventId: null, status: "DUPLICATE", duplicate: true };
    }
    const previous = [...this.events].reverse().find((e) => e.customerId === input.customerId);
    if (previous && previous.status === "QUEUED") this.unsettledSends.push(input.key);
    this.writes++;
    const event: FakeEvent = {
      eventId: `evt_${++this.eventCount}`,
      customerId: input.customerId,
      key: input.key,
      eventDateTime: input.eventDateTime,
      amount: Number(input.data["amount"] ?? 0),
      status: "QUEUED",
    };
    this.events.push(event);
    if (this.loseReplyFor.delete(input.key)) throw new SeedHttpError("Bad Gateway", 502);
    return { eventId: event.eventId, status: event.status, duplicate: false };
  }

  async eventStatus(eventId: string) {
    this.gate();
    const event = this.events.find((e) => e.eventId === eventId)!;
    event.status = this.finalStatus(event.key);
    return event.status;
  }

  async progress(customerId: string) {
    this.gate();
    if (this.lagReads > 0) this.lagReads--;
    else this.postedUpTo = this.events.length;
    const sum = (events: FakeEvent[]) =>
      events.filter((e) => e.customerId === customerId).reduce((total, e) => total + e.amount, 0);
    // Like the platform: target progress moves with the event, points post a moment later.
    const balance = sum(this.events.slice(0, this.postedUpTo));
    return { balance, target: { current: sum(this.events), goal: 2000, label: "Gold" } };
  }

  async hasContacts(customerId: string, persona: Persona): Promise<boolean> {
    const held = this.contacts.get(customerId);
    return (
      held?.email?.toLowerCase() === persona.email.toLowerCase() && held?.phone === persona.phone
    );
  }

  async metricTotal(): Promise<number | null> {
    return this.metric;
  }
}
