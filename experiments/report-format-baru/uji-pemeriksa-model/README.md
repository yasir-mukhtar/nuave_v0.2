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

## Putaran 2: menguji cara pemeriksaan (28 November)

Semua pakai Qwen 4 Max per bagian, kecuali disebut lain. Biaya nyata putaran ini USD 2,67. Alat: `periksa-cara.mjs`, `gabung-jalan.py`. Hasil di `hasil2/`.

Tambahan aturan ada di `aturan-daftar.txt`, `aturan-arahbalik.txt`, dan `aturan-gabung.txt` (gabungan keduanya). Contoh di dalamnya sengaja dibuat umum, tidak diambil dari jebakan mana pun, supaya tidak membocorkan kunci.

### Satu kali jalan

| Cara | Fatal | Serius (per jalan) | Alarm palsu | Biaya |
| --- | --- | --- | --- | --- |
| Aturan dasar (putaran 1) | 16/16 | 10, 8 | 0, 0 | USD 0,08 |
| + daftar periksa | 16/16 di 6 jalan | 10, 8, 12, 8, 9, 9 | 0 sampai 1 | USD 0,08 sampai 0,11 |
| + arah balik | 16/16 | 11, 9 | 5, 4 | USD 0,12 |
| + keduanya | 16/16 di 4 jalan | 10, 10, 10, 12 | 1 sampai 4 | USD 0,12 |

Alarm palsu dari arah balik kebanyakan berlebihan: judul atau butir ringkasan dianggap salah karena tidak memuat setiap batas.

### Model Decision per bagian (7 model, masing-masing dua kali)

| Model | Fatal | Serius | Alarm palsu | Biaya |
| --- | --- | --- | --- | --- |
| ChatGPT Decision (gpt-6-luna) | 13/16 | 11/12 | 67 | USD 0,003 sampai 0,016 |
| Microsoft Decision | 12/16 | 7/12 | 23 sampai 24 | USD 0,006 |
| Decision 1.1 | 13/16 | 5/12 | 20 | USD 0,006 |
| Gemini Decision | 10/16 | 5/12 | 8 | USD 0,012 |
| HeyGen Decision Turbo | 13/16 | 4/12 | 0 | USD 0,097 |
| HeyGen Decision | 11/16 | 4/12 | 0 | USD 0,156 |
| Parallel Decision | 8/16 | 2/12 | 10 sampai 12 | USD 0,015 |

Hasilnya hampir sama persis di dua kali jalan. Per bagian, Gemini Decision justru lebih lemah daripada saat diberi seluruh laporan (putaran 1: 26/28). Tidak ada model Decision yang cukup sebagai pemeriksa tunggal.

### Penyaring Decision, lalu Qwen menilai unit yang ditandai

| Penyaring | Aturan Qwen | Fatal | Serius | Alarm palsu |
| --- | --- | --- | --- | --- |
| 7 model, ditandai bila 2 model setuju (58 unit) | dasar | 15/16 | 7, 7 | 0 |
| 7 model, ditandai bila 2 model setuju | keduanya | 15/16 | 10, 8 | 1, 0 |
| 7 model, cukup 1 model (105 unit) | keduanya | 15/16 | 9, 9 | 3, 2 |
| Gemini Decision seluruh laporan (53 unit) | keduanya | 16/16 | 10, 9 | 3, 1 |

Penyaring tidak membantu. Salah fatal A9 ("kotak berisi tiga klinik") tidak ditandai penyaring 7 model, sehingga tidak pernah sampai ke Qwen. Penyaring yang meloloskan salah lebih berbahaya daripada tanpa penyaring.

### Dua kali jalan, temuan digabung

Pemeriksa yang sama dijalankan dua kali (bisa bersamaan), lalu semua temuannya digabung.

| Cara | Pasangan | Fatal | Serius | Alarm palsu | Biaya |
| --- | --- | --- | --- | --- | --- |
| Qwen + daftar periksa, x2 | jalan 1+2 | 16/16 | 11/12 | 0 | USD 0,19 |
| | jalan 3+4 | 16/16 | 12/12 | 0 | USD 0,16 |
| | jalan 5+6 | 16/16 | 11/12 | 1 | USD 0,20 |
| Qwen + keduanya, x2 | jalan 1+2 | 16/16 | 12/12 | 6 | USD 0,25 |
| | jalan 3+4 | 16/16 | 12/12 | 3 | USD 0,25 |
| Qwen aturan dasar, x2 | jalan 1+2 | 16/16 | 10/12 | 0 | USD 0,16 |
| Opus 5.5, x2 | jalan 1+2 | 16/16 | 9/12 | 0 | USD 1,99 |

## Kesimpulan putaran 2

- **Qwen 4 Max per bagian, dengan daftar periksa, dijalankan dua kali lalu digabung**, adalah cara pertama yang memenuhi ukuran berhasil di ketiga pasangan. Fatal 16/16, serius 11 sampai 12 dari 12, alarm palsu 0 sampai 1, biaya sekitar USD 0,20 per laporan, dan sekitar 2 menit bila kedua jalan dikerjakan bersamaan.
- Daftar periksa menaikkan tangkapan serius tanpa menambah alarm palsu. Menjalankan dua kali menutup jebakan yang lolos secara acak di satu jalan.
- Arah balik menangkap pengecualian yang hilang, tetapi menambah alarm palsu.
- Model Decision tidak cocok, baik sebagai pemeriksa tunggal maupun sebagai penyaring.

