/**
 * Spec 032 R-08 (PR E2): the one code check of a `fakta` report, used at
 * every stage. The same function reads the investigator's sheet (L1), the
 * writer's draft (L3), the draft after each reader pair (L5) and the
 * assembled report (`rakit`), so a rule lives in one place and one test
 * table (AC-02):
 *
 * - references are filled by `renderRefs` (`fact-refs.ts`): an unknown
 *   reference, a zero denominator, a quote not in the evidence it names, a
 *   count typed outside a reference, and an absolute word without its own
 *   matching reference in the same clause all hold;
 * - at `rakit`, code also assembles the report (`fakta-rakit.ts`: tables,
 *   Lampiran A with the name forms, Lampiran B, the AI Overview mock-up) and
 *   a missing required section holds;
 * - cosmetic faults with a standard replacement (a forbidden word, the long
 *   dash, an appendix heading) are fixed by code and never hold.
 *
 * The PDF check (does the printed PDF open, are both appendices in it) runs
 * on the printed file (`proof-pdf.ts`) and reports in the same problem
 * shape.
 */
import { renderRefs, type RefProblem } from "./fact-refs";
import type { FactBook } from "./fact-book";
import { rakit, type KasusRakit, type RakitResult } from "./fakta-rakit";
import { missingSections } from "./recipe-report";

export type Tahap = "L1" | "L3" | "L5" | "rakit";

/** A problem that holds the report, with where it was found. */
export type Masalah = (
  | RefProblem
  | { kind: "section"; name: string }
  | { kind: "pdf"; detail: string }
  /** R-06 (PR E4): the draft still failed its check after the one rewrite. */
  | { kind: "naskah"; detail: string }
  /** A typed fetch status of a Google profile that the evidence table
   * contradicts (AC-07: "Profil Google SATU Dental gagal diambil", though
   * it was fetched). */
  | {
      kind: "status";
      nama: string;
      tertulis: "gagal" | "terambil";
      sebenarnya: string;
    }
) & {
  /** The clause or paragraph it was found in (at most 240 characters). */
  where?: string;
};

export type Periksa = {
  /** The text with references filled (at `rakit`: the whole report). */
  text: string;
  /** Problems that hold the report; empty when it passes. */
  problems: Masalah[];
  /** Cosmetic fixes code made (never a hold). */
  fixes: string[];
  /** Forbidden words with no standard replacement: shown, not fixed. */
  notes: string[];
};

/** Forbidden words with a standard replacement (`aturan-tulis.md` §7). */
const REPLACE: Array<[RegExp, string, string]> = [
  [/\bmutu\b/g, "kualitas", "mutu → kualitas"],
  [
    /halaman yang tetap/g,
    "halaman khusus",
    "halaman yang tetap → halaman khusus",
  ],
  [
    /seberapa banyak yang ada di tangan Anda sendiri/g,
    "seberapa besar kendali Anda",
    "seberapa banyak yang ada di tangan Anda sendiri → seberapa besar kendali Anda",
  ],
  [
    /isian pengelola/g,
    "informasi dari pengelola klinik",
    "isian pengelola → informasi dari pengelola klinik",
  ],
  [
    /pada hari yang sama/g,
    "pada hari jawaban AI diambil",
    "pada hari yang sama → pada hari jawaban AI diambil",
  ],
  [/\bsesi\b/g, "putaran", "sesi → putaran"],
];

/**
 * The long dash (`docs/VOICE.md`: none in prose), outside references and
 * quotes. A dash carries meaning, so it is not blindly a comma (AC-07: the
 * headline "untuk behel — harga, cicilan, dan promo — masih diisi" became
 * "untuk behel, harga, cicilan, dan promo, masih diisi"):
 *
 * - a pair around a short list ("harga, cicilan, dan promo": commas and a
 *   last "dan", "atau" or "serta", every item at most four words) →
 *   brackets;
 * - anything else, a single dash or two dashes that only look like a pair
 *   ("H-2 — halaman behel, lalu P-1 — profil Google"), → a comma each:
 *   when in doubt, the old reading.
 *
 * L1 keeps the old single rule: its checks must read the investigator's
 * stored answers exactly as before (their prompts, and so their stored
 * answers, depend on what the checks return).
 */
