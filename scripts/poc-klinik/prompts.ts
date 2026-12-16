import type { CasePack, EvidenceStore } from "./case-pack";

export const MAX_EVIDENCE_IDS = 12;
export const MAX_EVIDENCE_CHARS = 8_000;
export const MAX_STEP2_EVIDENCE_TOTAL_CHARS = 44_000;

export type FindingBlockKind =
  | "kutipan_jejak"
  | "ubin_dan_batang"
  | "duel_data"
  | "kutipan_dan_banding"
  | "kutipan_dan_narasi"
  | "banding_batang";

export interface Step1Plan {
  tesis: string;
  blok_temuan: Array<{
    label: string;
    blok: FindingBlockKind;
    ringkas: string;
  }>;
  calon_prioritas: string[];
  minta_bukti: string[];
}

export interface QuoteBlock {
  buktiId: string;
  sumberJenis?: "google" | "chatgpt" | "site";
  labelSumber: string;
  kutipan: string;
  sorot?: string;
  catatan?: string;
}

export interface BarItem {
  nama: string;
  nilai: number;
  labelNilai?: string;
  milikKlinik?: boolean;
}

export interface BarChartBlock {
  judul: string;
  satuan: "rp" | "jawaban" | "ulasan";
  item: BarItem[];
}

export interface FindingCardBase {
  id: string;
  labelKartu: string;
  judul: string;
  kesimpulanBawah?: string;
  kesimpulanTenang?: boolean;
}

export interface KutipanJejakCard extends FindingCardBase {
  blok: "kutipan_jejak";
  kutipan: QuoteBlock;
  pengantar: string;
  jejak: Array<{ waktu: string; teks: string }>;
  bandingHarga?: BarChartBlock;
}

export interface UbinDanBatangCard extends FindingCardBase {
  blok: "ubin_dan_batang";
  catatanUbin?: {
    bernama?: string;
    chatgptUmum?: string;
    googleUmum?: string;
    konteksTabel?: string;
  };
  grafik: BarChartBlock;
  paragraf: string[];
}

export interface DuelDataCard extends FindingCardBase {
  blok: "duel_data";
  kiri: { label: string; nilaiUtama: string; keterangan: string };
  kanan: { label: string; nilaiUtama: string; keterangan: string };
  kutipan: QuoteBlock;
  paragraf: string[];
}

export interface KutipanDanBandingCard extends FindingCardBase {
  blok: "kutipan_dan_banding";
  kutipanBesar: QuoteBlock;
  ukuran: Array<{
    status: "ok" | "mid" | "no";
    judul: string;
    keterangan: string;
  }>;
  tabelBanding: {
    kolom: [string, string, string];
    baris: Array<{
      klinik: string;
      teksWebsite: string;
      teksAi: string;
      buktiWebsiteId?: string;
      buktiAiId?: string;
    }>;
  };
  paragraf: string[];
  modalKuat?: { label: string; teks: string };
}

export interface KutipanDanNarasiCard extends FindingCardBase {
  blok: "kutipan_dan_narasi";
  kutipan: QuoteBlock;
  paragraf: string[];
  poin?: string[];
}

export interface BandingBatangCard extends FindingCardBase {
  blok: "banding_batang";
  grafik: BarChartBlock;
  paragraf: string[];
  modalKuat?: { label: string; teks: string };
}

export type FindingCard =
  | KutipanJejakCard
  | UbinDanBatangCard
  | DuelDataCard
  | KutipanDanBandingCard
  | KutipanDanNarasiCard
  | BandingBatangCard;

export interface ReadyCopyBox {
  label: string;
  teks: string;
  punyaContohAngka?: boolean;
}

export interface PriorityStep {
  judul: string;
  tag: string[];
  paragraf: string[];
  kutipanPesaing?: QuoteBlock;
  paragrafSetelahKutipan?: string[];
  kotakSiapPakai?: ReadyCopyBox;
  paragrafPenutup?: string[];
}

