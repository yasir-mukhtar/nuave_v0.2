/**
 * The gold recipe, run locally on one exported order
 * (`npm run clinic:resep-emas`; design note 105, 8 December 2026): the
 * E5 authoring of 5 December (a reader-ready findings sheet in plain prose
 * with plain numbers, a writer with the writing rules and the gold
 * example, an editor with replacement pairs) on top of Spec 032's
 * code-owned facts (fact book, evidence table, suggestion bundles, code
 * tables and appendices), with a fact checker that only FLAGS.
 *
 * Steps:
 *
 * 1. Code: the evidence pack as the E5 engine builds it, its own count
 *    sections replaced by a READABLE fact book table, plus the suggestion
 *    bundles as material (`bahanPenyelidik`). Code also writes every part
 *    of the sheet it can make itself (`lembarKode`): the report data, the
 *    clinic and its Google profile, the owner's intake, the result
 *    numbers with the question table, the brand, site and profile tables.
 * 2. Investigator (the E5 investigator's system text, model and call
 *    settings; the material cached, with a note of which page excerpts
 *    are cut and a code search per page): a plan that is a list of
 *    questions and a finding outline, then only what needs judgment, in
 *    small calls: the findings three at a time (as many calls as the
 *    outline needs), the clinic and one or two comparisons, the three
 *    jobs, the recheck and what is not a priority yet, and LAST the title
 *    and main story, written from all of that and the asked full texts
 *    (as on 5 December); code puts it at the front of the sheet.
 * 3. Code checks the counts of the sheet against the fact book; when it
 *    flags any, ONE programmed correction call gives the investigator
 *    those flags (as the chain of 4 December did with its code flags: a
 *    wrong count in the sheet is copied by the writer).
 * 4. Writer, as `recipe-report.ts` builds it (rules, sheet, gold example),
 *    in small calls, ONE draft.
 * 5. Editor, as the E5 L5: replacement pairs applied by code, in two
 *    halves so each answer has room for its thinking.
 * 6. Code: tables, the AI Overview mock-up, the line "Audit <tanggal>",
 *    the box "Cara kerja audit ini" before section 1, the footnotes, and
 *    the one appendix (`fakta-rakit.ts`, shape "kotak-depan": the
 *    founder's pattern of 8 and 10 December 2026), then the fact checker
 *    writes `perlu-dilihat.md` apart. Nothing of it is applied to the
 *    report.
 *
 * No model checks or holds anything. A call is tried again only for a
 * technical failure (the call threw, its answer stopped at the output
 * allowance, or it cannot be read), once, never for its content. Each
 * call has the engine's time limit (240 seconds).
 *
 * Every answer is saved to disk the moment it returns, cut or not. A
 * run started again on the SAME commit reads the finished answers
 * instead of paying for them again; nothing continues from a cut text.
 *
 * Dry mode (the default) calls nothing: it is the rehearsal. It builds
 * every prompt (later ones with stand-in texts of the expected size),
 * and FAILS when a call is expected to write more than 55% of its output
 * allowance, to take more than 150 seconds, or has an allowance that
 * cannot be written inside 240 seconds. Expected output is never cut
 * down to the allowance. Paid mode refuses to start while the rehearsal
 * fails, and checks the brake before every call: what the order already
 * spent in this tool (its spend book, shared by all runs) plus this
 * call's worst case must stay within the cap (USD 9.00 at most).
 *
 * A run ends with an explicit status: SIAP DIBACA only when the final
 * report has every required part; otherwise TERHENTI, with the reason.
 */
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

import {
  FAKTA_CALL_MS,
  MODEL_PRICES,
} from "../../src/lib/clinic-report/call-table";
import {
  cekFakta,
  perluDilihat,
  type HasilCek,
  type Tanda,
} from "../../src/lib/clinic-report/cek-fakta";
import {
  bangunBerkas,
  berkasBaris,
} from "../../src/lib/clinic-report/fakta-berkas";
import {
  BARIS_TANGGAL,
  JUDUL_KOTAK,
  JUDUL_LAMPIRAN,
  judulKotakPenulis,
  KEPALA_TABEL,
  LAMPIRAN_MIRIP,
  LAMPIRAN_PENULIS,
  kakiSesudahRakit,
  pisahCatatanKaki,
  rakit,
  satukanKakiBagian,
  type KasusRakit,
} from "../../src/lib/clinic-report/fakta-rakit";
import { intakeAnswersText } from "../../src/lib/clinic-report/intake";
import {
  cari,
  imageOnly,
  narrowIndex,
} from "../../src/lib/clinic-report/evidence-table";
import { readNumbers } from "../../src/lib/clinic-report/numbers";
import {
  ANALYST_MODEL,
  EmptyCutAnswerError,
  RECIPE_WRITER_MODEL,
  type ClinicProviders,
} from "../../src/lib/clinic-report/providers";
import {
  buildRecipeEvidence,
  cleanText,
  normalUrl,
  pageFailed,
  QUESTION_ORDER,
  type EvidencePack,
} from "../../src/lib/clinic-report/recipe-evidence";
import {
  codeCheck,
  goldForWriter,
  INVESTIGATOR_SYSTEM,
  OVERVIEW_MARKER,
  placeOverview,
  readPairs,
  RECIPE_LIMITS,
  RULES_TEXT,
  sheetForWriter,
} from "../../src/lib/clinic-report/recipe-report";
import { GOLD_EXAMPLE } from "../../src/lib/clinic-report/recipe-texts";
import { indonesianDate } from "../../src/lib/clinic-report/report-steps";
import { sha256Hex } from "../../src/lib/orders/link-secret";
import { kasusUntukCek, type KasusEkspor } from "./kasus-ekspor";
import { batasTerburuk, belanjaSebelumnya } from "./lanjut-lokal";
import { FIXTURES } from "./load";

/** The most one order may spend in this tool, over all its runs (USD
 * 9.00, approved by the founder on 8 December 2026). */
/** The writer's reasoning effort. Two smoke tests on 8 Dec at "medium"
 * spent the whole allowance (21,468 tokens, 190–222 s) thinking and wrote
 * nothing; "low" bounds the thinking so the answer fits the 240 s call. */
export const UPAYA_PENULIS = "low" as const;

export const MAX_USD = 9;
/** Tries of one call: the call, and one more after a technical failure
 * (it threw, its answer was cut, or its answer cannot be read). */
export const MAX_COBA = 2;

export type Peran = "penyelidik" | "penulis" | "penyunting";
const MODEL: Record<Peran, string> = {
  penyelidik: ANALYST_MODEL,
  penulis: RECIPE_WRITER_MODEL,
  penyunting: ANALYST_MODEL,
};

/** One model call of the recipe. */
export type Panggilan = {
  langkah: string;
  peran: Peran;
  system?: string;
  /** The investigator's material, kept in the provider's one-hour cache. */
  cached?: string;
  /** The cache was written by an earlier call of this run less than 50
   * minutes ago, so this call reads it at the cache price. */
  cacheWarm?: boolean;
  user: string;
  maxTokens: number;
  timeoutMs: number;
};
export type Jawaban = {
  text: string;
  costUsd: number;
  cut?: boolean;
  ms?: number;
  /** What the provider reported: token counts (output includes thinking)
   * and why the answer stopped. Saved with the answer. */
  meta?: Record<string, unknown>;
};
export type ModelResep = Record<Peran, (p: Panggilan) => Promise<Jawaban>>;

// ---- 1. The material -------------------------------------------------

const ENGINES = [
  ["chatgpt", "ChatGPT"],
  ["google", "Ringkasan AI Google"],
] as const;

/** In the table every brand and every first-named clinic with a count
 * above 0 is written. Sites are many: every site cited in this many
 * answers or more is written; the ones below are only counted, and the
 * table says so (a site that is not written is NOT zero). */
export const SITUS_MIN = 2;

/**
 * The fact book as a table a person can read: per question and engine,
 * what is counted in words, with the key of every number. Nothing is cut
 * silently: where a list leaves rows out, the line says how many.
 */
export function tabelFakta(k: KasusEkspor): string {
  const f = k.book.facts;
  const codes = QUESTION_ORDER.filter((c) =>
    k.questions.some((q) => q.code === c),
  );
  const text = new Map(k.questions.map((q) => [q.code, q]));
  /** Every ask of a question, or of a group's questions, on one engine
   * failed: nothing is known there (Astra, PR #280 round 2 finding 2: a
   * failed search is never "tidak muncul", as in the report). */
  const semuaGagal = (engine: string, scope: string) => {
    const list =
      scope === "tanpa_nama" || scope === "bernama"
        ? codes.filter((c) => !!text.get(c)!.named === (scope === "bernama"))
        : [scope];
    let x = 0;
    let y = 0;
    for (const c of list) {
      const v = f[`${engine}.${c}.tidak_terambil`];
      x += v?.x ?? 0;
      y += v?.y ?? 0;
    }
    return x > 0 && x === y;
  };
  const xy = (key: string) => {
    const v = f[key];
    const [engine, scope, ukuran] = key.split(".");
    if (v && ukuran !== "tidak_terambil" && semuaGagal(engine, scope))
      return "tidak terambil";
    return !v ? "-" : v.y === 0 ? "tidak muncul" : `${v.x} dari ${v.y}`;
  };
  const rows = (prefix: string, kind: "merek" | "situs" | "pertama") =>
    Object.entries(f)
      .filter(([key, v]) => key.startsWith(`${prefix}.${kind}:`) && v.x > 0)
      .map(([key, v]) => ({
        nama: key.slice(`${prefix}.${kind}:`.length),
        v,
      }))
      .filter((r) => kind !== "pertama" || r.nama !== "sendiri")
      .sort((a, b) => b.v.x - a.v.x || (a.nama < b.nama ? -1 : 1));
  /** Every brand, or every first-named clinic, with a count above 0. */
  const semua = (prefix: string, kind: "merek" | "pertama") =>
    rows(prefix, kind)
      .map((r) => `${r.nama} ${r.v.x} dari ${r.v.y}`)
      .join("; ");
  /** Sites from `SITUS_MIN` answers up; the rest are counted, by name
   * never left looking like zero. */
  const situs = (prefix: string) => {
    const all = rows(prefix, "situs");
    const shown = all.filter((r) => r.v.x >= SITUS_MIN);
    const rest = all.length - shown.length;
    const list = shown.map((r) => `${r.nama} ${r.v.x} dari ${r.v.y}`);
    if (rest)
      list.push(
        `(dan ${rest} situs lain, masing-masing kurang dari ${SITUS_MIN}; tidak ditulis di sini, BUKAN nol)`,
      );
    return list.join("; ");
  };
  const forms = [
    ...new Set(
      (k.nameForms?.classes ?? [])
        .filter((c) => c.class === "klinik_ini")
        .map((c) => c.name),
    ),
  ];
  const own = hostOfSite(k);
  const o: string[] = [
    "## TABEL BUKU FAKTA (hitungan kode)",
    "",
    "Semua hitungan di lembar diambil dari tabel ini. Setiap angka punya kunci: `mesin.lingkup.ukuran`. Mesin: `chatgpt` atau `google` (Ringkasan AI Google). Lingkup: kode pertanyaan (`P1`), `tanpa_nama` (semua pertanyaan yang tidak menyebut nama klinik), atau `bernama` (pertanyaan yang menyebut nama klinik).",
    "",
    "Yang dihitung, dengan kata-kata:",
    `- \`sendiri\` (disebut): jawaban yang MENYEBUT klinik ini di teks jawabannya, dengan salah satu bentuk nama berikut: ${forms.length ? forms.join("; ") : k.intake.name}. Nama yang ditulis sebagai teks tautan di dalam kalimat jawaban juga dihitung di sini.`,
    '- `label_tautan`: jawaban yang memuat nama klinik hanya di label tautan yang berdiri sendiri (rujukan sesudah kalimat selesai, atau baris sumber seperti "Sumber: …"), di label yang berupa alamat situs, atau di alamat tautan. Dihitung terpisah; ini bukan `sendiri`.',
    "- `kartu_sendiri` (ChatGPT): jawaban yang menampilkan klinik ini di daftar kartu klinik di samping jawaban.",
    "- `merek:<nama>`: jawaban yang menyebut klinik lain itu di teks jawabannya.",
    "- `pertama:<nama>` (ChatGPT): jawaban tempat klinik itu disebut PALING AWAL; `pertama:sendiri` untuk klinik ini. Untuk Google ukuran ini tidak dihitung.",
    "- `situs:<host>`: jawaban yang MENGUTIP atau menautkan situs itu. Mengutip situs bukan menyebut nama.",
    "- `tanpa_situs` (ChatGPT): jawaban yang tidak mengutip situs apa pun.",
    '- `muncul` (Google): pencarian yang memunculkan Ringkasan AI Google. Penyebut hitungan Google lain adalah jumlah kali Ringkasan AI muncul; kalau tidak muncul sama sekali, tertulis "tidak muncul".',
    "- `peta` (Google): pencarian yang menampilkan peta; `peta_sendiri`: dari peta yang tampil itu, berapa yang memuat klinik ini.",
    "- `pertanyaan_sendiri`: berapa pertanyaan dari kelompok itu yang paling sedikit satu jawabannya menyebut klinik ini.",
    '- `tidak_terambil`: jawaban yang gagal diambil (tidak masuk penyebut mana pun). Kalau semua jawaban atau pencarian sebuah pertanyaan atau kelompok gagal diambil, nilainya tertulis "tidak terambil": hasilnya TIDAK DIKETAHUI, jadi jangan menulis "tidak muncul", "tidak disebut", atau "peta tidak tampil" untuknya.',
    "",
    "Cara membaca daftar:",
    "- Daftar merek dan daftar disebut paling awal LENGKAP: klinik lain yang tidak tertulis di satu baris memang tidak disebut di sana.",
    `- Daftar situs memuat setiap situs yang dikutip di ${SITUS_MIN} jawaban atau lebih. Situs di bawah itu hanya dijumlah. Situs yang tidak tertulis BUKAN nol: jangan menulis angka untuknya, dan jangan menulis bahwa situs itu tidak dikutip.`,
    "- Ukuran klinik ini (kartu, paling awal, hanya label tautan, tanpa kutipan situs) yang tidak tertulis di baris sebuah pertanyaan bernilai 0 di sana.",
    "",
    "### A. Ringkasan per kelompok pertanyaan",
    "",
    "| Kunci | Yang dihitung | Nilai |",
    "|---|---|---|",
  ];
  for (const [cohort, label] of [
    ["tanpa_nama", "pertanyaan tanpa nama"],
    ["bernama", "pertanyaan bernama"],
  ] as const)
    for (const [e, name] of ENGINES) {
      const p = `${e}.${cohort}`;
      if (!f[`${p}.sendiri`]) continue;
      o.push(
        `| ${p}.sendiri | ${name} menyebut klinik ini, ${label} | ${xy(`${p}.sendiri`)} |`,
        `| ${p}.pertanyaan_sendiri | ${label} yang jawaban ${name}-nya menyebut klinik ini | ${xy(`${p}.pertanyaan_sendiri`)} |`,
        `| ${p}.label_tautan | nama klinik hanya di label tautan yang berdiri sendiri atau alamat situs (${name}), ${label} | ${xy(`${p}.label_tautan`)} |`,
      );
      if (e === "chatgpt")
        o.push(
          `| ${p}.kartu_sendiri | kartu klinik ini tampil di samping jawaban ChatGPT, ${label} | ${xy(`${p}.kartu_sendiri`)} |`,
          `| ${p}.pertama:sendiri | klinik ini disebut paling awal di jawaban ChatGPT, ${label} | ${xy(`${p}.pertama:sendiri`)} |`,
          `| ${p}.tanpa_situs | jawaban ChatGPT tanpa kutipan situs, ${label} | ${xy(`${p}.tanpa_situs`)} |`,
        );
      o.push(
        `| ${p}.situs:${own} | ${name} mengutip situs klinik ini, ${label} | ${xy(`${p}.situs:${own}`)} |`,
      );
    }
  o.push("", "### B. Merek lain dan situs per kelompok pertanyaan", "");
  for (const cohort of ["tanpa_nama", "bernama"] as const)
    for (const [e, name] of ENGINES) {
      const p = `${e}.${cohort}`;
      if (!f[`${p}.sendiri`]) continue;
      const label = cohort === "tanpa_nama" ? "tanpa nama" : "bernama";
      const brands = rows(p, "merek").map(
        (r) =>
          `${r.nama} ${r.v.x} dari ${r.v.y} (di ${new Set(r.v.ids.map((id) => id.split("-")[1])).size} pertanyaan)`,
      );
      const kosong = semuaGagal(e, cohort)
        ? "tidak terambil (semua jawabannya gagal diambil)"
        : "tidak ada";
      o.push(
        `- ${name}, ${label}, merek disebut [kunci \`${p}.merek:<nama>\`]: ${brands.join("; ") || kosong}.`,
        `- ${name}, ${label}, situs dikutip [kunci \`${p}.situs:<host>\`]: ${situs(p) || kosong}.`,
      );
      if (e === "chatgpt")
        o.push(
          `- ChatGPT, ${label}, disebut paling awal [kunci \`${p}.pertama:<nama>\`]: ${semua(p, "pertama") || kosong}.`,
        );
    }
  o.push(
    "",
    "### C. Per pertanyaan",
    "",
    "Kunci tiap angka di bawah: `chatgpt.<kode>.` atau `google.<kode>.` diikuti `sendiri` (disebut), `kartu_sendiri` (kartu), `pertama:sendiri` atau `pertama:<nama>` (paling awal), `label_tautan` (hanya label tautan), `tanpa_situs` (tanpa kutipan situs), `merek:<nama>` (merek), `situs:<host>` (situs), `muncul`, `peta`, `peta_sendiri`.",
    "",
  );
  const lebih = (label: string, key: string) =>
    f[key]?.x ? `; ${label} ${xy(key)}` : "";
  for (const c of codes) {
    const q = text.get(c)!;
    o.push(`**${c}. ${q.text}** (${q.named ? "bernama" : "tanpa nama"})`);
    const cg = `chatgpt.${c}`;
    const gagalSemua = (
      key: string,
      nama: string,
      apa: string,
      bukan: string,
    ) =>
      `- ${nama}: tidak terambil (gagal diambil ${f[key].x} dari ${f[key].y}): ${apa} TIDAK DIKETAHUI, bukan ${bukan}.`;
    if (f[`${cg}.sendiri`] && semuaGagal("chatgpt", c))
      o.push(
        gagalSemua(
          `${cg}.tidak_terambil`,
          "ChatGPT",
          "apakah jawabannya menyebut klinik ini",
          "tidak disebut",
        ),
      );
    else if (f[`${cg}.sendiri`]) {
      o.push(
        `- ChatGPT: disebut ${xy(`${cg}.sendiri`)}; kartu ${xy(`${cg}.kartu_sendiri`)}${lebih("paling awal", `${cg}.pertama:sendiri`)}${lebih("hanya label tautan", `${cg}.label_tautan`)}${lebih("tanpa kutipan situs", `${cg}.tanpa_situs`)}${lebih("gagal diambil", `${cg}.tidak_terambil`)}.`,
      );
      const b = semua(cg, "merek");
      if (b) o.push(`  - merek: ${b}.`);
      const fr = semua(cg, "pertama");
      if (fr) o.push(`  - paling awal: ${fr}.`);
      const st = situs(cg);
      if (st) o.push(`  - situs dikutip: ${st}.`);
    }
    const g = `google.${c}`;
    if (f[`${g}.sendiri`] && semuaGagal("google", c))
      o.push(
        gagalSemua(
          `${g}.tidak_terambil`,
          "Ringkasan AI Google",
          "apakah Ringkasan AI Google atau peta muncul",
          "tidak muncul",
        ),
      );
    else if (f[`${g}.sendiri`]) {
      o.push(
        `- Ringkasan AI Google: muncul ${xy(`${g}.muncul`)} pencarian; disebut ${xy(`${g}.sendiri`)}; peta tampil ${xy(`${g}.peta`)}; klinik ini di peta ${f[`${g}.peta_sendiri`]?.y ? xy(`${g}.peta_sendiri`) : "(peta tidak tampil)"}${lebih("hanya label tautan", `${g}.label_tautan`)}${lebih("gagal diambil", `${g}.tidak_terambil`)}.`,
      );
      const b = semua(g, "merek");
      if (b) o.push(`  - merek: ${b}.`);
      const st = situs(g);
      if (st) o.push(`  - situs dirujuk: ${st}.`);
    }
  }
  return o.join("\n");
}

/**
 * The rendered table against the fact book: every brand and every
 * first-named clinic with a count above 0, every site from `SITUS_MIN`
 * answers up, and the clinic's own counts must stand in the table with
 * the fact book's value, in the block of their question or cohort; and a
 * block that leaves sites out must say so. Empty when the table is true.
 */
export function masalahTabel(k: KasusEkspor): string[] {
  const tabel = tabelFakta(k);
  const out: string[] = [];
  const blok = new Map<string, string>();
  const c = tabel.indexOf("### C. Per pertanyaan");
  for (const m of tabel
    .slice(c)
    .matchAll(/^\*\*([A-Z]\d+)\. [\s\S]*?(?=^\*\*[A-Z]\d+\. |$(?![\s\S]))/gm))
    blok.set(m[1], m[0]);
  const kelompok = tabel.slice(0, c);
  const NAMA: Record<string, string> = {
    chatgpt: "ChatGPT",
    google: "Ringkasan AI Google",
  };
  for (const [key, v] of Object.entries(k.book.facts)) {
    const m = /^(chatgpt|google)\.([^.]+)\.(.+)$/.exec(key);
    if (!m || v.y === 0) continue;
    const [, engine, scope, name] = m;
    const cohort = scope === "tanpa_nama" || scope === "bernama";
    const text = cohort ? kelompok : (blok.get(scope) ?? "");
    const line = cohort
      ? text
      : (text
          .split(/\n(?=- )/)
          .find((part) => part.startsWith(`- ${NAMA[engine]}`)) ?? "");
    const value = `${v.x} dari ${v.y}`;
    const named = /^(merek|pertama|situs):(.+)$/.exec(name);
    if (named) {
      const [, kind, nama] = named;
      if (nama === "sendiri" || v.x === 0) continue;
      if (kind === "situs" && nama === hostOfSite(k) && cohort) continue;
      if (kind === "situs" && v.x < SITUS_MIN) {
        if (!/situs lain[^)]*BUKAN nol/.test(cohort ? kelompok : line))
          out.push(
            `${key}: situs di bawah ${SITUS_MIN} tidak ditandai sebagai dipotong`,
          );
        continue;
      }
      if (!(cohort ? kelompok : line).includes(`${nama} ${value}`))
        out.push(`${key}: ${value} tidak ada di tabel`);
      continue;
    }
    if (name === "sendiri") {
      const ok = cohort
        ? kelompok.includes(`| ${key} |`) &&
          new RegExp(
            `\\| ${key.replace(/\./g, "\\.")} \\|[^\n]*\\| ${value} \\|`,
          ).test(kelompok)
        : line.includes(`disebut ${value}`);
      if (!ok) out.push(`${key}: ${value} tidak ada di tabel`);
    }
  }
  return out;
}

