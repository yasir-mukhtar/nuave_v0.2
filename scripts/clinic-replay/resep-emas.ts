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
 *    bundles as material (`bahanPenyelidik`).
 * 2. Investigator (the E5 investigator's system text, model and call
 *    settings; the material cached): a plan, then the sheet in four parts.
 *    Every count comes from the fact book table; each part ends with a
 *    "Catatan sumber" block (sentence fragment and fact book key), which
 *    code strips before the writer sees the sheet.
 * 3. Writer, as `recipe-report.ts` builds it (rules, sheet, gold example),
 *    two calls, ONE draft.
 * 4. Editor, as the E5 L5: replacement pairs applied by code.
 * 5. Code: tables, the AI Overview mock-up and both appendices
 *    (`fakta-rakit.ts`), then the fact checker writes `perlu-dilihat.md`
 *    apart. Nothing of it is applied to the text.
 *
 * No model checks or holds anything. A call is tried again only for a
 * technical failure (the call threw, or its answer stopped at the output
 * allowance), once, never for its content. Each call has the engine's
 * time limit (240 seconds); a call over 192 seconds is marked.
 *
 * Dry mode (the default) calls nothing: it builds every prompt (later
 * ones with stand-in texts of the expected size), and lists sizes, the
 * estimated and the worst-case cost and the expected time per call.
 * Paid mode checks the brake before every call: what the order already
 * spent in this tool (its spend book, shared by all runs) plus this
 * call's worst case must stay within the cap (USD 3.00 at most).
 */
import { appendFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

import {
  FAKTA_CALL_MS,
  FAKTA_GLM_SPEED_TOKENS_PER_S,
  FAKTA_SPEED_TOKENS_PER_S,
  FAKTA_TARGET_MS,
  faktaReadMs,
  L5_TOKENS,
  MODEL_PRICES,
} from "../../src/lib/clinic-report/call-table";
import {
  bacaCatatan,
  cekFakta,
  perluDilihat,
  type CatatanSumber,
  type HasilCek,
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
  applyPairs,
  codeCheck,
  goldForWriter,
  INVESTIGATOR_SYSTEM,
  OVERVIEW_MARKER,
  PLAN_PROMPT,
  placeOverview,
  readPairs,
  RECIPE_LIMITS,
  RULES_TEXT,
  sheetForWriter,
} from "../../src/lib/clinic-report/recipe-report";
import { GOLD_EXAMPLE } from "../../src/lib/clinic-report/recipe-texts";
import { indonesianDate } from "../../src/lib/clinic-report/report-steps";
import { kasusUntukCek, type KasusEkspor } from "./kasus-ekspor";
import { batasTerburuk, belanjaSebelumnya } from "./lanjut-lokal";
import { FIXTURES } from "./load";

/** The most one order may spend in this tool, over all its runs. */
export const MAX_USD = 3;
/** Tries of one call: the call, and one more after a technical failure. */
export const MAX_COBA = 2;
/** The marker each sheet part ends its prose with. */
export const TANDA_CATATAN = "=== CATATAN SUMBER ===";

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
};
export type ModelResep = Record<Peran, (p: Panggilan) => Promise<Jawaban>>;

// ---- 1. The material -------------------------------------------------

const ENGINES = [
  ["chatgpt", "ChatGPT"],
  ["google", "Ringkasan AI Google"],
] as const;

