# Tabel ukuran dan biaya untuk AC-07 (PR E5c)

Disusun untuk izin AC-07, sesuai arahan Astra butir 3 dan 4
(`89-astra-e5.md`) dan catatan Fable 2 dan 5 (`92-fable-pr269.md`).
Tidak ada panggilan berbayar untuk menyusunnya. Diperbarui oleh PR sampel AC-07
sesuai tinjauan Fable atas PR #270 (`94-fable-pr270.md`): gerbang, alat AC-07,
dan bagian "Permintaan izin AC-07".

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
| L1 rencana | 44.385 | 45.000 | 3.000 (ulang 6.000) | 17.645 | 15,6 | 0,120 | 0,149 | 1 + 1 ulang ganda (0,180) | 0,300 |
| L1 bagian 1 | 40.902 | 72.000 | 16.000 | 17.688 | 15,1 | 0,375 | 0,402 | 3 (pecah) | 1,125 |
| L1 bagian 2 | 40.179 | 72.000 | 16.000 | 17.697 | 15,0 | 0,374 | 0,400 | 3 (pecah) | 1,122 |
| L1 bagian 3 | 48.055 | 72.000 | 16.000 | 17.599 | 16,0 | 0,385 | 0,416 | 3 (pecah) | 1,155 |
| L1 bagian 4 | 51.728 | 72.000 | 16.000 | 17.553 | 16,5 | 0,389 | 0,424 | 3 (pecah) | 1,167 |
| L1 koreksi bagian 1 | 5.728 | 12.000 | 4.000 (ulang 8.000) | 18.128 | 10,7 | 0,088 | 0,092 | 1 + 1 ulang ganda (0,176) | 0,264 |
| L1 koreksi bagian 2 | 5.671 | 12.000 | 4.000 (ulang 8.000) | 18.129 | 10,7 | 0,088 | 0,091 | 1 + 1 ulang ganda (0,176) | 0,264 |
| L1 koreksi bagian 3 | (tidak dipanggil) | 12.000 | 4.000 (ulang 8.000) | 18.050 | 11,5 | 0,096 | 0,104 | 1 + 1 ulang ganda (0,176) | 0,272 |
| L1 koreksi bagian 4 | 8.882 | 12.000 | 4.000 (ulang 8.000) | 18.088 | 11,1 | 0,092 | 0,098 | 1 + 1 ulang ganda (0,176) | 0,268 |
| L1 sintesis | 12.463 | 15.000 | 4.000 (ulang 8.000) | 18.044 | 11,6 | 0,097 | 0,105 | 1 + 1 ulang ganda (0,180) | 0,277 |
| L1 koreksi sintesis | (tidak dipanggil) | 12.000 | 4.000 (ulang 8.000) | 18.050 | 11,5 | 0,096 | 0,104 | 1 + 1 ulang ganda (0,176) | 0,272 |
| L3 naskah (GLM) | 13.934 | 30.000 | 10.000 | 10.815 | 11,7 | 0,040\* | 0,010 | 2 | 0,080 |
| L3 tulis ulang (GLM) | (tidak dipanggil) | 50.000 | 10.000 | 10.545 | 16,3 | 0,040\* | 0,014 | 2 | 0,080 |
| L5 pembaca | 53.035 | 100.000 | 16.000 | 17.537 | 16,6 | 1,000\* | 0,426 | 2 | 2,000 |
| Bentuk nama (R-03) | | | | | | 0,064 | | 2 | 0,128 |

\* Angka Spec 032 (L3 sekitar USD 0,04, L5 sampai USD 1,0) lebih besar daripada
taksiran dari ukuran, jadi angka Spec yang dipakai sampai AC-07 mengukurnya.

"Pecah" berarti percobaan yang terpotong **ditambah** dua paruhnya. Tiap paruh
dihitung dengan ukuran bagian utuh. Paruh hanya membaca separuh bukti, jadi ini
batas atas.

"Ulang ganda" (PR sampel AC-07, catatan Fable 1b di `94-fable-pr270.md`):
panggilan kecil L1 (rencana, koreksi, sintesis) yang terpotong diulang sekali
dengan **dua kali** batas keluarannya (`fakta-report.ts`, `savedCall`). Gerbang
kini menghitung ulangan itu dengan jatah ganda, bukan jatah biasa. Angka dalam
kurung adalah taksiran ulangan itu pada ukuran tabel. Di kolom "Terburuk",
bagian pertama baris itu memakai ukuran Nirmala bila ada, ulangannya memakai
ukuran tabel.

Bentuk nama dihitung **dua kali** di gerbang (sekali dan satu ulangan), sama
seperti kode (`faktaGateRows`). Tabel sebelumnya keliru menulis "1".

