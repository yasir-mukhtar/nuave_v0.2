// @vitest-environment node
/**
 * Step 0 of the local resume (`lanjut-lokal.ts`): on the unchanged code,
 * the AC-07 export (order 70bd8f53…, never in Git) resumed in dry mode asks
 * no model at all and gives back the stored final report exactly: the same
 * report text (its `f-naskah-akhir` key, sha256 of the markdown, first 16:
 * 9ffe8c10eaf942f3) and the same final text. Skipped when the export is
 * absent (`CLINIC_FIXTURES_DIR`, default `.clinic-fixtures`).
 *
 *   npx vitest run --config vitest.live-provider.config.ts scripts/clinic-replay/lanjut-lokal-bukti.spec.ts
 */
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { FAKTA_MODEL } from "../../src/lib/clinic-report/fakta-models";
import { FIXTURES } from "./load";
import {
  batasTerburuk,
  belanjaSebelumnya,
  bukuBelanjaPesanan,
  lanjutLokal,
} from "./lanjut-lokal";

/** A fresh spend book per test, never the export folder's. */
const buku = () =>
  join(mkdtempSync(join(tmpdir(), "lanjut-lokal-")), "belanja.jsonl");

const AC07 = "70bd8f53feca367a204fbf4fa5c35ef9";
const dir = join(FIXTURES, AC07);
const stored = <T>(kind: string): T =>
  JSON.parse(
    (
      JSON.parse(readFileSync(join(dir, `${kind}.json`), "utf8"))[0]
        .results[0] as { body: string }
    ).body,
  ) as T;

