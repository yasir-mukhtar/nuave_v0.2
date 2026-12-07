// @vitest-environment node
/**
 * `npm run clinic:lanjut-lokal -- <order id> [--bayar --batas-usd <n>]`
 * (`lanjut-lokal-cli.mjs`): one stored order's report half, resumed locally
 * from its export (`lanjut-lokal.ts`). Dry by default: no model is called.
 * Paid mode only with both flags, checked again here.
 */
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  FAKTA_MODEL,
  faktaModels,
} from "../../src/lib/clinic-report/fakta-models";
import { liveClinicProviders } from "../../src/lib/clinic-report/providers";
import { FIXTURES } from "./load";
import {
  lanjutLokal,
  ringkasan,
  tulisKeluaran,
  type Mode,
} from "./lanjut-lokal";

const orderId = process.env.CLINIC_LANJUT_ORDER ?? "";
const dir = resolve(process.env.CLINIC_LANJUT_DIR || join(FIXTURES, orderId));

describe.runIf(!!process.env.CLINIC_LANJUT)(
  "npm run clinic:lanjut-lokal",
  () => {
    it("resumes the stored order locally and writes the outputs", async () => {
      expect(existsSync(dir), `tidak ada ekspor di ${dir}`).toBe(true);
      const bayar = process.env.CLINIC_LANJUT_BAYAR === "1";
      const batas = Number(process.env.CLINIC_LANJUT_BATAS_USD);
      let mode: Mode = { jenis: "kering" };
      if (bayar) {
        expect(
          Number.isFinite(batas) && batas > 0 && batas <= 1,
          "mode bayar butuh --batas-usd lebih dari 0 dan paling banyak 1.00",
        ).toBe(true);
        const { analyst, chat } = liveClinicProviders({ firecrawlKey: "" });
        mode = {
          jenis: "bayar",
          batasUsd: batas,
          models: faktaModels({ analyst, chat }),
        };
      }
      const h = await lanjutLokal({
        dir,
        orderId,
        mode,
        modelOf: { ...FAKTA_MODEL },
      });
      const out = tulisKeluaran(dir, h);
      console.info(`${ringkasan(h)}\nKeluaran: ${out}`);
      if (h.mode === "bayar") expect(h.dipakaiUsd).toBeLessThanOrEqual(batas);
    }, 1_800_000);
  },
);
