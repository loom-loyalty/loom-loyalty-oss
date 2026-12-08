import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { resetIntersectionObservers, triggerIntersection } from "../test/intersection-observer";
import { PopoverMultiSelect } from "./popover-multi-select";

describe("[audit] PopoverMultiSelect data-widget attrs", () => {
  it("renders data-widget='entity-multi-combobox' on the trigger", () => {
    const { container } = render(
      <PopoverMultiSelect options={[]} value={[]} onChange={() => {}} />
    );
    expect(container.querySelector('[data-widget="entity-multi-combobox"]')).not.toBeNull();
  });

  it("emits data-entity when entityType prop is provided", () => {
    const { container } = render(
      <PopoverMultiSelect options={[]} value={[]} onChange={() => {}} entityType="PROGRAM" />
    );
    const trigger = container.querySelector("[data-widget]");
    expect(trigger?.getAttribute("data-entity")).toBe("PROGRAM");
  });

  it("omits data-entity when entityType is not provided", () => {
    const { container } = render(
      <PopoverMultiSelect options={[]} value={[]} onChange={() => {}} />
    );
    const trigger = container.querySelector("[data-widget]");
    expect(trigger?.hasAttribute("data-entity")).toBe(false);
  });

  it("respects widgetType override", () => {
    const { container } = render(
      <PopoverMultiSelect
        options={[]}
        value={[]}
        onChange={() => {}}
        widgetType="program-multi-combobox"
      />
    );
    expect(container.querySelector('[data-widget="program-multi-combobox"]')).not.toBeNull();
  });
});

