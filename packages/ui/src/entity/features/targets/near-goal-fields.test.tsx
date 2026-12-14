import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  NearGoalFields,
  nearGoalBlocksUpdate,
  nearGoalPayload,
  nearGoalRemoved,
} from "./near-goal-fields.js";

describe("nearGoalPayload", () => {
  it("sends both fields when a nudge is set", () => {
    expect(nearGoalPayload({ type: "AMOUNT_REMAINING", value: 80 })).toEqual({
      nearGoalType: "AMOUNT_REMAINING",
      nearGoalValue: 80,
    });
  });

  it("sends nothing when there is no nudge or no value", () => {
    expect(nearGoalPayload({ type: "" })).toEqual({});
    expect(nearGoalPayload({ type: "PERCENT_REACHED" })).toEqual({});
  });
});

describe("nearGoalRemoved", () => {
  it("is true only when a saved nudge is left out of the update", () => {
    expect(nearGoalRemoved({ nearGoalType: "AMOUNT_REMAINING" }, {})).toBe(true);
    expect(
      nearGoalRemoved({ nearGoalType: "AMOUNT_REMAINING" }, { nearGoalType: "PERCENT_REACHED" })
    ).toBe(false);
    expect(nearGoalRemoved({ nearGoalType: null }, {})).toBe(false);
    expect(nearGoalRemoved(undefined, {})).toBe(false);
  });
});

describe("nearGoalBlocksUpdate", () => {
  const stored = { nearGoalType: "AMOUNT_REMAINING", nearGoalValue: 80 };
  it("is true when the goal drops to the amount left, or the target turns capping", () => {
    expect(nearGoalBlocksUpdate(stored, { targetValue: 80 })).toBe(true);
    expect(nearGoalBlocksUpdate(stored, { targetValue: 400, cappingTarget: true })).toBe(true);
    expect(
      nearGoalBlocksUpdate(
        { nearGoalType: "PERCENT_REACHED", nearGoalValue: 90 },
        { cappingTarget: true }
      )
    ).toBe(true);
  });
  it("is false otherwise", () => {
    expect(nearGoalBlocksUpdate(stored, { targetValue: 400 })).toBe(false);
    expect(
      nearGoalBlocksUpdate(
        { nearGoalType: "PERCENT_REACHED", nearGoalValue: 90 },
        { targetValue: 10 }
      )
    ).toBe(false);
    expect(nearGoalBlocksUpdate(undefined, { targetValue: 1 })).toBe(false);
  });
});

describe("NearGoalFields", () => {
  it("shows no value field and says what a nudge does when there is none", () => {
    render(<NearGoalFields value={{ type: "" }} onChange={vi.fn()} targetValue={400} />);
    expect(screen.getByLabelText(/Nudge when close/i)).toBeInTheDocument();
    expect(document.querySelector("#near-goal-value")).toBeNull();
    expect(screen.getByText(/near-goal event can message the member/i)).toBeInTheDocument();
  });

  it("shows where an amount-left nudge fires for the goal", () => {
    render(
      <NearGoalFields
        value={{ type: "AMOUNT_REMAINING", value: 80 }}
        onChange={vi.fn()}
        targetValue={400}
      />
    );
    expect(screen.getByLabelText(/^Amount left$/i)).toHaveValue(80);
    expect(screen.getByText(/when they reach 320 of 400/i)).toBeInTheDocument();
  });

  it("shows where a percent nudge fires and reports a changed value", () => {
    const onChange = vi.fn();
    render(
      <NearGoalFields
        value={{ type: "PERCENT_REACHED", value: 75 }}
        onChange={onChange}
        targetValue={400}
      />
    );
    expect(screen.getByText(/when they reach 300 of 400/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^Percent reached$/i), { target: { value: "90" } });
    expect(onChange).toHaveBeenCalledWith({ type: "PERCENT_REACHED", value: 90 });
  });
});
