# Peta perjalanan dan risiko laporan klinik E5 (5 Desember 2026)

Untuk: Yasir. Ditulis agen pemeta (Opus) dari membaca kode di cabang ini
(commit `572d986`), Spec 031, catatan uji M3, `37-*` dan `38-*`. Bagian 2
(tinjauan Astra dan Fable) dan bagian 3 (kesimpulan) ada di `40-astra.md`,
`40-fable.md`, dan `40-kesimpulan.md`. Versi ini sudah memuat koreksi dan
risiko tambahan dari Astra (ditandai "koreksi Astra" dan R23–R26). Temuan
Fable (F1–F9) dan angka basis data produksi ada di `40-fable.md`,
`40-data-produksi.md`, dan dirangkum di `40-kesimpulan.md`; hitungan biaya di
Bagian B di bawah sudah dikoreksi di sana (jalan nyata Nirmala tidak muat di
USD 5).

Tanda di dokumen ini:

- **[K]** sudah saya cek langsung di kode (file dan baris disebut).
- **[U]** terlihat di riwayat uji sungguhan.
- **[D]** dugaan atau hitungan saya sendiri; belum dibuktikan. Pertanyaan
  untuk basis data produksi ada di akhir.

## Ringkasan dalam lima kalimat

1. Mesinnya tersusun rapi: setiap langkah menyimpan hasil, bisa diulang, dan
   tidak mengirim laporan yang belum lolos pemeriksaan. Jadi kegagalan
   biasanya **berhenti dengan aman**, tetapi **berhenti juga berarti gagal**
   bagi pelanggan, dan uangnya sudah keluar.
2. Kejutan yang berulang kali muncul berasal dari **tiga kelas masalah**, bukan
   dari bug acak: (a) model menulis angka dan hitungan yang sebenarnya bisa
   dihitung kode, (b) pemeriksa model punya hak veto tanpa jalan perbaikan,
   (c) biaya dan waktu resep ini berada tepat di batas plafon, sehingga
   perkiraan yang sedikit meleset langsung menghentikan pesanan.
3. Dengan plafon pelanggan USD 5, resep yang sekarang hanya muat tipis pada
   jalan mulus (sekitar USD 4,9 termasuk cadangan pemeriksaan akhir); satu
   perbaikan tambahan atau satu timeout cukup untuk membuat penyunting atau
   pemeriksaan akhir ditolak [D, dari hitungan di bagian Biaya; Astra menilai
   versi awal kalimat ini, "hampir pasti", terlalu kuat, dan saya setuju].
4. Beberapa hal yang tertulis di Spec 031 belum ada di kode: pengecekan "x dari
   y" oleh kode, PDF untuk laporan klinik, tombol lepas laporan, email "sedang
   diperiksa ulang", dan hitungan biaya terburuk resep [K].
5. Cara uji kita (uji pertama yang utuh langsung di produksi dengan uang
   sungguhan, lalu perbaikan per kejadian) ikut membuat masalah terasa "tidak
   terduga". Sebagian besar masalah yang sudah terjadi bisa ditemukan gratis
   dengan memutar ulang data pesanan yang sudah tersimpan.

## Istilah singkat

- **Langkah (step)**: satu potong kerja. Penjadwal (cron) jalan tiap menit dan
  mengerjakan satu langkah untuk satu pesanan klinik.
- **Catatan (`clinic_records`)**: tabel tempat setiap hasil langkah disimpan
  sekali dan tidak diubah. Karena itu pesanan yang mati bisa dilanjutkan.
- **Hold biaya / batas pesanan**: sebelum memanggil layanan berbayar, mesin
  "memesan" uang sebesar perkiraan biaya terburuk panggilan itu. Kalau
  pesanan + perkiraan melewati batas (USD 5 pelanggan, USD 10 uji), panggilan
  ditolak dan pesanan gagal `order_limit`.
- **Tahan (hold laporan)**: laporan tidak dikirim (`report_held`).
- **Paket bukti**: berkas Markdown sekitar 156 ribu karakter yang disusun kode
  dari semua jawaban, hitungan, profil, dan halaman. Bahan baku penyelidik.
- **Lembar temuan**: tulisan penyelidik (Opus) berisi temuan dengan nomor
  bukti. Penulis (GLM) hanya boleh memakai fakta dari lembar ini.
- **Timeout / 524**: panggilan diputus karena terlalu lama menunggu.
- **Cache**: Anthropic menyimpan paket bukti 1 jam supaya panggilan berikutnya
  membacanya dengan harga sepersepuluh.

---

## Bagian A. Perjalanan ujung ke ujung

### A0. Siapa yang bisa memesan hari ini

- Hanya halaman uji `/uji/klinik` yang bisa menyalakan resep E5
  (`src/app/api/clinic-orders/route.ts:112`, `recipe === "e5"`) [K]. Pesanan
  pelanggan di v2.nuave.ai belum memakai resep ini (M4.4 belum dibangun) [K].
- Pesanan uji butuh kode uji pendiri dan email di daftar izin (`route.ts:104-110`)
  [K]. Batas biaya uji USD 10 dan tenggat 4 jam (`resume.ts:15-16`,
  `route.ts:137-141, 184`); pesanan klinik biasa tenggat 2 jam
  (`src/lib/orders/store.ts:29`) [K].
