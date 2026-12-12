/**
 * @vitest-environment jsdom
 *
 * Tests for the cross-tab auth-context watchdog.
 *
 * `isOutOfSync` is the pure, unit-tested core. `broadcastContextChange` is
 * exercised against jsdom's storage + a stubbed BroadcastChannel to verify the
 * channel post and localStorage fallback.
 *
 * `useContextWatchdog` is mounted via `renderHook` to verify it reads the
 * *latest* in-memory context on each signal — a regression guard against a
 * stale first-render closure that returned null forever, so a tab never
 * reloaded after its auth context finished loading.
 */

import { act, cleanup, renderHook } from "@testing-library/react";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  broadcastContextChange,
  isOutOfSync,
  useContextWatchdog,
  type ContextChangeMessage,
  type ContextSnapshot,
} from "./use-context-watchdog";

describe("isOutOfSync", () => {
  const msg = (orgKey: string, envId?: string): ContextChangeMessage => ({
    type: "context-changed",
    orgKey,
    ...(envId !== undefined ? { envId } : {}),
  });
  const mem = (orgKey: string | null, envId?: string | null): ContextSnapshot => ({
    orgKey,
    ...(envId !== undefined ? { envId } : {}),
  });

  it("returns false when org and env match", () => {
    expect(isOutOfSync(mem("org_1", "env_a"), msg("org_1", "env_a"))).toBe(false);
  });

  it("returns false when orgs match and no env on either side", () => {
    expect(isOutOfSync(mem("org_1"), msg("org_1"))).toBe(false);
  });

  it("returns true when the org id differs", () => {
    expect(isOutOfSync(mem("org_1"), msg("org_2"))).toBe(true);
  });

  it("returns true when the env differs for the same org", () => {
    expect(isOutOfSync(mem("org_1", "env_a"), msg("org_1", "env_b"))).toBe(true);
  });

  it("returns false when in-memory org id is null (not loaded yet)", () => {
    expect(isOutOfSync(mem(null), msg("org_2"))).toBe(false);
  });

  it("returns false when in-memory org id is null even if envs differ", () => {
    expect(isOutOfSync(mem(null, "env_a"), msg("org_2", "env_b"))).toBe(false);
  });

  it("returns false when the message has an env but in-memory env is null (cannot compare)", () => {
    expect(isOutOfSync(mem("org_1", null), msg("org_1", "env_b"))).toBe(false);
  });

  it("returns false when in-memory has an env but the message has none (cannot compare)", () => {
    expect(isOutOfSync(mem("org_1", "env_a"), msg("org_1"))).toBe(false);
  });

  it("prioritizes an org mismatch over matching envs", () => {
    expect(isOutOfSync(mem("org_1", "env_a"), msg("org_2", "env_a"))).toBe(true);
  });
});

describe("broadcastContextChange", () => {
  let posted: unknown[];
  let closed: number;

  beforeEach(() => {
    posted = [];
    closed = 0;
    window.sessionStorage.clear();
    window.localStorage.clear();
    window.sessionStorage.clear();

    class FakeBroadcastChannel {
      name: string;
      onmessage: ((event: MessageEvent) => void) | null = null;
      constructor(name: string) {
        this.name = name;
      }
      postMessage(message: unknown): void {
        posted.push(message);
      }
      close(): void {
        closed += 1;
      }
    }
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("posts a timestamped context-changed message on the channel and closes it", () => {
    broadcastContextChange("org_2", "env_b");
    expect(posted).toEqual([
      { type: "context-changed", orgKey: "org_2", envId: "env_b", ts: expect.any(Number) },
    ]);
    expect(closed).toBe(1);
  });

  it("omits envId from the message when not provided", () => {
    broadcastContextChange("org_2");
    expect(posted).toEqual([{ type: "context-changed", orgKey: "org_2", ts: expect.any(Number) }]);
  });

  it("mirrors the payload (plus a timestamp) to localStorage as a fallback", () => {
    broadcastContextChange("org_2", "env_b");
    const raw = window.localStorage.getItem("loom-auth-context-change");
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw as string) as Record<string, unknown>;
    expect(parsed.type).toBe("context-changed");
    expect(parsed.orgKey).toBe("org_2");
    expect(parsed.envId).toBe("env_b");
    expect(typeof parsed.ts).toBe("number");
  });

  it("still writes the localStorage fallback when BroadcastChannel is unavailable", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    broadcastContextChange("org_3");
    expect(window.localStorage.getItem("loom-auth-context-change")).not.toBeNull();
  });
});

