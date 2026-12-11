/**
 * Test-only: made-up answers for every call of one gold recipe run, for
 * the synthetic order of `kasus-sintetis.test-helper.ts` ("Melati Dental",
 * no real clinic). Another order gets the same answers with its own name
 * and area put in (`jawabanTiruan`), so a real export can run through the
 * same stages too.
 *
 * The answers are written to reach what the sheet, the draft, the editing
 * and the assembly have to handle:
 *
 * - the investigator: four findings in two calls, evidence numbers and
 *   code's tags, a line with a fact book key, an outside source's address,
 *   a count that differs from the fact book (so the correction is called),
 *   the summary written last with the mock-up's pick;
 * - the correction: in a code fence, curly quotation marks and a trailing
 *   comma, a pair that fixes the count, one that rewrites a table marker,
 *   and one that is not found;
 * - the writer: a box of its own before section 1, section 1 naming only
 *   two of the three jobs, footnotes numbered [^1] in two parts and a mark
 *   with no text, a part with nothing more to write, a table marker
 *   written loosely, one dropped, a brand table of its own, a count that
 *   differs from the fact book, and an appendix of its own;
 * - the editor: pairs that apply exactly, loosely, and not at all.
 *
 * No count here is right only under the counting rule before 7 December:
 * the runner at 31c9d99 checks with that rule's spellings (review 116,
 * 284-N1), so the flags stay comparable. `emas-rakit.test.ts` tests that
 * case on its own.
 *
 * Nothing here imports the module: the reference made with the runner at
 * 31c9d99 reads the very same answers.
 */