- Melanjutkan pesanan gagal: nomor pesanan lama disalin catatannya ke pesanan
  baru (`route.ts:114-125, 158`; `resume.ts:85-142`) [K].

### A1. Penjadwal

- Cron jalan setiap menit (`wrangler.jsonc:16`) [K].
- Langkah klinik dianggap "langkah panjang": hanya boleh jadi langkah pertama
  sebuah putaran cron, dan sesudahnya tidak ada langkah lain
  (`runner.ts:820-841, 1880-1881`) [K]. Artinya **hanya satu langkah klinik per
  menit untuk semua pesanan klinik sekaligus** [K].
- Satu langkah boleh berjalan sampai 300 detik (`runner.ts:206`), panggilan
  model biasa diputus di 180 detik, panggilan Opus dan panggilan streaming di
  270 detik (`providers.ts:97-99, 414-416`) [K].
- Kalau sebuah langkah melempar galat, galat dicatat; sesudah 6 galat **dalam
  seluruh umur pesanan** (bukan per langkah), pesanan gagal
  `clinic_step_failed` (`runner.ts:208, 970-992`) [K].
- Kalau tenggat lewat, pesanan gagal `deadline` (`runner.ts:670-685`) [K].

### A2. Langkah data (pesanan berstatus `running`)

| # | Apa yang terjadi | Siapa | Disimpan | Waktu dan biaya | Kalau gagal |
|---|---|---|---|---|---|
| 1 | Peta situs | Firecrawl | `site-map` | 1 langkah | Gagal diam-diam jadi daftar kosong: hanya beranda dibaca (`pipeline.ts:263`) [K] |
| 2 | Baca sampai 100 halaman situs klinik, 6 per langkah, dengan dan tanpa JavaScript | Firecrawl + ambil langsung | `page` | sekitar 17 langkah [D] | Halaman sibuk diulang sekali, lalu dicatat tidak terbaca (`pipeline.ts:280-319`) [K] |
| 3 | Fakta situs (kode) | kode | `site-facts`, `site-pages` | 1 langkah | - |
| 4 | Penjaga wilayah, lalu 18 pertanyaan beku | kode | `region-hold` atau `questions` | 1 langkah | Wilayah tidak cocok: pesanan **gagal** `region_mismatch` dan pelanggan menerima email gagal umum (`pipeline.ts:366-381`) [K]. Spec meminta pelanggan diberi pilihan wilayah lain; belum ada [K] |
| 5 | Tanya 18 pertanyaan × 5 ke ChatGPT dan Google (DataForSEO) | DataForSEO | `ask-chatgpt`, `ask-google`, `ask-fail` | sekitar 18 langkah; Google diberi jeda 3 detik, sampai 4 kali coba (`pipeline.ts:442-583`) [K] | Lebih dari 10% jawaban hilang: pesanan gagal `clinic_data_missing` (`pipeline.ts:588-590`) [K] |
| 6 | Kelompokkan nama merek, buat pola nama (regex) setiap klinik | **Opus** | `brands` | 1 langkah | Dua jawaban tak terpakai: gagal `brands_invalid` (`pipeline.ts:598-638`) [K]. Varian "Klinik Gigi <nama>" ditambahkan kode untuk resep (`pipeline.ts:636`, `brands.ts:137-156`) [K] |
| 7 | Hitungan penyebutan | kode (`count.ts`) | `counts` | sama | - |
| 8 | Volume pencarian, profil Google 6 klinik, logo mitra | DataForSEO, Qwen | `search-volume`, `profiles`, `logos` | 3 langkah | Galat dicatat sebagai "tidak ada data", tidak menggagalkan (`pipeline.ts:653-754`) [K]. Profil diambil dari **hasil pertama** pencarian nama + wilayah tanpa dicek cocok (`providers.ts:574-589`) [K] |
| 9 | Urai sekitar 140 jawaban (klinik, urutan, peran, kutipan), 15 per langkah | GLM 5.3 FlashX | `recipe-parse` | sekitar 10 langkah, USD 0,41 [U] | 3 kali coba lalu "minta teks utuh" (`recipe-data.ts:127-187`) [K] |
| 10 | Pilih halaman klinik sendiri dan pesaing, baca sebagai Markdown | kode + Firecrawl | `recipe-pages`, `recipe-page` | sekitar 4 langkah | Halaman gagal dicatat "gagal dibuka" (`recipe-data.ts:189-250`) [K] |
| 11 | Susun paket bukti dan teks utuh bernomor | kode | `recipe-evidence` | 1 langkah | Catatan di atas 1,5 juta karakter dipotong (`records.ts:9, 43-44`); laporan lalu gagal `clinic_data_missing` (`recipe-report.ts:536-539`) [K] |

Jumlah langkah data sekitar 55 sampai 60, jadi **sekitar satu jam** hanya untuk
data, karena setiap langkah paling cepat satu menit [D]. Pesanan pertama
Nirmala: data USD 0,74 DataForSEO + 0,41 urai [U].

### A3. Langkah laporan (pesanan berstatus `reporting`)