describe("useContextWatchdog (mount)", () => {
  const originalLocation = window.location;
  let reloadSpy: ReturnType<typeof vi.fn>;
  let channels: Array<{ onmessage: ((event: MessageEvent) => void) | null }>;

  beforeEach(() => {
    vi.unstubAllGlobals();
    channels = [];
    class FakeBroadcastChannel {
      onmessage: ((event: MessageEvent) => void) | null = null;
      constructor() {
        channels.push(this);
      }
      postMessage(): void {}
      close(): void {}
    }
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });
    vi.useFakeTimers();
    window.sessionStorage.clear();
    window.localStorage.clear();
    window.sessionStorage.clear();
    reloadSpy = vi.fn();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { href: originalLocation.href, origin: originalLocation.origin, reload: reloadSpy },
    });
  });

  afterEach(() => {
    cleanup(); // unmount rendered hooks so their listeners don't leak across tests
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    Object.defineProperty(window, "location", { configurable: true, value: originalLocation });
    delete (document as unknown as { visibilityState?: string }).visibilityState;
    vi.unstubAllGlobals();
  });

  /**
   * A time safely before this test module (and the hook's module) loaded. Notes
   * stamped before it are already reflected in the session the page loaded with.
   */
  const pageLoadedAt = (): number => Date.now() - 60 * 60 * 1000;

  /** Leave a switch note in storage, as another tab's broadcast would. */
  const storeNote = (orgKey: string, ts: number, envId?: string): void => {
    window.localStorage.setItem(
      "loom-auth-context-change",
      JSON.stringify({ type: "context-changed", orgKey, ts, ...(envId ? { envId } : {}) })
    );
  };

  /** The user returns to the tab. */
  const focusTab = (): void => {
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
  };

  /** A live BroadcastChannel message from another tab. */
  const channelMessage = (data: Record<string, unknown>): void => {
    act(() => {
      for (const channel of channels) channel.onmessage?.({ data } as MessageEvent);
    });
  };

  const settle = (): void => {
    act(() => {
      vi.advanceTimersByTime(600);
    });
  };

  // Announce a context change from "another tab" via the storage-event transport.
  const announce = (orgKey: string): void => {
    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: "loom-auth-context-change",
          newValue: JSON.stringify({ type: "context-changed", orgKey, ts: Date.now() }),
        })
      );
    });
  };

  it("reloads using context that loaded AFTER mount, not the first-render closure", () => {
    // First render: auth not loaded yet, so the reader reports a null org.
    const { rerender } = renderHook(({ reader }) => useContextWatchdog(reader), {
      initialProps: { reader: (): ContextSnapshot => ({ orgKey: null }) },
    });
    // Auth resolves on a later render: a NEW reader closing over the real org.
    rerender({ reader: (): ContextSnapshot => ({ orgKey: "org_A" }) });

    announce("org_B"); // another tab switched to a different org
    act(() => {
      vi.advanceTimersByTime(600);
    });

    expect(reloadSpy).toHaveBeenCalledTimes(1);
  });

  it("does not reload while the in-memory org is still null (tab not initialized)", () => {
    renderHook(() => useContextWatchdog((): ContextSnapshot => ({ orgKey: null })));
    announce("org_B");
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(reloadSpy).not.toHaveBeenCalled();
  });

  it("does not reload when the announced org matches the current context", () => {
    renderHook(() => useContextWatchdog((): ContextSnapshot => ({ orgKey: "org_A" })));
    announce("org_A");
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(reloadSpy).not.toHaveBeenCalled();
  });

  it("keeps listening after a reload — reacts once the suppress window elapses", () => {
    // Simulate a tab that just reloaded via the watchdog: suppress window armed.
    window.sessionStorage.setItem("loom-watchdog-suppress-until", String(Date.now() + 5000));
    renderHook(() => useContextWatchdog((): ContextSnapshot => ({ orgKey: "org_A" })));

    // A switch landing inside the suppress window is ignored (no reload loop).
    announce("org_B");
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(reloadSpy).not.toHaveBeenCalled();

    // Window elapses (clear the key) → the tab is still subscribed and reacts to
    // the next switch. Regression: the effect used to early-return on the
    // suppress/initiator guard and never register listeners, going deaf for the
    // whole page load.
    window.sessionStorage.removeItem("loom-watchdog-suppress-until");
    announce("org_C");
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(reloadSpy).toHaveBeenCalledTimes(1);
  });

  // S1: the bug Nate hit. A note left by a switch before this page loaded names
  // another org; the session this page loaded already reflects it.
  it("S1: does not reload on focus when the stored note predates the page load", () => {
    storeNote("org_B", pageLoadedAt() - 24 * 60 * 60 * 1000);
    renderHook(() => useContextWatchdog((): ContextSnapshot => ({ orgKey: "org_A" })));

    focusTab();
    settle();
    focusTab();
    settle();

    expect(reloadSpy).not.toHaveBeenCalled();
  });

  it("S1: ignores a storage event whose note predates the page load", () => {
    renderHook(() => useContextWatchdog((): ContextSnapshot => ({ orgKey: "org_A" })));
    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: "loom-auth-context-change",
          newValue: JSON.stringify({
            type: "context-changed",
            orgKey: "org_B",
            ts: pageLoadedAt() - 1,
          }),
        })
      );
    });
    settle();
    expect(reloadSpy).not.toHaveBeenCalled();
  });

  // S3: a background tab missed the live message; the note is newer than its load.
  it("S3: reloads once on focus when a note newer than the page load names another org", () => {
    renderHook(() => useContextWatchdog((): ContextSnapshot => ({ orgKey: "org_A" })));
    storeNote("org_B", Date.now());

    focusTab();
    focusTab();
    settle();

    expect(reloadSpy).toHaveBeenCalledTimes(1);
  });

  // S4: a release from before this change posts channel messages without ts.
  it("S4: honors a live channel message without a timestamp (older sender)", () => {
    renderHook(() => useContextWatchdog((): ContextSnapshot => ({ orgKey: "org_A" })));
    channelMessage({ type: "context-changed", orgKey: "org_B" });
    settle();
    expect(reloadSpy).toHaveBeenCalledTimes(1);
  });

  it("S4: ignores a channel message stamped before the page load, and does not reuse it on focus", () => {
    renderHook(() => useContextWatchdog((): ContextSnapshot => ({ orgKey: "org_A" })));
    channelMessage({ type: "context-changed", orgKey: "org_B", ts: pageLoadedAt() - 1 });
    settle();
    focusTab();
    settle();
    expect(reloadSpy).not.toHaveBeenCalled();
  });

  // S5: a note stamped in the future (clock moved back) would otherwise reload forever.
  it("S5: does not reload on focus for a note stamped later than now", () => {
    renderHook(() => useContextWatchdog((): ContextSnapshot => ({ orgKey: "org_A" })));
    storeNote("org_B", Date.now() + 60_000);
    focusTab();
    settle();
    expect(reloadSpy).not.toHaveBeenCalled();
  });

  // S6: the tab that switched reloads onto the new org and must not bounce again.
  it("S6: the switching tab does not reload again on focus after landing on the new org", () => {
    storeNote("org_B", pageLoadedAt() - 1);
    renderHook(() => useContextWatchdog((): ContextSnapshot => ({ orgKey: "org_B" })));
    focusTab();
    settle();
    expect(reloadSpy).not.toHaveBeenCalled();
  });

  // S7: Hub compares environments within the same org.
  it("S7: reloads for a fresh env switch in the same org, not for a stale one", () => {
    const reader = (): ContextSnapshot => ({ orgKey: "org_A", envId: "env_1" });
    storeNote("org_A", pageLoadedAt() - 1, "env_2");
    renderHook(() => useContextWatchdog(reader));
    focusTab();
    settle();
    expect(reloadSpy).not.toHaveBeenCalled();

    storeNote("org_A", Date.now(), "env_2");
    focusTab();
    settle();
    expect(reloadSpy).toHaveBeenCalledTimes(1);
  });

  // Invariant: no note written before this page loaded ever schedules a reload,
  // whatever the org, env, or how many times the user returns to the tab.
  it("property: a note stamped before page load never reloads the tab", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 365 * 24 * 60 * 60 * 1000 }),
        fc.constantFrom("org_B", "org_C"),
        fc.option(fc.constantFrom("env_1", "env_2"), { nil: undefined }),
        fc.integer({ min: 1, max: 5 }),
        (ageBeforeLoad, orgKey, envId, focuses) => {
          reloadSpy.mockClear();
          window.localStorage.clear();
          window.sessionStorage.clear();
          storeNote(orgKey, pageLoadedAt() - ageBeforeLoad, envId);
          const { unmount } = renderHook(() =>
            useContextWatchdog((): ContextSnapshot => ({ orgKey: "org_A", envId: "env_1" }))
          );
          for (let i = 0; i < focuses; i += 1) focusTab();
          settle();
          unmount();
          expect(reloadSpy).not.toHaveBeenCalled();
        }
      )
    );
  });

  // Invariant: a real switch after page load reloads the tab exactly once.
  it("property: a note stamped after page load reloads exactly once however often the tab is focused", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 5 }), (focuses) => {
        reloadSpy.mockClear();
        window.localStorage.clear();
        window.sessionStorage.clear();
        const { unmount } = renderHook(() =>
          useContextWatchdog((): ContextSnapshot => ({ orgKey: "org_A" }))
        );
        storeNote("org_B", Date.now());
        for (let i = 0; i < focuses; i += 1) focusTab();
        settle();
        unmount();
        expect(reloadSpy).toHaveBeenCalledTimes(1);
      })
    );
  });
});
