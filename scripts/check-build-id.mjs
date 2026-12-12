// Gold recipe port, PR 6b-2 (Astra on #290, first round, point 6): proves
// that the commit a Worker was built from is inside the Worker bundle's
// server code, where `buildId()` (src/lib/orders/build-id.ts) reads it.
//
// The deploy builds on GitHub Actions, which sets GITHUB_SHA; next.config.ts
// writes it into the bundle as NUAVE_BUILD_ID. A gold recipe ("emas") order
// is pinned to that id, so a bundle without it, or with another commit's,
// must never be deployed quietly. This script reads the built files, finds
// the compiled `buildId()` by the one test only it holds, and checks the
// value the build put in front of that test.
//
// Usage: node scripts/check-build-id.mjs [--sha <commit>] [dir ...]
//   --sha   the commit expected (default: GITHUB_SHA)
//   dir     where the built server code is (default: the server function
//           OpenNext builds, .open-next/server-functions; never the browser
//           assets, which are not server code)
// Exit code 0 when every compiled `buildId()` holds the commit; 1 otherwise.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/** The test `buildId()` makes for a whole commit id. It is a regular
 * expression literal, so it survives bundling and minifying as written, and
 * nothing else in the code has it. */
export const BUILD_ID_TEST = "/^[0-9a-f]{40}$/";

/** How far before that test the value is looked for: `buildId()` is three
 * lines, and a bundler may add a comment to the value. */
const WINDOW = 600;

const COMMIT = /^[0-9a-f]{40}$/;

/**
 * What the compiled `buildId()` functions in `files` hold.
 * @param {{ files: Array<{ path: string, text: string }>, expected: string }} input
 * @returns {{ ok: boolean, found: Array<{ path: string, value: string | null }>, problems: string[] }}
 */
export function checkBuildId({ files, expected }) {
  const problems = [];
  const found = [];
  if (!COMMIT.test(expected ?? ""))
    return {
      ok: false,
      found,
      problems: [
        `the commit expected is not a whole commit id (40 hex characters): "${expected ?? ""}"`,
      ],
    };
  for (const file of files) {
    let at = file.text.indexOf(BUILD_ID_TEST);
    while (at >= 0) {
      const before = file.text.slice(Math.max(0, at - WINDOW), at);
      // The value the build put in: the last quoted commit id before the
      // test. The source reads `process.env.NUAVE_BUILD_ID`; a build that
      // left that expression in has put no value in at all.
      const values = [...before.matchAll(/["'`]([0-9a-f]{40})["'`]/g)].map(
        (m) => m[1],
      );
      const value = values.at(-1) ?? null;
      found.push({ path: file.path, value });
      if (/process\.env\.NUAVE_BUILD_ID/.test(before))
        problems.push(
          `${file.path}: buildId() still reads process.env.NUAVE_BUILD_ID; the build put no commit in`,
        );
      else if (value === null)
        problems.push(`${file.path}: buildId() holds no commit id`);
      else if (value !== expected)
        problems.push(
          `${file.path}: buildId() holds ${value}, not the commit expected, ${expected}`,
        );
      at = file.text.indexOf(BUILD_ID_TEST, at + BUILD_ID_TEST.length);
    }
  }
  if (!found.length)
    problems.push(
      "no compiled buildId() was found in the server code (its commit test is nowhere in these files)",
    );
  return { ok: problems.length === 0, found, problems };
}

/** Every JavaScript file under `dir`. */
export function serverFiles(dir) {
  const out = [];
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      const path = join(d, name);
      const s = statSync(path);
      if (s.isDirectory()) walk(path);
      else if (/\.(?:m?js|cjs)$/.test(name)) out.push(path);
    }
  };
  walk(dir);
  return out;
}

function main(argv) {
  const dirs = [];
  let expected = process.env.GITHUB_SHA ?? "";
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--sha") expected = argv[++i] ?? "";
    else dirs.push(argv[i]);
  }
  if (!dirs.length) dirs.push(".open-next/server-functions");
  const files = dirs
    .flatMap(serverFiles)
    .map((path) => ({ path, text: readFileSync(path, "utf8") }))
    .filter((f) => f.text.includes(BUILD_ID_TEST));
  const result = checkBuildId({ files, expected: expected.trim() });
  for (const f of result.found)
    console.log(`buildId() in ${f.path}: ${f.value ?? "no commit"}`);
  if (!result.ok) {
    for (const p of result.problems)
      console.error(`BUILD ID CHECK FAILED: ${p}`);
    return 1;
  }
  console.log(
    `Build id check passed: ${result.found.length} compiled buildId() in ${dirs.join(", ")} hold ${expected.trim()}.`,
  );
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href)
  process.exitCode = main(process.argv.slice(2));