Semua di `src/lib/clinic-report/recipe-report.ts`, dipanggil lewat
`report-steps.ts:674-689`.

| Langkah | Apa yang terjadi | Siapa | Batas | Kalau gagal |
|---|---|---|---|---|
| L1 A | Rencana dan daftar bukti yang ingin dibaca utuh (maks 10) | Opus, paket bukti masuk cache 1 jam | 10 ribu token keluar (`:38-57, 588-598`) | Galat: diulang langkah berikutnya |
| L1 B1, B2 | Lembar temuan bagian 1–7 lalu 8–12 | Opus dengan cache | 32 ribu dan 40 ribu token; 270 detik | **Terpotong (habis token): langsung tahan, tanpa coba ulang** (`:607, 616`) [K] |
| L2 cek | Kode memeriksa lembar, lalu Qwen dua kali (streaming) membaca kepala paket + teks utuh yang dirujuk | kode + Qwen | Qwen 16 ribu token, 3 kali coba bila gangguan teknis (`:642-726`) | Masih gangguan teknis sesudah 3 kali: tahan (`:719-723`) [K] |
| L2 perbaikan | Opus menerima tanda, mengembalikan pasangan "ganti teks lama dengan baru"; lalu dicek ulang penuh. Maksimal dua kali | Opus tanpa cache, Qwen | `:743-799` | Masih ada tanda: tahan (`:794-799`) [K] |
| L3 | Penulis menulis laporan dalam dua panggilan streaming | GLM 5.3 Flash | 40 ribu token (`:802-836`) | Terpotong: tahan [K] |
| L4 | Kode + Qwen dua kali memeriksa draf | kode + Qwen | `:839-847` | Tanda mutu tidak menahan; hanya diteruskan ke penyunting. **Tetapi tiga kali gangguan teknis pada putaran Qwen L4 tetap menahan** (`:719-723`; koreksi Fable). Spec meminta L3 diulang sekali; belum ada [K] |
| L5 | Penyunting mengembalikan sampai 40 pasangan ganti | Opus | 24 ribu token (`:850-865`) | Pasangan yang teks lamanya tidak ketemu **dibuang diam-diam** (`:865`) [K] |
| L6 | Kode (angka, kutipan, kata terlarang, bagian wajib) + Qwen dua kali | kode + Qwen | `:867-881` | **Satu tanda apa pun dari kode atau dari salah satu putaran Qwen: tahan.** Tidak ada jalan perbaikan [K] |
| L7 | Tempel Lampiran B (kode), tiruan Ringkasan AI Google, simpan laporan | kode | `:883-902` | - |

### A4. Pengiriman

- Laporan disimpan ke pesanan, pendiri diberi catatan rute, lalu email "siap"
  dengan tautan pribadi `/r#...` dikirim lewat Resend, dengan salinan
  tersembunyi untuk Yasir (`runner.ts:1055-1104, 2002-2085`) [K].
- **Laporan klinik belum punya PDF.** Email ditulis `pdf: false`
  (`runner.ts:2049-2056`, `mail.ts:86-91`), dan halaman `ClinicReport.tsx`
  tidak punya tombol unduh [K]. Spec L7 ("PDF gagal dibuka → tahan") belum
  dibangun [K].
- Pemilik klinik membuka tautan; halaman menampilkan Markdown, tabel, dan
  tiruan Ringkasan AI Google (`src/app/r/ClinicReport.tsx:103-144`) [K].

### A5. Kalau laporan ditahan atau pesanan gagal

- Semua kegagalan klinik lewat `failClinicOrder` → `failOrder`
  (`runner.ts:1009-1016, 1107-1131`) [K]:
  - status pesanan `failed`, tautan yang belum terkirim dimatikan;
  - **pelanggan menerima email "Audit untuk ... belum bisa diselesaikan. Kami
    akan menghubungi Anda dalam 1 hari kerja"** (`mail.ts:162-167`) [K];
  - Yasir menerima catatan dengan kode alasan.
- Laporan yang ditahan disimpan di catatan `r-held` (termasuk naskahnya), tetapi
  **tidak ada tombol untuk melepasnya**; hanya bisa dibaca dari basis data [K].
- Email "laporan sedang diperiksa ulang" dan tombol "Kirim ke pelanggan"
  dijadwalkan di M4.4, belum ada [K].

### A6. Waktu ujung ke ujung

- Langkah data sekitar 55–60 menit; langkah laporan sekitar 14–18 langkah,
  banyak yang memakan 1,5–4 menit (Opus B2 213 detik di M3) [U, D].
  Perkiraan saya: **90–110 menit** pada jalan mulus [D]. Target Spec 031
  "di bawah 45 menit" tidak mungkin tercapai dengan penjadwal satu langkah per
  menit [D].
- Tenggat pelanggan 120 menit: sisa ruang tipis; satu atau dua pengulangan
  bisa membuat pesanan gagal `deadline` [D].
- Dua pesanan klinik bersamaan berbagi satu langkah per menit, jadi
  masing-masing kira-kira dua kali lebih lama [K untuk aturannya, D untuk
  akibatnya].

---

## Bagian B. Biaya: mengapa plafon USD 5 rapuh

