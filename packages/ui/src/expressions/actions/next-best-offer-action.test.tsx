// E1, E2 and E9 for the issueNextBestOffer editor: one picker searches offers and
// promotions together and stores the id and the code; candidates show by name and
// kind; a deleted record or an unknown kind still renders; the fallback can only be
// a candidate; and removing the fallback's candidate clears it.

import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

interface PickerProps {
  options?: Array<{ id: string; name: string; secondaryText?: string }>;
  value?: string;
  onValueChange?: (id: string) => void;
  onSearchChange?: (value: string) => void;
  entityLabel: string;
}

const pickers: Record<string, PickerProps> = {};

vi.mock("../../forms/entity-select-box", () => ({
  EntitySelectBox: (p: PickerProps) => {
    pickers[p.entityLabel] = p;
    return null;
  },
}));

const OFFERS = [
  { offerId: "cofr_1", code: "FREE_COFFEE", name: "Free coffee", type: "COUPON" },
  { offerId: "xofr_1", code: "GIFT_25", name: "$25 gift card", type: "EXTERNAL" },
];
const TARGETS = [{ targetId: "etgt_1", code: "SUMMER", name: "Summer promo" }];
const offerSearch = vi.fn();
const targetSearch = vi.fn();

vi.mock("../../forms/offer-field/use-offer-field.js", () => ({
  useOfferField: () => ({
    offers: OFFERS,
    isLoading: false,
    searchValue: "",
    setSearchValue: offerSearch,
    findOffer: (id: string) => OFFERS.find((o) => o.offerId === id),
  }),
}));

vi.mock("../../forms/target-field/use-target-field.js", () => ({
  useTargetField: () => ({
    targets: TARGETS,
    // The rows the current search shows, as the real hook's options (id: targetId ?? code).
    options: TARGETS.map((t) => ({ id: t.targetId ?? t.code, name: t.name })),
    isLoading: false,
    searchValue: "",
    setSearchValue: targetSearch,
    findTarget: (id: string) => TARGETS.find((t) => t.targetId === id),
  }),
}));

const { NextBestOfferActionComponent } = await import("./next-best-offer-action");

function renderWith(value: Record<string, unknown>) {
  const onChange = vi.fn();
  render(<NextBestOfferActionComponent value={value as never} onChange={onChange} />);
  return onChange;
}