export interface CardReportJson {
  sampul: {
    judul: string;
    ringkasan: string;
    keputusan?: {
      pertanyaan: string;
      jawaban: string;
      alasan: string;
    };
  };
  temuan: FindingCard[];
  akurasi: {
    judul: string;
    baris: Array<{
      infoAi: string;
      faktaKlinik: string;
      status: "ok" | "mid" | "no";
      labelStatus: string;
    }>;
  };
  prioritas: {
    judul: string;
    langkah: PriorityStep[];
  };
  ditunda: {
    judul: string;
    butir: Array<{ judul: string; penjelasan: string }>;
  };
  cekUlang: {
    judul: string;
    linimasa: Array<{ waktu: string; teks: string; utama?: boolean }>;
    baris: Array<{
      kodePertanyaan: string;
      jawabanSaatIni: string;
      tandaBerhasil: string;
    }>;
  };
}

export const FINDING_BLOCK_KINDS: readonly FindingBlockKind[] = [
  "kutipan_jejak",
  "ubin_dan_batang",
  "duel_data",
  "kutipan_dan_banding",
  "kutipan_dan_narasi",
  "banding_batang",
];

/** Condensed neutral style rules distilled from 80-pedoman-gaya-yasir.md (zero clinic data). */
export const YASIR_STYLE_GUIDE = `PEDOMAN GAYA BAHASA LAPORAN AUDIT KLINIK:
Peran: konsultan bisnis layanan kesehatan Indonesia yang berbicara langsung, sopan, lugas, dan membumi kepada pemilik klinik (dokter/manajer operasional).

Prinsip isi:
1. Buka dari dampak nyata di mata pasien (misalnya tarif lama dari luar atau salah jadwal), baru angka pencarian.
2. Bedakan "sekadar muncul di tabel tarif" dan "direkomendasikan". Jika klinik hanya tercatat sebagai tarif termahal sementara AI menyarankan klinik lain, katakan jujur.
3. Sebut nama pesaing lokal secara spesifik sesuai bukti, jangan "klinik lain".
4. Hubungkan solusi dengan operasional harian klinik (kasir, jadwal dokter, admin klinik, pengelola website, biaya per jadwal konsultasi yang benar-benar masuk).
5. Setiap angka atau merek contoh di kotak kalimat siap pakai WAJIB dibungkus <mark>...</mark> (contoh: <mark>Rp5.000.000</mark>, <mark>12 bulan</mark>). Kode akan memasang catatan peringatan kuning otomatis.

Larangan keras tanda baca dan struktur (lolos pemeriksaan mesin 100%):
- DILARANG tanda pisah em-dash (—) atau tanda hubung ganda (--). Tanda pisah pendek (–) hanya untuk rentang angka/jam seperti 08.00–21.00.
- DILARANG titik dua (:) di tengah kalimat biasa di luar kutipan asli sumber.
- DILARANG kalimat telegrafis ala slogan Inggris atau mempersonifikasi benda mati ("Situs menulis...", "Google tetap harus menjawab"). Gunakan bentuk pasif luwes ("tercantum di website") atau subjek manusia.
- DILARANG menyamakan subjek klinik dengan subjek harga ("Klinik X tampil sebagai harga tertinggi" -> "Klinik X tercatat sebagai klinik dengan tarif termahal").
- DILARANG kalimat jembatan mekanis ("Bagian sebelumnya membahas X. Bagian ini melihat Y.").
- DILARANG bocoran catatan teknis mesin ("Halaman X tidak kami baca", "Isi tabel di atas untuk dibaca", "Ada bukti yang melemahkan dugaan ini").
- DILARANG pemanis khas AI ("menyalin dengan setia", "muncul sempurna", "secara konsisten merekomendasikan", "dengan alasan yang lugas").

Kamus padanan istilah wajib:
- situs direktori / direktori bisnis -> situs pihak ketiga / platform kesehatan / portal berita online
- situs Anda / admin situs -> website klinik / website Anda / pengelola website
- Profil Bisnis Google (maks 1x dalam kurung) / dasbor / unggahan -> profil Google Maps klinik / pengaturan jam buka / postingan terbaru
- tulis sebagai teks -> diketik langsung sebagai teks di halaman website, jangan hanya ditempel dalam bentuk gambar brosur
- penafian medis -> keterangan medis singkat
- mitra bayar / mitra cicilan -> pilihan pembayaran cicilan
- skenario pencarian / kueri tanpa nama -> contoh pertanyaan calon pasien / pertanyaan umum tanpa menyebut nama klinik
- putuskan pemasangan iklan -> pertimbangkan untuk memasang iklan
- disebut di 0 dari 5 jawaban -> sama sekali tidak muncul dalam 5 kali pencarian
- disebut di 1 dari 5 jawaban -> hanya muncul 1 kali dari 5 jawaban
- Hal 1, Hal 2, Hal 3 -> Langkah 1, Langkah 2, Langkah 3

Kalibrasi kalimat (netral):
- SALAH: "AI mengenal klinik Anda. Harganya bukan dari Anda — jejaknya mengarah ke situs direktori."
  BENAR: "ChatGPT dan Google sudah mengenal klinik Anda, tetapi info harga yang muncul bukan berasal dari website klinik. Karena halaman resmi belum memuat kisaran biaya, AI mengambil angka lama dari situs pihak ketiga."
- SALAH: "Penyebabnya sederhana: Profil Bisnis Google menulis 09.00–20.00, sedangkan unggahan menulis 08.00–21.00. Putuskan pemasangan iklan sesudah cek ulang."
  BENAR: "Perbedaan ini berasal dari akun Google klinik Anda sendiri. Postingan terbaru mencantumkan 08.00–21.00, sementara pengaturan jam buka utama di profil Google Maps masih tertulis 09.00–20.00. Lengkapi dulu halaman layanan, baru pertimbangkan untuk memasang iklan."
- SALAH: "Untuk layanan itu, klinik Anda disebut di 0 dari 5 jawaban."
  BENAR: "Untuk pencarian layanan tersebut, nama klinik Anda sama sekali tidak muncul dalam 5 kali pencarian."`;

