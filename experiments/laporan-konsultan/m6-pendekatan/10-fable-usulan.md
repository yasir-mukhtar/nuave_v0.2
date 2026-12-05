# Usulan Fable: pendekatan baru alur audit dan laporan klinik (5 Desember 2026)

Untuk: Yasir. Dari: Fable, peninjau independen. Saya tidak mengubah berkas lain, tidak memanggil
layanan berbayar, dan tidak menyentuh produksi.

## Ringkasan untuk Yasir

1. **Ubah janjinya dulu.** Bukan "45 menit, tanpa manusia", tetapi "laporan dikirim paling lambat
   besok, sudah diperiksa". Sebagian besar kerumitan dan kejutan lahir dari janji yang pertama.
2. **Model tidak lagi mengetik angka.** Di satu lembar temuan Nirmala ada 161 hitungan "x dari y"
   yang diketik model. Dalam rancangan ini model meminta hitungan, kode yang mengisi.
3. **Tidak ada lagi lingkaran periksa–perbaiki.** Satu pembaca membetulkan langsung, satu kali,
   lalu selesai. Pemeriksa model tidak bisa menahan laporan.
4. **Paruh laporan dijalankan dengan cara yang sudah dua kali berhasil** (jalur skrip Nirmala),
   bukan rantai 80 langkah yang belum pernah berhasil.
5. **Sepuluh laporan pertama Anda lepas sendiri dengan satu tombol.** Pelanggan tidak pernah
   menerima email "gagal" dari mesin.
6. Empat uji gratis sudah saya jalankan pada data Nirmala dan Orange tersimpan. Semuanya lulus
   (bagian 4).
7. Yang belum terbukti: apakah Opus tetap menulis lembar sebagus sekarang kalau ia harus meminta
   hitungan. Itu butuh satu uji berbayar kecil (sekitar USD 2–4) dengan izin Anda.

## 0. Yang saya baca dan jalankan

Brief, Spec 031, `m4/40-kesimpulan.md`, `41-kesimpulan-batch-nirmala.md`, `40-data-produksi.md`,
`m5-nirmala-selesai/README.md` dan `rantai-l3.py`, `m3-nirmala/pembaca-kedua-fable.md`,
`e5-orange/langkah.md`, kerangka contoh emas dan laporan Orange, kode `count.ts`,
`recipe-evidence.ts`, `recipe-report.ts`, `providers.ts`, `runner.ts`,
dan data mentah Nirmala (`.clinic-fixtures/b59e…d247/`) serta Orange (`849d…d841/`).

Tiga hal yang saya temukan sendiri dan belum saya lihat di brief:

- **Cek kutipan sekarang tidak mengecek sumber.** `sheetCodeCheck` (`recipe-report.ts:267-290`)
  mencari kutipan di gabungan seluruh paket, bukan di bukti bernomor yang disebut. Kutipan dari
  situs yang ditulis sebagai kalimat ChatGPT akan lolos.
- **Setengah dari kesalahan yang ditemukan pembaca kedua adalah klaim "tidak ada".** Dari enam
  kesalahan isi (tiga di M3, tiga di M5), tiga berbentuk "kami tidak tahu", "tidak menemukan",
  atau "terpotong", padahal datanya ada di simpanan kita. Jenis ini belum punya penjaga apa pun.
- **Jalur yang berhasil dan engine adalah dua program berbeda.** Laporan Nirmala selesai lewat
  skrip Python dengan batas 20 menit per panggilan (`rantai-l3.py`, `timeout=1200`). Engine
  adalah kode lain dengan batas 270 detik (`providers.ts:99`) dan satu langkah per menit. Jadi
  keberhasilan skrip tidak membuktikan apa pun tentang engine.

## 1. Pendekatan yang saya pilih

