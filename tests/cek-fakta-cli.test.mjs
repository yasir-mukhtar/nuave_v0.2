// `npm run clinic:cek-fakta` (scripts/clinic-replay/cek-fakta-cli.mjs) never
// writes over a file it reads: the report, the source notes, the case file
// or an export. Second review of PR #284: the same path for `--laporan` and
// `--keluar` replaced the report with the findings. Its re-check: a hard
// link is the same file under another path, and an inherited
// `CLINIC_CEK_KELUAR` reached the run unchecked and replaced the case file.
//
// The refusal comes before anything runs, so this needs no export. With
// `CLINIC_FIXTURES_DIR` set to a copy of the exports, the AC-07 order is
// real and a run that is not refused would write.
import { spawnSync } from "node:child_process";
import {
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const CLI = "scripts/clinic-replay/cek-fakta-cli.mjs";
const AC07 = "70bd8f53feca367a204fbf4fa5c35ef9";
const LAPORAN =
  "# Laporan\n\nUntuk pertanyaan tanpa nama, ChatGPT menyebut Nirmala di 9 dari 70 jawaban.\n";
const CATATAN = JSON.stringify([
  {
    kalimat: "ChatGPT menyebut Nirmala di 9 dari 70 jawaban",
    kunci: "chatgpt.tanpa_nama.sendiri",
  },
]);
const KASUS = `${JSON.stringify({
  id: "a",
  klinik: "nirmala",
  kalimat: "ChatGPT menyebut Nirmala di 9 dari 70 jawaban.",
})}\n`;

let dir;
/** The folder of exports the run reads: the copy given, or an empty one. */
let fixtures;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "nuave-cek-fakta-cli-"));
  writeFileSync(join(dir, "laporan.md"), LAPORAN);
  writeFileSync(join(dir, "catatan.json"), CATATAN);
  writeFileSync(join(dir, "kasus.jsonl"), KASUS);
  fixtures = process.env.CLINIC_FIXTURES_DIR ?? join(dir, "ekspor");
  mkdirSync(fixtures, { recursive: true });
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const run = (args, env = {}) =>
  spawnSync(process.execPath, [CLI, ...args], {
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      CLINIC_FIXTURES_DIR: fixtures,
      ...env,
    },
    encoding: "utf8",
    timeout: 300_000,
  });

/** Every file in the folder with its bytes. */
const files = () =>
  Object.fromEntries(
    readdirSync(dir, { recursive: true })
      .map(String)
      .filter((f) => !f.startsWith("ekspor"))
      .map((f) => [f, readFileSync(join(dir, f), "utf8")]),
  );

/** The inputs a run reads keep their original bytes. */
const inputsKept = (what) => {
  expect(readFileSync(join(dir, "laporan.md"), "utf8"), what).toBe(LAPORAN);
  expect(readFileSync(join(dir, "catatan.json"), "utf8"), what).toBe(CATATAN);
  expect(readFileSync(join(dir, "kasus.jsonl"), "utf8"), what).toBe(KASUS);
};

