#!/usr/bin/env node
// Spec 032 AC-07 (PR E5c): the offline AC-07 tools on one order's saved
// records (`ac07.spec.ts`). No model and no data provider is called.
//
//   npm run clinic:ac07-seed -- <n>
//   npm run clinic:ac07-sample -- <order id> --seed <n> [--dir <folder>] [--out <file>]
//   npm run clinic:ac07-measure -- <order id> [--dir <folder>] [--out <file>]
//
// The records default to `.clinic-fixtures/<order id>/` (export.sh); the
// output defaults to `.clinic-fixtures/<order id>/ac07/`, outside Git.
//
// PR AC-07 sample (Fable, PR #270 2c): the seed is fixed BEFORE the AC-07
// order is made. `clinic:ac07-seed` writes it with the time to
// `.clinic-fixtures/ac07/seed.json` (outside Git) and never overwrites it;
// `clinic:ac07-sample` refuses a seed that is not the one recorded there,
// and prints when it was recorded.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const FIXTURES = process.env.CLINIC_FIXTURES_DIR ?? ".clinic-fixtures";
const SEED_FILE = resolve(join(FIXTURES, "ac07", "seed.json"));

const [tool, ...args] = process.argv.slice(2);

if (tool === "seed") {
  const seed = args.find((a) => !a.startsWith("--"));
  if (!/^\d+$/.test(seed ?? "")) {
    console.error("Pakai: npm run clinic:ac07-seed -- <angka>");
    process.exit(2);
  }
  if (existsSync(SEED_FILE)) {
    const old = JSON.parse(readFileSync(SEED_FILE, "utf8"));
    console.error(
      `Seed AC-07 sudah tercatat: ${old.seed}, pada ${old.tercatat} (${SEED_FILE}).\n` +
        "Seed tidak ditimpa. Untuk AC-07 baru, hapus berkas itu dengan tangan, catat seed baru, " +
        "dan tulis seed baru itu di permintaan izin kepada Yasir sebelum pesanan dibuat.",
    );
    process.exit(1);
  }
  mkdirSync(dirname(SEED_FILE), { recursive: true });
  const record = { seed: Number(seed), tercatat: new Date().toISOString() };
  writeFileSync(SEED_FILE, `${JSON.stringify(record, null, 2)}\n`);
  console.info(
    `Seed AC-07 ${record.seed} tercatat pada ${record.tercatat}: ${SEED_FILE}\n` +
      "Tulis seed ini di permintaan izin AC-07 kepada Yasir, sebelum pesanan dibuat.",
  );
  process.exit(0);
}

const flag = (name) => {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
};
// The positions of flag values, so a value is never taken for the order.
const valued = new Set(
  ["--seed", "--dir", "--out"]
    .map((f) => args.indexOf(f))
    .filter((at) => at >= 0)
    .map((at) => at + 1),
);
const order = args.find((a, i) => !a.startsWith("--") && !valued.has(i));
const seed = flag("--seed");
if (
  !["sample", "measure"].includes(tool) ||
  !order ||
  !/^[0-9a-f-]{32,36}$/.test(order) ||
  (tool === "sample" && !/^\d+$/.test(seed ?? ""))
) {
  console.error(
    "Pakai: npm run clinic:ac07-seed -- <angka>\n" +
      "       npm run clinic:ac07-sample -- <id pesanan> --seed <angka> [--dir <folder>] [--out <berkas>]\n" +
      "       npm run clinic:ac07-measure -- <id pesanan> [--dir <folder>] [--out <berkas>]",
  );
  process.exit(2);
}
let seedTercatat;
if (tool === "sample") {
  if (!existsSync(SEED_FILE)) {
    console.error(
      `Belum ada seed AC-07 yang tercatat (${SEED_FILE}).\n` +
        "Seed harus dicatat sebelum pesanan AC-07 dibuat: npm run clinic:ac07-seed -- <angka>.",
    );
    process.exit(1);
  }
  const recorded = JSON.parse(readFileSync(SEED_FILE, "utf8"));
  if (String(recorded.seed) !== String(Number(seed))) {
    console.error(
      `Seed ${seed} bukan seed yang tercatat (${recorded.seed}, pada ${recorded.tercatat}). Sampel tidak dibuat.`,
    );
    process.exit(1);
  }
  seedTercatat = recorded.tercatat;
  console.info(`Seed ${recorded.seed} tercatat pada ${recorded.tercatat}.`);
}
const result = spawnSync(
  "npx",
  [
    "vitest",
    "run",
    "--config",
    "vitest.live-provider.config.ts",
    "scripts/clinic-replay/ac07.spec.ts",
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      CLINIC_AC07: tool,
      CLINIC_AC07_ORDER: order,
      ...(seed ? { CLINIC_AC07_SEED: seed } : {}),
      ...(seedTercatat ? { CLINIC_AC07_SEED_AT: seedTercatat } : {}),
      ...(flag("--dir") ? { CLINIC_AC07_DIR: flag("--dir") } : {}),
      ...(flag("--out") ? { CLINIC_AC07_OUT: flag("--out") } : {}),
    },
  },
);
process.exit(result.status ?? 1);
