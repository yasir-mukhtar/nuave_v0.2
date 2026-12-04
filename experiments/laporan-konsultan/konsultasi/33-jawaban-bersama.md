# Jawaban bersama: dari E5 ke alur utama website (4 Desember 2026)

Dasar: usul Opus (`32-opus-produksi.md`), Astra (`32-astra.md`), Fable
(`32-fable.md`). Ketiganya sepakat pada arah. Perbedaan kecil sudah diputuskan
di bawah.

## Putusan

**Pertahankan alur pesanan. Ganti cara menyusun laporan dengan resep E5.**

- Tetap: pengambilan data, satu langkah per menit, batas biaya, PDF, email,
  salinan untuk Yasir.
- Diganti: analis berbasis aturan, unit, penulis per bagian, dan pemeriksa
  Qwen dua arah.

## Alur baru

1. **Kode menyiapkan bukti per pertanyaan**, bukan tiga halaman terpopuler.
   Untuk setiap pertanyaan: kutipan asli, sumber yang dikutip, dan halaman yang
   dibaca. Halaman pesaing dipilih dari sumber yang paling sering dikutip per
   pertanyaan, supaya artikel behel ODAC (dikutip di 5 dari 5 jawaban biaya
   behel) tidak terlewat. Halaman yang gagal dibuka dicatat.
2. **Penyelidik Opus menulis lembar temuan utuh** (sekitar 4.000 kata) dengan
   `aturan-tulis.md`, karena penulis menyalin lebih dari separuh kalimatnya.
   Satu panggilan, ditambah paling banyak satu permintaan susulan untuk membaca
   sampai 10 jawaban atau halaman utuh lewat nomor bukti. Bukan agen bebas.
3. **Lembar diperiksa sebelum ditulis.** Kode: setiap angka dan kutipan cocok
   dengan klinik, pertanyaan, dan sumbernya. Satu model lain: generalisasi dari
   satu contoh, klaim tanpa bukti, kutipan salah sumber, bagian tanpa simpulan.
   Gagal dua kali → pesanan ditahan.
4. **Penulis GLM 5.3 Flash** menulis laporan utuh dari lembar, dengan
   `aturan-tulis.md` dan contoh emas. Kode memeriksa angka, kutipan, dan kata
   terlarang. Ulang hanya bila gagal.
5. **Penyunting Opus** dengan daftar pemindaian akhir, sebagai pasangan ganti
   teks yang diterapkan kode, lalu dicek ulang oleh kode.
6. **Kode merakit** Lampiran A, Lampiran B, gambar Ringkasan AI Google, PDF.

## Prasyarat yang harus dibetulkan dulu

- **Hitungan penyebutan.** Engine menghitung 3 untuk "promo scaling" Orange,
  teks jawabannya 2. Selama hitungan kode bisa salah, pemeriksaan "angka harus
  ada di tabel kode" malah memaksakan angka salah.
- **Batas waktu panggilan.** Engine memutus panggilan model sesudah 180 detik
  (`providers.ts`). Draf GLM di E5 butuh 106 sampai 336 detik. Panggilan
  penulis harus mengalir (streaming) atau batasnya dinaikkan.
- **Masukan pengelola klinik.** Formulir produksi hanya meminta nama, situs,
  dan wilayah. Bagian "jawaban atas keputusan yang sedang ditimbang" di E5
  memakai isian rekaan. Perlu keputusan Yasir (lihat di bawah).

## Urutan pembuktian, dari terkecil

1. Betulkan hitungan penyebutan.
2. Jalankan penyelidik otomatis pada data Orange yang tersimpan, tanpa melihat
   lembar E5. Bandingkan lembarnya dengan lembar E5: apakah delapan temuannya
   ditemukan? Ini juga memberi biaya nyata penyelidik.
3. Kalau lulus, bekukan resep, lalu jalankan seluruh rantai pada Nirmala dan
   Damessa (klinik lebih kecil) tanpa mengubah apa pun. Yasir membaca satu.
4. Bangun ke engine. Satu pesanan uji dari website sampai PDF terbuka lewat
   email. Catat waktu dan biaya nyata, termasuk percobaan ulang, dan pastikan
   biaya terburuk dalam plafon USD 5.
5. Tiga pesanan nyata, Yasir menerima salinan.

## Penjaga mutu jangka panjang

- Kode memeriksa angka, kutipan, dan sumber kutipan di setiap laporan.
- Model lain memeriksa lembar di setiap laporan.
- Set uji tetap: Orange, Nirmala, Damessa. Setiap perubahan resep atau skill
  dijalankan ulang di ketiganya, dan Yasir membaca saat resep berubah, bukan
  setiap laporan. Sesudah lulus, Yasir membaca sampel.
- Pemeriksa lembar diuji dengan tujuh kesalahan E5 dan contoh tafsiran yang
  sah, supaya tidak menghukum penjelasan.

## Biaya per pesanan (perkiraan, akan diukur di langkah 2)

Pengambilan data sekitar USD 0,80, ringkasan jawaban 0,30, halaman 0,05,
penyelidik 0,50–0,80, pemeriksa lembar 0,10–0,20, penulis beberapa sen,
penyunting 0,20. Jumlah sekitar USD 2–2,4.