Biaya nyata yang tercatat [U]:

- M3 (skrip): sekitar USD 4,5 per pesanan.
- Pesanan engine pertama NV-TG9QQZ: USD 3,71 sampai berhenti di perbaikan L2;
  perkiraan kalau lanjut ~5,2.
- Rantai Nirmala (dua pesanan): ~5,7.
- Spec 031 §9 memperkirakan 2,3–2,6. **Perkiraan itu meleset dua kali lipat.**

Cara mesin menjaga biaya [K]:

- Setiap panggilan memesan biaya terburuknya dulu: input dihitung 2 karakter
  per token (nyatanya 3–4) dan seluruh batas token keluar dianggap terpakai
  (`call-table.ts:25, 35-48`; `providers.ts:373-384, 478-490`).
- Panggilan yang timeout atau dijawab galat 5xx **tetap dihitung sebesar
  biaya terburuknya** karena biaya nyatanya tidak diketahui
  (`providers.ts:419-423, 440-443, 552-554`). Contoh nyata: dua putaran Qwen
  524 ditagih 0,24 dan 0,17 [U].
- Tidak ada hitungan biaya terburuk untuk resep E5. `orderWorstCaseUsd`
  (`call-table.ts:125`) hanya menghitung alur Spec 030 [K]. Spec 031 §1 dan §9
  menjanjikannya [K].

Hitungan saya (biaya terburuk per panggilan, dari ukuran teks di kode: aturan
11,5 ribu karakter, contoh emas 37,7 ribu, paket 156 ribu) [D]:

| Panggilan | Biaya terburuk yang dipesan | Biaya nyata (kira-kira) |
|---|--:|--:|
| L1 A (tulis cache) | ~0,93 | 0,62 |
| L1 B1 | ~1,0 | 0,44 |
| L1 B2 | ~1,2 | 0,65 |
| Satu putaran Qwen L2 (dua jalan bersamaan) | ~0,18 masing-masing | ~0,10 |
| Perbaikan L2 (Opus, tanpa cache) | ~0,95 | 0,45–1,51 |
| L5 penyunting | ~0,68 | 0,60 |
| Satu putaran Qwen L6 | ~0,09 masing-masing | ~0,05 |

Jalan mulus dengan satu perbaikan: data ~1,3 + L1 ~1,8 + L2 ~0,2 + perbaikan
~0,5 + cek ulang ~0,2 + penulis 0,02 + L4 ~0,1 + L5 ~0,6 = **~4,7 sebelum L6**.
L6 lalu memesan 2 × 0,09 → 4,9. Dengan batas USD 5 ini lolos tipis; dengan
perbaikan kedua (+0,7) atau satu timeout Qwen (+0,18 tertahan), **L5 atau L6
ditolak dan pesanan gagal `order_limit` tepat sebelum selesai** [D]. Batas uji
USD 10 menyembunyikan masalah ini; pesanan pelanggan nanti tidak. Catatan
(koreksi Astra): angka ini perkiraan cadangan, bukan tagihan; biaya perbaikan
USD 1,51 berasal dari versi lama yang menulis ulang cache, dan versi sekarang
memperbaiki tanpa cache. Yang pasti: belum ada hitungan biaya terburuk khusus
E5, dan belum ada uji yang membuktikan mutu, biaya, dan pengiriman lulus pada
pesanan yang sama.

---

## Bagian C. Daftar titik risiko

Kemungkinan: Tinggi (terjadi di sebagian besar pesanan), Sedang (sesekali),
Rendah (jarang). Akibat ditulis untuk pelanggan, biaya, dan waktu.

### Kelas 1. Fakta (angka, hitungan, kutipan) dibuat model, bukan kode

**R1. Penyelidik menulis hitungan sendiri ("x dari y") dan kode tidak
memeriksanya.**
- Penyebab: lembar temuan ditulis bebas oleh Opus. Paket bukti hanya punya
  tabel hitungan untuk klinik sendiri dan total merek
  (`recipe-evidence.ts:335-411`); hitungan lain (berapa jawaban mengutip
  situs X, berapa kali pesaing disebut di pertanyaan Y) dihitung Opus dari
  baris per jawaban. Pemeriksaan kode lembar hanya mengecek angka **4 digit
  atau lebih** dan kutipan (`recipe-report.ts:280-289`); "3 dari 5" tidak
  pernah dicek kode [K]. Spec §5 menulis "pasangan x dari y cocok dengan
  pertanyaan dan kliniknya"; belum dibangun [K].
- Bukti: keempat tanda L2 di NV-924VFT semuanya kesalahan hitungan atau
  sumber yang dibuat penyelidik, dan semuanya benar [U]. M3 juga punya kesalahan
  "satu jawaban" padahal dua [U].
- Kemungkinan: Tinggi. Akibat: lembar gagal L2 → perbaikan Opus (USD 0,5–1,5)
  → bisa ditahan; waktu +5–10 menit.
- Penjaga sekarang: Qwen L2 + perbaikan Opus dua kali. Keandalan: **sedang**.
  Qwen menangkapnya, tetapi itu menggeser beban ke pemeriksa model yang mahal
  dan berubah-ubah, dan setiap perbaikan bisa menambah kesalahan baru.