/** A short list: items split by commas, the last after "dan", "atau" or
 * "serta", each of one to four words. */
function isList(inner: string): boolean {
  const t = inner.trim();
  if (!t.includes(",")) return false;
  const m = /^(.*),\s*(?:dan|atau|serta)\s+(.+)$/i.exec(t);
  if (!m) return false;
  const items = [...m[1].split(/\s*,\s*/), m[2]];
  return items.every((x) => {
    const n = x.trim().split(/\s+/).filter(Boolean).length;
    return n >= 1 && n <= 4;
  });
}

function tandaPisah(
  text: string,
  tahap: Tahap | undefined,
): {
  text: string;
  fixes: string[];
} {
  const fixes = new Set<string>();
  const refs: string[] = [];
  let t = text.replace(/\{\{[^]*?\}\}/g, (m) => {
    refs.push(m);
    return `\u0000${refs.length - 1}\u0000`;
  });
  if (tahap !== "L1")
    t = t.replace(
      /[ \t]*—[ \t]*([^—\n.!?]*?)[ \t]*—[ \t]*/g,
      (m, inner: string) => {
        if (!isList(inner)) return m;
        fixes.add("tanda pisah panjang berpasangan → kurung");
        return ` (${inner.trim()}) `;
      },
    );
  t = t.replace(/\s*—\s*/g, () => {
    fixes.add("tanda pisah panjang → koma");
    return ", ";
  });
  // A bracket closed right before punctuation keeps no space.
  t = t.replace(/\) ([.,;:!?])/g, ")$1");
  return {
    text: t.replace(/\u0000(\d+)\u0000/g, (_m, i: string) => refs[Number(i)]),
    fixes: [...fixes],
  };
}

/** Forbidden with no standard replacement: listed for the founder. */
const NOTE_ONLY: RegExp[] = [/di tangan Anda/];

const APPENDIX_HEADING =
  /^#{1,3}[ \t]*(?:\d+\.[ \t]*)?Lampiran[ \t]+([AB])\b[ \t]*[.:]?[ \t]*/gm;

/**
 * Cosmetic fixes, outside references and quotes only: a quote must stay
 * as the evidence has it, or its check would fail for code's own edit.
 */
export function rapikan(
  text: string,
  tahap?: Tahap,
): {
  text: string;
  fixes: string[];
  notes: string[];
} {
  const fixes = new Set<string>();
  const dash = tandaPisah(text, tahap);
  dash.fixes.forEach((f) => fixes.add(f));
  const parts = dash.text.split(/(\{\{[^]*?\}\})/);
  const out = parts.map((part, i) => {
    if (i % 2 === 1) return part;
    let p = part;
    for (const [re, to, label] of REPLACE)
      p = p.replace(re, () => {
        fixes.add(label);
        return to;
      });
    p = p.replace(APPENDIX_HEADING, (m, letter: string) => {
      const fixed = `## Lampiran ${letter}. `;
      if (m !== fixed) fixes.add("judul lampiran dirapikan");
      return fixed;
    });
    return p;
  });
  const joined = out.join("");
  const plain = joined.replace(/\{\{[^]*?\}\}/g, "");
  const notes = NOTE_ONLY.filter((re) => re.test(plain)).map(
    (re) => `kata terlarang tanpa pengganti baku: ${re.source}`,
  );
  return { text: joined, fixes: [...fixes], notes };
}

const cut = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 240);

/** `renderRefs` paragraph by paragraph, so each problem says where it is.
 * The rules never cross a blank line (clauses split at line ends too). */
function renderByBlock(text: string, book: FactBook) {
  const problems: Masalah[] = [];
  const parts = text.split(/(\n[ \t]*\n+)/);
  const rendered = parts.map((part, i) => {
    if (i % 2 === 1 || !part.trim()) return part;
    const r = renderRefs(part, book);
    for (const p of r.problems)
      problems.push({
        ...p,
        where: cut(p.kind === "absolute" ? p.clause : part),
      });
    return r.text;
  });
  return { text: rendered.join(""), problems };
}

