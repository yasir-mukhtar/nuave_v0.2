# Rencana bangun: antrean lepas dan pengiriman (Spec 032 R-09, R-14, R-15)

6 Desember 2026. Dari peta kode (agen pemeta, sesi M6). Setiap PR ditinjau Fable sampai PASS,
lalu digabung atas izin Yasir.

## Keputusan teknis

1. **"Menunggu Yasir" adalah kolom, bukan status baru.** `orders.state` punya CHECK di
   `migrations/0003_orders.sql:12`; mengubahnya berarti membangun ulang tabel produksi, yang
   sengaja dihindari sejak `0006`. Kolom baru (`release_status`, `release_reason`,
   `release_since`, `release_version`, `release_extra_usd`) dan `state` tetap
   `running`/`reporting`. Pemilihan pesanan aktif, tenggat, dan sewa (`activeOrders`,
   `ordersPastDeadline`, `claimOrderLease`) mengecualikan pesanan yang menunggu. Tutup
   memindahkan pesanan ke `failed` dengan kode `closed_by_founder` **tanpa** email gagal, sehingga
   aturan pembersihan biasa berlaku lagi.
2. **Hanya pesanan resep baru.** Penanda dipasang untuk pesanan uji dengan resep baru
   (`recipe: "fakta"` di `intake_json`). Pesanan E5 lama dan pesanan pelanggan tidak berubah.
   Sampai paruh laporan baru (R-11) dibangun, resep `fakta` memakai langkah data dan paruh
   laporan E5 yang ada, ditambah antrean dan pengiriman baru. Pilihan `fakta` belum tampil di
   formulir `/uji/klinik` sampai AC-06 lulus.
3. **Satu tautan per versi.** Rahasia tautan diturunkan dari kunci server, nomor pesanan, dan
   versi (HMAC), jadi setiap percobaan ulang memakai rahasia, hash, dan kunci idempotensi yang
   sama. Tidak ada rahasia yang disimpan.
4. **Pemberitahuan "terkirim"** dibuat sesudah email diterima, bukan sebelum
   (`runner.ts:1083` sekarang).

## Urutan

| PR | Isi | Uji |
|---|---|---|
| A | Migrasi kolom; jalur "menunggu Yasir" menggantikan `failOrder` untuk resep baru (data kurang, batas, galat langkah, tenggat, wilayah, laporan tertahan); pemberitahuan "Laporan siap ditinjau"; halaman `/uji/klinik/tinjau/<nomor>` dengan kode uji; tombol Lanjutkan (batas naik sekali, total USD 20), Ke bengkel, Tutup | AC-05 (sintetis, `pipeline.test.ts` dan `openFileD1`) |
| B | Tombol Kirim: lepas versi yang ditinjau; tautan HMAC per versi; satu email; "terkirim" sesudah diterima | AC-05b sebagian (email dan tautan) |
| C | PDF laporan klinik: tombol unduh di `ClinicReport`, rute PDF menerima laporan klinik, tata letak cetak | AC-05b (PDF), AC-04 |

Sesudah A–C: R-03, R-05 sampai R-07, R-10 sampai R-13 (paruh laporan dengan rujukan) dan AC-06, lalu
uji berbayar AC-07 dengan izin Yasir.
