# Tabel ukuran dan biaya untuk AC-07 (PR E5c)

Disusun untuk izin AC-07, sesuai arahan Astra butir 3 dan 4
(`89-astra-e5.md`) dan catatan Fable 2 dan 5 (`92-fable-pr269.md`).
Tidak ada panggilan berbayar untuk menyusunnya.

- **Sumber ukuran:** putar ulang gratis NV-P93ZQN (Nirmala Dental, Depok) dari
  `.clinic-fixtures/`, dengan jawaban contoh, pada cabang PR ini, 6 Desember
  2026. Ukuran masukan adalah ukuran yang benar-benar dikirim mesin untuk data
  Nirmala penuh. Tiga panggilan tidak terjadi di putar ulang (koreksi bagian 3,
  koreksi sintesis, tulis ulang L3); untuk ketiganya dipakai ukuran tabel.
- **Harga:** Opus USD 4 per juta token masukan dan USD 20 per juta token
  keluaran; GLM USD 0,2405 dan USD 0,8125 (`call-table.ts`).
- **Taksiran:** masukan 3 karakter per token ditambah **seluruh** batas keluaran
  (rumus gerbang). Batas reservasi memakai 2 karakter per token; itulah yang
  ditahan di buku biaya sebelum panggilan dikirim.
- **Waktu:** batas keluaran yang masih muat 192 detik sesudah waktu baca
  (10 detik + 1 detik per 4.000 token masukan), pada 100 token per detik untuk
  Opus dan **60 token per detik untuk GLM**. Kecepatan GLM belum pernah diukur
  di mesin; satu-satunya bacaan adalah draf manual E5 Orange (sekitar 24.000
  token keluaran dalam 5,6 menit, sekitar 71 token per detik). AC-07 yang
  mengukurnya. Karena itu batas keluaran L3 turun dari 12.000 ke 10.000
  token: 12.000 tidak muat 192 detik pada 60 token per detik.

## Per panggilan

| Panggilan | Masukan Nirmala (karakter) | Masukan tabel | Batas keluaran (token) | Batas yang muat 192 dtk | Waktu baca (dtk) | Taksiran sekali (USD) | Batas reservasi (USD) | Dihitung | Terburuk (USD) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 rencana | 44.385 | 45.000 | 3.000 | 17.645 | 15,6 | 0,120 | 0,149 | 2 | 0,240 |
| L1 bagian 1 | 40.902 | 72.000 | 16.000 | 17.688 | 15,1 | 0,375 | 0,402 | 3 (pecah) | 1,125 |
| L1 bagian 2 | 40.179 | 72.000 | 16.000 | 17.697 | 15,0 | 0,374 | 0,400 | 3 (pecah) | 1,122 |
| L1 bagian 3 | 48.055 | 72.000 | 16.000 | 17.599 | 16,0 | 0,385 | 0,416 | 3 (pecah) | 1,155 |
| L1 bagian 4 | 51.728 | 72.000 | 16.000 | 17.553 | 16,5 | 0,389 | 0,424 | 3 (pecah) | 1,167 |
| L1 koreksi bagian 1 | 5.728 | 12.000 | 4.000 | 18.128 | 10,7 | 0,088 | 0,092 | 2 | 0,176 |
| L1 koreksi bagian 2 | 5.671 | 12.000 | 4.000 | 18.129 | 10,7 | 0,088 | 0,091 | 2 | 0,176 |
| L1 koreksi bagian 3 | (tidak dipanggil) | 12.000 | 4.000 | 18.050 | 11,5 | 0,096 | 0,104 | 2 | 0,192 |
| L1 koreksi bagian 4 | 8.882 | 12.000 | 4.000 | 18.088 | 11,1 | 0,092 | 0,098 | 2 | 0,184 |
| L1 sintesis | 12.463 | 15.000 | 4.000 | 18.044 | 11,6 | 0,097 | 0,105 | 2 | 0,194 |
| L1 koreksi sintesis | (tidak dipanggil) | 12.000 | 4.000 | 18.050 | 11,5 | 0,096 | 0,104 | 2 | 0,192 |
| L3 naskah (GLM) | 13.934 | 30.000 | 10.000 | 10.815 | 11,7 | 0,040\* | 0,010 | 2 | 0,080 |
| L3 tulis ulang (GLM) | (tidak dipanggil) | 50.000 | 10.000 | 10.545 | 16,3 | 0,040\* | 0,014 | 2 | 0,080 |
| L5 pembaca | 53.035 | 100.000 | 16.000 | 17.537 | 16,6 | 1,000\* | 0,426 | 2 | 2,000 |
| Bentuk nama (R-03) | | | | | | 0,064 | | 1 | 0,064 |

