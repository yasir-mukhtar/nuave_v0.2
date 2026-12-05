# Kesimpulan: risiko laporan klinik E5 dan langkah berikutnya (5 Desember 2026)

Untuk: Yasir. Dari agen pemeta (Opus), sesudah membaca kode, tinjauan Astra
(`40-astra.md`), tinjauan Fable (`40-fable.md`), dan angka basis data produksi
(`40-data-produksi.md`). Peta lengkap dan 26 risiko: `40-peta-risiko.md`.

## Jawaban langsung

**Apakah cara sekarang bisa diandalkan untuk laporan standar emas, konsisten,
≤ USD 5? Tidak. Ketiga agen sepakat.** Tambalan satu per satu tidak akan
mengubahnya, karena masalahnya berulang dalam kelas yang sama:

1. **Fakta ditulis model.** Opus menulis angka "x dari y" dan memilih kutipan
   sendiri. Setelah itu kita membayar Qwen dan Opus lagi untuk menangkap dan
   membetulkannya. Keempat tanda L2 di NV-924VFT adalah kesalahan hitungan
   atau sumber. Hal yang sama terjadi di Spec 030 ("15 artikel ditulis 15
   halaman dibaca").
2. **Penjaga di ujung rantai menahan tanpa jalan perbaikan, dan tetap bocor.**
   Satu tanda di L6 menahan laporan, dan laporan yang ditahan sampai ke
   pelanggan sebagai "audit belum bisa diselesaikan". Sebaliknya, di M3 L6
   nol tanda, tetapi pembaca kedua menemukan tiga kesalahan isi. Jadi penjaga
   ini **terlalu galak sekaligus bocor** (Fable F4).
3. **Biaya dan waktu tidak muat di batas.** Lihat bagian Biaya: pada jalan
   nyata Nirmala, plafon USD 5 sudah menolak penyunting L5. Data selesai di
   menit ke-68 dan L1 selesai di menit ke-78, terhadap tenggat 120 menit dan
   janji 45 menit.
4. **Cara kerja.** Satu uji berbayar adalah sekitar 80 langkah berurutan, dan
   kegagalan pertama menutupi semua yang di belakangnya. Dua uji engine baru
   menguji data, L1, dan L2. **L3 sampai L7 dan pengiriman belum pernah jalan di
   engine dengan data nyata** (F5). Padahal sebagian besar kejutan bisa
   dimunculkan tanpa biaya.

Bukti paling kuat untuk poin 4: saya menjalankan pemeriksaan kode L6
(`codeCheck` dan `missingSections`) secara lokal, gratis, pada laporan M3,
laporan yang Yasir terima. Hasilnya: **engine akan menahan laporan itu**.
Alasannya bukan isi. Judul "## 8. Lampiran A" dan "## 9. Lampiran B" tidak
dikenali karena bernomor (F1). Dengan kata lain, uji berbayar berikutnya akan
tertahan di L6 karena aturan kode, setelah sekitar USD 5 keluar. Pemeriksaan
itu cukup lima menit.

Koreksi atas brief: pemeriksa Qwen **bukan** sumber utama masalah. Di uji
engine, tanda Qwen justru benar. Yang perlu dibenahi adalah **pembuat**
kesalahan (fakta ditulis model), **aturan tahan** (veto tanpa perbaikan, dan
tahan berarti gagal), dan **cara uji**.

## Perjalanan singkat

1. **Formulir uji** `/uji/klinik`. Pesanan pelanggan di v2.nuave.ai belum
   memakai resep ini (M4.4).
2. **Data, sekitar 68 menit** (NV-TG9QQZ):
   - baca situs: 74 halaman, 16 menit;
   - penjaga wilayah dan 18 pertanyaan beku;
   - 90 jawaban ChatGPT dan 90 Google: 30 menit, 11 percobaan diulang;
   - Opus membuat pola nama, lalu kode menghitung; profil, volume, logo;
   - GLM mengurai 140 jawaban: 9 menit;
   - baca 19 halaman pilihan: 5 menit;
   - paket bukti, 156 ribu karakter.
3. **L1, 8 menit.** Opus menulis rencana, lalu lembar temuan dalam dua bagian
   (17 ribu dan 29 ribu karakter). Bagian kedua butuh 262 detik dari batas 270.
4. **L2.** Kode dan Qwen memeriksa lembar dua kali. Kalau ada tanda, Opus
   memperbaiki, paling banyak dua kali.
5. **L3 sampai L7** (belum pernah jalan di engine):
   - L3: GLM menulis laporan;
   - L4: kode dan Qwen memeriksa (tanda hanya nasihat, tetapi gangguan teknis
     tetap menahan);
   - L5: Opus menyunting;
   - L6: kode dan Qwen memeriksa; **tanda apa pun berarti tahan**;
   - L7: lampiran dan tiruan Ringkasan AI Google.
6. **Pengiriman.** Email dengan tautan pribadi, tanpa PDF. Pemilik klinik
   membuka halaman laporan.
7. **Kalau gagal atau ditahan di mana pun:** pelanggan menerima email "belum
   bisa diselesaikan" dan tautannya dimatikan. Belum ada tombol lepas untuk
   Yasir.

## Biaya: putusan yang dikoreksi

Di peta, saya menulis "lolos tipis di USD 4,9". Astra menilai versi awal
("hampir pasti gagal") terlalu kuat. **Data produksi berpihak pada Fable:
jalan nyata pun tidak muat.**

- **Biaya sebelum perbaikan L2: USD 3,71.** Isinya: DataForSEO 0,74, urai
  0,39, merek dan logo 0,08, L1 2,12 (perkiraan saya dulu 1,8), dan L2 0,39.
  Dari 3,71 itu, 0,24 adalah 524 yang dicatat sebesar batas atas. Tanpa itu,
  biayanya sekitar 3,57.
- **Perbaikan dan pemeriksaan ulang menambah sekitar 0,7.** Rinciannya:
  perbaikan versi sekarang tanpa cache sekitar 0,45, cek ulang 0,20 sampai
  0,27, penulis 0,04, dan L4 0,10. **Totalnya sekitar 4,4** sebelum L5.
- **L5 lalu memesan sekitar 0,70, jadi 5,1. Panggilan itu ditolak.** Ketiga uji
  (M3 dan dua pesanan engine) sama-sama butuh satu perbaikan lembar, jadi ini
  jalan normal, bukan jalan buruk.
- **Perkiraan batas atas sekitar dua kali biaya nyata.** Anthropic dicadangkan
  4,31 tetapi tercatat 2,18. Lembar bagian 1 dicadangkan 1,42 tetapi tercatat
  0,46. Pesanan mati karena cadangan yang pesimistis, bukan karena tagihan.
- **Aturan "boleh dua kali perbaikan" dan plafon USD 5 tidak bisa berlaku
  bersamaan.** Fable juga mengingatkan hitungan dagangnya. Harga jual sekitar
  USD 15. Membuang laporan yang sudah menelan USD 4,4 demi menghemat USD 0,7
  adalah pilihan yang salah.

## Temuan baru Fable (dicek ulang di kode)

| ID | Temuan | Cek saya | Besar perbaikan |
|---|---|---|---|
| F1 | Pemeriksaan bagian wajib menuntut "## Lampiran A" tanpa nomor (`recipe-report.ts:352-353`). Penulis menomori bagian, misalnya "## 8. Lampiran A", sehingga laporan ditahan. | **Benar, dan saya jalankan.** L6 lokal pada `m3-nirmala/hasil/laporan.md` memberi dua tanda "bagian wajib". Angka dan kutipan nol tanda. | Kecil (satu pola), tetapi pasti menahan |
| F2 | Contoh emas yang ditiru penulis memuat kata terlarang. | **Benar.** `contoh-emas.md` memuat "mutu" (baris 204, 400), "pada hari yang sama" (281), "di tangan Anda" (320), dan tabel "0 dari 3 / 0" (72-91) yang cocok dengan pola `\d+ / \d+`. Teksnya sama dengan yang dikirim engine. | Kecil (bersihkan contoh atau sesuaikan aturan) |
| F3 | Cek kutipan L4 dan L6 menganggap teks di antara dua kutipan pendek sebagai kutipan (`recipe-report.ts:224`). | **Benar.** Kalimat `"Rp700.000" untuk scaling dan "termahal"` menghasilkan "kutipan" ` untuk scaling dan `, yang tidak ada di lembar, sehingga ditahan. Untuk lembar sudah dibetulkan (`:263-265`). | Kecil |
| F4 | Lulus semua penjaga tidak berarti benar (M3: L6 nol tanda, pembaca kedua tiga kesalahan). | Benar (catatan M3). | Besar: mutu belum terukur di engine |
| F5 | L3 sampai L7 dan pengiriman belum pernah jalan di engine dengan data nyata. | Benar (data produksi: draf L3 belum pernah dibuat). | Besar |
| F6 | Jawaban Qwen yang terpotong tidak dikenali; dihitung "tidak terbaca" (`:680-684`). | Benar: `r.cut` tidak dipakai. | Kecil |
| F7 | Penolakan batas harian di dalam pemeriksaan Qwen ditelan. Pesanan berputar tiap menit sampai tenggat tanpa catatan galat (`:686-716`). | Benar: hanya `order_limit` yang diteruskan. | Kecil |
| F8 | Satu timeout Opus mengunci cadangan sekitar USD 1 lalu memesan lagi (`providers.ts:552-554`). | Benar di kode. Di dua pesanan belum terjadi (tidak ada cadangan tertahan). Lembar bagian 2 butuh 262 dari 270 detik. | Besar pada plafon 5; hilang dengan anggaran per tahap |
| F9 | Pesanan lanjutan menulis tanggal pesanan baru sebagai tanggal jawaban diambil (`report-steps.ts:695`). | Benar: `askedOn: indonesianDate(startedAt)` memakai pesanan baru. | Kecil |

Fable juga mengoreksi peta: **L4 memang bisa menahan.** Tiga kali gangguan
teknis Qwen di L4 tetap menahan laporan, walaupun tanda L4 hanya nasihat.
Koreksi ini sudah masuk ke peta.

## Tabel risiko

Besar berarti belum ada solusi andal, sehingga pendekatannya perlu diubah.
Kecil berarti cukup perbaikan terbatas, walaupun banyak yang tetap wajib
sebelum ada pelanggan. "Sepakat" berarti ketiganya memberi nilai yang sama.

| ID | Risiko | Pemeta | Astra | Fable | Keandalan solusi sekarang | Sepakat? |
|---|---|---|---|---|---|---|
| R1 | Hitungan "x dari y" ditulis model, tidak dicek kode | Besar | Besar | Besar | Sedang (Qwen menangkap, mahal) | **Ya** |
| R2 | Sumber kutipan tidak dicek kode | Besar | Besar | Kecil | Sedang | Tidak soal besarnya; **sepakat** bahwa kode harus mencocokkan kutipan dengan bukti yang disebut |
| R3 | Pola nama dibuat model, varian terlewat | Besar | Besar | Besar | Rendah (tambalan per varian) | **Ya** |
| R4 | Profil Google bisa milik klinik lain | Kecil | Kecil | Kecil | Tidak ada (di Nirmala profilnya benar) | **Ya** |
| R5 | Urutan dan peran dari urai GLM tidak dicek | Besar → Kecil | Besar | Kecil | Sedang | 2 lawan 1. Saya pindah ke Kecil: usul Fable (hitungan kode satu-satunya sumber "disebut", GLM hanya untuk kutipan) cukup |
| R6 | Veto Qwen di L6 tanpa perbaikan | Besar | Besar | Besar | Aman, tetapi tidak menghasilkan laporan, dan tetap bocor (F4) | **Ya** |
| R7 | Kode L6 menahan karena kosmetik (+F1, F2, F3) | Kecil per butir, **pasti menahan** | Kecil | Kecil per butir, Besar sebagai kelas | Rendah | **Ya** (perbaikan kecil, wajib sebelum uji berikutnya) |
| R8 | Lembar L1 terpotong langsung ditahan | Kecil | Kecil | Kecil | - | **Ya** |
| R9 | Suntingan L5 gagal dibuang diam-diam | Kecil | Kecil | Kecil | Rendah | **Ya** |
| R10 | Plafon USD 5 vs biaya nyata | Besar | Besar | Besar | Tidak ada untuk pelanggan | **Ya**. Soal seberapa pasti: data produksi mendukung Fable (jalan nyata ditolak di L5) |
| R11 | Panggilan gagal dicatat sebesar batas atas (+F8) | Kecil → Besar pada plafon 5 | Kecil | Besar pada plafon 5 | - | 2 lawan 1. Kecil kalau anggaran diputuskan per tahap |
| R12 | Batas 270 detik per panggilan | Besar, laten | Besar | Kecil | Sedang (lembar bagian 2: 262 dari 270 detik) | **Tidak**. Sepakat perbaikannya murah (pecah B2 sekali lagi); beda soal seberapa mendesak |
| R13 | 6 galat untuk seluruh umur pesanan | Kecil | Kecil | Kecil | - | **Ya** |
| R14 | Satu langkah per menit, tenggat 120 menit | Besar | Besar | Besar | Rendah (L1 selesai di menit ke-78) | **Ya** |
| R15 | Ditahan = gagal di mata pelanggan | Besar | Besar | Besar | Tidak ada (M4.4 belum) | **Ya** |
| R16 | Tidak ada PDF laporan klinik | Kecil | Kecil | Kecil | - | **Ya** |
| R17 | Wilayah salah = gagal | Kecil | Kecil | Kecil | - | **Ya** |
| R18 | Lanjutan membawa paket bukti lama | Besar | Besar | Kecil | Tidak ada | Sepakat soal perbaikannya (buang `brands`, `counts`, `recipe-evidence` saat menyalin); beda hanya soal label |
| R19 | Uji data nyata pertama di produksi (+F5) | Besar | Besar | Besar | Rendah (tes sintetis ada, data nyata tidak) | **Ya** |
| R20 | Satu klinik uji berulang | Kecil | Kecil | Kecil | - | **Ya** |
| R21 | Spec menyebut penjaga yang belum ada | Kecil untuk dibetulkan | Besar | Kecil | - | 2 lawan 1 |
| R22 | Arsitektur sering berganti | Kecil → Besar | Kecil | Besar | - | 2 lawan 1. Saya pindah: tiga arsitektur dalam seminggu, belum satu pun mengirim laporan |
| R23 | Jawaban gagal dihitung "tidak disebut" | Kecil | Besar | Kecil | Tidak ada | 2 lawan 1 (perbaikan kecil) |
| R24 | Lanjutan lulus tanpa pemeriksaan terbaca | Kecil | Besar | Kecil | Tidak ada | 2 lawan 1 (jalankan ulang putaran) |
| R25 | Batas uji minimal USD 1 | Kecil | Kecil | Kecil | - | **Ya** |
| R26 | Email ganda, tautan pertama mati | Kecil | Kecil | Kecil | Sedang | **Ya** |
| F1–F3 | Penahan pasti di L6 | Kecil, wajib | - | Kecil, wajib | Tidak ada | Fable dan pemeta (Astra belum melihat) |
| F4–F5 | Mutu dan paruh belakang belum terukur | Besar | (sejalan dengan R19) | Besar | - | **Ya** |
| F6, F7, F9 | Celah kecil di pemeriksa dan lanjutan | Kecil | - | Kecil | - | Fable dan pemeta |

**Sisa beda pendapat yang penting hanya satu: cara membuat fakta jadi milik
kode.**

- **Astra:** pakai slot Spec 030 sampai naskah akhir. Model menulis `{F12}`,
  kode mengisi angkanya.
- **Fable:** jangan slot penuh. Kode menambah tabel ke paket bukti, setiap "x
  dari y" harus cocok dengan sel tabel atau ditulis sebagai "pola + daftar
  bukti" yang dihitung kode, dan penulis menerima lembar yang angkanya sudah
  terisi.
- **Saya:** mulai dengan cara Fable (lebih murah, prosa tetap bebas), dan
  tambahkan satu hal: "x dari y" di naskah akhir dicek lagi ke tabel yang sama
  di L6. Slot penuh hanya kalau putar ulang menunjukkan penulis atau
  penyunting masih mengubah angka.

Perbedaan lain hanya soal label besar atau kecil, dan perbaikannya sama.

## Rekomendasi (yang disepakati ketiga agen ditandai ✔)

### (c) Dulu: gerbang uji tanpa biaya, sebelum uji berbayar berikutnya ✔

**Aturan kerja baru: tidak ada uji berbayar sebelum ketiga gerbang ini
lulus.** Ketiganya urut dari yang paling murah.

1. **Gerbang 1: putar ulang paruh belakang dari berkas M3 (USD 0, setengah
   hari).**
   - Jalankan `codeCheck`, `missingSections`, `placeOverview`, `withAppendix`,
     dan tampilan `ClinicReport` pada lembar, draf, dan laporan M3.
   - Jalankan juga daftar kata terlarang pada contoh emas.
   - Lulus bila laporan M3 lolos L6 tanpa tanda dan halamannya terbuka.
     **Hari ini gagal** (F1, sudah saya jalankan), dan akan gagal juga karena
     F2 bila penulis meniru contoh.
2. **Gerbang 2: putar ulang data NV-TG9QQZ dengan kode sekarang (USD 0).**
   - Ekspor lewat `scripts/clinic-replay/export.sh`.
   - Bangun ulang pola nama (dengan varian), hitungan, dan paket bukti.
   - Lulus bila "biaya scaling" menjadi 5 dari 5, dan pemeriksaan "x dari y"
     yang baru menangkap keempat kesalahan NV-924VFT tanpa Qwen.
   - Tambahkan uji fakta dari Astra: hilangkan satu jawaban (penyebut harus
     turun) dan tukar sumber dua kutipan (harus tertangkap kode).
3. **Gerbang 3: simulasi anggaran dan waktu (USD 0), lalu satu uji paruh
   belakang berbayar (sekitar USD 0,9).**
   - Telusuri jalan 0, 1, dan 2 perbaikan, satu timeout Qwen, satu timeout
     Opus, dan dua pesanan bersamaan, dengan ukuran dan lama nyata dari
     `40-data-produksi.md`.
   - Catat langkah pertama yang tidak muat dan total menit. Inilah hitungan
     biaya terburuk E5 yang dijanjikan Spec §9.
   - Lalu jalankan satu pesanan hanya dari lembar tersimpan (L3 sampai L7 dan
     email). Ini uji engine pertama untuk paruh belakang dan pengiriman.

Uji penuh dari awal baru layak sesudah ketiganya lulus. Setelah itu berlaku
empat aturan:

- satu perubahan per uji berbayar;
- hasil yang diharapkan ditulis sebelum uji;
- pakai pesanan baru, bukan lanjutan, kalau langkah data diubah;
- bergantian Orange dan Nirmala.

### (a) Penguatan solusi sekarang (kecil; semua sebelum Gerbang 3)

1. ✔ **Penahan pasti dibetulkan kode:**
   - F1: judul Lampiran boleh bernomor;
   - F3: pola kutipan disamakan dengan yang dipakai untuk lembar;
   - F2: contoh emas dibersihkan dari kata terlarang (atau aturannya
     diselaraskan);
   - R7: tanda pisah panjang diganti kode, dan judul Lampiran dipasang kode.
2. ✔ **Lanjutan menghitung ulang data turunan.** `brands`, `counts`, dan
   `recipe-evidence` tidak disalin (R18). Putaran yang tidak terbaca
   dijalankan ulang (R24). Tanggal jawaban diambil dari pesanan asal (F9).
3. **Celah pemeriksa:**
   - jawaban Qwen yang terpotong dikenali dan diulang (F6);
   - penolakan batas harian dicatat dan menghentikan pesanan dengan jelas
     (F7);
   - suntingan L5 yang gagal dicatat dan dikirim balik sekali (R9);
   - gangguan teknis di L4 tidak menahan, karena L4 hanya nasihat.
4. **Data:**
   - jawaban yang gagal tidak masuk penyebut dan ditulis "tidak terambil"
     (R23);
   - hitungan kode menjadi satu-satunya sumber "disebut"; urai GLM hanya untuk
     kutipan (R5);
   - profil Google dicocokkan dengan nama dan alamat (R4).
5. **Lembar bagian 2 dipecah sekali lagi.** Bagian itu butuh 262 dari 270
   detik (R12).
6. **Spec 031 diberi tabel "Spec lawan kode"** yang memuat apa saja yang
   belum dibangun (R21).

### (b) Perubahan pendekatan

1. ✔ **Angka dan hitungan menjadi milik kode.** Ini perubahan paling penting
   menurut ketiga agen.
   - Kode menambah tabel ke paket bukti: klinik × pertanyaan × sumber (teks,
     kartu, Ringkasan AI Google, peta), situs yang dikutip × pertanyaan, dan
     harga.
   - Setiap "x dari y" di lembar harus cocok dengan satu sel, atau ditulis
     sebagai "pola + daftar nomor bukti" yang dihitung ulang kode.
   - Kutipan harus ada di bukti yang disebut.
   - Hal yang sama dicek lagi pada naskah akhir.
   - Cerita, temuan, dan saran tetap ditulis bebas oleh Opus.
   - Ini menghapus sumber tanda L2 dan sebagian besar perbaikan Opus (sekitar
     USD 0,5–1,5 dan 5–10 menit per pesanan), sehingga biaya kembali punya
     ruang.
2. ✔ **Penjaga model menjadi triase, dengan jalan lepas ke Yasir.**
   - Yang tetap menahan: pemeriksaan fakta oleh kode dan pemeriksaan yang
     belum lengkap.
   - Tanda tafsiran dari Qwen mendapat satu perbaikan terarah: kalimatnya
     ditulis ulang sebagai dugaan, atau dihapus.
   - Tanda yang tersisa dikirim ke Yasir bersama laporannya, dengan tombol
     "Kirim ke pelanggan". Pelanggan menerima "laporan sedang kami periksa
     ulang", bukan "gagal".
   - Ini menyelesaikan M4.4 dan **harus ada sebelum pelanggan pertama**.
   - Batasi untuk 10 laporan pertama, lalu putuskan dari data berapa tanda
     yang benar. Alasannya, pada 30 November Yasir memutuskan tidak mau
     memeriksa laporan satu per satu (catatan Fable).
3. ✔ **Anggaran diputuskan sebelum L1, bukan di ujung.**
   - Saat baru sekitar USD 1,3 terpakai, kode menghitung apakah sisa jalan
     (dengan satu perbaikan dan satu pengulangan) muat, memakai biaya nyata
     terukur, bukan batas atas yang dua kali lipat.
   - Kalau tidak muat, L1 tidak dimulai.
   - Kalau muat, **pesanan tidak pernah dibunuh karena biaya sesudah L1.**
     Pesanan diselesaikan dan kelebihannya dicatat (tanda `overrun` sudah ada
     di buku biaya, `spend-ledger.ts:560-563`). Rem per panggilan tetap ada
     sebagai pengaman bencana, dengan batas yang jauh di atas.
   - Plafon USD 5 ditetapkan ulang sesudah Gerbang 3. Kalau biaya p90 tetap
     di atas 5 setelah (b)1, pilihannya menaikkan plafon atau mengurangi
     panggilan Opus. Jangan memangkas mutu sebelum angka itu ada.
4. **Penjadwal lebih padat untuk langkah pendek.** Langkah data yang pendek
   (halaman, jawaban, urai) boleh beberapa per putaran cron, supaya data tidak
   lagi 68 menit. Memindahkan panggilan panjang keluar dari batas 270 detik
   ditunda sampai putar ulang menunjukkan perlu. Astra dan Fable sepakat
   menunda.
5. **Bekukan arsitektur.** Jangan ada spec atau rancangan baru sampai engine
   mengirim satu laporan utuh lewat Gerbang 1–3. Tiga arsitektur dalam
   seminggu tanpa satu laporan terkirim adalah bagian dari masalah (R22).

### Yang saya sarankan tidak dilakukan

- Menambah lapisan pemeriksa model baru atau putaran perbaikan ketiga.
- Melanjutkan Nirmala dari NV-924VFT sebelum (a)2: paketnya masih memuat
  hitungan "0 dari 5" yang lama, dan tanggalnya akan salah.
- Uji penuh berbayar sebelum Gerbang 1 lulus. Uji itu hampir pasti tertahan di
  L6 karena F1.
- Membuka resep ke pelanggan v2.nuave.ai sebelum (b)2 dan (b)3 ada.

## Urutan kerja

1. **Hari ini:** Gerbang 1 dan (a)1. Hasilnya gratis dan pasti.
2. (a)2 sampai (a)5, lalu Gerbang 2 dan simulasi Gerbang 3.
3. (b)1, diuji lewat putar ulang Orange dan Nirmala.
4. Uji paruh belakang berbayar (sekitar USD 0,9), lalu (b)2 dan (b)3.
5. Satu uji penuh berbayar dengan pesanan baru. Sesudah itu baru M4.4
   (pesanan pelanggan).
