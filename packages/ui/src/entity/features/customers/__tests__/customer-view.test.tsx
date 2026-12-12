import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { CustomerDetail } from "../customer-view";
import type {
  CustomerBadgeEntry,
  CustomerData,
  CustomerEvent,
  CustomerTierEntry,
  LedgerEntry,
} from "../types";

const LINKED_EVENT_ID = "evt_aaaabbbbccccddddeeeeffff00001111";
const UNLINKED_EVENT_ID = "evt_11112222333344445555666677778888";
const UNLOADED_EVENT_ID = "evt_99998888777766665555444433332222";
const DECOY_EVENT_ID = "evt_ddddeeeeffff0000111122223333aaaa";

const linkedEvent: CustomerEvent = {
  eventId: LINKED_EVENT_ID,
  eventType: "customEvent",
  eventDateTime: "2026-01-01T12:00:00Z",
  title: "Welcome event",
  description: "Customer received a welcome bonus.",
};

const unlinkedEvent: CustomerEvent = {
  eventId: UNLINKED_EVENT_ID,
  eventType: "customEvent",
  eventDateTime: "2026-01-01T11:00:00Z",
  title: "Profile updated",
  description: "Customer updated their profile.",
};

const linkedLedgerEntry: LedgerEntry = {
  entryId: "ple_aaaabbbbccccddddeeeeffff00001111",
  currencyCode: "POINTS",
  currencyName: "Points",
  amount: 100,
  type: "CREDIT",
  eventDateTime: "2026-01-01T12:00:00Z",
  description: "Welcome bonus",
  referenceId: LINKED_EVENT_ID,
  status: "POSTED",
};

// Same timestamp and adjacent array position as linkedLedgerEntry, but a
// different referenceId — a join keyed by anything other than referenceId
// (array order, timestamp) would resolve to this entry instead.
const distractorLedgerEntry: LedgerEntry = {
  entryId: "ple_ccccddddeeeeffff000011112222aaaa",
  currencyCode: "POINTS",
  currencyName: "Points",
  amount: 50,
  type: "CREDIT",
  eventDateTime: "2026-01-01T12:00:00Z",
  description: "Unrelated entry",
  referenceId: DECOY_EVENT_ID,
  status: "POSTED",
};

function createCustomerData({
  events = [linkedEvent, unlinkedEvent],
  ledger = [distractorLedgerEntry, linkedLedgerEntry],
}: Partial<Pick<CustomerData, "events" | "ledger">> = {}): CustomerData {
  return {
    customer: {
      customerId: "cus_aaaabbbbccccddddeeeeffff00001111",
      identity: { firstName: "Avery", lastName: "Stone" },
      statusCode: "ACTIVE",
      statusName: "Active",
      fraudStatusCode: "CLEAR",
      enrollmentChannel: "WEB",
      enrollmentDateTime: "2026-01-01T10:00:00Z",
      createdAt: "2026-01-01T10:00:00Z",
    },
    emails: [],
    phones: [],
    addresses: [],
    programs: [],
    tiers: [],
    badges: [],
    currencies: [
      {
        currencyCode: "POINTS",
        currencyName: "Points",
        decimalPlaces: 0,
        earned: 100,
        pending: 0,
        posted: 100,
        debited: 0,
        available: 100,
        expired: 0,
        expiringByDate: [],
        pendingByDate: [],
      },
    ],
    ledger,
    segments: [],
    events,
    preferences: [],
    identifiers: [],
    coupons: [],
    tags: [],
  };
}

async function openTimelineEvent(user: ReturnType<typeof userEvent.setup>, title: string) {
  await user.click(screen.getByRole("button", { name: new RegExp(title) }));
}

async function openLedgerHistory(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: /View All/ }));
}

