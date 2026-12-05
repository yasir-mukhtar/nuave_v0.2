# Pendekatan baru: laporan klinik yang benar, berulang kali, tanpa kejutan

Dari sesi M6 (5 Desember 2026). Disusun Opus dari uji gratis (`20-uji-gratis.md`)
dan dua usulan independen: Fable (`10-fable-usulan.md`) dan Astra
(`11-astra-usulan.md`). Status: **disetujui Yasir 5 Desember 2026 (malam)**, dengan dua perubahan: janji
waktu ke pelanggan keluar dari cakupan (urusan pemasaran nanti), dan uji berbayar
penanda dijalankan lewat alur baru di website. Lihat `40-ringkasan-yasir.md`.

## 1. Pendekatan yang dipilih

**"Kode memegang fakta, model menulis cerita dengan rujukan, manusia melepas, janji besok."**

1. **Janji ke pelanggan berubah:** "laporan dikirim paling lambat besok, sudah
   diperiksa", bukan "45 menit tanpa manusia". Tenggat 120 menit, batas biaya yang
   membunuh pesanan di tengah, dan email "gagal" semuanya lahir dari janji lama.
2. **Data dibekukan menjadi satu berkas kasus.** Bagian data sudah andal (180 dari 180
   jawaban). Setelah dibekukan, tidak ada lagi panggilan data, dan berkas ini bisa
   diputar ulang gratis selamanya.
3. **Kode menghitung semua fakta ke satu buku fakta**, dengan satu pembersih teks dan
   satu definisi "disebut" yang ditulis sekali. Tabel per pertanyaan, tabel merek,
   daftar situs, dan lampiran dicetak kode langsung, tidak pernah diketik model.
4. **Model tidak pernah mengetik angka.** Opus menulis temuan dan saran, tetapi setiap
   hitungan ditulis sebagai rujukan (`{{chatgpt.P2.sendiri}}`), setiap kutipan
   sebagai nomor bukti dan teksnya, dan setiap klaim "tidak ada" sebagai permintaan
   pencarian. Kode mengisi angka, memastikan kutipan ada **di bukti yang disebut**,
   menulis sendiri sumbernya ("ChatGPT, pertanyaan …"), dan mencari ke data utuh
   sebelum membolehkan "tidak ada". Rujukan terbawa sampai naskah akhir dan baru
   diisi saat laporan dirakit.
5. **Tidak ada pemeriksa model yang menahan, dan tidak ada lingkaran perbaikan.**
   Satu pembaca (Opus) membetulkan langsung sekali lewat pasangan ganti teks.
   Penahan otomatis hanya cek kode; makna dan perbandingan antar-angka ("juga",
   "sama persis") dijaga pembaca dan Yasir. Hal kosmetik dibetulkan kode.
6. **Manusia melepas.** Sepuluh laporan pertama masuk antrean Yasir dengan kartu
   tinjauan singkat (jawaban atas keputusan pemilik, saran utama, dan bukti di
   baliknya; menit kerja Yasir dicatat) dan dua tombol:
   "Kirim" dan "Ke bengkel" (diselesaikan agen seperti M5). Sesudah itu lepas otomatis
   bila cek kode lulus, dengan sampel 1 dari 10 dibaca. Mesin tidak pernah mengirim
   email "gagal" ke pelanggan.
7. **Kapasitas diterima, bukan dipaksakan.** Website hanya menerima pesanan sebanyak
   slot pemeriksaan yang tersedia, dan anggaran pesanan disisihkan saat pesanan
   diterima (usul Astra). Pesanan yang sudah diterima selalu dituntaskan.
8. **Satu program.** Paruh laporan adalah satu fungsi TypeScript: masukannya berkas
   kasus, keluarannya laporan. Fungsi yang sama dipakai untuk pesanan nyata dan untuk
   putar ulang gratis dengan jawaban model yang direkam. Skrip Python M3/M5 pensiun.

### Alternatif yang ditolak

| Alternatif | Alasan ditolak |
|---|---|
| Tambal engine sekarang (lima rekomendasi lama di kerangka lama) | Janji, rantai 80 langkah, dan pemeriksa model tetap. Tambalan hemat biaya PR #250 justru menciptakan tanda palsu. |
| Model menulis bebas, kode mencocokkan sesudahnya | Diuji: 82% angka di lembar tidak bisa dipetakan otomatis (`20-uji-gratis.md`, Uji 2). Pemeriksa model gagal dari sisi lain. |
| Laporan dari templat dan aturan saja (tanpa model) | Paling murah dan andal, tetapi sudah dicoba di Spec 030; Yasir memilih gaya konsultan E5. Tabel dan lampiran tetap diambil dari ide ini. |
| Satu sesi agen per laporan, seperti E5 Orange | Menghasilkan satu-satunya laporan yang disukai, tetapi biaya dan lamanya tidak terukur dan hasilnya berbeda tiap sesi. Dipakai sebagai jalur bengkel. |
| Pindah ke infrastruktur antrean baru sekarang | Tidak satu pun pesanan gagal karena infrastruktur. Dikerjakan saat pesanan sudah puluhan per hari (bagian 5). |

