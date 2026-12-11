#!/usr/bin/env node
// Local resume of one stored `fakta` order (`lanjut-lokal.ts`):
//
//   npm run clinic:lanjut-lokal -- <order id> [--dir <folder>]
//   npm run clinic:lanjut-lokal -- <order id> --bayar --batas-usd 1.00
//
// Dry by default: no model is called; the steps with no stored answer are
// listed with an estimated cost. Paid mode needs BOTH `--bayar` and
// `--batas-usd <n>` (at most 1.00), and calls a real model only for the
// synthesis, L3 and L5, at most 5 times, never past the cap. The records
// default to `.clinic-fixtures/<order id>/` (export.sh); the outputs go to
// `<that folder>/lanjut-lokal/<time>-<mode>/`, outside Git.
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const flag = (name) => {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
};
const valued = new Set(
  ["--dir", "--batas-usd"]
    .map((f) => args.indexOf(f))
    .filter((at) => at >= 0)
    .map((at) => at + 1),
);
const order = args.find((a, i) => !a.startsWith("--") && !valued.has(i));
const bayar = args.includes("--bayar");
const batas = flag("--batas-usd");
const usage =
  "Pakai: npm run clinic:lanjut-lokal -- <id pesanan> [--dir <folder>]\n" +
  "       npm run clinic:lanjut-lokal -- <id pesanan> --bayar --batas-usd <paling banyak 1.00>";
if (!order || !/^[0-9a-f-]{32,36}$/.test(order)) {
  console.error(usage);
  process.exit(2);
}
if (bayar || batas !== undefined) {
  const n = Number(batas);
  if (!bayar || batas === undefined || !(n > 0 && n <= 1)) {
    console.error(
      "Mode bayar butuh dua tanda sekaligus: --bayar dan --batas-usd <angka lebih dari 0, paling banyak 1.00>. Tidak ada yang dijalankan.\n" +
        usage,
    );
    process.exit(2);
  }
  // The spend book of an order lives under its canonical export folder; a
  // copied export would start with an empty book (Fable, PR #276).
  if (args.includes("--dir")) {
    console.error(
      "Mode bayar tidak menerima --dir: jalankan dari ekspor asli pesanan (CLINIC_FIXTURES_DIR/<id pesanan>), supaya buku belanjanya terhitung. Tidak ada yang dijalankan.",
    );
    process.exit(2);
  }
}
const result = spawnSync(
  "npx",
  [
    "vitest",
    "run",
    "--config",
    "vitest.live-provider.config.ts",
    "scripts/clinic-replay/lanjut-lokal.spec.ts",
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      // The tool's own brake guards the money; the order ledger is not
      // used here (no order row is made in the local database).
      NUAVE_AUDIT_MODE: "synthetic",
      CLINIC_LANJUT: "1",
      CLINIC_LANJUT_ORDER: order,
      ...(bayar
        ? { CLINIC_LANJUT_BAYAR: "1", CLINIC_LANJUT_BATAS_USD: batas }
        : {}),
      ...(flag("--dir") ? { CLINIC_LANJUT_DIR: flag("--dir") } : {}),
    },
  },
);
process.exit(result.status ?? 1);
