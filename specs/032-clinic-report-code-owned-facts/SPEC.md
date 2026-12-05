# Spec 032: Laporan klinik dengan fakta milik kode

> Status: **In review**
> Owner: Yasir (founder)
> Updated: 2026-12-05
> Amends: [Spec 031](../031-clinic-report-e5-recipe/SPEC.md) bagian 4 (D1, D2),
> 5 (L1–L7), 7 (penahanan), 9 (biaya), dan 13.3 (tahan sebelum kirim). Data
> (D1b, D2b, D3, penjaga wilayah, isian) dan acuan mutu E5 tetap.
> Dasar: sesi M6 ([`experiments/laporan-konsultan/m6-pendekatan/`](../../experiments/laporan-konsultan/m6-pendekatan/)),
> pendekatan yang disetujui Yasir 5 Desember 2026 (`30-pendekatan.md`,
> `DECISION_LOG.md` entri 2026-12-05 malam).

## Required context

Baca berurutan:

1. `AGENTS.md`, `docs/NOW.md`.
2. `experiments/laporan-konsultan/m6-pendekatan/40-ringkasan-yasir.md`,
   `30-pendekatan.md`, `20-uji-gratis.md`.
3. Spec 031 (resep E5) dan skill `.agents/skills/laporan-klinik/`.
4. Kode: `src/lib/clinic-report/` (`count.ts`, `brands.ts`, `recipe-evidence.ts`,
   `recipe-report.ts`, `facts.ts`, `slots.ts`, `report-steps.ts`, `resume.ts`,
   `providers.ts`, `call-table.ts`), `src/lib/orders/runner.ts`,
   `src/app/api/clinic-orders/route.ts`, `src/app/uji/klinik/`.
5. Skrip uji M6: `fakta.py`, `render.py`, `cek_klaim.py`.

Jangan memuat: arsip, Spec 029/030 selain bagian yang dirujuk di sini.

## Problem

Bukti (lihat `m4/41-kesimpulan-batch-nirmala.md`, `m6-pendekatan/20-uji-gratis.md`):

- Tiga pesanan uji engine (USD 6,74) tidak mengirim satu laporan pun; ketiganya
  berhenti di pemeriksaan lembar (L2).
- Lembar temuan Opus memuat 161 hitungan "x dari y" yang diketik model. Semua tanda
  L2 yang benar adalah salah hitung atau salah sumber; sebagian tanda palsu karena
  pemeriksa kurang data. Dua putaran perbaikan tidak membuat lembar lolos.
- Hitungan kode sendiri salah: `count.ts` menghitung nama di alamat situs
  (9 dari 70, seharusnya 7) dan melewatkan varian "Klinik Gigi Nirmala".
- Laporan yang lolos semua penjaga (M3) masih memuat tiga kesalahan isi.
- Paruh belakang rantai (L3–L7, PDF, email) belum pernah jalan di engine.

Tafsiran: masalahnya ada di cara membagi kerja (model mengetik fakta, model lain
menjaga), bukan di penyedia data atau model.

## Desired outcome

Pesanan uji resep klinik di website menghasilkan laporan yang **angka, kutipan,
dan sumbernya tidak bisa salah karena dibuat kode**, yang tidak pernah berhenti
karena pemeriksa model atau putaran perbaikan, dan yang sampai di email penerima
setelah Yasir menekan "Kirim".

## User and situation

- **Yasir**, yang menjalankan pesanan uji di `/uji/klinik` dan melepas laporan.
- **Penerima laporan** (pemilik klinik uji atau Yasir sendiri), yang membuka
  laporan dari email.

## Scope

- Satu pembersih teks dan definisi "disebut" (R-01, R-02).
- Bentuk nama klinik (R-03).
- Buku fakta (R-04).
- Lembar temuan, naskah, dan pembaca dengan rujukan (R-05 sampai R-07).
- Perakitan dan cek kode (R-08).
- Antrean lepas untuk Yasir (R-09).
- Anggaran dan cara menjalankan paruh laporan (R-10, R-11).
- Putar ulang gratis dengan satu program (R-12).
- Pesanan uji dari data tersimpan (R-13).

