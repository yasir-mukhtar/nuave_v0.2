# Opus: dari E5 ke alur produksi (putaran 1, sebelum membaca Astra dan Fable)

Pertanyaan Yasir (4 Desember 2026): "Saya suka hasilnya. Sekarang pertanyaan
terbesarnya adalah bagaimana caranya agar hasil ini bisa direproduksi secara
scalable, konsisten, repeatable dengan flow utama di website Nuave? Coba
diskusikan bertiga lagi supaya konklusif dan optimal."

## Apa yang membuat E5 berhasil, dan siapa yang mengerjakannya

| Langkah E5 | Dikerjakan oleh | Di engine sekarang |
|---|---|---|
| Ambil data (situs, 18 pertanyaan × 5, ChatGPT, Google) | kode | ada |
| Hitung tabel per pertanyaan, merek, sumber dikutip | kode (skrip saya) | sebagian ada (`count.ts`, `brands.ts`); hitungan "promo scaling" engine 3, teks 2 |
| Pilih dan baca halaman yang dikutip (situs sendiri + 2–4 pesaing) | saya memilih, Firecrawl membaca | tidak ada |
| Lembar temuan: cerita utama, jawaban atas keputusan pelanggan, temuan, tiga tindakan | Opus di sesi, beralat, menggali bebas | analis Opus dengan paket ringkas tetap, lalu aturan, unit, pemeriksa Qwen |
| Penulis | GLM 5.3 Flash + `aturan-tulis.md` + contoh emas | GLM FlashX per bagian, dikurung |
| Cek angka dan kutipan | kode | ada (pemeriksa Qwen dua arah, dua kali) |
| Penyunting (7 perbaikan di versi 2) | Opus di sesi | tidak ada |
| Lampiran B, gambar Ringkasan AI Google | kode | tidak ada |

Bagian yang belum otomatis dan paling menentukan mutu: memilih halaman yang
dibaca, lembar temuan, dan penyuntingan.

## Usul

Ganti rantai analis → aturan → unit → penulis per bagian → pemeriksa Qwen
dengan resep E5. Pengambilan data dan halaman/email tetap.

1. **Kode menyiapkan bukti.** Tabel per pertanyaan, merek, sumber dikutip per
   pertanyaan, urutan di jawaban. Kode memilih halaman yang dibaca: halaman
   situs klinik yang dikutip, ditambah 3 halaman pesaing yang paling sering
   dikutip di pertanyaan tanpa nama. Firecrawl membacanya. Setiap jawaban dan
   halaman diberi nomor bukti.
2. **Penyelidik: satu panggilan Opus 5.5** dengan paket bukti itu (tabel,
   jawaban per pertanyaan yang diringkas GLM seperti di E4, teks halaman,
   masukan pengelola) dan skill `laporan-klinik`. Keluaran: lembar temuan
   Markdown dengan format E5 versi 2, setiap angka dan kutipan memakai nomor
   bukti. Bukan agen beralat; pemilihan halaman sudah dikerjakan kode.
3. **Kode memeriksa lembar.** Setiap angka harus ada di tabel kode. Setiap
   kutipan harus ada persis di bukti bernomornya. Gagal → satu kali minta ulang
   dengan daftar kesalahan.
4. **Penulis GLM 5.3 Flash**, dua draf paralel, `aturan-tulis.md` + lembar +
   contoh emas. Kode memilih draf yang lolos angka, kutipan, dan kata terlarang.
5. **Penyunting: satu panggilan Opus** dengan daftar pemindaian bagian 12.
   Keluarannya pasangan ganti (teks lama → teks baru), diterapkan kode, lalu
   angka dan kutipan dicek ulang.
6. **Kode merakit**: Lampiran A dari templat, Lampiran B dari jawaban, gambar
   Ringkasan AI Google dari Ringkasan AI yang paling relevan, PDF.
7. **Kirim.** Yasir menerima salinan setiap laporan seperti sekarang.

**Gerbang mutu.** Tiga pesanan tersimpan dibekukan sebagai set uji: Orange
(jaringan besar, data kaya), Nirmala, dan Damessa (lebih kecil). Setiap
perubahan engine atau skill dijalankan ulang pada ketiganya, dan Yasir membaca
satu di samping contoh emas sebelum dipakai pelanggan.

**Biaya per pesanan (perkiraan, belum diukur):** pengambilan data sekitar
USD 0,80; ringkasan jawaban GLM 0,30; halaman 0,05; penyelidik Opus (masukan
sekitar 60 ribu, keluaran 8 ribu token) sekitar 0,40; penulis beberapa sen;
penyunting sekitar 0,20. Jumlah sekitar USD 1,8.

**Skala.** Engine sudah berjalan satu langkah per menit per pesanan dan bisa
ditinggal. Ribuan pesanan bersamaan adalah soal batas penyedia dan antrean,
dikerjakan sesudah resep ini lulus set uji.

## Yang belum saya yakini

- Apakah satu panggilan Opus tanpa alat bisa menghasilkan cerita setajam E5.
  Di E5 saya menggali bebas (misalnya menemukan bahwa ODAC dikutip untuk biaya
  behel lewat artikelnya). Paket bukti harus memuat "sumber yang dikutip per
  pertanyaan" supaya ini bisa ditemukan.
- Klinik kecil dengan data tipis: apakah cerita masih ada.
- Biaya penyelidik dan penyunting sebenarnya.