## 2. Definisi yang bisa dibangun

### Alur

| # | Langkah | Pelaku | Disimpan | Menahan? | Biaya USD | Waktu |
|---|---|---|---|---|---|---|
| 1 | Pesanan, penjaga wilayah | kode, pelanggan | isian | ya: wilayah tanpa cabang (pelanggan memilih ulang) | 0 | menit |
| 2 | Data: situs, 18×5 ChatGPT, 18×5 Google, profil, halaman | kode + DataForSEO, Firecrawl | jawaban mentah | ya: >10% jawaban gagal sesudah diulang 6 jam → antrean Yasir | 0,74 + Firecrawl | ±70 menit |
| 3 | Bentuk nama | kode menjaring, model menggolongkan sekali, kode menghitung | daftar bentuk nama | tidak; daftar dicetak di Lampiran A | ±0,06 | 1 menit |
| 4 | **Bekukan berkas kasus + cek anggaran** | kode | berkas bersidik | ya: jatah yang disisihkan saat pesanan diterima tidak cukup untuk sisa jalan → antrean Yasir | 0 | detik |
| 5 | Buku fakta | kode | kamus fakta, tabel | tidak | 0 | detik |
| 6 | Lembar temuan dengan rujukan | Opus | lembar mentah + terisi | rujukan yang tidak dikenal: kembali sekali, lalu kalimatnya dibuang dan dicatat | ±2,1 | ±10 menit |
| 7 | Naskah laporan dengan rujukan | GLM atau Opus (diputuskan di U7) | draf | tidak | 0,03–0,3 | 2–5 menit |
| 8 | Satu pembaca membetulkan | Opus | pasangan ganti teks | tidak; pasangan yang merusak cek dibatalkan kode | 0,5–1,0 | 2–5 menit |
| 9 | Rakit: isi rujukan, tabel, lampiran, gambar, PDF | kode | laporan, PDF | ya: rujukan tak dikenal, kutipan tak ditemukan, kata mutlak bertentangan dengan rujukan, PDF rusak, atau kalimat dibuang di langkah 6 yang menjadi dasar saran utama → antrean Yasir ("Ke bengkel") | 0 | 1–2 menit |
| 10 | Antrean lepas | Yasir (10 pertama), lalu otomatis + sampel | siapa, kapan | — | 0 | sampai besok |
| 11 | Email laporan | kode | bukti kirim | — | 0 | detik |

Perkiraan biaya: **USD 3,5–4,5** dari angka terukur (hilang: Qwen L2/L4/L6, putaran
perbaikan Opus, cek ulang). Ini perkiraan; p90 diukur di 10 pesanan pertama.

### Aturan tetap

- **"Disebut"** (keputusan produk, ditulis sekali): nama klinik di teks jawaban sesudah
  tautan dan alamat situs dibuang, semua bentuk nama yang digolongkan "klinik ini".
  Kartu peta dan label tautan dihitung terpisah, tidak masuk angka utama. Cabang lain
  dari jaringan yang sama dihitung terpisah. (Uji Orange menunjukkan laporan emas pun
  tidak konsisten di dua titik ini.)
- **Kata mutlak** ("sekali pun", "selalu", "tidak pernah") wajib bersandar pada rujukan
  bernilai 0 atau penuh. Dicek kode saat rakit (`render.py`). "Hanya" tidak termasuk,
  karena "hanya 1 dari 5" sah.
- **Penyebut nol tidak pernah dicetak.** "0 dari 0" (Ringkasan AI tidak muncul) ditulis
  "tidak muncul" oleh kode dan tidak boleh menopang kata apa pun.