const BLOCK_CATALOG = `PILIHAN BLOK KARTU TEMUAN (pilih 3 sampai 4 blok yang paling cocok dengan bukti klinik ini; JANGAN memaksakan blok yang tidak didukung data):
1. "kutipan_jejak": { id, labelKartu, judul, blok:"kutipan_jejak", kutipan:{buktiId, sumberJenis, labelSumber, kutipan, sorot?, catatan?}, pengantar, jejak:[{waktu, teks}], bandingHarga?:{judul, satuan:"rp"|"jawaban"|"ulasan", item:[{nama, nilai, labelNilai?, milikKlinik?}]}, kesimpulanBawah?, kesimpulanTenang? }
2. "ubin_dan_batang": { id, labelKartu, judul, blok:"ubin_dan_batang", catatanUbin?:{bernama?, chatgptUmum?, googleUmum?, konteksTabel?}, grafik:{judul, satuan:"rp"|"jawaban"|"ulasan", item:[{nama, nilai, labelNilai?, milikKlinik?}]}, paragraf:[...], kesimpulanBawah? }
   (Catatan: 4 ubin angka utama diisi otomatis oleh kode dari buku fakta; Anda cukup mengisi grafik batang + paragraf analisis.)
3. "duel_data": { id, labelKartu, judul, blok:"duel_data", kiri:{label, nilaiUtama, keterangan}, kanan:{label, nilaiUtama, keterangan}, kutipan:{buktiId, sumberJenis, labelSumber, kutipan, catatan?}, paragraf:[...], kesimpulanBawah?, kesimpulanTenang? }
4. "kutipan_dan_banding": { id, labelKartu, judul, blok:"kutipan_dan_banding", kutipanBesar:{buktiId, labelSumber, kutipan}, ukuran:[{status:"ok"|"mid"|"no", judul, keterangan}], tabelBanding:{kolom:[k1,k2,k3], baris:[{klinik, teksWebsite, teksAi, buktiWebsiteId?, buktiAiId?}]}, paragraf:[...], modalKuat?:{label, teks}, kesimpulanBawah? }
5. "kutipan_dan_narasi": { id, labelKartu, judul, blok:"kutipan_dan_narasi", kutipan:{buktiId, sumberJenis, labelSumber, kutipan, catatan?}, paragraf:[...], poin?:[...], kesimpulanBawah?, kesimpulanTenang? }
6. "banding_batang": { id, labelKartu, judul, blok:"banding_batang", grafik:{judul, satuan:"rp"|"jawaban"|"ulasan", item:[{nama, nilai, labelNilai?, milikKlinik?}]}, paragraf:[...], modalKuat?:{label, teks}, kesimpulanBawah? }`;