/** "… gagal diambil", "… tidak bisa diambil": the fetch of the profile
 * itself failed. Never "tidak tersedia" or "tidak terbaca": those are said
 * of a field of a fetched profile too ("Rating di profil Google ODAC
 * Family tidak tersedia."), which is true (Fable, PR #277 B2). */
const GAGAL =
  /gagal\s+(?:kami\s+)?(?:diambil|dibaca|dimuat)|tidak\s+(?:bisa|dapat|berhasil)\s+(?:kami\s+)?(?:diambil|dibaca|ambil|baca|dimuat)/i;
const BERHASIL = /berhasil\s+(?:kami\s+)?(?:diambil|dibaca)|terambil/i;
/** A field of a profile: a sentence about one is not about the fetch. */
const FIELD =
  /\b(?:rating|jam|deskripsi|harga|alamat|ulasan|kategori|foto|nomor|telepon|layanan)\b/i;

/**
 * A fetch status of a Google profile typed in the text must match the
 * evidence table (`evidence-table.ts`: a profile row is `terambil` or
 * `gagal`). Only a claim about the profile ITSELF: "profil Google <nama>"
 * (one or more names joined by "dan" or commas) as the subject of "gagal
 * diambil", "tidak bisa diambil" or "berhasil diambil". A sentence that
 * names a field of the profile (rating, hours, description …) is about
 * that field, never held. Not at L1: the investigator's stored answers are
 * read as before.
 */
export function statusProfil(text: string, book: FactBook): Masalah[] {
  const rows = Object.values(book.evidence).filter((r) => r.kind === "profil");
  if (!rows.length) return [];
  const out: Masalah[] = [];
  const plain = text.replace(/\{\{kutip:[^]*?\}\}/g, " ");
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const names = rows
    .map((r) => r.label.replace(/^profil Google\s+/i, ""))
    .filter(Boolean);
  const nameRe = names.map(esc).join("|");
  // "profil Google A", "profil Google A dan B", "profil Google A, B, dan C"
  const list = `((?:${nameRe})(?:\\s*(?:,\\s*(?:dan|serta)?|dan|serta)\\s*(?:(?:profil\\s+)?(?:Google\\s+)?)?(?:${nameRe}))*)`;
  const status = `(${GAGAL.source}|${BERHASIL.source})`;
  // Passive: "profil Google A[, B, dan C] gagal diambil".
  const pasif = new RegExp(
    `profil(?:nya)?\\s+(?:Google\\s+)?${list}\\s+(?:juga\\s+|sama-sama\\s+)?${status}`,
    "gi",
  );
  // Active: "kami gagal / tidak bisa / berhasil mengambil profil Google A".
  const aktif = new RegExp(
    `(gagal|tidak\\s+(?:bisa|dapat|berhasil)|berhasil)\\s+(?:kami\\s+)?(?:mengambil|membaca|memuat)\\s+profil(?:nya)?\\s+(?:Google\\s+)?${list}`,
    "gi",
  );
  // The status ends the claim: nothing it is said of follows ("… tidak
  // dapat kami baca jam Minggunya" is about the hours, never held).
  const ends = (rest: string) =>
    /^\s*(?:$|[.,;:!?)]|(?:karena|sehingga|sebab|dalam|pada|saat|ketika|di|dari|oleh|untuk|sama\s+sekali|juga|lagi)(?!\p{L}))/iu.test(
      rest,
    );
  for (const sentence of plain.split(/(?<=[.!?])\s+|\n+/)) {
    if (!/profil/i.test(sentence)) continue;
    const claims: Array<{ names: string; tertulis: "gagal" | "terambil" }> = [];
    for (const m of sentence.matchAll(pasif)) {
      // "Rating di profil Google X …": about a field, not the fetch.
      if (FIELD.test(sentence.slice(0, m.index ?? 0))) continue;
      if (!ends(sentence.slice((m.index ?? 0) + m[0].length))) continue;
      claims.push({
        names: m[1],
        tertulis: GAGAL.test(m[2]) ? "gagal" : "terambil",
      });
    }
    for (const m of sentence.matchAll(aktif)) {
      if (FIELD.test(sentence.slice(0, m.index ?? 0))) continue;
      if (!ends(sentence.slice((m.index ?? 0) + m[0].length))) continue;
      claims.push({
        names: m[2],
        tertulis: /^berhasil/i.test(m[1]) ? "terambil" : "gagal",
      });
    }
    for (const c of claims)
      for (const r of rows) {
        const nama = r.label.replace(/^profil Google\s+/i, "");
        if (!nama || !new RegExp(esc(nama), "i").test(c.names)) continue;
        const sebenarnya = r.status === "terambil" ? "terambil" : "gagal";
        if (c.tertulis !== sebenarnya)
          out.push({
            kind: "status",
            nama,
            tertulis: c.tertulis,
            sebenarnya,
            where: cut(sentence),
          });
      }
  }
  return out;
}

