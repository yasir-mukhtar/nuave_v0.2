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
 *    settings; the material cached): a plan that is a list of questions
 *    and a finding outline, then only what needs judgment, in small
 *    calls: the main story, the findings three at a time, the three jobs,
 *    the recheck and what is not a priority yet.
 * 3. Code checks the counts of the sheet against the fact book; when it
 *    flags any, ONE programmed correction call gives the investigator
 *    those flags (`KOREKSI_LEMBAR`).
 * 4. Writer, as `recipe-report.ts` builds it (rules, sheet, gold example),
 *    in small calls, ONE draft.
 * 5. Editor, as the E5 L5: replacement pairs applied by code, in two
 *    halves so each answer has room for its thinking.
 * 6. Code: tables, the AI Overview mock-up and both appendices
 *    (`fakta-rakit.ts`), then the fact checker writes `perlu-dilihat.md`
 *    apart. Nothing of it is applied to the report.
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
 * call's worst case must stay within the cap (USD 4.00 at most).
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
  rakit,
  type KasusRakit,
} from "../../src/lib/clinic-report/fakta-rakit";
import { intakeAnswersText } from "../../src/lib/clinic-report/intake";
import {
  ANALYST_MODEL,
  RECIPE_WRITER_MODEL,
} from "../../src/lib/clinic-report/providers";
import {
  buildRecipeEvidence,
  normalUrl,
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

/** The most one order may spend in this tool, over all its runs. */
export const MAX_USD = 4;
/** Tries of one call: the call, and one more after a technical failure
 * (it threw, its answer was cut, or its answer cannot be read). */
export const MAX_COBA = 2;
/** After the sheet is assembled, code checks its counts against the fact
 * book; when any is flagged, the investigator gets those flags in ONE
 * programmed correction call (as the chain of 4 December did with its
 * code flags). ON: a wrong count in the sheet is copied by the writer. */
export const KOREKSI_LEMBAR = true;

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
  const xy = (key: string) => {
    const v = f[key];
    return !v ? "-" : v.y === 0 ? "tidak muncul" : `${v.x} dari ${v.y}`;
  };
  const codes = QUESTION_ORDER.filter((c) =>
    k.questions.some((q) => q.code === c),
  );
  const text = new Map(k.questions.map((q) => [q.code, q]));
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
    `- \`sendiri\` (disebut): jawaban yang MENYEBUT klinik ini di teks jawabannya, dengan salah satu bentuk nama berikut: ${forms.length ? forms.join("; ") : k.intake.name}.`,
    "- `label_tautan`: jawaban yang memuat nama klinik hanya di teks tautan atau alamat situs. Dihitung terpisah; ini bukan `sendiri`.",
    "- `kartu_sendiri` (ChatGPT): jawaban yang menampilkan klinik ini di daftar kartu klinik di samping jawaban.",
    "- `merek:<nama>`: jawaban yang menyebut klinik lain itu di teks jawabannya.",
    "- `pertama:<nama>` (ChatGPT): jawaban tempat klinik itu disebut PALING AWAL; `pertama:sendiri` untuk klinik ini. Untuk Google ukuran ini tidak dihitung.",
    "- `situs:<host>`: jawaban yang MENGUTIP atau menautkan situs itu. Mengutip situs bukan menyebut nama.",
    "- `tanpa_situs` (ChatGPT): jawaban yang tidak mengutip situs apa pun.",
    '- `muncul` (Google): pencarian yang memunculkan Ringkasan AI Google. Penyebut hitungan Google lain adalah jumlah kali Ringkasan AI muncul; kalau tidak muncul sama sekali, tertulis "tidak muncul".',
    "- `peta` (Google): pencarian yang menampilkan peta; `peta_sendiri`: dari peta yang tampil itu, berapa yang memuat klinik ini.",
    "- `pertanyaan_sendiri`: berapa pertanyaan dari kelompok itu yang paling sedikit satu jawabannya menyebut klinik ini.",
    "- `tidak_terambil`: jawaban yang gagal diambil (tidak masuk penyebut mana pun).",
    "",
    "Cara membaca daftar:",
    "- Daftar merek dan daftar disebut paling awal LENGKAP: klinik lain yang tidak tertulis di satu baris memang tidak disebut di sana.",
    `- Daftar situs memuat setiap situs yang dikutip di ${SITUS_MIN} jawaban atau lebih. Situs di bawah itu hanya dijumlah. Situs yang tidak tertulis BUKAN nol: jangan menulis angka untuknya, dan jangan menulis bahwa situs itu tidak dikutip.`,
    "- Ukuran klinik ini (kartu, paling awal, hanya teks tautan, tanpa kutipan situs) yang tidak tertulis di baris sebuah pertanyaan bernilai 0 di sana.",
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
        `| ${p}.label_tautan | nama klinik hanya di teks tautan (${name}), ${label} | ${xy(`${p}.label_tautan`)} |`,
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
      o.push(
        `- ${name}, ${label}, merek disebut [kunci \`${p}.merek:<nama>\`]: ${brands.join("; ") || "tidak ada"}.`,
        `- ${name}, ${label}, situs dikutip [kunci \`${p}.situs:<host>\`]: ${situs(p) || "tidak ada"}.`,
      );
      if (e === "chatgpt")
        o.push(
          `- ChatGPT, ${label}, disebut paling awal [kunci \`${p}.pertama:<nama>\`]: ${semua(p, "pertama") || "tidak ada"}.`,
        );
    }
  o.push(
    "",
    "### C. Per pertanyaan",
    "",
    "Kunci tiap angka di bawah: `chatgpt.<kode>.` atau `google.<kode>.` diikuti `sendiri` (disebut), `kartu_sendiri` (kartu), `pertama:sendiri` atau `pertama:<nama>` (paling awal), `label_tautan` (hanya teks tautan), `tanpa_situs` (tanpa kutipan situs), `merek:<nama>` (merek), `situs:<host>` (situs), `muncul`, `peta`, `peta_sendiri`.",
    "",
  );
  const lebih = (label: string, key: string) =>
    f[key]?.x ? `; ${label} ${xy(key)}` : "";
  for (const c of codes) {
    const q = text.get(c)!;
    o.push(`**${c}. ${q.text}** (${q.named ? "bernama" : "tanpa nama"})`);
    const cg = `chatgpt.${c}`;
    if (f[`${cg}.sendiri`]) {
      o.push(
        `- ChatGPT: disebut ${xy(`${cg}.sendiri`)}; kartu ${xy(`${cg}.kartu_sendiri`)}${lebih("paling awal", `${cg}.pertama:sendiri`)}${lebih("hanya teks tautan", `${cg}.label_tautan`)}${lebih("tanpa kutipan situs", `${cg}.tanpa_situs`)}${lebih("gagal diambil", `${cg}.tidak_terambil`)}.`,
      );
      const b = semua(cg, "merek");
      if (b) o.push(`  - merek: ${b}.`);
      const fr = semua(cg, "pertama");
      if (fr) o.push(`  - paling awal: ${fr}.`);
      const st = situs(cg);
      if (st) o.push(`  - situs dikutip: ${st}.`);
    }
    const g = `google.${c}`;
    if (f[`${g}.sendiri`]) {
      o.push(
        `- Ringkasan AI Google: muncul ${xy(`${g}.muncul`)} pencarian; disebut ${xy(`${g}.sendiri`)}; peta tampil ${xy(`${g}.peta`)}; klinik ini di peta ${f[`${g}.peta_sendiri`]?.y ? xy(`${g}.peta_sendiri`) : "(peta tidak tampil)"}${lebih("hanya teks tautan", `${g}.label_tautan`)}.`,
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

/**
 * What the investigator reads: the E5 pack with its own count sections
 * ("Hitungan per pertanyaan", "Merek yang disebut", counted by the old
 * brand pattern) replaced by the fact book table, so the material holds
 * ONE set of counts; then the bundles.
 */
export function bahanPenyelidik(k: KasusEkspor): {
  pack: EvidencePack;
  cached: string;
  ukuran: { paket: number; tabel: number; berkas: number };
} {
  const pack = paketBukti(k);
  const tabel = tabelFakta(k);
  const berkas = bahanBerkas(k);
  const from = pack.markdown.indexOf("## Hitungan per pertanyaan (kode)");
  const to = pack.markdown.indexOf("## Profil Google (kode)");
  if (from < 0 || to < from)
    throw new Error("Paket bukti tidak punya bagian hitungan yang dikenal.");
  const paket =
    pack.markdown.slice(0, from).replace(/- Pola nama klinik: .*\n/, "") +
    pack.markdown.slice(to);
  return {
    pack,
    cached: `=== PAKET BUKTI ===\n${paket}\n\n${tabel}\n\n${berkas}`,
    ukuran: { paket: paket.length, tabel: tabel.length, berkas: berkas.length },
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

/** Where the investigator's prose on the clinic (from its site) and on
 * who is named (conclusion, pillars, competitors compared) goes inside
 * code's sections 4 and 7. */
const TEMPAT = {
  klinik: "<<klinik-dari-situs>>",
  pembanding: "<<siapa-yang-disebut>>",
} as const;

/**
 * The parts of the findings sheet code writes itself, so the
 * investigator never spends output on them: the report data, the AI
 * Overview note, the clinic and its Google profile, the owner's intake,
 * the result numbers with the question table, and who is named (the
 * brand, site and profile tables). Every number is the fact book's or
 * the stored profile's.
 */
export function lembarKode(k: KasusEkspor): { awal: string; akhir: string } {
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
    if (!p.profile) return `| ${p.name} | gagal diambil | - | - |`;
    const r = p.profile.rating as
      { value?: number; votes_count?: number } | undefined;
    return `| ${p.name} | ${r?.value !== undefined ? String(r.value).replace(".", ",") : "-"} | ${r?.votes_count ?? "-"} | ${jamSenin(p.profile) ?? "-"} |`;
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
  const g = pilihRingkasan(k);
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
    "Angka ringkasan:",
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
    "Profil Google yang kami ambil:",
    "",
    "| Klinik | Rating | Jumlah ulasan | Jam buka Senin |",
    "|---|---|---|---|",
    ...lain,
  ].join("\n");
  return { awal, akhir };
}

// ---- 2. The texts sent to the models ---------------------------------

/** The E5 investigator's system text, with the rules of this recipe. */
export const SISTEM_PENYELIDIK = `${INVESTIGATOR_SYSTEM}

=== ATURAN TAMBAHAN UNTUK LEMBAR INI (menang bila bertentangan dengan aturan di atas) ===
1. Hitungan. Setiap hitungan "x dari y" diambil dari TABEL BUKU FAKTA di paket bukti, persis nilainya, dengan kata kerja yang cocok dengan yang dihitung: "menyebut" untuk baris disebut, "mengutip situs" untuk baris situs, "kartu" untuk baris kartu. Jangan menghitung sendiri, menjumlah, atau menggabung baris. Hitungan yang tidak ada di tabel ditulis tanpa angka, dengan nomor buktinya. Ini menggantikan butir "Kalau Anda menghitung dari bukti" di atas.
2. Angka ditulis biasa di dalam kalimat ("3 dari 5 jawaban"), tanpa kunci dan tanpa tanda rujukan.
3. Bagian "BERKAS SARAN DARI KODE" memuat kekurangan yang sudah terukur. Setiap berkas wajib Anda pertimbangkan. Berkas adalah bahan, bukan naskah: saran tetap nasihat Anda.
4. Tiga hal yang perlu dikerjakan ditulis sebagai nasihat konsultan. Setiap hal: judul berupa tindakan; satu baris miring tentang siapa yang mengerjakan; "**Mengapa pertama.**" (lalu kedua, ketiga) yang merujuk temuan; "**Yang dikerjakan:**" berupa butir; "**Cara memeriksa:**" berupa butir.
5. Pisahkan yang terlihat dari yang kami nilai, terutama di alasan tiap hal. Yang terlihat di data ditulis apa adanya. Dugaan, tafsir, dan pertimbangan diawali "Penilaian kami" atau "Dugaan kami".
6. Jangan menulis sebab sebagai fakta. Kalimat seperti "akibatnya …" atau "karena itu AI …" hanya boleh sebagai penilaian kami. Data ini menunjukkan pola, bukan sebab.
7. Kode sudah menulis data laporan, data profil Google, masukan pengelola, angka ringkasan, semua tabel hitungan, dan Lampiran A. Jangan menulis hal itu dan jangan menulis tabel hitungan. Tulis hanya bagian yang diminta di tiap langkah.`;

/** The plan: questions and an outline, never conclusions. */
export const PROMPT_RENCANA = `Langkah 1. Baca paket bukti. Jangan menulis kesimpulan dan jangan menulis sebab. Tulis rencana penyelidikan, paling banyak 350 kata, dengan empat judul ini:

**Terlihat di data.** Empat sampai enam butir pola yang terlihat di tabel buku fakta dan di bukti, tanpa sebabnya.
**Dugaan yang perlu diuji.** Dua sampai empat butir. Tiap butir: dugaannya, bukti yang akan menguatkannya, dan bukti yang akan melemahkannya.
**Kerangka temuan.** Lima sampai sembilan judul sementara, bernomor "Temuan 1" dan seterusnya. Tiap judul menyebut hal yang diamati, bukan sebabnya.
**Pertanyaan yang masih terbuka.** Hal yang perlu Anda baca utuh sebelum menulis.

Lalu, kalau ada jawaban atau halaman yang perlu Anda baca utuh, sebut paling banyak ${RECIPE_LIMITS.followUps} nomor bukti di baris terakhir dengan format persis:
MINTA: C-H3-2, G-H1-1, H-4`;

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

/**
 * What the investigator writes, split by content. `kira`: the visible
 * characters expected, from the sheet of 5 December for this clinic
 * (story 3,200; a finding about 2,400; three jobs 5,100; recheck and
 * not-yet 3,100). `teksUtuh`: the full texts the plan asked for travel
 * uncached, so they go only with the calls that write findings.
 */
export const BAGIAN_LEMBAR = [
  {
    langkah: "cerita",
    teksUtuh: false,
    kira: 3_600,
    tugas:
      'Langkah 2. Tulis dua hal saja, dalam Markdown. Pertama, satu baris yang diawali "Judul laporan:" berisi simpulan seluruh laporan dalam kalimat aktif yang menyebut kota. Kedua, bagian "## 2. Cerita utama": dua sampai empat paragraf tentang posisi klinik di mata AI, dugaan terkuat mengapa begitu (ditulis sebagai dugaan kami, dengan hal yang melemahkannya), dan jawaban atas keputusan yang sedang ditimbang pengelola klinik bila ada. Jangan menulis temuan atau saran di langkah ini.',
  },
  {
    langkah: "temuan-1",
    teksUtuh: true,
    kira: 7_500,
    tugas:
      'Langkah 3a. Tulis judul "## 8. Temuan", satu atau dua kalimat pengantar, lalu Temuan 1 sampai Temuan 3 dari kerangka Anda, dengan bentuk di kerangka lembar (judul kalimat aktif; **Yang kami lihat.** butir fakta dengan nomor bukti; **Penilaian kami.**; **Artinya bagi klinik Anda.**). Tulis tiga temuan itu saja.',
  },
  {
    langkah: "temuan-2",
    teksUtuh: true,
    kira: 7_200,
    tugas:
      "Langkah 3b. Lanjutkan bagian 8 dengan Temuan 4 sampai Temuan 6, dengan bentuk yang sama, tanpa mengulang temuan sebelumnya. Kalau kerangka Anda berhenti sebelum Temuan 6, tulis sampai temuan terakhir. Tulis temuan itu saja.",
  },
  {
    langkah: "temuan-3",
    teksUtuh: true,
    kira: 7_200,
    tugas:
      'Langkah 3c. Lanjutkan bagian 8 dengan Temuan 7 sampai temuan terakhir (paling banyak Temuan 9), dengan bentuk yang sama. Kalau semua temuan sudah ditulis, jawab hanya dengan satu baris: "(tidak ada temuan lagi)".',
  },
  {
    langkah: "pembanding",
    teksUtuh: false,
    kira: 5_600,
    tugas:
      'Langkah 3d. Tulis dua bagian, dalam Markdown, dari halaman dan profil di paket bukti. Keduanya berisi yang terlihat; penilaian diawali "Penilaian kami".\n\nPertama, "## 4. Klinik yang kami periksa": butir tentang klinik ini seperti tertulis di halaman situsnya yang kami baca. Sebut nama yang dipakai di situs (dan bentuk nama lain bila ada), badan usaha, jumlah cabang, dan cabang yang kami periksa dengan alamatnya. Lalu yang ditulis situs tentang dirinya, dikutip persis, misalnya sejak kapan melayani, dokter dan jadwalnya, jam buka. Untuk hal yang tidak ada, tulis "tidak tercantum di halaman yang kami baca". Rating, jumlah ulasan, dan jam dari profil Google sudah ditulis kode; jangan diulang.\n\nKedua, "## 7. Siapa yang disebut": satu paragraf simpulan tentang siapa yang paling sering disebut untuk pertanyaan tanpa nama, dengan hitungan dari tabel buku fakta. Lalu tiga sampai lima butir pilar. Lalu "**Pembanding yang halamannya kami baca.**": untuk tiap pesaing yang halaman atau profilnya ada di paket bukti, apa yang tertulis di sana yang tidak tertulis di situs klinik ini, dengan kutipan persis dan nomor bukti, termasuk contoh yang melemahkan pola. Jangan menulis tabel hitungan: kode memasangnya. Tulis dua bagian itu saja.',
  },
  {
    langkah: "saran",
    teksUtuh: false,
    kira: 5_200,
    tugas:
      'Langkah 4. Tulis bagian "## 9. Tiga hal yang perlu dikerjakan": satu atau dua kalimat pengantar, lalu Hal 1, Hal 2, dan Hal 3, berurutan menurut yang paling dulu dikerjakan. Rujuk temuan dengan nomornya. Di "Mengapa pertama" dan seterusnya, pisahkan yang terlihat dari penilaian kami. Tanpa perkiraan lama pengerjaan. Tulis bagian itu saja.',
  },
  {
    langkah: "tutup",
    teksUtuh: false,
    kira: 3_200,
    tugas:
      'Langkah 5. Tulis dua bagian: "## 10. Cek ulang" (tabel pertanyaan, hasil hari ini, kalau hasilnya …; hasil hari ini memakai hitungan dari tabel buku fakta) dan "## 11. Hal-hal yang belum menjadi prioritas" (butir dengan alasan; berkas saran dari kode yang tidak Anda jadikan salah satu dari tiga hal disebut di sini dengan alasannya). Tulis dua bagian itu saja.',
  },
] as const;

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
  if (title) o.push(`- Judul laporan: ${title}`);
  if (sentences) o.push(`- Cerita utama: ${sentences}`);
  o.push(...heads);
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
export function susunLembar(k: KasusEkspor, parts: string[]): string {
  const kode = lembarKode(k);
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
 * kode]"). A code marker in double brackets is not one. */
export const TANDA_DALAM =
  /(?<!\[)\[(?=[^\]\n]*(?:\b[CGHPS]-(?:[A-Z]\d+-)?\d+\b|\bhitungan\b|\bkode\b|\btabel\b|buku fakta))[^\]\n]*\](?!\])/gi;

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

/** The one rule the founder decided on 8 December 2026. */
export const EMAS_MENANG =
  "Bila aturan menulis bertentangan dengan contoh emas, contoh emas yang menang.";
const TABEL_KODE =
  "Baris berisi [[tabel:pertanyaan]], [[tabel:merek]], atau [[tabel:situs]] disalin persis pada tempatnya, sendirian di barisnya: kode memasang tabelnya, jadi jangan menulis tabel itu sendiri.";

/** The writer's text, as `recipe-report.ts` builds it (L3). */
export function dasarPenulis(writerSheet: string): string {
  return `${RULES_TEXT}\n\n=== lembar-temuan.md ===\n\n${writerSheet}\n\n=== contoh-emas.md ===\n\n${goldForWriter(GOLD_EXAMPLE)}`;
}

/** The writer's calls. `kira`: the visible characters expected, from the
 * report of 5 December for this clinic without its code-made parts. */
export const BAGIAN_NASKAH = [
  {
    langkah: "naskah-1",
    kira: 8_500,
    tugas:
      'Tulis bagian pertama laporan saja: judul, paragraf "Laporan ini menjawab ...", baris data, bagian 1 (Jawaban singkat), dan bagian 2 (Posisi klinik Anda). Berhenti sesudah bagian 2.',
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
      "Lanjutkan laporan di bawah tanpa mengulanginya. Tulis sisa bagian 3: Temuan 5 sampai temuan terakhir di lembar. Berhenti sesudah temuan terakhir.",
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
      'Lanjutkan laporan di bawah tanpa mengulanginya. Tulis bagian 6 (Bagaimana meningkatkan posisi klinik Anda di mata AI, dengan cek ulang) dan bagian 7 (Hal-hal yang belum menjadi prioritas). Berhenti sesudah bagian 7. Jangan menulis bagian 8, "Cara kerja dan batasnya", daftar isi, atau lampiran: Lampiran A dan Lampiran B dipasang kode.',
  },
] as const;

export function tugasPenulis(tugas: string, sudah: string): string {
  return `${tugas}\n${EMAS_MENANG}\n${TABEL_KODE}${sudah ? `\n\n=== BAGIAN YANG SUDAH DITULIS ===\n\n${sudah}` : ""}`;
}

export const SISTEM_PENYUNTING = `Anda penyunting laporan klinik Nuave. Aturan menulis:\n\n${RULES_TEXT}`;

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
  const scan = RULES_TEXT.slice(RULES_TEXT.indexOf("## 12. Pemindaian akhir"));
  const flags = codeCheck(input.writerSheet, input.bagian);
  return `CONTOH EMAS (laporan klinik lain, nama rekaan; acuan gaya yang diikuti penulis, bukan sumber fakta):\n\n${goldForWriter(GOLD_EXAMPLE)}\n\nLEMBAR TEMUAN (sumber fakta):\n\n${input.writerSheet}\n\nLAPORAN, paruh ${input.ke} dari ${input.dari} (hanya paruh ini yang Anda sunting):\n\n${input.bagian}\n\nTanda dari pemeriksaan kode:\n${JSON.stringify(flags)}\n\n${scan}\n\nBaca paruh laporan di atas dengan pemindaian akhir. Perbaiki setiap tanda yang benar dan setiap pelanggaran aturan yang Anda temukan, tanpa menambah fakta yang tidak ada di lembar. Penulis mengikuti contoh emas di atas: bila aturan menulis bertentangan dengan contoh emas, contoh emas yang menang, jadi hal seperti itu jangan diubah. Baris [[tabel:…]] jangan diubah. ${input.hasDecision ? "" : "Pengelola klinik tidak menanyakan keputusan apa pun; jangan menambah bagian jawaban atas keputusan. "}Keluarkan HANYA JSON: {"ganti":[{"lama":"teks persis dari laporan, cukup panjang supaya unik","baru":"teks pengganti"}]}. Paling banyak 20 pasangan.`;
}

/** The draft in two halves at a section heading: sections 1 to 3, and
 * the rest. A draft with no such heading is one half. */
export function paruhDraf(draft: string): string[] {
  const at = draft.search(/^##\s+4\./m);
  return at > 0 ? [draft.slice(0, at), draft.slice(at)] : [draft];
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

// ---- 3. Limits, the rehearsal, estimates and the brake ---------------

/** The E5 engine's output allowances (`RECIPE_LIMITS`), but for the plan. */
const JATAH = {
  // The E5 plan had 10,000; the plan is now an outline of up to 350
  // words, and 12,000 keeps its expected output under 55% of the cap.
  rencana: RECIPE_LIMITS.planTokens + 2_000,
  lembar: RECIPE_LIMITS.sheetPartTokens.b1,
  koreksi: RECIPE_LIMITS.fixTokens,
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
  usd: number;
  /** Dry mode: the expected seconds; paid mode: the measured ones. */
  detik: number;
  /** Only called when something earlier asks for it. */
  bersyarat?: boolean;
  catatan?: string;
};

export type Mode =
  { jenis: "kering" } | { jenis: "bayar"; batasUsd: number; model: ModelResep };

export type Status = "SIAP DIBACA" | "TERHENTI" | "GLADI";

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
  ukuran: { paket: number; tabel: number; berkas: number; sistem: number };
  /** Every prompt as sent (dry mode: with stand-in texts). */
  prompts: Array<{ langkah: string; teks: string }>;
  rencana: string | null;
  lembar: string | null;
  koreksi: { tanda: number; diterapkan: number; gagal: string[] } | null;
  draf: string | null;
  pasangan: { diterapkan: number; longgar: number; gagal: string[] } | null;
  /** Whether the editor finished both halves. A report can be assembled
   * without it, and then says so. */
  penyunting: "selesai" | "separuh" | "tidak jalan" | null;
  laporan: { title: string; markdown: string; catatanRakit: string[] } | null;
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
  const priorUsd = belanjaSebelumnya(buku);
  const kunci = `${buku}.lock`;
  let peringatanKunci: string | null = null;
  if (mode.jenis === "bayar") {
    // The rehearsal first, on this very state (answers already saved for
    // this commit are read, and cost nothing): no call is made while a
    // call would not fit, or while the brake would refuse a later call
    // when every earlier one costs what it is expected to.
    const plan = await jalan(
      { ...input, mode: { jenis: "kering" } },
      buku,
      simpan,
      priorUsd,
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
    peringatanKunci = ambilKunci(kunci);
  }
  try {
    const h = await jalan(input, buku, simpan, priorUsd, capUsd);
    if (peringatanKunci) h.peringatan.unshift(peringatanKunci);
    return h;
  } finally {
    if (mode.jenis === "bayar") rmSync(kunci, { force: true });
  }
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
  };
  const berhenti = (why: string) => {
    h.alasan.push(why);
    return h;
  };
  let cacheAt: number | null = null;
  /** Dry mode: the clock of the rehearsal, for the cache gap. */
  let gladiMs = 0;
  let cacheGladi: number | null = null;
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
        h.dipakaiUsd += answer.costUsd;
        tulis({ id, status: "selesai", usd: answer.costUsd, at });
        // A refusal is not an answer: its partial text never enters the
        // sheet or the report.
        const menolak = answer.meta?.stop === "refusal";
        const unreadable =
          !answer.cut && !menolak && !!opts.sah && !opts.sah(answer.text);
        const buruk = !!answer.cut || menolak || unreadable;
        // Saved at once, cut or not, with what the provider reported.
        tulisJawaban({
          langkah: p.langkah,
          kunci: sidik,
          coba: sudah + coba,
          text: answer.text,
          cut: buruk,
          costUsd: answer.costUsd,
          ms,
          maxTokens: call.maxTokens,
          ...(answer.meta ? { meta: answer.meta } : {}),
          at,
        });
        if (p.cached) cacheAt = now();
        row.usd = answer.costUsd;
        row.status = buruk ? "gagal" : "dipanggil";
        if (answer.cut)
          row.catatan = `jawaban terpotong pada batas keluaran (teks ${answer.text.length} karakter tersimpan)`;
        else if (menolak) row.catatan = "model menolak menjawab (refusal)";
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
    `${pengganti("rencana", 2_600)}\nMINTA: (pengganti)`,
  );
  if (plan === null) return h;
  h.rencana = plan;
  const diminta =
    mode.jenis === "kering" && !/MINTA:\s*[CGH]-/.test(plan)
      ? pengganti("teks utuh yang diminta", 24_000)
      : teksDiminta(plan, bahan.pack.full);
  const parts: string[] = [];
  for (const b of BAGIAN_LEMBAR) {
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
  let lembar = susunLembar(kasus, parts);

  // Code checks the sheet's counts; flags go back once.
  const tandaLembar = cekFakta({
    laporan: sheetForWriter(lembar),
    kasus: kasusUntukCek(kasus),
  }).tanda.filter((t) => t.jenis.startsWith("hitungan"));
  if (KOREKSI_LEMBAR && (tandaLembar.length || mode.jenis === "kering")) {
    const bagian = parts.join("\n\n");
    const answer = await panggil(
      opus("koreksi-lembar", promptKoreksi({ bagian, tanda: tandaLembar })),
      "koreksi",
      harapKeluar("penyelidik", 2_000),
      '{"ganti":[]}',
      { sah: (t) => readPairs(t) !== null, bersyarat: true },
    );
    if (answer === null) return h;
    const fixed = terapkanPasangan(lembar, readPairs(answer) ?? []);
    lembar = fixed.text;
    h.koreksi = {
      tanda: tandaLembar.length,
      diterapkan: fixed.diterapkan,
      gagal: fixed.gagal,
    };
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
    tulisan.push(answer.trim());
  }
  h.draf = `${tulisan.join("\n\n")}\n`;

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
      { sah: (t) => readPairs(t) !== null },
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
    const applied = terapkanPasangan(finalText, readPairs(answer) ?? []);
    finalText = applied.text;
    pasangan.diterapkan += applied.diterapkan;
    pasangan.longgar += applied.longgar;
    pasangan.gagal.push(...applied.gagal);
  }
  h.pasangan = pasangan;
  if (mode.jenis === "kering") return h;

  // Assembly by code, the checker apart, then the verdict.
  h.laporan = rakitLaporan(kasus, finalText);
  // Lampiran A and B are code's own text and the raw answers: the checker
  // reads the prose before them (line numbers stay the report's).
  const lampiran = h.laporan.markdown.indexOf("\n## Lampiran A. ");
  h.cek = cekFakta({
    laporan:
      lampiran >= 0
        ? h.laporan.markdown.slice(0, lampiran)
        : h.laporan.markdown,
    kasus: kasusUntukCek(kasus),
  });
  const kurang = belumSiap(kasus, h.laporan.markdown);
  if (kurang.length)
    return berhenti(`laporan belum lengkap: ${kurang.join("; ")}`);
  h.status = "SIAP DIBACA";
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
    if (!code && /ChatGPT/i.test(head) && hitung) {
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

const KEPALA = {
  pertanyaan: "| Pertanyaan | ChatGPT | Ringkasan AI Google |",
  merek: "| Klinik | ChatGPT | Ringkasan AI Google |",
  situs: "| Situs | Dikutip ChatGPT |",
} as const;

/** Where a table goes when the writer dropped its marker: the question
 * table closes section 2, the brand and site tables close section 4. */
const SISIP = { pertanyaan: 3, merek: 5, situs: 5 } as const;

/** The assembly: code tables, the AI Overview mock-up, Lampiran A and B
 * (`fakta-rakit.ts`). A table whose marker the writer dropped is put in
 * by section, whatever table the writer wrote itself. */
export function rakitLaporan(
  kasus: KasusEkspor,
  finalText: string,
): NonNullable<HasilResep["laporan"]> {
  const kr: KasusRakit = {
    clinic: kasus.intake.name,
    area: kasus.intake.area.name,
    questions: kasus.questions,
    jawaban: { chatgpt: kasus.chatgpt, google: kasus.google },
    nameForms: kasus.nameForms,
    askedOn: indonesianDate(kasus.askedAt),
  };
  const catatan: string[] = [];
  // The writer may not write an appendix, nor the gold example's section
  // 8 ("Cara kerja dan batasnya"): anything from one on is code's.
  const ekor =
    /^#{1,3}[ \t]*(?:(?:\d+\.[ \t]*)?Lampiran\b|8\.[ \t]|(?:\d+\.[ \t]*)?Cara kerja\b)[\s\S]*$/m;
  if (/^#{1,3}[ \t]*(?:8\.[ \t]|(?:\d+\.[ \t]*)?Cara kerja\b)/m.test(finalText))
    catatan.push(
      'penulis menulis bagian 8 atau "Cara kerja": dibuang, Lampiran A dari kode yang dipakai',
    );
  const bersih = buangTabelPenulis(
    finalText.replace(ekor, "").trimEnd(),
    kasus,
  );
  catatan.push(...bersih.catatan);
  let teks = bersih.teks;
  for (const nama of ["pertanyaan", "merek", "situs"] as const) {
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
  // The mock-up shows the answer code chose, after the paragraph that
  // explains the AI Overview, as the engine places it.
  const id = pilihRingkasan(kasus);
  let body = placeOverview(teks);
  if (!body.includes(OVERVIEW_MARKER))
    catatan.push(
      "paragraf penjelasan Ringkasan AI Google tidak ditemukan: gambar tiruan tidak dipasang",
    );
  body = body.replace(
    OVERVIEW_MARKER,
    id ? `[[ringkasan-ai-google:${id}]]` : "",
  );
  const r = rakit(body, kasus.book, kr);
  // The mock-up as a quoted block, so the Markdown and the page show it.
  const mock = r.overview
    ? [
        `> **Ringkasan AI Google** untuk pencarian “${r.overview.query}”`,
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
    catatanRakit: [
      ...catatan,
      ...r.problems.map((p) =>
        p.kind === "section"
          ? `bagian wajib tidak ada: ${p.name}`
          : JSON.stringify(p),
      ),
    ],
  };
}

/**
 * What a finished report still lacks; empty when it is ready to read:
 * the seven sections, every question in the question table, the three
 * code tables, both appendices, and no leftover marker, stand-in or
 * internal key.
 */
export function belumSiap(kasus: KasusEkspor, markdown: string): string[] {
  const out: string[] = [];
  const body = markdown.split(/^## Lampiran A\b/m)[0] ?? "";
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
  if (!/^## Lampiran A\. /m.test(markdown)) out.push("Lampiran A tidak ada");
  if (!/^## Lampiran B\. /m.test(markdown)) out.push("Lampiran B tidak ada");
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
 * and one technical retry on the costliest call. */
export function biayaSelesai(h: HasilResep) {
  const rows = h.baris.filter((b) => b.coba === 1);
  const harap = rows.reduce((s, b) => s + b.perkiraanUsd, 0);
  const terburuk = rows.reduce((s, b) => s + b.terburukUsd, 0);
  const mahal = rows.reduce(
    (m, b) => (b.perkiraanUsd > m.perkiraanUsd ? b : m),
    rows[0],
  );
  const ulang = mahal?.perkiraanUsd ?? 0;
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

export function ringkasanResep(h: HasilResep): string {
  const b = biayaSelesai(h);
  const rem = batasMinimum(h);
  const lines = [
    `# Resep emas: pesanan ${h.orderId}`,
    "",
    `- **Status: ${h.status}**${h.alasan.length ? `. ${h.alasan.join("; ")}` : ""}`,
    `- Mode: ${h.mode === "kering" ? "kering (gladi; tidak ada model yang dipanggil)" : "bayar"}`,
    `- Commit kode: ${h.commit}`,
    `- Bahan penyelidik (karakter): sistem ${h.ukuran.sistem}; paket bukti ${h.ukuran.paket}; tabel buku fakta ${h.ukuran.tabel}; berkas saran ${h.ukuran.berkas}`,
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
      "Jalur penulis (GLM) pertama kali dipakai di naskah-1; alat ini tidak punya panggilan uji tanpa biaya untuk kedua penyedia, jadi sebelum jalan bayar hanya keberadaan kedua kunci yang dicek.",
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
        ? `Koreksi lembar: ${h.koreksi.tanda} tanda hitungan dari pemeriksa kode; ${h.koreksi.diterapkan} pasangan diterapkan, ${h.koreksi.gagal.length} tidak ditemukan.`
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

export function halamanLaporan(title: string, markdown: string): string {
  const body = renderToStaticMarkup(
    createElement(Markdown, { remarkPlugins: [remarkGfm] }, markdown),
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
    const nama = h.status === "SIAP DIBACA" ? "laporan" : "laporan-BELUM-SIAP";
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
