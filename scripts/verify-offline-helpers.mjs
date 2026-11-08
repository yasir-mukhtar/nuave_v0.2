import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";

export function captureFileSnapshot(path) {
  return {
    path,
    existed: existsSync(path),
    contents: existsSync(path) ? readFileSync(path, "utf8") : null,
  };
}

export function restoreFileSnapshot(snapshot) {
  if (snapshot.existed) {
    writeFileSync(snapshot.path, snapshot.contents ?? "", "utf8");
    return;
  }
  rmSync(snapshot.path, { force: true });
}

/**
 * Runs one temporary file mutation/task under an unconditional restoration
 * boundary. The operation itself is inside the try, so restoration also runs
 * when installing the temporary file fails after truncating or partially
 * modifying the destination.
 */
export async function withRestoredFileSnapshot(snapshot, operation) {
  try {
    return await operation();
  } finally {
    restoreFileSnapshot(snapshot);
  }
}

/**
 * Real provider and service credentials that offline checks must never see.
 * A developer or cloud session may hold them in its environment; a test that
 * reached a live provider with one would spend money and send data out.
 * They are removed from the process environment, so code that reads
 * process.env sees them as unset. A Next.js build can still fill a removed
 * key from a developer's .env.local; the e2e server is protected separately
 * by its allowlist (tests/e2e/shared-config.ts). The OpenAI-compatible keys
 * below are forced to dummy or blank values instead.
 */
export const OFFLINE_REMOVED_CREDENTIALS = [
  "CHEAPERINFERENCE_API_KEY",
  "CLOUDFLARE_API_TOKEN",
  "DATAFORSEO_LOGIN",
  "DATAFORSEO_PASSWORD",
  "DEEPSEEK_API_KEY",
  "FIRECRAWL_API_KEY",
  "META_CAPI_ACCESS_TOKEN",
  "MIDTRANS_SERVER_KEY",
  "NUAVE_ANTHROPIC_API_KEY",
  "NUAVE_ANTHROPIC_WORKSPACE_ID",
  "RESEND_API_KEY",
  "SCRAPECREATORS_API_KEY",
  "TAVILY_API_KEY",
];

/** The OpenAI-compatible keys the offline verifier sets itself. */
export const OFFLINE_FORCED_CREDENTIALS = [
  "OPENCODEGO_API_KEY",
  "OPENAI_API_KEY",
  "GEMINI_API_KEY",
  "GROQ_API_KEY",
  "OPENROUTER_API_KEY",
];

export function withoutCredentials(source, keys = OFFLINE_REMOVED_CREDENTIALS) {
  const env = { ...source };
  for (const key of keys) delete env[key];
  return env;
}

export function offlineVerifierEnv(source = process.env) {
  return {
    ...withoutCredentials(source),
    NUAVE_PROVIDER: "opencodego",
    NUAVE_QUESTION_PROVIDER: "opencodego",
    OPENCODEGO_API_KEY: "dummy-build-only-key",
    OPENAI_API_KEY: "dummy-build-only-key",
    OPENAI_BASE_URL: "https://opencode.ai/zen/go/v1",
    OPENAI_AUDIT_MODEL: "gpt-5.6-luna",
    OPENAI_AUDIT_REASONING_EFFORT: "low",
    NUAVE_LIVE_PROVIDER_TESTING: "0",
    GEMINI_API_KEY: "",
    GROQ_API_KEY: "",
    OPENROUTER_API_KEY: "",
  };
}

export function terminateProcessTree(child, signal = "SIGTERM") {
  if (!child?.pid) return;
  if (process.platform === "win32") {
    try {
      child.kill(signal);
    } catch {
      // The process may already have exited.
    }
    return;
  }

  try {
    process.kill(-child.pid, signal);
  } catch {
    try {
      child.kill(signal);
    } catch {
      // The process group may already have exited.
    }
  }
}