\* Angka Spec 032 (L3 sekitar USD 0,04, L5 sampai USD 1,0) lebih besar daripada
taksiran dari ukuran, jadi angka Spec yang dipakai sampai AC-07 mengukurnya.

"Pecah" berarti percobaan yang terpotong **ditambah** dua paruhnya. Tiap paruh
dihitung dengan ukuran bagian utuh. Paruh hanya membaca separuh bukti, jadi ini
batas atas.

## Jumlah dan gerbang

| Kasus | Ukuran Nirmala | Ukuran tabel (gerbang) |
| --- | ---: | ---: |
| Setiap panggilan sekali | USD 3,34 | USD 3,51 |
| Gerbang lama (setiap panggilan dua kali) | | USD 7,02 |
| **Gerbang baru:** keempat bagian terpecah, setiap panggilan lain dua kali | USD 8,21 | **USD 8,68** |
| Sama, dengan batas reservasi (2 karakter per token, L5 tanpa lantai Spec) | USD 7,44 | |
| Ditambah analis merek (`analyst brands`) dua kali, untuk pesanan dari data tersimpan | | **USD 8,81** |

- `faktaReportNeedUsd()` kini USD 8,68. Gerbang di langkah merek untuk pesanan
  dari data tersimpan, `faktaStoredOrderNeedUsd()`, kini USD 8,808.
- **Terhadap batas pesanan USD 10: muat, dengan sisa sekitar USD 1,19.** Tidak
  ada perubahan batas yang perlu diusulkan.
- Analis merek diukur USD 0,064 (`m4/40-data-produksi.md`). Batas reservasinya
  sekitar USD 0,36 (16.000 token keluaran Opus), jadi buku biaya sempat menahan
  lebih banyak daripada yang dibayar.
- Yang **tidak** ada di gerbang: paruh yang gagal lagi, percobaan ketiga karena
  galat teknis, dan pengiriman ulang sesudah Lanjutkan. Kasus terburuk menurut
  kode tetap sekitar USD 20 (hitungan Fable). Uang tetap aman: setiap panggilan
  mereservasi dulu, dan batas pesanan menolak panggilan yang akan melampauinya
  sebelum dikirim, lalu pesanan menunggu Yasir.
- Perkiraan AC-07 yang wajar (semua sekali, tanpa pecah) tetap sekitar
  USD 3,3 sampai 3,5. Angka ini dipakai untuk izin, bukan gerbang.

## Alat AC-07

Keduanya hanya membaca rekaman pesanan (ekspor `export.sh` ke
`.clinic-fixtures/<id>/`), tanpa model dan tanpa penyedia data. Keluarannya
ditulis di luar Git.

- `npm run clinic:ac07-sample -- <id> --seed <angka>`: 20 fakta berbeda diundi
  dengan angka awal yang dicatat. Tiap baris berisi kunci fakta, nilai di
  laporan, x/y tersimpan, kalimat tempat fakta itu muncul, bagian laporan, dan
  nomor bukti, untuk dicocokkan pembaca independen ke data mentah. Di bawahnya
  ada dasar saran utama: nomor temuan, fakta yang dirujuk, kutipan, dan nomor
  bukti. Kalimat diambil dari teks akhir sebelum rujukan diisi. Teks ini kini
  disimpan sebagai catatan `f-naskah-akhir` dengan kunci sidik laporan. Bila
  kalimat laporan menyebut kurang dari 20 fakta, sisanya diundi dari fakta lain
  di buku fakta dan ditandai "tabel/buku".