## Jumlah dan gerbang

| Kasus | Ukuran Nirmala | Ukuran tabel (gerbang) |
| --- | ---: | ---: |
| Setiap panggilan sekali | USD 3,34 | USD 3,51 |
| Gerbang lama (setiap panggilan dua kali) | | USD 7,02 |
| Gerbang PR E5c: keempat bagian terpecah, setiap panggilan lain dua kali dengan jatah biasa | USD 8,21 | USD 8,68 |
| **Gerbang baru:** sama, tetapi ulangan panggilan kecil L1 dengan jatah ganda (+0,54) | USD 8,75 | **USD 9,22** |
| Sama, dengan batas reservasi (2 karakter per token, L3 dan L5 tanpa lantai Spec) | USD 7,98 | USD 8,89 |
| Ditambah analis merek (`analyst brands`) dua kali, untuk pesanan dari data tersimpan | | **USD 9,35** |

- `faktaReportNeedUsd()` kini USD 9,22 (jumlah `faktaGateRows()`). Gerbang di
  langkah merek untuk pesanan dari data tersimpan, `faktaStoredOrderNeedUsd()`,
  kini USD 9,348. Selisih 0,54 adalah rencana 0,06 + lima koreksi 5 × 0,08 +
  sintesis 0,08 (hitungan Fable, `94-fable-pr270.md` bagian 1b).
- **Terhadap batas pesanan USD 10: masih muat, tetapi sisanya kini sekitar
  USD 0,78 (paruh laporan) atau USD 0,65 (dengan analis merek)**, bukan 1,19
  seperti tertulis sebelumnya. Tidak ada perubahan batas yang perlu diusulkan.
- **Lanjutkan pada "jatah habis" menaikkan batas.** Bila pesanan berhenti
  dengan `order_limit` atau `budget_short` lalu Yasir menekan Lanjutkan, batas
  pesanan naik USD 10 satu kali, jadi paling tinggi **USD 20**
  (`release.ts:53-60`). Untuk AC-07, jangan tekan Lanjutkan pada alasan itu
  kecuali memang mau menaikkan batas.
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

- `npm run clinic:ac07-seed -- <angka>`: mencatat seed beserta waktunya di
  `.clinic-fixtures/ac07/seed.json` (di luar Git). Seed yang sudah tercatat
  tidak pernah ditimpa. **Seed ini harus dicatat dan ditulis di permintaan
  izin kepada Yasir sebelum pesanan AC-07 dibuat**, supaya tidak ada yang bisa
  mencoba beberapa seed lalu memilih hasilnya (catatan Fable 2c).