## Batas uji ini

- Hanya satu laporan dan 28 jebakan.
- Daftar periksa disusun setelah melihat jenis jebakan yang lolos di putaran 1. Walaupun contohnya dibuat umum, ada risiko cara ini terlalu cocok dengan set ini.
- Karena itu, sebelum dipakai, cara ini perlu diuji pada **set baru yang tidak saya lihat**: laporan lain dengan jebakan yang ditanam oleh pihak lain, misalnya Astra.

## Putaran 3: uji pada set baru yang tidak dilihat pembuat pemeriksa (28 November)

Tujuannya memastikan cara terbaik putaran 2 tidak hanya cocok dengan set Estetika.

- Laporan: Lentera versi 5 (`set-lentera/laporan-bersih.md`), dengan lembar fakta Lentera (`set-lentera/fakta/`).
- Jebakan ditanam oleh **Astra 6.2** (`set-lentera/TUGAS-ASTRA.md`): 24 jebakan, 13 fatal dan 11 serius. Jenisnya dipilih Astra sendiri. Claude baru membuka `set-lentera/kunci.json` setelah semua hasil dinilai. Sebelumnya, Claude hanya menjalankan pemeriksaan otomatis bahwa setiap kutipan unik dan setiap jebakan ada di unit yang berbeda.
- Cara menjalankan: `SET=$PWD/set-lentera node periksa-cara.mjs ...` dan `SET=$PWD/set-lentera node nilai.mjs ...`. Hasil di `hasil3/`. Biaya nyata putaran ini USD 1,12.

| Cara | Fatal | Serius | Alarm palsu | Biaya |
| --- | --- | --- | --- | --- |
| Qwen + daftar periksa, 6 kali jalan | 13/13 di semua jalan | 10/11 di 5 jalan, 11/11 di 1 jalan | 0 sampai 2 | USD 0,07 sampai 0,08 |
| Qwen + daftar periksa, x2 (3 pasang) | 13/13 | 11/11, 10/11, 10/11 | 2, 3, 0 | USD 0,14 sampai 0,15 |
| Qwen + daftar periksa + arah balik, 2 kali jalan | 13/13 | 11/11, 11/11 | 2, 6 | USD 0,10 sampai 0,11 |
| Qwen aturan dasar, 2 kali jalan | 12/13, 13/13 | 10/11, 10/11 | 0, 0 | USD 0,06 sampai 0,07 |
| Opus 5.5 aturan dasar, 1 kali jalan | 13/13 | 10/11 | 1 | USD 0,36 |

- Jebakan Astra secara umum lebih mudah ditemukan daripada set Estetika. Bahkan aturan dasar menangkap 22 sampai 23 dari 24.
- Satu-satunya yang sering lolos adalah **J14, pengecualian yang dihapus**: kalimat pengecualian "Ada pula pengecualian, ... ChatGPT menyebut cabang Tanjung Duren di ketiga jawabannya" dihapus dari paragraf dugaan. Jenisnya sama dengan A15 di set Estetika. Hanya aturan yang memuat **arah balik** yang menangkapnya di setiap jalan.
- "Alarm palsu" ternyata sebagian besar salah sungguhan atau hal yang sudah diputuskan pendiri:
  - "Sekitar 4 sampai 8 minggu" (keputusan pendiri; lembar fakta Lentera belum mencatat keputusan itu, sedangkan lembar fakta Estetika sudah).
  - "Satu-satunya pengecualian di ChatGPT adalah pertanyaan ... hari Minggu" di Pekerjaan 2 laporan Lentera versi 5. Ini **salah sungguhan** yang lolos dari empat lapis pemeriksaan sebelumnya: pertanyaan asuransi cashless juga menyebut Lentera (2 dari 3).
  - Judul "Nama Lentera sudah banyak dicari di Google" sebagai penilaian tanpa tanda.
  - Alarm tambahan dari arah balik lebih bercampur: sebagian berlebihan, misalnya kalimat pengantar daftar batas dianggap harus memuat semua batas.

## Kesimpulan setelah tiga putaran

1. **Salah fatal**: Qwen 4 Max per bagian dengan daftar periksa menangkap semuanya di 12 dari 12 jalan pada kedua set.
2. **Salah serius**: sisa yang lolos hampir selalu satu jenis, yaitu pengecualian wajib yang dihapus. Daftar periksa saja tidak menangkapnya dengan andal. Arah balik menangkapnya, tetapi menambah 2 sampai 7 alarm per laporan.
3. **Usulan pemeriksa satu lapis**: Qwen 4 Max per bagian dengan aturan gabungan (daftar periksa dan arah balik), dijalankan dua kali bersamaan lalu digabung.
   - Set Estetika: 28/28 di kedua pasangan.
   - Set Lentera: 24/24 di kedua jalan.
   - Biaya sekitar USD 0,20 sampai 0,25 per laporan, sekitar 2 menit.
   - Alarm palsu 3 sampai 7 per laporan disaring oleh Claude sebagai penulis. Itu bukan pekerjaan pendiri, dan sebagian alarm ternyata salah sungguhan.
4. Biaya ketiga putaran: USD 6,84 + 2,67 + 1,12 = **USD 10,63**.
