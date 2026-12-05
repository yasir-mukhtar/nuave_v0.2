# Tinjauan Fable atas Spec 032, putaran 2 (5 Desember 2026)

**Putusan: PASS.** Kelima temuan putaran 1 selesai. Tidak ada temuan baru yang menahan. Empat catatan pertama di bawah sebaiknya dibetulkan sebelum status menjadi Approved; masing-masing cukup satu kalimat.

## Temuan putaran 1

1. **Email gagal dan tenggat: selesai.** R-14 (`SPEC.md:255-273`) memberi status menunggu Yasir, mematikan `failOrder` dan email gagal untuk pesanan resep ini, dan melepas status itu dari tenggat 4 jam. Tabel kegagalan (`:324-332`) dan AC-05 (`:379-385`) sejalan.
2. **Antrean dan kartu: selesai.** Alamat kartu, kode uji, dan alamat pemberitahuan tertulis (`:210-213`). Ke bengkel hanya menandai, dan masuk ulang dari bengkel dikeluarkan dari cakupan (`:214-217`). AC-05 menguji Ke bengkel dan penolakan tanpa kode.
3. **Anggaran: selesai.** Pesanan R-13 adalah rangkaian baru dengan batas USD 10 (`:224-226`), rem USD 15 dihapus, dan batas yang akan terlampaui memindahkan pesanan ke menunggu Yasir sebelum panggilan (`:233-237`). Hitungan saya: AC-07 dan AC-08 muat di gerbang dengan satu pengulangan per panggilan.
4. **AC-02: selesai.** Tabel per kesalahan memuat aturan dan hasil yang diharapkan (`:360-371`). Salah tafsir ("data peta", "juga", "sama persis") dikecualikan dari kode dengan tegas. Sumber tanda L2 kini `m4/38-lanjutan-tertahan-l2.md`, dan berkasnya ada.
5. **Rekaman: selesai.** AC-01 memakai daftar bentuk nama tersimpan (`:347-348`), AC-06 memakai jawaban contoh (`:390-395`), dan ukuran 80% batas waktu pindah ke AC-07 (`:408-409`).

Catatan kecil putaran 1 juga masuk: definisi "hitungan diketik" (`:189-192`), kata mutlak dua arah (`:193-195`, dan `render.py` sudah mengikutinya), kalimat dibuang sengaja tidak menahan (`:124-126`), R-16, tanda resep baru (`:250-253`), syarat R-13, dan urutan langkah (`:247-248`).

## Temuan baru yang menahan

Tidak ada.

## Catatan kecil

- **Penjaga wilayah bertentangan dengan kode.** R-14 menulis "tetap seperti sekarang (pelanggan memilih wilayah lain)" (`:271-272`). Hari ini `region_mismatch` membuat pesanan gagal dan mengirim email gagal (`pipeline.ts:378-380`, `runner.ts:994-996`); tidak ada pilihan ulang. Itu bertabrakan dengan "kegagalan mana pun" dan AC-05. Tulis satu hasil: menunggu Yasir, atau gagal dengan email sebagai pengecualian yang disebut.
- **Bagian Experience masih memuat kalimat lama.** "Dilepas ulang dari kartu yang sama" (`:91-92`) bertentangan dengan R-09 (`:215-217`). "Tautan pribadi dan PDF" (`:90-91`) sebaiknya disamakan dengan R-15: PDF diunduh dari halaman laporan.
- **Syarat R-13 "dibuat dengan kode uji yang sama"** (`:308-309`) tidak bisa dicek: pesanan tidak menyimpan kode uji. Yang ada `payment_kind = 'test'` dan email (`resume.ts:47-56`). Tulis syarat yang memakai kolom itu.
- **Angka FDC.** AC-01 kini 44 dari 70 (`:351-353`), sedangkan `20-uji-gratis.md:24` yang dirujuk R-12 masih 45. Saya belum menghitung ulang 44. Tulis bahwa spec yang berlaku, atau betulkan berkas acuan itu.
- Halaman kemajuan untuk status menunggu Yasir belum disebut. Usul: tetap "Laporan sedang disiapkan."
- R-14 sampai R-16 terletak sebelum R-12 dan R-13; urutan nomor sebaiknya dirapikan.
- Tes yang diminta R-14 baris terakhir (`:273`) tumpang-tindih dengan AC-05; cukup rujuk AC-05.
