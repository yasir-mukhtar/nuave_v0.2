#!/usr/bin/env node
// Spec 026 C-04: the one-time correction of NV-8XAPUF's report. Written for
// that order only; not a reusable tool (see README.md).
//
//   node scripts/nv-8xapuf-correction/run.mjs --order <order.json> \
//     --questions <questions.json> [--replacements <file.json>]
//
// prints the correction (steps 1 to 5) and writes nothing. Only with
// --write, --remote (production, through `wrangler d1 execute --remote`) or
// --local (the local development database), --author, --reason and
// --explanation does it execute the INSERT, and only when every replacement
// passes the report's own checks. It makes no provider or model call. The
// logic is in correction.ts, which tests/nv-8xapuf-correction.test.ts runs.

import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

// Spec 027 Part A changed the shared rules this correction reads ("named",
// cited sources, business names, hedges). A rerun would mix them into a
// Spec 026 (v3) block, so the command line refuses to run. The computation
// in correction.ts stays for its tests.
console.error(
  "This was a one-time correction of NV-8XAPUF under Spec 026, superseded by Spec 027 Part A. It no longer runs; a new correction needs a reviewed change.",
);
process.exit(1);

const root = resolve(import.meta.dirname, "..", "..");
const require = createRequire(import.meta.url);

// Bundle the TypeScript logic with the repository's own esbuild (no new
// dependency), as scripts/support.mjs does.
const outfile = join(
  root,
  "node_modules",
  ".cache",
  "nv-8xapuf-correction",
  "correction.mjs",
);
await require("esbuild").build({
  entryPoints: [join(root, "scripts", "nv-8xapuf-correction", "correction.ts")],
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  packages: "external",
  // two-source.ts reaches next/server through its discovery import; Node's
  // own module loader needs the file name.
  alias: { "next/server": "next/server.js" },
  tsconfig: join(root, "tsconfig.json"),
  logLevel: "error",
});
const { runCorrection } = await import(pathToFileURL(outfile).href);

/** One statement through `wrangler d1 execute`. The statement holds the
 * report, so only a short reason is printed on failure, never the command. */
function wranglerExecute(sql, target) {
  // Only the two named targets: anything else must never fall through to
  // production.
  if (target !== "remote" && target !== "local")
    return Promise.reject(new Error("Unknown write target."));
  return new Promise((resolveRun, rejectRun) => {
    execFile(
      "npx",
      [
        "wrangler",
        "d1",
        "execute",
        "SPEND_DB",
        target === "local" ? "--local" : "--remote",
        ...(target === "local" ? ["--env", "dev"] : []),
        "--json",
        "--command",
        sql,
      ],
      { cwd: root, maxBuffer: 64 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          rejectRun(
            new Error(
              `wrangler d1 execute failed: ${String(stderr).split("\n")[0]}`,
            ),
          );
          return;
        }
        try {
          resolveRun(JSON.parse(stdout));
        } catch {
          rejectRun(new Error("wrangler d1 execute gave an unreadable answer"));
        }
      },
    );
  });
}

try {
  process.exitCode = await runCorrection(process.argv.slice(2), {
    readText: (path) => readFileSync(resolve(path), "utf8"),
    out: (text) => console.log(text),
    now: () => new Date(),
    execute: wranglerExecute,
  });
} catch (error) {
  console.error(
    error instanceof Error ? error.message : "The correction failed.",
  );
  process.exitCode = 1;
}
