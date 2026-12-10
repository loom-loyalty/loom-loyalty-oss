import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { HoldoutResultCard } from "./holdout-result-card";

describe("HoldoutResultCard", () => {
  it("shows both groups, the lift and the badge", () => {
    render(
      <HoldoutResultCard
        title="Double points on whole-bean bags"
        measureLabel="Margin per member a month"
        treatment={{ label: "Got the offer", value: 4.12 }}
        holdout={{ label: "Hold-out", value: 3.74 }}
        liftLabel="+$0.38"
        liftDetail="margin per member a month, after rewards and offer cost"
        formatValue={(v) => `$${v.toFixed(2)}`}
        badge="Illustrative"
        rollupLabel="About $4,300 a month across the 2,304 who got it"
      />
    );
    expect(screen.getByText("About $4,300 a month across the 2,304 who got it")).toBeVisible();
    expect(screen.getByRole("heading", { name: "Double points on whole-bean bags" })).toBeVisible();
    expect(screen.getByText("$4.12")).toBeVisible();
    expect(screen.getByText("$3.74")).toBeVisible();
    expect(screen.getByText("+$0.38")).toBeVisible();
    expect(screen.getByText("Illustrative")).toBeVisible();
  });

  it("styles a loss against the hold-out as a loss, not a win", () => {
    render(
      <HoldoutResultCard
        title="25% off any drink"
        measureLabel="Margin per member a month"
        treatment={{ label: "Got the offer", value: 3.36 }}
        holdout={{ label: "Hold-out", value: 3.74 }}
        liftLabel="−$0.38"
        liftDetail="margin per member a month"
        formatValue={(v) => `$${v.toFixed(2)}`}
      />
    );
    expect(screen.getByText("−$0.38")).toHaveClass("text-status-error-fg");
    expect(screen.getByText("−$0.38")).not.toHaveClass("text-status-active-fg");
  });
});