describe("npm run clinic:cek-fakta refuses an output that is one of its inputs", () => {
  /** Each case: what collides, and the arguments, given a path maker. */
  const CASES = [
    [
      "--keluar is the report",
      (p) => [AC07, "--laporan", p("laporan.md"), "--keluar", p("laporan.md")],
    ],
    [
      "--keluar is the report by another spelling of its path",
      (p) => [
        AC07,
        "--laporan",
        p("laporan.md"),
        "--keluar",
        p("sub/../laporan.md"),
      ],
    ],
    [
      "--keluar is the report through a symbolic link",
      (p) => [AC07, "--laporan", p("laporan.md"), "--keluar", p("tautan.md")],
    ],
    [
      "--keluar is the report through a hard link",
      (p) => [
        AC07,
        "--laporan",
        p("laporan.md"),
        "--catatan",
        p("catatan.json"),
        "--keluar",
        p("laporan-keras.md"),
      ],
    ],
    [
      "the findings' JSON beside --keluar is the source notes through a hard link",
      (p) => [
        AC07,
        "--laporan",
        p("laporan.md"),
        "--catatan",
        p("catatan.json"),
        "--keluar",
        p("catatan-keras.md"),
      ],
    ],
    [
      "the findings' JSON beside --keluar is the source notes",
      (p) => [
        AC07,
        "--laporan",
        p("laporan.md"),
        "--catatan",
        p("catatan.json"),
        "--keluar",
        p("catatan.md"),
      ],
    ],
    [
      "the findings' JSON beside the report, by default, is the source notes",
      (p) => [
        AC07,
        "--laporan",
        p("laporan.md"),
        "--catatan",
        p("laporan.perlu-dilihat.json"),
      ],
    ],
    [
      "--keluar is the case file",
      (p) => ["--kasus", p("kasus.jsonl"), "--keluar", p("kasus.jsonl")],
    ],
  ];

  it.each(CASES)(
    "%s: refused before anything is written, every byte kept",
    (what, args) => {
      symlinkSync(join(dir, "laporan.md"), join(dir, "tautan.md"));
      // Hard links: another path, the same file (device and inode).
      linkSync(join(dir, "laporan.md"), join(dir, "laporan-keras.md"));
      linkSync(join(dir, "catatan.json"), join(dir, "catatan-keras.json"));
      writeFileSync(join(dir, "laporan.perlu-dilihat.json"), CATATAN);
      const before = files();
      const r = run(args((f) => join(dir, f)));
      inputsKept(what);
      expect(files(), what).toEqual(before);
      expect(r.status, `${what}\n${r.stdout}\n${r.stderr}`).toBe(2);
      expect(r.stderr).toContain("Tidak ada yang ditulis");
    },
    300_000,
  );

  it("refuses an output that would replace a file of an export", () => {
    const ekspor = join(dir, "ekspor-palsu");
    const order = join(ekspor, AC07);
    mkdirSync(order, { recursive: true });
    writeFileSync(join(order, "questions.json"), '[{"results":[]}]');
    // The findings' JSON beside `questions.md` is the export's file.
    const r = run(
      [
        AC07,
        "--laporan",
        join(dir, "laporan.md"),
        "--keluar",
        join(order, "questions.md"),
      ],
      { CLINIC_FIXTURES_DIR: ekspor },
    );
    expect(r.status, `${r.stdout}\n${r.stderr}`).toBe(2);
    expect(r.stderr).toContain("Tidak ada yang ditulis");
    expect(readFileSync(join(order, "questions.json"), "utf8")).toBe(
      '[{"results":[]}]',
    );
    expect(existsSync(join(order, "questions.md"))).toBe(false);
  }, 300_000);
});

describe("npm run clinic:cek-fakta passes the run only the paths it checked", () => {
  // In --kasus mode without --keluar the CLI checks no output. An inherited
  // `CLINIC_CEK_KELUAR` (from a shell that ran the worker directly) then
  // reached the worker, which wrote the verdicts over the case file. A list
  // with no case is scored without an export, so that row reaches the write
  // in CI too; a case of Nirmala needs the AC-07 export.
  it.each([
    ["a case of Nirmala", "kasus.jsonl", KASUS, true],
    ["a list with no case", "kosong.json", "[]\n", false],
  ])(
    "--kasus with %s and no --keluar: an inherited CLINIC_CEK_KELUAR on the case file is not written",
    (what, name, text, needsExport) => {
      writeFileSync(join(dir, name), text);
      const before = files();
      const r = run(["--kasus", join(dir, name)], {
        CLINIC_CEK_KELUAR: join(dir, name),
      });
      expect(readFileSync(join(dir, name), "utf8"), what).toBe(text);
      inputsKept(what);
      expect(files(), what).toEqual(before);
      if (needsExport && !existsSync(join(fixtures, AC07, "order.json")))
        return;
      // Scored, and the verdicts printed instead of written.
      expect(r.status, `${what}\n${r.stdout}\n${r.stderr}`).toBe(0);
      expect(r.stdout).toMatch(/\d+ kasus; ditandai/);
    },
    300_000,
  );
});
