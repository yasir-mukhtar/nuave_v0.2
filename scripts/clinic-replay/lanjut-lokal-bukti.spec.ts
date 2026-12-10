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
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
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
  PAID_STEPS,
} from "./lanjut-lokal";

/** A fresh spend book per test, never the export folder's. */
const buku = () =>
  join(mkdtempSync(join(tmpdir(), "lanjut-lokal-")), "belanja.jsonl");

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
        bukuBelanja: buku(),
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
        bukuBelanja: buku(),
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
        bukuBelanja: buku(),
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
      });
      expect(asked).toEqual(["sintesis"]);
      expect(h.berhenti).toMatch(/batasnya 1/);
      expect(h.dipakaiUsd).toBeCloseTo(0.1);
    }, 120_000);

    it("the worst case covers the analyst's measured input (AC-07 reader: 84,952 characters, 47,518 tokens)", () => {
      // The real cost of that input with every output token spent.
      const real = (47_518 * 4 + 16_000 * 20) / 1_000_000;
      expect(
        batasTerburuk(FAKTA_MODEL.pembaca, 84_952, 16_000),
      ).toBeGreaterThanOrEqual(real);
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
        mode: { jenis: "bayar", batasUsd: 1, models: fake(asked, 0.02) },
        modelOf: { ...FAKTA_MODEL },
        bukuBelanja: book,
      });
      const lines = readFileSync(book, "utf8")
        .trim()
        .split("\n")
        .map((l) => JSON.parse(l) as { status: string });
      expect(lines.map((l) => l.status)).toEqual(
        asked.flatMap(() => ["kirim", "selesai"]),
      );
      expect(belanjaSebelumnya(book)).toBeCloseTo(0.02 * asked.length);
    }, 120_000);

    it("paid: a cap above USD 1.00 is held to 1.00 inside the tool too", async () => {
      const asked: string[] = [];
      const h = await lanjutLokal({
        dir,
        orderId: AC07,
        mode: { jenis: "bayar", batasUsd: 5, models: fake(asked, 0.01) },
        modelOf: { ...FAKTA_MODEL },
        bukuBelanja: buku(),
        maxCalls: 1,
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

    it("an old paid run in the export folder does not change a run that gives its own book; paid answers follow the book's folder", async () => {
      // The export's records without its paid runs (links, nothing copied).
      const tanpaBayar = join(
        mkdtempSync(join(tmpdir(), "lanjut-ekspor-")),
        AC07,
      );
      mkdirSync(tanpaBayar);
      for (const f of readdirSync(dir))
        if (f.endsWith(".json")) symlinkSync(join(dir, f), join(tanpaBayar, f));
      // A paid run of the order: the export's own when there is one (8
      // December), else a made-up one holding a stored synthesis.
      const root = join(dir, "lanjut-lokal");
      const asli = existsSync(root)
        ? readdirSync(root)
            .filter((d) => d.endsWith("-bayar"))
            .sort()
            .at(-1)
        : undefined;
      const bayarDi = (folder: string) => {
        const run = join(folder, asli ?? "2026-12-08T00-00-00-000Z-bayar");
        mkdirSync(run, { recursive: true });
        if (asli)
          copyFileSync(
            join(root, asli, "catatan-baru.json"),
            join(run, "catatan-baru.json"),
          );
        else {
          const call = JSON.parse(
            readFileSync(join(dir, "f-l1-call.json"), "utf8"),
          ) as Array<{ results: Array<{ item: string }> }>;
          const sintesis = call[0].results.filter((r) =>
            r.item.startsWith("sintesis"),
          );
          writeFileSync(
            join(run, "catatan-baru.json"),
            JSON.stringify([{ results: sintesis }]),
          );
        }
      };
      // The export folder WITH a paid run.
      const denganBayar = join(
        mkdtempSync(join(tmpdir(), "lanjut-ekspor-")),
        AC07,
      );
      mkdirSync(denganBayar);
      for (const f of readdirSync(tanpaBayar))
        symlinkSync(join(dir, f), join(denganBayar, f));
      bayarDi(join(denganBayar, "lanjut-lokal"));
      const run = (d: string, book: string) =>
        lanjutLokal({
          dir: d,
          orderId: AC07,
          mode: { jenis: "kering" },
          modelOf: { ...FAKTA_MODEL },
          bukuBelanja: book,
        });
      const ringkas = (h: Awaited<ReturnType<typeof run>>) =>
        h.baris.map((b) => `${b.tahap}:${b.langkah}:${b.sumber}`);
      const tanpa = await run(tanpaBayar, buku());
      const dengan = await run(denganBayar, buku());
      expect(ringkas(dengan)).toEqual(ringkas(tanpa));
      expect(dengan.langkah).toEqual(tanpa.langkah);
      // The same paid run next to the book in use is read.
      const folder = join(
        mkdtempSync(join(tmpdir(), "lanjut-buku-")),
        "lanjut-lokal",
      );
      bayarDi(folder);
      const ikutBuku = await run(tanpaBayar, join(folder, "belanja.jsonl"));
      const tersimpan = (h: Awaited<ReturnType<typeof run>>) =>
        h.baris.filter((b) => b.sumber === "tersimpan").length;
      expect(tersimpan(ikutBuku)).toBeGreaterThan(tersimpan(tanpa));
    }, 240_000);

    it("the spend book belongs to the order, under the canonical export folder, whatever --dir is", () => {
      expect(bukuBelanjaPesanan(AC07)).toBe(
        resolve(join(FIXTURES, AC07, "lanjut-lokal", "belanja.jsonl")),
      );
    });
  },
);