- **Angka yang bukan hitungan** (harga, rating, jam buka, jumlah ulasan) masuk lewat
  jalur kutipan: nomor bukti + teks persis, dicek kode di bukti itu. Angka yang
  diketik di luar rujukan dan kutipan, termasuk yang ditulis dengan kata ("tiga dari
  lima"), menahan.
- **Bentuk nama** (langkah 3) adalah titik paling menentukan: salah golong menggeser
  semua angka utama secara konsisten dan tidak tertangkap cek apa pun. Karena itu kartu
  tinjauan memuat daftar bentuk nama dan angka utama dengan dan tanpa varian, dan
  pesanan masuk antrean bila varian mengubah angka utama (syarat Fable).
- **Penulis dan pembaca melihat kunci beserta nilainya**, supaya kata seperti "sebagian
  besar" dipilih sambil melihat angka.
- **Data gagal diambil** hanya muncul sebagai kalimat baku di bagian batasan, tidak boleh
  menjadi dasar saran.
- **Biaya:** sesudah gerbang langkah 4, pesanan tidak pernah dihentikan karena biaya. Rem
  bencana per pesanan USD 15 dan rem harian tetap.
- **Setiap perubahan resep** dijalankan dulu di putar ulang tiga berkas kasus (Nirmala,
  Orange, satu klinik baru) dengan jawaban model terekam. Angka acuan yang sudah dicek
  manusia harus tetap sama.

### Beda pendapat yang diputuskan

| Soal | Fable | Astra | Diputuskan | Alasan |
|---|---|---|---|---|
| Rujukan sampai naskah akhir? | Tidak; lembar saja, naskah akhir dicocokkan kode | Ya, angka selalu membawa pertanyaan dan sumbernya | **Ya** | Uji 2: 82% angka bebas tidak bisa dicocokkan otomatis |
| Siapa membetulkan tafsiran | Satu pembaca model, sekali | Penyunting manusia 20–30 menit per laporan | **Pembaca model + tombol lepas Yasir**, waktu Yasir dicatat | Yasir memutuskan 30 November tidak mau memeriksa satu per satu; 20–30 menit × 1.000 = 500 jam. Kalau 10 laporan pertama butuh koreksi isi yang sering, keputusan ini dibuka lagi |
| Kapan anggaran diputuskan | Saat berkas kasus dibekukan | Saat pesanan diterima | **Disisihkan saat diterima, dicek sekali saat dibekukan** | Gabungan keduanya; tidak ada penghentian sesudahnya |
| Uji pertama | Buku fakta melawan lembar tersimpan | Pengiriman dari laporan tersimpan | **Keduanya, gratis, sejajar** | Pengiriman belum pernah jalan; buku fakta sudah setengah terbukti |
| Apa yang dibekukan | Resep, set uji, janji | Cakupan, standar mutu, syarat lulus | **Resep, set uji, janji, syarat lulus**; cara menjalankan boleh diubah | Rantai 80 langkah yang belum pernah mengirim bukan hal yang layak dibekukan |

Temuan kode dari kedua peninjau yang masuk daftar kerja:

- `sheetCodeCheck` (`recipe-report.ts:267-290`) mencari kutipan di seluruh paket, bukan di
  bukti yang disebut, sehingga salah sumber lolos (Fable).
- Di `runner.ts`, pesanan yang ditahan menjadi pesanan gagal, dan pemberitahuan internal
  "laporan terkirim" bisa dibuat sebelum langkah email (Astra).
- `count.ts` menghitung dari teks yang hanya dibersihkan dari gambar (semua).
- Jalur yang berhasil (skrip Python, batas 1.200 detik) dan engine (TypeScript, 270 detik)
  adalah dua program berbeda (Fable).

### Tinjauan akhir

Fable (`32-fable-tinjauan.md`) dan Astra (`31-astra-tinjauan.md`): **setuju dengan
syarat**. Syarat mereka sudah masuk ke aturan di atas dan rencana di bawah. Yang
sudah dibetulkan di skrip uji: kartu peta keluar dari angka utama; cek kata mutlak;
penyebut nol; angka yang ditulis dengan kata; rating tidak dianggap hitungan.
Fable mencabut posisi lamanya ("naskah akhir cukup dicocokkan kode"): di laporan
Nirmala akhir, 134 dari 165 angka cocok dengan *suatu* nilai di kamus yang hanya punya
59 nilai berbeda, jadi "4 dari 5" yang salah pun tetap lolos bila dicocokkan sesudahnya.

## 3. Masalah di brief yang hilang karena rancangan

| Kelas masalah | Hilang karena | Yang tersisa |
|---|---|---|
| 1. Fakta ditulis model | Rujukan; angka, sumber kutipan, dan "tidak ada" milik kode | Rujukan yang benar untuk kalimat yang salah makna. Tugas pembaca dan Yasir |
| 2. Hitungan kode salah | Satu pembersih teks, satu definisi, angka acuan manusia diuji tiap perubahan, daftar bentuk nama dicetak | Bentuk nama yang tidak memuat kata khas |
| 3. Penjaga model menahan dan bocor | Tidak ada penjaga model di jalur tahan; tahan berarti antrean Yasir, bukan email gagal | Tafsiran terlalu yakin: dibaca manusia (10 pertama, lalu sampel) |
| 4. Lingkaran tidak menyatu | Lingkaran dihapus | — |
| 5. Biaya dan waktu di batas | Janji besok, satu gerbang biaya, tanpa putaran perbaikan | p90 biaya belum terukur |
| 6. Paruh belakang belum pernah jalan | Satu fungsi yang diputar ulang gratis sebelum uji berbayar | Email dan halaman produksi perlu satu uji nyata |
| 7. Cara kerja | Satu program; uji gratis jadi gerbang; berkas kasus tidak pernah diambil ulang | Disiplin: hasil yang diharapkan ditulis sebelum uji |
| 8. Skala | Janji besok mengubah "1.000 bersamaan" menjadi "1.000 per hari"; pesanan saling bebas | Batas penyedia belum diukur |

## 4. Rencana bertahap

| Tahap | Isi | Lulus bila | Biaya |
|---|---|---|---|
| 0 | Yasir memutuskan janji "besok", definisi "disebut", dan pendekatan ini | keputusan tercatat | 0 |
| 1a | **Uji pengiriman lokal** (usul Astra): laporan Nirmala tersimpan → halaman pribadi, PDF, email tiruan; proses diputus setelah PDF dan setelah email | proses bisa dilanjutkan; satu email dengan tautan yang tetap berlaku; PDF terbuka dengan kedua lampiran; nol panggilan data atau model | 0 |
| 1b | Buku fakta dan perakit di TypeScript (memakai ulang `count.ts`, `facts.ts`, `withAppendix`, `appendixB`); angka acuan Nirmala dan Orange; cek kata mutlak dan "tidak ada" | buku fakta TS sama dengan `fakta.py` dan angka pembaca kedua; tiga kesalahan M5 dan tiga M3 tertangkap bila dimasukkan lagi | 0 |
| 2 | *(Dihapus atas keputusan Yasir: uji penanda dijalankan sebagai uji pertama alur baru di website, tahap 5. Ukuran lulusnya tetap: nol angka diketik model; ≥95% rujukan dikenal pada kiriman pertama; pembaca kedua menilai lembar tidak lebih dangkal; nol salah hitung dan sumber.)* | — | — |
| 3 | Paruh belakang sebagai satu fungsi, diputar ulang dengan jawaban terekam sampai halaman laporan dan PDF | dari berkas kasus sampai PDF tanpa campur tangan, nol rujukan gagal; terbukti penulis (langkah 7) dan pasangan ganti teks (langkah 8) tidak merusak rujukan | 0 (+ ±USD 1 sekali untuk merekam) |
| 4 | Antrean lepas dan email "sedang kami periksa" di website (M4.4 versi kecil) | uji sintetis lewat `verify-nuave` | 0 |
| 5 | **Satu pesanan ujung ke ujung lewat website**, klinik baru, Yasir melepas | laporan sampai di email; Yasir menilai setara E5 | ±USD 5, izin Yasir |
| 6 | Sepuluh pesanan (sebaiknya klinik yang membayar) | per laporan: pembaca kedua mencocokkan 20 fakta acak ke data mentah, nol selisih; Yasir mencatat koreksi; biaya p90 tercatat | ±USD 50 |
| 7 | Lepas otomatis + sampel 1 dari 10 | 10 laporan berturut-turut lulus pemeriksaan independen atas 20 fakta acak **dan dasar saran utamanya**, tanpa koreksi isi (syarat Astra) | — |

## 5. Skala: jujur

- **Hari ini tidak sanggup 1.000 pesanan bersamaan, dan belum perlu.** Belum ada satu pun
  klinik yang membayar. Yang perlu dibuktikan adalah 1, lalu 10, lalu 50.
- **Penjadwal** sekarang melayani dua pesanan per menit, satu langkah per pesanan; satu
  pesanan sekitar 80 langkah. 1.000 pesanan ≈ 80.000 langkah ≈ 4 minggu. Dengan janji
  besok, kebutuhannya 1.000 per hari: antrean dengan banyak pekerja dan pembatas kecepatan
  per penyedia (Cloudflare Queues atau Workflows), kira-kira 1–2 minggu kerja. Mulai saat
  pesanan puluhan per hari.
- **Penyedia** untuk 1.000 pesanan: DataForSEO 180.000 panggilan, Firecrawl puluhan ribu
  halaman (paket sekarang 2 sekaligus; harus naik paket), Opus 3–4 panggilan besar per
  pesanan. Batas per menit akun ketiganya belum diketahui dan harus diukur, bukan ditebak.
- **Uang:** sekitar USD 3.500–4.500 biaya untuk USD 15.000 pendapatan; saldo dan batas
  harian harus dinaikkan dulu.
- **Manusia:** tombol lepas tidak bisa untuk 1.000; karena itu hanya untuk 10 pertama,
  lalu sampel.
- Rancangan ini tidak menutup jalan ke sana: berkas kasus dan fungsi paruh laporan bisa
  dipindah ke antrean tanpa mengubah resep.