/** The answers of one run, by step (`langkah`). */
export function jawabanTiruan(kasus: {
  intake: { name: string; area: { name: string } };
}): Record<string, string> {
  const K = kasus.intake.name;
  const kota = kasus.intake.area.name;
  const hal = [
    "Tulis harga behel di halaman pasang behel",
    "Minta ulasan pasien behel di profil Google",
    "Samakan jam buka di situs dan profil Google",
  ];
  const isiHal = (n: number) =>
    `**Mengapa ${["pertama", "kedua", "ketiga"][n]}.** Temuan ${n + 1} menunjukkan hal ini paling dekat dengan pertanyaan calon pasien. Penilaian kami, pekerjaan ini paling murah dan paling cepat terlihat hasilnya di halaman.\n\n**Yang dikerjakan:**\n\n- Tulis kalimatnya sebagai teks biasa di halaman, bukan gambar.\n- Pakai kata yang sama dengan pertanyaan calon pasien.\n\n**Cara memeriksa:**\n\n- Buka halamannya dan cari kalimat itu.`;
  return {
    rencana: `**Terlihat di data.**\n- ChatGPT jarang menyebut ${K} untuk pertanyaan tanpa nama.\n- Klinik Kenanga disebut di hampir semua jawaban tanpa nama.\n\n**Dugaan yang perlu diuji.**\n- Halaman pasang behel tanpa harga. Menguatkan: pesaing yang disebut menulis harga. Melemahkan: pesaing lain tanpa harga tetap disebut.\n\n**Kerangka temuan.**\nTemuan 1. Halaman pasang behel tidak menulis harga.\nTemuan 2. Klinik Kenanga menulis harga dan cicilan.\nTemuan 3. Artikel berita menulis biaya ${K}.\nTemuan 4. ChatGPT jarang menyebut ${K} untuk pertanyaan tanpa nama.\n\n**Pertanyaan yang masih terbuka.**\n- Apakah halaman galeri memuat harga dalam gambar.\n\nMINTA: C-N2-1, H-4`,
    "temuan-1": `## 8. Temuan\n\nEmpat temuan, dari yang paling kuat.\n\n### Temuan 1. Halaman pasang behel tidak menulis harga\n\n**Yang kami lihat.**\n\n- Halaman pasang behel memuat "Behel Metal" dan "Behel Keramik", tanpa harga [H-2].\n- chatgpt.P1.sendiri tercatat untuk pertanyaan pasang behel [hitungan].\n\n**Penilaian kami.** Dugaan kami, harga yang tertulis membantu AI memilih klinik untuk pertanyaan harga.\n\n**Artinya bagi klinik Anda.** Calon pasien yang bertanya harga tidak menemukan angka ${K}.\n\n### Temuan 2. Klinik Kenanga menulis harga dan cicilan\n\n**Yang kami lihat.**\n\n- Halaman behel Klinik Kenanga menulis "Rp 6.000.000 – Rp 12.000.000" dan "Tersedia cicilan 0%" [H-3].\n\n**Penilaian kami.** Penilaian kami, halaman itu menjawab dua pertanyaan sekaligus.\n\n**Artinya bagi klinik Anda.** Pesaing yang disebut menulis apa yang ditanyakan.\n\n### Temuan 3. Artikel berita menulis biaya ${K}\n\n**Yang kami lihat.**\n\n- Artikel berita lokal menulis biaya perawatan mulai Rp7.500.000. Alamat: https://beritadepok.test/artikel/klinik-gigi-depok [H-4]\n- Rating dan ulasan tercatat di profil Google [Profil Google, kode].\n\n**Penilaian kami.** Dugaan kami, angka itu dipakai AI karena situs sendiri tidak menulisnya [kode, C-N2-1].\n\n**Artinya bagi klinik Anda.** Angka orang lain bisa menjadi angka Anda di jawaban AI.`,
    "temuan-2": `### Temuan 4. ChatGPT jarang menyebut ${K} untuk pertanyaan tanpa nama\n\n**Yang kami lihat.**\n\n- ChatGPT menyebut ${K} di 2 dari 4 jawaban untuk pertanyaan tanpa nama [hitungan].\n\n**Penilaian kami.** Dugaan kami, ${K} kalah oleh klinik yang menulis harga.\n\n**Artinya bagi klinik Anda.** Pasien baru jarang mendengar nama Anda dari ChatGPT.`,
    pembanding: `## 4. Klinik yang kami periksa\n\n- Situs menulis "Kami melayani perawatan gigi keluarga dengan dokter yang sabar" [H-1].\n- Badan usaha tidak tercantum di halaman yang kami baca.\n\n## 7. Siapa yang disebut\n\nKlinik Kenanga paling sering disebut untuk pertanyaan tanpa nama [hitungan].\n\n- Klinik Kenanga menulis harga dan cicilan di halamannya [H-3].\n\n**Pembanding yang halamannya kami baca.** Klinik Kenanga menulis "Tersedia cicilan 0% dan garansi braket satu tahun." [H-3]`,
    saran: `## 9. Tiga hal yang perlu dikerjakan\n\nUrutannya mengikuti temuan.\n\n${hal.map((t, i) => `### Hal ${i + 1}. ${t}\n\n${isiHal(i)}`).join("\n\n")}`,
    tutup: `## 10. Cek ulang\n\n| Pertanyaan | Hasil hari ini | Kalau hasilnya berubah |\n|---|---|---|\n| tempat pasang behel di ${kota} | belum menyebut ${K} | periksa halaman behel |\n\n## 11. Hal-hal yang belum menjadi prioritas\n\n- Iklan Google untuk behel, karena halaman behel belum menulis harga.`,
    cerita: `Judul laporan: ${K} jarang disebut ChatGPT untuk pertanyaan tanpa nama di ${kota}\n\n## 2. Cerita utama\n\nPengelola menimbang iklan Google untuk behel. Penilaian kami, halaman pasang behel perlu diperbarui lebih dulu [H-2].\n\nSatu hal melemahkan dugaan ini. Senyum Sehat tidak menulis harga, tetapi tetap disebut [C-T1-2].\n\n**Tiga hal yang perlu dikerjakan, sesuai prioritasnya:**\n\n${hal.map((t, i) => `${i + 1}. ${t}. Alasannya ada di Temuan ${i + 1}.`).join("\n")}\n\nGambar tiruan: G-P1-1.`,
    "koreksi-lembar": `Berikut perbaikannya:\n\`\`\`json\n{“ganti”:[{“lama”: “menyebut ${K} di 2 dari 4 jawaban untuk pertanyaan tanpa nama”, “baru”: “menyebut ${K} di 1 dari 4 jawaban untuk pertanyaan tanpa nama”}, {“lama”: “[[tabel:merek]]”, “baru”: “[[Tabel: Merek]]”}, {“lama”: “kalimat yang tidak ada di lembar”, “baru”: “x”},]}\n\`\`\``,
    "naskah-1": `# ${K} jarang disebut ChatGPT untuk pertanyaan tanpa nama di ${kota}\n\nAudit 1 Desember 2026\n\nLaporan ini menjawab empat hal.\n\n**Pertama**, bagaimana posisi ${K} di jawaban ChatGPT dan Ringkasan AI Google.\n\n**Kedua**, mengapa posisinya begitu.\n\n**Ketiga**, klinik mana yang disebut AI saat ${K} tidak disebut.\n\n**Keempat**, apa yang perlu dikerjakan untuk meningkatkan posisi ${K}.\n\n## Cara kerja audit ini\n\nKami bertanya lima pertanyaan.\n\n## 1. Jawaban singkat\n\nChatGPT menyebut ${K} di 2 dari 4 jawaban untuk pertanyaan tanpa nama. Klinik Kenanga lebih sering disebut.\n\nRingkasan AI Google adalah kotak jawaban yang disusun AI Google dan tampil di atas hasil pencarian biasa.\n\nSebuah artikel berita lokal menulis biaya perawatan ${K} mulai Rp7.500.000.[^1]\n\n**Pertama, ${hal[0].toLowerCase()}.**\n\n**Kedua, ${hal[1].toLowerCase()}.**\n\n## 2. Posisi klinik Anda\n\n[[tabel:pertanyaan]]\n\n[^1]: https://beritadepok.test/artikel/klinik-gigi-depok`,
    "naskah-2": `## 3. Mengapa hasilnya seperti ini\n\nAda empat temuan.\n\n### Temuan 1. Halaman pasang behel tidak menulis harga\n\nHalaman pasang behel ${K} menyebut behel metal dan keramik, tanpa harga.[^1]\n\n### Temuan 2. Klinik Kenanga menulis harga dan cicilan\n\nKlinik Kenanga menulis harga behel metal dan cicilan 0%.[^2]\n\n### Temuan 3. Artikel berita menulis biaya ${K}\n\nAngka di artikel itu bukan angka dari situs ${K}.\n\n### Temuan 4. ChatGPT jarang menyebut ${K} untuk pertanyaan tanpa nama\n\nPasien baru jarang mendengar nama ${K} dari ChatGPT.\n\n[^1]: https://melatidental.test/pasang-behel`,
    "naskah-3": "(tidak ada temuan lagi)",
    "naskah-4": `## 4. Siapa yang disebut, dan apa bedanya dengan ${K}\n\n[[table: brands]]\n\n| Klinik | ChatGPT | Ringkasan AI Google |\n|---|---|---|\n| Klinik Kenanga | 4 dari 4 | 2 dari 3 |\n\nKlinik Kenanga paling sering disebut.\n\n[[tabel:profil]]\n\n## 5. Apa kata AI tentang klinik Anda\n\nChatGPT menulis bahwa ${K} "dikenal ramah untuk keluarga".`,
    "naskah-5": `## 6. Bagaimana meningkatkan posisi klinik Anda di mata AI\n\nTiga hal ini berurutan menurut prioritasnya.\n\n${hal.map((t, i) => `### Hal ${i + 1}. ${t}\n\n${isiHal(i)}`).join("\n\n")}\n\n## 7. Hal-hal yang belum menjadi prioritas\n\n- Iklan Google untuk behel belum menjadi prioritas, karena halaman behel belum menulis harga.\n\n## Lampiran\n\nKarangan lampiran penulis.`,
    "sunting-1": `{"ganti":[{"lama":"Ada empat temuan.","baru":"Ada empat temuan, dari yang paling penting."},{"lama":"Halaman pasang behel  ${K} menyebut","baru":"Halaman pasang behel ${K} hanya menyebut"},{"lama":"kalimat yang tidak ada di laporan","baru":"x"}]}`,
    "sunting-2": `\`\`\`json\n{"ganti":[{"lama":"ChatGPT menulis bahwa ${K} “dikenal ramah untuk keluarga”.","baru":"ChatGPT menulis bahwa ${K} \\"dikenal ramah untuk keluarga\\", tanpa menyebut harga."},]}\n\`\`\``,
  };
}