**"Berkas kasus beku, buku fakta, satu pembaca, janji besok."** Pesanan dibagi dua paruh yang
dipisahkan satu berkas. Paruh pertama mengumpulkan data (bagian ini sudah andal: 180 dari 180
jawaban) dan menutupnya menjadi **berkas kasus** yang tidak berubah lagi. Dari berkas itu, kode
menyusun **buku fakta**: semua hitungan, siapa mengutip apa, dan apa yang gagal diambil. Paruh
kedua adalah satu pekerjaan yang berjalan sampai selesai, tanpa tenggat per menit: Opus menulis
lembar temuan tetapi **meminta** setiap hitungan dan kutipan dari kode, GLM menulis laporan, satu
pembaca membetulkan langsung satu kali, lalu kode mencocokkan setiap angka dan kutipan di naskah
akhir dengan buku fakta. Hasilnya masuk antrean lepas. Sepuluh laporan pertama Anda lepas dengan
satu tombol; sesudah itu lepas otomatis bila cek kode lulus. Pelanggan dijanjikan laporan paling
lambat hari berikutnya.

Alternatif yang saya tolak:

| Alternatif | Mengapa ditolak |
|---|---|
| **A. Tambal engine sekarang, jalankan lima rekomendasi apa adanya.** | Janji 45 menit tanpa manusia tetap, rantai 80 langkah tetap satu-satunya jalan kirim, dan tanda model tetap di tengah jalur. Tambalan terakhir (PR #250, hemat biaya) justru menciptakan tanda palsu (`41-kesimpulan-batch-nirmala.md`). Rekomendasinya benar, tetapi kerangkanya tidak berubah. |
| **B. Slot fakta penuh sampai naskah akhir (usul Astra).** | Saya ambil separuhnya: di lembar temuan, angka memang harus diisi kode. Untuk naskah akhir saya tolak dulu: 55% kalimat laporan Orange sama persis dengan lembar (`e5-orange/langkah.md`), dan di M3 serta M5 penulis tidak mengubah angka (cek kode L4 dan L6 nol tanda angka). Cukup dicocokkan kode. Pindah ke slot penuh hanya kalau putar ulang menunjukkan penulis mengubah angka. |
| **C. Radikal: tanpa model untuk analisis, laporan dari templat dan aturan.** | Paling andal dan paling murah, tetapi sudah dicoba (Spec 030) dan Anda memilih gaya konsultan E5. Mutu E5 datang dari penyelidik (`langkah.md`), bukan dari penulis. Yang saya ambil dari sini: bagian tabel dan Lampiran dibuat kode sepenuhnya. |
| **D. Radikal: setiap laporan dikerjakan satu sesi agen dengan alat, seperti E5 Orange, lalu dilepas manusia.** | Ini cara yang menghasilkan satu-satunya laporan yang Anda sukai. Saya tolak sebagai jalur utama karena biaya dan lamanya belum pernah diukur dan hasilnya tidak sama dari sesi ke sesi. Saya pakai sebagai **jalur bengkel** untuk laporan yang tertahan, persis seperti M5. |
| **E. Radikal: pindah seluruh engine ke infrastruktur antrean baru sekarang.** | Tidak ada satu pun dari tiga pesanan gagal karena infrastruktur; ketiganya berhenti di L2 karena pendekatan. Pindah sekarang berarti arsitektur keempat tanpa bukti. Lihat bagian 5 untuk kapan ini perlu. |

## 2. Rancangan yang bisa dibangun

### Janji ke pelanggan

"Laporan Anda kami kirim lewat email paling lambat besok pukul 17.00." Mesin sendiri butuh
sekitar dua jam. Sisa waktunya adalah ruang untuk mengulang, untuk jalur bengkel, dan untuk
tombol lepas Anda. Email dari mesin hanya dua: "pesanan diterima" dan "laporan siap". Email
"belum bisa diselesaikan" hanya dikirim manusia, bersama pengembalian uang.

### Alur, pelaku, dan aturan

| Langkah | Pelaku | Disimpan | Menahan atau hanya menyarankan | Biaya (USD) | Waktu |
|---|---|---|---|---|---|
| 1. Pesanan dan penjaga wilayah | kode, pelanggan | isian | Menahan: tidak ada cabang di wilayah (pelanggan memilih ulang) | 0 | menit |
| 2. Kumpul data: situs, 90+90 jawaban, profil, halaman pesaing | kode + DataForSEO, Firecrawl | semua jawaban mentah | Menahan: lebih dari 10% jawaban gagal. Mesin mengulang sendiri sampai 6 jam, lalu memberi tahu Anda | 0,74 terukur + Firecrawl (belum saya temukan angkanya) | 68 menit terukur |
| 3. Tabel nama | kode menjaring, model menggolongkan, kode menghitung | daftar bentuk nama dan golongannya | Tidak menahan. Daftarnya dicetak di Lampiran A | sekitar 0,06 | 1 menit |
| 4. **Berkas kasus dibekukan** | kode | satu berkas, diberi sidik | Gerbang anggaran satu-satunya ada di sini | 0 | detik |
| 5. Buku fakta | kode | tabel dengan nomor baris dan nomor bukti | Tidak menahan | 0 | detik |
| 6. Lembar temuan dengan permintaan hitungan | Opus | lembar mentah dan lembar terisi | Permintaan yang tidak bisa dijawab kode: dikembalikan sekali; kalau masih gagal, kalimatnya dibuang kode dan dicatat | 2,12 terukur | 8 menit terukur |
| 7. Laporan | GLM | draf | Tidak menahan | 0,03 terukur (M5) | 2 menit terukur |
| 8. Satu pembaca membetulkan | Opus | pasangan ganti teks dan catatan | Hanya menyarankan. Pasangan yang merusak cek langkah 9 dibatalkan kode | 0,5–1,0 (M5: 0,52 untuk penyunting) | 2–5 menit |
| 9. Cek keras naskah akhir | kode | daftar selisih | **Satu-satunya penahan mutu.** Gagal berarti masuk antrean Anda dengan selisihnya, bukan email gagal | 0 | detik |
| 10. Rakit: lampiran, gambar, PDF | kode | PDF | Menahan: PDF tidak terbuka | 0 | 1–2 menit |
| 11. Antrean lepas | Anda (10 pertama), lalu otomatis | siapa melepas, kapan | Tombol "Kirim" dan "Ke bengkel" | 0 | — |
| 12. Email laporan | kode | bukti kirim | — | 0 | detik |

Perkiraan total sekitar **USD 3,5–4,5**. Ini perkiraan dari angka terukur, bukan janji. Yang
hilang dari biaya sekarang: pemeriksa Qwen di L2, L4, L6 (0,39 + 0,10 + 0,07), perbaikan Opus
(0,45–1,51 per putaran), dan cek ulang (0,20–0,27). Urai GLM (0,39) saya pertahankan hanya
sebagai bahan bacaan penyelidik, bukan sumber angka.

### Rincian yang menentukan

**Tabel nama (langkah 3).** Kode membuang tautan, alamat situs, dan daftar sumber dari teks
jawaban. Lalu kode menjaring semua tulisan yang memuat kata khas nama klinik (misalnya
"nirmala") beserta kata di sekitarnya. Hasilnya daftar pendek bentuk nama. Model menggolongkan
tiap bentuk satu kali: klinik ini, klinik lain, atau bukan nama. Sesudah itu semua hitungan
memakai daftar itu. Daftar dicetak di laporan: "Kami menghitung tulisan berikut sebagai klinik
Anda: …". Dengan begitu aturan hitung terlihat oleh pembaca dan bisa dibantah.

**Lima permintaan yang boleh ditulis penyelidik (langkah 6).** Penyelidik tidak boleh mengetik
"x dari y". Ia menulis permintaan, kode mengisi angka dan daftar nomor buktinya:

1. `sebut`: klinik X disebut, di pertanyaan mana, di teks, kartu, Ringkasan AI Google, atau peta;
2. `kutip-situs`: situs atau halaman X dikutip di pertanyaan mana;
3. `pertama`: klinik X di urutan pertama di pertanyaan mana;
4. `frasa`: tulisan persis "…" ada di jawaban pertanyaan mana (untuk harga, jam, nama cicilan);
5. `tidak-ada`: tulisan "…" tidak ada di seluruh halaman dan jawaban tersimpan. Kode mencari di
   berkas kasus utuh, bukan di ringkasan. Kalau ternyata ada, kode mengembalikan tempatnya dan
   kalimat "kami tidak tahu" tidak boleh ditulis.

Kutipan ditulis sebagai nomor bukti dan teksnya. Kode memastikan teks itu ada **di bukti bernomor
itu**, lalu kode sendiri yang menulis keterangannya ("ChatGPT, pertanyaan …" atau "situs Anda,
halaman …"). Jadi salah sumber tidak bisa terjadi.

**Kegagalan kita bukan pekerjaan pelanggan.** Setiap data punya status di buku fakta: terambil
atau gagal diambil. "Gagal diambil" hanya boleh muncul sebagai kalimat baku di bagian batasan,
dan tidak boleh menjadi dasar saran (kesalahan 3 di M3: "klaim profil Google Anda" padahal
pencarian kita yang gagal).

**Satu pembaca, satu putaran (langkah 8).** Pembaca menerima laporan, lembar terisi, dan buku
fakta. Ia mencari hal yang tidak bisa dicek kode: generalisasi, dugaan yang ditulis sebagai
fakta, saran yang tidak masuk akal, jawaban atas keputusan pemilik. Ia mengeluarkan pasangan
ganti teks, bukan tanda. Kode menerapkannya. Tidak ada putaran kedua, jadi langkah ini selalu
selesai. Catatan pembaca ikut ke antrean lepas sebagai bahan baca Anda.

**Cek keras (langkah 9).** Setiap "x dari y" dan setiap kutipan panjang di naskah akhir harus
sama dengan satu baris buku fakta. Hal kosmetik (judul lampiran bernomor, tanda pisah, kata
terlarang yang punya pengganti baku) dibetulkan kode, tidak pernah menahan.

**Anggaran.** Satu gerbang, di langkah 4, memakai biaya terukur ditambah satu pengulangan.
Sesudah itu pesanan tidak pernah dihentikan karena biaya. Rem bencana tetap ada di tingkat
harian, misalnya USD 15 per pesanan.

**Cara menjalankan paruh kedua.** Langkah 5 sampai 10 adalah satu fungsi: masukannya berkas
kasus, keluarannya laporan. Fungsi yang sama dipakai untuk pesanan nyata dan untuk putar ulang
gratis dengan jawaban model yang direkam. Untuk sepuluh laporan pertama, fungsi itu dijalankan
sebagai satu pekerjaan skrip di luar penjadwal per menit, seperti M3 dan M5. Engine tetap
menerima pesanan, mengumpulkan data, menyimpan laporan, dan mengirim email. Kode TypeScript yang
sudah ada dipakai ulang (`placeOverview`, `withAppendix`, `appendixB`, `codeCheck`, katalog fakta
Spec 030 di `facts.ts`). Skrip Python dipensiunkan supaya tidak ada dua program untuk satu resep.

## 3. Kelas masalah di brief: mana yang hilang, mana yang tersisa

| Kelas | Hilang karena | Yang tersisa |
|---|---|---|
| 1. Fakta ditulis model | Lima permintaan: angka dan keterangan sumber selalu berasal dari kode | Permintaan benar untuk kalimat yang keliru (misalnya frasa "Rp12.000.000" ada di jawaban, tetapi untuk klinik lain). Ini tugas pembaca dan sampel |
| 2. Hitungan kode salah | Teks dibersihkan dari tautan; tabel nama menjaring semua bentuk; daftarnya dicetak di laporan | Bentuk nama tanpa kata khas (singkatan, nama dokter). Penggolongan model bisa keliru, tetapi terlihat di Lampiran A |
| 3. Penjaga model menahan dan tetap bocor | Tidak ada pemeriksa model di jalur tahan. Penahan hanya kode. Mesin tidak mengirim email gagal | Bocor makna (dugaan sebagai fakta) tetap mungkin. Ditekan oleh pembaca, tombol lepas untuk 10 pertama, lalu sampel 1 dari 10 |
| 4. Lingkaran tidak menyatu | Lingkarannya dihapus. Satu putaran pembetulan, pasangan yang merusak dibatalkan | Tidak ada |
| 5. Biaya dan waktu di batas | Janji besok; satu gerbang anggaran; tanpa putaran perbaikan; paruh kedua tanpa batas 270 detik dan tanpa satu langkah per menit | Biaya nyata p90 belum diketahui sampai lima pesanan jalan |
| 6. Paruh belakang belum pernah jalan | Paruh belakang adalah fungsi yang diputar ulang dari berkas kasus tersimpan sebelum uji berbayar | Email dan halaman laporan di produksi tetap perlu satu uji nyata |
| 7. Cara kerja | Satu program untuk uji dan produksi; semua yang berbayar terjadi sebelum berkas dibekukan dan tidak pernah diulang; kegagalan di belakang tidak membuang data | Disiplin: hasil yang diharapkan ditulis sebelum uji |
| 8. Skala | Janji besok mengubah "1.000 bersamaan" menjadi "1.000 dalam sehari"; pesanan saling bebas | Batas penyedia dan penjadwal belum diukur (bagian 5) |

## 4. Uji termurah

### Sudah saya jalankan hari ini (gratis, data tersimpan, skrip kecil di luar repo)

Ukuran lulus saya tetapkan sebelum menjalankan, dari angka yang sudah dicek tangan di
`m5-nirmala-selesai/README.md` dan `e5-orange/langkah.md`. Catatan jujur: hanya dua klinik, dan
saya sendiri yang menulis ukuran dan skripnya.

| Uji | Ukuran lulus | Hasil |
|---|---|---|
| **U1. Tabel nama.** Buang tautan dan alamat situs, jaring semua tulisan berisi "nirmala" di 70 jawaban ChatGPT tanpa nama | "Nirmala Dental" 7 dari 70 (bukan 9); semua bentuk nama 15 dari 70; P2 3 dari 5; T3 1 dari 5 | **Lulus pada percobaan pertama.** Pola lama pada teks mentah: 9. Sesudah dibersihkan: 7. Semua bentuk: 15 ("nirmala dental" 7, "klinik gigi nirmala depok" 4, "klinik gigi nirmala" 4). P2 3 dari 5, T3 1 dari 5. Dua jawaban yang berubah: P2-5 dan T3-3 |
| **U1b. Tabel nama pada Orange**, aturan yang sama dengan kata "orange" | "promo scaling" 2 dari 5 (engine dulu 3), total 18 dari 70 | **Lulus.** L2 2 dari 5, total 18 dari 70, enam bentuk nama terjaring |
| **U2. Siapa mengutip apa, tanpa model.** Hitung dari daftar sumber tiap jawaban | CariBisnis 5 dari 5 di N1 dan Damessa 5 dari 5 di P2, yaitu dua tanda palsu Qwen yang menahan NV-P93ZQN | **Lulus.** Keduanya 5 dari 5, dihitung dalam 0,03 detik |
| **U3. Klaim "tidak ada".** Cari "Rp12.000.000" dekat "Nirmala" di semua halaman tersimpan | Kode menemukan artikel Espos, yang oleh lembar disebut "terpotong sebelum bagian yang mungkin menyebut Nirmala" | **Lulus.** Halaman Espos tersimpan memuat "Klinik Gigi Nirmala Mulai dari Rp12.000.000" |

Saya juga menggolongkan 161 hitungan "x dari y" di lembar tertahan. Ini perkiraan kasar dengan
kata kunci dan dibaca mata: 83 adalah sel tabel per pertanyaan, sekitar 65 adalah penyebutan,
situs dikutip, urutan pertama, kartu, atau peta, sekitar 10 adalah isi jawaban (harga, jam,
peringatan), dan 3 adalah rating. Artinya lebih dari 90% bisa dijawab empat permintaan pertama.
Lembar itu sendiri masih memuat "9 dari 70" dan "17 dari 70", yang seharusnya 7 dan 15.

### Uji berikutnya, urut dari yang termurah

| Uji | Biaya | Ukuran lulus, ditetapkan sekarang |
|---|---|---|
| **U4. Buku fakta melawan lembar tersimpan** (Nirmala `r-held`, Orange `e5-orange/lembar-temuan.md`). Setiap "x dari y" di lembar dipetakan ke satu permintaan dan dihitung kode | 0 | (a) minimal 90% hitungan terpetakan; (b) kode menandai "9 dari 70", "17 dari 70", dan kesalahan M3 "satu jawaban memakai Rp269.000" (seharusnya dua); (c) nol tanda pada dua kalimat yang ditandai palsu oleh Qwen; (d) semua sel tabel 18 pertanyaan Orange sama dengan lembar E5 versi 2 |
| **U5. Paruh belakang sebagai satu fungsi**, dengan jawaban model direkam dari M5 (draf, 31 pasangan suntingan) | 0 | Dari lembar tersimpan sampai PDF dan halaman laporan terbuka, tanpa campur tangan; cek keras nol selisih pada `m5-nirmala-selesai/hasil/laporan.md`; tiga kesalahan M5 dan tiga kesalahan M3 tertangkap bila dimasukkan lagi dengan sengaja |
| **U6. Simulasi biaya dan waktu** jalur baru dengan ukuran terukur | 0 | Jalur normal dan jalur dengan satu pengulangan per tahap di bawah USD 5 dan di bawah 3 jam |
| **U7. Lembar dengan permintaan hitungan**, Opus sungguhan, data tersimpan Nirmala dan Orange | sekitar 2 per klinik, **perlu izin Anda** | (a) nol "x dari y" yang diketik model; (b) minimal 95% permintaan terjawab kode pada kiriman pertama; (c) pembaca kedua menilai lembar tidak lebih dangkal daripada lembar sekarang; (d) nol kesalahan hitung dan sumber |

U7 adalah satu-satunya taruhan nyata rancangan ini. Kalau (c) gagal, mundur ke cara yang lebih
ringan: penyelidik menulis bebas, kode mencocokkan setiap hitungan ke buku fakta dan **mengganti
angkanya sendiri** bila berbeda, tanpa mengembalikan ke model.

Baru sesudah U4 sampai U7 lulus: satu pesanan nyata ujung ke ujung, lalu sepuluh.

## 5. Seribu pesanan bersamaan

Jawaban jujur: **hari ini tidak sanggup, dan untuk sekarang itu tidak penting.**

- **Penjadwal sekarang.** Paling banyak dua pesanan dilayani per menit (`runner.ts:494`), satu
  langkah tiap pesanan. Satu pesanan sekitar 80 langkah. Seribu pesanan berarti 80.000 langkah,
  atau kira-kira 28 hari. Ini batas yang paling keras.
- **Dengan janji besok**, yang dibutuhkan adalah seribu laporan dalam 24 jam, bukan seribu
  bersamaan. Pesanan tidak saling bergantung, jadi cukup antrean dengan puluhan pekerja sejajar
  dan pembatas kecepatan per penyedia. Di Cloudflare, alatnya Queues atau Workflows. Itu
  pekerjaan terpisah, kira-kira satu sampai dua minggu, dan layak dikerjakan saat pesanan sudah
  puluhan per hari.
- **Penyedia.** DataForSEO: 180.000 panggilan. Firecrawl: sekitar 90.000 halaman, sedangkan paket
  sekarang 2 sekaligus; paket harus naik atau halaman situs dibaca dengan pengambilan langsung.
  Opus: tiga sampai empat panggilan besar per pesanan dengan paket bukti 156 ribu karakter.
  **Batas per menit akun kita di ketiga penyedia tidak saya ketahui dan harus ditanyakan atau
  diukur.** Saya tidak mau menebak angkanya.
- **Uang.** Seribu pesanan kira-kira USD 3.500–4.500 biaya terhadap sekitar USD 15.000
  pendapatan. Batas harian dan saldo penyedia harus dinaikkan dulu.
- **Manusia.** Tombol lepas tidak bisa dipakai untuk seribu laporan. Karena itu ia hanya untuk
  sepuluh pertama, lalu sampel.

Yang penting sekarang: belum ada satu pun klinik yang membayar. Skala yang perlu dibuktikan
adalah 1, lalu 10, lalu 50. Rancangan ini tidak menutup jalan ke 1.000, karena berkas kasus dan
fungsi paruh kedua bisa dipindah ke antrean tanpa mengubah resep.

## 6. Di mana saya berbeda dari lima rekomendasi

1. **Uji gratis sebelum berbayar: setuju, tetapi belum cukup.** Putar ulang hanya bermakna kalau
   memakai program yang sama dengan produksi. Sekarang jalur yang lulus (skrip Python) dan engine
   berbeda. Syarat tambahan: satu fungsi, satu program.
2. **Hitungan milik kode: setuju, dan saya melangkah lebih jauh daripada posisi Fable
   sebelumnya.** "Model menulis, kode mencocokkan" masih menghasilkan tanda dan butuh
   perbaikan. Dengan 161 hitungan per lembar, model sebaiknya tidak mengetik angka sama sekali
   di lembar. Di sini saya lebih dekat ke Astra, kecuali untuk naskah akhir. Saya menambah dua
   hal yang belum ada: klaim "tidak ada" dan keterangan sumber kutipan juga milik kode. Dan
   "milik kode" saja tidak cukup, karena kode pun pernah salah hitung; aturan hitungnya harus
   tercetak di laporan.
3. **Pemeriksa model hanya menyarankan: setuju sebagian.** Saya usul lebih keras: buang
   pemeriksa Qwen dan putaran perbaikan dari jalur, ganti dengan satu pembaca yang membetulkan.
   Tanda yang masuk antrean manusia tetap membebani Anda, padahal 30 November Anda memutuskan
   tidak mau memeriksa satu per satu. Pasangan ganti teks tidak membebani.
4. **Anggaran sebelum L1: setuju.** Gerbangnya saya geser ke saat berkas kasus dibekukan.
5. **Bekukan arsitektur sampai satu laporan terkirim lewat engine: tidak setuju pada rumusannya.**
   Membekukan rantai 80 langkah yang belum pernah mengirim berarti membekukan hal yang salah.
   Yang perlu dibekukan adalah resep (lembar, penulis, pembaca), set uji, dan janji ke pelanggan.
   Cara menjalankannya dipilih yang sudah terbukti. Saya sadar ini bisa terdengar seperti
   arsitektur keempat. Bedanya: tidak ada langkah model baru, dan paruh kedua memakai jalur yang
   sudah dua kali menghasilkan laporan.

Soal janji waktu, tidak ada di lima rekomendasi, dan menurut saya ini akar yang paling dalam.
Target "di bawah 45 menit, tanpa campur tangan manusia" (Spec 031 §1) melahirkan tenggat, cadangan
biaya yang pesimistis, dan aturan "tahan berarti gagal". Angka terukur sudah 78 menit sebelum
laporan mulai ditulis. Pemilik klinik yang membayar Rp249.000 untuk bahan keputusan hampir pasti
lebih peduli laporannya benar daripada tiba dalam sejam. Itu dugaan saya, belum diuji ke klinik.

## 7. Yang belum saya ketahui

- Apakah mutu lembar Opus bertahan dengan permintaan hitungan (U7).
- Biaya Firecrawl per pesanan dan batas kecepatan akun di tiap penyedia.
- Apakah pemilik klinik menerima janji "besok". Ini keputusan Anda, dan murah untuk ditanyakan ke
  lima klinik pertama.
- U2 dan U3 baru pada Nirmala, U1 pada Nirmala dan Orange. Damessa belum.
