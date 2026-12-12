import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { HasConsentExpression } from "../types";
import { HasConsentExpressionComponent } from "./has-consent-expression";

type HasConsentData = HasConsentExpression["hasConsent"];

describe("HasConsentExpressionComponent (api#1836 slice 3b)", () => {
  it("shows the channel and purpose in display mode", () => {
    render(
      <HasConsentExpressionComponent
        value={{ channel: "SMS", purpose: "MARKETING" }}
        onChange={vi.fn()}
        mode="display"
      />
    );
    expect(screen.getByText(/Opted in to SMS marketing/)).toBeInTheDocument();
  });

  it("offers a labelled channel picker showing the current channel", () => {
    render(
      <HasConsentExpressionComponent
        value={{ channel: "EMAIL", purpose: "MARKETING" } satisfies HasConsentData}
        onChange={vi.fn()}
        mode="edit"
      />
    );
    const picker = screen.getByRole("combobox", { name: "Channel" });
    expect(picker).toHaveTextContent("Email");
    expect(screen.getByText(/No consent record counts as not opted in/)).toBeInTheDocument();
  });

  it("keeps a channel this Hub doesn't know in edit mode and writes nothing on open", () => {
    const onChange = vi.fn();
    render(
      <HasConsentExpressionComponent
        value={{ channel: "WHATSAPP", purpose: "MARKETING" }}
        onChange={onChange}
        mode="edit"
      />
    );
    expect(screen.getByRole("combobox", { name: "Channel" })).toHaveTextContent("WHATSAPP");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("picking a channel keeps purpose and actions and drops the old channel's path", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <HasConsentExpressionComponent
        value={{
          channel: "EMAIL",
          purpose: "MARKETING",
          path: "$.consents.EMAIL.MARKETING",
          actions: [],
        }}
        onChange={onChange}
        mode="edit"
      />
    );
    await user.click(screen.getByRole("combobox", { name: "Channel" }));
    await user.click(screen.getByRole("option", { name: "SMS" }));
    expect(onChange).toHaveBeenCalledWith({ channel: "SMS", purpose: "MARKETING", actions: [] });
  });
});
