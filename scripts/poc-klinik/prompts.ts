import {
  GOLD_EXAMPLE,
  WRITING_RULES,
} from "../../src/lib/clinic-report/recipe-texts";
import type { EvidenceStore } from "./case-pack";

export const MAX_STEP1_SYSTEM_BYTES = 5 * 1024;
export const MAX_EVIDENCE_IDS = 6;
export const MAX_EVIDENCE_CHARS = 5_000;
/** Actual size: WRITING_RULES (~20 KB) + clean GOLD_EXAMPLE (~37 KB) + 02-temuan (~12 KB) ≈ 69 KB. */
export const MAX_STEP3_INPUT_CHARS = 75_000;

export interface Step1Plan {
  tesis: string;
  judul_temuan: string[];
  calon_saran: string[];
  id_gambar_google: string | null;
  minta_bukti: string[];
}

export function writingRulesForModel(): string {
  const idx = WRITING_RULES.indexOf("Anda menulis laporan");
  return idx >= 0 ? WRITING_RULES.slice(idx) : WRITING_RULES;
}

const GOLD_CLEANUPS: ReadonlyArray<readonly [string, string]> = [
  [
    "# AI Visibility Report · Lentera Dental · Jakarta\n\n## Orang Jakarta sudah mencari nama Lentera, tetapi ChatGPT belum merekomendasikannya\n\n",
    "# Orang Jakarta sudah mencari nama Lentera, tetapi ChatGPT belum merekomendasikannya\n\n",
  ],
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
  [" Pekerjaan ini paling murah, sekitar 1 sampai 2 hari kerja.", ""],
  [" Perkiraan 2 sampai 4 minggu.", ""],
  [" Perkiraan beberapa minggu, tergantung proses pendaftaran.", ""],
  ["mutu", "kualitas"],
  [
    "seberapa banyak yang ada di tangan Anda sendiri",
    "seberapa besar kendali Anda",
  ],
  ["pada hari yang sama", "pada hari jawaban AI diambil"],
];

export function cleanGoldExample(): string {
  let text = GOLD_EXAMPLE.replace(/(\d+ dari \d+) \/ \d+/g, "$1");
  for (const [from, to] of GOLD_CLEANUPS) {
    text = text.replaceAll(from, to);
  }
  return text;
}

export function buildStep1Prompt(casePackJson: string): {
  system: string;
  cached: string;
  user: string;
} {
  const system = [
    "Anda penyelidik laporan AI visibility klinik Nuave.",
    "Pembaca akhir adalah pemilik klinik non-teknis yang membayar Rp249.000.",
    "Aturan keras:",
    "- Gunakan HANYA angka dari case-pack.json; jangan menghitung ulang angka baru.",
    "- Pisahkan pengamatan dari dugaan; jangan menjanjikan hasil atau peringkat.",
    "- Jangan menyebut alat dapur Nuave, nama model, atau berkas internal.",
    "- Keluarkan HANYA objek JSON valid tanpa teks pengantar atau penutup.",
  ].join("\n");

  const user = [
    "Pelajari case-pack.json di atas, lalu susun rencana laporan ringkas (~2.200 kata) dalam format JSON PERSIS seperti ini:",
    "{",
    '  "tesis": "satu atau dua kalimat kesimpulan utama yang tajam untuk pemilik klinik",',
    '  "judul_temuan": ["maksimal 4 judul temuan kalimat aktif yang paling kuat buktinya"],',
    '  "calon_saran": ["tepat 3 prioritas tindakan konkret sesuai urutan dampak dan kendali klinik"],',
    '  "id_gambar_google": "satu ID G-… yang paling relevan untuk contoh Ringkasan AI Google, atau null",',
    '  "minta_bukti": ["maksimal 6 ID bukti dari catalog (C-…, G-…, H-…, P-…) yang perlu dibaca teks penuhnya di Langkah 2"]',
    "}",
    "Aturan: judul_temuan 3 sampai 4 butir, calon_saran tepat 3 butir, minta_bukti paling banyak 6 ID yang benar-benar ada di catalog.",
  ].join("\n");

  return { system, cached: casePackJson, user };
}

export function parseStep1Plan(rawText: string): Step1Plan | null {
  const trimmed = rawText.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const brace = /\{[\s\S]*\}/.exec(candidate);
  if (!brace) return null;
  let obj: unknown;
  try {
    obj = JSON.parse(brace[0]);
  } catch {
    return null;
  }
  if (!obj || typeof obj !== "object") return null;
  const v = obj as Record<string, unknown>;
  if (typeof v.tesis !== "string" || !v.tesis.trim()) return null;
  if (!Array.isArray(v.judul_temuan) || v.judul_temuan.length === 0) return null;
  if (!Array.isArray(v.calon_saran) || v.calon_saran.length === 0) return null;
  if (!Array.isArray(v.minta_bukti)) return null;

  const strList = (arr: unknown[], max: number) =>
    arr
      .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
      .map((x) => x.trim())
      .slice(0, max);

  const judulTemuan = strList(v.judul_temuan, 4);
  const calonSaran = strList(v.calon_saran, 3);
  const mintaBukti = [...new Set(strList(v.minta_bukti, MAX_EVIDENCE_IDS))];
  if (!judulTemuan.length || !calonSaran.length) return null;

  const idGambar =
    typeof v.id_gambar_google === "string" && v.id_gambar_google.trim()
      ? v.id_gambar_google.trim()
      : null;

  return {
    tesis: v.tesis.trim(),
    judul_temuan: judulTemuan,
    calon_saran: calonSaran,
    id_gambar_google: idGambar,
    minta_bukti: mintaBukti,
  };
}