**R2. Kutipan dicek "ada di salah satu bukti", bukan "ada di bukti yang
disebut".**
- `sheetCodeCheck` mencari kutipan di seluruh paket dan teks utuh
  (`recipe-report.ts:256-279`), jadi kalimat situs yang ditulis sebagai kalimat
  ChatGPT lolos kode [K]. Spec §5 meminta sumbernya benar [K].
- Kemungkinan: Sedang. Penjaga: Qwen jenis 3. Keandalan: sedang.

**R3. Pola nama klinik (regex) dibuat Opus; nama yang tidak cocok pola tidak
terhitung.**
- `brands` (Opus) membuat pola tiap klinik; kode hanya mengecek pola itu
  cocok dengan nama pesanan dan tidak terlalu umum (`brands.ts:80-118`) [K].
  Apakah pola menangkap semua cara AI menulis nama tidak dicek. Tambalan
  "Klinik Gigi <nama>" (`brands.ts:137-156`) menutup satu varian [K].
- Bukti: hitungan "biaya scaling" 0 dari 5 padahal 5 dari 5 [U].
- Kemungkinan: Sedang (setiap klinik baru punya varian lain: singkatan, "drg.
  X", nama cabang). Akibat: angka inti laporan salah; kalau tidak tertangkap
  L2, pelanggan menerima angka salah. Keandalan penjaga: rendah sampai sedang.

**R4. Profil Google sendiri diambil dari hasil pertama tanpa dicek cocok.**
- `businessInfo` mengambil `items[0]` dari pencarian "nama + wilayah"
  (`providers.ts:574-589`); paket bukti lalu menulis "rating X dari Y ulasan"
  sebagai fakta kode (`recipe-evidence.ts:415-440`) [K].
- Kemungkinan: Rendah sampai sedang [D]. Akibat: rating klinik lain ditulis
  sebagai milik pelanggan, dengan "wibawa" kode; tidak ada pemeriksa yang
  akan menangkapnya. Penjaga: tidak ada.

**R5. Urai GLM menentukan "klinik yang disebut, urutan, peran" di paket.**
- Kutipan dicek hanya 50 karakter pertama (`recipe-data.ts:75-79`); urutan dan
  peran tidak dicek [K]. Dua sumber kebenaran untuk "disebut": hitungan kode
  dan urai GLM; keduanya bisa berbeda [K].
- Kemungkinan: Sedang. Akibat: penyelidik tersesat; L2 menangkap sebagian.

### Kelas 2. Pemeriksa model dengan hak veto

**R6. L6: satu tanda dari salah satu dari dua putaran Qwen menahan laporan, tanpa
perbaikan.**
- `recipe-report.ts:867-881` [K]. Tanda kedua putaran digabung (bukan diambil
  yang sama-sama ditandai) (`:131-151`) [K], sehingga makin banyak putaran,
  makin sering ditahan.
- Bukti: Spec 030 (1 Desember): "setiap laporan analis akan berhenti karena
  tanda pemeriksa" (DECISION_LOG) [U]. M3 L6 nol tanda [U], jadi tidak selalu.
- Kemungkinan: Sedang [D]. Akibat: pelanggan menerima email "belum bisa
  diselesaikan"; seluruh biaya ~USD 5 hilang; laporan yang mungkin baik tidak
  sampai. Keandalan: aman (tidak mengirim yang salah), tetapi **tidak andal
  untuk menghasilkan laporan**.
- Catatan tantangan: di uji engine sejauh ini, Qwen justru **benar** (tanda
  NV-924VFT benar). Masalah utamanya bukan pemeriksa yang "tidak stabil",
  melainkan (1) pembuat lembar yang membuat kesalahan yang bisa dicegah kode
  (R1–R3), dan (2) aturan "tanda apa pun = tahan" tanpa jalan perbaikan.
- Pola yang sama sudah tercatat di Spec 030 AC-06 (1 Desember, `git show
  282f4f2`): keempat laporan analis akan berhenti; sebagian besar tanda benar,
  termasuk "hitungan dipindah ke subjek lain" (15 artikel ditulis 15 halaman
  dibaca). Ketiga laporan berbasis aturan juga akan berhenti, **masing-masing
  karena satu kalimat saja**. Dan analis Opus untuk Orange lewat 300 detik
  dua kali [U]. Jadi kelas masalah ini sudah muncul di dua arsitektur
  berturut-turut.

**R7. Pemeriksaan kode L6 menahan karena hal kosmetik yang bisa dibetulkan kode.**
- Daftar kata terlarang termasuk tanda pisah panjang "—", "sesi", "0 dari 0",
  "x / y" (`recipe-report.ts:192-202`); satu kemunculan menahan laporan [K].
- Bagian wajib "Lampiran A" dan "Lampiran B" harus ditulis penulis; kalau lupa,
  tahan (`:346-362`), padahal Lampiran B disusun kode [K].
- Angka di laporan harus muncul persis di lembar (`:216-222`): "Rp12 juta" lawan
  "Rp12.000.000" ditandai; tetapi "3" lolos karena ada di mana saja di lembar
  (pemeriksaan longgar dan ketat sekaligus) [K].
- Penulis menerima contoh emas 37 ribu karakter berisi angka klinik lain; satu
  angka yang tersalin → tahan [D].
- Kemungkinan: Sedang. Penjaga: penyunting L5 diminta membetulkan, tetapi L5
  sendiri bisa memasukkan tanda pisah atau angka baru. Keandalan: rendah.

**R8. L1 terpotong langsung ditahan.**
- B1/B2 yang habis token → tahan, tanpa coba ulang (`recipe-report.ts:607, 616`)
  [K]. Opus memakai "adaptive thinking"; pemikiran ikut memakan batas token
  (`providers.ts:506-507`) [K].
- Kemungkinan: Rendah (belum terjadi). Akibat: ~USD 3 hilang.

**R9. Pasangan suntingan yang tidak cocok dibuang diam-diam (L5).**
- `applyPairs(draft, edits).text` tanpa memakai `missed` (`:865`) [K].
- Kemungkinan: Sedang. Akibat: kesalahan yang ingin dibetulkan penyunting tetap
  ada; L6 lalu menahan. Tidak ada catatan untuk Yasir.

### Kelas 3. Biaya dan waktu di tepi batas

**R10. Plafon USD 5 lebih kecil dari biaya nyata resep.**
- Lihat Bagian B. Biaya nyata 4,5–5,7 [U]; tidak ada hitungan biaya terburuk
  resep [K]; panggilan terakhir paling mungkin ditolak [D].
- Bukti: NV-TG9QQZ berhenti `order_limit` [U].
- Kemungkinan: **Tinggi** untuk pesanan pelanggan (USD 5); rendah untuk uji
  (USD 10). Akibat: pelanggan gagal di menit ke-90 dengan biaya hampir penuh.
- Penjaga: batas uji USD 10 (hanya untuk uji). Keandalan: **tidak ada solusi
  untuk pesanan pelanggan**.

**R11. Panggilan yang gagal tetap dihitung sebesar biaya terburuknya.**
- `providers.ts:419-423, 440-443` [K]. Membuat "pengeluaran" pesanan terlihat
  lebih besar dari tagihan nyata, sehingga mendorong R10, dan batas pesanan
  lanjutan juga dihitung dari angka yang membengkak (`resume.ts:59-71`) [K].
- Kemungkinan: Sedang. Penjaga: tidak ada penyelesaian sesudahnya.

**R12. Batas waktu panggilan dan langkah.**
- Opus B2 butuh 213 detik di M3 dari batas 270 [U]; M2 mencatat panggilan 5
  menit [U]; Spec 029 pertama gagal karena analis lewat waktu [U]. Qwen tanpa
  streaming terputus 524 dua kali [U]; sekarang streaming (uji: aman, 118
  detik) [U, K `recipe-report.ts:668-679`].
- Kemungkinan: Sedang untuk Opus (hari lambat, lembar lebih panjang untuk
  klinik besar). Akibat: galat langkah, panggilan tetap ditagih, mengurangi
  jatah 6 galat. Keandalan: **sedang**; streaming mengatasi sebagian, tetapi
  batas 270 detik per panggilan tetap keras karena Worker dan cron.

**R13. Jatah 6 galat untuk seluruh umur pesanan.**
- `runner.ts:986-992` menghitung semua `step-error` pesanan [K]. Firecrawl atau
  DataForSEO yang rewel di awal menghabiskan jatah untuk L1–L6.
- Kemungkinan: Rendah sampai sedang.

**R14. Waktu total dan tenggat.**
- Lihat A6. Sekitar 70–80 langkah, satu per menit, satu pesanan klinik
  sekaligus [K, D]. Tenggat pelanggan 120 menit [K].
- Kemungkinan: Sedang untuk satu pesanan; Tinggi kalau dua atau lebih pesanan
  bersamaan. Akibat: `deadline`, email gagal.

### Kelas 4. Pengiriman dan pengalaman pelanggan

**R15. Ditahan = gagal di mata pelanggan; tidak ada jalan lepas.**
- Lihat A5 [K]. Untuk 10 laporan pertama Spec §13 meminta laporan dikirim ke
  Yasir dulu dengan tombol "Kirim ke pelanggan"; belum ada [K].
- Kemungkinan: Tinggi selama R6, R7, R10 belum diatasi. Akibat: pelanggan yang
  sudah membayar menerima "belum bisa diselesaikan".

**R16. Tidak ada PDF laporan klinik.**
- [K] (A4). Kemungkinan: pasti. Akibat: janji produk dan Spec belum terpenuhi;
  pemilik klinik tidak bisa menyimpan atau meneruskan laporan dengan mudah.

**R17. Penjaga wilayah menggagalkan pesanan, bukan menawarkan wilayah lain.**
- `pipeline.ts:378-381` → email gagal umum [K]. Kemungkinan: Rendah.

### Kelas 5. Cara uji dan cara kerja

**R18. Pesanan lanjutan memakai data turunan lama.**
- Salinan catatan membawa `brands`, `counts`, dan `recipe-evidence` lama
  (`resume.ts:21-27, 91-97`) [K]. Varian nama dari PR #251 hanya berlaku
  saat langkah `brands` dijalankan (`pipeline.ts:636`) [K]. Melanjutkan Nirmala
  lagi akan memakai paket bukti dengan hitungan "0 dari 5" yang sama [K].
  Uji lanjutan sesudah perbaikan kode **tidak menguji perbaikan itu** bila
  perbaikannya di langkah data.
- Kemungkinan: Tinggi untuk uji berikutnya. Akibat: hasil uji menyesatkan.

**R19. Uji utuh pertama selalu di produksi, dengan uang sungguhan.**
- Tes unit memakai penyedia palsu (`providers-synthetic.ts:153-175`) [K].
  Koreksi Astra: tes sintetis untuk 524, jawaban terpotong, batas biaya, dan
  pesanan lanjutan **sudah ada** (misalnya `pipeline.test.ts:162, 273`) [K].
  Yang belum ada: memutar ulang **data pesanan sungguhan** (ukuran nyata,
  nama nyata, biaya nyata) melalui L1–L7, dan simulasi anggaran serta waktu
  dengan ukuran itu [K]. Alat putar ulang Spec 030 sudah ada
  (`scripts/clinic-replay/export.sh`, `load.ts`) tetapi belum dipakai untuk
  resep [K].
- Bukti: setiap uji berbayar engine gagal di tempat yang bisa disimulasikan:
  perkiraan biaya (bisa dihitung), 524 (bisa dipalsukan), hitungan varian nama
  (bisa diperiksa dari data tersimpan) [U].
- Kemungkinan: Tinggi. Ini akar rasa "tidak terduga".

**R20. Satu klinik uji dipakai berulang (Nirmala).**
- Perbaikan menyesuaikan diri dengan satu klinik; klinik berikutnya (nama,
  jumlah cabang, data tipis) memunculkan varian baru [D].

**R21. Spec dan kode tidak sama.**
- Yang ditulis Spec tetapi belum ada: L3 diulang bila L4 gagal, pengecekan "x
  dari y" dan sumber kutipan oleh kode, PDF dan cek PDF, biaya terburuk resep,
  email "diperiksa ulang", pilihan wilayah, tombol lepas [K].
- Akibat: keputusan diambil dengan anggapan ada penjaga yang sebenarnya tidak
  ada.

**R22. Arsitektur berganti cepat.** Spec 029 → 030 → 031 dalam satu minggu
(DECISION_LOG 28 Nov – 4 Des) [U]. Setiap ganti membawa mekanisme baru yang
belum teruji di produksi. Spec 030 sudah punya katalog fakta dan "slot" (`facts.ts`,
`slots.ts`: model menulis `{F12}`, kode mengisi angka) [K]; resep E5 tidak
memakainya.

### Risiko tambahan dari tinjauan Astra (sudah saya cek di kode)

**R23. Jawaban yang gagal diambil ikut dihitung sebagai "tidak disebut".**
- Paket bukti memasukkan setiap jawaban ChatGPT ke penyebut walaupun hasilnya
  kosong (`recipe-evidence.ts:288-301`), dan Lampiran B menulis "Ringkasan AI
  Google tidak muncul" juga untuk pencarian yang gagal
  (`recipe-report.ts:475-481`) [K]. Sampai 10% jawaban boleh hilang
  (`pipeline.ts:75`), jadi "0 dari 5" bisa berarti "0 dari 4 yang berhasil".
- Kemungkinan: Sedang. Akibat: angka dan pernyataan yang tampak pasti padahal
  datanya bolong. Penjaga: tidak ada.

**R24. Pesanan lanjutan bisa "lulus" pemeriksaan yang sebenarnya tidak
terbaca.**
- Saat menyalin, tanda "tidak terbaca" dibuang dari hasil gabungan pemeriksaan
  (`resume.ts:116-124`); kalau itu satu-satunya tanda, hasil gabungan kosong
  dipakai sebagai lulus (`recipe-report.ts:731, 770`) tanpa dua putaran yang
  terbaca [K].
- Kemungkinan: Rendah sampai sedang (hanya pesanan lanjutan). Akibat: penjaga
  terlewati diam-diam.

**R25. Batas uji bisa bocor.** Pesanan lanjutan selalu mendapat minimal USD 1
walaupun rantainya sudah memakai USD 10 (`resume.ts:76-81`) [K]. Kecil.

**R26. Email ganda dengan tautan mati.** Kalau Resend menerima email lalu proses
mati sebelum mencatatnya, pengulangan membuat rahasia baru, sehingga tautan di
email pertama mati (`runner.ts:2017-2045`) [K]. Jarang; kecil.

### Risiko rendah (dicatat supaya lengkap)

- Email Resend, tautan rahasia, kunci idempoten: sudah terbukti sejak Oktober
  (`runner.ts:2002-2085`) [K, U].
- Catatan ditulis sekali (`INSERT OR IGNORE`, `records.ts:35`): hasil buruk tidak
  bisa ditimpa kecuali lewat pesanan baru [K].
- Cache dianggap hangat 50 menit (`recipe-report.ts:53-54, 549-555`); kalau
  Anthropic membuang cache lebih awal, biaya nyata melewati yang dipesan,
  tetapi tidak menghentikan pesanan [K, D].
- Peta situs gagal → hanya beranda; paket bukti tipis tanpa peringatan
  (`pipeline.ts:263`) [K].

---

## Bagian D. Tabel ringkas

| ID | Risiko | Kemungkinan | Akibat bagi pelanggan | Biaya hilang | Penjaga sekarang | Keandalan penjaga |
|---|---|---|---|---|---|---|
| R1 | Hitungan ditulis model, tidak dicek kode | Tinggi | Angka salah atau ditahan | 0,5–2 | Qwen L2 + 2 perbaikan | Sedang |
| R2 | Sumber kutipan tidak dicek kode | Sedang | Kutipan salah sumber | - | Qwen | Sedang |
| R3 | Pola nama dibuat model, varian terlewat | Sedang | Angka inti salah | - | Tambalan varian | Rendah–sedang |
| R4 | Profil Google bisa salah klinik | Rendah–sedang | Rating salah, "fakta kode" | - | Tidak ada | Tidak ada |
| R5 | Urai GLM tidak dicek | Sedang | Temuan tersesat | - | Qwen L2 | Sedang |
| R6 | Veto Qwen di L6 tanpa perbaikan | Sedang | Email gagal | ~5 | Tahan | Aman, tidak produktif |
| R7 | Kode L6 menahan karena kosmetik | Sedang | Email gagal | ~5 | Penyunting | Rendah |
| R8 | L1 terpotong langsung tahan | Rendah | Email gagal | ~3 | Tahan | - |
| R9 | Suntingan gagal dibuang diam-diam | Sedang | Kesalahan tetap ada | - | L6 | Rendah |
| R10 | Plafon USD 5 < biaya nyata | Tinggi (pelanggan) | Gagal di ujung | ~5 | Batas uji 10 | Tidak ada untuk pelanggan |
| R11 | Galat dihitung biaya terburuk | Sedang | Mendorong R10 | 0,2 per kali | - | - |
| R12 | Batas waktu Opus | Sedang | Lambat, galat | 0,5–1 | Streaming, pecah panggilan | Sedang |
| R13 | 6 galat per umur pesanan | Rendah–sedang | Gagal | bervariasi | - | - |
| R14 | Waktu total vs tenggat 120 menit | Sedang–tinggi | Gagal `deadline` | bervariasi | Tenggat uji 4 jam | Rendah |
| R15 | Ditahan = gagal, tanpa tombol lepas | Tinggi | Email gagal | ~5 | (M4.4 belum) | Tidak ada |
| R16 | Tidak ada PDF | Pasti | Janji tak terpenuhi | - | - | - |
| R17 | Wilayah salah = gagal | Rendah | Email gagal | ~0,1 | - | - |
| R18 | Lanjutan membawa data lama | Tinggi (uji) | Uji menyesatkan | 1,5–2 per uji | - | - |
| R19 | Uji utuh pertama di produksi | Tinggi | - | 2–5 per uji | Tes sintetis (524, terpotong, batas) | Rendah untuk data nyata |
| R20 | Satu klinik uji | Sedang | - | - | - | - |
| R21 | Spec ≠ kode | Sedang | Penjaga yang dikira ada | - | - | - |
| R22 | Arsitektur sering berganti | Sedang | - | - | - | - |
| R23 | Jawaban gagal dihitung "tidak disebut" | Sedang | Angka bolong tampak pasti | - | Tidak ada | Tidak ada |
| R24 | Lanjutan lulus tanpa pemeriksaan terbaca | Rendah–sedang | Penjaga terlewati | - | Tidak ada | Tidak ada |
| R25 | Batas uji minimal USD 1 | Rendah | - | ≤1 | - | - |
| R26 | Email ganda, tautan pertama mati | Rendah | Bingung | - | Kunci idempoten | Sedang |

## Bagian E. Pertanyaan untuk basis data produksi (sesi utama)

1. NV-TG9QQZ dan NV-924VFT: waktu catatan pertama dan terakhir per jenis
   (`SELECT kind, MIN(created_at), MAX(created_at), COUNT(*), SUM(cost_usd)
   FROM clinic_records WHERE order_id = ? GROUP BY kind ORDER BY 2`), untuk
   memastikan lama langkah data dan laporan.
2. Untuk kedua pesanan: setiap `call` dan `call-result` dengan `purpose`,
   `boundUsd`, biaya nyata, `inputTokens`, `outputTokens`, `ms`. Untuk mengukur
   selisih biaya terburuk dan nyata per jenis panggilan.
3. Jumlah `held_units` lawan biaya yang benar-benar ditagih per pesanan di
   `provider_spend` (berapa yang tertahan karena timeout atau 5xx).
4. Ada `step-error` di kedua pesanan? Isinya?
5. Isi `brands` Nirmala: pola `own` sesudah varian, dan contoh nama Nirmala di
   jawaban yang tetap tidak tertangkap pola itu.
6. Isi `profiles` Nirmala: apakah profil "own" benar Nirmala Dental Depok.
7. Panjang (karakter) `recipe-evidence.markdown`, lembar B1+B2, dan draf L3
   pada NV-TG9QQZ.
