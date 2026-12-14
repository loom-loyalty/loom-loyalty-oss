/**
 * CustomerSearchBar: the one-box mode (box up front, per-field search under
 * "More filters", extra header controls) and the classic multi-field mode.
 */

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { CustomerSearchBar } from "./customer-search-bar.js";
import { DEFAULT_CUSTOMER_SEARCH_FILTERS } from "./types.js";

function renderBar(props: Partial<Parameters<typeof CustomerSearchBar>[0]> = {}) {
  const onChange = vi.fn();
  const onQueryChange = vi.fn();
  render(
    <CustomerSearchBar
      value={DEFAULT_CUSTOMER_SEARCH_FILTERS}
      onChange={onChange}
      onClear={vi.fn()}
      hasActiveCriteria={false}
      query=""
      onQueryChange={onQueryChange}
      {...props}
    />
  );
  return { onChange, onQueryChange };
}

describe("CustomerSearchBar one-box mode", () => {
  it("leads with one labelled box and hides the per-field search", async () => {
    const { onQueryChange } = renderBar();
    const box = screen.getByLabelText("Name, email or phone");
    await userEvent.type(box, "S");
    expect(onQueryChange).toHaveBeenCalledWith("S");
    expect(screen.getByLabelText("First name")).not.toBeVisible();
    expect(screen.getByLabelText("Match mode")).not.toBeVisible();
  });

  it("shows the per-field search and match mode under More filters", async () => {
    const { onChange } = renderBar();
    const toggle = screen.getByRole("button", { name: /more filters/i });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    await userEvent.type(screen.getByLabelText("Company"), "A");
    expect(onChange).toHaveBeenCalledWith("companyName", "A");
    expect(screen.getByLabelText("Match mode")).toBeVisible();
  });

  it("renders the header slot in the header strip", () => {
    renderBar({ headerSlot: <span>Program picker here</span> });
    expect(screen.getByText("Program picker here")).toBeInTheDocument();
  });
});

describe("CustomerSearchBar one-box hint", () => {
  it("says the fields wait for an empty box while the box has a search", async () => {
    renderBar({ query: "Chen" });
    await userEvent.click(screen.getByRole("button", { name: /more filters/i }));
    expect(screen.getByText("These fields apply once the search box is empty.")).toBeVisible();
  });
});

describe("CustomerSearchBar classic mode", () => {
  it("shows every field and the match mode when no one-box props are passed", () => {
    render(
      <CustomerSearchBar
        value={DEFAULT_CUSTOMER_SEARCH_FILTERS}
        onChange={vi.fn()}
        onClear={vi.fn()}
        hasActiveCriteria={false}
      />
    );
    expect(screen.getByLabelText("First name")).toBeVisible();
    expect(screen.getByLabelText("Match mode")).toBeInTheDocument();
    expect(screen.queryByLabelText("Name, email or phone")).toBeNull();
    expect(screen.queryByRole("button", { name: /more filters/i })).toBeNull();
  });
});