export function buildStep1Prompt(casePackJson: string): {
  system: string;
  cached: string;
  user: string;
} {
  const system = [
    "Anda konsultan dan penyelidik Nuave. Tugas Anda menyusun laporan audit jawaban AI klinik dalam bentuk JSON per kartu yang tajam, akurat, dan alami (sekitar 2.000 sampai 2.500 kata) untuk pemilik klinik non-teknis.",
    "",
    "Aturan bukti keras:",
    "- Cocokkan angka harga di jawaban AI dengan sharedPrices, halaman situs (H-*), dan profil Google (P-*). Jangan bilang sumber tidak terlacak bila ada di bukti.",
    "- Periksa ownMentionContext (apakah kemunculan hanya baris tabel tarif) dan perbedaan jadwal/deskripsi di profiles vs website klinik.",
    "- Periksa siteMapPaths untuk melihat halaman layanan, dokter, dan blog yang sudah dimiliki klinik.",
    "- Semua angka di luar <mark> wajib persis berasal dari case-pack atau bukti yang dibaca. Setiap kutipan wajib harfiah dari bukti ber-ID.",
    "- Jangan menyebut alat dapur, nama model, kode internal (selain kodePertanyaan pada cekUlang), atau berkas sistem di teks laporan.",
    "",
    YASIR_STYLE_GUIDE,
  ].join("\n");

  const user = [
    "Pelajari case-pack.json di atas, lalu susun rencana penyelidikan dalam format JSON PERSIS tanpa teks lain:",
    "{",
    '  "tesis": "1-2 kalimat simpulan bisnis utama yang tajam untuk pemilik klinik",',
    '  "blok_temuan": [',
    '    {"label": "label pendek kartu", "blok": "kutipan_jejak|ubin_dan_batang|duel_data|kutipan_dan_banding|kutipan_dan_narasi|banding_batang", "ringkas": "inti bukti dan argumen"}',
    "  ],",
    '  "calon_prioritas": ["tepat 3 langkah perbaikan konkret sesuai kendali klinik"],',
    `  "minta_bukti": ["maksimal ${MAX_EVIDENCE_IDS} ID bukti (C-..., G-..., H-..., P-...) yang paling penting dibaca penuh di Langkah 2: jawaban AI dengan tabel harga/rekomendasi, halaman sumber harga pihak ketiga, halaman layanan/dokter klinik, halaman pesaing utama, dan profil Google bila perlu"]`,
    "}",
    `Aturan: blok_temuan 3 sampai 4 kartu (pilih blok yang benar-benar didukung bukti klinik ini), calon_prioritas tepat 3 butir, minta_bukti maksimal ${MAX_EVIDENCE_IDS} ID valid dari catalog.`,
  ].join("\n");

  return { system, cached: casePackJson, user };
}