/**
 * The fact book as a table a person can read: per question and engine,
 * what is counted in words, with the key of every number. Brands, sites
 * and first-named clinics with a count of 0 are left out (said once in
 * the table's own rules).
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
  const named = (
    prefix: string,
    kind: "merek" | "situs" | "pertama",
    cap = 99,
  ) =>
    Object.entries(f)
      .filter(([key, v]) => key.startsWith(`${prefix}.${kind}:`) && v.x > 0)
      .map(([key, v]) => ({
        nama: key.slice(`${prefix}.${kind}:`.length),
        v,
      }))
      .filter((r) => kind !== "pertama" || r.nama !== "sendiri")
      .sort((a, b) => b.v.x - a.v.x || (a.nama < b.nama ? -1 : 1))
      .slice(0, cap)
      .map((r) => `${r.nama} ${r.v.x} dari ${r.v.y}`)
      .join("; ");
  const forms = [
    ...new Set(
      (k.nameForms?.classes ?? [])
        .filter((c) => c.class === "klinik_ini")
        .map((c) => c.name),
    ),
  ];
  const o: string[] = [
    "## TABEL BUKU FAKTA (hitungan kode)",
    "",
    "Semua hitungan di lembar diambil dari tabel ini. Setiap angka punya kunci: `mesin.lingkup.ukuran`. Mesin: `chatgpt` atau `google` (Ringkasan AI Google). Lingkup: kode pertanyaan (`P1`), `tanpa_nama` (semua pertanyaan yang tidak menyebut nama klinik), atau `bernama` (pertanyaan yang menyebut nama klinik).",
    "",
    "Yang dihitung, dengan kata-kata:",
    `- \`sendiri\` (disebut): jawaban yang MENYEBUT klinik ini di teks jawabannya, dengan salah satu bentuk nama berikut: ${forms.length ? forms.join("; ") : k.intake.name}. Alamat situs dan teks tautan tidak dihitung sebagai sebutan.`,
    "- `label_tautan`: jawaban yang memuat nama klinik hanya sebagai teks tautan atau alamat situs, tidak di teks jawabannya. Ini BUKAN disebut.",
    "- `kartu_sendiri` (ChatGPT): jawaban yang menampilkan klinik ini di daftar kartu klinik di samping jawaban.",
    "- `merek:<nama>`: jawaban yang menyebut klinik lain itu di teks jawabannya.",
    "- `pertama:<nama>` (ChatGPT): jawaban tempat klinik itu disebut PALING AWAL; `pertama:sendiri` untuk klinik ini. Untuk Google ukuran ini tidak dihitung.",
    "- `situs:<host>`: jawaban yang MENGUTIP atau menautkan situs itu. Mengutip situs bukan menyebut nama.",
    "- `tanpa_situs` (ChatGPT): jawaban yang tidak mengutip situs apa pun.",
    '- `muncul` (Google): pencarian yang memunculkan Ringkasan AI Google. Penyebut hitungan Google lain adalah jumlah kali Ringkasan AI muncul; kalau tidak muncul sama sekali, tertulis "tidak muncul".',
    "- `peta` (Google): pencarian yang menampilkan peta; `peta_sendiri`: dari peta yang tampil itu, berapa yang memuat klinik ini.",
    "- `pertanyaan_sendiri`: berapa pertanyaan dari kelompok itu yang paling sedikit satu jawabannya menyebut klinik ini.",
    "- `tidak_terambil`: jawaban yang gagal diambil (tidak masuk penyebut mana pun).",
    '- Merek, situs, atau "disebut pertama" yang tidak tertulis di satu baris bernilai 0 di sana, atau lebih kecil dari yang tertulis untuk situs yang dipotong. Jangan menulis angka untuk yang tidak tertulis.',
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
      );
      if (f[`${p}.label_tautan`]?.x)
        o.push(
          `| ${p}.label_tautan | nama klinik hanya di teks tautan (${name}), ${label} | ${xy(`${p}.label_tautan`)} |`,
        );
      if (e === "chatgpt")
        o.push(
          `| ${p}.kartu_sendiri | kartu klinik ini tampil di samping jawaban ChatGPT, ${label} | ${xy(`${p}.kartu_sendiri`)} |`,
          `| ${p}.pertama:sendiri | klinik ini disebut paling awal di jawaban ChatGPT, ${label} | ${xy(`${p}.pertama:sendiri`)} |`,
          `| ${p}.tanpa_situs | jawaban ChatGPT tanpa kutipan situs, ${label} | ${xy(`${p}.tanpa_situs`)} |`,
        );
      o.push(
        `| ${p}.situs:${hostOfSite(k)} | ${name} mengutip situs klinik ini, ${label} | ${xy(`${p}.situs:${hostOfSite(k)}`)} |`,
      );
    }
  o.push("", "### B. Merek lain dan situs per kelompok pertanyaan", "");
  for (const cohort of ["tanpa_nama", "bernama"] as const)
    for (const [e, name] of ENGINES) {
      const p = `${e}.${cohort}`;
      if (!f[`${p}.sendiri`]) continue;
      const brands = Object.entries(f)
        .filter(([key, v]) => key.startsWith(`${p}.merek:`) && v.x > 0)
        .sort((a, b) => b[1].x - a[1].x)
        .slice(0, 14)
        .map(
          ([key, v]) =>
            `${key.slice(`${p}.merek:`.length)} ${v.x} dari ${v.y} (di ${new Set(v.ids.map((id) => id.split("-")[1])).size} pertanyaan)`,
        );
      o.push(
        `- ${name}, ${cohort === "tanpa_nama" ? "tanpa nama" : "bernama"}, merek disebut [kunci \`${p}.merek:<nama>\`]: ${brands.join("; ") || "tidak ada"}.`,
        `- ${name}, ${cohort === "tanpa_nama" ? "tanpa nama" : "bernama"}, situs dikutip [kunci \`${p}.situs:<host>\`]: ${named(p, "situs", 12) || "tidak ada"}.`,
      );
      if (e === "chatgpt")
        o.push(
          `- ChatGPT, ${cohort === "tanpa_nama" ? "tanpa nama" : "bernama"}, disebut paling awal [kunci \`${p}.pertama:<nama>\`]: ${named(p, "pertama", 8) || "tidak ada"}.`,
        );
    }
  o.push(
    "",
    "### C. Per pertanyaan",
    "",
    "Kunci tiap angka di bawah: `chatgpt.<kode>.` atau `google.<kode>.` diikuti `sendiri` (disebut), `kartu_sendiri` (kartu), `pertama:sendiri` atau `pertama:<nama>` (paling awal), `label_tautan` (hanya teks tautan), `tanpa_situs` (tanpa kutipan situs), `merek:<nama>` (merek), `situs:<host>` (situs), `muncul`, `peta`, `peta_sendiri`. Ukuran yang tidak tertulis di satu baris bernilai 0 di sana.",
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
      const b = named(cg, "merek");
      if (b) o.push(`  - merek: ${b}.`);
      const fr = named(cg, "pertama");
      if (fr) o.push(`  - paling awal: ${fr}.`);
      const st = named(cg, "situs", 8);
      if (st) o.push(`  - situs dikutip: ${st}.`);
    }
    const g = `google.${c}`;
    if (f[`${g}.sendiri`]) {
      o.push(
        `- Ringkasan AI Google: muncul ${xy(`${g}.muncul`)} pencarian; disebut ${xy(`${g}.sendiri`)}; peta tampil ${xy(`${g}.peta`)}; klinik ini di peta ${f[`${g}.peta_sendiri`]?.y ? xy(`${g}.peta_sendiri`) : "(peta tidak tampil)"}${lebih("hanya teks tautan", `${g}.label_tautan`)}.`,
      );
      const b = named(g, "merek");
      if (b) o.push(`  - merek: ${b}.`);
      const st = named(g, "situs", 4);
      if (st) o.push(`  - situs dirujuk: ${st}.`);
    }
  }
  return o.join("\n");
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

// ---- 2. The texts sent to the models ---------------------------------

/** The E5 investigator's system text, with the rules of this recipe. */
export const SISTEM_PENYELIDIK = `${INVESTIGATOR_SYSTEM}

=== ATURAN TAMBAHAN UNTUK LEMBAR INI (menang bila bertentangan dengan aturan di atas) ===
1. Hitungan. Setiap hitungan "x dari y" di lembar diambil dari TABEL BUKU FAKTA di paket bukti, persis nilainya dan persis maknanya (yang dihitung tertulis di tabel). Jangan menghitung sendiri, jangan menjumlah, mengurangi, atau menggabung baris tabel. Kalau hitungan yang Anda perlukan tidak ada di tabel, tulis kalimatnya tanpa angka hitungan dan tunjuk buktinya lewat nomor bukti. Aturan ini menggantikan butir "Kalau Anda menghitung dari bukti" di atas.
2. Angka ditulis biasa di dalam kalimat ("3 dari 5 jawaban"), tanpa kunci dan tanpa tanda rujukan apa pun.
3. Kata harus cocok dengan yang dihitung. "Menyebut" hanya untuk baris disebut. "Mengutip situs" hanya untuk baris situs dikutip. "Kartu" hanya untuk baris kartu. "Disebut paling awal" hanya untuk baris itu. Hitungan disebut memakai semua bentuk nama di daftar bentuk nama, jadi jangan menulisnya sebagai hitungan satu ejaan nama.
4. Harga, jam buka, rating, dan jumlah ulasan hanya ditulis bila tertulis di bukti yang Anda sebut di kalimat yang sama, disalin persis.
5. Berkas saran. Bagian "BERKAS SARAN DARI KODE" memuat kekurangan yang sudah dibuktikan kode. Setiap berkas wajib Anda pertimbangkan saat menyusun temuan dan tiga hal yang perlu dikerjakan. Berkas adalah bahan, bukan naskah: saran tetap nasihat Anda sebagai konsultan. Berkas yang tidak Anda jadikan salah satu dari tiga hal disebut di bagian 11 dengan alasannya.
6. Tiga hal yang perlu dikerjakan ditulis sebagai nasihat konsultan. Setiap hal: judul berupa tindakan; satu baris miring tentang siapa yang mengerjakan; "**Mengapa pertama.**" (lalu kedua, ketiga) yang merujuk temuan; "**Yang dikerjakan:**" berupa butir; "**Cara memeriksa:**" berupa butir.
7. Penilaian. Kalimat yang berisi dugaan, tafsir sebab, atau pertimbangan Anda diawali "Penilaian kami" atau "Dugaan kami". Yang diamati tidak diberi tanda itu.
8. Tabel dan lampiran dipasang kode. Di bagian 6 tulis simpulan dan angka ringkasannya, lalu satu baris yang isinya persis [[tabel:pertanyaan]]. Di bagian 7 tulis simpulan dan pilarnya, lalu baris [[tabel:merek]] dan baris [[tabel:situs]]. Jangan menulis ketiga tabel itu sendiri. Bagian 12 (Lampiran A) tidak ditulis.
9. Catatan sumber. Di akhir setiap jawaban Anda, sesudah seluruh bagian lembar yang diminta, tulis satu baris yang isinya persis "${TANDA_CATATAN}", lalu satu baris untuk setiap hitungan "x dari y" yang Anda pakai di jawaban itu, dengan bentuk:
potongan kalimat persis dari lembar yang memuat angkanya (6 sampai 14 kata) || kunci tabel
Contoh: ChatGPT menyebut klinik ini di 3 dari 5 jawaban || chatgpt.P2.sendiri
Catatan ini tidak dibaca penulis dan tidak tampil di laporan.`;

