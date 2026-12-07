// @vitest-environment node
/**
 * Suggestion bundles on real exports (`fakta-berkas.ts`), free: no model,
 * no provider. Skipped when the exports are absent (never in Git;
 * `CLINIC_FIXTURES_DIR`, default `.clinic-fixtures`).
 *
 * - AC-07 (order 70bd8f53…, Nirmala): the stored sheet has an empty
 *   priority list; from the same frozen case code builds three bundles
 *   (price on /pasang-behel, opening hours, profile description), each with
 *   patient questions, AI quotes and competitors. The inverse cases on a
 *   copy: a price on the target page, the same hours, "behel" in the
 *   profile description each take their bundle away; "behel" only on the
 *   site does not.
 * - Orange (order 849d…): the bundles that appear, printed.
 *
 *   CLINIC_FIXTURES_DIR=<folder> npx vitest run --config vitest.live-provider.config.ts scripts/clinic-replay/berkas.spec.ts
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import type {
  EvidenceRow,
  SearchIndex,
} from "../../src/lib/clinic-report/evidence-table";
import type { FactBook } from "../../src/lib/clinic-report/fact-book";
import {
  bangunBerkas,
  berkasBaris,
  type BerkasSaran,
} from "../../src/lib/clinic-report/fakta-berkas";
import {
  frozenAnswers,
  frozenSearchIndex,
  frozenSources,
  type FrozenCase,
} from "../../src/lib/clinic-report/fakta-case";
import { faktaBook } from "../../src/lib/clinic-report/fakta-report";
import type { NameFormClassifier } from "../../src/lib/clinic-report/name-forms";
import { readNumbers } from "../../src/lib/clinic-report/numbers";
import { getRecord } from "../../src/lib/clinic-report/records";
import type { ProfileRow } from "../../src/lib/clinic-report/recipe-evidence";
import type { SpendDb } from "../../src/lib/spending/spend-ledger";
import { faktaOrderToBook } from "./fakta-order";
import { muatEkspor } from "./lanjut-lokal";
import { FIXTURES } from "./load";

const AC07 = "70bd8f53feca367a204fbf4fa5c35ef9";
const ORANGE = "849d94f1f2c5860f402aeaaf3abad841";

async function kasusOf(db: SpendDb, orderId: string) {
  const frozen = (await getRecord<FrozenCase>(db, orderId, "case-frozen"))!;
  const book = (await faktaBook(db, orderId, frozen))!;
  const index = await frozenSearchIndex(db, orderId, frozen);
  const { questions } = await frozenAnswers(db, orderId, frozen);
  const { profiles } = await frozenSources(db, orderId, frozen);
  return { book, index, questions, profiles };
}

/** One evidence row and its search documents (all ids of the same page)
 * with a changed text: the inverse cases, on a copy. */
function withText(
  book: FactBook,
  index: SearchIndex,
  id: string,
  change: (text: string) => string,
): { book: FactBook; index: SearchIndex } {
  const row = book.evidence[id];
  const text = change(row.text);
  const evidence: Record<string, EvidenceRow> = {
    ...book.evidence,
    [id]: { ...row, text, numbers: readNumbers(id, text) },
  };
  const same = (d: { id: string; url?: string }) =>
    d.id === id || (!!row.url && d.url === row.url);
  return {
    book: { ...book, evidence },
    index: {
      ...index,
      docs: index.docs.map((d) =>
        same(d)
          ? {
              ...d,
              text: change(d.text),
              numbers: readNumbers(d.id, change(d.text)),
            }
          : d,
      ),
    },
  };
}

function tulis(
  id: string,
  judul: string,
  berkas: BerkasSaran[],
  book: FactBook,
  file = "berkas.md",
) {
  const out = join(FIXTURES, id, "lanjut-lokal");
  mkdirSync(out, { recursive: true });
  const md = [
    `# Berkas saran: ${judul}`,
    "",
    ...(berkas.length
      ? berkas.flatMap((b) => [
          `## S${b.nomor}. ${b.jenis}: ${b.sasaran}`,
          "",
          ...berkasBaris(b, book, true),
          "",
        ])
      : ["(tidak ada berkas)"]),
  ].join("\n");
  writeFileSync(join(out, file), `${md}\n`);
  console.info(`${md}\n\nKeluaran: ${join(out, file)}`);
}

