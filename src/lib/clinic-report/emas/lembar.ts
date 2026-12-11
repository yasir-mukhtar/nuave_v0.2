/**
 * The gold recipe ("emas"), PR 6a-2 of its port to the engine: the
 * findings sheet (lembar temuan), as code assembles it around the
 * investigator's (penyelidik) parts, and the sheet as the writer
 * (penulis) reads it.
 *
 * - `lembarKode`: every part of the sheet code writes itself (the report
 *   data, the AI Overview note, the clinic and its Google profile, the
 *   owner's intake, the result numbers with the question table, the brand,
 *   site and profile tables), so the investigator never spends output on
 *   them. Every number is the fact book's or the stored profile's.
 * - `pilihanGambar`, `pilihRingkasan`: the answer the AI Overview mock-up
 *   shows, and who picked it.
 * - `susunLembar`: code's parts around the investigator's; the summary,
 *   written last, goes to the front.
 * - `lembarUntukPenulis`, `TANDA_DALAM`: the sheet without evidence
 *   numbers, code's own tags or a fact book key.
 * - `tandaLembar`, `koreksiLembar`: the code checker's count flags on the
 *   sheet, which go back to the investigator once, and that one
 *   correction applied (`pasangan.ts`).
 *
 * Taken whole from the local runner (`scripts/clinic-replay/resep-emas.ts`
 * at 31c9d99, steps 1 and 3; `jalan` for the correction). The function
 * bodies are the runner's, byte for byte, but for the case type's name;
 * `scripts/clinic-replay/emas-rakit.spec.ts` compares what they give with
 * the runner's own on the saved answers.
 */
import { cekFakta, type Tanda } from "../cek-fakta";
import { sheetForWriter } from "../recipe-report";
import { indonesianDate } from "../report-steps";
import { hostOfSite } from "./bahan";
import { kasusUntukCek } from "./cek";
import type { KasusEmas } from "./kasus";
import { bacaPasangan, rapikanPenanda, terapkanPasangan } from "./pasangan";

type Jam = { hour?: number; minute?: number };
type Slot = { open?: Jam; close?: Jam };

/** Monday's opening hours of a stored profile, "09.00–20.00". */
export function jamSenin(profile: Record<string, unknown>): string | null {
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
export function pilihRingkasan(k: KasusEmas): string | null {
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
export function pilihanGambar(k: KasusEmas, parts: string[]): Gambar {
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
export const TEMPAT = {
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
export function lembarKode(
  k: KasusEmas,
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

/** The whole sheet: code's parts around the investigator's. The
 * investigator's sections 4 and 7 go inside code's (after the profile
 * data; before the tables). */
export function susunLembar(
  k: KasusEmas,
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

/** The code checker's count flags on the sheet (`cek-fakta.ts`, the
 * kinds that start with "hitungan"), read as the writer will read it. When
 * there are any, they go back to the investigator once
 * (`promptKoreksi`); none, and no correction call is made. */
export function tandaLembar(kasus: KasusEmas, lembar: string): Tanda[] {
  return cekFakta({
    laporan: sheetForWriter(lembar),
    kasus: kasusUntukCek(kasus),
  }).tanda.filter((t) => t.jenis.startsWith("hitungan"));
}

/** What the one correction of the sheet did. */
export type KoreksiLembar = {
  tanda: number;
  diterapkan: number;
  gagal: string[];
  /** False: the correction call failed and the sheet went on as it was. */
  jalan: boolean;
};

/**
 * The sheet after the investigator's one correction. `jawaban` is the
 * correction call's answer, or null when that call failed (after its one
 * technical retry): a step that only flags never ends the run, so the
 * sheet as the investigator wrote it goes on, flags and all. A pair that
 * touched a table marker leaves it as code knows it (`rapikanPenanda`).
 */
export function koreksiLembar(
  lembar: string,
  tanda: Tanda[],
  jawaban: string | null,
): { lembar: string; koreksi: KoreksiLembar } {
  if (jawaban === null)
    return {
      lembar,
      koreksi: { tanda: tanda.length, diterapkan: 0, gagal: [], jalan: false },
    };
  const fixed = terapkanPasangan(lembar, bacaPasangan(jawaban) ?? []);
  return {
    lembar: rapikanPenanda(fixed.text),
    koreksi: {
      tanda: tanda.length,
      diterapkan: fixed.diterapkan,
      gagal: fixed.gagal,
      jalan: true,
    },
  };
}