- `npm run clinic:ac07-sample -- <id> --seed <angka>`: hanya berjalan bila
  seed itu sama dengan seed yang tercatat. Alat mencetak waktu seed dicatat
  dan waktu pesanan dibuat (dari `order.json` ekspor), dan menolak bila seed
  dicatat sesudah pesanan dibuat. Populasinya hanya fakta yang ada di laporan
  (catatan Fable 2b): fakta yang disebut kalimat laporan, ditambah sel
  "x dari y" di tiga tabel buatan kode ("Hasil pertanyaan demi pertanyaan",
  "Merek yang disebut untuk pertanyaan tanpa nama", "Situs yang dikutip
  ChatGPT"). Buku fakta di luar laporan tidak ikut. Satu seed mengundi 12 dari
  kalimat (atau semua bila kurang) dan sisanya dari sel tabel. Bila sel tabel
  kurang, fakta kalimat lain mengisi. Bila populasinya kurang dari 20, alat
  menyebutnya dan tidak menambah dari luar laporan. Tiap baris berisi kunci
  fakta, nilai seperti tercetak di laporan, x/y tersimpan, tempatnya
  (kalimat dan bagiannya, atau tabel, baris, dan kolom), dan nomor bukti. Di
  bawahnya ada dasar saran utama: nomor temuan, fakta yang dirujuk, kutipan,
  dan nomor bukti. Kalimat diambil dari catatan `f-naskah-akhir`; sel tabel
  dibuat oleh fungsi yang sama dengan tabel laporan (`selTabel`,
  `fakta-rakit.ts`).
- `npm run clinic:ac07-measure -- <id>`: per panggilan (termasuk analis merek
  dan bentuk nama) berisi ukuran masukan dan keluaran dalam karakter, token
  yang dilaporkan penyedia, detik, persen dari 192 detik, terpotong atau waktu
  habis, biaya, dan taksiran tabel. Lalu bagian rujukan dikenal pada jawaban
  pertama tiap bagian L1. **Hanya percobaan pertama yang dihitung**
  (catatan Fable 2d.1): bila percobaan pertama suatu langkah gagal, jawaban
  percobaan kedua tidak dianggap jawaban pertama; langkah itu ditulis "tidak
  dihitung" dan syarat ≥95% belum bisa dinyatakan lulus. Bagian yang
  percobaan pertamanya terpotong dihitung dari percobaan pertama kedua
  paruhnya. Lalu biaya tercatat dibanding buku biaya `provider_spend` per
  tahap (catatan Fable 2d.2). `export.sh` kini juga menulis
  `provider_spend.json` (hanya baca); putar ulang tidak punya buku biaya, dan
  alat menyebutnya. Terakhir, jumlah terhadap gerbang dan USD 10. Rekaman
  dimuat ke basis data di memori, jadi tidak ada salinan rekaman yang
  tertinggal di folder sementara (catatan Fable 2d.3).

Diuji pada putar ulang baru NV-P93ZQN (`npm run clinic:replay`, keluaran di
luar Git; rekaman di `<keluaran>/rekaman/<id>/`), 6 Desember 2026:

- Seed 20261206 dicatat lebih dulu di folder uji. Seed lain ditolak; seed
  kedua tidak menimpa yang pertama.
- Sampel: populasi **70** fakta berbeda, yaitu 18 dari kalimat laporan dan 52
  sel tabel lain (pertanyaan 26, merek 16, situs 10). Laporan memuat 63 sel
  "x dari y" sebelum Lampiran, sama dengan hitungan Fable; 11 sisanya adalah
  fakta yang sudah disebut kalimat atau sel yang sama di tabel lain. Diundi 12
  dari kalimat dan 8 dari sel tabel. Kedelapan nilai sel itu saya cocokkan
  dengan tabel di laporan putar ulang: sama semua. Waktu pesanan "tidak
  diketahui" karena rekaman putar ulang tidak punya `order.json`.
- Saran utama: "Lengkapi halaman pasang behel di situs Anda dengan harga",
  Temuan 3, dua fakta dirujuk, lima kutipan.
- Ukuran: 12 panggilan, semuanya percobaan pertama yang tersimpan; rujukan
  dikenal 47 dari 48 (97,9%), sama dengan ringkasan putar ulang. Waktu dan
  biaya nol karena jawabannya contoh. Gerbang tercetak USD 9,22.

Untuk AC-07 sungguhan: catat seed dulu, tulis di permintaan izin, buat pesanan
sesudah izin, ekspor pesanan dengan `export.sh` (hanya baca), lalu jalankan
kedua alat pada nomor pesanannya.

## Permintaan izin AC-07

Permintaan izin kepada Yasir harus menyebut hal-hal ini, sebelum pesanan AC-07
dibuat:

1. **Seed undian.** Angka yang sudah dicatat dengan
   `npm run clinic:ac07-seed -- <angka>`, beserta waktu catatnya. Pesanan dibuat
   sesudah itu. Alat sampel menolak seed lain dan seed yang dicatat sesudah
   pesanan dibuat.
2. **Cetak bukti pertama kali diuji oleh AC-07 sendiri.** Ini menyimpang dari
   arahan Astra butir 3 (`89-astra-e5.md`), jadi **perlu keputusan Yasir**.
   Alasannya ada di `94-fable-pr270.md` bagian 5a: cetak terjadi sesudah semua
   panggilan model tersimpan, jadi bila cetak gagal tidak ada biaya tambahan;
   Kirim tertahan, laporan tetap ada, dan perbaikannya lewat PR. Periksa kuota
   Browser Run sebelum mulai.
3. **L3 bisa terpotong pada 10.000 token.** Taksirannya muat dengan sisa
   sekitar 45%, tetapi belum terbukti. Bila terpotong, biayanya di bawah satu
   sen, hasil L1 tetap tersimpan, dan pesanan menunggu. Lanjutkan mengirim
   ulang dengan jatah yang sama, jadi kemungkinan terpotong lagi; jalan
   keluarnya PR kecil yang menaikkan jatah sesudah kecepatan GLM terukur.
4. **Lanjutkan pada batas pesanan menaikkan batas ke USD 20.** Bila pesanan
   berhenti dengan `order_limit` atau `budget_short`, Lanjutkan menaikkan batas
   USD 10 satu kali, paling tinggi USD 20. Jangan tekan Lanjutkan pada alasan
   itu kecuali memang mau menaikkan batas.
5. **Biaya.** Perkiraan wajar USD 3,3 sampai 3,5 (semua panggilan sekali,
   tanpa pecah). Terburuk sampai gerbang: USD 9,22, atau USD 9,35 bila
   pesanan dibuat dari data tersimpan (dengan analis merek), di bawah batas
   USD 10.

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
