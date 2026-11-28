# Uji pemeriksa per paragraf (26 November 2026)

## Pertanyaannya

Seberapa banyak salah yang ditangkap pemeriksa otomatis bila laporan diperiksa per paragraf, bukan sekaligus utuh?

## Caranya

- `periksa.mjs` memecah laporan menjadi 146 sampai 148 unit (judul, paragraf, butir) dalam 17 bagian. Tabel tidak diperiksa karena dibuat kode.
- Setiap bagian dikirim dalam satu panggilan, dan setiap unit dinilai sendiri terhadap `../bahan/klaim.md` dan `../bahan/tabel.md`.
- Aturan, klaim, dan tabel disimpan di cache.
- Hasilnya berupa JSON per temuan: unit, tingkat (fatal, serius, ringan), kutipan, alasan, dan kalimat pengganti.
- Diuji dua model, `claude-opus-5-5` dan `claude-sonnet-5-5`, dengan effort medium dan fallback bawaan aktif.
- Kunci jawaban `kunci-tulisan-2.json` berisi 32 salah (6 fatal, 26 serius) di `../hasil/tulisan-glm-2.md`. Semuanya ditemukan Claude dan Astra 6.2 dalam pemeriksaan utuh sebelumnya.
- `nilai.mjs` mencocokkan temuan dengan kunci. Temuan di luar kunci dibaca satu per satu oleh Claude.

## Hasil pada tulisan GLM 2 (dengan kunci)

| Pemeriksa | Fatal tertangkap | Serius tertangkap | Total | Temuan fatal/serius di luar kunci | Biaya | Waktu |
| --- | --- | --- | --- | --- | --- | --- |
| Opus 5.5 | 3 dari 6 | 20 dari 26 | 23 dari 32 (72%) | 3, ketiganya salah sungguhan | USD 0,44 | 44 detik |
| Sonnet 5.5 | 3 dari 6 | 22 dari 26 | 25 dari 32 (78%) | 8, sekitar 6 alarm palsu (4 ditandai fatal) | USD 0,20 | 30 detik |
| Opus + Sonnet digabung | 4 dari 6 | 24 dari 26 | 28 dari 32 (88%) | | USD 0,64 | |

- Lolos dari keduanya ada 4 butir.
  - Pengantar tabel yang menyebut ChatGPT untuk baris Google (fatal).
  - Titik yang hilang di akhir kutipan (fatal kecil).
  - "angka yang berbeda-beda di tiap halaman" (serius).
  - Lampiran yang menyuruh menyalin daftar asuransi pusat ke halaman cabang (serius).
- Sebagai pembanding, pemeriksaan laporan utuh pada 15 November hanya menangkap sekitar seperempat salah, baik oleh Opus maupun Sonnet.

## Temuan tambahan

- Pada tulisan GLM 1, Opus menangkap keenam salah serius yang ditemukan Claude. Opus juga menemukan beberapa salah yang lolos dari Claude, antara lain kutipan dari pertanyaan tanpa nama yang dipajang di bawah judul "contoh jawaban ketika ditanya tentang Lentera" (fatal).
- Pada `../hasil/contoh-lentera-v2.md`, versi akhir yang sudah diperiksa Claude dan Astra lalu diperbaiki, Opus tidak menemukan salah fatal.
  - Opus menemukan 9 salah serius. Sekitar 4 di antaranya sungguhan, misalnya "satu-satunya topik lain tempat Lentera muncul tanpa nama" yang melupakan ringkasan AI Google untuk harga, dan Aruna di bawah judul "sering disebut" tanpa data jumlah sebutan.
  - Dua temuan berasal dari daftar klaim yang kurang lengkap. Saran data terstruktur ada di contoh emas, tetapi tidak masuk klaim P2.

## Artinya

1. Memeriksa per paragraf jauh lebih efektif daripada memeriksa laporan utuh, yaitu 72 sampai 78 persen dibanding sekitar 25 persen, dan murah (USD 0,2 sampai 0,4 per laporan).
2. Opus lebih tepat sasaran: hampir tanpa alarm palsu, dan temuan tambahannya selalu benar. Sonnet menangkap sedikit lebih banyak, tetapi alarm palsunya banyak.
3. Tidak ada satu pemeriksa pun yang menangkap semuanya, termasuk Claude dan Astra. Setiap pemeriksa independen menemukan salah yang lolos dari yang lain. Artinya jumlah salah sebenarnya di satu tulisan GLM lebih besar dari 32.
4. Syarat melepas pemeriksaan pendiri (semua fatal tertangkap dan minimal 90 persen serius) belum terpenuhi.
5. Kunci jawaban ini dibuat model, bukan pendiri. Penilaian pendiri tetap menjadi kunci yang sebenarnya.
