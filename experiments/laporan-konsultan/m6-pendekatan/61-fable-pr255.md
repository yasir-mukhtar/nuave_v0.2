# Tinjauan Fable: PR #255 (Spec 032, PR A antrean)

**Putusan: FAIL** (satu temuan penghalang, perbaikannya satu baris; sisanya lulus).

Uji: `npx vitest run src/lib/clinic-report src/lib/orders src/lib/spending src/lib/payments`
lulus (47 berkas, 877 tes). `npm run check` lulus (0 galat, 49 peringatan lama).

## Penghalang

1. **Pesanan `fakta` masih bisa sampai ke `failOrder` dan email gagal lewat sapuan tenggat.**
   `src/lib/orders/runner.ts:689-695`. `getOrder(...).catch(() => null)` menelan galat baca; bila
   `due` kosong, kode jatuh ke `failOrder(deps, id, "deadline")`.
   Skenario: pesanan `fakta` lewat tenggat, satu pembacaan D1 gagal sesaat (koneksi putus), tulisan
   berikutnya berhasil. Pesanan menjadi `failed`, jatah diselesaikan, penerima mendapat email
   "belum bisa diselesaikan", dan pemberitahuan gagal dibuat. Ini melanggar R-14 dan tidak bisa
   ditarik kembali.
   Perbaikan: `if (!due) continue;` sesudah pembacaan (pesanan kembali di putaran berikutnya),
   ditambah satu tes dengan `getOrder` yang gagal sekali.

## Catatan kecil (tidak menghalangi)

- `runner.ts:1047-1072`: masuk antrean dan pemberitahuan pendiri adalah dua tulisan terpisah, dan
  galat pemberitahuan ditelan. Bila tulisan kedua gagal, pesanan menunggu tanpa pemberitahuan dan
  tanpa tenggat. Saran: sertakan pemberitahuan dalam batch yang sama, seperti `alsoRun` di `failOrder`.
- `release.ts:104-111`: ruang batas harian dicek pada hari jatah dibuat (`h.day`), bukan hari ini,
  dan tidak menghitung percobaan bayar yang terbuka seperti `capRoomSql`. Pesanan yang menunggu
  semalam dinaikkan terhadap batas kemarin. Sejalan dengan cara buku biaya mencatat, tetapi
  sebaiknya ditulis di komentar atau ditambah cek hari ini.
- Lanjutkan kedua sesudah batas USD 20 habis tetap menjawab "berjalan lagi", lalu pesanan langsung
  menunggu lagi. Tidak ada biaya, tetapi pesannya menyesatkan.
- R-09 "waktu dari kartu dibuka sampai keputusan dicatat" belum ada di PR ini. Catat sebagai
  bagian PR B atau tambahkan.
- Rute tinjauan memakai jatah pembatas `orderCreateCaller` yang sama dengan pembuatan pesanan;
  membuka kartu berulang bisa menghabiskan jatah formulir uji.
- Migrasi 0019 harus dipasang **sebelum** kode: `activeOrders`, `claimOrderLease`, dan
  `reserveOrderCall` membaca `release_status` untuk semua pesanan, termasuk pesanan pelanggan.

## Yang diperiksa dan lulus

- E5 dan pesanan tanpa resep: jalur sama. `usesReleaseQueue` hanya benar untuk `fakta`; saringan
  galat langkah tidak aktif tanpa `release_resumed_at`; kueri baru hanya menambah syarat kolom
  yang selalu NULL untuk pesanan lain.
- `fakta`: `order_limit`, tiga galat langkah, `clinic_data_missing`, `region_mismatch`,
  `report_held`, dan laporan selesai semuanya masuk antrean, tanpa `failOrder` dan tanpa email.
  Selama menunggu: tidak dipilih, tidak disewa, sewa tidak diperpanjang, `reserveOrderCall`
  menolak, sapuan tenggat dan pembersihan melewatinya.
- Lanjutkan: satu batch, klik ganda menjawab `not_waiting`, batas naik sekali sampai USD 20,
  `cap_full` tidak mengubah apa pun, tenggat baru 4 jam, galat lama tidak dihitung lagi.
- Tutup: `failed` dengan `closed_by_founder`, jatah diselesaikan, tidak masuk daftar ulang email
  gagal, pembersihan biasa berlaku. Ke bengkel: mesin berhenti, hanya Tutup yang tersisa.
- Rute dan halaman: pembatas, mode eksplisit, kode uji di badan permintaan, satu jawaban netral
  untuk kode salah, pesanan tak dikenal, dan pesanan bukan `fakta`; ID internal dibuang; hanya
  POST tanpa kuki (tidak ada celah CSRF); halaman `noindex` dan hanya menampilkan isian kode.
- Migrasi: hanya `ADD COLUMN` dengan nilai awal, tanpa membangun ulang tabel.
- Pemberitahuan: unik per masuk antrean (nomor dan waktu masuk), tanpa isi laporan.

## Putaran 2 (commit 81e2c1b)

**Putusan: PASS.**

- Perbaikan benar: `src/lib/orders/runner.ts:689-692`, pembacaan yang gagal kini `continue`, jadi
  sapuan tenggat tidak pernah jatuh ke `failOrder` tanpa tahu resep pesanannya. Pesanan kembali di
  putaran berikutnya dan masuk antrean dengan alasan `deadline`.
- Tes baru (`release.test.ts:391`) memutus pembacaan pertama, lalu memastikan pesanan tidak
  `failed`, tidak ada email ke penerima, dan putaran berikutnya memasukkannya ke antrean.
- Efek pada E5 dan pesanan lain: hanya tertunda satu putaran bila pembacaan gagal. Aman.
- Uji ulang: `release.test.ts` dan `src/lib/orders` lulus (20 berkas, 445 tes); `npm run check`
  lulus (0 galat). Saya tidak mengulang sendiri pembuktian "gagal tanpa perbaikan".
- Catatan kecil putaran 1 masih terbuka, tidak menghalangi. Yang perlu dijaga saat rilis: migrasi
  0019 dipasang sebelum kode.