/**
 * The same answers with two more things a writer does (review 122,
 * 288-N4), for a second run against the runner: a profile table of its
 * own in naskah-4, with ratings it made up, which the assembly takes out
 * for code's; and one footnote label with two texts in each of two
 * parts, so joining the draft notes the same thing twice (the runner
 * keeps both notes, ahead of the assembly's own, never merged with them).
 */
export function jawabanTiruanLagi(kasus: {
  intake: { name: string; area: { name: string } };
}): Record<string, string> {
  const j = jawabanTiruan(kasus);
  const K = kasus.intake.name;
  return {
    ...j,
    "naskah-2": `${j["naskah-2"]}\n\nKlinik Kenanga menulis cicilan di dua halaman.[^5]\n\n[^5]: https://kenanga.test/cicilan\n[^5]: https://kenanga.test/harga`,
    "naskah-4": j["naskah-4"].replace(
      "[[tabel:profil]]",
      `[[tabel:profil]]\n\n| Klinik | Rating Google | Jumlah ulasan |\n|---|---|---|\n| ${K} | 4,8 | 120 |\n| Klinik Kenanga | 4,9 | 310 |\n\nUlasan Klinik Kenanga menyebut cicilan.[^5]\n\n[^5]: https://kenanga.test/ulasan\n[^5]: https://kenanga.test/profil`,
    ),
  };
}