describe.runIf(existsSync(join(dir, "f-l1-call.json")))(
  "lanjut lokal, langkah 0: AC-07 dari simpanan",
  () => {
    it("asks no model and rebuilds the stored report exactly", async () => {
      const h = await lanjutLokal({
        dir,
        orderId: AC07,
        mode: { jenis: "kering" },
        modelOf: { ...FAKTA_MODEL },
        bukuBelanja: buku(),
      });
      expect(h.baris.filter((b) => b.sumber !== "tersimpan")).toEqual([]);
      expect(h.adaPengganti).toBe(false);
      expect(h.berhenti).toBeNull();
      expect(h.sidikTersimpan).toBe("9ffe8c10eaf942f3");
      expect(h.sidik).toBe("9ffe8c10eaf942f3");
      expect(h.report?.markdown).toBe(
        stored<{ markdown: string }>("report").markdown,
      );
      expect(h.finalText).toBe(stored<{ text: string }>("f-naskah-akhir").text);
      // Every stored L1, L3 and L5 answer was read from storage.
      expect(h.baris.map((b) => `${b.tahap}:${b.langkah}`).sort()).toEqual(
        [
          "l1:rencana",
          ...[1, 2, 3, 4].flatMap((n) => [
            `l1:bagian-${n}`,
            `l1:koreksi-bagian-${n}`,
          ]),
          "l1:sintesis",
          "l3:naskah",
          "l3:naskah-ulang",
          "l5:pembaca",
        ].sort(),
      );
    }, 120_000);

    // The paid brake, with fake models (nothing is sent anywhere): the
    // stored reader answer is left out, so L5 is the one step to call.
    const tanpa =
      (...langkah: string[]) =>
      (r: { kind: string; item: string }) =>
        /^f-l[135]-call$/.test(r.kind) &&
        langkah.includes(r.item.split("#")[0]);
    const fake = (asked: string[], costUsd: number) => {
      const answer = (langkah: string) => {
        const rows = JSON.parse(
          readFileSync(
            join(
              dir,
              `f-${langkah === "pembaca" ? "l5" : langkah.startsWith("naskah") ? "l3" : "l1"}-call.json`,
            ),
            "utf8",
          ),
        )[0].results as Array<{ item: string; body: string }>;
        const row = rows.find((r) => r.item.startsWith(`${langkah}#`))!;
        return (JSON.parse(row.body) as { text: string }).text;
      };
      const m = async (c: { langkah: string }) => {
        asked.push(c.langkah);
        return { text: answer(c.langkah), costUsd };
      };
      return { penyelidik: m, naskah: m, pembaca: m };
    };

    it("paid: calls only the missing allowed step, and counts its cost", async () => {
      const asked: string[] = [];
      const h = await lanjutLokal({
        dir,
        orderId: AC07,
        mode: { jenis: "bayar", batasUsd: 1, models: fake(asked, 0.33) },
        modelOf: { ...FAKTA_MODEL },
        bukuBelanja: buku(),
        lewati: tanpa("pembaca"),
      });
      expect(asked).toEqual(["pembaca"]);
      expect(h.dipakaiUsd).toBeCloseTo(0.33);
      expect(h.sidik).toBe("9ffe8c10eaf942f3");
    }, 120_000);

    it("paid: refuses before sending when the worst case passes the cap", async () => {
      const asked: string[] = [];
      const h = await lanjutLokal({
        dir,
        orderId: AC07,
        mode: { jenis: "bayar", batasUsd: 0.1, models: fake(asked, 0.33) },
        modelOf: { ...FAKTA_MODEL },
        bukuBelanja: buku(),
        lewati: tanpa("pembaca"),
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
        bukuBelanja: buku(),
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
        bukuBelanja: buku(),
        maxCalls: 1,
        lewati: tanpa("sintesis", "pembaca"),
      });
      expect(asked).toEqual(["sintesis"]);
      expect(h.berhenti).toMatch(/batasnya 1/);
      expect(h.dipakaiUsd).toBeCloseTo(0.1);
    }, 120_000);

    it("dry: lists the step with no stored answer and its estimate, calls nothing", async () => {
      const h = await lanjutLokal({
        dir,
        orderId: AC07,
        mode: { jenis: "kering" },
        modelOf: { ...FAKTA_MODEL },
        bukuBelanja: buku(),
        lewati: tanpa("sintesis"),
      });
      const pending = h.baris.filter((b) => b.sumber !== "tersimpan");
      expect(pending.map((b) => b.langkah)).toEqual(["sintesis"]);
      expect(pending[0].usd).toBeGreaterThan(0.05);
      expect(pending[0].usd).toBeLessThan(0.2);
      expect(h.adaPengganti).toBe(true);
      // The stand-in is the stored synthesis itself: same report.
      expect(h.sidik).toBe("9ffe8c10eaf942f3");
    }, 120_000);

    it("the worst case covers the analyst's measured input (AC-07 reader: 84,952 characters, 47,518 tokens)", () => {
      const model = FAKTA_MODEL.pembaca;
      // The real cost of that input with every output token spent.
      const real = (47_518 * 4 + 16_000 * 20) / 1_000_000;
      expect(batasTerburuk(model, 84_952, 16_000)).toBeGreaterThanOrEqual(real);
    });

    it("paid: the cap holds for the order across runs; an unsettled call counts at its worst case", async () => {
      const book = buku();
      writeFileSync(
        book,
        [
          { id: "a", status: "kirim", langkah: "sintesis", usd: 0.2, at: "" },
          { id: "a", status: "selesai", usd: 0.15, at: "" },
          { id: "b", status: "kirim", langkah: "naskah", usd: 0.8, at: "" },
        ]
          .map((x) => JSON.stringify(x))
          .join("\n") + "\n",
      );
      expect(belanjaSebelumnya(book)).toBeCloseTo(0.95);
      const asked: string[] = [];
      const h = await lanjutLokal({
        dir,
        orderId: AC07,
        mode: { jenis: "bayar", batasUsd: 1, models: fake(asked, 0.01) },
        modelOf: { ...FAKTA_MODEL },
        bukuBelanja: book,
        lewati: tanpa("pembaca"),
      });
      expect(asked).toEqual([]);
      expect(h.priorUsd).toBeCloseTo(0.95);
      expect(h.berhenti).toMatch(/di jalan sebelumnya/);
    }, 120_000);

    it("paid: every call is on the spend book before it is sent, and settled after", async () => {
      const book = buku();
      const asked: string[] = [];
      await lanjutLokal({
        dir,
        orderId: AC07,
        mode: { jenis: "bayar", batasUsd: 1, models: fake(asked, 0.33) },
        modelOf: { ...FAKTA_MODEL },
        bukuBelanja: book,
        lewati: tanpa("pembaca"),
      });
      const lines = readFileSync(book, "utf8").trim().split("\n");
      expect(lines.map((l) => JSON.parse(l).status)).toEqual([
        "kirim",
        "selesai",
      ]);
      expect(belanjaSebelumnya(book)).toBeCloseTo(0.33);
    }, 120_000);

    it("paid: a cap above USD 1.00 is held to 1.00 inside the tool too", async () => {
      const asked: string[] = [];
      const h = await lanjutLokal({
        dir,
        orderId: AC07,
        mode: { jenis: "bayar", batasUsd: 5, models: fake(asked, 0.01) },
        modelOf: { ...FAKTA_MODEL },
        bukuBelanja: buku(),
        lewati: tanpa("pembaca"),
      });
      expect(h.capUsd).toBe(1);
    }, 120_000);

    it("paid: a cap that is not a finite number is refused before anything runs", async () => {
      for (const batasUsd of [Number.NaN, Infinity, -1, 0]) {
        const asked: string[] = [];
        await expect(
          lanjutLokal({
            dir,
            orderId: AC07,
            mode: { jenis: "bayar", batasUsd, models: fake(asked, 0.01) },
            modelOf: { ...FAKTA_MODEL },
            bukuBelanja: buku(),
          }),
        ).rejects.toThrow(/Batas USD tidak sah/);
        expect(asked).toEqual([]);
      }
    });

    it("paid: a second paid run of the same order is refused while the lock stands; the lock is removed after a run", async () => {
      const book = buku();
      writeFileSync(`${book}.lock`, "123 lain\n");
      const asked: string[] = [];
      await expect(
        lanjutLokal({
          dir,
          orderId: AC07,
          mode: { jenis: "bayar", batasUsd: 1, models: fake(asked, 0.01) },
          modelOf: { ...FAKTA_MODEL },
          bukuBelanja: book,
        }),
      ).rejects.toThrow(/sedang berjalan/);
      expect(asked).toEqual([]);
      const other = buku();
      await lanjutLokal({
        dir,
        orderId: AC07,
        mode: { jenis: "bayar", batasUsd: 1, models: fake(asked, 0.01) },
        modelOf: { ...FAKTA_MODEL },
        bukuBelanja: other,
        lewati: tanpa("pembaca"),
      });
      expect(existsSync(`${other}.lock`)).toBe(false);
    }, 120_000);

    it("the spend book belongs to the order, under the canonical export folder, whatever --dir is", () => {
      expect(bukuBelanjaPesanan(AC07)).toBe(
        resolve(join(FIXTURES, AC07, "lanjut-lokal", "belanja.jsonl")),
      );
    });
  },
);