describe("NextBestOfferActionComponent", () => {
  it("E1: one picker lists offers and promotions together, with their kind", () => {
    renderWith({ candidates: [] });
    const picker = pickers["Candidate"]!;
    expect(picker.options?.map((o) => o.name)).toEqual([
      "Free coffee",
      "$25 gift card",
      "Summer promo",
    ]);
    expect(picker.options?.map((o) => o.secondaryText)).toEqual([
      "Coupon offer · FREE_COFFEE",
      "External offer · GIFT_25",
      "Promotion · SUMMER",
    ]);
  });

  it("E1: searching filters offers and promotions at once", () => {
    renderWith({ candidates: [] });
    pickers["Candidate"]!.onSearchChange?.("sum");
    expect(offerSearch).toHaveBeenCalledWith("sum");
    expect(targetSearch).toHaveBeenCalledWith("sum");
  });

  it("E1: picking stores the kind, the id and the code", () => {
    const onChange = renderWith({ candidates: [] });
    pickers["Candidate"]!.onValueChange?.("TARGET:etgt_1");
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        candidates: [{ kind: "TARGET", targetId: "etgt_1", targetCode: "SUMMER" }],
      })
    );
    pickers["Candidate"]!.onValueChange?.("EXTERNAL_OFFER:xofr_1");
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        candidates: [{ kind: "EXTERNAL_OFFER", externalOfferId: "xofr_1", offerCode: "GIFT_25" }],
      })
    );
  });

  it("E1: a rule with an offer and a promotion shows both by name and kind", () => {
    renderWith({
      candidates: [
        { kind: "COUPON_OFFER", couponOfferId: "cofr_1", offerCode: "FREE_COFFEE" },
        { kind: "TARGET", targetId: "etgt_1", targetCode: "SUMMER" },
      ],
    });
    const list = screen.getByRole("list", { name: "Candidates" });
    expect(within(list).getByText("Free coffee")).toBeInTheDocument();
    expect(within(list).getByText("Summer promo")).toBeInTheDocument();
    expect(within(list).getByText("Coupon offer")).toBeInTheDocument();
    expect(within(list).getByText("Promotion")).toBeInTheDocument();
  });

  it("doesn't offer a candidate that is already in the list", () => {
    renderWith({
      candidates: [{ kind: "COUPON_OFFER", couponOfferId: "cofr_1", offerCode: "FREE_COFFEE" }],
    });
    expect(pickers["Candidate"]!.options?.map((o) => o.name)).toEqual([
      "$25 gift card",
      "Summer promo",
    ]);
  });

  it("E9: a deleted record shows its code, and an unknown kind shows as itself", () => {
    renderWith({
      candidates: [
        { kind: "COUPON_OFFER", offerCode: "GONE" },
        { kind: "BUNDLE", bundleCode: "B1" },
      ],
    });
    const list = screen.getByRole("list", { name: "Candidates" });
    expect(within(list).getByText("GONE")).toBeInTheDocument();
    expect(within(list).getByText("Unknown candidate")).toBeInTheDocument();
    expect(within(list).getByText("BUNDLE")).toBeInTheDocument();
  });

  it("E2: the fallback can only be one of the candidates", () => {
    renderWith({
      candidates: [
        { kind: "COUPON_OFFER", couponOfferId: "cofr_1", offerCode: "FREE_COFFEE" },
        { kind: "TARGET", targetId: "etgt_1", targetCode: "SUMMER" },
      ],
    });
    expect(pickers["Fallback"]!.options?.map((o) => o.name)).toEqual([
      "Free coffee",
      "Summer promo",
    ]);
  });

  it("E2: removing the fallback's candidate clears the fallback", () => {
    const onChange = renderWith({
      candidates: [
        { kind: "COUPON_OFFER", couponOfferId: "cofr_1", offerCode: "FREE_COFFEE" },
        { kind: "TARGET", targetId: "etgt_1", targetCode: "SUMMER" },
      ],
      fallbackOffer: { kind: "COUPON_OFFER", couponOfferId: "cofr_1", offerCode: "FREE_COFFEE" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Remove Free coffee" }));
    const next = onChange.mock.lastCall?.[0];
    expect(next.candidates).toEqual([{ kind: "TARGET", targetId: "etgt_1", targetCode: "SUMMER" }]);
    expect(next.fallbackOffer).toBeUndefined();
  });

  it("E2: shows what still blocks saving", () => {
    renderWith({ candidates: [{ kind: "TARGET", targetId: "etgt_1", targetCode: "SUMMER" }] });
    expect(screen.getByText("Add at least 2 candidates.")).toBeInTheDocument();
  });

  it("E2: keeps the problems region mounted, so a new problem is announced (review f22)", () => {
    const two = [
      { kind: "TARGET", targetId: "etgt_1", targetCode: "SUMMER" },
      { kind: "COUPON_OFFER", couponOfferId: "cofr_1", offerCode: "FREE_COFFEE" },
    ];
    renderWith({ candidates: two });
    const region = screen.getByRole("status", { name: "Problems with this action" });
    expect(region).toBeEmptyDOMElement();
  });

  it("E2: an out-of-range confidence marks its field and points to the message (review f22)", () => {
    renderWith({ candidates: [], minConfidence: 1.5 });
    const input = screen.getByLabelText("Minimum confidence");
    expect(input).toHaveAttribute("aria-invalid", "true");
    const region = screen.getByRole("status", { name: "Problems with this action" });
    expect(input.getAttribute("aria-describedby")).toBe(region.id);
    expect(region).toHaveTextContent("Minimum confidence must be between 0 and 1.");
  });

  it("clears the optional fallback (Codex review)", () => {
    const onChange = renderWith({
      candidates: [
        { kind: "TARGET", targetId: "etgt_1", targetCode: "SUMMER" },
        { kind: "COUPON_OFFER", couponOfferId: "cofr_1", offerCode: "FREE_COFFEE" },
      ],
      fallbackOffer: { kind: "TARGET", targetId: "etgt_1", targetCode: "SUMMER" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Clear fallback" }));
    const next = onChange.mock.lastCall?.[0];
    expect(next).not.toHaveProperty("fallbackOffer");
    expect(next.candidates).toHaveLength(2);
  });

  it("offers no Clear fallback while there is none", () => {
    renderWith({ candidates: [] });
    expect(screen.queryByRole("button", { name: "Clear fallback" })).not.toBeInTheDocument();
  });

  it("sets the model and the minimum confidence", () => {
    const onChange = renderWith({ candidates: [] });
    fireEvent.change(screen.getByLabelText("Minimum confidence"), { target: { value: "0.4" } });
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ minConfidence: 0.4 }));
  });

  it("clearing the minimum confidence removes it", () => {
    const onChange = renderWith({ candidates: [], minConfidence: 0.4 });
    fireEvent.change(screen.getByLabelText("Minimum confidence"), { target: { value: "" } });
    expect(onChange.mock.lastCall?.[0]).not.toHaveProperty("minConfidence");
  });
});
