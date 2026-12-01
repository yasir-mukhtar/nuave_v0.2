/**
 * Spec 029 R-13: the checker. Qwen 4 Max checks the report one section at a
 * time, unit by unit (each paragraph, list item and heading), against the
 * claim list and the code-made tables, in both directions: each unit against
 * the facts, with a checklist, and each required limit or exception against
 * the section. It runs twice at the same time and the findings are merged.
 *
 * A port of `experiments/report-format-baru/uji-pemeriksa-model/
 * periksa-cara.mjs` (mode `aturan` with `aturan-gabung.txt`), which caught
 * every planted error on both test sets (28 of 28, 24 of 24). The rule texts
 * below are those files, unchanged; changing them re-runs that test.
 */
import {
  CHECKER_MODEL,
  type ClinicProviders,
  type SpendStage,
} from "./providers";
import { jsonFromAnswer } from "./questions";

/** `aturan.txt`. */
export const CHECKER_RULES =
  'Anda pemeriksa fakta untuk laporan Nuave, laporan berbayar untuk pemilik klinik gigi di Indonesia. Satu-satunya sumber fakta adalah daftar klaim dan tabel di bawah. Anda akan menerima satu bagian laporan yang sudah dipecah menjadi unit bernomor. Nilai setiap unit sendiri-sendiri terhadap sumber.\n\nLaporkan hanya unit yang bermasalah. Untuk tiap masalah, pilih satu tingkat.\n- fatal. Salah tentang klinik itu sendiri (cabang, alamat, harga, status di situs lain), angka atau satuan yang salah, perbandingan angka yang salah, kutipan yang tidak persis atau disajikan seolah kutipan padahal bukan, atau sumber yang tertukar (misalnya hasil ChatGPT ditulis sebagai hasil Google, atau hasil pertanyaan tanpa nama dipakai untuk pertanyaan yang menyebut nama).\n- serius. Penyamarataan yang menghilangkan batas atau pengecualian yang ada di klaim (misalnya "Google" padahal hanya ringkasan AI Google, atau tanpa batas "pertanyaan tanpa nama"), penilaian yang dibuat lebih kuat dari kekuatan klaimnya, sebab atau saran yang tidak ada di klaim, ramalan, klaim tentang pikiran atau perilaku pasien yang tidak diukur, atau klaim tentang data yang tidak ada.\n- ringan. Gaya, kalimat janggal, istilah teknis yang belum dijelaskan saat pertama muncul.\n\nYang BUKAN salah:\n- Penjelasan konsep umum untuk pembaca awam, seperti "bot membaca teks, bukan tulisan di dalam gambar" atau "JavaScript adalah kode yang membuat halaman tampil interaktif".\n- Kata lazim seperti rating, ulasan, cashless, paylater, scaling, behel, caption.\n- Parafrase yang maknanya sama persis dengan klaim atau dengan bagian "Kesimpulan yang sudah disetujui".\n- Gaya bertanya kepada pembaca, seperti "Jadi bagaimana posisi Anda saat ini?".\n- Isian dalam kurung siku di lampiran.\n\nBandingkan setiap angka dengan satuannya. Perhatikan bagian "Jangan disimpulkan" di daftar klaim. Jawab dalam bahasa Indonesia. Kutipan harus disalin persis dari unit.\n';

/** `aturan-gabung.txt`: the checklist and the reverse check. */
export const CHECKER_EXTRA_RULES =
  '\nDaftar periksa tambahan. Terapkan pada setiap unit, karena jenis salah ini paling sering lolos.\n1. Penyamarataan dari sedikit kejadian. Apakah unit menulis sesuatu seolah berlaku umum atau tetap, padahal klaim hanya mencatatnya di sebagian jawaban, halaman, atau pertanyaan (misalnya 1 dari 3)? Kalau ya, tandai serius.\n2. Penilaian tanpa tanda. Apakah unit menyatakan peringkat, prioritas, sebab-akibat, atau penilaian sebagai fakta, tanpa penanda seperti "menurut penilaian kami" atau "kami menduga", padahal dasarnya berstatus PENILAIAN atau DUGAAN, atau tidak ada di klaim? Kalau ya, tandai serius.\n3. Salah tafsir. Apakah unit memindahkan sifat atau hasil dari satu pihak, sumber, atau pertanyaan ke pihak, sumber, atau pertanyaan lain? Kalau ya, tandai serius.\n\nPemeriksaan arah balik. Setelah menilai setiap unit, lakukan langkah kedua. Ambil setiap batas dan pengecualian di daftar klaim yang menyangkut topik bagian ini, terutama baris "Dibatasi" di bagian "Kesimpulan yang sudah disetujui". Untuk tiap batas atau pengecualian itu, periksa apakah bagian ini menyebutnya bila bagian ini membahas hal tersebut. Kalimat yang benar tetapi menghilangkan pengecualian wajib tetap salah serius (contoh rekaan: "toko belum punya halaman menu" tanpa menyebut bahwa menu tetap tercantum di artikel promo). Laporkan temuan itu pada unit yang membahas hal tersebut, dan tulis batas yang hilang di alasan.\n';

const ANSWER_FORMAT = `

Jawab HANYA dengan satu objek JSON, tanpa teks lain, dengan bentuk:
{"temuan":[{"unit":"U12","tingkat":"fatal|serius|ringan","kutipan":"...","alasan":"...","pengganti":"..."}]}
Kalau tidak ada masalah, jawab {"temuan":[]}.`;

