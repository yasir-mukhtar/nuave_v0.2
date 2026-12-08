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
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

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
const env = { ...process.env, NUAVE_AUDIT_MODE: "synthetic", CLINIC_CEK: "1" };
if (kasus) env.CLINIC_CEK_KASUS = path(kasus);
else {
  env.CLINIC_CEK_ORDER = order;
  env.CLINIC_CEK_LAPORAN = path(laporan);
  if (flag("--catatan")) env.CLINIC_CEK_CATATAN = path(flag("--catatan"));
}
if (flag("--keluar")) env.CLINIC_CEK_KELUAR = path(flag("--keluar"));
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
