# Tinjauan PR #256 (Spec 032 PR B, Kirim) oleh Fable

**Putusan: PASS.** Tidak ada temuan yang menahan. Enam catatan kecil di bawah.

Yang dijalankan: `npx vitest run src/lib/clinic-report src/lib/orders src/lib/audit/rate-limit-config.test.ts` (40 berkas, 648 tes lulus) dan `npm run check` (0 galat, hanya peringatan lama). Tidak ada build, panggilan berbayar, atau akses produksi.

## Yang diperiksa dan benar

- **Satu email, satu tautan per versi.** `releaseVersion` (release.ts:310) menulis laporan, hash, rahasia tertunda, dan versi dalam satu UPDATE berpenjaga `release_version IS NULL`; klik ganda dan Kirim serentak hanya menang sekali. Setiap percobaan memakai rahasia tersimpan dan kunci idempotensi yang sama (runner.ts:1228-1233). Putus sesudah layanan email menerima: percobaan ulang memakai kunci yang sama, lalu `delivered`. Ditolak layanan email: pesanan tetap menunggu, tanpa email gagal, tanpa pemberitahuan.
- **Tautan membuka versi yang dilepas.** `report_json` ditulis dari catatan yang hash-nya sama dengan versi di kartu; `reportForLink` membaca itu (koreksi Spec 026 hanya lewat skrip sesudah terkirim).
- **Rahasia tertunda** dihapus dalam batch `delivered` (runner.ts:1279-1284) dan pada Tutup (release.ts:230-237, sekaligus `link_hash`). Tidak masuk log, kartu, atau jawaban rute; `cardBody` membuang id internal.
- **Kirim ditolak** tanpa kode uji, bila tidak menunggu dengan `report_done`, atau bila versi berubah; semua penolakan tanpa kode mendapat jawaban netral yang sama.
- **`delivered` dan `clinic_order_delivered`** hanya sesudah diterima layanan email, dalam satu batch. `readyEmailStep` dan jalur E5/pelanggan tidak diubah.
- **Migrasi 0020** hanya dua `ADD COLUMN` nullable. **wrangler.jsonc**: id 309/420/520 unik, ada di ketiga blok (produksi, preview, dev).
- **R-09**: `putRecord` memakai `INSERT OR IGNORE`, jadi waktu buka dan tiap keputusan tercatat sekali per masuk antrean; tidak ada yang sampai ke penerima.

## Rahasia di D1, bukan HMAC

Pilihan ini bisa diterima, bahkan lebih sederhana. Siapa pun yang bisa membaca D1 sudah bisa membaca `report_json`, jadi rahasia tertunda tidak menambah yang bisa dicuri; HMAC justru menambah satu kunci server yang, bila bocor, membuka semua tautan. Syarat rencana (rahasia, hash, dan kunci yang sama di setiap percobaan) terpenuhi. Batasnya: rahasia tinggal di D1 (dan cadangan Time Travel) selama email belum diterima.

## Catatan kecil (tidak menahan)

1. **Lanjutkan/Ke bengkel serentak dengan Kirim** (release.ts:163-175, `sendToWorkshop`): rute hanya menolak lewat `card.released` yang dibaca sebelum menulis. Dua tab ditekan bersamaan: Kirim melepas, Lanjutkan menghapus status menunggu, lalu runner masuk `readyEmailStep` (runner.ts:1930) dan membuat tautan baru. Pada urutan yang sangat sempit bisa keluar dua email dan tautan pertama mati. Perbaikan: tambah `AND release_version IS NULL` pada UPDATE di `resumeFromQueue` (langkah 1 dan 3) dan `sendToWorkshop`.
2. **Jendela idempotensi Resend 24 jam.** Putus tepat sesudah diterima tetapi sebelum `recordEmail`, lalu Kirim lagi lebih dari 24 jam kemudian: email kedua terkirim (tautan sama). Cukup dicatat di runbook: tekan Kirim lagi di hari yang sama.
3. **Kunci sama, isi berbeda.** Bila templat email atau `NUAVE_FOUNDER_REPORT_COPY` berubah di antara dua percobaan, Resend menolak (409) sampai 24 jam; kartu terus berkata "belum diterima". Jalan keluarnya Tutup atau menunggu.
4. **Tutup pada keadaan catatan 2** mematikan tautan yang sudah ada di kotak masuk penerima, karena kartu menulis "email belum diterima". Kalimat kartu sebaiknya menyebut "mungkin sudah terkirim; coba Kirim lagi dulu".
5. **Batas laju** rute kartu naik dari 5 ke 20 per menit per IP; itu juga batas menebak kode uji. Masih wajar, asal kode ujinya panjang.
6. **Urutan rilis**: jalankan migrasi 0020 sebelum kode; tanpa kolom `release_version` kartu tinjauan menjawab "tidak tersedia" (jalur lain tidak terpengaruh). `pdf: false` masih dipakai; itu bagian AC-05b yang memang di luar PR ini.