/** The most follow-up text sent with every sheet call (the engine sends
 * each asked text up to 12,000 characters; here all of them together are
 * also capped, because they travel uncached with every call). */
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

/** The four parts of the sheet (the engine writes it in two; four keep
 * every call well inside its time limit). `teksUtuh`: the full texts the
 * plan asked for travel uncached, so they go only with the two calls that
 * write the findings, where a quote is checked against its whole text. */
export const BAGIAN_LEMBAR = [
  {
    langkah: "lembar-1",
    teksUtuh: false,
    tugas:
      "Langkah 2a. Tulis bagian 1 sampai 7 dari kerangka lembar temuan (Data laporan sampai Siapa yang disebut), dalam Markdown. Tulis bagian itu saja, lalu catatan sumbernya.",
    kira: 11_000,
  },
  {
    langkah: "lembar-2",
    teksUtuh: true,
    tugas:
      "Langkah 2b. Tulis awal bagian 8 dari kerangka: judul bagian, pengantar singkatnya, lalu Temuan 1 sampai Temuan 4 dari rencana Anda, dalam Markdown, melanjutkan bagian di atas tanpa mengulangnya. Kalau rencana Anda berisi kurang dari lima temuan, itu tidak cukup: kerangka meminta lima sampai sembilan. Tulis bagian itu saja, lalu catatan sumbernya.",
    kira: 10_500,
  },
  {
    langkah: "lembar-3",
    teksUtuh: true,
    tugas:
      "Langkah 2c. Tulis sisa bagian 8: Temuan 5 sampai temuan terakhir (paling banyak Temuan 9), dalam Markdown, melanjutkan bagian di atas tanpa mengulangnya. Tulis bagian itu saja, lalu catatan sumbernya.",
    kira: 10_500,
  },
  {
    langkah: "lembar-4",
    teksUtuh: false,
    tugas:
      "Langkah 2d. Tulis bagian 9 sampai 11 dari kerangka (Tiga hal yang perlu dikerjakan, Cek ulang, Hal-hal yang belum menjadi prioritas), dalam Markdown, melanjutkan bagian di atas tanpa mengulangnya. Bagian 12 tidak ditulis. Tulis bagian itu saja, lalu catatan sumbernya.",
    kira: 9_500,
  },
] as const;

