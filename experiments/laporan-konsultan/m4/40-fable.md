# Tinjauan Fable: peta perjalanan dan risiko laporan klinik E5 (5 Desember 2026)

Fable membaca kode sendiri dan menjalankan beberapa cek lokal gratis (hanya baca), tanpa membaca
`40-astra.md` dan `40-kesimpulan.md` lebih dulu. Tanda: **[K]** dicek di kode atau berkas,
**[D]** dugaan atau hitungan. Fable tidak melihat basis data produksi; angka biaya dari catatan
uji. (Disimpan apa adanya oleh sesi utama.)

## Jawaban singkat

Peta ini akurat di hampir semua klaim kode. Kelemahannya: terlalu lunak soal biaya, dan
melewatkan tiga penahan pasti di L6 yang bisa ditemukan gratis hari ini. Pendekatan sekarang
**tidak** bisa mencapai "standar emas, konsisten, ≤ USD 5" tanpa diubah. Uji berbayar berikutnya
hampir pasti tertahan di L6 karena aturan kode, bukan karena mutu.

## A. Akurasi dan kelengkapan peta

**Empat klaim yang diminta dicek, semuanya benar [K]:**

- **R1 benar.** Kode lembar hanya mengecek angka 4 digit ke atas (`recipe-report.ts:280-282`),
  jadi "3 dari 5" tidak pernah dicek. Padahal prompt penyelidik sudah mewajibkan nomor bukti untuk
  tiap hitungan (`:83`), jadi kode sebenarnya bisa memeriksanya.
- **R18 benar.** Salinan membawa semua catatan kecuali lima jenis (`resume.ts:21-27, 91-97`).
  Varian nama hanya dipasang saat `brands` dibuat (`pipeline.ts:598, 636`). Melanjutkan Nirmala
  akan memakai paket bukti "0 dari 5" yang lama.
- **R16 benar.** Halaman klinik ditampilkan tanpa tombol PDF (`SavedReport.tsx:84, 110`), dan
  email memakai `pdf: false` (`runner.ts:2049-2056`).
- **Hitungan biaya per panggilan di Bagian B cocok** dengan rumus di `providers.ts:478-490` dan
  `call-table.ts:35-48`. Kesimpulannya yang keliru, lihat di bawah.

**Yang salah atau terlalu lunak:**

1. **"Lolos tipis di USD 4,9" terlalu optimistis [D].** NV-TG9QQZ sudah memakai 3,71 sebelum
   perbaikan L2. Tanpa kelebihan tagihan 524, sekitar 3,57. Ditambah perbaikan 0,45, cek ulang
   0,20, penulis 0,04, dan L4 0,10, totalnya 4,36. Penyunting L5 lalu memesan sekitar 0,70, jadi
   5,06 dan **ditolak**. Satu perbaikan lembar terjadi di ketiga uji (M3 dan dua pesanan engine).
   Jadi jalan normal pun tidak muat di USD 5. Aturan "boleh dua kali perbaikan" dan plafon USD 5
   tidak bisa berlaku bersamaan.
2. **"L4 tidak menahan apa pun" salah [K].** Tiga kali gangguan teknis pada putaran L4 tetap
   menahan laporan (`recipe-report.ts:719-723`, dipanggil di `:839-846`), padahal tanda L4 hanya
   nasihat.
3. **Kemungkinan R6 dan R7 seharusnya Tinggi**, bukan Sedang, karena temuan F1 sampai F3.

**Risiko yang terlewat:**

- **F1. Laporan M3 sendiri akan ditahan engine di L6 [K].** `missingSections` menuntut judul
  "## Lampiran A" tanpa nomor (`recipe-report.ts:352-353`). Penulis M3 menulis "## 8. Lampiran A"
  dan "## 9. Lampiran B" (`m3-nirmala/hasil/laporan.md:556, 585`), karena tugasnya memang
  menomori bagian 4 sampai 7 (`:833`). `withAppendix` menerima nomor (`:490`), `missingSections`
  tidak. Dijalankan pada laporan M3: Lampiran A dan B dianggap hilang, jadi ditahan sesudah
  sekitar USD 5 keluar.
- **F2. Contoh emas melanggar daftar kata terlarang [K].** Contoh yang disuruh ditiru penulis
  memuat "mutu", "di tangan Anda", "pada hari yang sama", dan "0 dari 3 / 0"
  (`contoh-emas.md:72-76`). Keempatnya ada di `BANNED` (`recipe-report.ts:192-202`), dan satu
  kemunculan menahan laporan.
- **F3. Cek kutipan L4 dan L6 bisa salah tangkap [K].** Pola di `:224` menganggap teks di antara
  dua kutipan pendek sebagai kutipan. Contoh: `"abc" itu berarti sesuatu "def"` ditandai. Sudah
  dibetulkan untuk lembar (`:263-265`), belum untuk laporan. Di L6 ini berarti tahan.
- **F4. Lulus pemeriksa tidak berarti benar [K].** Di M3, L6 nol tanda dari kode dan dari Qwen,
  tetapi pembaca kedua menemukan tiga kesalahan isi (`m3-nirmala/README.md`). Penjaga sekarang
  terlalu galak sekaligus bocor.