- `npm run clinic:ac07-measure -- <id>`: per panggilan (termasuk analis merek
  dan bentuk nama) berisi ukuran masukan dan keluaran dalam karakter, token
  yang dilaporkan penyedia, detik, persen dari 192 detik, terpotong atau waktu
  habis, biaya, dan taksiran tabel. Lalu bagian rujukan dikenal pada jawaban
  pertama tiap bagian L1 (bagian yang terpecah dihitung dari dua paruhnya),
  dan jumlah terhadap gerbang dan USD 10.

Diuji pada keluaran putar ulang (`<keluaran>/rekaman/<id>/`, ditulis oleh
`npm run clinic:replay`):

- Sampel (seed 20261206): kalimat laporan Nirmala menyebut **18** fakta
  berbeda; ke-18 diambil, 2 sisanya dari buku fakta (keduanya hitungan nol).
  Saran utama: "Lengkapi halaman pasang behel di situs Anda dengan harga",
  Temuan 3, dua fakta dirujuk, lima kutipan.
- Ukuran: 12 panggilan, rujukan dikenal pada jawaban pertama 47 dari 48
  (97,9%), sama dengan ringkasan putar ulang. Waktu dan biaya nol karena
  jawabannya contoh.

Untuk AC-07 sungguhan: ekspor pesanan uji dengan `export.sh` (hanya baca), lalu
jalankan kedua alat pada nomor pesanannya.

## Cetak bukti lewat Browser Run di pratinjau PR

**Belum bisa dijalankan: tidak lulus dan tidak gagal.** Pratinjau PR #270
(`https://nuave-pr-270.mail-yasirmukhtar.workers.dev`, dari commit `2931d2a`)
terpasang. Halaman `/uji/klinik` terbuka dalam mode sintetis dan menawarkan
pilihan `fakta`. Ada dua hal yang kurang, jadi pesanan uji tidak bisa sampai ke
kartu tinjauan:

1. **Kode uji.** `POST /api/clinic-orders` hanya menerima pesanan dengan
   `test_pass_code` yang cocok dengan `NUAVE_TEST_PASS_CODE` (minimal 24
   karakter). Sesi ini tidak punya kode itu. `pr-preview.yml` juga tidak
   memasang rahasia Worker apa pun untuk `nuave-pr-<nomor>`; yang ditulisnya
   hanya `.env.production.local` untuk build. Kiriman uji dengan kode yang
   salah, memakai data rekaan, dijawab `503 ORDER_UNAVAILABLE`. Jawaban itu
   sengaja sama untuk semua penolakan, jadi dari luar tidak bisa dipastikan
   apakah rahasianya ada.
2. **Runner.** `wrangler.jsonc` `env.preview` memasang `crons: []`, dan komentar
   pratinjau menulis "It has no background runner". Tanpa runner, pesanan
   yang berhasil dibuat pun berhenti di awal. Pesanan itu tidak sampai ke
   antrean dan kartu, jadi tombol cetak bukti tidak pernah muncul. Tidak ada
   rute untuk menjalankan langkah secara manual.

Pengikatan Browser Run sendiri ada di konfigurasi (`env.preview.browser.binding
= "BROWSER"`). Kuotanya tidak diperiksa. Saya tidak memakai jalan memutar:
tidak memakai produksi, data pelanggan, atau rute lain.

Supaya bisa diuji, Yasir perlu (a) memasang `NUAVE_TEST_PASS_CODE` pada Worker
pratinjau dan memberikan kodenya kepada penguji, dan (b) menyediakan cara
menjalankan runner di pratinjau, misalnya cron sementara pada Worker itu.
Sampai saat itu, cetak bukti hanya terbukti lewat Chromium lokal di putar
ulang: PDF 207 halaman, terbuka dengan Lampiran A dan B.
