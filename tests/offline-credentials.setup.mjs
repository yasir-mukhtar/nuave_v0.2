import {
  OFFLINE_FORCED_CREDENTIALS,
  OFFLINE_REMOVED_CREDENTIALS,
} from "../scripts/verify-offline-helpers.mjs";

// Runs before every unit test file (vitest.config.ts `setupFiles`). A
// session may hold real provider keys in its environment; with them, a test
// of a live path could reach the provider. Removing them here keeps
// `npx vitest` as offline as `npm run verify`. Tests that need a key set it
// themselves (vi.stubEnv or an explicit env object).
for (const key of [
  ...OFFLINE_REMOVED_CREDENTIALS,
  ...OFFLINE_FORCED_CREDENTIALS,
]) {
  delete process.env[key];
}
