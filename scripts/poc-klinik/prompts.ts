import {
  GOLD_EXAMPLE,
  WRITING_RULES,
} from "../../src/lib/clinic-report/recipe-texts";
import type { EvidenceStore } from "./case-pack";

export const MAX_STEP1_SYSTEM_BYTES = 5 * 1024;
export const MAX_EVIDENCE_IDS = 6;
export const MAX_EVIDENCE_CHARS = 5_000;
/** Actual size: WRITING_RULES (~20 KB) + clean GOLD_EXAMPLE (~35 KB) + 02-temuan (~12 KB) ≈ 67 KB. */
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

const EMAS_MENANG =
  'Bila aturan menulis dan contoh emas berbeda, aturan menulis yang menang, juga untuk bentuk laporan: baris "Audit <tanggal>", pembuka "Laporan ini menjawab empat hal.", kotak "Cara kerja audit ini", urutan dan judul bagian, "Tiga hal yang perlu dikerjakan, sesuai prioritasnya", dan satu lampiran. Contoh emas hanya diikuti untuk hal yang tidak diatur aturan menulis. Fakta dan angka tidak pernah diambil dari contoh emas.';

/** Full rule-alignment pairs ported from `src/lib/clinic-report/emas/prompt.ts` (pure copy, zero framework imports). */
const EMAS_SESUAI_ATURAN: ReadonlyArray<readonly [string, string]> = [
  [
    "# AI Visibility Report · Lentera Dental · Jakarta\n\n## Orang Jakarta sudah mencari nama Lentera, tetapi ChatGPT belum merekomendasikannya\n\n",
    "# Orang Jakarta sudah mencari nama Lentera, tetapi ChatGPT belum merekomendasikannya\n\n",
  ],
  [
    "Laporan ini menjawab empat hal: bagaimana posisi Lentera Dental di jawaban ChatGPT dan Google, mengapa posisinya begitu, siapa yang mengisi tempat yang kosong, dan pekerjaan mana yang perlu didahulukan.\n\nAudit 14 November 2026\n\n**Isi laporan**\n\n1. Jawaban singkat\n2. Posisi klinik Anda\n3. Mengapa hasilnya seperti ini\n4. Siapa yang disebut, dan apa bedanya dengan Lentera\n5. Apa kata AI tentang Lentera\n6. Yang dikerjakan pertama, kedua, dan ketiga\n7. Yang sebaiknya tidak dikerjakan dulu\n",
    "Audit 14 November 2026\n\nLaporan ini menjawab empat hal.\n\n**Pertama**, bagaimana posisi Lentera Dental di jawaban ChatGPT dan Ringkasan AI Google.\n\n**Kedua**, mengapa posisinya begitu.\n\n**Ketiga**, klinik mana yang disebut AI saat Lentera tidak disebut.\n\n**Keempat**, apa yang perlu dikerjakan untuk meningkatkan posisi Lentera Dental.\n",
  ],
  [" Pekerjaan ini paling murah, sekitar 1 sampai 2 hari kerja.", ""],
  [" Perkiraan 2 sampai 4 minggu.", ""],
  [" Perkiraan beberapa minggu, tergantung proses pendaftaran.", ""],
  [
    "Laporan ini tidak menjanjikan hasil, peringkat, atau tanggal. Tidak ada yang bisa memastikan apakah atau kapan AI akan mengubah jawabannya. ",
    "",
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
  [
    "Pertama, data peta dan profil bisnis: nama,",
    "Pertama, data di peta Google dan profil bisnis, yaitu nama,",
  ],
  [
    "menuliskan jawabannya sebagai teks, misalnya",
    "menuliskan jawabannya sebagai teks biasa, bukan gambar, misalnya",
  ],
  [
    "dari satu kali tanya ke kali berikutnya",
    "dari satu jawaban ke jawaban lainnya",
  ],
  [
    "### Temuan 8. Lentera ada di direktori yang dikutip AI",
    "### Temuan 8. Lentera ada di direktori bisnis online yang dikutip AI",
  ],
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

export function cleanGoldExample(): string {
  const base = GOLD_EXAMPLE.replace(/(\d+ dari \d+) \/ \d+/g, "$1")
    .replace(/\bmutu\b/g, "kualitas")
    .replace(
      /seberapa banyak yang ada di tangan Anda sendiri/g,
      "seberapa besar kendali Anda",
    )
    .replace(/pada hari yang sama/g, "pada hari jawaban AI diambil");
  const at8 = base.search(/^## 8\. Cara kerja dan batasnya/m);
  let text = (at8 >= 0 ? base.slice(0, at8) : base)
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
  for (const [from, to] of EMAS_SESUAI_ATURAN) {
    text = text.split(from).join(to);
  }
  return `${text.trimEnd()}\n\n(Bagian 8 contoh emas tidak ditampilkan: kotak "Cara kerja audit ini" dan satu lampiran dipasang kode.)\n`;
}

export function buildStep1Prompt(casePackJson: string): {
  system: string;
  cached: string;
  user: string;
} {
  const system = [
    "Anda penyelidik Nuave. Tugas Anda menyusun rencana dan lembar temuan laporan AI visibility klinik dari case-pack.json. Pembaca akhirnya pemilik klinik non-teknis yang membayar Rp249.000, jadi temuan harus tajam, berguna, dan benar.",
    "",
    "Cara kerja yang diharapkan, seperti konsultan:",
    "- Cari satu cerita utama yang paling penting bagi pemilik klinik: di pertanyaan mana klinik muncul dan di mana tidak, siapa yang muncul di tempatnya, dan apa yang ditulis AI tentang mereka yang tidak ditulis tentang klinik ini.",
    "- Bandingkan apa yang dikutip AI (situs yang dikutip per jawaban) dengan isi halaman yang dibaca. Cari halaman pesaing yang dikutip untuk pertanyaan tempat klinik ini tidak muncul, dan apa isinya.",
    "- Cocokkan kata AI tentang klinik dengan situs klinik dan masukan pengelola. Cari angka yang tidak konsisten di situs klinik sendiri, dan cocokkan harga di jawaban AI dengan teks halaman situs (termasuk direktori/marketplace yang dibaca) untuk menemukan sumber sebuah angka.",
    "- Jawab keputusan yang sedang ditimbang pengelola dengan bukti, bila ada.",
    "- Pisahkan yang diamati dari dugaan. Pola bukan sebab. Wajib sebut contoh atau bukti yang melemahkan dugaan.",
    "- Jangan menghitung sendiri angka baru bila hitungan kode sudah ada di case-pack.json; salin angka persis dari tabel kode.",
    "- Ikuti catatan profil Google di paket bukti, dan jangan memperlakukan halaman yang gagal dibuka seolah dibaca.",
    "- Jangan menyebut alat dapur Nuave, nama model, kode internal (selain di tabel), atau berkas bukti di naskah untuk pembaca.",
  ].join("\n");

  const user = [
    "Pelajari case-pack.json di atas, lalu susun rencana penyelidikan untuk laporan ringkas (~2.200 kata) dalam format JSON PERSIS tanpa teks lain:",
    "{",
    '  "tesis": "satu atau dua kalimat kesimpulan utama yang tajam untuk pemilik klinik",',
    '  "judul_temuan": ["3 sampai 4 judul temuan kalimat aktif yang paling kuat buktinya"],',
    '  "calon_saran": ["tepat 3 prioritas tindakan konkret sesuai urutan dampak dan kendali klinik"],',
    '  "id_gambar_google": "satu ID G-… yang paling relevan untuk contoh Ringkasan AI Google, atau null",',
    '  "minta_bukti": ["maksimal 6 ID bukti dari catalog (C-…, G-…, H-…, P-…) yang perlu dibaca teks penuhnya di Langkah 2, terutama halaman harga situs klinik/direktori dan jawaban AI kunci"]',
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
        ? "\n(Dipotong kode di 5.000 karakter; sumber aslinya lebih panjang; jangan menulis bahwa sumbernya terpotong.)"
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
    "3. 3 sampai 4 temuan terkuat. Tiap temuan wajib memuat: **Yang kami lihat.** (angka persis dari case-pack + kutipan persis + pencocokan harga jawaban AI dengan teks halaman situs/direktori bila relevan), **Penilaian kami.** (tulis dugaan secara singkat dan WAJIB sebut contoh/bukti yang melemahkan dugaan bila ada), dan **Artinya bagi klinik Anda.**",
    "4. Pesaing utama yang disebut AI dan perbedaan konkret mereka dengan klinik ini (termasuk halaman pesaing yang dikutip).",
    "5. Apa kata AI saat pasien menyebut nama klinik (cocokkan dengan situs dan temukan sumber angka/harga yang disebut AI).",
    "6. Tiga hal yang perlu dikerjakan berurutan (apa yang dikerjakan, mengapa urutannya di situ berdasarkan kecepatan/dampak/kendali, cara memeriksa berupa butir) serta 2–3 hal yang belum menjadi prioritas.",
    "Aturan keras: jangan menghitung sendiri angka baru jika sudah ada di case-pack; jangan mengarang angka, alamat, atau kutipan; jangan menulis sebab sebagai fakta pasti; jangan menulis perkiraan lama pengerjaan atau peran admin situs.",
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
    EMAS_MENANG,
    "",
    "=== CONTOH EMAS (tiru ritme kalimat pendek dan alurnya; JANGAN salin fakta/nama/angkanya) ===",
    gold,
    "",
    "=== LEMBAR TEMUAN (satu-satunya sumber fakta untuk laporan ini) ===",
    temuan,
    "",
    "=== TUGAS ===",
    `Tulis badan laporan AI visibility utama yang lengkap namun ringkas (±2.000 sampai 2.400 kata) untuk ${input.clinicName} di ${input.area} (baris tanggal di bawah judul: "Audit ${input.auditDate}").`,
    "Ikuti aturan menulis di atas: satu gagasan per paragraf pendek, kalimat aktif, bahasa Indonesia alami untuk pemilik klinik, tanpa titik dua di tengah kalimat, tanpa urusan dapur Nuave, dan tanpa menulis Lampiran jawaban mentah (lampiran dipasang kode terpisah).",
    "JANGAN menulis ulang isi tabel secara manual. Taruh tepat keempat penanda berikut pada baris tersendiri di bagian yang sesuai:",
    "- [[tabel:pertanyaan]] di bagian Posisi klinik Anda",
    "- [[tabel:merek]] di bagian Siapa yang disebut",
    "- [[tabel:situs]] di bagian sumber yang dikutip AI",
    "- [[tabel:profil]] di bagian perbandingan profil Google",
    "Keluarkan HANYA naskah badan laporan Markdown tanpa komentar pembuka atau penutup.",
  ].join("\n");

  return { user: prompt };
}
