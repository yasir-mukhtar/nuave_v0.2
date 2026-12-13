/**
 * Gold recipe port, PR 6b-2: what the synthetic clients answer for a gold
 * recipe ("emas") order's calls (the step's purposes `resep-<langkah>`), so
 * a synthetic order runs the same steps as a live one, to the review queue,
 * with no model and no cost (`next dev`, the offline tests).
 *
 * The answers are labelled synthetic and made for any clinic name and area.
 * They hold no count and no evidence number of their own: every number in
 * the report comes from code's tables, the investigator's sheet draws no
 * flag from the code checker (so no correction call is made), and READY
 * passes on the report the assembly builds around them (the seven
 * sections, three jobs in section 6, the tables, the box and the appendix
 * are code's).
 */

/** The three jobs, as section 9 of the sheet and section 6 of the report
 * title them. */
const HAL = [
  "Tulis harga layanan utama di halaman layanan",
  "Minta ulasan pasien di profil Google",
  "Samakan jam buka di situs dan profil Google",
] as const;

const urut = ["pertama", "kedua", "ketiga"] as const;

function isiHal(label: string, n: number): string {
  return `**Mengapa ${urut[n]}.** ${label} Temuan ${n + 1} menunjukkan bahwa hal ini paling dekat dengan pertanyaan calon pasien. Penilaian kami, pekerjaan ini murah dan hasilnya cepat terlihat di halaman.\n\n**Yang dikerjakan:**\n\n- Tulis kalimatnya sebagai teks biasa di halaman, bukan sebagai gambar.\n- Pakai kata yang sama dengan pertanyaan calon pasien.\n\n**Cara memeriksa:**\n\n- Buka halamannya, lalu cari kalimat itu.`;
}

function temuan(label: string, n: number, judul: string): string {
  return `### Temuan ${n}. ${judul}\n\n**Yang kami lihat.**\n\n- ${label} Halaman yang kami baca memuat teks sintetis tentang hal ini.\n\n**Penilaian kami.** Dugaan kami, hal ini ikut menentukan jawaban AI.\n\n**Artinya bagi klinik Anda.** Calon pasien belum menemukan hal ini di halaman klinik.`;
}

/** The address of the synthetic draft's one footnote (PR 7a). */
export const ALAMAT_KAKI =
  "https://klinik-sintetis.test/layanan/halaman-layanan-utama";

/** The one sentence of the draft the synthetic editor changes. */
const KALIMAT_SUNTING = "Ada tiga temuan.";

const JUDUL_TEMUAN = [
  "Halaman layanan belum menulis harga",
  "Profil Google belum banyak memuat ulasan",
  "Jam buka di situs dan di profil Google berbeda",
] as const;

/**
 * The synthetic answer of one call of a gold recipe order, or null when
 * the purpose is not one of its calls.
 */
