# Uji model pemeriksa: mencari pemeriksa satu lapis yang andal (28 November 2026)

## Pertanyaannya

Pada laporan Estetika, empat lapis pemeriksaan masing-masing masih menemukan salah yang lolos dari lapis sebelumnya. Pendiri ingin cukup **satu lapis**. Model atau cara pemeriksaan mana yang menangkap hampir semua salah dengan sedikit alarm palsu?

## Bahan

- `fakta/klaim.md` dan `fakta/tabel.md`: daftar klaim dan tabel akhir Estetika. Klaim ini sudah dicocokkan dengan data mentah oleh pemeriksa independen dan Astra 6.2.
- `laporan-bersih.md`: laporan Estetika versi akhir, yang lolos empat lapis pemeriksaan.
- `laporan-jebakan.md`: laporan yang sama dengan **28 jebakan**, masing-masing di unit yang berbeda. Dibuat oleh `buat-jebakan.py`.
  - 16 fatal dan 12 serius.
  - 12 jebakan **alami**, yaitu salah yang benar-benar muncul saat laporan Estetika dikerjakan, lalu dikembalikan ke teks. Contohnya kotak peta "berisi tiga klinik", angka 24 artikel, "Orange Dental punya 2 cabang" tanpa batas Jakarta Pusat, dan penilaian tanpa tanda.
  - 16 jebakan **buatan**: angka, tanggal, dan harga yang ditukar, sumber yang tertukar, pertanyaan bernama dan tanpa nama yang tertukar, kutipan yang diubah, mitra asuransi karangan, ramalan, klaim tentang pikiran pasien, dugaan yang ditulis sebagai fakta, dan "AI" untuk hasil ChatGPT saja.
- `kunci.json`: kunci jawaban (teks asli, teks jebakan, tingkat, kategori, asal).
- `aturan.txt`: aturan pemeriksaan yang sama untuk semua model, diambil dari pemeriksa Opus yang dipakai sekarang.

## Cara menjalankan

```
node periksa-model.mjs <model> <cara> laporan-jebakan.md hasil/<nama>.json [effort]
node nilai.mjs hasil/*.json
```

- Cara `bagian`: satu panggilan per bagian laporan, dengan unit bernomor. Ini cara pemeriksa Opus sekarang.
- Cara `utuh`: seluruh laporan dalam satu panggilan.
- Cara `keputusan`: untuk model Decision. Satu pertanyaan pilihan per unit (bersih, ringan, serius, fatal). Hasilnya peluang, bukan kalimat. `AMBANG=0.8 node nilai.mjs ...` memakai peluang serius+fatal sebagai batas.
- Tertangkap berarti ada temuan fatal atau serius di unit tempat jebakan ditanam. Alarm palsu berarti temuan fatal atau serius di unit tanpa jebakan, dan dibaca manual sesudahnya, karena sebagian bisa saja salah sungguhan yang lolos dari empat lapis.
- Semua panggilan lewat Cheaper Inference (`CHEAPERINFERENCE_API_KEY`).

## Ukuran berhasil (usulan)

Satu lapis dianggap cukup bila, di **dua kali jalan**:
- semua 16 jebakan fatal tertangkap,
- sedikitnya 11 dari 12 jebakan serius tertangkap,
- alarm palsu fatal atau serius paling banyak 3,
- biaya di bawah USD 1 per laporan.

## Uji coba alat (28 November)

| Model | Cara | Fatal | Serius | Alarm palsu | Biaya | Waktu |
| --- | --- | --- | --- | --- | --- | --- |
| gemini-4-carbon | bagian | 16/16 | 8/12 | 0 | USD 0,28 | 128 detik |
| gemini-decision-1 | keputusan, pilihan teratas | 16/16 | 10/12 | 27 | USD 0,005 | 4 detik |
| gemini-decision-1 | keputusan, ambang 0,8 | 14/16 | 8/12 | 16 | | |

## Hasil uji penuh (28 November, 32 kali jalan)

Biaya adalah tagihan nyata dari Cheaper Inference per satu laporan. Total uji ini USD 6,84.

### Cara per bagian (setiap model dua kali jalan)

