# Fable: tinjauan isian (34) dan rencana produksi (35)

Saya memeriksa `pipeline.ts`, `providers.ts`, dan `intake.ts`.

## Jawaban atas tiga pertanyaan di berkas 34

1. **Layar 1 mengubah pertanyaan, tetapi hanya sebagian.** Pakai 14–15
   pertanyaan inti yang tetap untuk semua klinik gigi, ditambah 3–4 pertanyaan
   yang diisi layanan pilihan pelanggan. Pertanyaan inti tetap bisa dibandingkan
   antarklinik. Seluruh panel disimpan per klinik untuk cek ulang.
2. **Risiko menunggu ada, dan lebih besar dari yang tertulis.** Lihat perubahan
   1 dan 2.
3. **Empat layar terlalu banyak.** Cukup satu layar konfirmasi dengan tiga blok.

## Perubahan konkret

1. **Alur di bagian 3 bertentangan dengan engine.** Di `pipeline.ts`, pesanan
   klinik berjalan lurus: baca situs, buat pertanyaan, lalu bertanya. Tidak ada
   jeda untuk isian. Urutan yang benar: pesan → baca situs → **satu layar
   konfirmasi** → pertanyaan dibuat → bertanya. Ini butuh satu status tunggu
   baru di engine. Tulis itu sebagai pekerjaan di M4.
2. **Ganti "tunggu 24 jam".** Aturan itu bertabrakan dengan target 45 menit.
   Layar konfirmasi diberi tombol "Lewati". Kalau tidak dijawab dalam 30 menit,
   laporan jalan tanpa isian. Waktu 45 menit dihitung sejak layar itu selesai.
3. **Satu layar, tiga blok.**
   - Blok cabang: cabang di wilayah ini, terisi dari situs, dengan Benar atau
     Ubah. Kalau tidak ada cabang di wilayah itu, pelanggan diminta memilih
     wilayah lain. Ini mencegah kasus Damessa di Jakarta Pusat.
   - Blok layanan: pilih paling banyak dua.
   - Blok fakta: harga mulai layanan itu, jam buka, dan asuransi (Ya, Tidak,
     BPJS), masing-masing Benar atau Ubah.
   - Daftar rekanan asuransi dan cicilan tidak ditanyakan. Laporan cukup
     menulis "perlu dipastikan".
4. **Layar 2 (keputusan) jadi satu pertanyaan opsional di akhir layar itu.**
   Pilihan ganda tetap, teks bebas dengan contoh. Kalau kosong, bagian "jawaban
   atas keputusan" tidak ditulis.
5. **Panel pertanyaan beku tidak ada di rencana.** Yasir sudah menyetujuinya.
   Sekarang pertanyaan dibuat ulang oleh model di tiap pesanan. Tambahkan ke D:
   templat inti, slot layanan, dan penyimpanan panel per klinik.
6. **Batas waktu harus diuji di M2, bukan M4.** `providers.ts` membatasi
   panggilan biasa 180 detik dan analis 270 detik. Draf GLM butuh 5,6 menit.
   Analis Opus untuk Orange pernah lewat 300 detik dan terputus. L1 dengan
   keluaran 14 ribu token punya risiko yang sama. Catat lama tiap panggilan di
   M2. Kalau lewat batas, pecah L1 (temuan, lalu tindakan) dan L3 (per separuh
   laporan) sebelum M3.
7. **Profil Google per cabang tidak ada di D3.** Pilih salah satu. Ambil profil
   per nama cabang dari layar konfirmasi. Atau larang klaim tentang profil dan
   ulasan lewat pemeriksaan kode.
8. **Damessa bukan uji "data tipis".** Pesanannya salah wilayah. Pakai sebagai
   uji blok cabang. Untuk data tipis, cukup Nirmala.
9. **Ukuran lulus "nol kesalahan menurut pemeriksaan kode" belum cukup.** Kode
   itu yang menjadi gerbangnya sendiri. Tambahkan: pembaca kedua mencocokkan 20
   angka dan kutipan acak ke data mentah.

## Yang tidak perlu diubah

D1, D2, pemeriksa lembar dengan uji 7 kesalahan dan 10 tafsiran sah, dua draf
penulis, penyunting dengan pasangan ganti, aturan penahanan, dan urutan M0–M3 di
luar engine.

## Putusan

Saya setuju rencana ini menjadi Spec 031 bila perubahan 1, 2, 3, 5, dan 6
dibuat. Perubahan 4, 7, 8, dan 9 saya sarankan, tetapi tidak menahan.