describe("CustomerDetail — event and ledger links", () => {
  it("passes the event data loading state through to the selected event sheet", async () => {
    const user = userEvent.setup();
    render(<CustomerDetail data={createCustomerData()} eventDataLoading />);

    await openTimelineEvent(user, linkedEvent.title);
    await user.click(screen.getByRole("tab", { name: "Event Data" }));

    const panel = document.getElementById("tabpanel-eventData");
    expect(panel).not.toBeNull();
    expect(panel!.querySelectorAll('[class*="animate-pulse"]').length).toBeGreaterThan(0);
  });

  it("merges on-demand event data into the selected timeline event", async () => {
    const user = userEvent.setup();
    render(
      <CustomerDetail
        data={createCustomerData()}
        selectedEventData={{ eligibleAmount: { amount: 15, currencyTypeCode: "USD" } }}
      />
    );

    await openTimelineEvent(user, linkedEvent.title);

    expect(screen.getByRole("tab", { name: "Event Data" })).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Event Data" }));
    expect(screen.getByText(/"currencyTypeCode": "USD"/)).toBeInTheDocument();
  });

  it("resolves the selected event's matching ledger entry and surfaces no entry for an unmatched event", async () => {
    const onSelectedEventChange = vi.fn();
    const user = userEvent.setup();
    render(
      <CustomerDetail
        data={createCustomerData()}
        ledgerComplete
        onSelectedEventChange={onSelectedEventChange}
      />
    );

    await openTimelineEvent(user, linkedEvent.title);

    expect(onSelectedEventChange).toHaveBeenCalledWith(LINKED_EVENT_ID);
    expect(
      screen.getByRole("button", { name: `View ledger entry ${linkedLedgerEntry.entryId}` })
    ).toBeInTheDocument();
    // Same eventDateTime and adjacent array position as the expected entry —
    // must not be what the join resolves to.
    expect(
      screen.queryByRole("button", { name: `View ledger entry ${distractorLedgerEntry.entryId}` })
    ).not.toBeInTheDocument();

    await user.keyboard("{Escape}");
    await openTimelineEvent(user, unlinkedEvent.title);

    expect(onSelectedEventChange).toHaveBeenLastCalledWith(UNLINKED_EVENT_ID);
    expect(screen.queryByRole("button", { name: /View ledger entry/ })).not.toBeInTheDocument();
    expect(screen.getByText("No effect recorded")).toBeInTheDocument();
  });

  it("opens ledger history and dismisses event detail when following an event's ledger entry", async () => {
    const user = userEvent.setup();
    render(<CustomerDetail data={createCustomerData()} ledgerComplete />);

    await openTimelineEvent(user, linkedEvent.title);
    await user.click(
      screen.getByRole("button", { name: `View ledger entry ${linkedLedgerEntry.entryId}` })
    );

    expect(screen.getByRole("dialog", { name: "Transaction History" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: linkedEvent.title })).not.toBeInTheDocument();
  });

  it("opens a loaded ledger entry's event and dismisses ledger history", async () => {
    const user = userEvent.setup();
    render(<CustomerDetail data={createCustomerData()} ledgerComplete />);

    await openLedgerHistory(user);
    await user.click(screen.getByRole("button", { name: `View event ${LINKED_EVENT_ID}` }));

    expect(screen.getByRole("dialog", { name: linkedEvent.title })).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Transaction History" })).not.toBeInTheDocument();
  });

  it("does not navigate when a ledger entry references an event outside the loaded event set", async () => {
    const user = userEvent.setup();
    const unloadedLedgerEntry: LedgerEntry = {
      ...linkedLedgerEntry,
      entryId: "ple_99998888777766665555444433332222",
      referenceId: UNLOADED_EVENT_ID,
    };
    render(
      <CustomerDetail
        data={createCustomerData({ events: [linkedEvent], ledger: [unloadedLedgerEntry] })}
        ledgerComplete
      />
    );

    await openLedgerHistory(user);

    expect(
      screen.queryByRole("button", { name: `View event ${UNLOADED_EVENT_ID}` })
    ).not.toBeInTheDocument();
    await user.click(screen.getByText(`${UNLOADED_EVENT_ID.slice(0, 8)}…`));

    expect(screen.getByRole("dialog", { name: "Transaction History" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: linkedEvent.title })).not.toBeInTheDocument();
  });
});

