// E1 (verification finding): a candidate keeps its name while the author searches.
// The offer and promotion lists hold only the current search's results, so a name the
// editor has already shown must not flip back to a code when a search hides its record.

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const lists = vi.hoisted(() => ({
  offers: [] as Array<{ offerId: string; code: string; name: string; type: string }>,
  targets: [] as Array<{ targetId: string; code: string; name: string }>,
  targetOptions: [] as Array<{ id: string; name: string }>,
}));

interface PickerProps {
  entityLabel: string;
  options?: Array<{ id: string; name: string }>;
}
const pickers: Record<string, PickerProps> = {};

vi.mock("../../forms/entity-select-box", () => ({
  EntitySelectBox: (p: PickerProps) => {
    pickers[p.entityLabel] = p;
    return null;
  },
}));
vi.mock("../../forms/offer-field/use-offer-field.js", () => ({
  useOfferField: () => ({
    offers: lists.offers,
    isLoading: false,
    searchValue: "",
    setSearchValue: vi.fn(),
    findOffer: () => undefined,
  }),
}));
vi.mock("../../forms/target-field/use-target-field.js", () => ({
  useTargetField: () => ({
    targets: lists.targets,
    options: lists.targetOptions,
    isLoading: false,
    searchValue: "",
    setSearchValue: vi.fn(),
    findTarget: () => undefined,
  }),
}));

const { NextBestOfferActionComponent } = await import("./next-best-offer-action");

const value = {
  candidates: [
    { kind: "COUPON_OFFER", couponOfferId: "cofr_1", offerCode: "FREE_COFFEE" },
    { kind: "COUPON_OFFER", couponOfferId: "cofr_2", offerCode: "GIFT_25" },
  ],
  synchronous: false,
} as never;

describe("NextBestOfferActionComponent names", () => {
  it("keeps a candidate's name once shown, when a search no longer lists its record", () => {
    lists.offers = [
      { offerId: "cofr_1", code: "FREE_COFFEE", name: "Free coffee", type: "COUPON" },
      { offerId: "cofr_2", code: "GIFT_25", name: "$25 gift card", type: "COUPON" },
    ];
    const { rerender } = render(<NextBestOfferActionComponent value={value} onChange={vi.fn()} />);
    expect(screen.getByText("Free coffee")).toBeInTheDocument();

    // The author searches "gift": only the gift card is listed now.
    lists.offers = [{ offerId: "cofr_2", code: "GIFT_25", name: "$25 gift card", type: "COUPON" }];
    rerender(<NextBestOfferActionComponent value={value} onChange={vi.fn()} />);

    expect(screen.getByText("Free coffee")).toBeInTheDocument();
    expect(screen.queryByText("FREE_COFFEE")).not.toBeInTheDocument();
  });
});

describe("NextBestOfferActionComponent search", () => {
  it("narrows promotions with the search, as it narrows offers (Codex review)", () => {
    lists.offers = [];
    // Every promotion loaded so far, but only Winter matches the search.
    lists.targets = [
      { targetId: "etgt_1", code: "SUMMER", name: "Summer promo" },
      { targetId: "etgt_2", code: "WINTER", name: "Winter promo" },
    ];
    lists.targetOptions = [{ id: "etgt_2", name: "Winter promo" }];
    render(<NextBestOfferActionComponent value={{ candidates: [] } as never} onChange={vi.fn()} />);

    expect(pickers["Candidate"]?.options?.map((o) => o.name)).toEqual(["Winter promo"]);
  });
});
