import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { OfferMarginCheck } from "./offer-margin-check";

describe("OfferMarginCheck", () => {
  it("shows the floor and marks each offer Held or Clears", () => {
    render(
      <OfferMarginCheck
        title="Offers for Maya"
        floorLabel="Margin floor 30%"
        floorDetail="Set by your team · override with a note"
        offers={[
          { name: "25% off any drink", status: "held", detail: "Below your floor" },
          { name: "Double points on whole-bean bags", status: "clears", detail: "About +$0.40" },
        ]}
      />
    );
    expect(screen.getByText("Margin floor 30%")).toBeVisible();
    const [held, clears] = screen.getAllByRole("listitem");
    expect(within(held as HTMLElement).getByText("Held")).toBeVisible();
    expect(within(clears as HTMLElement).getByText("Clears")).toBeVisible();
  });
});
