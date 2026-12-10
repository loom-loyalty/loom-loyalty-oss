import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { MeasureBindingProposal } from "../measure-binding-proposal";

const bindings = [
  { source: "sub", meaning: "Sales before discount", confidence: "96% sure" },
  { source: "cogs", meaning: "Cost", estimated: true, note: "Missing on 38% of sales." },
];

describe("MeasureBindingProposal", () => {
  it("lists each field with its meaning, confidence or Estimated flag", () => {
    render(<MeasureBindingProposal title="Money fields" bindings={bindings} />);
    expect(screen.getByText("Sales before discount")).toBeVisible();
    expect(screen.getByText("96% sure")).toBeVisible();
    expect(screen.getByText("Estimated")).toBeVisible();
    expect(screen.getByText("Missing on 38% of sales.")).toBeVisible();
  });

  it("styles a passed check and a failed check differently", () => {
    const { rerender } = render(
      <MeasureBindingProposal
        title="Money fields"
        bindings={bindings}
        check={{ label: "Adds up on 9,812 of 9,830 sales", passed: true }}
      />
    );
    expect(screen.getByText("Adds up on 9,812 of 9,830 sales")).toHaveClass("bg-status-active-bg");
    rerender(
      <MeasureBindingProposal
        title="Money fields"
        bindings={bindings}
        check={{ label: "Adds up on 7,140 of 9,830 sales", passed: false }}
      />
    );
    expect(screen.getByText("Adds up on 7,140 of 9,830 sales")).toHaveClass("bg-status-pending-bg");
  });
});