describe("CustomerDetail — program referrals", () => {
  it("shows each membership's referral line and wires generate and referrer links", async () => {
    const user = userEvent.setup();
    const onGenerateReferralCode = vi.fn();
    const onViewCustomer = vi.fn();
    const data = createCustomerData();
    data.programs = [
      {
        customerProgramId: "cpr_1",
        programId: "prg_1",
        programCode: "coffee",
        programName: "Coffee Club",
        registrationDate: "2026-10-01",
        status: "ACTIVE",
        referredByCustomerId: "cus_referrer000000000000000000000",
        referralCount: 0,
      },
    ];
    render(
      <CustomerDetail
        data={data}
        onGenerateReferralCode={onGenerateReferralCode}
        onViewCustomer={onViewCustomer}
      />
    );

    await user.click(screen.getByRole("tab", { name: "Membership" }));
    await user.click(
      screen.getByRole("button", { name: "Generate referral code for Coffee Club" })
    );
    expect(onGenerateReferralCode).toHaveBeenCalledWith(data.programs[0]);

    await user.click(
      screen.getByRole("button", { name: "View customer cus_referrer000000000000000000000" })
    );
    expect(onViewCustomer).toHaveBeenCalledWith("cus_referrer000000000000000000000");
  });
});

describe("CustomerDetail — statements tab (api#2695 slice 4b)", () => {
  it("adds a Statements tab that mounts its panel only when opened", async () => {
    const user = userEvent.setup();
    render(
      <CustomerDetail
        data={createCustomerData()}
        statementsPanel={<p>Statements panel content</p>}
      />
    );

    // Not mounted until opened, so the Hub sends no statements request for a closed tab.
    expect(screen.queryByText("Statements panel content")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "More customer sections" }));
    await user.click(screen.getByRole("menuitem", { name: "Statements" }));
    expect(screen.getByRole("tab", { name: "Statements" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    expect(screen.getByText("Statements panel content")).toBeVisible();
  });

  it("has no Statements entry without a panel (a role without the statements scope)", async () => {
    const user = userEvent.setup();
    render(<CustomerDetail data={createCustomerData()} />);
    await user.click(screen.getByRole("button", { name: "More customer sections" }));
    expect(screen.queryByRole("menuitem", { name: "Statements" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Statements" })).not.toBeInTheDocument();
  });
});

describe("CustomerDetail — next best offer tab (H1)", () => {
  it("adds a Next best offer tab that mounts its panel only when opened", async () => {
    const user = userEvent.setup();
    render(
      <CustomerDetail
        data={createCustomerData()}
        nextBestOfferPanel={<p>Decisions panel content</p>}
      />
    );

    // Not mounted until opened, so the Hub sends no decisions request for a closed tab.
    expect(screen.queryByText("Decisions panel content")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "More customer sections" }));
    await user.click(screen.getByRole("menuitem", { name: "Next best offer" }));
    expect(screen.getByText("Decisions panel content")).toBeVisible();
  });

  it("has no Next best offer entry without a panel (the flag is off)", async () => {
    const user = userEvent.setup();
    render(<CustomerDetail data={createCustomerData()} />);
    await user.click(screen.getByRole("button", { name: "More customer sections" }));
    expect(screen.queryByRole("menuitem", { name: "Next best offer" })).not.toBeInTheDocument();
  });
});

describe("CustomerDetail — tab row (Nate, 11-18)", () => {
  it("keeps three tabs in the row and lists the rest under More", async () => {
    const user = userEvent.setup();
    render(<CustomerDetail data={createCustomerData()} statementsPanel={<p>Statements</p>} />);

    const row = screen.getByRole("tablist", { name: "Customer detail sections" });
    expect(
      within(row)
        .getAllByRole("tab")
        .map((tab) => tab.textContent)
    ).toEqual(["Overview", "Membership", "Status"]);
    await user.click(screen.getByRole("button", { name: "More customer sections" }));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      "Promotions",
      "Preferences",
      "Statements",
    ]);
  });

  it("opens a section picked from More", async () => {
    const user = userEvent.setup();
    render(<CustomerDetail data={createCustomerData()} />);

    await user.click(screen.getByRole("button", { name: "More customer sections" }));
    await user.click(screen.getByRole("menuitem", { name: "Preferences" }));
    expect(screen.getByRole("tabpanel", { name: "Preferences" })).toBeVisible();
    expect(document.getElementById("tabpanel-overview")).not.toBeVisible();
  });
});

