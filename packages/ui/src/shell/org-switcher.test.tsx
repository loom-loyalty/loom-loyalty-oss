import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { OrgSwitcher } from "./org-switcher";

const noop = () => undefined;

describe("OrgSwitcher", () => {
  it("labels the current organization when it carries a label, like a prospect demo", () => {
    render(
      <OrgSwitcher
        organizations={[
          { id: "o1", name: "Harborline Demo", code: "demo-harborline", label: "Demo" },
        ]}
        currentOrgId="o1"
        onSelect={noop}
      />
    );
    expect(screen.getByText("Harborline Demo")).toBeInTheDocument();
    expect(screen.getByText("Demo")).toBeInTheDocument();
  });

  it("names the label in the switch button for screen readers", () => {
    render(
      <OrgSwitcher
        organizations={[
          { id: "o1", name: "Harborline Demo", code: "demo-harborline", label: "Demo" },
          { id: "o2", name: "Acme", code: "acme" },
        ]}
        currentOrgId="o1"
        onSelect={noop}
      />
    );
    expect(screen.getByRole("button", { name: /Switch organization/ })).toHaveTextContent(
      "Harborline DemoDemo"
    );
  });

  it("shows no label for an ordinary organization", () => {
    render(
      <OrgSwitcher
        organizations={[{ id: "o2", name: "Acme", code: "acme" }]}
        currentOrgId="o2"
        onSelect={noop}
      />
    );
    expect(screen.queryByText("Demo")).not.toBeInTheDocument();
  });
});
