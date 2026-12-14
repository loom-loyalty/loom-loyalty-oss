import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { FormErrorActionProvider, type FormErrorActionResolver } from "./form-error-action";
import { FormErrorBanner } from "./form-error-banner";
import { FormSheet } from "./form-sheet";

const resolveUpgrade: FormErrorActionResolver = (error) =>
  error.code === "PLAN_LIMIT_SEGMENTS_EXCEEDED" ? <a href="/upgrade">Upgrade plan</a> : null;

const planLimitError = {
  message: "Your plan allows 5 published segments.",
  code: "PLAN_LIMIT_SEGMENTS_EXCEEDED",
};

describe("form error actions", () => {
  it("FormSheet shows the app's action for an error the resolver recognises", () => {
    render(
      <FormErrorActionProvider resolve={resolveUpgrade}>
        <FormSheet
          open
          onOpenChange={vi.fn()}
          title="Publish"
          onSubmit={vi.fn()}
          onCancel={vi.fn()}
          error={planLimitError}
        >
          <p>body</p>
        </FormSheet>
      </FormErrorActionProvider>
    );
    expect(screen.getByText("Your plan allows 5 published segments.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Upgrade plan" })).toHaveAttribute("href", "/upgrade");
  });

  it("FormErrorBanner shows the action inside its alert", () => {
    render(
      <FormErrorActionProvider resolve={resolveUpgrade}>
        <FormErrorBanner error={planLimitError} />
      </FormErrorActionProvider>
    );
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Your plan allows 5 published segments.");
    expect(screen.getByRole("link", { name: "Upgrade plan" })).toBeInTheDocument();
  });

  it("shows no action for other codes, plain strings, or without a provider", () => {
    const { rerender } = render(
      <FormErrorActionProvider resolve={resolveUpgrade}>
        <FormErrorBanner error={{ message: "Code is taken.", code: "DUPLICATE_CODE" }} />
      </FormErrorActionProvider>
    );
    expect(screen.queryByRole("link")).toBeNull();

    rerender(
      <FormErrorActionProvider resolve={resolveUpgrade}>
        <FormErrorBanner error="Your plan allows 5 published segments." />
      </FormErrorActionProvider>
    );
    expect(screen.queryByRole("link")).toBeNull();

    rerender(<FormErrorBanner error={planLimitError} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Your plan allows 5 published segments.");
    expect(screen.queryByRole("link")).toBeNull();
  });
});
