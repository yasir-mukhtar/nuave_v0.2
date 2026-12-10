#!/usr/bin/env node
// The gold recipe on one exported order (`resep-emas.ts`):
//
//   npm run clinic:resep-emas -- <order id>
//   npm run clinic:resep-emas -- <order id> --bayar --batas-usd 9.00
//
// Dry by default: the rehearsal. No model is called; every prompt is built
// and written to the output folder, with its size, expected output and
// time, estimated and worst-case cost, and the brake a whole run needs.
// The command fails when a call would not fit. Paid mode needs BOTH
// `--bayar` and `--batas-usd <n>` (at most 9.00), is refused while code is
// changed but not committed, and ends with an explicit status: it fails
// unless the report is SIAP DIBACA. Every answer is saved as it returns;
// the same commit started again goes on from its finished calls.
// A step that already failed twice technically on this commit is tried
// again only with `--ulang-teknis <langkah>` (several: comma-separated).
// A failure before anything is billed (a missing key, 401, 429, an
// overloaded provider) books nothing; a lock left by a dead process is
// cleared with a notice. The export is read from
// `CLINIC_FIXTURES_DIR/<order id>/` (default `.clinic-fixtures`, outside
// Git); the outputs go to
// `<that folder>/resep-emas/<time>-<mode>/`.
//
//   npm run clinic:resep-emas -- 70bd8f53feca367a204fbf4fa5c35ef9 --asap
//
// The smoke call, PAID and NOT part of the judged run: the writer's first
// call (naskah-1), once, from the sheet of 5 December, with a hard cap of
// USD 0.10 fixed in code. Refused while code is changed but not
// committed. Its outputs go to `<that folder>/resep-emas-asap/<time>/`
// and are never read by the recipe.
//
// At the end the command prints the status block and the output folder
// (for a rehearsal, also the cost of a fresh run and the brake it needs).
import { execSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const args = process.argv.slice(2);
const flag = (name) => {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
};
const valued = new Set(
  ["--batas-usd", "--ulang-teknis"]
    .map((f) => args.indexOf(f))
    .filter((at) => at >= 0)
    .map((at) => at + 1),
);
const order = args.find((a, i) => !a.startsWith("--") && !valued.has(i));
const bayar = args.includes("--bayar");
const asap = args.includes("--asap");
const batas = flag("--batas-usd");
const usage =
  "Pakai: npm run clinic:resep-emas -- <id pesanan>\n" +
  "       npm run clinic:resep-emas -- <id pesanan> --bayar --batas-usd <paling banyak 9.00> [--ulang-teknis <langkah>]\n" +
  "       npm run clinic:resep-emas -- 70bd8f53feca367a204fbf4fa5c35ef9 --asap   (uji asap berbayar, satu panggilan penulis, paling banyak USD 0.10)";
if (!order || !/^[0-9a-f]{32}$/.test(order)) {
  console.error(usage);
  process.exit(2);
}
const git = (cmd) => {
  try {
    return execSync(cmd, { encoding: "utf8" }).trim();
  } catch {
    return null;
  }
};
const commit = git("git rev-parse HEAD");
const dirty = git(
  "git status --porcelain -- src scripts package.json package-lock.json",
);
if (asap) {
  if (bayar || batas !== undefined || flag("--ulang-teknis") !== undefined) {
    console.error(
      "--asap berdiri sendiri: tanpa --bayar, --batas-usd, atau --ulang-teknis. Batasnya USD 0.10, tetap di kode. Tidak ada yang dijalankan.\n" +
        usage,
    );
    process.exit(2);
  }
  if (order !== "70bd8f53feca367a204fbf4fa5c35ef9") {
    console.error(
      "--asap hanya untuk pesanan 70bd8f53feca367a204fbf4fa5c35ef9: lembar 5 Desember adalah lembar klinik itu. Tidak ada yang dijalankan.",
    );
    process.exit(2);
  }
}
if (bayar || batas !== undefined || asap) {
  const n = Number(batas);
  if (!asap && (!bayar || batas === undefined || !(n > 0 && n <= 9))) {
    console.error(
      "Mode bayar butuh dua tanda sekaligus: --bayar dan --batas-usd <angka lebih dari 0, paling banyak 9.00>. Tidak ada yang dijalankan.\n" +
        usage,
    );
    process.exit(2);
  }
  if (commit === null || dirty === null || dirty !== "") {
    console.error(
      "Mode bayar ditolak: kode yang dijalankan harus sama dengan satu commit. Ada perubahan yang belum di-commit di src, scripts, atau package.json (atau Git tidak terbaca). Tidak ada yang dijalankan.\n" +
        (dirty ?? ""),
    );
    process.exit(2);
  }
}
// Paid mode, the smoke call and a retry come from this command's flags
// only: every CLINIC_RESEP… setting an earlier command left in the shell
// is dropped before the test runner starts (Astra, PR #280 round 2
// finding 1: a free rehearsal once paid when the shell still held
// CLINIC_RESEP_BAYAR and a valid CLINIC_RESEP_BATAS_USD).
const shell = Object.fromEntries(
  Object.entries(process.env).filter(([k]) => !k.startsWith("CLINIC_RESEP")),
);
// The spec writes the closing block here; it is printed after the test
// runner's own lines.
const hasilDir = mkdtempSync(join(tmpdir(), "resep-emas-hasil-"));
const hasil = join(hasilDir, "akhir.md");
const result = spawnSync(
  "npx",
  [
    "vitest",
    "run",
    "--config",
    "vitest.live-provider.config.ts",
    "scripts/clinic-replay/resep-emas.spec.ts",
    "-t",
    asap ? "uji asap" : "npm run clinic:resep-emas",
  ],
  {
    stdio: "inherit",
    env: {
      ...shell,
      // The tool's own brake guards the money; the order ledger is not
      // used here (no order row is made anywhere).
      NUAVE_AUDIT_MODE: "synthetic",
      CLINIC_RESEP: "1",
      CLINIC_RESEP_ORDER: order,
      CLINIC_RESEP_COMMIT: commit ?? "tidak diketahui",
      CLINIC_RESEP_KOTOR: dirty ? "1" : "0",
      CLINIC_RESEP_HASIL: hasil,
      ...(bayar
        ? { CLINIC_RESEP_BAYAR: "1", CLINIC_RESEP_BATAS_USD: batas }
        : {}),
      ...(asap ? { CLINIC_RESEP_ASAP: "1" } : {}),
      ...(flag("--ulang-teknis")
        ? { CLINIC_RESEP_ULANG: flag("--ulang-teknis") }
        : {}),
    },
  },
);
if (existsSync(hasil)) process.stdout.write(readFileSync(hasil, "utf8"));
rmSync(hasilDir, { recursive: true, force: true });
process.exit(result.status ?? 1);