## Non-scope

- Janji waktu kepada pelanggan (keputusan Yasir: urusan pemasaran nanti).
- Pesanan pelanggan di v2.nuave.ai dan pembayaran (Spec 031 M4.4 tetap tertunda).
- Sepuluh pesanan, lepas otomatis, dan sampel 1 dari 10.
- Skala ribuan pesanan, antrean per penyedia, atau penjadwal baru.
- Perubahan pada pengambilan data (pertanyaan, DataForSEO, Firecrawl, penjaga
  wilayah, isian A/B).
- Perubahan pada gaya dan susunan laporan E5 selain yang tertulis di sini.

## Experience

- Yasir membuat pesanan uji seperti sekarang, atau memilih "jalankan dari pesanan
  tersimpan" (R-13).
- Selama berjalan, halaman kemajuan menulis "Laporan sedang disiapkan." Tidak ada
  janji jam.
- Setelah laporan siap, Yasir menerima email "Laporan siap ditinjau" dengan tautan
  ke kartu tinjauan (R-09). Penerima belum menerima apa pun.
- Yasir menekan **Kirim**: penerima menerima email laporan dengan tautan pribadi
  dan PDF, seperti alur sekarang. Atau **Ke bengkel**: pesanan ditandai untuk
  diselesaikan di sesi agen dan dilepas ulang dari kartu yang sama.
- Mesin tidak pernah mengirim email "belum bisa diselesaikan" untuk pesanan resep
  ini. Pesanan yang tidak bisa dirakit masuk antrean yang sama dengan alasannya.

## Requirements

### R-01. Satu pembersih teks

Satu fungsi membersihkan teks jawaban (ChatGPT `markdown` utuh, termasuk tabel;
Ringkasan AI Google): membuang gambar, tautan catatan kaki, target tautan, alamat
situs, dan label tautan (label disimpan terpisah). Semua hitungan, paket bukti,
dan cek kutipan memakai fungsi ini. `count.ts:withoutImages` dan
`recipe-evidence.ts:cleanText` tidak lagi dipakai untuk menghitung.

### R-02. Definisi "disebut" (keputusan Yasir, 5 Desember 2026)

- **Disebut** = salah satu bentuk nama yang digolongkan "klinik ini" (R-03) muncul
  di teks isi jawaban sesudah R-01.
- Dihitung terpisah, tidak masuk angka utama: kartu peta (`chat_gpt_local_businesses`,
  peta Google), label tautan, dan cabang lain dari jaringan yang sama.
- Jawaban yang gagal diambil tidak masuk penyebut dan dicatat "tidak terambil".
- Ringkasan AI Google yang tidak muncul ditulis "tidak muncul", bukan "0 dari 0".

### R-03. Bentuk nama

- Kode menjaring semua untaian di jawaban dan halaman yang memuat kata khas nama
  klinik (misalnya "nirmala") beserta kata di sekitarnya.
- Model (satu panggilan) menggolongkan setiap bentuk: klinik ini, cabang lain,
  klinik lain, atau bukan nama. Kode menghitung dengan daftar itu. Pesaing memakai
  cara yang sama.
- Daftar bentuk nama dan golongannya disimpan, dicetak di Lampiran A, dan tampil
  di kartu tinjauan bersama angka utama dengan dan tanpa varian.

### R-04. Buku fakta

Kode menghitung dari berkas kasus (R-11) satu kamus fakta. Setiap fakta punya kunci
yang bisa dibaca, nilai `[x, y]` atau nilai tunggal, dan daftar nomor bukti
penyusunnya. Kosakata minimum:

- disebut / kartu / label tautan, per mesin × pertanyaan dan per kelompok
  (bernama, tanpa nama);
- Ringkasan AI Google muncul, per pertanyaan;
- peta Google tampil dan klinik di peta, per pertanyaan;
- merek pesaing disebut, dan disebut pertama, per mesin × pertanyaan dan kelompok;
- situs atau halaman dikutip, per mesin × pertanyaan dan kelompok;
- jawaban tanpa kutipan situs;
- jumlah pertanyaan yang memunculkan klinik;
- frasa: jawaban atau halaman yang memuat tulisan persis tertentu (permintaan dari
  penyelidik, R-05).

