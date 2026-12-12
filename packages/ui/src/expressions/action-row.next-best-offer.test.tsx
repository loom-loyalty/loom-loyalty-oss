// E4 (verification finding): a rule that already holds an Issue Next Best Offer action
// shows its real editor in the rule's action list, never "Unknown action type", and the
// action can be removed. This holds whatever the flag says: the flag only hides the
// action from the picker.

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("../forms/entity-select-box", () => ({ EntitySelectBox: () => null }));
vi.mock("../forms/offer-field/use-offer-field.js", () => ({
  useOfferField: () => ({
    offers: [],
    isLoading: false,
    searchValue: "",
    setSearchValue: vi.fn(),
    findOffer: () => undefined,
  }),
}));
vi.mock("../forms/target-field/use-target-field.js", () => ({
  useTargetField: () => ({
    targets: [],
    options: [],
    isLoading: false,
    searchValue: "",
    setSearchValue: vi.fn(),
    findTarget: () => undefined,
  }),
}));

const { ActionRow } = await import("./action-row");

const resolve = {
  programName: () => undefined,
  offerName: () => undefined,
  badgeName: () => undefined,
  tierName: () => undefined,
  targetName: () => undefined,
  eventRuleName: () => undefined,
  audienceName: () => undefined,
  fieldName: () => undefined,
};

describe("ActionRow — existing Issue Next Best Offer", () => {
  it("renders its editor, never as an unknown action, and can be removed", () => {
    const onRemove = vi.fn();
    render(
      <ActionRow
        action={{
          issueNextBestOffer: {
            candidates: [
              { kind: "TARGET", targetCode: "SUMMER" },
              { kind: "COUPON_OFFER", offerCode: "FREE_COFFEE" },
            ],
            synchronous: false,
          },
        }}
        index={0}
        expanded
        isLast
        resolve={resolve}
        onExpand={vi.fn()}
        onRemove={onRemove}
        onChange={vi.fn()}
      />
    );

    expect(screen.getAllByText("Issue Next Best Offer").length).toBeGreaterThan(0);
    expect(screen.queryByText(/Unknown action type/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Goal (optional)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove action 1" }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });
});
