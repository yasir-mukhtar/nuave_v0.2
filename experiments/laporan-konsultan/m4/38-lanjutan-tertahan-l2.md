# Pesanan lanjutan Nirmala tertahan di L2 (5 Desember 2026)

## Kejadian
Pesanan uji lanjutan NV-924VFT (melanjutkan NV-TG9QQZ lewat fitur PR #250) menyalin 443 catatan
(data dan lembar L1) dan mulai di L2. Tidak ada panggilan data ulang. Urutan:

1. `r-l2-check` (Qwen 4 Max dua putaran, masukan kini kepala paket + teks utuh yang dirujuk,
   78.820 token, 73 dan 101 detik, keduanya berhasil, USD 0,20). Empat tanda, semuanya jenis 2:
   - "ChatGPT mengutip halaman Nirmala di direktori CariBisnis di 5 dari 5 jawaban" padahal
     C-N1-5 tidak mengutip caribisnis.id (benar).
   - "biaya scaling gigi di Depok | 0 dari 5 (3 dari 5 sebagai Klinik Gigi Nirmala)" padahal
     C-H1-2 dan C-H1-5 juga memuat "Klinik Gigi Nirmala Depok" (benar, 5 dari 5).
   - daftar bukti untuk hitungan yang sama (benar, ikut salah).
   - "kartu klinik di samping jawaban itu tidak memuat Nirmala" padahal data kartu hanya
     gabungan 2 dari 5 per pertanyaan (benar).
2. `r-l2-fix` (Opus, 33 detik, USD 1,51 karena cache paket sudah dingin sesudah salin: tulis
   ulang 111.811 token). JSON terbaca; pasangan ganti diterapkan.
3. `r-l2-recheck` (Qwen dua putaran, 79.117 token). Putaran 1 berhasil (107 detik). Putaran 2
   gagal 524 setelah 125 detik (Cloudflare memutus permintaan non-stream yang menunggu
   lama; Qwen berpikir 9 ribu token) dan ditagih sebesar batas USD 0,17. Hasil gabungan:
   - "tidak terbaca" (dari 524; aturan: putaran tak terbaca = tanda),
   - jenis 3: "ChatGPT menyebut Nirmala hanya ketika ia membaca situs Anda." Pemeriksa: di
     C-H1-1 sampai C-H1-5 ChatGPT menyebut "Klinik Gigi Nirmala Depok" dan harga dari
     alodokter.com tanpa mengutip nirmaladental.com. Tampaknya tanda yang benar.
4. Aturan Spec 031 §5: lembar gagal L2 → kembali ke penyelidik sekali → gagal lagi → tahan.
   Pesanan berakhir `report_held`, email gagal umum terkirim (email "sedang diperiksa ulang"
   dijadwalkan M4.4). Biaya pesanan lanjutan USD ~2,0; total Nirmala ~USD 5,7.

Catatan: pada pesanan pertama, satu putaran Qwen L2 juga gagal 524 (masukan 125 ribu token).

## Usul Opus
1. Pemeriksa Qwen memakai streaming (seperti penulis GLM) supaya tidak terputus 524 saat
   berpikir lama; putaran yang gagal teknis (bukan jawaban tak terbaca) diulang sekali sebelum
   dihitung sebagai tanda.
2. Dua kali kesempatan perbaikan lembar sebelum ditahan (mengubah Spec 031 §5 yang sekarang
   sekali). Tambahan biaya ~USD 0,4 (cache hangat).
3. Melanjutkan pesanan tidak membuang perbaikan yang sudah jadi: pakai lagi r-l2-check dan
   r-l2-fix, ulang dari recheck (sekarang daftar buang statis membuang semua r-l2-*).
4. Sesudah tinjauan dan pasang, lanjutkan Nirmala sekali lagi dari NV-924VFT (~USD 1,5–2,
   termasuk tulis ulang cache bila dingin).
5. Simpan lembar tertahan (45 ribu karakter, sudah memuat perbaikan pertama) sebagai dokumen
   untuk dibaca Yasir.
