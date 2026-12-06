/**
 * Spec 032 PR E1b: compare the number reader (`numbers.ts`) and the price
 * and rating facts with a reference list made apart from the reader (Fable,
 * `experiments/laporan-konsultan/m6-pendekatan/76-fable-acuan-angka.md`).
 * The reference lives outside Git, next to the exports:
 * `.clinic-fixtures/acuan-angka/<pesanan>.json`.
 *
 * Two checks, both by evidence id, never by totals:
 *
 * 1. For every price and rating value in the reference and every scope
 *    (chatgpt, google, halaman, jawaban), the LIST of evidence ids the fact
 *    gives equals the reference list. "-an" forms ("Rp2,9 jutaan") are not
 *    counted, but each id the reference lists for them must make a
 *    "tidak ada" for that value unsure (`Fact.approx`).
 * 2. Every numeric snippet in the reference is recorded by the reader at
 *    that place with the same kind (and, for a price or a rating, the same
 *    value or range ends). Every price or rating the reader records is in
 *    the reference too.
 *
 * Pages are compared only where both read them: the reference marks a page
 * failed when its markdown is empty, the code uses `pageFailed`; any
 * difference is reported, not forced.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type {
  Ask,
  ChatgptRaw,
  GoogleRaw,
} from "../../src/lib/clinic-report/count";
import {
  buildEvidenceTable,
  buildSearchIndex,
  type EvidenceTable,
  type SearchIndex,
} from "../../src/lib/clinic-report/evidence-table";
import {
  lookupFact,
  type FactBook,
} from "../../src/lib/clinic-report/fact-book";

type Source = "chatgpt" | "google" | "halaman" | "jawaban";
const SOURCES: Source[] = ["chatgpt", "google", "halaman", "jawaban"];

type RefList = {
  id: string[];
  id_hanya_bentuk_an?: string[];
  id_hanya_di_tengah_rentang?: string[];
};
type RefValue = { nilai: number } & Partial<Record<Source, RefList>>;
type RefSnippet = {
  id: string;
  sumber: string;
  posisi: { awal: number; akhir: number };
  teks: string;
  jenis: "harga" | "rating" | "angka_lain" | "ambigu";
  nilai?: number | [number, number];
  sub?: string;
};
export type Reference = {
  bukti: { tidak_terambil: Array<{ id: string; status: string }> };
  ringkasan: {
    harga: Record<string, RefValue>;
    rating: Record<string, RefValue>;
  };
  potongan: RefSnippet[];
};

type Row = { item: string; body: string };
const rows = (dir: string, kind: string): Row[] => {
  try {
    return JSON.parse(readFileSync(join(dir, `${kind}.json`), "utf8"))[0]
      .results as Row[];
  } catch {
    return [];
  }
};

function asks<T>(dir: string, kind: string): Ask<T>[] {
  return rows(dir, kind).map((r) => {
    const [code, repeat] = r.item.split("-");
    return {
      code,
      repeat: Number(repeat),
      result: (JSON.parse(r.body).result ?? null) as T | null,
    };
  });
}

/** The evidence table of a saved order: answers and recipe pages. */
export function savedTable(dir: string): EvidenceTable {
  const list = rows(dir, "recipe-pages")[0];
  const urls = list ? (JSON.parse(list.body).urls as string[]) : [];
  const read = new Map(
    rows(dir, "recipe-page").map((r) => [
      r.item,
      JSON.parse(r.body).markdown as string | null,
    ]),
  );
  return buildEvidenceTable({
    chatgpt: asks<ChatgptRaw>(dir, "ask-chatgpt"),
    google: asks<GoogleRaw>(dir, "ask-google"),
    pages: urls.map((url) => ({ url, markdown: read.get(url) ?? null })),
  });
}

/** The search index of a saved order's answers and recipe pages, with the
 * answers' links, addresses and map titles. */
export function savedIndex(dir: string): SearchIndex {
  return buildSearchIndex({
    table: savedTable(dir),
    chatgpt: asks<ChatgptRaw>(dir, "ask-chatgpt"),
    google: asks<GoogleRaw>(dir, "ask-google"),
  });
}

const sorted = (ids: string[]) => [...new Set(ids)].sort();
const same = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const ends = (v: number | [number, number]) => (Array.isArray(v) ? v : [v, v]);

export type Comparison = {
  summary: {
    values: number;
    lists: number;
    listMismatches: number;
    snippets: number;
    snippetMismatches: number;
    /** Range ends the reference lists as two snippets. */
    splitRanges: number;
    /** Reference phone snippets, and those the reader does not record as
     * `angka_lain` with reason `telepon` (Fable 77 round 3). */
    phones: number;
    phoneMismatches: number;
    extraMentions: number;
    approxChecked: number;
    pageStatusDiff: string[];
  };
  problems: string[];
};

