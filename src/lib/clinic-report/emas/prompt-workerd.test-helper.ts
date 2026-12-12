/**
 * Test-only: the worker `prompt-workerd.test.ts` runs in workerd, the
 * Workers runtime the engine runs on. It builds every prompt of the
 * synthetic order's whole run (no real clinic; the made-up answers of
 * `jawaban-tiruan.test-helper.ts`) and prints the SHA-256 of each. The
 * prompts hold `Intl` output (amounts such as "Rp12.000.000" from
 * `toLocaleString("id-ID")`, dates such as "1 Desember 2026"), which the
 * byte proofs under Node cannot vouch for in workerd (review 121, 287-N8
 * (d)).
 */
import { sha256Hex } from "../../orders/link-secret";
import { jawabanTiruan } from "./jawaban-tiruan.test-helper";
import { kasusDariBaris } from "./kasus";
import {
  barisSintetis,
  INTAKE_SINTETIS,
  ORDER_SINTETIS,
} from "./kasus-sintetis.test-helper";
import { teksPrompt } from "./prompt";
import { urutanEmas } from "./urutan";

/** Each call of the run, with the SHA-256 of its texts as the runner
 * writes them (`teksPrompt`). */
export async function shaPromptSintetis(): Promise<Array<[string, string]>> {
  const kasus = kasusDariBaris({
    orderId: ORDER_SINTETIS,
    intake: INTAKE_SINTETIS,
    baris: barisSintetis,
  });
  const j = jawabanTiruan(kasus);
  const h = urutanEmas({ kasus, jawab: (l) => j[l.panggilan.langkah] });
  const out: Array<[string, string]> = [];
  for (const l of h.panggilan)
    out.push([l.panggilan.langkah, await sha256Hex(teksPrompt(l.panggilan))]);
  return out;
}

/** The worker: `workerd test` calls `test`; it fails when one prompt
 * differs from Node's (`EXPECTED`). */
const worker = {
  async test(_controller: unknown, env: { EXPECTED: string }) {
    const got = await shaPromptSintetis();
    console.log(`SHA-PROMPT ${JSON.stringify(got)}`);
    if (JSON.stringify(got) !== env.EXPECTED)
      throw new Error("Prompt di workerd berbeda dari prompt di Node.");
  },
};

export default worker;