export function filterEvidenceIds(
  requested: readonly string[],
  store: EvidenceStore,
  maxIds = MAX_EVIDENCE_IDS,
): { valid: string[]; ignored: string[] } {
  const valid: string[] = [];
  const ignored: string[] = [];
  const seen = new Set<string>();
  for (const rawId of requested) {
    const id = rawId.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    if (
      Object.hasOwn(store, id) &&
      store[id].status === "terambil" &&
      store[id].text.trim().length > 0
    ) {
      if (valid.length < maxIds) valid.push(id);
    } else {
      ignored.push(id);
    }
  }
  return { valid, ignored };
}

export function buildStep2Prompt(input: {
  step1Prompt: { system: string; cached: string };
  plan: Step1Plan;
  evidenceIds: readonly string[];
  store: EvidenceStore;
}): { system: string; cached: string; user: string } {
  const buktiBlocks = input.evidenceIds.map((id) => {
    const item = input.store[id];
    const body = item.text.slice(0, MAX_EVIDENCE_CHARS);
    const cutNote =
      item.text.length > MAX_EVIDENCE_CHARS
        ? "\n(Dipotong kode di 5.000 karakter; sumber aslinya lebih panjang.)"
        : "";
    return `=== ${id} (${item.label}) ===\n${body}${cutNote}`;
  });

  const user = [
    "Berdasarkan case-pack.json, rencana di bawah, dan teks penuh bukti terpilih, tulis LEMBAR TEMUAN padat (~1.200 sampai 1.500 kata) dalam bahasa Indonesia sederhana.",
    "",
    "Rencana Langkah 1:",
    JSON.stringify(input.plan, null, 2),
    "",
    buktiBlocks.length
      ? `Teks penuh bukti terpilih:\n\n${buktiBlocks.join("\n\n")}`
      : "Tidak ada teks bukti tambahan yang diminta; gunakan data di case-pack.json.",
    "",
    "Susunan wajib lembar temuan:",
    "1. Judul laporan (kalimat aktif, menyebut kota) dan ringkasan cerita utama (3–5 paragraf pendek).",
    "2. Profil singkat klinik yang diperiksa dan jawaban langsung atas keputusan pemilik (bila ada di intake).",
    "3. 3 sampai 4 temuan terkuat. Tiap temuan wajib memuat: **Yang kami lihat.** (angka persis dari case-pack + kutipan persis), **Penilaian kami.**, dan **Artinya bagi klinik Anda.**",
    "4. Pesaing utama yang disebut AI dan perbedaan konkret mereka dengan klinik ini.",
    "5. Apa kata AI saat pasien menyebut nama klinik (cocokkan dengan situs).",
    "6. Tiga hal yang perlu dikerjakan berurutan (apa, kenapa urutannya di situ, cara memeriksa) serta 2–3 hal yang belum menjadi prioritas.",
    "Aturan keras: jangan mengarang angka atau kutipan; pakai hanya angka dari case-pack dan kutipan persis dari bukti.",
  ].join("\n");

  return {
    system: input.step1Prompt.system,
    cached: input.step1Prompt.cached,
    user,
  };
}

export function buildStep3Prompt(input: {
  temuanMarkdown: string;
  clinicName: string;
  area: string;
  auditDate: string;
}): { user: string } {
  const rules = writingRulesForModel();
  const gold = cleanGoldExample();
  const temuan = input.temuanMarkdown.trim();

  const prompt = [
    rules,
    "",
    "=== CONTOH EMAS (tiru ritme kalimat pendek dan alurnya; JANGAN salin fakta/nama/angkanya) ===",
    gold,
    "",
    "=== LEMBAR TEMUAN (satu-satunya sumber fakta untuk laporan ini) ===",
    temuan,
    "",
    "=== TUGAS ===",
    `Tulis laporan AI visibility lengkap namun ringkas (±2.000 sampai 2.400 kata) untuk ${input.clinicName} di ${input.area} (baris tanggal: "Audit ${input.auditDate}").`,
    "Ikuti aturan menulis di atas: satu gagasan per paragraf pendek, kalimat aktif, bahasa Indonesia alami untuk pemilik klinik, tanpa urusan dapur Nuave.",
    "JANGAN menulis ulang isi tabel secara manual. Sebagai gantinya, taruh tepat keempat penanda berikut pada baris tersendiri di bagian yang sesuai:",
    "- [[tabel:pertanyaan]] di bagian Posisi klinik Anda",
    "- [[tabel:merek]] di bagian Siapa yang disebut",
    "- [[tabel:situs]] di bagian sumber yang dikutip AI",
    "- [[tabel:profil]] di bagian perbandingan profil Google",
    "Keluarkan HANYA naskah laporan Markdown tanpa komentar pembuka atau penutup.",
  ].join("\n");

  return { user: prompt };
}
