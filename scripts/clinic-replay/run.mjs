#!/usr/bin/env node
// Spec 032 R-12: `npm run clinic:replay -- <order id or number> [--out <folder>]`
// replays a saved order's `fakta` report half from `.clinic-fixtures/` with
// the sample answers in `scripts/clinic-replay/contoh/`, offline and free
// (`fakta-replay.spec.ts`). The outputs stay outside Git.
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const at = args.indexOf("--out");
const out = at >= 0 ? args[at + 1] : undefined;
const order = args.find((a, i) => !a.startsWith("--") && i !== at + 1);
if (!order) {
  console.error(
    "Pakai: npm run clinic:replay -- <id atau nomor pesanan> [--out <folder>]",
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
    "scripts/clinic-replay/fakta-replay.spec.ts",
    // PR E3: the L1 checks on real data, with the negative samples
    // (writes negatif.md to the output folder).
    "scripts/clinic-replay/lembar.spec.ts",
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      CLINIC_REPLAY: "1",
      CLINIC_REPLAY_ORDER: order,
      ...(out ? { CLINIC_REPLAY_OUT: out } : {}),
    },
  },
);
process.exit(result.status ?? 1);
