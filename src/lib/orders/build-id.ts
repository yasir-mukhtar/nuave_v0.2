/**
 * Gold recipe port, PR 6b-1: the commit this code was built from, so a
 * gold recipe order can be pinned to the build it was admitted under and
 * stop when another build would make its next call
 * (`clinic-report/emas/percobaan.ts`).
 *
 * The deploy builds on GitHub Actions, which sets `GITHUB_SHA` to the
 * commit it checked out. `next.config.ts` writes it into the bundle at
 * build time (`env`), so the value is part of the code itself. It is never
 * read from the Worker's settings: a setting can change while the code
 * stays the same. Outside such a build (local `next dev`, the tests) there
 * is none, and the gold recipe makes no call.
 */
export function buildId(): string | null {
  // Read whole, never destructured: the build replaces this expression.
  const value = String(process.env.NUAVE_BUILD_ID ?? "").trim();
  return /^[0-9a-f]{40}$/.test(value) ? value : null;
}

/**
 * Review 290-N3: a stand-in build id for local synthetic orders only, so a
 * gold recipe order can run under `next dev` and in the offline browser
 * tests, which have no commit in their bundle. It is never a commit id (a
 * real one is 40 hex characters), and it is given only to a synthetic
 * order outside production: a synthetic order calls no model and spends
 * nothing. A live order stays strict: no build id, no call.
 */
export const BUILD_SINTETIS_LOKAL = "sintetis-lokal";

/** The build a gold recipe order of this mode and environment runs under:
 * the commit in the bundle, or the local stand-in for a synthetic order
 * outside production; null: none, and the order makes no call. */
export function buildIdUntuk(input: {
  mode: "live" | "synthetic";
  environment: "production" | "preview";
}): string | null {
  return (
    buildId() ??
    (input.mode === "synthetic" && input.environment !== "production"
      ? BUILD_SINTETIS_LOKAL
      : null)
  );
}