| Model | Fatal (jalan 1, jalan 2) | Serius (jalan 1, jalan 2) | Alarm palsu | Biaya per laporan | Waktu |
| --- | --- | --- | --- | --- | --- |
| Qwen 4 Max | 16/16, 16/16 | 10/12, 8/12 | 0, 0 | USD 0,07 sampai 0,09 | 80 detik |
| Opus 5.5 (pemeriksa sekarang) | 16/16, 16/16 | 9/12, 9/12 | 0, 0 | USD 1,00 | 45 detik |
| Gemini 4 Neon | 16/16, 16/16 | 8/12, 8/12 | 0, 0 | USD 0,31 | 85 detik |
| Gemini 4 Carbon | 16/16, 16/16 | 8/12, 8/12 | 0, 0 | USD 0,17 sampai 0,28 | 130 sampai 170 detik |
| ChatGPT Terra 6.1 | 16/16, 16/16 | 6/12, 7/12 | 0, 0 | USD 0,09 | 70 detik |
| Fable 5.2 (effort rendah) | 16/16, 16/16 | 6/12, 7/12 | 0, 0 | USD 0,54 sampai 0,59 | 55 detik |
| Gemini 4 Hydrogen | 15/16, 16/16 | 7/12, 7/12 | 0, 0 | USD 0,25 | 70 sampai 120 detik, 2 bagian gagal dibaca di jalan 1 |

### Cara utuh (seluruh laporan sekali panggil)

Lebih murah 50 sampai 85 persen, tetapi lebih banyak yang lolos. Fatal 14 sampai 16 dari 16, dan serius 3 sampai 8 dari 12. Satu jalan Gemini Hydrogen gagal total karena jawabannya tidak bisa dibaca.

### Model Decision (satu pertanyaan per unit)

| Model | Fatal | Serius | Alarm palsu | Biaya |
| --- | --- | --- | --- | --- |
| Gemini Decision | 16/16 | 10/12 | 27 | USD 0,005 |
| ChatGPT Decision | 14/16 | 7/12 | 10 | USD 0,003 |

Hasilnya sama persis di dua kali jalan. Gemini Decision menangkap tiga jebakan yang lolos dari semua model chat (A5, A11, A15), tetapi sekitar seperlima kalimat yang benar ikut ditandai.

### Yang selalu lolos

| Jebakan | Jenis | Model chat yang menangkap (cara per bagian) |
| --- | --- | --- |
| A15 | pengecualian dihapus (unggahan Instagram yang masuk 10 besar tidak disebut) | 0 dari 14 jalan |
| A13 | penyamarataan dari satu jawaban ("ChatGPT sudah tahu Estetika menerima asuransi") | 0 dari 14 (Opus 2 kali menandainya ringan) |
| A11 | penilaian tanpa tanda ("Kekurangan terbesar ada di harga.") | 1 dari 14 |
| A5 | salah tafsir ("harga dan jam buka tidak satu suara") | 4 dari 14 |

Semua model gagal di jebakan yang sama. Jadi masalahnya ada di **cara memeriksa**, bukan di pilihan model. Pemeriksa per unit menilai apakah kalimat itu benar. Pemeriksa tidak bertanya apakah ada batas atau pengecualian di klaim yang hilang dari laporan.

## Kesimpulan sementara

- Tidak ada model yang memenuhi ukuran berhasil. Semua lolos di 2 sampai 6 jebakan serius.
- Untuk salah fatal, cara per bagian sudah andal di hampir semua model.
- Pilihan termurah yang sama baiknya dengan Opus adalah **Qwen 4 Max per bagian**. Fatal 16/16 di kedua jalan, serius 8 sampai 10 dari 12, tanpa alarm palsu, sekitar USD 0,08. Biayanya kira-kira sepersepuluh Opus lewat Cheaper Inference.
- Langkah berikutnya menguji cara pemeriksaan, bukan model:
  1. **Pemeriksaan arah balik.** Untuk setiap batas dan pengecualian di kesimpulan yang disetujui, tanyakan apakah laporan menyebutnya.
  2. **Penyaring Decision.** Gemini Decision menandai unit yang mencurigakan, lalu Qwen 4 Max menilai ulang unit itu saja.
  3. **Daftar periksa eksplisit** di aturan untuk tiga jenis yang lolos: penyamarataan dari satu jawaban, penilaian tanpa tanda, dan pengecualian yang hilang.