describe.runIf(existsSync(join(FIXTURES, AC07, "case-frozen.json")))(
  "berkas saran pada ekspor AC-07",
  () => {
    it("with the stored empty priority list, code builds the price, hours and profile bundles, each with questions, quotes and competitors", async () => {
      const { d1, db, intake, rows } = await muatEkspor(
        join(FIXTURES, AC07),
        AC07,
      );
      const sheet = rows.find((r) => r.kind === "f-l1-sheet")!;
      const stored = JSON.parse(sheet.body) as {
        hasil: { saran: Array<{ prioritas: number | null }> };
      };
      expect(stored.hasil.saran.every((s) => s.prioritas === null)).toBe(true);
      const k = await kasusOf(db, AC07);
      d1.close();
      const konteks = {
        ...k,
        situs: intake.website,
        clinic: intake.name,
        layanan: intake.answers?.services ?? [],
      };
      const berkas = bangunBerkas(konteks, 5);
      tulis(AC07, `${intake.name} (AC-07)`, berkas, k.book);
      expect(berkas.map((b) => b.jenis)).toEqual([
        "harga-halaman",
        "selisih-jam",
        "kata-profil",
      ]);
      for (const b of berkas) {
        expect(b.pertanyaan.length, b.jenis).toBeGreaterThan(0);
        expect(b.kutipanAi.length, b.jenis).toBeGreaterThan(0);
        expect(b.pesaing.length, b.jenis).toBeGreaterThan(0);
      }
      const [harga, jam, profil] = berkas;
      expect(harga.sasaran).toBe(
        "halaman situs nirmaladental.com/pasang-behel",
      );
      expect(harga.pertanyaan.map((q) => q.teks)).toContain(
        "harga behel di Nirmala Dental Depok",
      );
      expect(harga.kataAi.join(" ")).toContain("{{google.N2.harga:12000000}}");
      expect(jam.inti).toContain("08.00–21.00");
      expect(jam.inti).toContain("09.00–20.00");
      expect(jam.pertanyaan.map((q) => q.teks)).toEqual([
        "klinik gigi buka malam di Depok",
        "jam buka Nirmala Dental Depok",
      ]);
      expect(profil.inti).toContain('"behel"');

      // The inverse cases, on a copy of the same case.
      const harga2 = withText(
        k.book,
        k.index,
        "H-2",
        (t) => `${t}\nBehel metal mulai Rp4.500.000`,
      );
      expect(
        bangunBerkas({ ...konteks, ...harga2 }, 5).map((b) => b.jenis),
      ).not.toContain("harga-halaman");
      const jam2 = withText(k.book, k.index, "P-1", (t) =>
        t.replace(/09\.00–20\.00/g, "08.00–21.00"),
      );
      expect(
        bangunBerkas({ ...konteks, ...jam2 }, 5).map((b) => b.jenis),
      ).not.toContain("selisih-jam");
      const profiles: ProfileRow[] = k.profiles.map((p) =>
        p.own && p.profile
          ? {
              ...p,
              profile: {
                ...p.profile,
                description: `${String(p.profile.description)} Kami juga melayani pasang behel.`,
              },
            }
          : p,
      );
      expect(
        bangunBerkas({ ...konteks, profiles }, 5).map((b) => b.jenis),
      ).not.toContain("kata-profil");
      // "behel" stands on the site (H-2 and others), not in the profile:
      // the bundle stays (the unchanged case above).
      expect(profil.jejak.join(" ")).toContain("tertulis di situs");
    }, 120_000);
  },
);

describe.runIf(existsSync(join(FIXTURES, ORANGE, "order.json")))(
  "berkas saran pada ekspor Orange",
  () => {
    it("prints the bundles that appear, with the stored intake and with a service named", async () => {
      const classify: NameFormClassifier = async ({ candidates }) => ({
        classes: candidates.map((form) => {
          const m = /orange\s*dental(?:\s*house)?/iu.exec(form);
          return m
            ? { form, class: "klinik_ini" as const, name: m[0] }
            : { form, class: "bukan_nama" as const, name: form };
        }),
        costUsd: 0,
      });
      const o = await faktaOrderToBook(
        { dir: "", id: ORANGE, nomor: "orange" },
        classify,
      );
      const k = await kasusOf(o.db, o.orderId);
      o.d1.close();
      const konteks = {
        ...k,
        situs: o.intake.website,
        clinic: o.intake.name,
        layanan: o.intake.answers?.services ?? [],
      };
      const stored = bangunBerkas(konteks, 1);
      tulis(ORANGE, `${o.intake.name}, intake tersimpan`, stored, k.book);
      const behel = bangunBerkas({ ...konteks, layanan: ["Behel"] }, 1);
      tulis(
        ORANGE,
        `${o.intake.name}, dengan layanan "Behel" (andaian, bukan intake)`,
        behel,
        k.book,
        "berkas-andaian-behel.md",
      );
      expect(Array.isArray(stored)).toBe(true);
    }, 120_000);
  },
);
