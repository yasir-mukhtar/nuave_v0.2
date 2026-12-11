#!/usr/bin/env node
// The fact checker on an exported order (`cek-fakta.ts`). It only flags:
// nothing in the report is changed. No model is called.
//
//   npm run clinic:cek-fakta -- <order id> --laporan <file.md> [--catatan <file>] [--keluar <file.md>]
//   npm run clinic:cek-fakta -- --kasus <file.json|jsonl> [--keluar <file.jsonl>]
//
// The first form writes the "perlu dilihat" list next to the report
// (`<file>.perlu-dilihat.md` and `.json`). `--catatan` gives the
// investigator's source notes (a JSON list of {kalimat, kunci}, or lines
// "kalimat || kunci"); without it every count is mapped from its context.
// The second form scores cases {"id","klinik","paragraf","kalimat"} and
// writes {"id","ditandai","jenis","alasan"} per case; "klinik" is a clinic
// name ("nirmala", "orange") or an order id. The exports are read from
// `CLINIC_FIXTURES_DIR` (default `.clinic-fixtures`, outside Git).
//
// An output that is one of the inputs (the report, the notes, the case
// file or a file of an export), by any spelling of its path or through a
// symbolic or hard link, or two outputs on one file, is refused before
// anything runs or is written (second review of PR #284 and its re-check).
// The run gets only the paths checked here: inherited `CLINIC_CEK_*`
// settings are dropped.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, realpathSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

const args = process.argv.slice(2);
const NAMES = ["--laporan", "--catatan", "--keluar", "--kasus"];
const flag = (name) => {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
};
const valued = new Set(
  NAMES.map((f) => args.indexOf(f))
    .filter((at) => at >= 0)
    .map((at) => at + 1),
);
const order = args.find((a, i) => !a.startsWith("--") && !valued.has(i));
const kasus = flag("--kasus");
const laporan = flag("--laporan");
const usage =
  "Pakai: npm run clinic:cek-fakta -- <id pesanan> --laporan <berkas.md> [--catatan <berkas>] [--keluar <berkas.md>]\n" +
  "       npm run clinic:cek-fakta -- --kasus <berkas.json|jsonl> [--keluar <berkas.jsonl>]";
if (!kasus && (!order || !/^[0-9a-f]{32}$/.test(order) || !laporan)) {
  console.error(usage);
  process.exit(2);
}
const path = (p) => (p ? resolve(p) : undefined);

/** A path as the file system reads it: links and `..` resolved, also for
 * a file not written yet (through its folder). */
function real(p) {
  if (existsSync(p)) return realpathSync(p);
  const dir = dirname(p);
  return join(existsSync(dir) ? realpathSync(dir) : dir, basename(p));
}

/** The file a path names, if it exists: its device and inode. A hard link
 * is the same file under another path, so its real path differs. */
function inode(p) {
  try {
    const s = statSync(p, { bigint: true });
    return `${s.dev}:${s.ino}`;
  } catch {
    return undefined;
  }
}

/** Two paths name one file: the same real path, or, for files that exist,
 * the same device and inode. */
function sameFile(a, b) {
  if (real(a) === real(b)) return true;
  const id = inode(a);
  return id !== undefined && id === inode(b);
}

// What the run writes (`cek-fakta.spec.ts`): the list and its JSON beside
// the report, or at `--keluar`; the verdicts of a case file at `--keluar`.
const keluar = kasus
  ? path(flag("--keluar"))
  : (path(flag("--keluar")) ??
    path(laporan).replace(/\.md$/, "") + ".perlu-dilihat.md");
const outputs = kasus
  ? [keluar].filter(Boolean)
  : [keluar, keluar.replace(/\.md$/, ".json")];
const inputs = [
  ["--laporan", kasus ? undefined : path(laporan)],
  ["--catatan", kasus ? undefined : path(flag("--catatan"))],
  ["--kasus", path(kasus)],
].filter(([, p]) => p);
// The files of the exports (`<exports>/<order id>/<kind>.json`), by device
// and inode: an output on one of them, by any path, is refused.
const fixtures = resolve(process.env.CLINIC_FIXTURES_DIR ?? ".clinic-fixtures");
const list = (d) => {
  try {
    return readdirSync(d);
  } catch {
    return [];
  }
};
const exportFiles = new Set(
  list(fixtures)
    .filter((d) => /^[0-9a-f]{32}$/.test(d))
    .flatMap((d) => list(join(fixtures, d)).map((f) => join(fixtures, d, f)))
    .map(inode)
    .filter(Boolean),
);
const seen = [];
for (const out of outputs) {
  const id = inode(out);
  const same =
    inputs.find(([, p]) => sameFile(p, out))?.[0] ??
    (id && exportFiles.has(id) ? "data ekspor" : undefined) ??
    seen.filter((o) => sameFile(o, out)).map((o) => `keluaran lain (${o})`)[0];
  if (same) {
    console.error(
      `Tidak ada yang ditulis: berkas keluaran ${out} sama dengan ${same}. Pilih berkas --keluar yang lain.`,
    );
    process.exit(2);
  }
  seen.push(out);
}

// The run reads its paths from `CLINIC_CEK_*`, so an inherited one was never
// checked: `CLINIC_CEK_KELUAR` left in the shell named the case file in
// --kasus mode without --keluar, and the run wrote over it. Every inherited
// one is dropped; the run gets only the paths checked above.
const env = Object.fromEntries(
  Object.entries(process.env).filter(([k]) => !/^CLINIC_CEK(_|$)/.test(k)),
);
env.NUAVE_AUDIT_MODE = "synthetic";
env.CLINIC_CEK = "1";
if (kasus) env.CLINIC_CEK_KASUS = path(kasus);
else {
  env.CLINIC_CEK_ORDER = order;
  env.CLINIC_CEK_LAPORAN = path(laporan);
  if (flag("--catatan")) env.CLINIC_CEK_CATATAN = path(flag("--catatan"));
}
// The run writes exactly the paths checked above.
if (keluar) env.CLINIC_CEK_KELUAR = keluar;
const result = spawnSync(
  "npx",
  [
    "vitest",
    "run",
    "--config",
    "vitest.live-provider.config.ts",
    "scripts/clinic-replay/cek-fakta.spec.ts",
    "-t",
    "npm run clinic:cek-fakta",
  ],
  { stdio: "inherit", env },
);
process.exit(result.status ?? 1);
