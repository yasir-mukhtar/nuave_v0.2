import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  captureFileSnapshot,
  OFFLINE_FORCED_CREDENTIALS,
  OFFLINE_REMOVED_CREDENTIALS,
  offlineVerifierEnv,
  restoreFileSnapshot,
  withRestoredFileSnapshot,
} from "../scripts/verify-offline-helpers.mjs";

const tempDirs = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function tempPath() {
  const dir = mkdtempSync(join(tmpdir(), "nuave-verify-"));
  tempDirs.push(dir);
  return join(dir, ".env.production.local");
}

describe("offline verifier cleanup", () => {
  it("restores a pre-existing production env file exactly", () => {
    const path = tempPath();
    writeFileSync(path, "ORIGINAL=keep-me\n", "utf8");
    const snapshot = captureFileSnapshot(path);

    writeFileSync(path, "TEMPORARY=offline\n", "utf8");
    restoreFileSnapshot(snapshot);

    expect(readFileSync(path, "utf8")).toBe("ORIGINAL=keep-me\n");
  });

  it("removes a temporary production env file when none existed before", () => {
    const path = tempPath();
    const snapshot = captureFileSnapshot(path);

    writeFileSync(path, "TEMPORARY=offline\n", "utf8");
    restoreFileSnapshot(snapshot);

    expect(existsSync(path)).toBe(false);
  });

  it("restores exact original content when temporary installation partially modifies then throws", async () => {
    const path = tempPath();
    const original = "ORIGINAL=keep-me\nSECOND=byte-for-byte\n";
    writeFileSync(path, original, "utf8");
    const snapshot = captureFileSnapshot(path);

    await expect(
      withRestoredFileSnapshot(snapshot, async () => {
        // Deterministic fault injection: represent a write that changed the
        // destination before reporting an I/O failure.
        writeFileSync(path, "PARTIAL=broken\n", "utf8");
        throw new Error("synthetic temporary env write failure");
      }),
    ).rejects.toThrow("synthetic temporary env write failure");

    expect(readFileSync(path, "utf8")).toBe(original);
  });

  it("removes a partially-created temporary file after a failed operation", async () => {
    const path = tempPath();
    const snapshot = captureFileSnapshot(path);

    await expect(
      withRestoredFileSnapshot(snapshot, async () => {
        writeFileSync(path, "PARTIAL=broken\n", "utf8");
        throw new Error("synthetic temporary env write failure");
      }),
    ).rejects.toThrow("synthetic temporary env write failure");

    expect(existsSync(path)).toBe(false);
  });

  it("forces provider-sensitive verifier environment values offline", () => {
    const env = offlineVerifierEnv({
      PATH: "/bin",
      NUAVE_PROVIDER: "gemini",
      NUAVE_QUESTION_PROVIDER: "openrouter",
      NUAVE_LIVE_PROVIDER_TESTING: "1",
      OPENAI_API_KEY: "ambient",
      OPENCODEGO_API_KEY: "ambient",
      GEMINI_API_KEY: "ambient",
      GROQ_API_KEY: "ambient",
      OPENROUTER_API_KEY: "ambient",
    });

    expect(env.NUAVE_PROVIDER).toBe("opencodego");
    expect(env.NUAVE_QUESTION_PROVIDER).toBe("opencodego");
    expect(env.NUAVE_LIVE_PROVIDER_TESTING).toBe("0");
    expect(env.OPENAI_API_KEY).toBe("dummy-build-only-key");
    expect(env.OPENCODEGO_API_KEY).toBe("dummy-build-only-key");
    expect(env.GEMINI_API_KEY).toBe("");
    expect(env.GROQ_API_KEY).toBe("");
    expect(env.OPENROUTER_API_KEY).toBe("");
  });

  it("removes every real provider credential from the verifier environment", () => {
    const ambient = Object.fromEntries(
      OFFLINE_REMOVED_CREDENTIALS.map((key) => [key, "real-looking-value"]),
    );
    const env = offlineVerifierEnv({ PATH: "/bin", ...ambient });
    for (const key of OFFLINE_REMOVED_CREDENTIALS) {
      expect(key in env, key).toBe(false);
    }
    expect(env.PATH).toBe("/bin");
  });

  it("unit tests run without real provider credentials (setup file)", () => {
    for (const key of [
      ...OFFLINE_REMOVED_CREDENTIALS,
      ...OFFLINE_FORCED_CREDENTIALS,
    ]) {
      expect(process.env[key], key).toBeUndefined();
    }
  });

  it("names every credential-like key that src/ reads", () => {
    // A new provider key read in src/ must be added to one of the two lists,
    // or offline runs would pass it through.
    const listed = new Set([
      ...OFFLINE_REMOVED_CREDENTIALS,
      ...OFFLINE_FORCED_CREDENTIALS,
    ]);
    // Any name with a provider-key ending, and any env read (process.env,
    // a Worker env binding or setting("…")) whose name ends in _KEY,
    // _SECRET, _TOKEN, _PASSWORD or _LOGIN. The second pattern is wide but
    // limited to env reads, so storage keys and other constants do not flag.
    const credential =
      /\b([A-Z][A-Z0-9_]*(?:_API_KEY|_API_TOKEN|_ACCESS_TOKEN|_SERVER_KEY|_PASSWORD|_LOGIN))\b/g;
    const envRead =
      /(?:\benv(?:\.|\[["'])|\bsetting\(["'])([A-Z][A-Z0-9_]*(?:_KEY|_SECRET|_TOKEN|_PASSWORD|_LOGIN))\b/g;
    const found = new Set();
    for (const file of sourceFiles(join(process.cwd(), "src"))) {
      const text = readFileSync(file, "utf8");
      for (const pattern of [credential, envRead]) {
        for (const match of text.matchAll(pattern)) found.add(match[1]);
      }
    }
    const missing = [...found].filter((key) => !listed.has(key)).sort();
    expect(missing).toEqual([]);
  });
});

function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx|mjs|js)$/.test(entry.name) && !/\.test\./.test(entry.name)
      ? [path]
      : [];
  });
}