export function jawabanSintetisEmas(
  purpose: string,
  input: { name: string; area: string; label: string },
): string | null {
  if (!purpose.startsWith("resep-")) return null;
  const langkah = purpose.slice("resep-".length);
  const { name: K, area: kota, label } = input;
  // The investigator: the plan, the findings, the comparison, the jobs,
  // the recheck, and the summary last.
  if (langkah === "rencana")
    return `**Terlihat di data.**\n- ${label} Pola sintetis tentang ${K}.\n\n**Dugaan yang perlu diuji.**\n- ${label} Dugaan sintetis. Menguatkan: bukti sintetis. Melemahkan: bukti sintetis lain.\n\n**Kerangka temuan.**\n${JUDUL_TEMUAN.map((j, i) => `Temuan ${i + 1}. ${j}.`).join("\n")}\n\n**Pertanyaan yang masih terbuka.**\n- ${label} Tidak ada.\n\nMINTA: tidak ada`;
  if (/^temuan-\d+$/.test(langkah))
    return langkah === "temuan-1"
      ? `## 8. Temuan\n\n${label} Tiga temuan sintetis.\n\n${JUDUL_TEMUAN.map((j, i) => temuan(label, i + 1, j)).join("\n\n")}`
      : `${label} Tidak ada temuan lain.`;
  if (langkah === "pembanding")
    return `## 4. Klinik yang kami periksa\n\n- ${label} Situs ${K} memuat halaman layanan dan halaman kontak.\n- Badan usaha tidak tercantum di halaman yang kami baca.\n\n## 7. Siapa yang disebut\n\n${label} Klinik lain disebut untuk pertanyaan tanpa nama.\n\n- Klinik lain menulis layanan di halamannya.\n\n**Pembanding yang halamannya kami baca.** ${label} Tidak ada pembanding yang halamannya kami baca.`;
  if (langkah === "saran")
    return `## 9. Tiga hal yang perlu dikerjakan\n\n${label} Urutannya mengikuti temuan.\n\n${HAL.map((t, i) => `### Hal ${i + 1}. ${t}\n\n${isiHal(label, i)}`).join("\n\n")}`;
  if (langkah === "tutup")
    return `## 10. Cek ulang\n\n| Pertanyaan | Hasil hari ini | Kalau hasilnya berubah |\n|---|---|---|\n| klinik gigi di ${kota} | belum menyebut ${K} | periksa halaman layanan |\n\n## 11. Hal-hal yang belum menjadi prioritas\n\n- ${label} Iklan belum menjadi prioritas, karena halaman layanan belum menulis harga.`;
  if (langkah === "cerita")
    return `Judul laporan: ${label} ${K} belum banyak disebut AI untuk pertanyaan tanpa nama di ${kota}\n\n## 2. Cerita utama\n\n${label} Penilaian kami, halaman layanan perlu diperbarui lebih dulu.\n\nSatu hal melemahkan dugaan ini. Klinik lain yang tidak menulis harga tetap disebut.\n\n**Tiga hal yang perlu dikerjakan, sesuai prioritasnya:**\n\n${HAL.map((t, i) => `${i + 1}. ${t}. Alasannya ada di Temuan ${i + 1}.`).join("\n")}`;
  // The editor's first half: one pair, which applies exactly once (the
  // sentence is in the writer's second part below). The correction and the
  // editor's other half: no pair.
  if (langkah === "sunting-1")
    return JSON.stringify({
      ganti: [
        {
          lama: KALIMAT_SUNTING,
          baru: `${KALIMAT_SUNTING.slice(0, -1)}, dari yang paling penting.`,
        },
      ],
    });
  if (langkah === "koreksi-lembar" || /^sunting-\d+$/.test(langkah))
    return '{"ganti":[]}';
  // The writer: the seven sections in five parts.
  if (langkah === "naskah-1")
    return `# ${label} ${K} belum banyak disebut AI untuk pertanyaan tanpa nama di ${kota}\n\nLaporan ini menjawab empat hal.\n\n**Pertama**, bagaimana posisi ${K} di jawaban ChatGPT dan Ringkasan AI Google.\n\n**Kedua**, mengapa posisinya begitu.\n\n**Ketiga**, klinik mana yang disebut AI saat ${K} tidak disebut.\n\n**Keempat**, apa yang perlu dikerjakan untuk meningkatkan posisi ${K}.\n\n## 1. Jawaban singkat\n\n${label} ${K} belum banyak disebut untuk pertanyaan tanpa nama.\n\nRingkasan AI Google adalah kotak jawaban yang disusun AI Google dan tampil di atas hasil pencarian biasa.\n\n${HAL.map((t, i) => `**${urut[i][0].toUpperCase()}${urut[i].slice(1)}, ${t[0].toLowerCase()}${t.slice(1)}.**`).join("\n\n")}\n\n## 2. Posisi klinik Anda\n\n${label} Tabel di bawah memuat hasil tiap pertanyaan.\n\n[[tabel:pertanyaan]]`;
  if (langkah === "naskah-2")
    // PR 7a: one footnote, so a synthetic order's page shows the block
    // "Catatan kaki" (the address is made up, under `.test`).
    return `## 3. Mengapa hasilnya seperti ini\n\n${label} ${KALIMAT_SUNTING}\n\n${JUDUL_TEMUAN.map((j, i) => `### Temuan ${i + 1}. ${j}\n\n${label} Halaman yang kami baca memuat teks sintetis tentang hal ini.${i === 0 ? "[^1]" : ""}`).join("\n\n")}\n\n[^1]: ${ALAMAT_KAKI}`;
  if (langkah === "naskah-3") return "(tidak ada temuan lagi)";
  if (langkah === "naskah-4")
    return `## 4. Siapa yang disebut, dan apa bedanya dengan ${K}\n\n${label} Tabel di bawah memuat klinik yang disebut.\n\n[[tabel:merek]]\n\n[[tabel:situs]]\n\n[[tabel:profil]]\n\n## 5. Apa kata AI tentang klinik Anda\n\n${label} Jawaban AI menyebut ${K} sebagai klinik gigi di ${kota}.`;
  if (langkah === "naskah-5")
    return `## 6. Bagaimana meningkatkan posisi klinik Anda di mata AI\n\n${label} Tiga hal ini berurutan menurut prioritasnya.\n\n${HAL.map((t, i) => `### Hal ${i + 1}. ${t}\n\n${isiHal(label, i)}`).join("\n\n")}\n\n## 7. Hal-hal yang belum menjadi prioritas\n\n- ${label} Iklan belum menjadi prioritas, karena halaman layanan belum menulis harga.`;
  // A call this module does not know: an empty answer would be a failed
  // try, so say what it is.
  return `${label} Jawaban sintetis untuk ${langkah}.`;
}