describe("[audit] PopoverMultiSelect async pagination", () => {
  afterEach(() => {
    resetIntersectionObservers();
  });

  function openPopover(container: HTMLElement) {
    const trigger = container.querySelector('[role="combobox"]');
    if (!trigger) throw new Error("trigger missing");
    fireEvent.click(trigger);
  }

  it("renders the sentinel only when hasNextPage is true", () => {
    const { container, rerender } = render(
      <PopoverMultiSelect options={[]} value={[]} onChange={() => {}} hasNextPage />
    );
    openPopover(container);
    expect(screen.queryByTestId("popover-multi-select-sentinel")).not.toBeNull();

    rerender(
      <PopoverMultiSelect options={[]} value={[]} onChange={() => {}} hasNextPage={false} />
    );
    expect(screen.queryByTestId("popover-multi-select-sentinel")).toBeNull();
  });

  it("fires onLoadMore when the sentinel intersects", () => {
    const onLoadMore = vi.fn();
    const { container } = render(
      <PopoverMultiSelect
        options={[]}
        value={[]}
        onChange={() => {}}
        hasNextPage
        onLoadMore={onLoadMore}
      />
    );
    openPopover(container);

    triggerIntersection(true);
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it("forwards typed text via onSearchChange when controlled", () => {
    const onSearchChange = vi.fn();
    const { container } = render(
      <PopoverMultiSelect
        options={[]}
        value={[]}
        onChange={() => {}}
        searchValue=""
        onSearchChange={onSearchChange}
      />
    );
    openPopover(container);

    const input = screen.getByPlaceholderText("Search...");
    fireEvent.change(input, { target: { value: "abc" } });

    expect(onSearchChange).toHaveBeenCalledWith("abc");
  });

  it("renders 'Loading more...' status when isFetchingNextPage is true", () => {
    const { container } = render(
      <PopoverMultiSelect
        options={[]}
        value={[]}
        onChange={() => {}}
        hasNextPage
        isFetchingNextPage
      />
    );
    openPopover(container);

    expect(screen.getByRole("status")).toHaveTextContent("Loading more...");
  });

  it("keeps badges visible when value's option is in lookupOptions but filtered out of options", () => {
    const { container } = render(
      <PopoverMultiSelect
        options={[{ value: "match", label: "Matching" }]}
        lookupOptions={[
          { value: "match", label: "Matching" },
          { value: "out", label: "Filtered Out" },
        ]}
        value={["out"]}
        onChange={() => {}}
      />
    );

    const trigger = container.querySelector('[role="combobox"]');
    expect(trigger).toHaveTextContent("Filtered Out");
  });

  it("retains badge labels when server-driven search wipes the option set", () => {
    const { container, rerender } = render(
      <PopoverMultiSelect
        options={[
          { value: "a", label: "Alpha" },
          { value: "b", label: "Beta" },
        ]}
        value={["a", "b"]}
        onChange={() => {}}
      />
    );

    const trigger = container.querySelector('[role="combobox"]');
    expect(trigger).toHaveTextContent("Alpha");
    expect(trigger).toHaveTextContent("Beta");

    // Server search rewrites options — neither selected value present.
    rerender(
      <PopoverMultiSelect
        options={[{ value: "z", label: "Zulu" }]}
        value={["a", "b"]}
        onChange={() => {}}
      />
    );

    expect(trigger).toHaveTextContent("Alpha");
    expect(trigger).toHaveTextContent("Beta");
  });
});

describe("PopoverMultiSelect pill tags and create choices (Progress & limits layout A)", () => {
  it("shows an option's tags inside its pill, in the warning tone", () => {
    render(
      <PopoverMultiSelect
        options={[
          {
            value: "d",
            label: "Daily limit",
            tags: ["Daily limit 1", "Registration"],
            tone: "warning",
          },
          { value: "v", label: "Visits" },
        ]}
        value={["d", "v"]}
        onChange={() => {}}
      />
    );
    const pill = screen.getByText("Daily limit").closest("[data-pill]");
    expect(pill).toHaveTextContent("Daily limit · Daily limit 1 · Registration");
    expect(pill?.getAttribute("data-tone")).toBe("warning");
    const plain = screen.getByText("Visits").closest("[data-pill]");
    expect(plain?.getAttribute("data-tone")).toBe("default");
    expect(screen.getByRole("button", { name: "Remove Daily limit" })).toBeTruthy();
  });

  it("shows every pill when maxVisibleBadges is Infinity", () => {
    const options = ["a", "b", "c", "d", "e"].map((v) => ({ value: v, label: `Target ${v}` }));
    render(
      <PopoverMultiSelect
        options={options}
        value={options.map((o) => o.value)}
        onChange={() => {}}
        maxVisibleBadges={Infinity}
      />
    );
    for (const o of options) expect(screen.getByText(o.label)).toBeTruthy();
    expect(screen.queryByText(/^\+\d+$/)).toBeNull();
  });

  it("offers each create choice and reports which one was picked", () => {
    const onCreateOption = vi.fn();
    render(
      <PopoverMultiSelect
        options={[{ value: "v", label: "Visits" }]}
        value={[]}
        onChange={() => {}}
        createOptions={[
          { key: "counter", label: "New counter" },
          { key: "daily-limit", label: "New limit: Daily limit" },
        ]}
        onCreateOption={onCreateOption}
      />
    );
    fireEvent.click(screen.getByRole("combobox"));
    fireEvent.click(screen.getByText("New limit: Daily limit"));
    expect(onCreateOption).toHaveBeenCalledWith("daily-limit");
  });

  it("tells a screen reader what is picked, with each pill's tags, even with an aria-label", () => {
    render(
      <PopoverMultiSelect
        id="counts"
        aria-label="Add 1 to"
        aria-describedby="hint"
        options={[
          { value: "d", label: "Daily limit", tags: ["Daily limit 1", "Registration"] },
          { value: "v", label: "Visits" },
        ]}
        value={["d", "v"]}
        onChange={() => {}}
      />
    );
    const trigger = screen.getByRole("combobox", { name: "Add 1 to" });
    const ids = (trigger.getAttribute("aria-describedby") ?? "").split(" ");
    expect(ids).toContain("hint");
    const summary = document.getElementById(ids.find((i) => i !== "hint")!);
    expect(summary?.textContent).toBe(
      "Selected: Daily limit (Daily limit 1, Registration), Visits"
    );
  });

  it("adds no summary when nothing is picked", () => {
    render(
      <PopoverMultiSelect
        aria-label="Add 1 to"
        options={[{ value: "v", label: "Visits" }]}
        value={[]}
        onChange={() => {}}
      />
    );
    expect(screen.getByRole("combobox").getAttribute("aria-describedby")).toBeNull();
  });

  it("removes nothing when disabled: no remove control, and Enter does nothing", () => {
    const onChange = vi.fn();
    const { container } = render(
      <PopoverMultiSelect
        options={[{ value: "v", label: "Visits" }]}
        value={["v"]}
        onChange={onChange}
        disabled
      />
    );
    expect(screen.queryByRole("button", { name: "Remove Visits" })).toBeNull();
    const pill = container.querySelector("[data-pill]") as HTMLElement;
    fireEvent.keyDown(pill, { key: "Enter" });
    fireEvent.click(pill);
    expect(onChange).not.toHaveBeenCalled();
  });
});