- **F5. L3 sampai L7 dan pengiriman belum pernah jalan di engine dengan data nyata.** Dua uji
  berbayar hanya menguji data, L1, dan L2. Kejutan berikutnya menunggu di paruh belakang.
- **F6. Jawaban Qwen yang terpotong tidak dikenali [K].** `cut` tidak dibaca (`:680-684`), jadi
  dihitung "tidak terbaca". Di L2 itu membeli satu perbaikan Opus untuk masalah yang bukan milik
  lembar. Di L6 itu menahan. Qwen pernah berpikir 9 ribu dari 16 ribu token.
- **F7. Penolakan batas harian di dalam `qwenTwice` ditelan [K].** Hasilnya "progress"
  (`:706-716`), sehingga pesanan berputar tiap menit sampai tenggat tanpa catatan galat.
- **F8. Satu timeout Opus mengunci sekitar USD 1 lalu memesan lagi [K].** `providers.ts:552-554`.
  Pada plafon 5, itu pasti berakhir `order_limit`. B2 pernah 213 dari 270 detik (data produksi:
  262 detik).
- **F9. Tanggal di laporan lanjutan bisa salah [K].** Pesanan lanjutan memakai tanggal pesanan
  baru sebagai "tanggal jawaban diambil" (`report-steps.ts:686`).

## B. Nilai tiap risiko

| ID | Nilai | Alasan |
|---|---|---|
| R1 | BESAR | Sumber semua tanda L2 nyata. Penjaganya model mahal ditambah putaran perbaikan. |
| R2 | KECIL | Kode bisa mencocokkan kutipan ke bukti yang disebut. |
| R3 | BESAR | Angka inti bergantung pada pola buatan model. Tambalan hanya menutup satu varian dan bisa menghitung klinik lain yang bernama mirip. |
| R4 | KECIL | Cocokkan nama dan alamat profil dengan kode. Kalau ragu, tulis "tidak ditemukan". |
| R5 | KECIL | Jadikan hitungan kode satu-satunya sumber "disebut". Urai GLM hanya untuk kutipan. |
| R6 | BESAR | Veto tanpa perbaikan di ujung rantai. Ditambah F4, veto itu juga tidak menjamin mutu. |
| R7 | KECIL per butir | Tanda pisah, nomor judul, dan Lampiran bisa dibetulkan kode. Sebagai kelas ini BESAR sampai F1–F3 beres. |
| R8 | KECIL | Coba ulang sekali dengan batas token lebih besar. |
| R9 | KECIL | Catat `missed` dan teruskan ke L6 atau ke Yasir. |
| R10 | BESAR | Biaya nyata 4,5, 5,2, dan 5,7. Jalan normal tidak muat. |
| R11 | BESAR pada plafon 5 | Lihat F8. Kecil kalau anggaran diputuskan per tahap. |
| R12 | KECIL | Streaming dan pecahan sudah cukup. Pecah B2 sekali lagi bila perlu. |
| R13 | KECIL | Hitung galat per tahap. |
| R14 | BESAR | Sekitar 95 sampai 110 menit lawan tenggat 120 dan janji 45. Soal rancangan penjadwal. |
| R15 | BESAR | Tanpa jalan lepas, setiap tahan berarti pelanggan gagal. |
| R16 | KECIL | Belum dibangun, bukan sulit. Sesuaikan janji sampai ada. |
| R17 | KECIL | Jarang dan murah. |
| R18 | KECIL | Buang `brands`, `counts`, dan `recipe-evidence` saat menyalin supaya dihitung ulang gratis. |
| R19 | BESAR | Akar rasa "tak terduga". Lihat F5. |
| R20 | KECIL | Tambah dua klinik tersimpan (Orange, Damessa) ke putar ulang. |
| R21 | KECIL | Satu tabel "Spec lawan kode" di Spec. |
| R22 | BESAR | Tiga arsitektur dalam seminggu, dan belum satu pun mengirim laporan. |
| R23 | KECIL | Penyebut dihitung dari jawaban yang berhasil. Tulis "tidak terambil". |
| R24 | KECIL | Jalankan ulang putaran yang tak terbaca. |
| R25, R26 | KECIL | Jarang dan murah. |
| F1–F3 | KECIL perbaikannya | Pasti menahan uji berikutnya kalau tidak dibetulkan. |
| F4, F5 | BESAR | Mutu belum pernah diukur di engine. |
| F6, F7, F9 | KECIL | Beberapa baris kode. |
| F8 | BESAR pada plafon 5 | Sama dengan R11. |

## C. Pendekatan alternatif, urut nilai per usaha

1. **Putar ulang sebagai gerbang: paling bernilai, gratis.** F1–F3, R18, dan soal biaya semuanya
   ketemu tanpa satu dolar pun. Aturan kerja baru: tidak ada uji berbayar sebelum putar ulang
   lulus.
