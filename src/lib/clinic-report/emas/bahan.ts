/**
 * The gold recipe ("emas"), PR 6a-1 of its port to the engine: what the
 * investigator (penyelidik) reads, taken whole from the local runner
 * (`scripts/clinic-replay/resep-emas.ts` at 31c9d99, step 1): the evidence
 * pack as the E5 engine builds it, its own count sections replaced by a
 * READABLE fact book table (`tabelFakta`), a note of which page excerpts
 * are cut (`catatanPotongan`), a code search per page
 * (`pencarianHalaman`), and the suggestion bundles (`bahanBerkas`). All of
 * it goes to the investigator in the provider's one-hour cache
 * (`bahanPenyelidik`).
 *
 * Every number is the fact book's. A count whose every ask failed reads
 * "tidak terambil" and its result "TIDAK DIKETAHUI", never "tidak muncul".
 * The function bodies are the runner's, byte for byte, but for one line:
 * `bahanBerkas` gives the bundles the clinic's name forms, so a
 * competitor's quote is never dropped for a generic first word of the
 * clinic's name, nor taken from a page about the clinic (review 114,
 * 283-N1). On the Nirmala and Orange exports that changes nothing; the
 * prompts built from this module are compared with the runner's own in
 * `scripts/clinic-replay/emas-prompt.spec.ts`.
 */
import { bangunBerkas, berkasBaris } from "../fakta-berkas";
import { intakeAnswersText } from "../intake";
import { cari, imageOnly, narrowIndex } from "../evidence-table";
import { readNumbers } from "../numbers";
import {
  buildMeasuredRecipeEvidence,
  cleanText,
  normalUrl,
  pageFailed,
  QUESTION_ORDER,
  type MeasuredEvidencePack,
} from "../recipe-evidence";
import type { KasusEmas } from "./kasus";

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
export function tabelFakta(k: KasusEmas): string {
  const f = k.book.facts;
  const codes = QUESTION_ORDER.filter((c) =>
    k.questions.some((q) => q.code === c),
  );
  const text = new Map(k.questions.map((q) => [q.code, q]));
  /** Every ask of a question, or of a group's questions, on one engine
   * failed: nothing is known there (second review of PR #280, round 2,
   * finding 2: a failed search is never "tidak muncul", as in the
   * report). */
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
export function masalahTabel(k: KasusEmas): string[] {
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

/** The clinic's own host ("nirmaladental.com"), as the fact book keys its
 * site counts (`situs:<host>`). */
export function hostOfSite(k: KasusEmas): string {
  return (
    /^https?:\/\/(?:www\.)?([^/?#]+)/i
      .exec(k.intake.website)?.[1]
      .toLowerCase() ?? ""
  );
}

/** The code-built suggestion bundles, as material with plain numbers. */
export function bahanBerkas(k: KasusEmas): string {
  const berkas = bangunBerkas(
    {
      book: k.book,
      index: k.index,
      situs: k.intake.website,
      clinic: k.intake.name,
      // The clinic's own name forms decide which other page is about the
      // clinic, never a competitor's (review 114, 283-N1).
      bentukNama: k.own.forms,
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

/** The E5 evidence pack of the case, built again from the raw data, with
 * each full text's length before the pack cut it (`fullLength`): an asked
 * text that was cut says so (Astra on #287, point 2). */
export function paketBukti(k: KasusEmas): MeasuredEvidencePack {
  return buildMeasuredRecipeEvidence({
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
export function catatanPotongan(k: KasusEmas): string {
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
export function pencarianHalaman(k: KasusEmas): string {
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
export function bahanPenyelidik(k: KasusEmas): {
  pack: MeasuredEvidencePack;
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
