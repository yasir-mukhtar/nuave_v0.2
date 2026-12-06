# PR #260 (ci: batal bukan gagal) - tinjauan independen, head 202a279

**PASS, dengan dua catatan.**

1. Diff hanya menyentuh syarat `if` job `validate` dan satu tes. Jalur push ke `main`, `verify-main-origin`, dan `deploy` tidak berubah.
2. `!cancelled()` termasuk fungsi status, jadi `success()` bawaan tidak ditambahkan. `validate` tetap jalan saat ada pemeriksaan yang gagal atau terlewat, lalu skripnya menggagalkan PR (`!= success`). Tidak ada kasus gagal lama yang kini lolos.
3. Kalau `changes` gagal, job lain terlewat; `validate` tetap jalan dan gagal karena `CHANGES` bukan `success`. Sama seperti sebelumnya.
4. Run yang dibatalkan push baru: `validate` tidak lagi merah. Tujuan utama tercapai.
5. Tes: `npx vitest run src/lib/orders/wrangler-config.test.ts` lulus 17/17. Tesnya hanya mencocokkan teks ci.yml, bukan perilaku GitHub.

Catatan (belum terbukti lewat run nyata; saya tidak membatalkan run mana pun):

- A. Komentar di ci.yml menulis `validate` "is cancelled too". Kemungkinan besar GitHub menandainya **skipped** (abu-abu), bukan cancelled, kalau pembatalan datang sebelum `validate` mulai. Pada run batal yang lama, job dengan `if` salah memang tampil `skipped`. Sebaiknya komentar dan judul tes disesuaikan setelah melihat satu run batal sungguhan.
- B. `skipped` dihitung lulus oleh aturan "required check" GitHub. Sekarang `main` belum diproteksi dan run batal tetap tampil batal (Unit tests `cancelled`), jadi tidak ada hijau palsu hari ini. Tetapi kalau proteksi cabang kelak dinyalakan, run di commit kepala yang dibatalkan manual bisa membuat `validate` terhitung lulus. Dulu (`always()`) kasus ini merah. Cukup dicatat; obatnya jalankan ulang run.
- C. Batas waktu job: tidak ada `timeout-minutes` di workflow (bawaan 6 jam). Hasil job yang kena batas waktu adalah `cancelled`, dan `cancelled()` hanya benar bila seluruh run dibatalkan, jadi `validate` semestinya jalan dan gagal. Ini dari dokumentasi, belum saya uji.

CI PR ini masih berjalan saat tinjauan ditulis.
