import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it, vi } from "vitest";

import { runManifestCommand } from "../../src/commands/manifest.js";

const archetype = fileURLToPath(
  new URL("../../../../config/archetypes/b2b2c/loom-loyalty-config.yaml", import.meta.url)
);
const overlay = fileURLToPath(
  new URL("../../../../config/archetypes/b2b2c/overlay.example.yaml", import.meta.url)
);

/** A platform that lists one organization and records every other call. */
function platform(organization: { code: string; tier: string }) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const path = String(url).replace("https://api.example.com", "");
      const route = path.split("?")[0];
      calls.push(`${init?.method ?? "GET"} ${route}`);
      if (route === "/organizations") {
        return new Response(
          JSON.stringify({ success: true, data: [{ organizationId: "org_1", ...organization }] })
        );
      }
      return new Response(JSON.stringify({ success: false }), { status: 500 });
    })
  );
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("--overlay (I1)", () => {
  it("refuses an organization that is not a demo before reading or writing anything else", async () => {
    vi.stubEnv("LOOM_API_URL", "https://api.example.com");
    vi.stubEnv("LOOM_API_TOKEN", "llk_key_secret");
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const organization of [
      { code: "acme", tier: "TURNKEY" },
      { code: "demo-acme", tier: "BASE" },
    ]) {
      const calls = platform(organization);
      const code = await runManifestCommand("apply", [
        "-f",
        archetype,
        "--overlay",
        overlay,
        "--deployment",
        "development",
        "--yes",
      ]);
      expect(code).toBe(1);
      expect(calls).toEqual(["GET /organizations"]);
    }
  });
});