export const CHECK_RUNS = 2;

export type Unit = { id: string; text: string };
export type Section = { title: string; units: Unit[] };
export type Finding = {
  unit: string;
  level: "fatal" | "serius" | "ringan";
  quote: string;
  reason: string;
  replacement: string;
  /** Which of the runs found it (1-based). */
  run: number;
};

/** Splits a report into sections (at each "## " heading) and numbered
 * units: each paragraph, list item and heading. Table rows and table
 * markers are left out: tables are made by code and not checked. */
export function splitUnits(report: string): Section[] {
  const sections: Section[] = [];
  let current: Section = { title: "(pembuka)", units: [] };
  let n = 0;
  for (const block of report.split(/\n\s*\n/)) {
    const lines = block
      .split("\n")
      .filter((b) => b.trim() && !b.includes("{{TABEL:") && !/^\s*\|/.test(b));
    if (!lines.length) continue;
    if (/^##\s/.test(lines[0]) && !/^###/.test(lines[0])) {
      if (current.units.length) sections.push(current);
      current = { title: lines[0].replace(/^#+\s*/, ""), units: [] };
    }
    let held: string[] = [];
    const flush = () => {
      if (held.length) {
        current.units.push({ id: `U${++n}`, text: held.join(" ") });
        held = [];
      }
    };
    for (const b of lines) {
      if (/^\s*([-*]|\d+\.)\s/.test(b) || /^#/.test(b)) {
        flush();
        held.push(b.trim());
        flush();
      } else held.push(b.trim());
    }
    flush();
  }
  if (current.units.length) sections.push(current);
  return sections;
}

export function checkerSystem(claims: string, tables: string): string {
  return `${CHECKER_RULES}${CHECKER_EXTRA_RULES}${ANSWER_FORMAT}\n\n# Daftar klaim\n\n${claims}\n\n# Tabel (dibuat sistem)\n\n${tables}`;
}

export function sectionText(sections: Section[], index: number): string {
  const s = sections[index];
  return (
    `Bagian ${index + 1} dari ${sections.length}: ${s.title}\n\n` +
    s.units.map((u) => `[${u.id}] ${u.text}`).join("\n\n")
  );
}

function readFindings(
  text: string,
  run: number,
  units: Unit[],
): Finding[] | null {
  const data = jsonFromAnswer(text) as { temuan?: unknown } | null;
  if (!data || !Array.isArray(data.temuan)) return null;
  const ids = new Set(units.map((u) => u.id));
  const out: Finding[] = [];
  for (const t of data.temuan) {
    const f = t as Record<string, unknown>;
    const level = f.tingkat;
    if (typeof f.unit !== "string" || !ids.has(f.unit)) continue;
    if (level !== "fatal" && level !== "serius" && level !== "ringan") continue;
    out.push({
      unit: f.unit,
      level,
      quote: typeof f.kutipan === "string" ? f.kutipan : "",
      reason: typeof f.alasan === "string" ? f.alasan : "",
      replacement: typeof f.pengganti === "string" ? f.pengganti : "",
      run,
    });
  }
  return out;
}

export type SectionCheck = {
  section: string;
  findings: Finding[];
  /** Runs whose answer could not be read (a run that threw included). */
  unreadable: number;
  /** Runs that threw. */
  errors?: number;
  costUsd: number;
};

/** One section, checked `CHECK_RUNS` times at once; findings merged. */
export async function checkSection(
  providers: ClinicProviders,
  input: {
    sections: Section[];
    index: number;
    claims: string;
    tables: string;
    stage: SpendStage;
    /** Output limit per run (thinking included); Spec 030 R-16. */
    maxTokens?: number;
  },
): Promise<SectionCheck> {
  const system = checkerSystem(input.claims, input.tables);
  const user = sectionText(input.sections, input.index);
  const units = input.sections[input.index].units;
  // A run that throws counts as unreadable; the other run's answer and
  // cost are kept (Spec 030 R-16: a paid run is never lost and asked again).
  const settled = await Promise.allSettled(
    Array.from({ length: CHECK_RUNS }, () =>
      providers.chat({
        model: CHECKER_MODEL,
        system,
        user,
        maxTokens: input.maxTokens ?? 32_000,
        effort: "medium",
        stage: input.stage,
        purpose: "check",
      }),
    ),
  );
  const runs = settled.map((r) =>
    r.status === "fulfilled" ? r.value : { text: "", costUsd: 0 },
  );
  const errors = settled.filter((r) => r.status === "rejected").length;
  let unreadable = 0;
  const findings: Finding[] = [];
  for (const [i, r] of runs.entries()) {
    const read = r.text ? readFindings(r.text, i + 1, units) : null;
    if (!read) unreadable += 1;
    else findings.push(...read);
  }
  return {
    section: input.sections[input.index].title,
    findings,
    unreadable,
    errors,
    costUsd: runs.reduce((s, r) => s + r.costUsd, 0),
  };
}

/** Units with at least one fatal or serious finding from any run. */
export function flaggedUnits(checks: SectionCheck[]): Map<string, Finding[]> {
  const out = new Map<string, Finding[]>();
  for (const c of checks)
    for (const f of c.findings)
      if (f.level !== "ringan")
        out.set(f.unit, [...(out.get(f.unit) ?? []), f]);
  return out;
}
