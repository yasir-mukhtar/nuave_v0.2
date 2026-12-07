// @vitest-environment node
/**
 * The local resume (`lanjut-lokal.ts`) on the AC-07 export (order
 * 70bd8f53…, never in Git). Skipped when the export is absent
 * (`CLINIC_FIXTURES_DIR`, default `.clinic-fixtures`).
 *
 * Step 0 (PR G1, on the code before the bundles): dry mode asked no model
 * and gave back the stored report exactly (its `f-naskah-akhir` key, sha256
 * of the markdown, first 16: 9ffe8c10eaf942f3). Since the bundles (PR G2)
 * the synthesis prompt changed, so the proof here is the one that matters
 * for the paid step: every L1 plan, part and return is still read from
 * storage (their prompts are byte-identical), and only the synthesis, the
 * writer (L3) and the reader (L5) would be called, with their estimate
 * under the USD 1.00 cap.
 *
 *   npx vitest run --config vitest.live-provider.config.ts scripts/clinic-replay/lanjut-lokal-bukti.spec.ts
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { FAKTA_MODEL } from "../../src/lib/clinic-report/fakta-models";
import { FIXTURES } from "./load";
import { lanjutLokal, PAID_STEPS } from "./lanjut-lokal";

const AC07 = "70bd8f53feca367a204fbf4fa5c35ef9";
const dir = join(FIXTURES, AC07);

const L1_PARTS = [
  "rencana",
  ...[1, 2, 3, 4].flatMap((n) => [`bagian-${n}`, `koreksi-bagian-${n}`]),
];

describe.runIf(existsSync(join(dir, "f-l1-call.json")))(
  "lanjut lokal pada ekspor AC-07",
  () => {
    it("dry: every L1 part is read from storage; only the synthesis, L3 and L5 would be called, within the cap", async () => {
      const h = await lanjutLokal({
        dir,
        orderId: AC07,
        mode: { jenis: "kering" },
        modelOf: { ...FAKTA_MODEL },
      });
      const stored = h.baris
        .filter((b) => b.sumber === "tersimpan")
        .map((b) => b.langkah);
      expect([...stored].sort()).toEqual(
        expect.arrayContaining([...L1_PARTS].sort()),
      );
      const called = h.baris.filter((b) => b.sumber !== "tersimpan");
      expect(called.map((b) => `${b.tahap}:${b.langkah}`)).toEqual([
        "l1:sintesis",
        "l3:naskah",
        "l3:naskah-ulang",
        "l5:pembaca",
      ]);
      expect(called.every((b) => PAID_STEPS.has(b.langkah))).toBe(true);
      const est = called.reduce((s, b) => s + b.usd, 0);
      const bound = called.reduce((s, b) => s + (b.batasUsd ?? 0), 0);
      expect(est).toBeLessThan(1);
      expect(bound).toBeLessThan(1);
      // Dry mode never passes for a report.
      expect(h.adaPengganti).toBe(true);
    }, 120_000);

    // The paid brake, with fake models (nothing is sent anywhere): each
    // answers with the stored answer of the same step name.
    const tanpa =
      (...langkah: string[]) =>
      (r: { kind: string; item: string }) =>
        /^f-l[135]-call$/.test(r.kind) &&
        langkah.includes(r.item.split("#")[0]);
    const fake = (asked: string[], costUsd: number) => {
      const answer = (langkah: string) => {
        const file =
          langkah === "pembaca"
            ? "l5"
            : langkah.startsWith("naskah")
              ? "l3"
              : "l1";
        const rows = JSON.parse(
          readFileSync(join(dir, `f-${file}-call.json`), "utf8"),
        )[0].results as Array<{ item: string; body: string }>;
        const row = rows.find((r) => r.item.startsWith(`${langkah}#`));
        return row
          ? (JSON.parse(row.body) as { text: string }).text
          : '{"kalimat": {}, "saran": {}}';
      };
      const m = async (c: { langkah: string }) => {
        asked.push(c.langkah);
        return { text: answer(c.langkah), costUsd };
      };
      return { penyelidik: m, naskah: m, pembaca: m };
    };

    it("paid: calls only the allowed steps that are not stored, and counts their cost", async () => {
      const asked: string[] = [];
      const h = await lanjutLokal({
        dir,
        orderId: AC07,
        mode: { jenis: "bayar", batasUsd: 1, models: fake(asked, 0.01) },
        modelOf: { ...FAKTA_MODEL },
      });
      expect(asked.length).toBeGreaterThan(0);
      expect(asked[0]).toBe("sintesis");
      expect(asked.every((l) => PAID_STEPS.has(l))).toBe(true);
      expect(asked.some((l) => L1_PARTS.includes(l))).toBe(false);
      expect(h.dipakaiUsd).toBeCloseTo(0.01 * asked.length);
    }, 120_000);

    it("paid: refuses before sending when the worst case passes the cap", async () => {
      const asked: string[] = [];
      const h = await lanjutLokal({
        dir,
        orderId: AC07,
        mode: { jenis: "bayar", batasUsd: 0.1, models: fake(asked, 0.01) },
        modelOf: { ...FAKTA_MODEL },
      });
      expect(asked).toEqual([]);
      expect(h.dipakaiUsd).toBe(0);
      expect(h.berhenti).toMatch(/melewati batas USD 0\.10/);
      expect(h.report).toBeNull();
    }, 120_000);

    it("paid: never calls an L1 part, even one with no stored answer", async () => {
      const asked: string[] = [];
      const h = await lanjutLokal({
        dir,
        orderId: AC07,
        mode: { jenis: "bayar", batasUsd: 1, models: fake(asked, 0.01) },
        modelOf: { ...FAKTA_MODEL },
        lewati: tanpa("bagian-2"),
      });
      expect(asked).toEqual([]);
      expect(h.berhenti).toMatch(/bagian-2 tidak tersimpan/);
    }, 120_000);

    it("paid: stops at the call cap", async () => {
      const asked: string[] = [];
      const h = await lanjutLokal({
        dir,
        orderId: AC07,
        mode: { jenis: "bayar", batasUsd: 1, models: fake(asked, 0.1) },
        modelOf: { ...FAKTA_MODEL },
        maxCalls: 1,
      });
      expect(asked).toEqual(["sintesis"]);
      expect(h.berhenti).toMatch(/batasnya 1/);
      expect(h.dipakaiUsd).toBeCloseTo(0.1);
    }, 120_000);
  },
);
