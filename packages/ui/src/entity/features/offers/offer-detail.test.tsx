import type { Offer } from "@loom-loyalty/sdk";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { OfferDetail } from "./offer-detail";

const couponOffer = { offerId: "offer-1", code: "SPRING", name: "Spring", type: "COUPON" } as Offer;
const coupons = [{ id: "c1", code: "CODE1", offerId: "offer-1", status: "ACTIVE" }];

describe("OfferDetail coupon table", () => {
  it("shows the coupon page footer when the caller pages coupons on the server", () => {
    render(
      <OfferDetail
        offer={couponOffer}
        coupons={coupons}
        couponsPagination={{
          page: 2,
          pageSize: 25,
          total: 60,
          onPageChange: vi.fn(),
          onPageSizeChange: vi.fn(),
        }}
      />
    );

    expect(screen.getByText("Rows per page")).toBeInTheDocument();
    expect(screen.getByText(/of 60 results/)).toBeInTheDocument();
  });

  it("leaves the coupon table unpaged without couponsPagination", () => {
    render(<OfferDetail offer={couponOffer} coupons={coupons} />);

    expect(screen.getByText("CODE1")).toBeInTheDocument();
    expect(screen.queryByText("Rows per page")).not.toBeInTheDocument();
  });
});

describe("OfferDetail limits (brief: offer-per-member-limit-clear-in-hub)", () => {
  it("4: a 0 or missing per-member limit reads Unlimited", () => {
    const { unmount } = render(
      <OfferDetail offer={{ ...couponOffer, maxOfferRedemptions: 0 } as Offer} coupons={[]} />
    );
    expect(screen.getByText("Limit per member").nextSibling?.textContent).toBe("Unlimited");
    unmount();
    render(<OfferDetail offer={couponOffer} coupons={[]} />);
    expect(screen.getByText("Limit per member").nextSibling?.textContent).toBe("Unlimited");
  });

  it("4: a limit of 1 reads '1 per member'", () => {
    render(
      <OfferDetail offer={{ ...couponOffer, maxOfferRedemptions: 1 } as Offer} coupons={[]} />
    );
    expect(screen.getByText("1 per member")).toBeInTheDocument();
  });

  it("9: uses per coupon reads 1 when missing", () => {
    render(<OfferDetail offer={couponOffer} coupons={[]} />);
    expect(screen.getByText("Uses per coupon").nextSibling?.textContent).toBe("1");
  });
});