export function periksa(input: {
  tahap: "L1" | "L3" | "L5";
  text: string;
  book: FactBook;
}): Periksa;
export function periksa(input: {
  tahap: "rakit";
  text: string;
  book: FactBook;
  kasus: KasusRakit;
}): Periksa & { report: RakitResult };
export function periksa(input: {
  tahap: Tahap;
  text: string;
  book: FactBook;
  kasus?: KasusRakit;
}): Periksa & { report?: RakitResult } {
  const tidy = rapikan(input.text, input.tahap);
  const filled = renderByBlock(tidy.text, input.book);
  if (input.tahap !== "L1")
    filled.problems.push(...statusProfil(tidy.text, input.book));
  if (input.tahap !== "rakit")
    return {
      text: filled.text,
      problems: filled.problems,
      fixes: tidy.fixes,
      notes: tidy.notes,
    };
  if (!input.kasus) throw new Error("Spec 032 R-08: rakit needs the case.");
  const report = rakit(filled.text, input.book, input.kasus);
  const problems: Masalah[] = [
    ...filled.problems,
    ...report.problems,
    ...missingSections(report.markdown).map((f): Masalah => ({
      kind: "section",
      name: f.alasan
        .replace(/^Bagian wajib tidak ada: /, "")
        .replace(/\.$/, ""),
    })),
  ];
  return {
    text: report.markdown,
    problems,
    fixes: tidy.fixes,
    notes: tidy.notes,
    report,
  };
}

/** One problem in plain words, for the review card and the replay. */
export function uraiMasalah(m: Masalah): string {
  switch (m.kind) {
    case "unknown":
      return `Rujukan tidak dikenal: ${m.key}${m.hint ? ` (${m.hint})` : ""}`;
    case "uncertain":
      return `Hitungan belum dapat dipastikan: ${m.key} (${m.ids.join(", ")})`;
    case "zero":
      return `Rujukan berpenyebut nol: ${m.key}`;
    case "quote":
      return `Kutipan tidak ada di bukti ${m.id}: "${m.text.slice(0, 160)}"`;
    case "typed":
      return `Hitungan diketik di luar rujukan: "${m.text}"`;
    case "absolute":
      return m.key
        ? `Kata mutlak "${m.word}" bertentangan dengan rujukan ${m.key}`
        : `Kata mutlak "${m.word}" tanpa rujukannya sendiri di klausa yang sama`;
    case "section":
      return `Bagian wajib tidak ada: ${m.name}`;
    case "pdf":
      return `PDF: ${m.detail}`;
    case "naskah":
      return `Naskah L3 sesudah satu tulis ulang: ${m.detail}`;
    case "status":
      return `Status profil Google ${m.nama} ditulis ${m.tertulis === "gagal" ? "gagal diambil" : "berhasil diambil"}, padahal di data profilnya ${m.sebenarnya === "gagal" ? "gagal diambil" : "terambil"}`;
  }
}
