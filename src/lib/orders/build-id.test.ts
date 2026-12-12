// @vitest-environment node
// Gold recipe port, PR 6b-1: the build id an emas order is pinned to.
import { afterEach, describe, expect, it, vi } from "vitest";

import { buildId } from "./build-id";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("buildId", () => {
  it("is the commit the bundle was built from, or none", () => {
    vi.stubEnv("NUAVE_BUILD_ID", "");
    expect(buildId()).toBeNull();
    vi.stubEnv("NUAVE_BUILD_ID", "0123456789abcdef0123456789abcdef01234567");
    expect(buildId()).toBe("0123456789abcdef0123456789abcdef01234567");
    // Anything but a whole commit id is no build id.
    vi.stubEnv("NUAVE_BUILD_ID", "0123456");
    expect(buildId()).toBeNull();
    vi.stubEnv("NUAVE_BUILD_ID", "main");
    expect(buildId()).toBeNull();
  });

  it("the deploy's commit goes into the bundle at build time (next.config.ts)", async () => {
    vi.stubEnv("GITHUB_SHA", "89abcdef0123456789abcdef0123456789abcdef");
    const config = (await import("../../../next.config")).default;
    expect(config.env).toEqual({
      NUAVE_BUILD_ID: "89abcdef0123456789abcdef0123456789abcdef",
    });
  });
});