Tabel per pertanyaan, tabel merek, daftar situs dikutip, dan Lampiran B dibuat
kode dari buku fakta, tidak ditulis model.

### R-05. Lembar temuan dengan rujukan (L1)

Opus menulis lembar seperti resep E5, dengan aturan:

- Setiap hitungan ditulis sebagai rujukan ke kunci buku fakta. Penyelidik menerima
  kamus beserta nilainya.
- Setiap kutipan ditulis sebagai nomor bukti + teks persis. Kode memastikan teks
  ada **di bukti itu** dan menulis sendiri keterangan sumbernya.
- Angka yang bukan hitungan (harga, rating, jam, jumlah ulasan) hanya lewat
  kutipan.
- Klaim "tidak ada / tidak tertulis / tidak tahu" hanya lewat permintaan pencarian;
  kode mencari di seluruh berkas kasus (halaman utuh dan jawaban). Bila ditemukan,
  klaim itu ditolak dan tempatnya dikembalikan.
- Rujukan atau permintaan yang tidak bisa dijawab kode dikembalikan ke penyelidik
  **satu kali**. Kalimat yang masih gagal dibuang kode dan dicatat di kartu
  tinjauan.
- Setiap panggilan selesai dengan selang aman di bawah batas waktunya; lembar dipecah
  bila perlu (lihat AC-06).

### R-06. Naskah laporan (L3)

GLM menulis laporan dari lembar **berujukan**, dengan rujukan dan kutipan
dipertahankan apa adanya. Bila keluaran memuat rujukan yang tidak dikenal atau
hitungan yang diketik, satu kali tulis ulang; bila masih gagal, pesanan masuk
antrean (R-09) dengan alasannya.

### R-07. Satu pembaca (L5)

Opus membaca naskah, lembar, dan kamus fakta sekali, lalu mengeluarkan pasangan
ganti teks untuk hal yang tidak bisa dicek kode: generalisasi, dugaan sebagai
fakta, perbandingan antar-angka yang tidak berlaku ("juga", "sama persis"),
jawaban atas keputusan pemilik. Pasangan yang membuat cek R-08 gagal dibatalkan
satu per satu. Tidak ada putaran kedua.

### R-08. Rakit dan cek kode (L7)

Kode mengisi rujukan, memasang tabel dan lampiran, tiruan Ringkasan AI Google,
halaman laporan, dan PDF. Cek yang **menahan** (masuk antrean R-09):

