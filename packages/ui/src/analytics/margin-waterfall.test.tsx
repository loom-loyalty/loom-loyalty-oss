import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { MarginWaterfall } from "./margin-waterfall";

const props = {
  title: "Maya, Gold member",
  start: { label: "Spent this year", amount: 4180 },
  steps: [
    { label: "Cost of goods", amount: -2425 },
    { label: "Free drinks on 2-for-1 days", amount: -1560 },
    { label: "Points she'll likely redeem", amount: -410 },
  ],
  totalLabel: "After rewards",
};

describe("MarginWaterfall", () => {
  it("computes the running total and shows a loss with a true minus sign", () => {
    render(<MarginWaterfall {...props} />);
    const chart = screen.getByRole("img");
    expect(chart).toHaveAccessibleName(
      "Maya, Gold member: Spent this year $4,180, Cost of goods −$2,425, Free drinks on 2-for-1 days −$1,560, Points she'll likely redeem −$410, After rewards −$215"
    );
    expect(screen.getByText("−$215")).toHaveClass("text-destructive");
  });

  it("shows a positive total without the loss styling", () => {
    render(
      <MarginWaterfall
        {...props}
        start={{ label: "Spent this year", amount: 1920 }}
        steps={[{ label: "Cost of goods", amount: -1110 }]}
      />
    );
    expect(screen.getByText("$810")).not.toHaveClass("text-destructive");
  });

  it("hides bars past visibleBars without removing them from the layout", () => {
    render(<MarginWaterfall {...props} visibleBars={2} />);
    const hiddenRow = screen.getByText("Free drinks on 2-for-1 days").closest("[aria-hidden]");
    expect(hiddenRow).toHaveClass("invisible");
    expect(screen.getByText("Cost of goods").closest("[aria-hidden]")).toBeNull();
    expect(screen.getByRole("img")).toHaveAccessibleName(
      "Maya, Gold member: Spent this year $4,180, Cost of goods −$2,425"
    );
  });
});