2. **Pemeriksa model jadi triase, bukan veto.** Untuk 10 laporan pertama, laporan dan tandanya
   dikirim ke Yasir dengan tombol lepas (semangat Spec §13, tinggal dibangun). Cek fakta oleh kode
   (angka, kutipan) tetap keras. Hal kosmetik dibetulkan kode, bukan ditahan. Risikonya: Yasir
   menjadi leher botol, padahal 30 November ia memutuskan tidak mau memeriksa satu per satu.
   Karena itu batasi 10 laporan, lalu putuskan dari data berapa tanda yang benar.
3. **Fakta milik kode: yang paling tahan lama.** Bukan slot penuh ala Spec 030 di seluruh lembar
   (Spec 030 ditinggalkan bukan karena slot kaku; laporan berbasis aturan lulus AC-01, jalur
   analisnya berhenti karena tanda pemeriksa dan waktu, lalu Yasir memilih gaya konsultan E5).
   Usul:
   - Kode menambah tabel klinik × pertanyaan, situs × pertanyaan, dan kartu per jawaban ke paket
     bukti.
   - Setiap "x dari y" di lembar harus cocok dengan sel tabel, atau ditulis sebagai "pola + daftar
     bukti" yang dihitung kode.
   - Prosa temuan tetap bebas, dan penulis menerima lembar yang angkanya sudah terisi.
   - Risikonya: penyelidik butuh hitungan yang tidak ada di tabel; jalur "pola + daftar bukti"
     menutup itu.
4. **Anggaran per tahap: usaha kecil.** Putuskan sebelum L1, saat baru sekitar USD 1,3 terpakai,
   apakah jalan terburuk muat. Sesudah L1, jangan pernah membunuh pesanan karena biaya;
   selesaikan dan catat lebihnya (buku biaya sudah punya tanda `overrun`, `spend-ledger.ts:562`).
   Harga jual Rp249.000 kira-kira USD 15; membuang laporan seharga 4,4 untuk menghemat 0,7 adalah
   hitungan yang salah.
5. **Keluar dari batas 270 detik: tunda.** Mahal dan belum menjadi penyebab kegagalan. Yang murah:
   izinkan beberapa langkah data pendek per putaran cron (`runner.ts:1876-1881`).

## D. Jawaban langsung

**Tidak.** Tiga bukti:

- Biaya nyata sudah di atas atau menempel di USD 5 pada jalan normal.
- Lulus semua penjaga belum berarti nol kesalahan isi (F4).
- Dari dua pesanan engine, nol laporan terkirim, dan paruh belakang rantai belum pernah diuji.

**Satu perubahan paling penting: angka dan hitungan di lembar temuan menjadi milik kode (C3).**
Ini menghapus sumber tanda L2 dan hampir seluruh putaran perbaikan Opus (USD 0,65–1,7 dan 5–10
menit per pesanan). Dengan itu plafon 5 kembali masuk akal dan veto menjadi jarang. C2 bukan
rancang ulang; itu menyelesaikan M4.4, dan harus ada sebelum pelanggan pertama.

Soal cara kerja: ya, itu bagian dari masalah. Satu uji berbayar adalah sekitar 80 langkah
berurutan, dan kegagalan pertama menutupi semua yang di belakangnya.

## E. Tiga uji murah sebelum uji berbayar berikutnya

1. **Putar ulang paruh belakang dari berkas M3 (USD 0, sekitar setengah hari).** Jalankan
   `codeCheck`, `missingSections`, `placeOverview`, `withAppendix`, dan tampilan `ClinicReport`
   pada `m3-nirmala/hasil/lembar-temuan.md`, `draf.md`, dan `laporan.md`; jalankan juga `BANNED`
   pada contoh emas. Lulus bila laporan M3 lolos L6 tanpa tanda dan halamannya terbuka. Hari ini
   gagal karena F1.
2. **Putar ulang data NV-TG9QQZ dengan kode sekarang (USD 0).** Ekspor dengan
   `scripts/clinic-replay/export.sh`, bangun ulang `brands` dengan varian, `counts`, dan
   `recipe-evidence`. Buktikan "biaya scaling" menjadi 5 dari 5. Jalankan `sheetCodeCheck` dan cek
   "x dari y" yang baru pada lembar tersimpan; empat kesalahan NV-924VFT harus tertangkap kode,
   tanpa Qwen.
3. **Simulasi anggaran dan waktu (USD 0), lalu uji paruh belakang berbayar (sekitar USD 0,9).**
   Skrip menelusuri jalur 0, 1, dan 2 perbaikan, satu timeout Qwen, dan satu timeout Opus, dengan
   ukuran teks nyata dan `callBoundUsd`, dan menghitung menit dengan satu langkah per menit (hitung
   biaya terburuk E5 yang dijanjikan Spec §9). Sesudah itu, lanjutkan satu pesanan hanya dari
   lembar tersimpan (L3 sampai L7): penulis 0,04, L4 0,10, L5 0,60, L6 0,10. Ini uji engine
   pertama untuk paruh belakang dan pengiriman.

Uji penuh dari awal baru layak sesudah ketiganya lulus.