- rujukan tidak dikenal atau berpenyebut nol;
- kutipan tidak ditemukan di bukti yang disebut;
- hitungan diketik di luar rujukan, termasuk yang ditulis dengan kata ("tiga dari
  lima"); rating "x dari 5" bukan hitungan;
- kata mutlak ("sekali pun", "tidak pernah", "selalu", "semua jawaban") pada
  kalimat yang rujukannya bukan 0 atau penuh;
- bagian wajib hilang (judul bernomor seperti "## 8. Lampiran A" diterima);
- PDF tidak terbuka atau lampiran hilang.

Hal kosmetik **dibetulkan kode, tidak menahan**: kata terlarang yang punya
pengganti baku, tanda pisah panjang, judul lampiran.

### R-09. Antrean lepas

- Setiap laporan resep, lulus atau tertahan, masuk antrean Yasir. Tidak ada
  laporan yang terkirim ke penerima tanpa **Kirim** dari Yasir.
- Kartu tinjauan memuat: judul dan cerita utama, jawaban atas keputusan pemilik,
  tiga saran dan bukti di baliknya, daftar bentuk nama (R-03), kalimat yang dibuang
  (R-05), pasangan pembaca yang dibatalkan (R-07), hasil cek R-08, biaya nyata, dan
  tautan ke laporan.
- Tombol **Kirim** (hanya bila cek R-08 lulus) dan **Ke bengkel**. Laporan dari
  bengkel dimasukkan sebagai versi baru dan dilepas dari kartu yang sama. Waktu
  dari kartu dibuka sampai keputusan dicatat.
- Pemberitahuan internal "laporan terkirim" dibuat hanya sesudah layanan email
  menerima pesan.

### R-10. Anggaran

- Batas uji resep tetap USD 10 per rangkaian (keputusan 5 Desember).
- Saat berkas kasus dibekukan, kode menghitung apakah sisa jatah cukup untuk paruh
  laporan memakai biaya nyata terukur ditambah satu pengulangan per panggilan. Bila
  tidak cukup, pesanan masuk antrean sebelum L1.
- Sesudah itu pesanan **tidak pernah** dihentikan karena biaya. Rem bencana:
  USD 15 per pesanan dan batas harian yang ada.
- Cadangan per panggilan memakai perkiraan dari ukuran nyata, bukan batas atas
  yang dua kali lipat; selisih dicatat.

### R-11. Berkas kasus dan cara menjalankan paruh laporan

- Sesudah langkah data, kode membekukan berkas kasus: daftar catatan data pesanan
  beserta sidiknya. Paruh laporan hanya membaca berkas ini.
- Paruh laporan (R-03 sampai R-08) adalah satu fungsi TypeScript yang dijalankan
  engine langkah demi langkah; setiap panggilan model disimpan dan aman diulang.
- Pemeriksa Qwen L2, L4, L6 dan putaran perbaikan L2 dihapus dari jalur resep.

### R-12. Putar ulang gratis dengan satu program

- Satu perintah (`npm run clinic:replay -- <id-pesanan>`) menjalankan fungsi R-11
  yang sama pada ekspor `.clinic-fixtures/`, dengan jawaban model yang direkam dari
  pesanan itu, sampai halaman laporan, PDF, dan email tiruan.
- Angka acuan yang sudah dicek manusia (Nirmala dan Orange, `20-uji-gratis.md`)
  disimpan sebagai tes; setiap perubahan kode hitung harus mempertahankannya.
- Data mentah tetap di luar Git. Tes CI memakai potongan sintetis; putar ulang data
  nyata adalah gerbang lokal sebelum uji berbayar.

### R-13. Pesanan uji dari data tersimpan

Pilihan di `/uji/klinik` untuk menjalankan paruh laporan dari pesanan tersimpan.
Hanya catatan data mentah yang disalin; bentuk nama, hitungan, paket bukti, dan
buku fakta dihitung ulang. Tanggal pengamatan diambil dari pesanan asal.

## Failure and recovery

| Keadaan | Perilaku |
|---|---|
| Lebih dari 10% jawaban gagal diambil sesudah diulang | aturan sekarang tetap; pesanan berhenti sebelum L1 |
| Jatah tidak cukup saat berkas dibekukan | antrean Yasir sebelum L1 |
| Panggilan model gagal teknis | diulang (paling banyak 3 kali per panggilan); lalu antrean dengan alasan |
| Rujukan gagal sesudah satu pengembalian | kalimat dibuang, dicatat di kartu |
| Cek R-08 gagal | antrean; tombol Kirim tidak tersedia; Ke bengkel |
| Email gagal | dicoba ulang; pemberitahuan "terkirim" hanya sesudah diterima layanan email |

## Evidence, data, privacy, and cost

- Data mentah penyedia tetap di `clinic_records` dan `.clinic-fixtures/` (di luar
  Git). Kartu tinjauan hanya untuk Yasir.
- Tidak ada data pribadi baru yang dikumpulkan.
- Perkiraan biaya per pesanan USD 3,5–4,5 (data 0,74 + urai 0,39 + bentuk nama
  ±0,06 + L1 ±2,1 + L3 ±0,04 + L5 0,5–1,0). Ini perkiraan; angka nyata dicatat.
- Uji berbayar hanya dengan izin Yasir, satu per satu (AC-07, AC-08).

## Acceptance criteria

### Gratis (sebelum uji berbayar)

- **AC-01. Hitungan.** Buku fakta TypeScript pada ekspor Nirmala (NV-P93ZQN) dan
  Orange menghasilkan angka acuan `20-uji-gratis.md`: Nirmala tanpa nama 15 dari 70
  (7 dari 70 tanpa varian), Ringkasan AI Google 6 dari 30, ortodonti 3 dari 5,
  CariBisnis N1 5 dari 5, Damessa P2 5 dari 5, FDC 45 dari 70; Orange 35 dari 36 sel
  tabel E5 sama, yang ke-36 sesuai R-02.
- **AC-02. Kesalahan lama tertangkap atau mustahil.** Pada putar ulang, setiap
  kesalahan berikut, bila dimasukkan dengan sengaja ke lembar atau naskah, menahan
  atau tidak bisa ditulis: tiga kesalahan M5 (`m5-nirmala-selesai/README.md`), tiga
  kesalahan M3 (`m3-nirmala/pembaca-kedua-fable.md`), empat tanda L2 NV-924VFT, dan
  "Ringkasan AI Google tidak menyebut sekali pun" dengan rujukan 6 dari 30.
- **AC-03. Uji fakta Astra.** Satu jawaban dihapus dari berkas: penyebut turun.
  Sumber dua kutipan ditukar: cek menahan.
- **AC-04. Pengiriman.** Dari laporan Nirmala tersimpan, putar ulang sampai halaman
  pribadi, PDF, dan email tiruan; proses diputus sesudah PDF dan sesudah email lalu
  dilanjutkan: satu email, tautan tetap berlaku, PDF terbuka dengan kedua lampiran,
  nol panggilan data atau model.
- **AC-05. Antrean.** Dalam mode sintetis, laporan lulus dan laporan tertahan sama-
  sama masuk antrean; Kirim tidak tersedia untuk yang tertahan; penerima tidak
  menerima apa pun sebelum Kirim; tidak ada email "gagal".
- **AC-06. Waktu panggilan.** Dari rekaman putar ulang, tidak ada panggilan model
  yang memakai lebih dari 80% batas waktunya.
- **AC-06b.** `npm run verify` lulus.

### Berbayar (masing-masing dengan izin Yasir)

- **AC-07. Uji rujukan lewat website** (±USD 4): pesanan uji dari data Nirmala
  tersimpan (R-13). Lulus bila:
  - nol hitungan diketik model di lembar dan naskah akhir;
  - ≥95% rujukan dikenal pada kiriman pertama penyelidik;
  - pembaca kedua (Fable atau Astra) menilai lembar tidak lebih dangkal daripada
    lembar NV-P93ZQN, mencocokkan 20 fakta acak ke data mentah dengan nol selisih,
    dan nol kesalahan isi dari daftar jenis kesalahan E5;
  - laporan sampai di antrean dan, setelah Kirim, di email penerima;
  - biaya nyata dan waktu tiap langkah tercatat.
- **AC-08. Satu pesanan baru ujung ke ujung** (±USD 5): klinik yang belum pernah
  diuji, dari formulir sampai email sesudah Kirim. Kriteria mutu sama dengan AC-07;
  Yasir menilai laporan setara E5 Orange.

Bila AC-07 gagal karena mutu lembar turun, jalan mundur: penyelidik menulis bebas,
kode mengganti setiap hitungan dengan nilai buku fakta yang cocok (subjek,
pertanyaan, mesin) dan menahan yang tidak bisa dipetakan. Perubahan ini butuh
keputusan Yasir.

## Open questions

Tidak ada yang menahan pembangunan. Dicatat untuk nanti: janji waktu ke pelanggan;
lepas otomatis dan sampel; sepuluh pesanan; skala.

## Implementation notes

- Mekanisme penanda Spec 030 (`slots.ts`: `{F12}`, `{E07:"…"}`) boleh dipakai ulang,
  tetapi kunci harus bisa dibaca penyelidik dan angkanya berasal dari buku fakta R-04,
  bukan dari `count.ts` lama.
- Skrip M6 (`fakta.py`, `render.py`) adalah acuan perilaku, bukan kode produksi.
- Urutan bangun yang disarankan: R-01/R-02/R-04 + AC-01..03 → R-08/R-09 + AC-04/05
  → R-03, R-05..R-07, R-10..R-13 + AC-06 → AC-07 → AC-08.

## Verification record

Belum ada.
