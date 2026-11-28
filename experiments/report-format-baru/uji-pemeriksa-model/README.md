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

Hasil lengkap semua model menyusul.