export function compareWithReference(
  orderDir: string,
  referenceFile: string,
): Comparison {
  const ref = JSON.parse(readFileSync(referenceFile, "utf8")) as Reference;
  const table = savedTable(orderDir);
  const book: FactBook = { facts: {}, evidence: table };
  const problems: string[] = [];

  // Pages both sides read.
  const refFailed = new Set(
    ref.bukti.tidak_terambil
      .filter((t) => t.status === "gagal")
      .map((t) => t.id),
  );
  const pageStatusDiff: string[] = [];
  for (const row of Object.values(table))
    if (row.kind === "halaman") {
      const mine = row.status === "gagal";
      if (mine !== refFailed.has(row.id))
        pageStatusDiff.push(
          `${row.id}: kode ${row.status}, acuan ${refFailed.has(row.id) ? "gagal" : "terambil"}`,
        );
    }
  const bothRead = (id: string) =>
    table[id]?.status === "terambil" && !refFailed.has(id);

  // 1. Id lists per value and scope.
  let lists = 0;
  let listMismatches = 0;
  let approxChecked = 0;
  let values = 0;
  for (const kind of ["harga", "rating"] as const)
    for (const [label, v] of Object.entries(ref.ringkasan[kind])) {
      values += 1;
      const value =
        kind === "harga" ? String(v.nilai) : String(v.nilai).replace(".", ",");
      for (const scope of SOURCES) {
        const want = v[scope];
        if (!want) continue;
        const fact = lookupFact(book, `${scope}.${kind}:${value}`);
        lists += 1;
        if (!fact) {
          listMismatches += 1;
          problems.push(
            `${scope}.${kind}:${value} (${label}): kunci tidak dikenal`,
          );
          continue;
        }
        const keep = (ids: string[]) =>
          sorted(ids.filter((id) => !id.startsWith("H-") || bothRead(id)));
        const got = keep(fact.ids);
        const exp = keep(want.id);
        if (got.join() !== exp.join()) {
          listMismatches += 1;
          problems.push(
            `${scope}.${kind}:${value}: kode [${got.join(" ")}], acuan [${exp.join(" ")}]`,
          );
        }
        for (const id of want.id_hanya_bentuk_an ?? []) {
          if (id.startsWith("H-") && !bothRead(id)) continue;
          approxChecked += 1;
          if (!(fact.approx ?? []).includes(id) && !fact.ids.includes(id))
            problems.push(
              `${scope}.${kind}:${value}: ${id} hanya bentuk "-an" di acuan, tetapi tidak membuat "tidak ada" belum pasti`,
            );
        }
      }
    }

  // 2. Every reference snippet, at its place, with its kind.
  let snippets = 0;
  let snippetMismatches = 0;
  let splitRanges = 0;
  let phones = 0;
  let phoneMismatches = 0;
  const matched = new Set<string>();
  for (const s of ref.potongan) {
    if (s.id.startsWith("H-") && !bothRead(s.id)) continue;
    const row = table[s.id];
    if (!row || row.status !== "terambil") {
      snippetMismatches += 1;
      problems.push(`${s.id} "${s.teks}": bukti tidak terbaca oleh kode`);
      continue;
    }
    snippets += 1;
    const { awal, akhir } = s.posisi;
    const mine = row.numbers.filter((m) => m.start < akhir && m.end > awal);
    const where = `${s.id}@${awal} "${s.teks}"`;
    if (mine.length === 0) {
      snippetMismatches += 1;
      problems.push(`${where}: acuan ${s.jenis}, kode tidak mencatat`);
      continue;
    }
    for (const m of mine) matched.add(`${m.id}@${m.start}`);
    const m = mine.find((x) => x.kind === s.jenis) ?? mine[0];
    const mineText = mine
      .map((x) => `${x.kind}${x.why ? `/${x.why}` : ""} "${x.text}"`)
      .join(", ");
    // Phone numbers: kind AND reason.
    if (s.sub === "telepon") {
      phones += 1;
      if (!mine.some((x) => x.kind === "angka_lain" && x.why === "telepon")) {
        phoneMismatches += 1;
        problems.push(`${where}: acuan telepon, kode ${mineText}`);
        continue;
      }
    }
    if (m.kind !== s.jenis) {
      snippetMismatches += 1;
      problems.push(
        `${where}: acuan ${s.jenis}${s.sub ? `/${s.sub}` : ""}, kode ${mineText}`,
      );
      continue;
    }
    if (
      (s.jenis === "harga" || s.jenis === "rating") &&
      s.nilai !== undefined
    ) {
      const [lo, hi] = ends(s.nilai);
      // The reference may list a range's two ends as two snippets
      // ("100K – 300K"); the reader keeps it one range. Same reading.
      const splitEnd =
        m.range && same(lo, hi) && (same(m.low, lo) || same(m.high, lo));
      if (splitEnd) splitRanges += 1;
      else if (!same(m.low, lo) || !same(m.high, hi)) {
        snippetMismatches += 1;
        problems.push(
          `${where}: acuan ${s.jenis} [${lo}, ${hi}], kode [${m.low}, ${m.high}] "${m.text}"`,
        );
      }
    }
  }
  // Prices and ratings the reader records that the reference does not.
  const refAt = new Map<string, RefSnippet[]>();
  for (const s of ref.potongan)
    refAt.set(s.id, [...(refAt.get(s.id) ?? []), s]);
  let extraMentions = 0;
  for (const row of Object.values(table)) {
    if (row.status !== "terambil") continue;
    if (row.kind === "halaman" && !bothRead(row.id)) continue;
    for (const m of row.numbers) {
      if (m.words) continue;
      if (m.kind !== "harga" && m.kind !== "rating" && m.kind !== "ambigu")
        continue;
      const hit = (refAt.get(row.id) ?? []).find(
        (s) =>
          s.posisi.awal < m.end &&
          s.posisi.akhir > m.start &&
          s.jenis === m.kind,
      );
      if (!hit) {
        extraMentions += 1;
        problems.push(
          `${row.id}@${m.start} "${m.text}": kode ${m.kind}, acuan tidak`,
        );
      }
    }
  }
  return {
    summary: {
      values,
      lists,
      listMismatches,
      snippets,
      snippetMismatches,
      splitRanges,
      phones,
      phoneMismatches,
      extraMentions,
      approxChecked,
      pageStatusDiff,
    },
    problems,
  };
}