function hostOfSite(k: KasusEkspor): string {
  return (
    /^https?:\/\/(?:www\.)?([^/?#]+)/i
      .exec(k.intake.website)?.[1]
      .toLowerCase() ?? ""
  );
}

/** The code-built suggestion bundles, as material with plain numbers. */
export function bahanBerkas(k: KasusEkspor): string {
  const berkas = bangunBerkas(
    {
      book: k.book,
      index: k.index,
      situs: k.intake.website,
      clinic: k.intake.name,
      layanan: k.intake.answers?.services ?? [],
      questions: k.questions.map((q) => ({
        code: q.code,
        text: q.text,
        named: !!q.named,
      })),
      profiles: k.profiles,
    },
    1,
  );
  const o = [
    "## BERKAS SARAN DARI KODE (bahan; kekurangan yang sudah dibuktikan kode)",
    "",
    berkas.length
      ? "Setiap berkas di bawah adalah satu kekurangan yang terukur di data. Wajib dipertimbangkan; bukan naskah saran."
      : "Kode tidak menemukan kekurangan yang bisa dibuktikannya sendiri di data ini. Saran tetap disusun dari temuan Anda.",
    "",
  ];
  berkas.forEach((b, i) =>
    o.push(
      `### Berkas ${i + 1} (${b.jenis}): ${b.sasaran}`,
      "",
      ...berkasBaris(b, k.book, true),
      "",
    ),
  );
  return o.join("\n");
}

/** The E5 evidence pack of the case, built again from the raw data. */
export function paketBukti(k: KasusEkspor): EvidencePack {
  return buildRecipeEvidence({
    clinicName: k.intake.name,
    area: k.intake.area.name,
    website: k.intake.website,
    askedOn: k.askedAt.toISOString().slice(0, 10),
    readOn: k.readAt.toISOString().slice(0, 10),
    ownPattern: k.brands.own,
    brands: k.brands.brands,
    questions: k.questions,
    chatgpt: k.chatgpt,
    google: k.google,
    parsed: k.parsed,
    pages: k.pages,
    profiles: k.profiles,
    siteMap: k.siteMap.map(normalUrl),
    intake: intakeAnswersText(k.intake.answers, k.intake.area.name),
  });
}

/** The pack shows this much of every read page (`recipe-evidence.ts`). */
const CUPLIKAN = 5_000;

/**
 * Which page excerpts of the pack are cut, and, for what lies beyond the
 * cut, a window of text around every mention of the clinic and every
 * price, each with the words around it (its subject). An excerpt cut at
 * 5,000 characters once made a report say an article did not name the
 * clinic; the name stood at character 7,493.
 */
export function catatanPotongan(k: KasusEkspor): string {
  const own = new RegExp(k.own.forms.map((f) => `(?:${f})`).join("|"), "giu");
  const o = [
    "## CATATAN POTONGAN HALAMAN (kode)",
    "",
    `Cuplikan tiap halaman di "Halaman yang dibaca" berhenti di ${CUPLIKAN} karakter. Halaman berikut lebih panjang dari itu. Untuk bagian sesudah potongan, hanya jendela di bawah yang boleh dipakai; hal lain di sana tidak Anda lihat.`,
    "",
  ];
  let ada = false;
  k.pages.forEach((page, i) => {
    if (pageFailed(page.markdown)) return;
    const md = cleanText(page.markdown).replace(/\n\s*\n+/g, "\n");
    if (md.length <= CUPLIKAN) return;
    ada = true;
    const at = [
      ...[...md.matchAll(own)].map((m) => m.index!),
      ...readNumbers("", md)
        .filter((n) => n.kind === "harga" && !n.words)
        .map((n) => n.start),
    ]
      .filter((x) => x >= CUPLIKAN)
      .sort((a, b) => a - b);
    const windows: Array<[number, number]> = [];
    for (const x of at) {
      const last = windows[windows.length - 1];
      if (last && x - 220 <= last[1]) last[1] = x + 260;
      else windows.push([x - 220, x + 260]);
    }
    o.push(
      `- H-${i + 1} (${page.url}): cuplikan berhenti di ${CUPLIKAN} dari ${md.length} karakter.${windows.length ? " Jendela sesudah potongan (nama klinik ini dan harga):" : " Sesudah potongan kode tidak menemukan nama klinik ini maupun harga."}`,
    );
    for (const [a, b] of windows.slice(0, 8))
      o.push(
        `  - sekitar karakter ${Math.max(a, CUPLIKAN)}: "…${md
          .slice(Math.max(a, CUPLIKAN), Math.min(b, md.length))
          .replace(/\s+/g, " ")
          .trim()}…"`,
      );
    if (windows.length > 8)
      o.push(
        `  - (${windows.length - 8} jendela lagi tidak ditampilkan; jangan menyimpulkan apa pun tentang bagian itu)`,
      );
  });
  if (!ada) o.push("Tidak ada halaman yang dipotong.");
  return o.join("\n");
}

/** What the code search looks for on every read page, so an absence is
 * stated from the whole page, never from its excerpt. */
export const KATA_CARI = [
  "cicilan",
  "jadwal",
  "asuransi",
  "BPJS",
  "promo",
  "garansi",
] as const;

/** The code search per read page: a price, and each word of `KATA_CARI`,
 * over the page's whole text. */
export function pencarianHalaman(k: KasusEkspor): string {
  const o = [
    "## HASIL PENCARIAN KODE DI HALAMAN (kode)",
    "",
    'Kode mencari di seluruh teks tiap halaman yang dibaca, bukan di cuplikannya. "tidak ditemukan" berarti tidak tertulis sebagai teks di halaman itu. Hanya hal di tabel ini yang boleh dinyatakan tidak tertulis.',
    "",
    `| Halaman | harga (angka rupiah) | ${KATA_CARI.join(" | ")} |`,
    `|---|---|${KATA_CARI.map(() => "---").join("|")}|`,
  ];
  k.pages.forEach((page, i) => {
    const id = `H-${i + 1}`;
    const doc = k.index.docs.find((d) => d.id === id);
    const url = page.url.replace(/^https?:\/\/(?:www\.)?/, "");
    if (!doc || doc.status !== "terambil") {
      o.push(
        `| ${id} ${url} | gagal dibuka | ${KATA_CARI.map(() => "gagal dibuka").join(" | ")} |`,
      );
      return;
    }
    const one = narrowIndex(k.index, (d) => d.id === id);
    const harga = doc.numbers.filter((n) => n.kind === "harga" && !n.words);
    const hargaGambar = (doc.gambar?.numbers ?? []).filter(
      (n) => n.kind === "harga",
    );
    const cells = KATA_CARI.map((w) => {
      const r = cari(one, w);
      return r.found.some((h) => !h.gambar)
        ? "ada"
        : r.found.length
          ? "hanya di teks alternatif gambar"
          : "tidak ditemukan";
    });
    o.push(
      `| ${id} ${url}${imageOnly(doc) ? " (hampir hanya gambar)" : ""} | ${harga.length ? `ada, misalnya ${harga[0].text.trim()}` : hargaGambar.length ? "hanya di teks alternatif gambar" : "tidak ditemukan"} | ${cells.join(" | ")} |`,
    );
  });
  return o.join("\n");
}

/**
 * What the investigator reads: the E5 pack with its own count sections
 * ("Hitungan per pertanyaan", "Merek yang disebut", counted by the old
 * brand pattern) replaced by the fact book table, so the material holds
 * ONE set of counts; then the bundles.
 */
export function bahanPenyelidik(k: KasusEkspor): {
  pack: EvidencePack;
  cached: string;
  ukuran: { paket: number; tabel: number; berkas: number; halaman: number };
} {
  const pack = paketBukti(k);
  const tabel = tabelFakta(k);
  const berkas = bahanBerkas(k);
  const halaman = `${catatanPotongan(k)}\n\n${pencarianHalaman(k)}`;
  const from = pack.markdown.indexOf("## Hitungan per pertanyaan (kode)");
  const to = pack.markdown.indexOf("## Profil Google (kode)");
  if (from < 0 || to < from)
    throw new Error("Paket bukti tidak punya bagian hitungan yang dikenal.");
  const paket =
    pack.markdown.slice(0, from).replace(/- Pola nama klinik: .*\n/, "") +
    pack.markdown.slice(to);
  return {
    pack,
    cached: `=== PAKET BUKTI ===\n${paket}\n\n${halaman}\n\n${tabel}\n\n${berkas}`,
    ukuran: {
      paket: paket.length,
      tabel: tabel.length,
      berkas: berkas.length,
      halaman: halaman.length,
    },
  };
}

type Jam = { hour?: number; minute?: number };
type Slot = { open?: Jam; close?: Jam };

/** Monday's opening hours of a stored profile, "09.00–20.00". */
function jamSenin(profile: Record<string, unknown>): string | null {
  const t = (
    profile.work_time as
      { work_hours?: { timetable?: Record<string, unknown> } } | undefined
  )?.work_hours?.timetable?.monday as Slot[] | undefined;
  const slot = t?.[0];
  if (!slot?.open || !slot.close) return null;
  const hm = (x: Jam) =>
    `${String(x.hour ?? 0).padStart(2, "0")}.${String(x.minute ?? 0).padStart(2, "0")}`;
  return `${hm(slot.open)}–${hm(slot.close)}`;
}

/** The answer the AI Overview mock-up shows: the first overview that
 * names the clinic, of a question that names it when there is one. */
export function pilihRingkasan(k: KasusEkspor): string | null {
  const own = k.book.facts;
  const named = new Map(k.questions.map((q) => [q.code, !!q.named]));
  const ids = [
    ...new Set(
      Object.entries(own)
        .filter(([key]) => /^google\.[A-Z]\d+\.sendiri$/.test(key))
        .flatMap(([, v]) => v.ids),
    ),
  ].sort(
    (a, b) =>
      Number(named.get(b.split("-")[1])) - Number(named.get(a.split("-")[1])) ||
      (a < b ? -1 : 1),
  );
  return (
    ids[0] ??
    Object.values(k.book.evidence).find(
      (r) => r.kind === "google" && r.status === "terambil",
    )?.id ??
    null
  );
}

/** The answer the mock-up shows, and who picked it. */
export type Gambar = {
  id: string | null;
  oleh: "penyelidik" | "kode";
  /** Why code's pick stands in for the investigator's. */
  catatan?: string;
};

/**
 * The investigator's pick for the mock-up (the summary's last line,
 * "Gambar tiruan: G-…"), used when it names an AI Overview that showed;
 * otherwise code's own pick (`pilihRingkasan`), with the reason.
 */
export function pilihanGambar(k: KasusEkspor, parts: string[]): Gambar {
  const m = /^[ \t]*\**Gambar tiruan:\**\s*(\S+)/m.exec(parts.join("\n\n"));
  const id = m?.[1].replace(/[.,;*]+$/, "") ?? null;
  const row = id ? k.book.evidence[id] : undefined;
  if (id && row?.kind === "google" && row.status === "terambil")
    return { id, oleh: "penyelidik" };
  return {
    id: pilihRingkasan(k),
    oleh: "kode",
    catatan: id
      ? `pilihan penyelidik "${id}" bukan Ringkasan AI Google yang muncul`
      : "penyelidik tidak menulis baris Gambar tiruan",
  };
}

/** Where the investigator's prose on the clinic (from its site) and on
 * who is named (conclusion, pillars, competitors compared) goes inside
 * code's sections 4 and 7. */
const TEMPAT = {
  klinik: "<<klinik-dari-situs>>",
  pembanding: "<<siapa-yang-disebut>>",
} as const;

/** The Google profiles that were asked for, as the report's table. */
export function tabelProfil(k: KasusEkspor): string {
  return [
    KEPALA.profil,
    "|---|---|---|---|",
    ...k.profiles.map((p) => {
      if (!p.profile) return `| ${p.name} | gagal diambil | - | - |`;
      const r = p.profile.rating as
        { value?: number; votes_count?: number } | undefined;
      return `| ${p.name} | ${r?.value !== undefined ? String(r.value).replace(".", ",") : "-"} | ${r?.votes_count ?? "-"} | ${jamSenin(p.profile) ?? "-"} |`;
    }),
  ].join("\n");
}

/**
 * The parts of the findings sheet code writes itself, so the
 * investigator never spends output on them: the report data, the AI
 * Overview note, the clinic and its Google profile, the owner's intake,
 * the result numbers with the question table, and who is named (the
 * brand, site and profile tables). Every number is the fact book's or
 * the stored profile's.
 */
export function lembarKode(
  k: KasusEkspor,
  /** The mock-up's answer; default code's pick (`pilihRingkasan`). */
  gambar: string | null = pilihRingkasan(k),
): { awal: string; akhir: string } {
  const f = k.book.facts;
  const rowsOf = Object.values(k.book.evidence);
  const clinic = k.intake.name;
  const cg = rowsOf.filter(
    (r) => r.kind === "chatgpt" && r.status === "terambil",
  ).length;
  const searches = rowsOf.filter(
    (r) => r.kind === "google" && r.status !== "gagal",
  ).length;
  const shown = rowsOf.filter(
    (r) => r.kind === "google" && r.status === "terambil",
  ).length;
  const named = k.questions.filter((q) => q.named).length;
  const of = (key: string) => {
    const v = f[key];
    return v && v.y > 0 ? `${v.x} dari ${v.y}` : null;
  };
  const sum = (name: string, cohort: boolean) => {
    let x = 0;
    let y = 0;
    for (const q of k.questions.filter((qq) => !!qq.named === cohort)) {
      const v = f[`google.${q.code}.${name}`];
      if (v) {
        x += v.x;
        y += v.y;
      }
    }
    return y > 0 ? `${x} dari ${y}` : null;
  };
  const angka: string[] = [];
  for (const [cohort, label, isNamed] of [
    ["tanpa_nama", "pertanyaan tanpa nama", false],
    ["bernama", "pertanyaan yang menyebut nama klinik", true],
  ] as const) {
    const c = of(`chatgpt.${cohort}.sendiri`);
    const q = of(`chatgpt.${cohort}.pertanyaan_sendiri`);
    if (c)
      angka.push(
        `- ChatGPT menyebut ${clinic} di ${c} jawaban untuk ${label}${q ? `, dan ${q} ${label} memunculkan ${clinic}` : ""}.`,
      );
    const g = of(`google.${cohort}.sendiri`);
    if (g)
      angka.push(
        `- Ringkasan AI Google menyebut ${clinic} di ${g} kali muncul untuk ${label}.`,
      );
    const card = of(`chatgpt.${cohort}.kartu_sendiri`);
    if (card)
      angka.push(
        `- Kartu ${clinic} tampil di samping jawaban ChatGPT di ${card} jawaban untuk ${label}.`,
      );
    const site = of(`chatgpt.${cohort}.situs:${hostOfSite(k)}`);
    if (site)
      angka.push(
        `- ChatGPT mengutip situs ${clinic} di ${site} jawaban untuk ${label}.`,
      );
    const map = sum("peta_sendiri", isNamed);
    if (map)
      angka.push(
        `- Di peta Google, ${clinic} muncul ${map} kali peta tampil untuk ${label}.`,
      );
  }
  const ownProfile = k.profiles.find((p) => p.own);
  const profil: string[] = [];
  if (ownProfile?.profile) {
    const p = ownProfile.profile;
    const r = p.rating as { value?: number; votes_count?: number } | undefined;
    if (typeof p.title === "string")
      profil.push(`- Nama di profil Google: "${p.title}".`);
    if (typeof p.address === "string")
      profil.push(`- Alamat di profil Google: ${p.address}.`);
    if (r?.value !== undefined && r.votes_count !== undefined)
      profil.push(
        `- Profil Google mencatat rating ${String(r.value).replace(".", ",")} dari ${r.votes_count} ulasan.`,
      );
    const h = jamSenin(p);
    if (h) profil.push(`- Profil Google mencatat jam buka Senin ${h}.`);
  } else if (ownProfile)
    profil.push(
      "- Profil Google klinik ini gagal kami ambil. Itu bukan bukti bahwa profilnya tidak ada.",
    );
  const lain = k.profiles.map((p) => {
    if (!p.profile) return `- ${p.name}: profil gagal diambil.`;
    const r = p.profile.rating as
      { value?: number; votes_count?: number } | undefined;
    const jam = jamSenin(p.profile);
    return `- ${p.name}: rating ${r?.value !== undefined ? String(r.value).replace(".", ",") : "tidak tercatat"}, ${r?.votes_count ?? "tidak tercatat"} ulasan${jam ? `, jam buka Senin ${jam}` : ""}.`;
  });
  const a = k.intake.answers;
  const masukan = a
    ? [
        a.services.length
          ? `- Layanan yang ingin lebih sering ditemukan calon pasien di ${k.intake.area.name}: ${a.services.join(", ")}.`
          : "- Layanan yang ingin didorong: belum ada prioritas.",
        ...(a.decision
          ? [
              `- Yang sedang dipertimbangkan: ${a.decision.choice}.${a.decision.note ? ` Pengelola menulis, "${a.decision.note}"` : ""}`,
            ]
          : []),
      ]
    : ["- Pengelola klinik tidak mengisi masukan."];
  const g = gambar;
  const awal = [
    "## 1. Data laporan",
    "",
    `- Klinik: ${clinic}. Wilayah: ${k.intake.area.name}. Situs: ${k.intake.website}`,
    `- Jawaban AI diambil pada ${indonesianDate(k.askedAt)}.`,
    `- ${k.questions.length} pertanyaan: ${k.questions.length - named} tidak menyebut nama klinik, ${named} menyebut nama ${clinic}.`,
    `- ${cg} jawaban ChatGPT tersimpan. Ringkasan AI Google muncul ${shown} kali dari ${searches} pencarian.`,
  ].join("\n");
  const akhir = [
    "## 3. Ringkasan AI Google dan gambar tiruannya",
    "",
    "Ringkasan AI Google adalah kotak jawaban yang disusun AI Google dan tampil di atas hasil pencarian biasa.",
    g
      ? `Gambar tiruan memakai jawaban ${g}; kode yang memasangnya.`
      : "Tidak ada Ringkasan AI Google yang bisa dijadikan gambar.",
    "",
    "## 4. Klinik yang kami periksa",
    "",
    `- Nama yang dipakai pengelola: ${clinic}. Situs: ${k.intake.website}`,
    ...profil,
    "",
    TEMPAT.klinik,
    "",
    "## 5. Masukan dari pengelola klinik yang kami catat sebelum audit",
    "",
    ...masukan,
    "",
    "## 6. Hasil per pertanyaan",
    "",
    "[[tabel:pertanyaan]]",
    "",
    "Ringkasannya:",
    "",
    ...angka,
    "",
    "## 7. Siapa yang disebut",
    "",
    TEMPAT.pembanding,
    "",
    "Klinik yang disebut untuk pertanyaan tanpa nama:",
    "",
    "[[tabel:merek]]",
    "",
    "Situs yang dikutip ChatGPT untuk pertanyaan tanpa nama:",
    "",
    "[[tabel:situs]]",
    "",
    "Profil Google yang kami ambil (tabelnya dipasang kode di tempat penanda ini):",
    "",
    "[[tabel:profil]]",
    "",
    "Isi tabel itu, untuk dibaca:",
    "",
    ...lain,
  ].join("\n");
  return { awal, akhir };
}

// ---- 2. The texts sent to the models ---------------------------------

/**
 * What the writing rules forbid and the gold example still shows, and how
 * this recipe shows it instead (the rules win; the example only fills what
 * they leave open). Each pair is an exact text of the example as
 * `goldForWriter` gives it; the approved file is left as it is.
 */
export const EMAS_SESUAI_ATURAN: ReadonlyArray<readonly [string, string]> = [
  // Rules 2 and 11: the title is the conclusion and names the city, then
  // the date line: one title, no subtitle between them (review 108b N1).
  [
    "# AI Visibility Report · Lentera Dental · Jakarta\n\n## Orang Jakarta sudah mencari nama Lentera, tetapi ChatGPT belum merekomendasikannya\n\n",
    "# Orang Jakarta sudah mencari nama Lentera, tetapi ChatGPT belum merekomendasikannya\n\n",
  ],
  // Rule 2 and the founder's edit of 8 December: the date line under the
  // title, then "Laporan ini menjawab empat hal." with the four points on
  // their own lines; no contents list (code writes no table of contents,
  // and the writer is told not to).
  [
    "Laporan ini menjawab empat hal: bagaimana posisi Lentera Dental di jawaban ChatGPT dan Google, mengapa posisinya begitu, siapa yang mengisi tempat yang kosong, dan pekerjaan mana yang perlu didahulukan.\n\nAudit 14 November 2026\n\n**Isi laporan**\n\n1. Jawaban singkat\n2. Posisi klinik Anda\n3. Mengapa hasilnya seperti ini\n4. Siapa yang disebut, dan apa bedanya dengan Lentera\n5. Apa kata AI tentang Lentera\n6. Yang dikerjakan pertama, kedua, dan ketiga\n7. Yang sebaiknya tidak dikerjakan dulu\n",
    "Audit 14 November 2026\n\nLaporan ini menjawab empat hal.\n\n**Pertama**, bagaimana posisi Lentera Dental di jawaban ChatGPT dan Ringkasan AI Google.\n\n**Kedua**, mengapa posisinya begitu.\n\n**Ketiga**, klinik mana yang disebut AI saat Lentera tidak disebut.\n\n**Keempat**, apa yang perlu dikerjakan untuk meningkatkan posisi Lentera Dental.\n",
  ],
  // Rule 9: no estimate of how long a job takes.
  [" Pekerjaan ini paling murah, sekitar 1 sampai 2 hari kerja.", ""],
  [" Perkiraan 2 sampai 4 minggu.", ""],
  [" Perkiraan beberapa minggu, tergantung proses pendaftaran.", ""],
  // Rule 5: the guarantee is said once, in the box; section 1 keeps only
  // its closing line.
  [
    "Laporan ini tidak menjanjikan hasil, peringkat, atau tanggal. Tidak ada yang bisa memastikan apakah atau kapan AI akan mengubah jawabannya. ",
    "",
  ],
  // Rule 7, the word table: section titles and the jobs' headings.
  [
    "## 6. Yang dikerjakan pertama, kedua, dan ketiga",
    "## 6. Bagaimana meningkatkan posisi klinik Anda di mata AI",
  ],
  [
    "## 7. Yang sebaiknya tidak dikerjakan dulu",
    "## 7. Hal-hal yang belum menjadi prioritas",
  ],
  ["### Pekerjaan 1.", "### Hal 1."],
  ["### Pekerjaan 2.", "### Hal 2."],
  ["### Pekerjaan 3.", "### Hal 3."],
  // Rule 7: one name for the AI box, "Ringkasan AI Google".
  [
    "melihat ringkasan AI di Google, jawabannya",
    "melihat Ringkasan AI Google, jawabannya",
  ],
  [
    "Di Google, ada satu kabar baik. Untuk pertanyaan harga, Lentera muncul di 4 dari 8 ringkasan AI yang tampil",
    "Di Ringkasan AI Google, ada satu kabar baik. Untuk pertanyaan harga, Lentera muncul di 4 dari 8 Ringkasan AI Google yang tampil",
  ],
  [
    "Google: ringkasan AI tampil / menyebut Lentera",
    "Ringkasan AI Google menyebut Lentera",
  ],
  [
    "### Di Google, ringkasan AI paling banyak muncul untuk pertanyaan harga",
    "### Ringkasan AI Google paling banyak muncul untuk pertanyaan harga",
  ],
  [
    "ringkasan AI tampil dengan teks di 8 halaman",
    "Ringkasan AI Google tampil dengan teks di 8 halaman",
  ],
  [
    "Halaman Lentera yang dikutip Google adalah",
    "Halaman Lentera yang dikutip Ringkasan AI Google adalah",
  ],
  ["dikutip AI Google.", "dikutip Ringkasan AI Google."],
  [
    "### Temuan 6. Di Google, halaman harga Lentera sudah bekerja",
    "### Temuan 6. Di Ringkasan AI Google, halaman harga Lentera sudah bekerja",
  ],
  [
    "sudah terbukti dikutip Google.",
    "sudah terbukti dikutip Ringkasan AI Google.",
  ],
  ["8 ringkasan AI Google tanpa nama", "8 Ringkasan AI Google tanpa nama"],
  ["satu ringkasan Google menyebut", "satu Ringkasan AI Google menyebut"],
  [
    "- Satu ringkasan AI Google menyebut SehatMart",
    "- Satu Ringkasan AI Google menyebut SehatMart",
  ],
  // Rule 7: other words of the table.
  [
    "Pertama, data peta dan profil bisnis: nama,",
    "Pertama, data di peta Google dan profil bisnis, yaitu nama,",
  ],
  [
    "menuliskan jawabannya sebagai teks, misalnya",
    "menuliskan jawabannya sebagai teks biasa, bukan gambar, misalnya",
  ],
  // The founder's words of 8 December: "ke jawaban lainnya".
  [
    "dari satu kali tanya ke kali berikutnya",
    "dari satu jawaban ke jawaban lainnya",
  ],
  [
    "### Temuan 8. Lentera ada di direktori yang dikutip AI",
    "### Temuan 8. Lentera ada di direktori bisnis online yang dikutip AI",
  ],
  // Rule 7: no colon in the middle of a sentence.
  [
    "dari dua pertanyaan saja: klinik yang buka",
    "dari dua pertanyaan saja, yaitu klinik yang buka",
  ],
  [
    "adalah pertanyaan harga: harga behel",
    "adalah pertanyaan harga, yaitu harga behel",
  ],
  [
    "arahnya jelas: halaman harga Anda bekerja",
    "arahnya jelas. Halaman harga Anda bekerja",
  ],
  [
    "Konsepnya sederhana: bot membaca teks.",
    "Konsepnya sederhana. Bot membaca teks.",
  ],
  [
    "Satu catatan penting: pada pertanyaan",
    "Satu catatan penting. Pada pertanyaan",
  ],
  [
    "Empat hal yang membedakan pesaing teratas dari Lentera, sebagai penilaian kami: informasi",
    "Penilaian kami, empat hal membedakan pesaing teratas dari Lentera, yaitu informasi",
  ],
  [
    "Urutan mengikuti tiga pertimbangan: seberapa",
    "Urutan mengikuti tiga pertimbangan, yaitu seberapa",
  ],
  [
    "**Isi tiap halaman cabang:** nama cabang,",
    "Tiap halaman cabang memuat nama cabang,",
  ],
  // Rule 1: how a table is counted never opens a section; it goes under
  // the table. Rule 12 (19): the date is said once, in the date line.
  [
    "## 4. Siapa yang disebut, dan apa bedanya dengan Lentera\n\nAngka dihitung dari 42 jawaban ChatGPT tanpa nama dan 8 Ringkasan AI Google tanpa nama. Cabang dihitung ke nama jaringannya.\n\n",
    "## 4. Siapa yang disebut, dan apa bedanya dengan Lentera\n\n",
  ],
  [
    "\n\nApa yang mereka kerjakan berbeda, berdasarkan yang kami amati:",
    "\n\nAngka dihitung dari 42 jawaban ChatGPT tanpa nama dan 8 Ringkasan AI Google tanpa nama. Cabang dihitung ke nama jaringannya.\n\nApa yang mereka kerjakan berbeda, berdasarkan yang kami amati:",
  ],
  ["Bagian ini memuat apa yang kami amati pada 14 November 2026.\n\n", ""],
];

/**
 * Which text wins where the writing rules and the gold example differ:
 * the rules, in everything, shape included (the founder, 10 December
 * 2026: "Komentar saya sendiri menang atas contoh emas. Contoh emas hanya
 * 80% attempt mencapai standar ideal. Kalau saya gak ada komentar, baru
 * ikuti standar emas."). His comments are in the rules, also on shape:
 * the date line, the four-point opening, the front box, the section
 * order and titles, the single appendix. The gold example only fills what
 * the rules leave open. Every role gets this line.
 */
export const EMAS_MENANG =
  'Bila aturan menulis dan contoh emas berbeda, aturan menulis yang menang, juga untuk bentuk laporan. Aturan menulis memuat komentar pendiri, termasuk tentang bentuk: baris "Audit <tanggal>", pembuka "Laporan ini menjawab empat hal.", kotak "Cara kerja audit ini", urutan dan judul bagian, "Tiga hal yang perlu dikerjakan, sesuai prioritasnya", dan satu lampiran. Contoh emas baru sekitar 80% dari standar yang diinginkan, jadi ia hanya diikuti untuk hal yang tidak diatur aturan menulis. Fakta dan angka tidak pernah diambil dari contoh emas.';

/** Rule 11 of the investigator, after `EMAS_MENANG`: the rules on the
 * report's shape are the writer's; the sheet keeps the frame of
 * `INVESTIGATOR_SYSTEM` and its own section numbers (review 108b N8). */
export const LEMBAR_SENDIRI =
  'Aturan tentang bentuk laporan itu untuk penulis. Lembar temuan yang Anda tulis tetap memakai kerangka lembar temuan, dengan urutan dan nomor bagiannya sendiri seperti yang diminta di tiap langkah, misalnya "## 10. Cek ulang".';

/** The E5 investigator's system text with the seven-section gold
 * example (`emasTujuhBagian`): the sheet's own frame is unchanged; only
 * the example report loses the section 8 that code writes here as the box
 * "Cara kerja audit ini", and what the writing rules now forbid; its
 * header says it only fills what the rules leave open. */
export function sistemPenyelidikDasar(): string {
  const full = goldForWriter(GOLD_EXAMPLE);
  const kepala =
    "=== CONTOH EMAS (laporan klinik lain, nama rekaan; tiru caranya, jangan faktanya) ===";
  if (
    !INVESTIGATOR_SYSTEM.includes(full) ||
    !INVESTIGATOR_SYSTEM.includes(kepala)
  )
    throw new Error("Contoh emas tidak ditemukan di teks sistem penyelidik.");
  return INVESTIGATOR_SYSTEM.replace(full, () => emasTujuhBagian()).replace(
    kepala,
    "=== CONTOH EMAS (laporan klinik lain, nama rekaan; tiru caranya untuk hal yang tidak diatur aturan menulis, jangan faktanya) ===",
  );
}

/** The investigator's system text, with the rules of this recipe. */
export const SISTEM_PENYELIDIK = `${sistemPenyelidikDasar()}

=== ATURAN TAMBAHAN UNTUK LEMBAR INI (menang bila bertentangan dengan aturan di atas) ===
1. Hitungan. Setiap hitungan "x dari y" diambil dari TABEL BUKU FAKTA di paket bukti, persis nilainya, dengan kata kerja yang cocok dengan yang dihitung: "menyebut" untuk baris disebut, "mengutip situs" untuk baris situs, "kartu" untuk baris kartu. Jangan menghitung sendiri, menjumlah, atau menggabung baris. Hitungan yang tidak ada di tabel ditulis tanpa angka, dengan nomor buktinya. Ini menggantikan butir "Kalau Anda menghitung dari bukti" di atas.
2. Angka ditulis biasa di dalam kalimat ("3 dari 5 jawaban"), tanpa kunci tabel. Nomor bukti dalam kurung siku di akhir butir fakta ([C-H3-2], [H-4]) tetap ditulis di lembar ini: kode membuangnya sebelum penulis membaca.
3. Bagian "BERKAS SARAN DARI KODE" memuat kekurangan yang sudah terukur. Setiap berkas wajib Anda pertimbangkan. Berkas adalah bahan, bukan naskah: saran tetap nasihat Anda.
4. Tiga hal yang perlu dikerjakan ditulis sebagai nasihat konsultan. Setiap hal: judul berupa tindakan; "**Mengapa pertama.**" (lalu kedua, ketiga) yang merujuk temuan; "**Yang dikerjakan:**" berupa butir; "**Cara memeriksa:**" berupa butir.
5. Pisahkan yang terlihat dari yang kami nilai. Yang terlihat di data ditulis apa adanya, tanpa pagar. Penilaian ditulis singkat ("Dugaan ditulis singkat" di aturan menulis) dan diberi tanda "Penilaian kami" atau "Dugaan kami" paling banyak sekali per temuan dan sekali per alasan tiap hal, tidak pernah pada fakta yang terlihat.
6. Jangan menulis sebab sebagai fakta. Kalimat seperti "akibatnya …" atau "karena itu AI …" hanya boleh sebagai penilaian kami. Data ini menunjukkan pola, bukan sebab.
7. Kode sudah menulis data laporan, data profil Google, masukan pengelola, angka ringkasan, semua tabel hitungan, kotak "Cara kerja audit ini", dan lampiran. Jangan menulis hal itu dan jangan menulis tabel hitungan. Tulis hanya bagian yang diminta di tiap langkah.
8. Cuplikan halaman di paket bukti bisa dipotong. Bagian "CATATAN POTONGAN HALAMAN" menyebut halaman mana yang dipotong dan memberi jendela teks di sekitar nama klinik dan harga sesudah potongan. Jangan menyimpulkan apa pun tentang isi sesudah potongan selain dari jendela itu, dan jangan menulis bahwa sumbernya terpotong.
9. Kalimat bahwa sesuatu tidak tertulis di sebuah halaman hanya boleh ditulis bila tabel "HASIL PENCARIAN KODE DI HALAMAN" menulis "tidak ditemukan" untuk hal itu di halaman itu. Hal yang tidak ada di tabel itu tidak boleh dinyatakan tidak ada; tulis "kami tidak memeriksa hal itu".
10. Sumber di luar situs klinik yang disebut namanya di lembar, misalnya artikel berita atau direktori bisnis online: bila alamat lengkap halamannya ada di paket bukti (di judul halaman yang dibaca, "### H-… https://…", atau di situs yang dikutip jawaban AI), tulis alamat lengkap itu di akhir butirnya, sebelum nomor bukti, dalam bentuk "Alamat: https://…". Salin alamatnya persis, tanpa kurung siku. Penulis menjadikannya catatan kaki. Bila alamatnya tidak ada di paket bukti, sebut nama sumbernya saja; jangan mengarang alamat.
11. ${EMAS_MENANG} ${LEMBAR_SENDIRI}`;

/** The plan: questions and an outline, never conclusions. */
export const PROMPT_RENCANA = `Langkah 1. Baca paket bukti. Jangan menulis kesimpulan dan jangan menulis sebab. Tulis rencana penyelidikan, paling banyak 350 kata, dengan empat judul ini:

**Terlihat di data.** Empat sampai enam butir pola yang terlihat di tabel buku fakta dan di bukti, tanpa sebabnya.
**Dugaan yang perlu diuji.** Dua sampai empat butir. Tiap butir: dugaannya, bukti yang akan menguatkannya, dan bukti yang akan melemahkannya.
**Kerangka temuan.** Lima sampai delapan judul sementara, bernomor "Temuan 1" dan seterusnya; lebih sedikit dan lebih kuat lebih baik. Tiap temuan harus punya buktinya sendiri. Tiap judul menyebut hal yang diamati, bukan sebabnya.
**Pertanyaan yang masih terbuka.** Hal yang perlu Anda baca utuh sebelum menulis.

Baris terakhir WAJIB ada. Isinya paling banyak ${RECIPE_LIMITS.followUps} nomor bukti jawaban atau halaman yang perlu Anda baca utuh, dengan format persis seperti contoh ini; kalau tidak ada, tulis "MINTA: tidak ada".
MINTA: C-H3-2, G-H1-1, H-4`;

/** A plan that can be used: it outlines findings and ends with its
 * request line. A plan cut before that line is a failed call, so the
 * request for full texts is never lost silently. */
export function rencanaSah(plan: string): boolean {
  return /\bTemuan\s+\d/.test(plan) && /^\s*MINTA:\s*\S/m.test(plan);
}

/** The most findings a plan may outline (the rehearsal sizes for it). */
export const MAKS_TEMUAN = 8;

/** The findings the plan outlines, as written (the frame asks for five
 * to eight). */
export function temuanDiRencana(plan: string): number {
  const at = plan.search(/Kerangka temuan/i);
  const nums = [
    ...(at >= 0 ? plan.slice(at) : plan).matchAll(/\bTemuan\s+(\d)\b/g),
  ].map((m) => Number(m[1]));
  return nums.length ? Math.max(...nums) : 0;
}

/** How many findings are written: the plan's outline, none forced, up to
 * `MAKS_TEMUAN` (the run is sized for that; a longer outline is cut there
 * and the summary says so). */
export function jumlahTemuan(plan: string): number {
  return Math.min(MAKS_TEMUAN, Math.max(1, temuanDiRencana(plan) || 6));
}

/** The most follow-up text sent with a sheet call (the engine sends each
 * asked text up to 12,000 characters; here all of them together are also
 * capped, because they travel uncached). */
export const MINTA_TOTAL = 30_000;

/** The full texts the plan asked for, cut with a visible note. */
export function teksDiminta(
  plan: string,
  full: Record<string, string>,
): string {
  const asked = (/MINTA:\s*(.+)/.exec(plan)?.[1] ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter((x) => full[x])
    .slice(0, RECIPE_LIMITS.followUps);
  const parts: string[] = [];
  let total = 0;
  for (const id of asked) {
    const room = MINTA_TOTAL - total;
    if (room < 500) {
      parts.push(
        `=== ${id} === (tidak dimuat: batas panjang lampiran teks utuh tercapai. Ini batas kode, bukan sumber yang terpotong.)`,
      );
      continue;
    }
    const whole = full[id].slice(0, 12_000);
    const text = whole.slice(0, room);
    parts.push(
      `=== ${id} (teks utuh) ===\n${text}${text.length < full[id].length ? "\n(Teks dipotong di sini oleh kode. Sumbernya sendiri lebih panjang; jangan menulis bahwa sumbernya terpotong.)" : ""}`,
    );
    total += text.length;
  }
  return parts.join("\n\n");
}

/** Findings written per call. */
export const TEMUAN_PER_PANGGILAN = 3;

type Bagian = {
  langkah: string;
  /** The full texts the plan asked for go with this call (uncached). */
  teksUtuh: boolean;
  /** Visible characters expected. */
  kira: number;
  tugas: string;
};

const BENTUK_TEMUAN =
  "dengan bentuk di kerangka lembar (judul kalimat aktif; **Yang kami lihat.** butir fakta, tiap butir diakhiri nomor bukti dalam kurung siku; **Penilaian kami.**; **Artinya bagi klinik Anda.**)";

/** The findings calls: as many as the plan's outline needs, three
 * findings a call (a finding is about 2,400 characters). */
export function bagianTemuan(n: number): Bagian[] {
  const out: Bagian[] = [];
  for (let from = 1; from <= n; from += TEMUAN_PER_PANGGILAN) {
    const to = Math.min(n, from + TEMUAN_PER_PANGGILAN - 1);
    const range =
      from === to ? `Temuan ${from}` : `Temuan ${from} sampai Temuan ${to}`;
    out.push({
      langkah: `temuan-${out.length + 1}`,
      teksUtuh: true,
      kira: 300 + 2_400 * (to - from + 1),
      tugas:
        from === 1
          ? `Langkah 2. Kerangka Anda berisi ${n} temuan. Tulis judul "## 8. Temuan", satu atau dua kalimat pengantar, lalu ${range} dari kerangka Anda, ${BENTUK_TEMUAN}. Kerangka adalah daftar pertanyaan, bukan kesimpulan: tulis yang Anda lihat di bukti, juga bila itu berbeda dari dugaan di rencana. Tulis ${range} saja.`
          : `Langkah 2 (lanjutan). Lanjutkan bagian 8 dengan ${range} dari kerangka Anda, dengan bentuk yang sama, tanpa mengulang temuan sebelumnya. Tulis ${range} saja.`,
    });
  }
  return out;
}

/**
 * What follows the findings, in the order it is written. The summary
 * (`cerita`: title, main story, strongest conjecture, the answer to the
 * owner's decision) comes LAST, with the findings, the comparison, the
 * three jobs and the asked full texts in front of it, as on 5 December;
 * it is put at the front when the sheet is assembled. `kira`: from the
 * sheet of 5 December for this clinic.
 */
export const BAGIAN_SESUDAH_TEMUAN: Bagian[] = [
  {
    langkah: "pembanding",
    teksUtuh: false,
    kira: 4_600,
    tugas:
      'Langkah 3. Tulis dua bagian, dalam Markdown, dari halaman dan profil di paket bukti. Keduanya berisi yang terlihat; penilaian diawali "Penilaian kami".\n\nPertama, "## 4. Klinik yang kami periksa": butir tentang klinik ini seperti tertulis di halaman situsnya yang kami baca. Sebut nama yang dipakai di situs (dan bentuk nama lain bila ada), badan usaha, jumlah cabang, dan cabang yang kami periksa dengan alamatnya. Lalu yang ditulis situs tentang dirinya, dikutip persis, misalnya sejak kapan melayani, dokter dan jadwalnya, jam buka. Untuk hal yang tidak ada, tulis "tidak tercantum di halaman yang kami baca". Rating, jumlah ulasan, dan jam dari profil Google sudah ditulis kode; jangan diulang.\n\nKedua, "## 7. Siapa yang disebut": satu paragraf simpulan tentang siapa yang paling sering disebut untuk pertanyaan tanpa nama, dengan hitungan dari tabel buku fakta. Lalu dua sampai empat butir pilar. Lalu "**Pembanding yang halamannya kami baca.**": pilih SATU atau DUA pembanding yang paling membantu keputusan pemilik klinik, bukan semua pesaing. Untuk tiap pembanding, tulis apa yang tertulis di halamannya, dengan kutipan persis dan nomor bukti, dan apa bedanya dengan halaman klinik ini. Sebut juga satu contoh yang melemahkan pola bila ada. Ikuti aturan 8 dan 9 untuk cuplikan yang dipotong dan untuk hal yang "tidak tertulis". Jangan menulis tabel hitungan: kode memasangnya. Tulis dua bagian itu saja.',
  },
  {
    langkah: "saran",
    teksUtuh: false,
    kira: 5_200,
    tugas:
      'Langkah 4. Tulis bagian "## 9. Tiga hal yang perlu dikerjakan": satu atau dua kalimat pengantar, lalu "### Hal 1. …", "### Hal 2. …", dan "### Hal 3. …", berurutan menurut yang paling dulu dikerjakan. Rujuk temuan dengan nomornya. Di "Mengapa pertama" dan seterusnya, pisahkan yang terlihat dari penilaian kami, dan sebut bukti yang melemahkan alasan itu bila ada. Tanpa perkiraan lama pengerjaan. Tulis bagian itu saja.',
  },
  {
    langkah: "tutup",
    teksUtuh: false,
    kira: 3_200,
    tugas:
      'Langkah 5. Tulis dua bagian: "## 10. Cek ulang" (tabel pertanyaan, hasil hari ini, kalau hasilnya …; hasil hari ini memakai hitungan dari tabel buku fakta) dan "## 11. Hal-hal yang belum menjadi prioritas" (butir dengan alasan; berkas saran dari kode yang tidak Anda jadikan salah satu dari tiga hal disebut di sini dengan alasannya). Tulis dua bagian itu saja.',
  },
  {
    langkah: "cerita",
    teksUtuh: true,
    kira: 4_300,
    tugas:
      'Langkah 6 (terakhir). Semua temuan, pembanding, dan tiga hal sudah Anda tulis di atas, dan teks utuh yang Anda minta ada di atas. Sekarang tulis ringkasannya, dalam Markdown, hanya dari yang sudah tertulis itu.\n\nPertama, satu baris yang diawali "Judul laporan:" berisi simpulan seluruh laporan dalam kalimat aktif yang menyebut kota.\n\nKedua, bagian "## 2. Cerita utama": dua sampai empat paragraf pendek.\n- Paragraf pertama menjawab keputusan yang sedang ditimbang pengelola klinik (lihat masukan pengelola di paket bukti), sejalan dengan Hal 1 di bagian 9, dengan alasannya. Bila pengelola tidak menimbang keputusan apa pun, paragraf pertama menyebut hal pertama yang perlu dikerjakan dan alasannya.\n- Lalu posisi klinik di mata AI dan dugaan terkuat mengapa begitu, ditulis singkat sebagai dugaan kami.\n- Bukti yang melemahkan dugaan itu atau alasan Hal 1 ditulis paling banyak dua kalimat, dengan gaya "Satu hal melemahkan dugaan ini. …".\n- Alasan ditulis sebelum angka. Jangan membuka paragraf dengan perbandingan angka; paling banyak satu atau dua angka per paragraf.\n\nTutup bagian itu dengan baris "**Tiga hal yang perlu dikerjakan, sesuai prioritasnya:**" lalu tiga butir bernomor 1, 2, 3. Tiap butir menyalin persis judul Hal 1, Hal 2, dan Hal 3 dari bagian 9, dalam urutan yang sama, diikuti satu kalimat alasannya.\n\nKetiga, satu baris terakhir dengan format persis "Gambar tiruan: G-…", berisi nomor bukti satu jawaban Ringkasan AI Google di paket bukti yang paling memperlihatkan cerita utama. Kode memasang jawaban itu sebagai gambar tiruan di laporan.\n\nJangan menambah temuan, angka, atau saran yang belum ada di atas.',
  },
];

/** Every part the investigator writes for a plan, in call order. */
export function bagianLembar(plan: string): Bagian[] {
  return [...bagianTemuan(jumlahTemuan(plan)), ...BAGIAN_SESUDAH_TEMUAN];
}

/** A short running outline of what is written so far, made by code: the
 * title line, the first three sentences of the story, and every finding
 * and job with its number, so numbering and story carry through. */
export function garisBesar(parts: string[]): string {
  const all = parts.join("\n\n");
  const title = /^Judul laporan:\s*(.+)$/m.exec(all)?.[1]?.trim();
  const story =
    /##\s*2\.\s*Cerita utama\s*\n+([\s\S]*?)(?=\n#{2,4}\s|\s*$)/.exec(all)?.[1];
  const sentences = (story ?? "")
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+(?=[\p{Lu}"“])/u)
    .slice(0, 3)
    .join(" ");
  const heads = [...all.matchAll(/^###\s+((?:Temuan|Hal)\s+\d+\..*)$/gm)].map(
    (m) => `- ${m[1].trim()}`,
  );
  const o = ["Garis besar yang sudah Anda tulis (disusun kode):"];
  o.push(...heads);
  if (title) o.push(`- Judul laporan: ${title}`);
  if (sentences) o.push(`- Cerita utama: ${sentences}`);
  return o.length > 1 ? o.join("\n") : "";
}

export function promptLembar(input: {
  plan: string;
  /** Null: this part is written without the asked full texts. */
  diminta: string | null;
  sebelumnya: string[];
  tugas: string;
}): string {
  const outline = garisBesar(input.sebelumnya);
  const before = input.sebelumnya.length
    ? `Bagian lembar yang sudah Anda tulis:\n\n${input.sebelumnya.join("\n\n")}\n\n${outline ? `${outline}\n\n` : ""}`
    : "";
  const asked =
    input.diminta === null
      ? ""
      : `Teks utuh yang Anda minta:\n${input.diminta || "(tidak ada)"}\n\n`;
  return `Rencana penyelidikan Anda dari langkah 1 (daftar pertanyaan dan kerangka, bukan kesimpulan):\n${input.plan}\n\n${asked}${before}${input.tugas}`;
}

/** The whole sheet: code's parts around the investigator's. The
 * investigator's sections 4 and 7 go inside code's (after the profile
 * data; before the tables). */
export function susunLembar(
  k: KasusEkspor,
  parts: string[],
  gambar: Gambar = pilihanGambar(k, parts),
): string {
  const kode = lembarKode(k, gambar.id);
  let text = parts
    .filter((p) => !/^\s*\(tidak ada temuan lagi\)\s*$/i.test(p))
    .join("\n\n");
  const ambil = (re: RegExp) => {
    const m = re.exec(text);
    if (!m) return "";
    text = text.replace(m[0], "");
    return m[0];
  };
  const isi = (block: string) => block.replace(/^.*\n/, "").trim();
  // The investigator's pick for the mock-up is code's to use, not text.
  ambil(/^[ \t]*\**Gambar tiruan:.*$/m);
  const title = ambil(/^Judul laporan:\s*.+$/m);
  const story = ambil(/##\s*2\.\s*Cerita utama[\s\S]*?(?=\n#{2,4}\s|\s*$)/);
  const klinik = ambil(
    /##\s*4\.\s*Klinik yang kami periksa[\s\S]*?(?=\n##\s|\s*$)/,
  );
  const pembanding = ambil(
    /##\s*7\.\s*Siapa yang disebut[\s\S]*?(?=\n##\s|\s*$)/,
  );
  const akhir = kode.akhir
    .replace(
      TEMPAT.klinik,
      klinik
        ? `Yang tertulis di halaman situs yang kami baca:\n\n${isi(klinik)}`
        : "",
    )
    .replace(TEMPAT.pembanding, isi(pembanding))
    .replace(/\n{3,}/g, "\n\n");
  return [
    `# Lembar temuan · ${k.intake.name} · ${k.intake.area.name}`,
    kode.awal,
    title,
    story.trim(),
    akhir,
    text.trim(),
  ]
    .filter(Boolean)
    .join("\n\n")
    .concat("\n");
}

/** A tag in square brackets that is the investigator's or code's own
 * note, never the reader's: an evidence number, "hitungan", "kode",
 * "tabel", "buku fakta" ("[C-H3-2]", "[kode, C-T1-1]", "[Profil Google,
 * kode]"). A code marker in double brackets is not one, nor is a footnote
 * ("[^1]"). */
export const TANDA_DALAM =
  /(?<!\[)\[(?!\^)(?=[^\]\n]*(?:\b[CGHPS]-(?:[A-Z]\d+-)?\d+\b|\bhitungan\b|\bkode\b|\btabel\b|buku fakta))[^\]\n]*\](?!\])/gi;

/** The sheet as the writer gets it: no evidence numbers (the engine's
 * `sheetForWriter`), no "[kode]" or "[tabel]" tags, and never a line
 * that holds a fact book key. */
export function lembarUntukPenulis(sheet: string): string {
  return sheetForWriter(
    sheet
      .split("\n")
      .filter(
        (l) =>
          !/\b(?:chatgpt|google)\.(?:[A-Z]\d+|tanpa_nama|bernama)\.[a-z_]+/.test(
            l,
          ),
      )
      .join("\n"),
  ).replace(new RegExp(`[ \\t]*${TANDA_DALAM.source}`, "gi"), "");
}

export function promptKoreksi(input: {
  bagian: string;
  tanda: Tanda[];
}): string {
  return `Bagian lembar yang Anda tulis:\n\n${input.bagian}\n\nPemeriksaan kode mencocokkan setiap hitungan "x dari y" di lembar dengan tabel buku fakta, dan menandai kalimat berikut:\n${JSON.stringify(
    input.tanda.map((t) => ({ kalimat: t.kalimat, alasan: t.alasan })),
    null,
    1,
  )}\n\nPeriksa tiap tanda terhadap TABEL BUKU FAKTA. Betulkan hanya kalimat yang ditandai: pakai angka tabel dengan kata kerja yang cocok dengan yang dihitung, atau tulis kalimatnya tanpa angka. Jangan mengubah kalimat lain dan jangan menambah isi. Tanda yang keliru dibiarkan. Setiap "lama" disalin persis dari lembar di atas dan muncul tepat sekali. Keluarkan HANYA JSON: {"ganti":[{"lama":"teks persis dari lembar","baru":"teks pengganti"}]}`;
}

/** What the report may say about cause and effect (writer and editor). */
export const TANPA_JANJI_SEBAB =
  "Tulis apa yang dilakukan AI dan apa yang tertulis di halaman. Jangan menulis bahwa mengubah halaman akan membuat AI menyebut klinik atau mendatangkan pasien.";
/** What code writes around the seven sections (writer and editor: the
 * editor once had none of it and was allowed to fix "shape", review 108b
 * B1). */
const KOTAK_KODE =
  'Laporan ini berisi tujuh bagian bernomor 1 sampai 7. Jangan menulis bagian 8, daftar isi, kotak "Cara kerja audit ini", atau lampiran: kode memasang kotak "Cara kerja audit ini" sesudah pembuka laporan dan sebelum bagian 1, dan "Lampiran. Pertanyaan dan jawaban lengkap, per putaran" di akhir.';
const TABEL_KODE = `${KOTAK_KODE} Baris berisi [[tabel:pertanyaan]], [[tabel:merek]], [[tabel:situs]], atau [[tabel:profil]] disalin persis pada tempatnya, sendirian di barisnya: kode memasang tabelnya, jadi jangan menulis tabel itu sendiri.`;

/** Outside sources (the founder, 8 December 2026: "kasih URL di footnote
 * akhir poin ini"): the address the sheet gives becomes a Markdown
 * footnote at the end of its point. Code keeps them whole and numbers
 * them in the assembly (`pisahCatatanKaki`). */
export const CATATAN_KAKI =
  'Bila lembar menulis alamat lengkap sebuah sumber di luar situs klinik (misalnya artikel berita atau direktori bisnis online), jadikan alamat itu catatan kaki Markdown di akhir poinnya: tanda "[^1]" langsung sesudah tanda baca penutup poin itu, dan baris "[^1]: https://…" di akhir bagian yang Anda tulis. Salin alamatnya persis dari lembar, dan pakai nomor yang belum dipakai di bagian yang sudah ditulis. Bila lembar tidak menulis alamatnya, sebut nama sumbernya saja, tanpa catatan kaki.';

/**
 * The gold example as this recipe shows it: without its section 8
 * ("Cara kerja dan batasnya"); here code writes that part as the box
 * "Cara kerja audit ini" in front and one appendix at the end, and the
 * report has seven sections. What the writing rules forbid and the example
 * still shows is shown the way the rules say (`EMAS_SESUAI_ATURAN`, as
 * `goldForWriter` does for a few phrases; the approved file is left as it
 * is): the data line under the title becomes "Audit <tanggal>", the role
 * line under each job ("Dikerjakan admin situs …") goes, "Tiga pekerjaan,
 * berurutan" becomes "Tiga hal yang perlu dikerjakan, sesuai
 * prioritasnya", and the pairs of `EMAS_SESUAI_ATURAN` apply.
 */
export function emasTujuhBagian(): string {
  let text = emasDasar();
  for (const [lama, baru] of EMAS_SESUAI_ATURAN)
    text = text.split(lama).join(baru);
  return `${text.trimEnd()}\n\n(Bagian 8 contoh emas, "Cara kerja dan batasnya", tidak ditampilkan: di laporan ini kotak "Cara kerja audit ini" dipasang kode sesudah pembuka dan sebelum bagian 1, dan satu lampiran, "Lampiran. Pertanyaan dan jawaban lengkap, per putaran", dipasang kode di akhir.)\n`;
}

/** The gold example up to its section 7, with the founder's head and
 * closing line and without role lines, before `EMAS_SESUAI_ATURAN`. */
export function emasDasar(): string {
  const gold = goldForWriter(GOLD_EXAMPLE);
  const at = gold.search(/^## 8\. Cara kerja dan batasnya/m);
  return (at >= 0 ? gold.slice(0, at) : gold)
    .replace(/^8\. Cara kerja dan batasnya\n/m, "")
    .replace(
      /^Diperiksa (\d{1,2} \p{L}+ \d{4}) ·[^\n]*$/mu,
      (_m, tanggal: string) => `Audit ${tanggal}`,
    )
    .replace(/^_Dikerjakan\b[^\n]*_[ \t]*\n(?:[ \t]*\n)?/gm, "")
    .replace(
      /^\*\*Tiga pekerjaan, berurutan\*\*/m,
      "**Tiga hal yang perlu dikerjakan, sesuai prioritasnya**",
    )
    .replace(/\n---\s*$/, "");
}

/** The writer's text, as `recipe-report.ts` builds it (L3), with the
 * seven-section gold example. */
export function dasarPenulis(writerSheet: string): string {
  return `${RULES_TEXT}\n\n=== lembar-temuan.md ===\n\n${writerSheet}\n\n=== contoh-emas.md ===\n\n${emasTujuhBagian()}`;
}

/** The writer's calls. `kira`: the visible characters expected, from the
 * report of 5 December for this clinic without its code-made parts. */
export const BAGIAN_NASKAH = [
  {
    langkah: "naskah-1",
    kira: 8_500,
    tugas:
      'Tulis bagian pertama laporan saja: judul; satu baris pendek "Audit <tanggal>" di bawah judul, dengan tanggal jawaban AI diambil seperti tertulis di data laporan di lembar; pembuka "Laporan ini menjawab empat hal.", lalu keempat hal itu, satu per baris, masing-masing dibuka dengan **Pertama**, **Kedua**, **Ketiga**, dan **Keempat**; bagian 1 (Jawaban singkat); dan bagian 2 (Posisi klinik Anda). Angka jumlah pertanyaan dan jawaban tidak ditulis di baris "Audit <tanggal>": kotak "Cara kerja audit ini" yang dipasang kode sesudah pembuka sudah memuatnya. Bagian 1 ditutup seperti di contoh emas dengan tiga hal yang perlu dikerjakan, sesuai prioritasnya ("Pertama, …", "Kedua, …", "Ketiga, …"), memakai judul dan urutan Hal 1, Hal 2, dan Hal 3 dari lembar. Berhenti sesudah bagian 2.',
  },
  {
    langkah: "naskah-2",
    kira: 11_500,
    tugas:
      "Lanjutkan laporan di bawah tanpa mengulanginya. Tulis pembuka bagian 3 (Mengapa hasilnya seperti ini) dan Temuan 1 sampai Temuan 4. Berhenti sesudah Temuan 4.",
  },
  {
    langkah: "naskah-3",
    kira: 12_000,
    tugas:
      'Lanjutkan laporan di bawah tanpa mengulanginya. Tulis sisa bagian 3: Temuan 5 sampai temuan terakhir di lembar. Berhenti sesudah temuan terakhir. Kalau lembar tidak punya temuan sesudah Temuan 4, jawab hanya dengan satu baris: "(tidak ada temuan lagi)".',
  },
  {
    langkah: "naskah-4",
    kira: 8_500,
    tugas:
      "Lanjutkan laporan di bawah tanpa mengulanginya. Tulis bagian 4 (Siapa yang disebut) dan bagian 5 (Apa kata AI tentang klinik Anda). Berhenti sesudah bagian 5.",
  },
  {
    langkah: "naskah-5",
    kira: 9_500,
    tugas:
      'Lanjutkan laporan di bawah tanpa mengulanginya. Tulis bagian 6 (Bagaimana meningkatkan posisi klinik Anda di mata AI, dengan cek ulang) dan bagian 7 (Hal-hal yang belum menjadi prioritas). Di bagian 6, tiap hal diberi judul "### Hal 1. …", "### Hal 2. …", "### Hal 3. …" dengan judul dari lembar. Berhenti sesudah bagian 7.',
  },
] as const;

export function tugasPenulis(tugas: string, sudah: string): string {
  return `${tugas}\n${EMAS_MENANG}\n${TANPA_JANJI_SEBAB}\n${TABEL_KODE}\n${CATATAN_KAKI}${sudah ? `\n\n=== BAGIAN YANG SUDAH DITULIS ===\n\n${sudah}` : ""}`;
}

export const SISTEM_PENYUNTING = `Anda penyunting laporan klinik Nuave. Aturan menulis:\n\n${aturanPenyunting()}`;

/** The editor's request, as the E5 L5 (no model checker's flags: there
 * is none in this recipe), for one half of the report. */
export function promptPenyunting(input: {
  writerSheet: string;
  draft: string;
  /** The part of the draft this call edits. */
  bagian: string;
  ke: number;
  dari: number;
  hasDecision: boolean;
}): string {
  const flags = codeCheck(input.writerSheet, input.bagian);
  return `CONTOH EMAS (laporan klinik lain, nama rekaan; acuan untuk hal yang tidak diatur aturan menulis, bukan sumber fakta):\n\n${emasTujuhBagian()}\n\nLEMBAR TEMUAN (sumber fakta):\n\n${input.writerSheet}\n\n${input.dari > 1 ? `LAPORAN UTUH (hanya untuk dibaca; jangan menyunting bagian di luar paruh ${input.ke}):\n\n${input.draft}\n\n` : ""}LAPORAN, paruh ${input.ke} dari ${input.dari} (hanya paruh ini yang Anda sunting):\n\n${input.bagian}\n\nTanda dari pemeriksaan kode:\n${JSON.stringify(flags)}\n\n${pindaiPenyunting()}\n\nAnda bekerja pada prosa, kepatuhan pada aturan menulis, dan kesesuaian dengan lembar. Anda tidak memegang halaman sumber atau jawaban AI, jadi jangan mencoba mencocokkan fakta ke sumbernya atau menghitung ulang: fakta yang tidak ada di lembar dihapus, yang ada di lembar dibiarkan. Baca paruh laporan di atas dengan pemindaian akhir. Perbaiki setiap tanda yang benar dan setiap pelanggaran aturan yang Anda temukan, tanpa menambah fakta yang tidak ada di lembar. ${EMAS_MENANG} Setiap pelanggaran aturan menulis boleh Anda betulkan, termasuk pelanggaran bentuk; yang tidak diatur aturan menulis dan sudah mengikuti contoh emas jangan diubah. ${KOTAK_KODE} ${TANPA_JANJI_SEBAB} Selaraskan istilah dan nada paruh ini dengan seluruh laporan: satu nama untuk satu hal, dan nada yang sama dari bagian 1 sampai bagian 7. Baris [[tabel:…]], judul bagian, dan catatan kaki (tanda [^1] dan baris "[^1]: alamat") jangan diubah atau dihapus. ${input.hasDecision ? "" : "Pengelola klinik tidak menanyakan keputusan apa pun; jangan menambah bagian jawaban atas keputusan. "}Keluarkan HANYA JSON: {"ganti":[{"lama":"teks persis dari laporan, cukup panjang supaya unik","baru":"teks pengganti"}]}. Paling banyak 20 pasangan.`;
}

/** The writing rules as the editor gets them: without the two points of
 * the final scan that ask for the source pages and a recount by evidence
 * number (14 and 16). The editor holds neither; it works on the prose,
 * on the rules, and on agreement with the sheet. */
export function aturanPenyunting(): string {
  const at = RULES_TEXT.indexOf("## 12. Pemindaian akhir");
  const out: string[] = [];
  let skip = false;
  for (const line of RULES_TEXT.slice(at).split("\n")) {
    const n = /^(\d+)\.\s/.exec(line)?.[1];
    if (n) skip = n === "14" || n === "16";
    if (!skip) out.push(line);
  }
  return `${RULES_TEXT.slice(0, at)}${out.join("\n").trimEnd()}\n`;
}

/** The final scan as the editor gets it (`aturanPenyunting`). */
export function pindaiPenyunting(): string {
  const t = aturanPenyunting();
  return t.slice(t.indexOf("## 12. Pemindaian akhir")).trimEnd();
}

/** The draft in two halves at a section heading: sections 1 to 3, and
 * the rest. A draft with no such heading is one half. */
export function paruhDraf(draft: string): string[] {
  const at = draft.search(/^##\s+4\./m);
  return at > 0 ? [draft.slice(0, at), draft.slice(at)] : [draft];
}

/**
 * Replacement pairs from a model answer, read as a real model writes
 * them: inside a code fence, with curly quotation marks around keys and
 * values, with a trailing comma. Null when no list of pairs can be read.
 */
export function bacaPasangan(
  answer: string,
): Array<{ lama: string; baru: string }> | null {
  const direct = readPairs(answer);
  if (direct) return direct;
  const body = /\{[\s\S]*\}/.exec(answer.replace(/```(?:json)?/gi, ""))?.[0];
  if (!body) return null;
  const fixed = body
    // Curly marks that delimit a key or a value, never the ones inside.
    .replace(/[“”](?=\s*[:,}\]])|(?<=[{[,:]\s*)[“”]/g, '"')
    .replace(/,(\s*[}\]])/g, "$1");
  return readPairs(fixed);
}

/** The table markers as code knows them, however a model wrote them:
 * spaced, capitalised, translated, in single brackets, escaped, or two
 * on one line. Each ends up alone on its line. */
export function rapikanPenanda(text: string): string {
  const NAMA: Record<string, string> = {
    pertanyaan: "pertanyaan",
    question: "pertanyaan",
    questions: "pertanyaan",
    merek: "merek",
    brand: "merek",
    brands: "merek",
    klinik: "merek",
    situs: "situs",
    site: "situs",
    sites: "situs",
    domain: "situs",
    profil: "profil",
    profile: "profil",
    profiles: "profil",
  };
  return text
    .replace(/\\([[\]])/g, "$1")
    .replace(
      /\[{1,2}\s*(?:tabel|table)\s*[: ]\s*([\p{L}]+)\s*\]{1,2}/giu,
      (m, nama: string) => {
        const known = NAMA[nama.toLowerCase()];
        return known ? `\n\n[[tabel:${known}]]\n\n` : m;
      },
    )
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n");
}

const longgar = (s: string) =>
  s
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\s+/g, "\\s+")
    .replace(/["“”„]/g, '["“”„]')
    .replace(/['‘’]/g, "['‘’]")
    .replace(/[-–—]/g, "[-–—]");

/**
 * Replacement pairs applied exactly once each. A pair whose old text is
 * not found to the letter is looked for again with spaces, quotation
 * marks and dashes read loosely; it still must stand in the text exactly
 * once. The rest are returned.
 */
export function terapkanPasangan(
  text: string,
  pairs: Array<{ lama: string; baru: string }>,
): { text: string; diterapkan: number; longgar: number; gagal: string[] } {
  let out = text;
  let diterapkan = 0;
  let loose = 0;
  const gagal: string[] = [];
  for (const p of pairs) {
    const lama = (p.lama ?? "").trim();
    if (!lama) {
      gagal.push("");
      continue;
    }
    if (out.split(lama).length === 2) {
      out = out.replace(lama, () => p.baru);
      diterapkan += 1;
      continue;
    }
    const re = new RegExp(longgar(lama), "g");
    const hits = [...out.matchAll(re)];
    if (hits.length === 1) {
      out =
        out.slice(0, hits[0].index!) +
        p.baru +
        out.slice(hits[0].index! + hits[0][0].length);
      diterapkan += 1;
      loose += 1;
    } else gagal.push(lama.slice(0, 80));
  }
  return { text: out, diterapkan, longgar: loose, gagal };
}

/**
 * The real models behind the recipe's three roles. Every answer carries
 * what the provider reported, and `stop` is always there (null when the
 * provider gave none), so an answer whose stream closed without a finish
 * reason is seen as one.
 */
export function modelNyata(
  clients: Pick<ClinicProviders, "analyst" | "chat">,
): ModelResep {
  const opus = async (p: Panggilan): Promise<Jawaban> => {
    const started = Date.now();
    const r = await clients.analyst({
      system: p.system ?? "",
      user: p.user,
      maxTokens: p.maxTokens,
      stage: "report",
      purpose: `resep-${p.langkah}`,
      ...(p.cached ? { cached: p.cached, cacheWarm: !!p.cacheWarm } : {}),
      timeoutMs: p.timeoutMs,
    });
    return {
      text: r.text,
      costUsd: r.costUsd,
      cut: r.cut,
      ms: Date.now() - started,
      meta: { ...r.meta, stop: r.meta?.stop ?? null },
    };
  };
  return {
    penyelidik: opus,
    penyunting: opus,
    penulis: async (p) => {
      const started = Date.now();
      try {
        const r = await clients.chat({
          model: RECIPE_WRITER_MODEL,
          user: p.user,
          maxTokens: p.maxTokens,
          stage: "report",
          purpose: `resep-${p.langkah}`,
          effort: UPAYA_PENULIS,
          stream: true,
          timeoutMs: p.timeoutMs,
        });
        return {
          text: r.text,
          costUsd: r.costUsd,
          cut: !!r.cut,
          ms: Date.now() - started,
          meta: { ...r.meta, stop: r.meta?.stop ?? null },
        };
      } catch (error) {
        // Thinking used the whole allowance: a cut answer, billed.
        if (error instanceof EmptyCutAnswerError)
          return {
            text: "",
            costUsd: error.costUsd,
            cut: true,
            ms: Date.now() - started,
            meta: { ...error.meta },
          };
        throw error;
      }
    },
  };
}

/** How a finished answer ends. Anything else (no finish reason at all:
 * the stream was closed mid-answer) is not a finished answer. */
const AKHIR_WAJAR = /^(?:end_turn|stop|stop_sequence)$/;

/**
 * How an answer ended: `selesai` (a finish reason that means finished),
 * `terpotong` (the output allowance), `menolak` (a refusal), or `putus`:
 * the provider reported no proper end, for instance a stream closed
 * mid-answer with no finish reason. Only `selesai` is ever used or saved
 * as finished. An answer that carries no provider report at all (a fake
 * model in tests) is taken as finished.
 */
export function akhirJawaban(
  answer: Pick<Jawaban, "cut" | "meta">,
): "selesai" | "terpotong" | "menolak" | "putus" {
  if (answer.cut) return "terpotong";
  if (answer.meta?.stop === "refusal") return "menolak";
  if (
    answer.meta !== undefined &&
    "stop" in answer.meta &&
    !AKHIR_WAJAR.test(String(answer.meta.stop ?? ""))
  )
    return "putus";
  return "selesai";
}

// ---- 3. Limits, the rehearsal, estimates and the brake ---------------

/** The E5 engine's output allowances (`RECIPE_LIMITS`), but for the plan. */
const JATAH = {
  // The E5 plan had 10,000 and the E5 fix 16,000. Thinking over the
  // whole material is not capped and has never been measured for these
  // two calls, so both get room for it: a plan cut before its request
  // line, or pairs cut mid-JSON, would be lost.
  rencana: 24_000,
  lembar: RECIPE_LIMITS.sheetPartTokens.b1,
  koreksi: 24_000,
  penulis: RECIPE_LIMITS.writerTokens,
  penyunting: RECIPE_LIMITS.editorTokens,
} as const;
type Jenis = keyof typeof JATAH;

/**
 * What the paid calls of 5 to 8 December measured, and nothing kinder:
 *
 * - the investigator writes about 128 output tokens a second (thinking
 *   included): 19,927 tokens in 153 and 159 seconds on 8 December,
 *   18,289 in 145 and 26,746 in 213 on the M3 run;
 * - the writer is counted at 95 tokens a second, below every measured
 *   run (109 to 112), as the pessimistic figure;
 * - a call starts writing about 10 seconds after it is sent, plus the
 *   time to read what is not cached (the plan of 8 December, which wrote
 *   the whole cache, took 14 seconds in all).
 */
export const UKUR = {
  tokenPerDetik: { penyelidik: 128, penulis: 95, penyunting: 128 } as Record<
    Peran,
    number
  >,
  mulaiMs: 10_000,
  bacaTokenPerDetik: 8_000,
  /** Investigator and editor: output tokens (thinking included) for one
   * visible character, the higher of the two M3 calls (18,289 tokens for
   * the 17,000 characters of sections 1 to 7). */
  tokenPerKarakter: 1.07,
  /** Thinking a call does before its first word, whatever it writes. */
  pikirTetap: 3_000,
  /** Writer: 0.345 visible tokens a character (2.9 characters a token,
   * measured), times 1.7 for its reasoning (the M3 writer's two calls). */
  tokenPerKarakterPenulis: 0.6,
  /** Editor: the M3 editor wrote for 137 seconds, about 17,500 tokens,
   * for the whole report. */
  penyuntingSeluruh: 17_500,
} as const;

/** The rehearsal's limits. */
export const GLADI = {
  /** Expected output may fill at most this share of the allowance. */
  isi: 0.55,
  /** A call is expected to end within this. */
  harapMs: 150_000,
  /** An allowance written in full must end within the call's limit. */
  batasMs: FAKTA_CALL_MS,
  /** The provider keeps the cached material one hour from its last use;
   * a gap this long between two calls that read it is warned about. */
  tembolokMs: RECIPE_LIMITS.cacheWarmMs,
} as const;

const masuk = (p: Pick<Panggilan, "system" | "cached" | "user">) =>
  (p.system?.length ?? 0) + (p.cached?.length ?? 0) + p.user.length;
const prefix = (p: Pick<Panggilan, "system" | "cached">) =>
  p.cached ? (p.system?.length ?? 0) + p.cached.length : 0;

/** Characters a token, measured on this order's own calls: the
 * investigator 1.85 (the plan of 8 December wrote 243,872 cached
 * characters for USD 1.08 in all), the editor 1.75 and the writer 2.9
 * (AC-07). The brake's worst case reads 1.5 for all of them. */
const CHARS_PER_TOKEN: Record<Peran, number> = {
  penyelidik: 1.85,
  penulis: 2.9,
  penyunting: 1.75,
};

/** Time before the first output token: the start, and reading what is
 * not served from the cache. */
export function bacaMs(
  p: Pick<Panggilan, "peran" | "system" | "cached" | "user" | "cacheWarm">,
): number {
  const cached = p.cacheWarm ? prefix(p) : 0;
  const tokens = (masuk(p) - cached) / CHARS_PER_TOKEN[p.peran];
  return UKUR.mulaiMs + Math.ceil((tokens / UKUR.bacaTokenPerDetik) * 1000);
}

/**
 * The output allowance of a call: the E5 engine's own for that kind of
 * call, and never more than can be written inside the 240-second limit
 * after the input is read, at the measured speed.
 */
export function jatahKeluar(
  jenis: Jenis,
  p: Pick<Panggilan, "peran" | "system" | "cached" | "user" | "cacheWarm">,
): number {
  const ms = GLADI.batasMs - bacaMs(p);
  const fits =
    ms > 0 ? Math.floor((ms / 1000) * UKUR.tokenPerDetik[p.peran]) : 0;
  return Math.max(1, Math.min(JATAH[jenis], fits));
}

/** Expected output tokens of a call that writes `chars` visible
 * characters. Never cut down to an allowance. */
export function harapKeluar(peran: Peran, chars: number): number {
  return peran === "penulis"
    ? Math.round(chars * UKUR.tokenPerKarakterPenulis)
    : Math.round(UKUR.pikirTetap + chars * UKUR.tokenPerKarakter);
}

/** Does a call fit? The reasons it does not, in words; empty when it
 * does. `harap` is the expected output, whatever the allowance. */
export function tidakMuat(input: {
  langkah: string;
  peran: Peran;
  harap: number;
  maxTokens: number;
  bacaMs: number;
}): string[] {
  const speed = UKUR.tokenPerDetik[input.peran];
  const out: string[] = [];
  if (input.harap > input.maxTokens * GLADI.isi)
    out.push(
      `${input.langkah}: keluaran yang diharapkan ${input.harap} token melebihi ${Math.round(GLADI.isi * 100)}% dari batas ${input.maxTokens} token`,
    );
  const harapMs = input.bacaMs + (input.harap / speed) * 1000;
  if (harapMs > GLADI.harapMs)
    out.push(
      `${input.langkah}: diharapkan ${Math.round(harapMs / 1000)} detik, di atas ${GLADI.harapMs / 1000} detik`,
    );
  const penuhMs = input.bacaMs + (input.maxTokens / speed) * 1000;
  if (penuhMs > GLADI.batasMs)
    out.push(
      `${input.langkah}: batas ${input.maxTokens} token butuh ${Math.round(penuhMs / 1000)} detik, di atas batas waktu ${GLADI.batasMs / 1000} detik`,
    );
  return out;
}

/** The same verdict on an answer that was really paid for: one that was
 * cut, or filled more of its allowance than the rehearsal allows, would
 * not fit. */
export function tidakMuatNyata(row: {
  langkah: string;
  maxTokens: number;
  keluar: number;
  cut: boolean;
}): string[] {
  const out: string[] = [];
  if (row.cut)
    out.push(
      `${row.langkah}: jawaban terpotong pada batas ${row.maxTokens} token (tidak selesai)`,
    );
  if (row.keluar > row.maxTokens * GLADI.isi)
    out.push(
      `${row.langkah}: keluaran nyata ${row.keluar} token melebihi ${Math.round(GLADI.isi * 100)}% dari batas ${row.maxTokens} token`,
    );
  return out;
}

/** A cached text is written at twice the input price and read at a
 * twentieth of it (the bound reads it at a tenth, as the engine does). */
const CACHE = { tulis: 2, baca: 0.05, bacaBatas: 0.1 };

/** The estimated cost of a call that writes `keluar` output tokens. */
export function perkiraanUsd(p: Panggilan, keluar: number): number {
  const price = MODEL_PRICES[MODEL[p.peran]];
  const cpt = CHARS_PER_TOKEN[p.peran];
  const pre = prefix(p);
  const tokens =
    (masuk(p) - pre) / cpt +
    (pre / cpt) * (p.cacheWarm ? CACHE.baca : CACHE.tulis);
  return (tokens * price.inputPerM + keluar * price.outputPerM) / 1_000_000;
}

/** The worst case the brake checks: every output token allowed, the
 * input at 1.5 characters a token (`batasTerburuk`), a cold cache
 * written at twice the price. */
export function terburukUsd(p: Panggilan): number {
  const pre = prefix(p);
  const chars =
    masuk(p) -
    pre +
    Math.ceil(pre * (p.cacheWarm ? CACHE.bacaBatas : CACHE.tulis));
  return batasTerburuk(MODEL[p.peran], chars, p.maxTokens);
}

/** One row of the cost and time table. */
export type Baris = {
  langkah: string;
  peran: Peran;
  model: string;
  /** `rencana`: dry mode, nothing sent; `tersimpan`: a finished answer of
   * an earlier run on the same commit, read from disk; `dipanggil`;
   * `ditolak`: refused by the brake, nothing sent; `gagal`: a technical
   * failure. */
  status: "rencana" | "tersimpan" | "dipanggil" | "ditolak" | "gagal";
  coba: number;
  masuk: number;
  tembolok: number;
  maxTokens: number;
  /** Expected output tokens (never cut down to `maxTokens`). */
  harap: number;
  perkiraanUsd: number;
  terburukUsd: number;
  /** What this call costs in a whole fresh run from the start, where the
   * material's cache is written once, at the first cached call, whatever
   * answers are stored for this commit (`biayaSelesai`). The brake and
   * the remaining cost use `perkiraanUsd` and `terburukUsd`: a run that
   * reads stored answers writes the cache again at its first real call. */
  segar: { perkiraanUsd: number; terburukUsd: number };
  usd: number;
  /** Dry mode: the expected seconds; paid mode: the measured ones. */
  detik: number;
  /** Only called when something earlier asks for it. */
  bersyarat?: boolean;
  catatan?: string;
};

export type Mode =
  { jenis: "kering" } | { jenis: "bayar"; batasUsd: number; model: ModelResep };

export type Status =
  | "SIAP DIBACA"
  /** Ready, but no editor pair was applied: the founder reads the
   * writer's draft as it came. */
  | "SIAP DIBACA (TANPA PENYUNTING)"
  | "TERHENTI"
  | "GLADI";

export type HasilResep = {
  orderId: string;
  mode: Mode["jenis"];
  commit: string;
  /** How the run ended. Dry mode: GLADI (a rehearsal is never a report). */
  status: Status;
  /** Why it is not SIAP DIBACA; empty when it is. */
  alasan: string[];
  baris: Baris[];
  /** The rehearsal: why a call would not fit; empty when all fit. */
  gladi: string[];
  peringatan: string[];
  dipakaiUsd: number;
  priorUsd: number;
  capUsd: number;
  ukuran: {
    paket: number;
    tabel: number;
    berkas: number;
    halaman: number;
    sistem: number;
  };
  /** Every prompt as sent (dry mode: with stand-in texts). */
  prompts: Array<{ langkah: string; teks: string }>;
  rencana: string | null;
  lembar: string | null;
  koreksi: {
    tanda: number;
    diterapkan: number;
    gagal: string[];
    /** False: the correction call failed and the sheet went on as it was. */
    jalan: boolean;
  } | null;
  draf: string | null;
  pasangan: { diterapkan: number; longgar: number; gagal: string[] } | null;
  /** Whether the editor finished both halves. A report can be assembled
   * without it, and then says so. */
  penyunting: "selesai" | "separuh" | "tidak jalan" | null;
  laporan: {
    title: string;
    markdown: string;
    catatanRakit: string[];
    /** Code added the closing line of section 1 (`tutupTigaHal`). */
    tutupDitambah: boolean;
    /** The length of the writer's own box text the assembly took out
     * (`belumSiap` holds one longer than code's box). */
    kotakDibuang: number;
    /** The section of each box heading the writer left inside one; the
     * assembly took out the heading only (`belumSiap` holds them). */
    kotakDiBagian: string[];
  } | null;
  /** The mock-up's answer and who picked it. */
  gambar: Gambar | null;
  cek: HasilCek | null;
};

/** Stand-in texts of dry mode, of the expected size (never a report). */
const pengganti = (label: string, chars: number) =>
  `(${label}: pengganti mode kering, kira-kira ${chars} karakter) `.padEnd(
    chars,
    "·",
  );

export function bukuBelanjaResep(orderId: string): string {
  return resolve(join(FIXTURES, orderId, "resep-emas", "belanja.jsonl"));
}

/** Where the answers of one commit are kept, so the same commit can go
 * on from its finished calls. */
export function folderJawaban(orderId: string, commit: string): string {
  return resolve(
    join(
      FIXTURES,
      orderId,
      "resep-emas",
      "jawaban",
      commit.replace(/[^0-9a-zA-Z]/g, "").slice(0, 40) || "tanpa-commit",
    ),
  );
}

type Simpanan = {
  langkah: string;
  kunci: string;
  coba: number;
  text: string;
  cut: boolean;
  costUsd: number;
  ms: number;
  maxTokens: number;
  meta?: Record<string, unknown>;
  /** A call that threw: what it said, and whether it could have been
   * billed. Counted as a technical failure of that step. */
  gagal?: string;
  at: string;
};

export async function jalankanResep(input: {
  kasus: KasusEkspor;
  mode: Mode;
  /** The git commit of the code that runs (the summary records it, and
   * saved answers are kept per commit). */
  commit: string;
  /** The order's spend book; default `bukuBelanjaResep(orderId)`. */
  bukuBelanja?: string;
  /** Where answers are saved and read back; default
   * `folderJawaban(orderId, commit)`. */
  folderJawaban?: string;
  /** Steps that already failed twice technically on this commit and may
   * be tried again (`--ulang-teknis`). Without it such a step stops the
   * run: "once per call" holds across restarts. */
  ulangTeknis?: string[];
  /** The ceiling the cap is held to; default `MAX_USD`. The command
   * never passes it. Tests with fake models pass a higher one, so they
   * do not depend on the cap the founder sets. */
  plafonUsd?: number;
  /** The pause before the single retry (tests pass a no-op). */
  jeda?: (ms: number) => Promise<void>;
  now?: () => number;
}): Promise<HasilResep> {
  const { kasus, mode } = input;
  const buku = input.bukuBelanja ?? bukuBelanjaResep(kasus.orderId);
  const simpan =
    input.folderJawaban ?? folderJawaban(kasus.orderId, input.commit);
  // A cap that is not a number would switch the brake off.
  if (
    mode.jenis === "bayar" &&
    !(Number.isFinite(mode.batasUsd) && mode.batasUsd > 0)
  )
    throw new Error(
      `Batas USD tidak sah: ${String(mode.batasUsd)}. Tidak ada yang dijalankan.`,
    );
  const plafon = input.plafonUsd ?? MAX_USD;
  const capUsd =
    mode.jenis === "bayar" ? Math.min(mode.batasUsd, plafon) : plafon;
  let priorUsd = belanjaSebelumnya(buku);
  const kunci = `${buku}.lock`;
  let peringatanKunci: string | null = null;
  if (mode.jenis === "bayar") {
    // The rehearsal first, on this very state (answers already saved for
    // this commit are read, and cost nothing): no call is made while a
    // call would not fit, or while the brake would refuse a later call
    // when every earlier one costs what it is expected to.
    const periksa = async (prior: number) => {
      const plan = await jalan(
        { ...input, mode: { jenis: "kering" } },
        buku,
        simpan,
        prior,
        capUsd,
      );
      if (plan.gladi.length)
        throw new Error(
          `Tidak dijalankan: gladi gagal. ${plan.gladi.join("; ")}. Tidak ada panggilan yang dibuat.`,
        );
      const perlu = batasMinimum(plan);
      if (perlu.bersih > capUsd)
        throw new Error(
          `Tidak dijalankan: menurut perkiraan, rem akan menolak langkah ${perlu.langkah} (jalan bersih butuh rem paling sedikit USD ${perlu.bersih.toFixed(2)}; batas sekarang USD ${capUsd.toFixed(2)}). Tidak ada panggilan yang dibuat.`,
        );
    };
    await periksa(priorUsd);
    peringatanKunci = ambilKunci(kunci);
    // The book is read again under the lock, and the run decides on that:
    // a paid run that ended between the first read and the lock has
    // spent (and saved its answers), and the first read missed it.
    try {
      const sesudah = belanjaSebelumnya(buku);
      if (sesudah !== priorUsd) {
        priorUsd = sesudah;
        await periksa(priorUsd);
      }
    } catch (e) {
      rmSync(kunci, { force: true });
      throw e;
    }
  }
  try {
    const h = await jalan(input, buku, simpan, priorUsd, capUsd);
    if (peringatanKunci) h.peringatan.unshift(peringatanKunci);
    return h;
  } finally {
    if (mode.jenis === "bayar") rmSync(kunci, { force: true });
  }
}

// ---- The smoke call (`--asap`) ----------------------------------------

/** The most the smoke call may cost. Fixed in code; no flag raises it. */
export const ASAP_MAX_USD = 0.1;
/** The sheet the smoke call writes from: the investigator's sheet of 5
 * December for the AC-07 order (in Git), never anything of a judged run. */
export const ASAP_LEMBAR =
  "experiments/laporan-konsultan/m5-nirmala-selesai/hasil/lembar-temuan.md";
export const ASAP_ORDER = "70bd8f53feca367a204fbf4fa5c35ef9";

export type HasilAsap = {
  orderId: string;
  folder: string;
  commit: string;
  status: "SELESAI" | "GAGAL" | "DITOLAK";
  alasan: string;
  prompt: string;
  maxTokens: number;
  terburukUsd: number;
  usd: number;
  ms: number;
  akhir: ReturnType<typeof akhirJawaban> | null;
  meta: Record<string, unknown> | null;
  text: string;
  /** Table markers in the answer as written, and after code tidies them. */
  penanda: { mentah: string[]; dirapikan: string[] };
};

/** The smoke call's own folder: never the judged run's answers folder,
 * spend book or output folder, so nothing of it is ever read back. */
export function folderAsap(orderId: string): string {
  return resolve(join(FIXTURES, orderId, "resep-emas-asap"));
}

/**
 * A tiny paid smoke call, NOT part of the judged run: the writer's first
 * call (`naskah-1`), once, from the sheet of 5 December, as the judged
 * run would build it. It exercises the real GLM stream, the table
 * markers and the cost accounting. No retry. Refused before sending when
 * its worst case passes `ASAP_MAX_USD`. Its answer and its spend go to
 * `folderAsap`, apart from everything the judged run reads.
 */
export async function jalankanAsap(input: {
  kasus: KasusEkspor;
  lembar: string;
  penulis: ModelResep["penulis"];
  commit: string;
  /** Default `folderAsap(orderId)`. */
  folder?: string;
}): Promise<HasilAsap> {
  const b = BAGIAN_NASKAH[0];
  const sized = {
    langkah: `asap-${b.langkah}`,
    peran: "penulis" as const,
    user: `${dasarPenulis(lembarUntukPenulis(input.lembar))}\n\n=== TUGAS ===\n${tugasPenulis(b.tugas, "")}`,
  };
  const call: Panggilan = {
    ...sized,
    timeoutMs: FAKTA_CALL_MS,
    maxTokens: jatahKeluar("penulis", sized),
  };
  const worst = terburukUsd(call);
  const h: HasilAsap = {
    orderId: input.kasus.orderId,
    folder: input.folder ?? folderAsap(input.kasus.orderId),
    commit: input.commit,
    status: "DITOLAK",
    alasan: "",
    prompt: call.user,
    maxTokens: call.maxTokens,
    terburukUsd: worst,
    usd: 0,
    ms: 0,
    akhir: null,
    meta: null,
    text: "",
    penanda: { mentah: [], dirapikan: [] },
  };
  if (worst > ASAP_MAX_USD) {
    h.alasan = `biaya terburuk USD ${worst.toFixed(4)} melewati batas uji asap USD ${ASAP_MAX_USD.toFixed(2)}; tidak ada yang dikirim`;
    return h;
  }
  const buku = join(h.folder, "belanja.jsonl");
  mkdirSync(dirname(buku), { recursive: true });
  const id = `${new Date().toISOString()}#asap`;
  appendFileSync(
    buku,
    `${JSON.stringify({ id, status: "kirim", langkah: call.langkah, usd: worst, at: new Date().toISOString() })}\n`,
  );
  const started = Date.now();
  try {
    const a = await input.penulis(call);
    h.ms = a.ms ?? Date.now() - started;
    h.usd = biayaDicatat(a.costUsd, worst);
    h.akhir = akhirJawaban(a);
    h.meta = a.meta ?? null;
    h.text = a.text;
    h.status = h.akhir === "selesai" ? "SELESAI" : "GAGAL";
    h.alasan =
      h.akhir === "selesai" ? "" : `jawaban tidak selesai (${h.akhir})`;
  } catch (e) {
    const g = jenisGagal(e);
    h.ms = Date.now() - started;
    h.usd = g.gratis ? 0 : worst;
    h.status = "GAGAL";
    h.alasan = g.teks;
  }
  appendFileSync(
    buku,
    `${JSON.stringify({ id, status: "selesai", usd: h.usd, at: new Date().toISOString() })}\n`,
  );
  const markers = (t: string) =>
    t.match(/\[{1,2}\s*(?:tabel|table)\s*[: ][^\]\n]*\]{1,2}/giu) ?? [];
  h.penanda = {
    mentah: markers(h.text),
    dirapikan: markers(rapikanPenanda(h.text)),
  };
  return h;
}

/** Writes the smoke call's outputs to `folderAsap/<time>/`. */
export function tulisKeluaranAsap(h: HasilAsap, at = new Date()): string {
  const out = join(h.folder, at.toISOString().replace(/[:.]/g, "-"));
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "prompt.txt"), h.prompt);
  writeFileSync(join(out, "jawaban.md"), h.text);
  writeFileSync(
    join(out, "ringkasan.md"),
    [
      `# Uji asap penulis: pesanan ${h.orderId}`,
      "",
      "**BUKAN bagian dari jalan yang dinilai.** Satu panggilan penulis (naskah-1) dari lembar 5 Desember, untuk menguji aliran GLM, penanda tabel, dan hitungan biaya. Jawabannya tidak pernah dibaca jalan resep.",
      "",
      `- Status: **${h.status}**${h.alasan ? ` (${h.alasan})` : ""}`,
      `- Commit kode: ${h.commit}`,
      `- Akhir jawaban: ${h.akhir ?? "-"}; laporan penyedia: ${JSON.stringify(h.meta)}`,
      `- Batas keluar: ${h.maxTokens} token. Biaya terburuk USD ${h.terburukUsd.toFixed(4)} (batas uji asap USD ${ASAP_MAX_USD.toFixed(2)}). Biaya nyata USD ${h.usd.toFixed(4)}.`,
      `- Lama: ${(h.ms / 1000).toFixed(1)} detik. Panjang jawaban: ${h.text.length} karakter.`,
      `- Penanda tabel seperti ditulis: ${h.penanda.mentah.length ? h.penanda.mentah.join(", ") : "tidak ada"}. Sesudah dirapikan kode: ${h.penanda.dirapikan.length ? h.penanda.dirapikan.join(", ") : "tidak ada"}.`,
      "",
    ].join("\n"),
  );
  return out;
}

/** The longest a paid run can take: every call tried twice at its time
 * limit, with the pause between. A lock older than this is dead. */
export const KUNCI_MATI_MS = 3 * 60 * 60 * 1000;

/**
 * Takes the order's lock. A lock left by a process that no longer runs,
 * or older than the longest possible run, is cleared with a notice (the
 * returned text); a live one refuses the run.
 */
export function ambilKunci(kunci: string): string | null {
  mkdirSync(dirname(kunci), { recursive: true });
  const tulis = () =>
    writeFileSync(kunci, `${process.pid} ${new Date().toISOString()}\n`, {
      flag: "wx",
    });
  try {
    tulis();
    return null;
  } catch {
    const [pid, at] = readFileSync(kunci, "utf8").trim().split(/\s+/);
    let hidup = false;
    try {
      process.kill(Number(pid), 0);
      hidup = Number.isInteger(Number(pid)) && Number(pid) > 0;
    } catch (e) {
      // EPERM: the process exists but is not ours.
      hidup = (e as NodeJS.ErrnoException).code === "EPERM";
    }
    const umur = Date.now() - Date.parse(at ?? "");
    const tua = !Number.isFinite(umur) || umur > KUNCI_MATI_MS;
    if (hidup && !tua)
      throw new Error(
        `Jalan bayar lain untuk pesanan ini sedang berjalan (proses ${pid}, kunci ${kunci}). Tidak ada yang dijalankan.`,
      );
    rmSync(kunci, { force: true });
    tulis();
    return `kunci lama dibersihkan (${kunci}): ${hidup ? `lebih tua dari ${KUNCI_MATI_MS / 3_600_000} jam` : `proses ${pid} sudah tidak berjalan`}`;
  }
}

/** Paid mode and the smoke call run only on code the command proved to be
 * one commit: `CLINIC_RESEP_KOTOR` exactly "0" (the command sets it from
 * `git status`). Anything else, a spec run without the command included,
 * is refused: the answers would be saved under a commit they may not
 * belong to. */
export function kodeBersih(kotor: string | undefined): boolean {
  return kotor === "0";
}

/** The cost booked for a call that came back: what the provider reported,
 * or the call's worst case when that is not a finite number of at least
 * zero (a NaN on the book would switch the brake off, since NaN > cap is
 * never true). */
export function biayaDicatat(costUsd: unknown, terburukUsd: number): number {
  return typeof costUsd === "number" && Number.isFinite(costUsd) && costUsd >= 0
    ? costUsd
    : terburukUsd;
}

/** Failures that cannot have been billed: the request was refused before
 * any model ran (a missing or wrong key, a rate limit, an overloaded
 * provider), or never reached the provider. Anything else that threw
 * after sending (the 240-second abort, a dropped stream, another 5xx)
 * may have been billed. `tunggu`: worth a pause before the retry. */
export function jenisGagal(e: unknown): {
  gratis: boolean;
  tunggu: boolean;
  teks: string;
} {
  const err = e as {
    name?: string;
    message?: string;
    status?: number;
    code?: string;
    cause?: { code?: string };
  } | null;
  const teks = `${err?.name ?? "Error"}: ${err?.message ?? String(e)}`.slice(
    0,
    200,
  );
  const status =
    typeof err?.status === "number"
      ? err.status
      : Number(/\banswered (\d{3})\b/.exec(err?.message ?? "")?.[1]);
  const code = err?.code ?? err?.cause?.code ?? "";
  if (/is not configured|API key|api[_-]?key/i.test(err?.message ?? ""))
    return { gratis: true, tunggu: false, teks };
  if (Number.isFinite(status)) {
    if (status === 429 || status === 529 || status === 503)
      return { gratis: true, tunggu: true, teks };
    if (status >= 400 && status < 500 && status !== 408)
      return { gratis: true, tunggu: false, teks };
    return { gratis: false, tunggu: true, teks };
  }
  if (/^(ECONNREFUSED|ENOTFOUND|EAI_AGAIN)$/.test(code))
    return { gratis: true, tunggu: true, teks };
  if (/overloaded/i.test(err?.message ?? ""))
    return { gratis: true, tunggu: true, teks };
  return { gratis: false, tunggu: false, teks };
}

/** The pause before the single retry of a rate-limited or overloaded
 * call. */
export const JEDA_ULANG_MS = 25_000;

async function jalan(
  input: Parameters<typeof jalankanResep>[0],
  buku: string,
  simpan: string,
  priorUsd: number,
  capUsd: number,
): Promise<HasilResep> {
  const { kasus, mode } = input;
  const now = input.now ?? (() => Date.now());
  const bahan = bahanPenyelidik(kasus);
  const h: HasilResep = {
    orderId: kasus.orderId,
    mode: mode.jenis,
    commit: input.commit,
    status: mode.jenis === "kering" ? "GLADI" : "TERHENTI",
    alasan: [],
    baris: [],
    gladi: [],
    peringatan: [],
    dipakaiUsd: 0,
    priorUsd,
    capUsd,
    ukuran: { ...bahan.ukuran, sistem: SISTEM_PENYELIDIK.length },
    prompts: [],
    rencana: null,
    lembar: null,
    koreksi: null,
    draf: null,
    pasangan: null,
    penyunting: null,
    laporan: null,
    cek: null,
    gambar: null,
  };
  const berhenti = (why: string) => {
    h.alasan.push(why);
    return h;
  };
  let cacheAt: number | null = null;
  /** Dry mode: the clock of the rehearsal, for the cache gap. */
  let gladiMs = 0;
  let cacheGladi: number | null = null;
  /** A cached call came earlier in this run, stored or not: in a fresh
   * run that call would have written the cache (`Baris.segar`). */
  let tembolokSegar = false;
  let seq = 0;

  // Finished answers of this commit, by step and request fingerprint.
  const tersimpan = new Map<string, Simpanan>();
  /** Technical failures of a request on this commit, in earlier runs. */
  const gagalLalu = new Map<string, number>();
  if (existsSync(simpan))
    for (const file of readdirSync(simpan).sort()) {
      if (!file.endsWith(".json")) continue;
      const s = JSON.parse(
        readFileSync(join(simpan, file), "utf8"),
      ) as Simpanan;
      const key = `${s.langkah}#${s.kunci}`;
      if (!s.cut) tersimpan.set(key, s);
      else gagalLalu.set(key, (gagalLalu.get(key) ?? 0) + 1);
    }
  const jeda =
    input.jeda ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const tulisJawaban = (s: Simpanan) => {
    mkdirSync(simpan, { recursive: true });
    const n = readdirSync(simpan).filter((f) => f.endsWith(".json")).length + 1;
    writeFileSync(
      join(
        simpan,
        `${String(n).padStart(2, "0")}-${s.langkah}-coba-${s.coba}${s.gagal ? "-GAGAL" : s.cut ? "-TERPOTONG" : ""}.json`,
      ),
      `${JSON.stringify(s, null, 2)}\n`,
    );
  };

  /**
   * One call. A finished answer of this commit for the very same request
   * is read from disk. Otherwise dry mode lists the call and answers
   * with the stand-in; paid mode checks the brake, sends it, saves the
   * answer at once, and tries once more after a technical failure (it
   * threw, was cut, or `sah` cannot read it). Null: the run must stop.
   */
  const panggil = async (
    p: Omit<Panggilan, "cacheWarm" | "timeoutMs" | "maxTokens">,
    jenis: Jenis,
    harap: number,
    standIn: string,
    opts: { sah?: (text: string) => boolean; bersyarat?: boolean } = {},
  ): Promise<string | null> => {
    let boleh = MAX_COBA;
    let sudah = 0;
    for (let coba = 1; coba <= boleh; coba++) {
      const warm =
        !!p.cached &&
        (mode.jenis === "kering"
          ? cacheGladi !== null
          : cacheAt !== null && now() - cacheAt < RECIPE_LIMITS.cacheWarmMs);
      const sized = { ...p, cacheWarm: warm };
      const call: Panggilan = {
        ...sized,
        timeoutMs: FAKTA_CALL_MS,
        maxTokens: jatahKeluar(jenis, sized),
      };
      const size = masuk(call);
      const read = bacaMs(call);
      const segarCall = { ...call, cacheWarm: !!p.cached && tembolokSegar };
      if (p.cached) tembolokSegar = true;
      const row: Baris = {
        langkah: p.langkah,
        peran: p.peran,
        model: MODEL[p.peran],
        status: "rencana",
        coba,
        masuk: size,
        tembolok: prefix(call),
        maxTokens: call.maxTokens,
        harap,
        perkiraanUsd: perkiraanUsd(call, harap),
        terburukUsd: terburukUsd(call),
        segar: {
          perkiraanUsd: perkiraanUsd(segarCall, harap),
          terburukUsd: terburukUsd(segarCall),
        },
        usd: 0,
        detik: Math.round(
          (read + (harap / UKUR.tokenPerDetik[p.peran]) * 1000) / 1000,
        ),
        ...(opts.bersyarat ? { bersyarat: true } : {}),
      };
      const sidik = (
        await sha256Hex(
          `${call.system ?? ""}\u0000${call.cached ?? ""}\u0000${call.user}`,
        )
      ).slice(0, 16);
      h.prompts.push({
        langkah: coba > 1 ? `${p.langkah}-coba-${coba}` : p.langkah,
        teks: `=== SYSTEM ===\n${call.system ?? "(tidak ada)"}\n\n=== BAHAN (tembolok) ===\n${call.cached ?? "(tidak ada)"}\n\n=== USER ===\n${call.user}`,
      });
      const saved = tersimpan.get(`${p.langkah}#${sidik}`);
      if (coba === 1 && !saved) {
        // "Once per call" holds across restarts: tries this request
        // already used on this commit are not given back silently.
        sudah = gagalLalu.get(`${p.langkah}#${sidik}`) ?? 0;
        if (sudah && input.ulangTeknis?.includes(p.langkah)) {
          h.peringatan.push(
            `${p.langkah}: sudah gagal teknis ${sudah} kali pada commit ini; dicoba lagi karena --ulang-teknis ${p.langkah}`,
          );
          sudah = 0;
        }
        boleh = MAX_COBA - sudah;
        if (boleh <= 0 && mode.jenis === "bayar") {
          h.alasan.push(
            `${p.langkah}: sudah gagal teknis ${sudah} kali pada commit ini. Untuk mencobanya lagi, jalankan dengan --ulang-teknis ${p.langkah}`,
          );
          return null;
        }
        if (boleh <= 0) {
          boleh = 1;
          row.catatan = `sudah gagal teknis ${sudah} kali pada commit ini: mode bayar berhenti di sini tanpa --ulang-teknis ${p.langkah}`;
        }
      }
      if (saved && (!opts.sah || opts.sah(saved.text))) {
        row.status = "tersimpan";
        row.catatan = `jawaban tersimpan commit ini dipakai (aslinya USD ${saved.costUsd.toFixed(4)}, ${(saved.ms / 1000).toFixed(1)} dtk)`;
        row.detik = 0;
        h.baris.push(row);
        return saved.text;
      }
      if (mode.jenis === "kering") {
        h.gladi.push(
          ...tidakMuat({
            langkah: p.langkah,
            peran: p.peran,
            harap,
            maxTokens: call.maxTokens,
            bacaMs: read,
          }),
        );
        if (p.cached) {
          if (cacheGladi !== null && gladiMs - cacheGladi > GLADI.tembolokMs)
            h.peringatan.push(
              `${p.langkah}: jarak dari pemakaian tembolok sebelumnya diperkirakan ${Math.round((gladiMs - cacheGladi) / 60_000)} menit, bisa melewati umur tembolok; panggilan ini akan menulis tembolok lagi`,
            );
          cacheGladi = gladiMs + row.detik * 1000;
        }
        gladiMs += row.detik * 1000;
        h.baris.push(row);
        return standIn;
      }
      // The brake, before anything is sent.
      if (priorUsd + h.dipakaiUsd + row.terburukUsd > capUsd) {
        row.status = "ditolak";
        row.catatan = `biaya terburuk USD ${row.terburukUsd.toFixed(4)} + terpakai USD ${(priorUsd + h.dipakaiUsd).toFixed(4)} melewati batas USD ${capUsd.toFixed(2)}`;
        h.baris.push(row);
        h.alasan.push(`rem: ${p.langkah} ditolak (${row.catatan})`);
        return null;
      }
      seq += 1;
      const id = `${new Date().toISOString()}#${seq}#${p.langkah}`;
      const tulis = (b: Record<string, unknown>) => {
        mkdirSync(dirname(buku), { recursive: true });
        appendFileSync(buku, `${JSON.stringify(b)}\n`);
      };
      // On the order's spend book BEFORE it is sent, at its worst case.
      tulis({
        id,
        status: "kirim",
        langkah: p.langkah,
        usd: row.terburukUsd,
        at: new Date().toISOString(),
      });
      const started = now();
      let answer: Jawaban | null = null;
      let gagal: ReturnType<typeof jenisGagal> | null = null;
      try {
        answer = await mode.model[p.peran](call);
      } catch (e) {
        gagal = jenisGagal(e);
      }
      const ms = answer?.ms ?? now() - started;
      row.detik = Math.round(ms / 100) / 10;
      const at = new Date().toISOString();
      if (!answer) {
        const g = gagal!;
        if (g.gratis) {
          // Refused before any model ran: nothing was billed, so
          // nothing is booked.
          tulis({ id, status: "selesai", usd: 0, at });
          row.usd = 0;
          row.catatan = `gagal sebelum ada yang ditagih (USD 0): ${g.teks}`;
        } else {
          // Sent, and no usage came back: the worst case counts as spent
          // (the book keeps the call unsettled, so later runs count it
          // the same way). The adapter gives no partial text.
          h.dipakaiUsd += row.terburukUsd;
          row.usd = row.terburukUsd;
          row.catatan = `gangguan teknis sesudah terkirim (biaya dianggap batas terburuk; teks sebagian, kalau ada, hilang): ${g.teks}`;
        }
        row.status = "gagal";
        h.baris.push(row);
        tulisJawaban({
          langkah: p.langkah,
          kunci: sidik,
          coba: sudah + coba,
          text: "",
          cut: true,
          costUsd: row.usd,
          ms,
          maxTokens: call.maxTokens,
          gagal: g.teks,
          at,
        });
        if (coba < boleh && g.tunggu) await jeda(JEDA_ULANG_MS);
      } else {
        const usd = biayaDicatat(answer.costUsd, row.terburukUsd);
        h.dipakaiUsd += usd;
        tulis({ id, status: "selesai", usd, at });
        // A refusal is not an answer, nor is a stream that closed with
        // no finish reason: their partial text never enters the sheet or
        // the report, and is never read back as finished.
        const akhir = akhirJawaban(answer);
        const menolak = akhir === "menolak";
        const putus = akhir === "putus";
        const unreadable =
          akhir === "selesai" && !!opts.sah && !opts.sah(answer.text);
        const buruk = akhir !== "selesai" || unreadable;
        // Saved at once, cut or not, with what the provider reported.
        tulisJawaban({
          langkah: p.langkah,
          kunci: sidik,
          coba: sudah + coba,
          text: answer.text,
          cut: buruk,
          costUsd: usd,
          ms,
          maxTokens: call.maxTokens,
          ...(answer.meta ? { meta: answer.meta } : {}),
          at,
        });
        if (p.cached) cacheAt = now();
        row.usd = usd;
        row.status = buruk ? "gagal" : "dipanggil";
        if (usd !== answer.costUsd)
          h.peringatan.push(
            `${p.langkah}: penyedia melaporkan biaya ${String(answer.costUsd)}, bukan angka yang sah; dicatat biaya terburuk USD ${usd.toFixed(4)}`,
          );
        if (answer.cut)
          row.catatan = `jawaban terpotong pada batas keluaran (teks ${answer.text.length} karakter tersimpan)`;
        else if (menolak) row.catatan = "model menolak menjawab (refusal)";
        else if (putus)
          row.catatan = `aliran jawaban berakhir tanpa tanda selesai (teks ${answer.text.length} karakter tersimpan, tidak dipakai)`;
        else if (unreadable) row.catatan = "jawaban tidak terbaca";
        if (ms > GLADI.harapMs)
          row.catatan = `${row.catatan ? `${row.catatan}; ` : ""}lebih dari ${GLADI.harapMs / 1000} detik`;
        h.baris.push(row);
        if (row.status === "dipanggil") return answer.text;
      }
      if (coba === boleh) {
        h.alasan.push(
          `${p.langkah}: gangguan teknis ${sudah + coba} kali (${row.catatan})`,
        );
        return null;
      }
    }
    return null;
  };

  // The investigator: the plan, then only what needs judgment.
  const opus = (langkah: string, user: string) => ({
    langkah,
    peran: "penyelidik" as const,
    system: SISTEM_PENYELIDIK,
    cached: bahan.cached,
    user,
  });
  const plan = await panggil(
    opus("rencana", PROMPT_RENCANA),
    "rencana",
    harapKeluar("penyelidik", 2_600),
    // The rehearsal sizes the run for the most findings a plan may hold.
    `${pengganti("rencana", 2_300)}\nKerangka temuan: ${Array.from({ length: MAKS_TEMUAN }, (_, i) => `Temuan ${i + 1}`).join(", ")}\nMINTA: (pengganti)`,
    { sah: rencanaSah },
  );
  if (plan === null) return h;
  h.rencana = plan;
  if (temuanDiRencana(plan) > MAKS_TEMUAN)
    h.peringatan.push(
      `rencana memuat ${temuanDiRencana(plan)} temuan; yang ditulis hanya Temuan 1 sampai Temuan ${MAKS_TEMUAN}`,
    );
  const diminta =
    mode.jenis === "kering" && !/MINTA:\s*[CGH]-/.test(plan)
      ? pengganti("teks utuh yang diminta", 24_000)
      : teksDiminta(plan, bahan.pack.full);
  const parts: string[] = [];
  for (const b of bagianLembar(plan)) {
    const user = promptLembar({
      plan,
      diminta: b.teksUtuh ? diminta : null,
      sebelumnya: parts,
      tugas: b.tugas,
    });
    const answer = await panggil(
      opus(b.langkah, user),
      "lembar",
      harapKeluar("penyelidik", b.kira),
      b.langkah === "cerita"
        ? `Judul laporan: ${pengganti("judul", 120)}\n\n## 2. Cerita utama\n\n${pengganti(b.langkah, b.kira)}`
        : pengganti(b.langkah, b.kira),
    );
    if (answer === null) return h;
    parts.push(answer.trim());
  }
  h.gambar = pilihanGambar(kasus, parts);
  let lembar = susunLembar(kasus, parts, h.gambar);

  // Code checks the sheet's counts; flags go back once.
  const tandaLembar = cekFakta({
    laporan: sheetForWriter(lembar),
    kasus: kasusUntukCek(kasus),
  }).tanda.filter((t) => t.jenis.startsWith("hitungan"));
  if (tandaLembar.length || mode.jenis === "kering") {
    const bagian = parts.join("\n\n");
    const alasanKoreksi = h.alasan.length;
    const answer = await panggil(
      opus("koreksi-lembar", promptKoreksi({ bagian, tanda: tandaLembar })),
      "koreksi",
      harapKeluar("penyelidik", 2_000),
      '{"ganti":[]}',
      { sah: (t) => bacaPasangan(t) !== null, bersyarat: true },
    );
    if (answer === null) {
      // A step that only flags must not end the run: the sheet as the
      // investigator wrote it goes on, and the summary says so.
      if (mode.jenis === "kering") return h;
      h.koreksi = {
        tanda: tandaLembar.length,
        diterapkan: 0,
        gagal: [],
        jalan: false,
      };
      h.peringatan.push(
        `KOREKSI LEMBAR TIDAK JALAN: ${h.alasan.splice(alasanKoreksi).join("; ")}. Lembar asli dipakai; ${tandaLembar.length} tanda hitungan pemeriksa kode tetap ada di lembar.`,
      );
    } else {
      const fixed = terapkanPasangan(lembar, bacaPasangan(answer) ?? []);
      // A pair that touched a table marker leaves it as code knows it.
      lembar = rapikanPenanda(fixed.text);
      h.koreksi = {
        tanda: tandaLembar.length,
        diterapkan: fixed.diterapkan,
        gagal: fixed.gagal,
        jalan: true,
      };
    }
    if (mode.jenis === "kering")
      h.baris[h.baris.length - 1].catatan =
        "hanya dipanggil bila pemeriksa kode menandai hitungan di lembar";
  }
  h.lembar = lembar;
  const writerSheet = lembarUntukPenulis(lembar);

  // The writer: small calls, one draft.
  const base = dasarPenulis(writerSheet);
  const tulisan: string[] = [];
  for (const b of BAGIAN_NASKAH) {
    const answer = await panggil(
      {
        langkah: b.langkah,
        peran: "penulis",
        user: `${base}\n\n=== TUGAS ===\n${tugasPenulis(b.tugas, tulisan.join("\n\n"))}`,
      },
      "penulis",
      harapKeluar("penulis", b.kira),
      pengganti(b.langkah, b.kira),
    );
    if (answer === null) return h;
    if (!/^\s*\(tidak ada temuan lagi\)\s*$/i.test(answer))
      tulisan.push(answer.trim());
  }
  // Each part's footnotes are bound in that part before the parts are
  // joined (Astra, PR #280 finding 2).
  const kakiNaskah = satukanKakiBagian(tulisan);
  h.draf = `${kakiNaskah.teks}\n`;

  // The editor, one half at a time. An answer that cannot be read as
  // pairs is a technical failure of that call (the same single retry).
  const nyata = paruhDraf(h.draf);
  const halves =
    mode.jenis === "kering" && nyata.length === 1
      ? [h.draf.slice(0, h.draf.length / 2), h.draf.slice(h.draf.length / 2)]
      : nyata;
  let finalText = h.draf;
  const pasangan = { diterapkan: 0, longgar: 0, gagal: [] as string[] };
  h.penyunting = "selesai";
  for (let i = 0; i < halves.length; i++) {
    const alasanSebelum = h.alasan.length;
    const answer = await panggil(
      {
        langkah: `sunting-${i + 1}`,
        peran: "penyunting",
        system: SISTEM_PENYUNTING,
        user: promptPenyunting({
          writerSheet,
          draft: h.draf,
          bagian: halves[i],
          ke: i + 1,
          dari: halves.length,
          hasDecision: !!kasus.intake.answers?.decision,
        }),
      },
      "penyunting",
      Math.round(UKUR.pikirTetap + UKUR.penyuntingSeluruh / halves.length),
      '{"ganti":[]}',
      { sah: (t) => bacaPasangan(t) !== null },
    );
    if (answer === null) {
      // The draft is whole: a report is still assembled, with the pairs
      // that did apply, and the summary says the editor did not finish.
      if (mode.jenis === "kering") return h;
      h.penyunting = i === 0 ? "tidak jalan" : "separuh";
      h.peringatan.push(
        `PENYUNTING ${h.penyunting === "separuh" ? "HANYA SEPARUH" : "TIDAK JALAN"}: ${h.alasan.splice(alasanSebelum).join("; ")}. Laporan dirakit dari naskah${h.penyunting === "separuh" ? " dengan suntingan paruh pertama saja" : " tanpa suntingan"}.`,
      );
      break;
    }
    const applied = terapkanPasangan(finalText, bacaPasangan(answer) ?? []);
    finalText = applied.text;
    pasangan.diterapkan += applied.diterapkan;
    pasangan.longgar += applied.longgar;
    pasangan.gagal.push(...applied.gagal);
  }
  h.pasangan = pasangan;
  if (mode.jenis === "kering") return h;

  // Assembly by code, the checker apart, then the verdict.
  h.laporan = rakitLaporan(kasus, finalText, h.gambar?.id ?? null);
  h.laporan.catatanRakit.unshift(...kakiNaskah.catatan);
  // The appendix is the raw answers: the checker reads the prose before
  // it (line numbers stay the report's). It skips code's own box itself.
  const lampiran = h.laporan.markdown.indexOf(`\n${JUDUL_LAMPIRAN}`);
  h.cek = cekFakta({
    laporan:
      lampiran >= 0
        ? h.laporan.markdown.slice(0, lampiran)
        : h.laporan.markdown,
    kasus: kasusUntukCek(kasus),
  });
  const kurang = belumSiap(kasus, h.laporan.markdown, h.laporan);
  if (kurang.length)
    return berhenti(`laporan belum lengkap: ${kurang.join("; ")}`);
  h.status =
    (h.pasangan?.diterapkan ?? 0) > 0
      ? "SIAP DIBACA"
      : "SIAP DIBACA (TANPA PENYUNTING)";
  return h;
}

/** A table the writer wrote where code owns the table: one whose head
 * has a ChatGPT column and whose rows hold a question, brand counts, or
 * site counts. The recheck table and the profile table are the report's
 * own and are never one. Code's tables (their exact heads) are not. */
function tabelPenulis(
  teks: string,
  kasus: KasusEkspor,
): Array<{ dari: number; sampai: number; nama: string }> {
  const lines = teks.split("\n");
  const out: Array<{ dari: number; sampai: number; nama: string }> = [];
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].trimStart().startsWith("|")) continue;
    let j = i;
    while (j + 1 < lines.length && lines[j + 1].trimStart().startsWith("|"))
      j += 1;
    const head = lines[i].replace(/<br\s*\/?>/gi, " ");
    const rows = lines.slice(i + 1, j + 1).join("\n");
    const code = Object.values(KEPALA).some((k) => head.trim() === k);
    const hitung = /\d+ dari \d+|tidak muncul/.test(rows);
    let nama = "";
    if (!code && /rating/i.test(head) && /ulasan/i.test(head)) nama = "profil";
    else if (!code && /ChatGPT/i.test(head) && hitung) {
      if (kasus.questions.some((q) => rows.includes(q.text)))
        nama = "pertanyaan";
      else if (/^\s*\|\s*(?:\*\*)?(?:situs|domain)/i.test(head)) nama = "situs";
      else if (/^\s*\|\s*(?:\*\*)?(?:merek|klinik|nama)/i.test(head))
        nama = "merek";
    }
    if (nama) out.push({ dari: i, sampai: j, nama });
    i = j;
  }
  return out;
}

/** The text without the tables code owns: code's table is the one the
 * report shows. */
function buangTabelPenulis(
  teks: string,
  kasus: KasusEkspor,
): { teks: string; catatan: string[] } {
  const found = tabelPenulis(teks, kasus);
  if (!found.length) return { teks, catatan: [] };
  const lines = teks.split("\n");
  for (const t of [...found].reverse())
    lines.splice(t.dari, t.sampai - t.dari + 1);
  return {
    teks: lines.join("\n").replace(/\n{3,}/g, "\n\n"),
    catatan: found.map(
      (t) =>
        `tabel ${t.nama} buatan penulis (${t.sampai - t.dari + 1} baris) dibuang: tabel kode yang dipakai`,
    ),
  };
}

/** The heads of code's tables in this recipe's report (shape
 * "kotak-depan"), and of the profile table, which is the recipe's own. */
const KEPALA = {
  ...KEPALA_TABEL["kotak-depan"],
  profil: "| Klinik | Rating | Jumlah ulasan | Jam buka Senin |",
} as const;
type NamaTabel = keyof typeof KEPALA;
const NAMA_TABEL = Object.keys(KEPALA) as NamaTabel[];

/** Where a table goes when the writer dropped its marker: the question
 * table closes section 2, the brand and site tables close section 4. */
const SISIP = { pertanyaan: 3, merek: 5, situs: 5, profil: 5 } as const;

/** The assembly (`fakta-rakit.ts`, shape "kotak-depan"): code tables, the
 * AI Overview mock-up, the line "Audit <tanggal>", the box "Cara kerja
 * audit ini" before section 1, the footnotes at the end of the body, and
 * the one appendix. A table whose marker the writer dropped is put in by
 * section, whatever table the writer wrote itself. */
export function rakitLaporan(
  kasus: KasusEkspor,
  finalText: string,
  /** The mock-up's answer (`pilihanGambar`); default code's pick. */
  gambarId: string | null = pilihRingkasan(kasus),
): NonNullable<HasilResep["laporan"]> {
  const kr: KasusRakit = {
    clinic: kasus.intake.name,
    area: kasus.intake.area.name,
    questions: kasus.questions,
    jawaban: { chatgpt: kasus.chatgpt, google: kasus.google },
    nameForms: kasus.nameForms,
    askedOn: indonesianDate(kasus.askedAt),
    bentuk: "kotak-depan",
    layanan: kasus.intake.answers?.services ?? [],
    hariTanya: kasus.hariTanya,
  };
  const catatan: string[] = [];
  // Footnotes are taken out whole before anything is cut, and go back at
  // the end before the engine's assembly, which ends the body with them.
  const kaki = pisahCatatanKaki(finalText);
  catatan.push(...kaki.catatan);
  // The writer may not write an appendix, nor the gold example's section
  // 8 ("Cara kerja dan batasnya"): anything from one on is code's. A box
  // "Cara kerja audit ini" the writer wrote elsewhere is taken out by the
  // assembly, which puts code's in.
  // An appendix heading in any of its forms (`LAMPIRAN_PENULIS`).
  const delapan = /^#{1,4}[ \t]*8\.[ \t]/m;
  const lampiranPenulis = LAMPIRAN_PENULIS.exec(kaki.teks);
  if (delapan.test(kaki.teks))
    catatan.push(
      'penulis menulis bagian 8: dibuang, kotak "Cara kerja audit ini" dan lampiran dari kode yang dipakai',
    );
  if (lampiranPenulis)
    catatan.push(
      `penulis menulis lampiran sendiri ("${lampiranPenulis[0].trim()}"): dibuang, lampiran dari kode yang dipakai`,
    );
  const ekor = [kaki.teks.search(delapan), lampiranPenulis?.index ?? -1]
    .filter((i) => i >= 0)
    .sort((a, b) => a - b)[0];
  const bersih = buangTabelPenulis(
    (ekor === undefined ? kaki.teks : kaki.teks.slice(0, ekor)).trimEnd(),
    kasus,
  );
  catatan.push(...bersih.catatan);
  // A footnote whose only mark was cut with the tail or a table goes too.
  const sisaKaki = kakiSesudahRakit(bersih.teks, kaki.definisi, kaki.dirujuk);
  catatan.push(...sisaKaki.catatan);
  let teks = sisaKaki.teks;
  teks = rapikanPenanda(teks);
  for (const nama of NAMA_TABEL) {
    const marker = `[[tabel:${nama}]]`;
    const n = teks.split(marker).length - 1;
    if (n === 1) continue;
    if (n > 1) {
      // Only the first stays.
      const at = teks.indexOf(marker) + marker.length;
      teks = teks.slice(0, at) + teks.slice(at).split(marker).join("");
      catatan.push(
        `penanda tabel ${nama} tertulis ${n} kali: hanya yang pertama dipakai`,
      );
      continue;
    }
    const at = teks.search(new RegExp(`^##\\s+${SISIP[nama]}\\.`, "m"));
    teks =
      at >= 0
        ? `${teks.slice(0, at)}${marker}\n\n${teks.slice(at)}`
        : `${teks}\n\n${marker}`;
    catatan.push(
      `penanda tabel ${nama} tidak disalin penulis: kode memasang tabelnya ${at >= 0 ? `sebelum bagian ${SISIP[nama]}` : "di akhir naskah"}`,
    );
  }
  // The profile table is this recipe's own: put in here, before the
  // engine's assembly (which knows the other three).
  teks = teks.replace("[[tabel:profil]]", tabelProfil(kasus));
  // Section 1 closes with the three jobs of section 6, in order; when
  // the writer did not name all three there, code copies their titles.
  const tutup = tutupTigaHal(teks);
  teks = tutup.teks;
  if (tutup.ditambah)
    catatan.push(
      "bagian 1 tidak menyebut ketiga hal: kode menambah satu baris penutup yang menyalin judul Hal 1, 2, dan 3 dari bagian 6, sesuai prioritasnya",
    );
  catatan.push(
    ...catatanTigaHal(teks).map((c) => `catatan untuk pembaca: ${c}`),
  );
  // The mock-up shows the chosen answer, after the paragraph that
  // explains the AI Overview, as the engine places it.
  const id = gambarId;
  let body = placeOverview(teks);
  if (!body.includes(OVERVIEW_MARKER))
    catatan.push(
      "paragraf penjelasan Ringkasan AI Google tidak ditemukan: gambar tiruan tidak dipasang",
    );
  body = body.replace(
    OVERVIEW_MARKER,
    id ? `[[ringkasan-ai-google:${id}]]` : "",
  );
  if (sisaKaki.definisi.length)
    body = `${body.trimEnd()}\n\n${sisaKaki.definisi.join("\n")}`;
  const r = rakit(body, kasus.book, kr);
  // The mock-up as a quoted block, so the Markdown and the page show it;
  // straight quotes, as the box and the writing rules have them (review
  // 111 K10).
  const mock = r.overview
    ? [
        `> **Ringkasan AI Google** untuk pencarian "${r.overview.query}"`,
        ">",
        ...r.overview.paragraphs.flatMap((p) => [
          ...p.split("\n").map((l) => `> ${l}`),
          ">",
        ]),
      ]
        .join("\n")
        .replace(/\n>$/, "")
    : "";
  return {
    title: r.title,
    markdown: r.markdown.replace(OVERVIEW_MARKER, mock),
    tutupDitambah: tutup.ditambah,
    kotakDibuang: r.kotakDibuang,
    kotakDiBagian: r.kotakDiBagian,
    catatanRakit: [
      ...new Set([
        ...catatan,
        ...r.catatan,
        ...r.problems.map((p) =>
          p.kind === "section"
            ? `bagian wajib tidak ada: ${p.name}`
            : JSON.stringify(p),
        ),
      ]),
    ],
  };
}

const KATA_UMUM =
  /^(?:yang|dan|atau|untuk|dengan|dari|pada|agar|supaya|anda|klinik|situs|halaman|lebih|juga|serta|para|oleh|akan|bisa|dalam|sebagai|terutama|semua|setiap|mulai)$/;
/** Words that turn a job around ("Jangan tambahkan harga"). */
const NEGASI = /\b(?:jangan|bukan|tidak perlu|belum perlu)\b/i;

/** Which of `titles` a line of section 1 names best: the title most of
 * whose words (four letters or more, common ones left out) it contains,
 * with at least a third of them; -1 when none does. A line that says
 * "jangan" where the title does not never names it. Used for reader
 * notes and for the closing line code adds, never for READY. */
function halYangDisebut(line: string, titles: string[]): number {
  const t = line.toLowerCase();
  let best = -1;
  let bestScore = 0;
  titles.forEach((title, i) => {
    if (NEGASI.test(t) && !NEGASI.test(title)) return;
    const kata = [
      ...new Set(
        (title.toLowerCase().match(/\p{L}{4,}/gu) ?? []).filter(
          (w) => !KATA_UMUM.test(w),
        ),
      ),
    ];
    if (!kata.length) return;
    const hit = kata.filter((w) => t.includes(w)).length;
    const score = hit / kata.length;
    if (hit >= Math.max(1, Math.ceil(kata.length / 3)) && score > bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

/** A numbered section of the report body, heading to the next one. */
function bagianLaporan(body: string, n: number): string {
  return (
    new RegExp(
      `^##\\s+${n}\\.[\\s\\S]*?(?=^##\\s+\\d+\\.|(?![\\s\\S]))`,
      "m",
    ).exec(body)?.[0] ?? ""
  );
}

/** The jobs of section 6: every "### Hal n." (or the gold example's
 * "### Pekerjaan n.") heading, with the text under it. */
function halBagianEnam(
  body: string,
): Array<{ n: number; judul: string; isi: string }> | null {
  const enam = bagianLaporan(body, 6);
  if (!enam) return null;
  const heads = [
    ...enam.matchAll(/^###\s+(?:Hal|Pekerjaan)\s+(\d+)\.\s*(.+)$/gm),
  ];
  return heads.map((m, i) => {
    const from = m.index! + m[0].length;
    const to = i + 1 < heads.length ? heads[i + 1].index! : enam.length;
    const isi = enam.slice(from, to).split(/^###\s/m)[0];
    return { n: i + 1, judul: m[2].trim(), isi: isi.trim() };
  });
}

/**
 * READY's hard conditions on the jobs: section 6 holds at least three
 * job headings, and each of the first three has text under it. How long
 * that text is, a fourth heading, and how section 1 words the jobs are
 * reader notes (`catatanTigaHal`), not failures.
 */
export function masalahTigaHal(body: string): string[] {
  const jobs = halBagianEnam(body);
  if (!jobs) return [];
  if (jobs.length < 3)
    return [
      `bagian 6 memuat ${jobs.length} hal yang perlu dikerjakan, bukan tiga`,
    ];
  return jobs
    .slice(0, 3)
    .filter((j) => !/\p{L}{2,}/u.test(j.isi))
    .map((j) => `Hal ${j.n} di bagian 6 tidak berisi apa pun`);
}

/** The lines of section 1 that close it with the jobs, as the gold
 * example does: the last "Pertama"/"1." at the start of a line, then the
 * next "Kedua"/"2." and "Ketiga"/"3." after it. */
function penutupBagianSatu(satu: string): string[] {
  const lines = satu.split("\n");
  const urut = (l: string) => {
    const m =
      /^\s*(?:[-*]\s+)?(?:\*\*)?\s*(?:(pertama|kedua|ketiga)\b|([123])\.\s)/i.exec(
        l,
      );
    if (!m) return 0;
    return m[1]
      ? ["pertama", "kedua", "ketiga"].indexOf(m[1].toLowerCase()) + 1
      : Number(m[2]);
  };
  let at = -1;
  lines.forEach((l, i) => {
    if (urut(l) === 1) at = i;
  });
  const items: string[] = [];
  for (let i = Math.max(at, 0); at >= 0 && i < lines.length; i++)
    if (urut(lines[i]) === items.length + 1) items.push(lines[i]);
  return items;
}

/** Notes for the reader on the jobs (never READY failures). */
export function catatanTigaHal(body: string): string[] {
  const jobs = halBagianEnam(body);
  if (!jobs || jobs.length < 3) return [];
  const out: string[] = [];
  if (jobs.length > 3)
    out.push(
      `bagian 6 memuat ${jobs.length} judul hal, bukan tiga (${jobs
        .slice(3)
        .map((j) => `"${j.judul.slice(0, 50)}"`)
        .join(", ")} di luar tiga yang pertama)`,
    );
  for (const j of jobs.slice(0, 3)) {
    const n = j.isi.replace(/\s+/g, " ").length;
    if (n < 200) out.push(`isi Hal ${j.n} di bagian 6 pendek (${n} karakter)`);
  }
  const items = penutupBagianSatu(bagianLaporan(body, 1));
  const titles = jobs.slice(0, 3).map((j) => j.judul);
  if (items.length >= 3)
    items.slice(0, 3).forEach((line, i) => {
      const named = halYangDisebut(line, titles);
      if (named !== i)
        out.push(
          `bagian 1, hal ${["pertama", "kedua", "ketiga"][i]}, ${named < 0 ? "tampak tidak sama dengan judul mana pun di bagian 6" : `tampak menyebut Hal ${named + 1} dari bagian 6`} (Hal ${i + 1}: "${titles[i].slice(0, 60)}")`,
        );
    });
  return out;
}

/**
 * When section 1 does not already name all three jobs of section 6, code
 * closes it with one line that copies their titles in order. Nothing is
 * added when section 6 has fewer than three jobs (READY fails there).
 */
export function tutupTigaHal(teks: string): {
  teks: string;
  ditambah: boolean;
} {
  const jobs = halBagianEnam(teks);
  const satu = bagianLaporan(teks, 1);
  if (!jobs || jobs.length < 3 || !satu) return { teks, ditambah: false };
  const titles = jobs.slice(0, 3).map((j) => j.judul);
  const paragraf = satu.split(/\n\s*\n/);
  const disebut = titles.map((_, i) =>
    paragraf.some((p) => halYangDisebut(p, titles) === i),
  );
  if (disebut.every(Boolean)) return { teks, ditambah: false };
  const judul = (t: string) => {
    const x = t.replace(/[.\s]+$/, "");
    return /^\p{Lu}\p{Ll}/u.test(x) ? x[0].toLowerCase() + x.slice(1) : x;
  };
  const baris = `**Tiga hal yang perlu dikerjakan, sesuai prioritasnya:** Pertama, ${judul(titles[0])}. Kedua, ${judul(titles[1])}. Ketiga, ${judul(titles[2])}.`;
  const at = teks.indexOf(satu);
  const isi = satu.replace(/(?:\n\s*-{3,}\s*)?\s*$/, "");
  const sisa = satu.slice(isi.length);
  return {
    teks: `${teks.slice(0, at)}${isi}\n\n${baris}\n${sisa.trim() ? sisa : "\n"}${teks.slice(at + satu.length)}`,
    ditambah: true,
  };
}

/** Section 1 still closes with the three jobs after the assembly: the
 * line code adds, or lines of the writer's that name all three (as
 * `tutupTigaHal` reads them). True when there is no section 1 or 6 to
 * judge (READY holds those itself). */
function ditutupTigaHal(body: string): boolean {
  const satu = bagianLaporan(body, 1);
  if (!satu) return true;
  if (
    /^\*\*Tiga hal yang perlu dikerjakan, sesuai prioritasnya:\*\* Pertama, .+ Kedua, .+ Ketiga, .+$/m.test(
      satu,
    )
  )
    return true;
  return !tutupTigaHal(body).ditambah;
}

/**
 * What a finished report still lacks; empty when it is ready to read:
 * the seven sections, every question in the question table, the three
 * code tables, the box "Cara kerja audit ini" once and before section 1,
 * section 1 still closed with the three jobs, no writer's box that took
 * more than a box holds (review 108 B1), no writer's box heading left
 * inside a numbered section (review 111 K1: only its heading goes, its
 * text stays), the one appendix, and no leftover marker, stand-in or
 * internal key. Style is never held here (the founder, 10 December 2026:
 * patterns, not rigid rules).
 */
export function belumSiap(
  kasus: KasusEkspor,
  markdown: string,
  /** What the assembly took out with a writer's own box. */
  rakit: { kotakDibuang?: number; kotakDiBagian?: string[] } = {},
): string[] {
  const out: string[] = [];
  const lampiran = markdown.indexOf(`\n${JUDUL_LAMPIRAN}\n`);
  const body = lampiran >= 0 ? markdown.slice(0, lampiran) : markdown;
  if (!/^#\s+\S/m.test(markdown)) out.push("judul laporan tidak ada");
  for (let n = 1; n <= 7; n++)
    if (!new RegExp(`^##\\s+${n}\\.\\s+\\S`, "m").test(body))
      out.push(`bagian ${n} tidak ada`);
  for (const [nama, kepala] of Object.entries(KEPALA)) {
    const n = body.split("\n").filter((l) => l.trim() === kepala).length;
    if (n === 0) out.push(`tabel ${nama} dari kode tidak ada`);
    // The question table has one head per group of questions.
    const boleh =
      nama === "pertanyaan"
        ? new Set(kasus.questions.map((q) => !!q.named)).size
        : 1;
    if (n > boleh) out.push(`tabel ${nama} dari kode ada ${n} kali`);
  }
  for (const t of tabelPenulis(body, kasus))
    out.push(`tabel ${t.nama} ganda: tabel buatan penulis masih ada`);
  const tableLines = body.split("\n").filter((l) => l.startsWith("| "));
  const missing = kasus.questions.filter(
    (q) =>
      !tableLines.some((l) =>
        l.startsWith(`| ${q.text.replace(/\|/g, "/")} |`),
      ),
  );
  if (missing.length)
    out.push(
      `${missing.length} pertanyaan tidak ada di tabel pertanyaan (${missing
        .slice(0, 3)
        .map((q) => q.code)
        .join(", ")}${missing.length > 3 ? ", …" : ""})`,
    );
  out.push(...masalahTigaHal(body));
  const baris = body.split("\n");
  const kotak = baris.filter((l) => l.trim() === JUDUL_KOTAK).length;
  if (kotak === 0) out.push('kotak "Cara kerja audit ini" tidak ada');
  if (kotak > 1) out.push(`kotak "Cara kerja audit ini" ada ${kotak} kali`);
  const satu = baris.findIndex((l) => /^##\s+1\.\s/.test(l));
  if (
    kotak &&
    satu >= 0 &&
    baris.findIndex((l) => l.trim() === JUDUL_KOTAK) > satu
  )
    out.push('kotak "Cara kerja audit ini" tidak sebelum bagian 1');
  // One date line before section 1 (review 108 N2).
  const satuAt = body.search(/^##\s+1\.\s/m);
  const tanggal = [
    ...(satuAt >= 0 ? body.slice(0, satuAt) : body).matchAll(BARIS_TANGGAL),
  ].length;
  if (tanggal !== 1)
    out.push(
      `baris "Audit <tanggal>" sebelum bagian 1 ${tanggal ? `ada ${tanggal} kali` : "tidak ada"}`,
    );
  if (!ditutupTigaHal(body))
    out.push(
      "bagian 1 tidak lagi ditutup dengan tiga hal yang perlu dikerjakan",
    );
  // A writer's box longer than code's own took something else with it.
  const dariKotak = body.indexOf(`\n${JUDUL_KOTAK}\n`);
  if (dariKotak >= 0 && (rakit.kotakDibuang ?? 0) > 0) {
    const isi = body.slice(dariKotak + 1);
    const ujung = isi.slice(JUDUL_KOTAK.length).search(/^##[ \t]/m);
    const panjang = (
      ujung >= 0 ? isi.slice(0, JUDUL_KOTAK.length + ujung) : isi
    ).trim().length;
    if (rakit.kotakDibuang! > panjang)
      out.push(
        `teks yang dibuang bersama kotak "Cara kerja" buatan penulis (${rakit.kotakDibuang} karakter) lebih panjang dari kotak kode (${panjang} karakter)`,
      );
  }
  // A box heading inside a numbered section lost its heading only: the
  // text under it may be an old way of working or a list of failed
  // fetches (review 111 K1). The operator looks and renames.
  const diBagian = [...new Set(rakit.kotakDiBagian ?? [])];
  if (diBagian.length)
    out.push(
      `judul kotak "Cara kerja" buatan penulis di dalam bagian ${diBagian.join(" dan ")} dibuang kode, teks di bawahnya masih ada: periksa`,
    );
  if (lampiran < 0) out.push("lampiran pertanyaan dan jawaban tidak ada");
  // A writer's box or appendix in a form the assembly did not take out
  // (review 108 N3, Astra PR #280 finding 6), an appendix under another
  // name or level, and a second "Batasan laporan ini" next to the one in
  // code's box (review 111 K7).
  for (const l of baris) {
    if (l.trim() !== JUDUL_KOTAK && judulKotakPenulis(l))
      out.push(`kotak "Cara kerja" buatan penulis masih ada ("${l.trim()}")`);
    if (l.trim() !== JUDUL_LAMPIRAN && LAMPIRAN_MIRIP.test(l))
      out.push(`lampiran buatan penulis masih ada ("${l.trim()}")`);
  }
  const batasan = baris.filter((l) =>
    /^(?:#{1,6}[ \t]+|[ \t]*\*\*)[*_ \t]*(?:\d+\.[ \t]*)?Batasan laporan ini\b[*_ \t.:]*$/i.test(
      l,
    ),
  ).length;
  if (batasan > 1)
    out.push(
      `bagian "Batasan laporan ini" ada ${batasan} kali, padahal kotak kode hanya punya satu`,
    );
  const sisa: Array<[string, RegExp]> = [
    ["penanda [[…]]", /\[\[[^\]\n]*\]\]/],
    ["rujukan {{…}}", /\{\{[^}\n]*\}\}/],
    [
      "kunci buku fakta",
      /\b(?:chatgpt|google)\.(?:[A-Z]\d+|tanpa_nama|bernama)\.[a-z_]+/,
    ],
    ["tanda dalam kurung siku", new RegExp(TANDA_DALAM.source, "i")],
    ["teks pengganti mode kering", /pengganti mode kering/],
    ["sisa catatan sumber", /CATATAN SUMBER|\|\|\s*(?:chatgpt|google)\./],
  ];
  for (const [nama, re] of sisa)
    if (re.test(body)) out.push(`ada ${nama} yang tertinggal`);
  return out;
}

// ---- 4. Outputs -------------------------------------------------------

const usd = (n: number) => n.toFixed(4);

/**
 * The smallest cap that lets a run through, given the spend book as it
 * is: the brake checks, before every call, what is spent plus that
 * call's worst case. `bersih`: every call costs what is expected and
 * none fails. `ulang`: the costliest call fails once after it was sent
 * (booked at its worst case) and is tried again. Calls already saved for
 * this commit cost nothing; the conditional correction call is counted.
 */
export function batasMinimum(h: HasilResep): {
  bersih: number;
  ulang: number;
  /** The call that sets the clean cap, and the one retried. */
  langkah: string;
  ulangLangkah: string;
} {
  const rows = h.baris.filter((b) => b.coba === 1 && b.status !== "tersimpan");
  const naik = (n: number) => Math.ceil(n * 100 - 1e-9) / 100;
  if (!rows.length)
    return {
      bersih: naik(h.priorUsd),
      ulang: naik(h.priorUsd),
      langkah: "-",
      ulangLangkah: "-",
    };
  const c = rows.reduce(
    (m, b, i) => (b.perkiraanUsd > rows[m].perkiraanUsd ? i : m),
    0,
  );
  let spent = h.priorUsd;
  let bersih = 0;
  let ulang = 0;
  let langkah = rows[0].langkah;
  rows.forEach((b, i) => {
    const need = spent + b.terburukUsd;
    if (need > bersih) {
      bersih = need;
      langkah = b.langkah;
    }
    // The failed try of the costliest call stays on the book at its
    // worst case from that call on.
    const extra = i >= c ? rows[c].terburukUsd : 0;
    ulang = Math.max(ulang, need + extra);
    spent += b.perkiraanUsd;
  });
  return {
    bersih: naik(bersih),
    ulang: naik(ulang),
    langkah,
    ulangLangkah: rows[c].langkah,
  };
}

/** The cost of a whole fresh run: every call, the cache written once,
 * and one technical retry on the costliest call. Stored answers of this
 * commit do not change it (`Baris.segar`, #278 N3); `sisaHarap` is what
 * is left to pay on this commit. */
export function biayaSelesai(h: HasilResep) {
  const rows = h.baris.filter((b) => b.coba === 1);
  const harap = rows.reduce((s, b) => s + b.segar.perkiraanUsd, 0);
  const terburuk = rows.reduce((s, b) => s + b.segar.terburukUsd, 0);
  const mahal = rows.reduce(
    (m, b) => (b.segar.perkiraanUsd > m.segar.perkiraanUsd ? b : m),
    rows[0],
  );
  const ulang = mahal?.segar.perkiraanUsd ?? 0;
  const sisaHarap = rows
    .filter((b) => b.status !== "tersimpan")
    .reduce((s, b) => s + b.perkiraanUsd, 0);
  return {
    harap,
    terburuk,
    ulang,
    ulangLangkah: mahal?.langkah ?? "-",
    harapDenganUlang: harap + ulang,
    sisaHarap,
    detik: rows.reduce((s, b) => s + b.detik, 0),
  };
}

/**
 * The plain account of what ran, for the founder before he reads: the
 * sheet correction, the editor's halves and pairs, the closing line code
 * added, and the mock-up's answer. Nothing that failed is left unsaid.
 */
export function statusProses(h: HasilResep): string[] {
  if (h.mode === "kering")
    return [
      "## STATUS PROSES",
      "",
      "- Gladi: tidak ada model yang dipanggil, tidak ada laporan.",
    ];
  const k = h.koreksi;
  const p = h.pasangan;
  const n = (x: number) => (x === 0 ? "tidak ada" : String(x));
  return [
    "## STATUS PROSES",
    "",
    `- Status: **${h.status}**.`,
    `- Koreksi lembar: ${
      !k
        ? "tidak dipanggil (pemeriksa kode tidak menandai hitungan di lembar, atau jalan berhenti sebelum itu)"
        : !k.jalan
          ? `GAGAL, lembar asli penyelidik dipakai (${k.tanda} tanda hitungan tidak dikoreksi)`
          : `jalan, ${n(k.diterapkan)} pasangan diterapkan dari ${k.tanda} tanda${k.gagal.length ? `, ${k.gagal.length} pasangan tidak ditemukan di lembar` : ""}`
    }.`,
    `- Penyunting: ${
      h.penyunting === "selesai"
        ? "kedua paruh jalan"
        : h.penyunting === "separuh"
          ? "HANYA PARUH PERTAMA jalan"
          : h.penyunting === "tidak jalan"
            ? "TIDAK JALAN"
            : "belum sampai"
    }${p ? `; ${n(p.diterapkan)} pasangan diterapkan, ${n(p.gagal.length)} pasangan gagal` : ""}.${h.status === "SIAP DIBACA (TANPA PENYUNTING)" ? " Tidak ada suntingan yang masuk: yang Anda baca adalah naskah penulis apa adanya." : ""}`,
    `- Penutup bagian 1: ${
      !h.laporan
        ? "laporan belum dirakit"
        : h.laporan.tutupDitambah
          ? "DITAMBAH KODE (penulis tidak menyebut ketiga hal di bagian 1; kode menyalin judul Hal 1 sampai 3 dari bagian 6)"
          : "ditulis penulis"
    }.`,
    `- Gambar tiruan Ringkasan AI Google: ${
      !h.gambar
        ? "belum dipilih"
        : `${h.gambar.id ?? "tidak ada"}, dipilih ${h.gambar.oleh}${h.gambar.catatan ? ` (${h.gambar.catatan})` : ""}`
    }.`,
  ];
}

export function ringkasanResep(h: HasilResep): string {
  const b = biayaSelesai(h);
  const rem = batasMinimum(h);
  const lines = [
    `# Resep emas: pesanan ${h.orderId}`,
    "",
    ...statusProses(h),
    "",
    `- **Status: ${h.status}**${h.alasan.length ? `. ${h.alasan.join("; ")}` : ""}`,
    `- Mode: ${h.mode === "kering" ? "kering (gladi; tidak ada model yang dipanggil)" : "bayar"}`,
    `- Commit kode: ${h.commit}`,
    `- Bahan penyelidik (karakter): sistem ${h.ukuran.sistem}; paket bukti ${h.ukuran.paket}; tabel buku fakta ${h.ukuran.tabel}; berkas saran ${h.ukuran.berkas}; catatan potongan dan pencarian per halaman ${h.ukuran.halaman}`,
    `- Batas waktu per panggilan: ${GLADI.batasMs / 1000} detik. Tiap panggilan diharapkan selesai dalam ${GLADI.harapMs / 1000} detik dan mengisi paling banyak ${Math.round(GLADI.isi * 100)}% batas keluarannya.`,
    "",
    "| Langkah | Peran | Status | Coba | Masuk (karakter) | Dari itu tembolok | Harap keluar (token) | Batas keluar (token) | Isi | Detik | Perkiraan USD | Terburuk USD | USD nyata | Catatan |",
    "|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|",
    ...h.baris.map(
      (r) =>
        `| ${r.langkah}${r.bersyarat ? " (bersyarat)" : ""} | ${r.peran} | ${r.status} | ${r.coba} | ${r.masuk} | ${r.tembolok} | ${r.harap} | ${r.maxTokens} | ${Math.round((r.harap / r.maxTokens) * 100)}% | ${r.detik} | ${usd(r.perkiraanUsd)} | ${usd(r.terburukUsd)} | ${h.mode === "kering" && r.status !== "tersimpan" ? "-" : usd(r.usd)} | ${r.catatan ?? ""} |`,
    ),
    "",
  ];
  if (h.mode === "kering") {
    lines.push(
      h.gladi.length
        ? `**GLADI GAGAL.** ${h.gladi.join("; ")}. Mode bayar menolak mulai selama begitu.`
        : "**Gladi lulus:** setiap panggilan muat (keluaran yang diharapkan, waktu yang diharapkan, dan batas keluaran di dalam batas waktu).",
      "",
      `Biaya satu jalan penuh dari awal (tembolok ditulis sekali, semua panggilan termasuk yang bersyarat): perkiraan **USD ${usd(b.harap)}**; dengan satu pengulangan teknis pada panggilan termahal (${b.ulangLangkah}, USD ${usd(b.ulang)}): **USD ${usd(b.harapDenganUlang)}**. Jumlah batas terburuk semua panggilan: USD ${usd(b.terburuk)}.`,
      "",
      `Sudah terpakai pesanan ini di alat ini: USD ${usd(h.priorUsd)}. Sisa yang belum tersimpan: perkiraan USD ${usd(b.sisaHarap)}.`,
      "",
      `**Rem paling kecil yang dibutuhkan, dengan buku belanja sekarang** (rem sekarang USD ${h.capUsd.toFixed(2)}):`,
      "",
      `- (a) jalan bersih, tanpa satu pun gangguan: **USD ${rem.bersih.toFixed(2)}** (ditentukan langkah ${rem.langkah});`,
      `- (b) dengan satu pengulangan teknis pada panggilan termahal (${rem.ulangLangkah}), yang percobaan gagalnya tercatat pada biaya terburuk: **USD ${rem.ulang.toFixed(2)}**.`,
      "",
      "Jalur penulis (GLM) pertama kali dipakai di naskah-1; sebelum jalan bayar hanya keberadaan kedua kunci yang dicek. Uji asap berbayar terpisah (`--asap`, satu panggilan naskah-1 dari lembar 5 Desember, paling banyak USD 0,10) bisa mencoba jalur itu lebih dulu; hasilnya tidak pernah dibaca jalan ini.",
      "",
      `Lama seluruh panggilan diperkirakan ${Math.round(b.detik / 60)} menit, berurutan tanpa jeda. Tembolok bahan bertahan satu jam sejak dipakai terakhir.${h.peringatan.length ? ` **Peringatan:** ${h.peringatan.join("; ")}.` : " Tidak ada jarak antarpanggilan yang mendekati umur tembolok."}`,
      "",
      "Dasar perkiraan: masukan dari ukuran prompt yang sungguh dibangun (penyelidik 1,85 karakter per token, penyunting 1,75, penulis 2,9; terukur di pesanan ini). Keluaran dari token terukur (M3: 18.289 token untuk bagian 1 sampai 7, 26.746 untuk bagian 8 sampai 12; 8 Desember: 19.927 token terpotong dua kali), tidak pernah dipangkas ke batas. Kecepatan 128 token per detik untuk penyelidik dan penyunting, 95 untuk penulis. Langkah sesudah yang pertama memakai teks pengganti seukuran perkiraan.",
    );
  } else {
    lines.push(
      `Terpakai jalan ini: **USD ${usd(h.dipakaiUsd)}**. Jalan sebelumnya untuk pesanan ini: USD ${usd(h.priorUsd)}. Batas: USD ${h.capUsd.toFixed(2)}.`,
      "",
      h.koreksi
        ? h.koreksi.jalan
          ? `Koreksi lembar: ${h.koreksi.tanda} tanda hitungan dari pemeriksa kode; ${h.koreksi.diterapkan} pasangan diterapkan, ${h.koreksi.gagal.length} tidak ditemukan${h.koreksi.gagal.length ? " (lembar asli dipakai di tempat itu)" : ""}.`
          : `Koreksi lembar: TIDAK JALAN (${h.koreksi.tanda} tanda hitungan pemeriksa kode tidak dikoreksi); lembar asli penyelidik yang dipakai.`
        : "Koreksi lembar: tidak dipanggil (pemeriksa kode tidak menandai hitungan di lembar, atau jalan berhenti sebelum itu).",
      h.peringatan.length ? `**Peringatan:** ${h.peringatan.join("; ")}` : "",
      h.pasangan
        ? `Penyunting (${h.penyunting ?? "belum"}): ${h.pasangan.diterapkan} pasangan diterapkan (${h.pasangan.longgar} lewat pencocokan longgar), ${h.pasangan.gagal.length} tidak ditemukan.`
        : "Penyunting: belum berjalan.",
      h.laporan?.catatanRakit.length
        ? `Catatan perakitan: ${h.laporan.catatanRakit.join("; ")}`
        : "",
    );
  }
  return `${lines.join("\n")}\n`;
}

/** What the command prints at the very end, after the test runner's own
 * lines (#278 N19): the status block, for a rehearsal its cost and the
 * brake it needs, and where the outputs are. */
export function blokAkhir(h: HasilResep, out: string): string {
  const b = biayaSelesai(h);
  const rem = batasMinimum(h);
  return [
    "",
    ...statusProses(h),
    `- **Status: ${h.status}**${h.alasan.length ? `. ${h.alasan.join("; ")}` : ""}`,
    ...(h.mode === "kering"
      ? [
          `- Gladi: ${h.gladi.length ? `GAGAL. ${h.gladi.join("; ")}` : "lulus"}.`,
          `- Biaya satu jalan penuh dari awal: perkiraan USD ${usd(b.harap)}; dengan satu pengulangan teknis pada ${b.ulangLangkah}: USD ${usd(b.harapDenganUlang)}. Sudah terpakai pesanan ini: USD ${usd(h.priorUsd)}. Sisa yang belum tersimpan: perkiraan USD ${usd(b.sisaHarap)}.`,
          `- Rem paling kecil dengan buku belanja sekarang: jalan bersih USD ${rem.bersih.toFixed(2)}; dengan satu pengulangan teknis USD ${rem.ulang.toFixed(2)} (rem sekarang USD ${h.capUsd.toFixed(2)}).`,
        ]
      : [
          `- Terpakai jalan ini: USD ${usd(h.dipakaiUsd)}. Jalan sebelumnya untuk pesanan ini: USD ${usd(h.priorUsd)}. Batas: USD ${h.capUsd.toFixed(2)}.`,
        ]),
    `- Keluaran: ${out}`,
    "",
  ].join("\n");
}

export function halamanLaporan(title: string, markdown: string): string {
  const body = renderToStaticMarkup(
    createElement(
      Markdown,
      {
        remarkPlugins: [remarkGfm],
        // The footnotes' own heading and back link, in the report's words.
        remarkRehypeOptions: {
          footnoteLabel: "Catatan kaki",
          footnoteBackLabel: "Kembali ke teks",
        },
      },
      markdown,
    ),
  );
  return `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title.replace(/</g, "&lt;")}</title>
<style>body{font-family:system-ui,sans-serif;max-width:46rem;margin:2rem auto;padding:0 1rem;line-height:1.55;color:#1a1a1a;background:#fff}table{border-collapse:collapse;font-size:.85rem}td,th{border:1px solid #ccc;padding:.25rem .4rem;vertical-align:top}blockquote{border-left:3px solid #ccc;margin-left:0;padding-left:1rem;color:#444}</style>
</head><body>${body}</body></html>
`;
}

/** Writes the outputs to `<dir>/resep-emas/<time>-<mode>/`. */
export function tulisKeluaranResep(
  dir: string,
  h: HasilResep,
  at = new Date(),
): string {
  const out = join(
    dir,
    "resep-emas",
    `${at.toISOString().replace(/[:.]/g, "-")}-${h.mode}`,
  );
  mkdirSync(join(out, "prompt"), { recursive: true });
  writeFileSync(join(out, "ringkasan.md"), ringkasanResep(h));
  writeFileSync(
    join(out, "biaya.json"),
    `${JSON.stringify({ commit: h.commit, status: h.status, alasan: h.alasan, gladi: h.gladi, dipakaiUsd: h.dipakaiUsd, baris: h.baris }, null, 2)}\n`,
  );
  h.prompts.forEach((p, i) =>
    writeFileSync(
      join(out, "prompt", `${String(i + 1).padStart(2, "0")}-${p.langkah}.txt`),
      p.teks,
    ),
  );
  if (h.mode === "kering") return out;
  if (h.rencana) writeFileSync(join(out, "rencana.md"), h.rencana);
  if (h.lembar) writeFileSync(join(out, "lembar-temuan.md"), h.lembar);
  if (h.draf) writeFileSync(join(out, "draf.md"), h.draf);
  if (h.laporan) {
    // A report that is not ready is still kept, under a name that says so.
    const nama = h.status.startsWith("SIAP DIBACA")
      ? "laporan"
      : "laporan-BELUM-SIAP";
    writeFileSync(join(out, `${nama}.md`), h.laporan.markdown);
    writeFileSync(
      join(out, `${nama}.html`),
      halamanLaporan(h.laporan.title, h.laporan.markdown),
    );
  }
  if (h.cek) {
    writeFileSync(
      join(out, "perlu-dilihat.md"),
      perluDilihat(h.cek, h.laporan?.title ?? h.orderId),
    );
    writeFileSync(
      join(out, "perlu-dilihat.json"),
      `${JSON.stringify(h.cek, null, 2)}\n`,
    );
  }
  return out;
}
