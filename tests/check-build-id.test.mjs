// Gold recipe port, PR 6b-2 (Astra on #290, first round, point 6): the
// script that proves a Worker bundle holds the commit it was built from
// (scripts/check-build-id.mjs). The CI Build job runs it on the real
// bundle; this tests its reading on small stand-in files, and that the
// engine's own `buildId()` still holds the test it looks for.
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  BUILD_ID_TEST,
  checkBuildId,
  serverFiles,
} from "../scripts/check-build-id.mjs";

const SHA = "89abcdef0123456789abcdef0123456789abcdef";
const OTHER = "0123456789abcdef0123456789abcdef01234567";

/** `buildId()` as a bundler leaves it, with the value the build put in. */
const compiled = (value) =>
  `function buildId(){const value=String(${value}??"").trim();return /^[0-9a-f]{40}$/.test(value)?value:null}`;

let dir;
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = undefined;
});

describe("checkBuildId", () => {
  it("passes when every compiled buildId() holds the commit expected", () => {
    const r = checkBuildId({
      expected: SHA,
      files: [
        { path: "a.js", text: `x;${compiled(`"${SHA}"`)};y` },
        // A bundler's note around the value changes nothing.
        {
          path: "b.js",
          text: compiled(`("TURBOPACK compile-time value", "${SHA}")`),
        },
      ],
    });
    expect(r).toEqual({
      ok: true,
      problems: [],
      found: [
        { path: "a.js", value: SHA },
        { path: "b.js", value: SHA },
      ],
    });
  });

  it("fails when the build put no commit in", () => {
    for (const value of ["process.env.NUAVE_BUILD_ID", '""', "void 0"]) {
      const r = checkBuildId({
        expected: SHA,
        files: [{ path: "a.js", text: compiled(value) }],
      });
      expect(r.ok).toBe(false);
      expect(r.found).toEqual([{ path: "a.js", value: null }]);
    }
    expect(
      checkBuildId({
        expected: SHA,
        files: [{ path: "a.js", text: compiled("process.env.NUAVE_BUILD_ID") }],
      }).problems[0],
    ).toContain("still reads process.env.NUAVE_BUILD_ID");
  });

  it("fails when the bundle holds another commit, in any one place", () => {
    const r = checkBuildId({
      expected: SHA,
      files: [
        { path: "a.js", text: compiled(`"${SHA}"`) },
        { path: "b.js", text: compiled(`"${OTHER}"`) },
      ],
    });
    expect(r.ok).toBe(false);
    expect(r.problems).toEqual([
      `b.js: buildId() holds ${OTHER}, not the commit expected, ${SHA}`,
    ]);
  });

  it("fails when no compiled buildId() is there, or the commit expected is not one", () => {
    expect(
      checkBuildId({
        expected: SHA,
        // The commit somewhere else in the code proves nothing.
        files: [{ path: "a.js", text: `const sha="${SHA}";` }],
      }).ok,
    ).toBe(false);
    for (const expected of ["", "main", SHA.slice(0, 7), undefined])
      expect(
        checkBuildId({
          expected,
          files: [{ path: "a.js", text: compiled(`"${SHA}"`) }],
        }).ok,
      ).toBe(false);
  });

  it("the engine's buildId() holds the test the script looks for, and no other code in src does", () => {
    const source = readFileSync("src/lib/orders/build-id.ts", "utf8");
    expect(source.split(BUILD_ID_TEST)).toHaveLength(2);
    expect(source).toContain("process.env.NUAVE_BUILD_ID");
    // The script finds buildId() by this test alone: a second place in the
    // bundled code with the same test would read as a buildId() with no
    // commit, and fail the build.
    const lain = [];
    const walk = (d) => {
      for (const name of readdirSync(d)) {
        const path = join(d, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (
          /\.(?:tsx?|mjs|js)$/.test(name) &&
          !/\.(?:test|spec|test-helper)\./.test(name) &&
          path !== join("src", "lib", "orders", "build-id.ts") &&
          readFileSync(path, "utf8").includes(BUILD_ID_TEST)
        )
          lain.push(path);
      }
    };
    walk("src");
    expect(lain).toEqual([]);
  });
});

describe("where the check runs", () => {
  it("the CI Build job checks the Worker script a deploy would upload, after building it", () => {
    const ci = readFileSync(".github/workflows/ci.yml", "utf8");
    const build = ci.slice(
      ci.indexOf("\n  build:"),
      ci.indexOf("\n  browser-tests:"),
    );
    const steps = [
      "npm run build:cf",
      "npx wrangler deploy --dry-run --outdir .wrangler/build-id-check",
      "node scripts/check-build-id.mjs .wrangler/build-id-check",
    ].map((line) => build.indexOf(line));
    expect(steps.every((at) => at > 0)).toBe(true);
    expect([...steps].sort((a, b) => a - b)).toEqual(steps);
    // The commit comes from the build's own GITHUB_SHA: none is typed in.
    expect(build).not.toContain("--sha");
  });
});

describe("the script, on a built folder", () => {
  const run = (args, env = {}) =>
    spawnSync(process.execPath, ["scripts/check-build-id.mjs", ...args], {
      encoding: "utf8",
      env: { PATH: process.env.PATH, ...env },
    });

  it("reads every JavaScript file under the folders given, and takes the commit from GITHUB_SHA or --sha", () => {
    dir = mkdtempSync(join(tmpdir(), "nuave-build-id-"));
    mkdirSync(join(dir, "server-functions/default/chunks"), {
      recursive: true,
    });
    writeFileSync(
      join(dir, "server-functions/default/chunks/route.js"),
      compiled(`"${SHA}"`),
    );
    writeFileSync(
      join(dir, "server-functions/default/handler.mjs"),
      "export{}",
    );
    writeFileSync(join(dir, "assets.txt"), compiled(`"${OTHER}"`));
    expect(
      serverFiles(dir)
        .map((f) => f.slice(dir.length + 1))
        .sort(),
    ).toEqual([
      "server-functions/default/chunks/route.js",
      "server-functions/default/handler.mjs",
    ]);

    const ok = run([dir], { GITHUB_SHA: SHA });
    expect(ok.status).toBe(0);
    expect(ok.stdout).toContain(`hold ${SHA}`);
    expect(run(["--sha", SHA, dir]).status).toBe(0);

    const wrong = run([dir], { GITHUB_SHA: OTHER });
    expect(wrong.status).toBe(1);
    expect(wrong.stderr).toContain("BUILD ID CHECK FAILED");
    // No commit named at all: never a pass.
    expect(run([dir]).status).toBe(1);
    // A folder with no compiled buildId(): never a pass.
    rmSync(join(dir, "server-functions/default/chunks/route.js"));
    expect(run([dir], { GITHUB_SHA: SHA }).status).toBe(1);
  });
});
