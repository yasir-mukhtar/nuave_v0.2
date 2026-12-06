#!/usr/bin/env node
// Spec 032 AC-07 (PR E5c): the offline AC-07 tools on one order's saved
// records (`ac07.spec.ts`). No model and no data provider is called.
//
//   npm run clinic:ac07-sample -- <order id> --seed <n> [--dir <folder>] [--out <file>]
//   npm run clinic:ac07-measure -- <order id> [--dir <folder>] [--out <file>]
//
// The records default to `.clinic-fixtures/<order id>/` (export.sh); the
// output defaults to `.clinic-fixtures/<order id>/ac07/`, outside Git.
import { spawnSync } from "node:child_process";

const [tool, ...args] = process.argv.slice(2);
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
    "Pakai: npm run clinic:ac07-sample -- <id pesanan> --seed <angka> [--dir <folder>] [--out <berkas>]\n" +
      "       npm run clinic:ac07-measure -- <id pesanan> [--dir <folder>] [--out <berkas>]",
  );
  process.exit(2);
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
      ...(flag("--dir") ? { CLINIC_AC07_DIR: flag("--dir") } : {}),
      ...(flag("--out") ? { CLINIC_AC07_OUT: flag("--out") } : {}),
    },
  },
);
process.exit(result.status ?? 1);