/** Smart window extractor for long pages so city/clinic/price sections past char 5,000 are never lost. */
export function sliceEvidenceForStep2(
  text: string,
  opts: { area: string; ownForms: readonly string[]; maxChars: number },
): { text: string; sliced: boolean } {
  const clean = text.trim();
  if (clean.length <= opts.maxChars) {
    return { text: clean, sliced: false };
  }

  const lower = clean.toLowerCase();
  const maxChars = opts.maxChars;
  const intervals: Array<[number, number]> = [[0, Math.min(clean.length, 1_500)]];
  const pushWindow = (pos: number, before: number, after: number) => {
    if (pos < 0) return;
    intervals.push([
      Math.max(0, pos - before),
      Math.min(clean.length, pos + after),
    ]);
  };

  // Prioritize own clinic mentions and city/area mentions
  const needles = [
    ...opts.ownForms.map((f) => f.trim().toLowerCase()).filter((f) => f.length >= 3),
    opts.area.trim().toLowerCase(),
  ].filter(Boolean);

  for (const needle of needles) {
    let idx = lower.indexOf(needle);
    let hits = 0;
    while (idx >= 0 && hits < 3) {
      pushWindow(idx, 350, 2_200);
      idx = lower.indexOf(needle, idx + 1_200);
      hits += 1;
    }
  }

  // Also capture high-signal price/installment/doctor-experience passages
  const signalRe =
    /(?:Rp\s?\d{1,3}(?:\.\d{3})+|\bcicilan\b|\bpaylater\b|\bkredivo\b|\bsp\.?ort\b|\bpengalaman\b)/gi;
  let m: RegExpExecArray | null;
  let sigHits = 0;
  while ((m = signalRe.exec(clean)) && sigHits < 4) {
    pushWindow(m.index, 250, 750);
    signalRe.lastIndex = m.index + 900;
    sigHits += 1;
  }

  // Merge overlapping intervals while preserving chronological order
  intervals.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const [s, e] of intervals) {
    const prev = merged.at(-1);
    if (prev && s <= prev[1] + 120) {
      prev[1] = Math.max(prev[1], e);
    } else {
      merged.push([s, e]);
    }
  }

  // Pack windows up to maxChars, guaranteeing the head window + first own/area window fit
  const pieces: string[] = [];
  let used = 0;
  for (const [s, e] of merged) {
    const remaining = maxChars - used - (pieces.length ? 8 : 0);
    if (remaining < 180) break;
    const end = Math.min(e, s + remaining);
    pieces.push(clean.slice(s, end).trim());
    used += end - s + (pieces.length > 1 ? 8 : 0);
  }

  return { text: pieces.join("\n[...]\n"), sliced: true };
}

