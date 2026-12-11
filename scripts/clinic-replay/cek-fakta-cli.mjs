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
// link, or two outputs on one path, is refused before anything runs or is
// written (second review of PR #284).
import { spawnSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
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
const fixtures = real(
  resolve(process.env.CLINIC_FIXTURES_DIR ?? ".clinic-fixtures"),
);
const seen = new Map();
for (const out of outputs) {
  const at = real(out);
  const same =
    inputs.find(([, p]) => real(p) === at)?.[0] ??
    // A file of an export (`<exports>/<order id>/<kind>.json`).
    (existsSync(at) &&
    /^[0-9a-f]{32}$/.test(basename(dirname(at))) &&
    dirname(dirname(at)) === fixtures
      ? "data ekspor"
      : undefined) ??
    (seen.has(at) ? `keluaran lain (${seen.get(at)})` : undefined);
  if (same) {
    console.error(
      `Tidak ada yang ditulis: berkas keluaran ${out} sama dengan ${same}. Pilih berkas --keluar yang lain.`,
    );
    process.exit(2);
  }
  seen.set(at, out);
}

const env = { ...process.env, NUAVE_AUDIT_MODE: "synthetic", CLINIC_CEK: "1" };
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