export function promptLembar(input: {
  plan: string;
  /** Null: this part is written without the asked full texts. */
  diminta: string | null;
  sebelumnya: string[];
  tugas: string;
}): string {
  const before = input.sebelumnya.length
    ? `Bagian lembar yang sudah Anda tulis:\n\n${input.sebelumnya.join("\n\n")}\n\n`
    : "";
  const asked =
    input.diminta === null
      ? ""
      : `Teks utuh yang Anda minta:\n${input.diminta || "(tidak ada)"}\n\n`;
  return `Rencana Anda dari langkah 1:\n${input.plan}\n\n${asked}${before}${input.tugas}`;
}

/** One sheet answer: the prose, and its source notes. A part with no
 * marker has no notes; any line shaped like a note is still removed. */
export function pisahCatatan(answer: string): {
  lembar: string;
  catatan: CatatanSumber[];
  adaTanda: boolean;
} {
  const at = answer.indexOf(TANDA_CATATAN);
  const body = at >= 0 ? answer.slice(0, at) : answer;
  const notes = at >= 0 ? answer.slice(at + TANDA_CATATAN.length) : "";
  const stray: string[] = [];
  const lembar = body
    .split("\n")
    .filter((line) => {
      const isNote = /\|\|\s*`?(?:chatgpt|google|jawaban|halaman)\./.test(line);
      if (isNote) stray.push(line);
      return !isNote;
    })
    .join("\n")
    .trim();
  return {
    lembar,
    catatan: bacaCatatan(`${notes}\n${stray.join("\n")}`),
    adaTanda: at >= 0,
  };
}

/** The sheet as the writer gets it: no evidence numbers (the engine's
 * `sheetForWriter`), no "[kode]" or "[tabel]" tags, no source notes. */
export function lembarUntukPenulis(sheet: string): string {
  return sheetForWriter(pisahCatatan(sheet).lembar).replace(
    /\s*\[(?:kode|tabel|buku fakta)[^\]]*\]/gi,
    "",
  );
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
export const TUGAS_PENULIS = {
  satu: `Tulis bagian pertama laporan saja: judul, paragraf "Laporan ini menjawab ...", baris data, bagian 1 (Jawaban singkat), bagian 2 (Posisi klinik Anda), dan bagian 3 (Mengapa hasilnya seperti ini, semua temuan). Berhenti sesudah temuan terakhir.\n${EMAS_MENANG}\n${TABEL_KODE}`,
  dua: (w1: string) =>
    `Lanjutkan laporan di bawah tanpa mengulanginya. Tulis bagian 4 (Siapa yang disebut), bagian 5 (Apa kata AI tentang klinik Anda), bagian 6 (Bagaimana meningkatkan posisi klinik Anda di mata AI, dengan cek ulang), dan bagian 7 (Hal-hal yang belum menjadi prioritas). Berhenti sesudah bagian 7: Lampiran A dan Lampiran B dipasang kode.\n${EMAS_MENANG}\n${TABEL_KODE}\n\n=== BAGIAN YANG SUDAH DITULIS ===\n\n${w1}`,
};

export const SISTEM_PENYUNTING = `Anda penyunting laporan klinik Nuave. Aturan menulis:\n\n${RULES_TEXT}`;

/** The editor's request, as the E5 L5 (no model checker's flags: there
 * is none in this recipe). */
export function promptPenyunting(input: {
  writerSheet: string;
  draft: string;
  hasDecision: boolean;
}): string {
  const scan = RULES_TEXT.slice(RULES_TEXT.indexOf("## 12. Pemindaian akhir"));
  const flags = codeCheck(input.writerSheet, input.draft);
  return `LEMBAR TEMUAN (sumber fakta):\n\n${input.writerSheet}\n\nLAPORAN:\n\n${input.draft}\n\nTanda dari pemeriksaan kode:\n${JSON.stringify(flags)}\n\n${scan}\n\nBaca seluruh laporan dengan pemindaian akhir di atas. Perbaiki setiap tanda yang benar dan setiap pelanggaran aturan yang Anda temukan, tanpa menambah fakta yang tidak ada di lembar. Penulis mengikuti contoh emas: bila aturan menulis bertentangan dengan contoh emas, contoh emas yang menang, jadi hal seperti itu jangan diubah. Baris [[tabel:…]] jangan diubah. ${input.hasDecision ? "" : "Pengelola klinik tidak menanyakan keputusan apa pun; jangan menambah bagian jawaban atas keputusan. "}Keluarkan HANYA JSON: {"ganti":[{"lama":"teks persis dari laporan, cukup panjang supaya unik","baru":"teks pengganti"}]}. Paling banyak 40 pasangan.`;
}

// ---- 3. Limits, estimates and the brake ------------------------------

const SPEED: Record<Peran, number> = {
  penyelidik: FAKTA_SPEED_TOKENS_PER_S,
  penulis: FAKTA_GLM_SPEED_TOKENS_PER_S,
  penyunting: FAKTA_SPEED_TOKENS_PER_S,
};
/** The E5 engine's output allowances (`RECIPE_LIMITS`). */
const JATAH: Record<string, number> = {
  rencana: RECIPE_LIMITS.planTokens,
  lembar: RECIPE_LIMITS.sheetPartTokens.b1,
  penulis: RECIPE_LIMITS.writerTokens,
  // The current engine's final reader allowance (16,000), below the E5
  // editor's 24,000: the 5 December editor used about 14,000.
  penyunting: Math.min(RECIPE_LIMITS.editorTokens, L5_TOKENS),
};
const masuk = (p: Pick<Panggilan, "system" | "cached" | "user">) =>
  (p.system?.length ?? 0) + (p.cached?.length ?? 0) + p.user.length;

/**
 * The output allowance of a call: the E5 engine's own for that kind of
 * call, and never more than can be written inside the 240-second limit
 * after the input is read, at the engine's guard speed.
 */
export function jatahKeluar(
  jenis: keyof typeof JATAH,
  peran: Peran,
  inputChars: number,
): number {
  const ms = FAKTA_CALL_MS - faktaReadMs(inputChars);
  const fits = ms > 0 ? Math.floor((ms / 1000) * SPEED[peran]) : 0;
  return Math.max(1, Math.min(JATAH[jenis], fits));
}

/** Characters a token, measured on this order's own calls (AC-07): the
 * analyst 1.75, the writer 2.9. */
const CHARS_PER_TOKEN: Record<Peran, number> = {
  penyelidik: 1.75,
  penulis: 2.9,
  penyunting: 1.75,
};
/** A cached text is written at twice the input price and read at a
 * twentieth of it (the bound reads it at a tenth, as the engine does). */
const CACHE = { tulis: 2, baca: 0.05, bacaBatas: 0.1 };

/** The estimated cost of a call that writes `keluar` output tokens. */
export function perkiraanUsd(p: Panggilan, keluar: number): number {
  const price = MODEL_PRICES[MODEL[p.peran]];
  const cpt = CHARS_PER_TOKEN[p.peran];
  const prefix = p.cached ? (p.system?.length ?? 0) + p.cached.length : 0;
  const plain = masuk(p) - prefix;
  const tokens =
    plain / cpt + (prefix / cpt) * (p.cacheWarm ? CACHE.baca : CACHE.tulis);
  return (
    (tokens * price.inputPerM +
      Math.min(keluar, p.maxTokens) * price.outputPerM) /
    1_000_000
  );
}

/** The worst case the brake checks: every output token allowed, the
 * input at 1.5 characters a token (`batasTerburuk`), a cold cache
 * written at twice the price. */
export function terburukUsd(p: Panggilan): number {
  const prefix = p.cached ? (p.system?.length ?? 0) + p.cached.length : 0;
  const chars =
    masuk(p) -
    prefix +
    Math.ceil(prefix * (p.cacheWarm ? CACHE.bacaBatas : CACHE.tulis));
  return batasTerburuk(MODEL[p.peran], chars, p.maxTokens);
}

/** One row of the cost and time table. */
export type Baris = {
  langkah: string;
  peran: Peran;
  model: string;
  /** `rencana`: dry mode, nothing sent; `dipanggil`; `ditolak`: refused by
   * the brake, nothing sent; `gagal`: a technical failure. */
  status: "rencana" | "dipanggil" | "ditolak" | "gagal";
  coba: number;
  masuk: number;
  tembolok: number;
  maxTokens: number;
  perkiraanUsd: number;
  terburukUsd: number;
  usd: number;
  /** Dry mode: the expected seconds; paid mode: the measured ones. */
  detik: number;
  lewatTarget: boolean;
  catatan?: string;
};

export type Mode =
  { jenis: "kering" } | { jenis: "bayar"; batasUsd: number; model: ModelResep };

export type HasilResep = {
  orderId: string;
  mode: Mode["jenis"];
  commit: string;
  baris: Baris[];
  berhenti: string | null;
  dipakaiUsd: number;
  priorUsd: number;
  capUsd: number;
  ukuran: { paket: number; tabel: number; berkas: number; sistem: number };
  /** Every prompt as sent (dry mode: with stand-in texts). */
  prompts: Array<{ langkah: string; teks: string }>;
  rencana: string | null;
  lembar: string | null;
  catatan: CatatanSumber[];
  bagianTanpaCatatan: string[];
  draf: string | null;
  pasangan: { diterapkan: number; gagal: string[] } | null;
  laporan: { title: string; markdown: string; masalahRakit: string[] } | null;
  cek: HasilCek | null;
};

/** Stand-in texts of dry mode, of the expected size (never a report). */
const pengganti = (label: string, chars: number) =>
  `(${label}: pengganti mode kering, kira-kira ${chars} karakter) `.padEnd(
    chars,
    "·",
  );
/** Expected output tokens: visible characters and thinking, from the E5
 * engine's own calls on this clinic (about 1.05 tokens a character for
 * the analyst), and the writer's two calls of 5 December. */
const KELUAR = {
  rencana: 2_500,
  lembar: (chars: number) => Math.round((chars + 1_500) * 1.05),
  penulis: 14_000,
  penyunting: 12_000,
};

export function bukuBelanjaResep(orderId: string): string {
  return resolve(join(FIXTURES, orderId, "resep-emas", "belanja.jsonl"));
}

export async function jalankanResep(input: {
  kasus: KasusEkspor;
  mode: Mode;
  /** The git commit of the code that runs (the summary records it). */
  commit: string;
  /** The order's spend book; default `bukuBelanjaResep(orderId)`. */
  bukuBelanja?: string;
  now?: () => number;
}): Promise<HasilResep> {
  const { kasus, mode } = input;
  const buku = input.bukuBelanja ?? bukuBelanjaResep(kasus.orderId);
  // A cap that is not a number would switch the brake off.
  if (
    mode.jenis === "bayar" &&
    !(Number.isFinite(mode.batasUsd) && mode.batasUsd > 0)
  )
    throw new Error(
      `Batas USD tidak sah: ${String(mode.batasUsd)}. Tidak ada yang dijalankan.`,
    );
  const capUsd =
    mode.jenis === "bayar" ? Math.min(mode.batasUsd, MAX_USD) : MAX_USD;
  const priorUsd = belanjaSebelumnya(buku);
  const kunci = `${buku}.lock`;
  if (mode.jenis === "bayar") {
    // Before anything is sent: would the brake refuse a later call when
    // every earlier one costs what it is expected to? Then no call is
    // made at all, instead of paying for a report that cannot finish.
    const plan = await jalan(
      { ...input, mode: { jenis: "kering" } },
      buku,
      0,
      capUsd,
    );
    let spent = priorUsd;
    for (const b of plan.baris) {
      if (spent + b.terburukUsd > capUsd)
        throw new Error(
          `Tidak dijalankan: menurut perkiraan, rem akan menolak langkah ${b.langkah} (terpakai kira-kira USD ${spent.toFixed(2)} + biaya terburuk USD ${b.terburukUsd.toFixed(2)} melewati batas USD ${capUsd.toFixed(2)}). Tidak ada panggilan yang dibuat.`,
        );
      spent += b.perkiraanUsd;
    }
    mkdirSync(dirname(kunci), { recursive: true });
    try {
      writeFileSync(kunci, `${process.pid} ${new Date().toISOString()}\n`, {
        flag: "wx",
      });
    } catch {
      throw new Error(
        `Jalan bayar lain untuk pesanan ini sedang berjalan atau berhenti tanpa membuka kunci (${kunci}). Periksa, lalu hapus berkas kunci itu dengan tangan.`,
      );
    }
  }
  try {
    return await jalan(input, buku, priorUsd, capUsd);
  } finally {
    if (mode.jenis === "bayar") rmSync(kunci, { force: true });
  }
}

async function jalan(
  input: Parameters<typeof jalankanResep>[0],
  buku: string,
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
    baris: [],
    berhenti: null,
    dipakaiUsd: 0,
    priorUsd,
    capUsd,
    ukuran: { ...bahan.ukuran, sistem: SISTEM_PENYELIDIK.length },
    prompts: [],
    rencana: null,
    lembar: null,
    catatan: [],
    bagianTanpaCatatan: [],
    draf: null,
    pasangan: null,
    laporan: null,
    cek: null,
  };
  let cacheAt: number | null = null;
  let seq = 0;

  /** One call: dry mode lists it and answers with the stand-in; paid mode
   * checks the brake, sends it, and tries once more after a technical
   * failure. Null when the run must stop. */
  const panggil = async (
    p: Omit<Panggilan, "cacheWarm" | "timeoutMs">,
    keluar: number,
    standIn: string,
  ): Promise<string | null> => {
    for (let coba = 1; coba <= MAX_COBA; coba++) {
      const call: Panggilan = {
        ...p,
        timeoutMs: FAKTA_CALL_MS,
        cacheWarm:
          !!p.cached &&
          cacheAt !== null &&
          now() - cacheAt < RECIPE_LIMITS.cacheWarmMs,
      };
      const size = masuk(call);
      const perkiraan = perkiraanUsd(call, keluar);
      const terburuk = terburukUsd(call);
      const row: Baris = {
        langkah: p.langkah,
        peran: p.peran,
        model: MODEL[p.peran],
        status: "rencana",
        coba,
        masuk: size,
        tembolok: p.cached ? (p.system?.length ?? 0) + p.cached.length : 0,
        maxTokens: p.maxTokens,
        perkiraanUsd: perkiraan,
        terburukUsd: terburuk,
        usd: 0,
        detik: 0,
        lewatTarget: false,
      };
      h.prompts.push({
        langkah: coba > 1 ? `${p.langkah}-coba-${coba}` : p.langkah,
        teks: `=== SYSTEM ===\n${call.system ?? "(tidak ada)"}\n\n=== BAHAN (tembolok) ===\n${call.cached ?? "(tidak ada)"}\n\n=== USER ===\n${call.user}`,
      });
      if (mode.jenis === "kering") {
        row.detik = Math.round(
          faktaReadMs(size) / 1000 +
            Math.min(keluar, p.maxTokens) / SPEED[p.peran],
        );
        row.lewatTarget = row.detik * 1000 > FAKTA_TARGET_MS;
        h.baris.push(row);
        if (p.cached) cacheAt = now();
        return standIn;
      }
      // The brake, before anything is sent.
      if (priorUsd + h.dipakaiUsd + terburuk > capUsd) {
        row.status = "ditolak";
        row.catatan = `biaya terburuk USD ${terburuk.toFixed(4)} + terpakai USD ${(priorUsd + h.dipakaiUsd).toFixed(4)} melewati batas USD ${capUsd.toFixed(2)}`;
        h.baris.push(row);
        h.berhenti = `rem: ${p.langkah} ditolak (${row.catatan})`;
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
        usd: terburuk,
        at: new Date().toISOString(),
      });
      const started = now();
      let answer: Jawaban | null = null;
      let error: string | null = null;
      try {
        answer = await mode.model[p.peran](call);
      } catch (e) {
        error =
          e instanceof Error ? `${e.name}: ${e.message}`.slice(0, 200) : "?";
      }
      const ms = answer?.ms ?? now() - started;
      row.detik = Math.round(ms / 100) / 10;
      row.lewatTarget = ms > FAKTA_TARGET_MS;
      if (!answer) {
        // Unknown cost: the worst case counts as spent (the book keeps
        // the call unsettled, so later runs count it the same way).
        h.dipakaiUsd += terburuk;
        row.status = "gagal";
        row.usd = terburuk;
        row.catatan = `gangguan teknis (biaya dianggap batas terburuk): ${error}`;
        h.baris.push(row);
      } else {
        h.dipakaiUsd += answer.costUsd;
        tulis({
          id,
          status: "selesai",
          usd: answer.costUsd,
          at: new Date().toISOString(),
        });
        if (p.cached) cacheAt = now();
        row.status = answer.cut ? "gagal" : "dipanggil";
        row.usd = answer.costUsd;
        if (answer.cut) row.catatan = "jawaban terpotong pada batas keluaran";
        h.baris.push(row);
        if (!answer.cut) return answer.text;
      }
      if (coba === MAX_COBA) {
        h.berhenti = `${p.langkah}: gangguan teknis dua kali (${row.catatan})`;
        return null;
      }
    }
    return null;
  };

  // The investigator: plan, then the sheet.
  const opus = (
    langkah: string,
    user: string,
    jenis: "rencana" | "lembar",
  ) => ({
    langkah,
    peran: "penyelidik" as const,
    system: SISTEM_PENYELIDIK,
    cached: bahan.cached,
    user,
    maxTokens: jatahKeluar(
      jenis,
      "penyelidik",
      SISTEM_PENYELIDIK.length + bahan.cached.length + user.length,
    ),
  });
  const plan = await panggil(
    opus("rencana", PLAN_PROMPT, "rencana"),
    KELUAR.rencana,
    `${pengganti("rencana", 1_900)}\nMINTA: (pengganti)`,
  );
  if (plan === null) return h;
  h.rencana = plan;
  const diminta =
    mode.jenis === "kering"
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
      opus(b.langkah, user, "lembar"),
      KELUAR.lembar(b.kira),
      pengganti(b.langkah, b.kira),
    );
    if (answer === null) return h;
    const cut = pisahCatatan(answer);
    if (!cut.adaTanda && mode.jenis === "bayar")
      h.bagianTanpaCatatan.push(b.langkah);
    parts.push(cut.lembar);
    h.catatan.push(...cut.catatan);
  }
  h.lembar = `${parts.join("\n\n")}\n`;
  const writerSheet = lembarUntukPenulis(h.lembar);

  // The writer: two calls, one draft.
  const base = dasarPenulis(writerSheet);
  const tulisBagian = (langkah: string, task: string, standIn: string) => {
    const user = `${base}\n\n=== TUGAS ===\n${task}`;
    return panggil(
      {
        langkah,
        peran: "penulis",
        user,
        maxTokens: jatahKeluar("penulis", "penulis", user.length),
      },
      KELUAR.penulis,
      standIn,
    );
  };
  const w1 = await tulisBagian(
    "naskah-1",
    TUGAS_PENULIS.satu,
    pengganti("naskah bagian 1 sampai 3", 27_000),
  );
  if (w1 === null) return h;
  const w2 = await tulisBagian(
    "naskah-2",
    TUGAS_PENULIS.dua(w1),
    pengganti("naskah bagian 4 sampai 7", 21_000),
  );
  if (w2 === null) return h;
  h.draf = `${w1.trim()}\n\n${w2.trim()}\n`;

  // The editor. An answer that cannot be read as pairs is a technical
  // failure too: asked once more, then the run stops.
  let finalText: string | null = null;
  for (let coba = 1; coba <= MAX_COBA && finalText === null; coba++) {
    const user = promptPenyunting({
      writerSheet,
      draft: h.draf,
      hasDecision: !!kasus.intake.answers?.decision,
    });
    const answer = await panggil(
      {
        langkah: coba === 1 ? "sunting" : "sunting-ulang",
        peran: "penyunting",
        system: SISTEM_PENYUNTING,
        user,
        maxTokens: jatahKeluar(
          "penyunting",
          "penyunting",
          SISTEM_PENYUNTING.length + user.length,
        ),
      },
      KELUAR.penyunting,
      '{"ganti":[]}',
    );
    if (answer === null) return h;
    const pairs = readPairs(answer);
    if (!pairs) {
      h.baris[h.baris.length - 1].catatan =
        "jawaban tidak terbaca sebagai pasangan ganti-teks";
      if (coba === MAX_COBA) {
        h.berhenti = "sunting: jawaban dua kali tidak terbaca";
        return h;
      }
      continue;
    }
    const applied = applyPairs(h.draf, pairs);
    h.pasangan = {
      diterapkan: pairs.length - applied.missed.length,
      gagal: applied.missed,
    };
    finalText = applied.text;
  }
  if (finalText === null) return h;
  if (mode.jenis === "kering") return h;

  // Assembly by code, then the checker, apart.
  h.laporan = rakitLaporan(kasus, finalText, h.lembar);
  // Lampiran A and B are code's own text and the raw answers: the checker
  // reads the prose before them (line numbers stay the report's).
  const lampiran = h.laporan.markdown.indexOf("\n## Lampiran A. ");
  h.cek = cekFakta({
    laporan:
      lampiran >= 0
        ? h.laporan.markdown.slice(0, lampiran)
        : h.laporan.markdown,
    kasus: kasusUntukCek(kasus),
    catatan: h.catatan,
  });
  return h;
}

/** The assembly: code tables, the AI Overview mock-up, Lampiran A and B
 * (`fakta-rakit.ts`). */
export function rakitLaporan(
  kasus: KasusEkspor,
  finalText: string,
  lembar: string,
): NonNullable<HasilResep["laporan"]> {
  const kr: KasusRakit = {
    clinic: kasus.intake.name,
    area: kasus.intake.area.name,
    questions: kasus.questions,
    jawaban: { chatgpt: kasus.chatgpt, google: kasus.google },
    nameForms: kasus.nameForms,
    askedOn: indonesianDate(kasus.askedAt),
  };
  // The mock-up shows the answer the sheet chose (its section 3), put
  // after the paragraph that explains the AI Overview, as the engine does.
  const section = lembar.slice(
    Math.max(0, lembar.search(/Ringkasan AI Google dan gambar tiruannya/i)),
  );
  const id = /\b(G-[A-Z]\d-\d)\b/.exec(section)?.[1];
  const catatan: string[] = [];
  let teks = finalText;
  // The question table is a required part. A writer that neither copied
  // its marker nor wrote the table gets it from code, before section 3.
  const adaTabel = teks
    .split("\n")
    .some(
      (l) =>
        l.trimStart().startsWith("|") &&
        kasus.questions.some((q) => l.includes(q.text)),
    );
  if (!teks.includes("[[tabel:pertanyaan]]") && !adaTabel) {
    const at = teks.search(/^##\s+3\./m);
    teks =
      at >= 0
        ? `${teks.slice(0, at)}[[tabel:pertanyaan]]\n\n${teks.slice(at)}`
        : `${teks.trimEnd()}\n\n[[tabel:pertanyaan]]\n`;
    catatan.push(
      "penanda tabel pertanyaan tidak disalin penulis: kode memasangnya sebelum bagian 3",
    );
  }
  let body = placeOverview(teks);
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
    masalahRakit: [
      ...catatan,
      ...r.problems.map((p) =>
        p.kind === "section"
          ? `bagian wajib tidak ada: ${p.name}`
          : JSON.stringify(p),
      ),
    ],
  };
}

// ---- 4. Outputs -------------------------------------------------------

const usd = (n: number) => n.toFixed(4);

export function ringkasanResep(h: HasilResep): string {
  const est = h.baris.reduce((s, b) => s + b.perkiraanUsd, 0);
  const worst = h.baris.reduce((s, b) => s + b.terburukUsd, 0);
  const lines = [
    `# Resep emas: pesanan ${h.orderId}`,
    "",
    `- Mode: ${h.mode === "kering" ? "kering (tidak ada model yang dipanggil)" : "bayar"}`,
    `- Commit kode: ${h.commit}`,
    `- Berhenti: ${h.berhenti ?? "tidak"}`,
    `- Bahan penyelidik (karakter): sistem ${h.ukuran.sistem}; paket bukti ${h.ukuran.paket}; tabel buku fakta ${h.ukuran.tabel}; berkas saran ${h.ukuran.berkas}`,
    `- Batas waktu per panggilan: ${FAKTA_CALL_MS / 1000} detik; panggilan di atas ${FAKTA_TARGET_MS / 1000} detik ditandai sebagai risiko jalur website.`,
    "",
    "| Langkah | Model | Status | Coba | Masuk (karakter) | Dari itu tembolok | Batas keluaran (token) | Perkiraan USD | Terburuk USD | USD nyata | Detik | > 192 dtk | Catatan |",
    "|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|---|",
    ...h.baris.map(
      (b) =>
        `| ${b.langkah} | ${b.peran} | ${b.status} | ${b.coba} | ${b.masuk} | ${b.tembolok} | ${b.maxTokens} | ${usd(b.perkiraanUsd)} | ${usd(b.terburukUsd)} | ${h.mode === "kering" ? "-" : usd(b.usd)} | ${b.detik} | ${b.lewatTarget ? "YA" : ""} | ${b.catatan ?? ""} |`,
    ),
    "",
  ];
  if (h.mode === "kering") {
    let spent = h.priorUsd;
    let refused: string | null = null;
    for (const b of h.baris) {
      if (!refused && spent + b.terburukUsd > h.capUsd) refused = b.langkah;
      spent += b.perkiraanUsd;
    }
    lines.push(
      `Perkiraan biaya seluruh jalan: **USD ${usd(est)}**. Jumlah batas terburuk semua panggilan: USD ${usd(worst)}. Rem: USD ${h.capUsd.toFixed(2)}; sudah terpakai pesanan ini di alat ini: USD ${usd(h.priorUsd)}.`,
      "",
      refused
        ? `**Menurut perkiraan ini, rem akan menolak langkah ${refused}** (terpakai + biaya terburuk langkah itu melewati batas). Mode bayar menolak mulai selama begitu.`
        : "Menurut perkiraan ini, rem tidak menolak langkah mana pun.",
      "",
      "Perkiraan: masukan dihitung dari ukuran prompt yang sungguh dibangun (analis 1,75 karakter per token, penulis 2,9; terukur di pesanan ini), keluaran dari panggilan resep E5 pada klinik yang sama. Langkah sesudah yang pertama memakai teks pengganti seukuran perkiraan, jadi ukurannya kira-kira. Detik: waktu baca ditambah keluaran yang diperkirakan pada kecepatan jaga mesin.",
    );
  } else {
    lines.push(
      `Terpakai jalan ini: **USD ${usd(h.dipakaiUsd)}**. Jalan sebelumnya untuk pesanan ini: USD ${usd(h.priorUsd)}. Batas: USD ${h.capUsd.toFixed(2)}.`,
      "",
      `Catatan sumber: ${h.catatan.length} baris${h.bagianTanpaCatatan.length ? `; bagian tanpa blok catatan: ${h.bagianTanpaCatatan.join(", ")}` : ""}.`,
      h.pasangan
        ? `Penyunting: ${h.pasangan.diterapkan} pasangan diterapkan, ${h.pasangan.gagal.length} tidak ditemukan persis.`
        : "Penyunting: belum berjalan.",
      h.laporan?.masalahRakit.length
        ? `Catatan perakitan: ${h.laporan.masalahRakit.join("; ")}`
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
    `${JSON.stringify({ commit: h.commit, dipakaiUsd: h.dipakaiUsd, baris: h.baris }, null, 2)}\n`,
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
  writeFileSync(
    join(out, "catatan-sumber.json"),
    `${JSON.stringify(h.catatan, null, 2)}\n`,
  );
  if (h.draf) writeFileSync(join(out, "draf.md"), h.draf);
  if (h.laporan) {
    writeFileSync(join(out, "laporan.md"), h.laporan.markdown);
    writeFileSync(
      join(out, "laporan.html"),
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