export function buildStep2Prompt(input: {
  step1Prompt: { system: string; cached: string };
  pack: CasePack;
  plan: Step1Plan;
  evidenceIds: readonly string[];
  store: EvidenceStore;
}): { system: string; cached: string; user: string } {
  let remainingTotal = MAX_STEP2_EVIDENCE_TOTAL_CHARS;
  const buktiBlocks: string[] = [];

  for (const id of input.evidenceIds) {
    if (remainingTotal < 600) break;
    const item = input.store[id];
    if (!item || item.status !== "terambil") continue;
    const perLimit = Math.min(MAX_EVIDENCE_CHARS, remainingTotal);
    const sliced = sliceEvidenceForStep2(item.text, {
      area: input.pack.clinic.area,
      ownForms: input.pack.ownNameForms,
      maxChars: perLimit,
    });
    remainingTotal -= sliced.text.length;
    const note = sliced.sliced
      ? "\n(Potongan bagian relevan halaman oleh kode; jangan menyebut teks terpotong.)"
      : "";
    buktiBlocks.push(`=== ${id} (${item.label}) ===\n${sliced.text}${note}`);
  }

  const validCodes = input.pack.questions.map((q) => `${q.code}: ${q.text}`).join("\n");

  const user = [
    "Berdasarkan case-pack.json, rencana Langkah 1, dan bukti terpilih di bawah, isi seluruh kartu laporan dalam JSON PERSIS (tanpa komentar atau teks di luar JSON).",
    "",
    "Rencana Langkah 1:",
    JSON.stringify(input.plan, null, 2),
    "",
    buktiBlocks.length
      ? `Bukti terpilih (${buktiBlocks.length} berkas):\n\n${buktiBlocks.join("\n\n")}`
      : "Tidak ada bukti tambahan yang diminta; gunakan case-pack.json.",
    "",
    BLOCK_CATALOG,
    "",
    "SKEMA JSON LENGKAP YANG WAJIB DIKELUARKAN:",
    "{",
    '  "sampul": { "judul": "...", "ringkasan": "...", "keputusan": { "pertanyaan": "kutip pertanyaan pemilik jika ada", "jawaban": "...", "alasan": "..." } },',
    '  "temuan": [ /* 3 sampai 4 kartu temuan memakai blok di atas */ ],',
    '  "akurasi": { "judul": "...", "baris": [{ "infoAi": "...", "faktaKlinik": "...", "status": "ok|mid|no", "labelStatus": "..." }] },',
    '  "prioritas": { "judul": "...", "langkah": [ /* tepat 3 objek: { judul, tag:[...], paragraf:[...], kutipanPesaing?:{buktiId, sumberJenis:"site", labelSumber, kutipan}, paragrafSetelahKutipan?:[...], kotakSiapPakai?:{label, teks, punyaContohAngka?:boolean}, paragrafPenutup?:[...] } */ ] },',
    '  "ditunda": { "judul": "...", "butir": [ /* 3 sampai 4 objek: { judul, penjelasan } */ ] },',
    '  "cekUlang": { "judul": "...", "linimasa": [ /* 4 objek: { waktu, teks, utama?:boolean } */ ], "baris": [ /* 3 sampai 5 objek: { kodePertanyaan, jawabanSaatIni, tandaBerhasil } */ ] }',
    "}",
    "",
    "Daftar kodePertanyaan valid (untuk cekUlang.baris):",
    validCodes,
    "",
    "ATURAN KERAS WAJIB LOLOS PEMERIKSAAN MESIN:",
    "1. Setiap objek kutipan wajib berisi buktiId valid dan teks kutipan HARFIAH dari isi bukti ber-ID tersebut (jangan memparafrase kutipan).",
    "2. Di kotakSiapPakai.teks, bungkus SETIAP angka/merek ilustrasi contoh dengan <mark>...</mark>. Di luar <mark>, dilarang menulis angka yang tidak ada di bukti.",
    "3. Patuhi seluruh larangan tanda baca dan kamus istilah di system prompt: nol em-dash (—), nol titik dua (:) di tengah kalimat biasa, nol kalimat jembatan, nol istilah terlarang.",
    "4. Panjang total narasi seluruh kartu sekitar 2.000 sampai 2.500 kata, padat dan langsung ke keputusan bisnis.",
  ].join("\n");

  return {
    system: input.step1Prompt.system,
    cached: input.step1Prompt.cached,
    user,
  };
}