describe("CustomerDetail — tier and badge cards (Nate, 11-18)", () => {
  const tierEntry: CustomerTierEntry = {
    tierId: "tie_aaaabbbbccccddddeeeeffff00001111",
    tierCode: "GOLD",
    tierName: "Gold",
    tierRank: 1,
    startDateTime: "2026-01-01T10:00:00Z",
    active: true,
    lifetimeTier: false,
    trialTier: false,
    issuedDateTime: "2026-01-01T10:00:00Z",
    cancelled: false,
  };
  const badgeEntry: CustomerBadgeEntry = {
    badgeId: "bdg_aaaabbbbccccddddeeeeffff00001111",
    badgeCode: "FIRST",
    badgeName: "First visit",
    badgeType: "ACHIEVEMENT",
    badgeRank: 1,
    startDateTime: "2026-01-01T10:00:00Z",
    active: true,
    issuedDateTime: "2026-01-01T10:00:00Z",
    issuedReason: "Welcome",
    cancelled: false,
  };

  it("shows both cards while it is not known whether the programs define any", () => {
    render(<CustomerDetail data={createCustomerData()} />);
    expect(screen.getByText("Tier Status")).toBeInTheDocument();
    expect(screen.getByText("Badges")).toBeInTheDocument();
  });

  it("hides both cards when the member's programs define no tiers and no badges", () => {
    render(
      <CustomerDetail data={createCustomerData()} tiersDefined={false} badgesDefined={false} />
    );
    expect(screen.queryByText("Tier Status")).not.toBeInTheDocument();
    expect(screen.queryByText("Badges")).not.toBeInTheDocument();
    // The balance card stays.
    expect(screen.getAllByText("Points").length).toBeGreaterThan(0);
  });

  it("hides each card on its own", () => {
    render(<CustomerDetail data={createCustomerData()} tiersDefined={false} badgesDefined />);
    expect(screen.queryByText("Tier Status")).not.toBeInTheDocument();
    expect(screen.getByText("Badges")).toBeInTheDocument();
  });

  // jsdom can't measure layout, so these pin the classes that do it: grid rows stretch their
  // cells, each cell and card fills its cell's height, and the column count follows the cards.
  function cardGrid(): HTMLElement {
    const balance = screen.getByRole("status", { name: /^Points:/ });
    return balance.parentElement!.parentElement!;
  }

  it("gives every card the full height of its row (Nate, 10:02 AM CT)", () => {
    render(<CustomerDetail data={createCustomerData()} />);
    for (const name of [/^Tier Status:/, /^Badges:/, /^Points:/]) {
      const card = screen.getByRole("status", { name });
      expect(card).toHaveClass("h-full");
      expect(card.parentElement).toHaveClass("h-full");
    }
    expect(cardGrid()).toHaveClass("md:grid-cols-3");
  });

  it("stretches a lone card across the full width", () => {
    render(
      <CustomerDetail data={createCustomerData()} tiersDefined={false} badgesDefined={false} />
    );
    expect(cardGrid().className).not.toMatch(/md:grid-cols-[23]/);
  });

  it("splits two cards into two equal columns", () => {
    render(<CustomerDetail data={createCustomerData()} tiersDefined={false} badgesDefined />);
    expect(cardGrid()).toHaveClass("md:grid-cols-2");
  });

  it("ignores cancelled tiers and badges when deciding to keep a card", () => {
    const data = {
      ...createCustomerData(),
      tiers: [{ ...tierEntry, active: false, cancelled: true }],
      badges: [{ ...badgeEntry, active: false, cancelled: true }],
    };
    render(<CustomerDetail data={data} tiersDefined={false} badgesDefined={false} />);
    expect(screen.queryByText("Tier Status")).not.toBeInTheDocument();
    expect(screen.queryByText("Badges")).not.toBeInTheDocument();
  });

  it("keeps a card for a member who holds a tier or badge anyway", () => {
    const data = { ...createCustomerData(), tiers: [tierEntry], badges: [badgeEntry] };
    render(<CustomerDetail data={data} tiersDefined={false} badgesDefined={false} />);
    expect(screen.getByText("Tier Status")).toBeInTheDocument();
    expect(screen.getByText("Badges")).toBeInTheDocument();
  });
});

describe("CustomerDetail — below-header slot (Nate, 11-21)", () => {
  it("renders the slot right after the member header, before the status cards", () => {
    render(
      <CustomerDetail
        data={createCustomerData()}
        belowHeader={<section aria-label="Fraud cases">Fraud</section>}
      />
    );
    const header = screen.getByRole("banner");
    const slot = screen.getByRole("region", { name: "Fraud cases" });
    expect(header.nextElementSibling).toContainElement(slot);
    expect(header.compareDocumentPosition(slot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