export function buildRepairPrompt(input: {
  report: CardReportJson;
  failedCardIds: readonly string[];
  violations: ReadonlyArray<{ cardId: string; code: string; message: string }>;
  evidenceSnippets: ReadonlyArray<{ id: string; label: string; text: string }>;
}): { system: string; cached: string; user: string } {
  const subset: Record<string, unknown> = {};
  for (const cid of input.failedCardIds) {
    if (cid === "sampul") subset.sampul = input.report.sampul;
    else if (cid === "akurasi") subset.akurasi = input.report.akurasi;
    else if (cid === "prioritas") subset.prioritas = input.report.prioritas;
    else if (cid === "ditunda") subset.ditunda = input.report.ditunda;
    else if (cid === "cekUlang") subset.cekUlang = input.report.cekUlang;
    else if (cid.startsWith("temuan:")) {
      const idx = Number(cid.slice("temuan:".length));
      if (Number.isInteger(idx) && input.report.temuan[idx]) {
        subset[cid] = input.report.temuan[idx];
      }
    }
  }

  const system = [
    "Anda penyunting perbaikan kartu laporan Nuave. Perbaiki HANYA kartu yang gagal pemeriksaan mesin di bawah ini tanpa mengarang fakta atau angka baru.",
    "",
    YASIR_STYLE_GUIDE,
  ].join("\n");

  const user = [
    "Daftar pelanggaran yang wajib dibetulkan:",
    ...input.violations.map((v) => `- [${v.cardId}] (${v.code}): ${v.message}`),
    "",
    "Kartu yang perlu diperbaiki:",
    JSON.stringify(subset, null, 2),
    "",
    input.evidenceSnippets.length
      ? `Cuplikan bukti acuan:\n${input.evidenceSnippets.map((e) => `=== ${e.id} (${e.label}) ===\n${e.text.slice(0, 2_500)}`).join("\n\n")}`
      : "",
    "",
    "Keluarkan HANYA objek JSON dengan kunci kartu persis seperti 'Kartu yang perlu diperbaiki' di atas (misalnya {\"temuan:0\": {...}, \"prioritas\": {...}}), tanpa teks lain.",
  ]
    .filter(Boolean)
    .join("\n");

  return { system, cached: "", user };
}

function extractJsonObject(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const brace = /\{[\s\S]*\}/.exec(candidate);
  if (!brace) return null;
  try {
    const parsed: unknown = JSON.parse(brace[0]);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function parseStep1Plan(rawText: string): Step1Plan | null {
  const v = extractJsonObject(rawText);
  if (!v) return null;
  if (typeof v.tesis !== "string" || !v.tesis.trim()) return null;
  if (!Array.isArray(v.blok_temuan) || v.blok_temuan.length === 0) return null;
  if (!Array.isArray(v.calon_prioritas) || v.calon_prioritas.length === 0) return null;
  if (!Array.isArray(v.minta_bukti)) return null;

  const validBloks = new Set<string>(FINDING_BLOCK_KINDS);
  const blokTemuan: Step1Plan["blok_temuan"] = [];
  for (const item of v.blok_temuan) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    if (
      typeof o.label === "string" &&
      typeof o.blok === "string" &&
      validBloks.has(o.blok) &&
      typeof o.ringkas === "string"
    ) {
      blokTemuan.push({
        label: o.label.trim(),
        blok: o.blok as FindingBlockKind,
        ringkas: o.ringkas.trim(),
      });
    }
  }
  const calonPrioritas = v.calon_prioritas
    .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
    .map((x) => x.trim())
    .slice(0, 3);
  const mintaBukti = [
    ...new Set(
      v.minta_bukti
        .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
        .map((x) => x.trim()),
    ),
  ].slice(0, MAX_EVIDENCE_IDS);

  if (!blokTemuan.length || !calonPrioritas.length) return null;
  return {
    tesis: v.tesis.trim(),
    blok_temuan: blokTemuan.slice(0, 4),
    calon_prioritas: calonPrioritas,
    minta_bukti: mintaBukti,
  };
}

export function parseCardReportJson(rawText: string): CardReportJson | null {
  const v = extractJsonObject(rawText);
  if (!v) return null;
  if (!v.sampul || typeof v.sampul !== "object") return null;
  if (!Array.isArray(v.temuan) || v.temuan.length === 0) return null;
  if (!v.akurasi || typeof v.akurasi !== "object") return null;
  if (!v.prioritas || typeof v.prioritas !== "object") return null;
  if (!v.ditunda || typeof v.ditunda !== "object") return null;
  if (!v.cekUlang || typeof v.cekUlang !== "object") return null;
  const sampul = v.sampul as Record<string, unknown>;
  if (typeof sampul.judul !== "string" || typeof sampul.ringkasan !== "string") {
    return null;
  }
  return v as unknown as CardReportJson;
}

export function parseRepairPatch(rawText: string): Record<string, unknown> | null {
  return extractJsonObject(rawText);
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
