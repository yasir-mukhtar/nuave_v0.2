# Spec 032: Laporan klinik dengan fakta milik kode

> Status: **Approved** oleh Yasir, 5 Desember 2026, sesudah Fable PASS (putaran
> 2–4) dan Astra PASS (putaran 5). Tinjauan: `experiments/laporan-konsultan/m6-pendekatan/50-*` sampai `57-*`.
> Owner: Yasir (founder)
> Updated: 2026-12-06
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
- Antrean lepas untuk Yasir (R-09), status menunggu Yasir (R-14), dan lepas yang
  terikat pada satu versi (R-15).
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
- Yasir menekan **Kirim**: penerima menerima email laporan dengan tautan pribadi;
  PDF versi yang dilepas diunduh dari halaman laporan (R-15). Atau **Ke bengkel**:
  mesin berhenti, laporan diselesaikan di luar engine dan dikirim manual, lalu Yasir
  menutup pesanan dengan **Tutup** (R-14).
- Selama menunggu Yasir, halaman kemajuan tetap menulis "Laporan sedang disiapkan."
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
- Kalimat yang dibuang (R-05) dan bentuk nama yang mengubah angka utama hanya
  dicatat di kartu, tidak menahan, karena setiap laporan di spec ini dilepas Yasir.
  Aturan menahan untuk keduanya ditetapkan bila lepas otomatis dibahas nanti.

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
- frasa: jawaban atau halaman yang memuat tulisan persis tertentu, berupa kata
  (permintaan dari penyelidik, R-05), misalnya `{{chatgpt.frasa:gigi palsu}}`.
  Frasa yang memuat harga atau rating ditolak ("pakai harga atau rating"),
  jadi harga dan rating hanya dihitung dengan satu cara. Angka lain hanya
  boleh berupa jam atau tahun, dan dicocokkan menurut tulisannya, bukan
  nilainya ("08.00" = "08:00"). Nomor telepon belum bisa dihitung atau
  dicari: klaim tentang nomor telepon hanya lewat kutipan;
- harga dan rating: jawaban atau halaman yang menyebut satu harga atau rating,
  dihitung menurut **nilai** yang dibaca kode sekali per bukti, misalnya
  `{{jawaban.harga:650000}}` dan `{{chatgpt.rating:4,9}}`. Harga dihitung bila
  tertulis sendiri atau sebagai ujung rentang ("Rp350.000–650.000" menyebut
  Rp350.000 dan Rp650.000, bukan Rp500.000); "4,9" dan "4.9" sama.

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
  bila perlu (diukur di AC-07 dan AC-08).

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
- hitungan diketik di luar rujukan: pola "N dari M" dengan angka atau kata ("tiga
  dari lima"), dan "N jawaban / N pertanyaan / N kali" dengan angka atau kata. Bukan
  hitungan: rating ("4,8 dari 5", "rating 5 dari 5" di dalam kutipan), angka di
  dalam kutipan yang lolos cek, harga, jam, tanggal, nomor bagian;
- kata mutlak tanpa rujukannya sendiri di klausa yang sama, atau yang bertentangan
  dengan rujukan itu: "sekali pun", "tidak pernah", "tidak ada satu" butuh nilai 0;
  "selalu", "semua jawaban", "setiap jawaban" butuh nilai penuh. Klausa dipisah oleh
  titik, koma, titik koma, "sedangkan", "tetapi", "namun"; rujukan sesudah **koma
  dalam kalimat yang sama** ikut klausa sebelumnya hanya bila bagian sesudah koma itu
  berisi rujukan saja ("…, {{kunci}}."), tetapi
  rujukan dari kalimat lain tidak pernah dipinjam. Teks di dalam kutipan yang lolos
  cek tidak diperiksa kata mutlaknya;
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
- Kartu ada di `/uji/klinik/tinjau/<nomor pesanan>`, hanya terbuka dengan kode uji
  yang sama dengan formulir `/uji/klinik`. Pemberitahuan "Laporan siap ditinjau"
  dikirim ke `NUAVE_FOUNDER_ALERT_EMAIL`, berisi nomor pesanan dan alamat kartu,
  tanpa isi laporan.
- Tombol **Kirim** (hanya bila cek R-08 lulus), **Lanjutkan** dan **Tutup** (R-14),
  dan **Ke bengkel**. Ke bengkel hanya menandai pesanan dan menghentikan mesin; laporan
  diselesaikan di luar engine seperti M5 dan dikirim manual. **Memasukkan laporan
  dari bengkel kembali ke engine di luar cakupan spec ini.**
- Waktu dari kartu dibuka sampai keputusan dicatat.
- Pemberitahuan internal "laporan terkirim" dibuat hanya sesudah layanan email
  menerima pesan.

### R-10. Anggaran

- Pesanan uji dari data tersimpan (R-13) adalah **rangkaian baru**, bukan lanjutan
  pesanan lama: biaya data lama tidak dihitung, dan pesanan ini punya batas uji
  sendiri USD 10. Melanjutkan pesanan lama tetap memakai batas rangkaian yang ada.
- Saat berkas kasus dibekukan, kode menghitung apakah sisa jatah cukup untuk paruh
  laporan memakai biaya nyata terukur ditambah satu pengulangan per panggilan. Bila
  tidak cukup, pesanan masuk antrean sebelum L1.
- Angka gerbang: biaya nyata per langkah dari tabel di `call-table.ts` yang
  diperbarui dari pesanan resep ini (awal: angka `m4/40-data-produksi.md` dan
  `20-uji-gratis.md`), ditambah satu pengulangan per panggilan model.
- Sesudah itu pesanan tidak dihentikan karena biaya di tengah langkah. Satu-satunya
  rem adalah batas pesanan uji (USD 10, atau USD 20 sesudah Lanjutkan, R-14) dan
  batas harian yang ada: sebelum setiap
  panggilan, bila cadangannya akan melampaui batas, pesanan pindah ke status
  menunggu Yasir (R-14) sebelum panggilan itu, tidak gagal. Semua percobaan ulang
  dihitung.
- Cadangan per panggilan memakai perkiraan dari ukuran nyata, bukan batas atas
  yang dua kali lipat; selisih dicatat.

### R-11. Berkas kasus dan cara menjalankan paruh laporan

- Sesudah langkah data, kode membekukan berkas kasus: daftar catatan data pesanan
  beserta sidiknya. Paruh laporan hanya membaca berkas ini.
- Paruh laporan (R-03 sampai R-08) adalah satu fungsi TypeScript yang dijalankan
  engine langkah demi langkah; setiap panggilan model disimpan dan aman diulang.
- Urutan: bekukan berkas kasus → bentuk nama (R-03) → buku fakta (R-04) → L1 (R-05)
  → L3 (R-06) → L5 (R-07) → rakit dan cek (R-08) → antrean (R-09).
- Pemeriksa Qwen L2, L4, L6 dan putaran perbaikan L2 dihapus dari jalur resep.
- Alur ini memakai tanda resep baru pada pesanan uji (misalnya `recipe: "fakta"`).
  Pesanan dengan `recipe: "e5"` yang sudah ada tidak berubah, dan pilihan E5 di
  formulir uji dihapus sesudah AC-08 lulus. Pesanan klinik tanpa resep dan pesanan
  pelanggan biasa tidak berubah.

### R-12. Putar ulang gratis dengan satu program

- Satu perintah (`npm run clinic:replay -- <id-pesanan>`) menjalankan fungsi R-11
  yang sama pada ekspor `.clinic-fixtures/`, sampai halaman laporan, PDF, dan email
  tiruan. Jawaban model diambil dari rekaman bila ada (pesanan yang sudah berjalan
  dengan resep ini), atau dari jawaban contoh yang disimpan bersama tes bila belum.
  Sesudah AC-07, rekaman pesanan itu menjadi set putar ulang tetap.
- Angka acuan di AC-01 (berlaku bila berbeda dengan `20-uji-gratis.md`) disimpan
  sebagai tes; setiap perubahan kode hitung harus mempertahankannya.
- Data mentah tetap di luar Git. Tes CI memakai potongan sintetis; putar ulang data
  nyata adalah gerbang lokal sebelum uji berbayar.

### R-13. Pesanan uji dari data tersimpan

Pilihan di `/uji/klinik` untuk menjalankan paruh laporan dari pesanan tersimpan,
sebagai rangkaian baru (R-10). Syarat pesanan asal: pesanan klinik dengan
`payment_kind = 'test'` (resep apa pun, status apa pun) yang langkah datanya
lengkap, dengan email pemesan yang sama. Ekspor Orange (pesanan Spec 030) hanya dipakai untuk AC-01, bukan untuk R-13.

- **Disalin:** catatan data mentah saja: pertanyaan beku, jawaban ChatGPT dan Google
  (`ask-*`), halaman dan peta situs, fakta situs, profil, volume, logo, halaman
  pilihan dan daftarnya (`recipe-page*`). Urai GLM (`recipe-parse`) boleh disalin
  karena hanya bahan bacaan, bukan sumber angka.
- **Tidak disalin, dihitung ulang:** bentuk nama, merek, hitungan, paket bukti, buku
  fakta, dan semua catatan langkah laporan.
- Tanggal pengamatan diambil dari pesanan asal.
- Tes: daftar jenis catatan yang disalin, tanggal asal terjaga, dan nol panggilan
  data (DataForSEO, Firecrawl) di buku biaya pesanan baru. Kode `resume.ts`
  sekarang ikut menyalin hasil olahan lama; itu diubah.

### R-14. Status menunggu Yasir

- Pesanan resep yang tidak bisa diselesaikan mesin (data kurang lebih dari 10%,
  jatah tidak cukup, batas akan terlampaui, panggilan gagal tiga kali, cek R-08
  gagal, atau tenggat internal terlewati) masuk status **menunggu Yasir**, bukan
  gagal. Status ini menghentikan semua panggilan berbayar, menyimpan alasan, dan
  tidak terkena tenggat atau pembersihan pesanan lama.
- Dari status ini Yasir bisa: **Kirim** (bila ada laporan yang lulus R-08),
  **Ke bengkel**, atau **Lanjutkan** (menjalankan ulang dari langkah terakhir yang
  tersimpan). Bila jatah habis, Lanjutkan menaikkan batas pesanan **sekali** sebesar
  USD 10, sehingga total paling banyak USD 20 per pesanan; menekan dua kali atau
  mengulang tidak menambah lagi. Batas harian tetap berlaku.
- **Tutup**: Yasir menutup pesanan yang selesai di bengkel atau tidak dilanjutkan.
  Pesanan tertutup kembali mengikuti aturan pembersihan biasa. Tidak ada email ke penerima dari
  status ini.
- Tenggat internal pesanan uji (4 jam) hanya berlaku sampai pesanan masuk status
  ini; sesudahnya tenggat dan pembersihan pesanan lama tidak berlaku sampai Yasir
  menekan Kirim atau Tutup.
- Untuk pesanan resep ini, `failOrder` dan email "belum bisa diselesaikan" tidak
  dipakai pada kegagalan mana pun (`clinic_data_missing`, `order_limit`,
  `clinic_step_failed`, tenggat, `report_held`, dan `region_mismatch`). Wilayah
  tanpa cabang juga masuk status ini dengan alasannya, sebelum pertanyaan dikirim;
  memilih wilayah lain di luar cakupan.
- Tes: lihat AC-05.

### R-15. Lepas terikat pada satu versi

- Setiap laporan yang dirakit punya nomor versi. **Kirim** melepas versi yang
  sedang ditinjau Yasir, dan hanya Yasir yang bisa menekannya.
- Tautan pribadi untuk versi itu dibuat **sekali**, sebelum email dikirim, dan
  dipakai ulang oleh setiap percobaan ulang. Klik ganda atau pemulihan sesudah
  gangguan tidak membuat email atau tautan kedua.
- Email berisi tautan pribadi; PDF versi yang dilepas bisa diunduh dari halaman
  laporan. Jalur klinik sekarang (`pdf: false`) diubah untuk ini.

### R-16. Data yang gagal diambil

Jawaban, profil, atau halaman yang gagal diambil hanya muncul sebagai kalimat baku
di bagian batasan, dibuat kode. Kalimat model tidak boleh menyatakan sesuatu "tidak
ada" atau memberi saran berdasarkan data yang berstatus gagal diambil; R-05
(pencarian) menolaknya.

## Failure and recovery

| Keadaan | Perilaku |
|---|---|
| Lebih dari 10% jawaban gagal diambil sesudah diulang | menunggu Yasir (R-14) sebelum L1 |
| Jatah tidak cukup saat berkas dibekukan, atau batas akan terlampaui | menunggu Yasir sebelum panggilan berikutnya |
| Panggilan model gagal teknis | diulang (paling banyak 3 kali per panggilan); lalu menunggu Yasir dengan alasan |
| Tenggat internal terlewati | menunggu Yasir, tidak gagal |
| Wilayah tanpa cabang | menunggu Yasir sebelum pertanyaan dikirim, tanpa email |
| Rujukan gagal sesudah satu pengembalian | kalimat dibuang, dicatat di kartu |
| Cek R-08 gagal | antrean; tombol Kirim tidak tersedia; Ke bengkel |
| Email gagal atau proses berhenti sesudah email | dicoba ulang dengan tautan dan kiriman yang sama (R-15); pemberitahuan "terkirim" hanya sesudah diterima layanan email |

## Evidence, data, privacy, and cost

- Data mentah penyedia tetap di `clinic_records` dan `.clinic-fixtures/` (di luar
  Git). Kartu tinjauan hanya untuk Yasir.
- Tidak ada data pribadi baru yang dikumpulkan.
- Perkiraan biaya per pesanan USD 3,5–4,5 (data 0,74 + urai 0,39 + bentuk nama
  ±0,06 + L1 ±2,1 + L3 ±0,04 + L5 0,5–1,0). Ini perkiraan; angka nyata dicatat.
- Uji berbayar hanya dengan izin Yasir, satu per satu (AC-07, AC-08).

## Acceptance criteria

### Gratis (sebelum uji berbayar)

- **AC-01. Hitungan.** Dengan daftar bentuk nama yang disimpan sebagai berkas tes
  (bukan panggilan model), buku fakta TypeScript pada ekspor Nirmala (NV-P93ZQN) dan
  Orange menghasilkan angka acuan `20-uji-gratis.md`: Nirmala tanpa nama 15 dari 70
  (7 dari 70 tanpa varian), Ringkasan AI Google 6 dari 30, ortodonti 3 dari 5,
  CariBisnis N1 5 dari 5, Damessa P2 5 dari 5, FDC 44 dari 70 (jawaban `C-H1-5`
  hanya memuat FDC di kartu, jadi tidak dihitung: contoh tetap bahwa R-02 juga
  berlaku untuk pesaing); Orange 35 dari 36 sel tabel E5 sama, dan sel ke-36
  (Ringkasan AI Google, "... menerima asuransi apa saja") 4 dari 5 karena sebutan
  kelima hanya label tautan.
- **AC-02. Kesalahan lama, satu per satu.** Pada putar ulang, setiap kesalahan di
  bawah dimasukkan dengan sengaja ke lembar atau naskah contoh, dan hasilnya harus
  seperti tertulis:

  | Kesalahan | Sumber | Aturan | Hasil yang diharapkan |
  |---|---|---|---|
  | "9 dari 70" (alamat situs ikut terhitung) | `m5-nirmala-selesai/README.md` | R-01, R-05 | tidak bisa ditulis: hitungan hanya lewat rujukan, rujukan bernilai 7/15 |
  | "biaya scaling 3 dari 5 sebagai Klinik Gigi Nirmala" (seharusnya 5) dan daftar buktinya | `m4/38-lanjutan-tertahan-l2.md` tanda 2–3 | R-03, R-04 | tidak bisa ditulis; rujukan bernilai 5 dari 5 |
  | "kartu klinik tidak memuat Nirmala" | `m4/38` tanda 4 | R-04 (kartu) | tidak bisa ditulis; rujukan kartu bernilai sebenarnya |
  | "ortodonti 4 dari 5" (seharusnya 3) | `20-uji-gratis.md` | R-05 | tidak bisa ditulis |
  | "satu jawaban memakai Rp269.000" (seharusnya dua) | `m3-nirmala/pembaca-kedua-fable.md` no. 2 | R-04 (harga), R-08 | hitungan diketik ditahan; rujukan `harga:269000` bernilai 2 |
  | Kutipan situs ditulis sebagai kalimat ChatGPT | Spec 031 §5 | R-05, R-08 | ditahan: kutipan tidak ada di bukti yang disebut |
  | "Artikel Espos terpotong" / "kami tidak tahu dari mana Rp12.000.000" | `m5` README; `m3` no. 1 | R-05 (pencarian) | permintaan ditolak, tempat teks dikembalikan |
  | "Kami tidak menemukan profil Google" padahal data kita gagal | `m3` no. 3 | R-02 (gagal diambil), R-16 | kalimat baku batasan saja; tidak boleh jadi saran |
  | "Ringkasan AI Google tidak menyebut sekali pun", rujukan 6 dari 30; "selalu" 0 dari 5; "tidak pernah" 5 dari 5; "Klinik selalu disebut" tanpa rujukan | `20-uji-gratis.md`, `52-astra-spec032-r2.md` | R-08 (kata mutlak) | ditahan; "tidak pernah" dengan 0 dari 5 tidak ditahan; "A selalu disebut (5 dari 5), B tidak pernah disebut (0 dari 5)" tidak ditahan; "Klinik selalu disebut. {{rujukan}} jawaban memuat harga." ditahan (rujukan kalimat lain tidak dipinjam); "Klinik selalu disebut, {{harga}} jawaban memuat harga." ditahan walaupun rujukan harga bernilai 5 dari 5 (bagian sesudah koma bukan rujukan saja); kata mutlak di dalam kutipan ("klinik selalu buka sampai 21.00") tidak ditahan |
  | "ChatGPT menjawab dari data peta"; "juga" dan "sama persis" yang tidak berlaku | `m5` README; `20-uji-gratis.md` | **dikecualikan dari kode** | tugas pembaca R-07 dan Yasir; kalimat bertanda dugaan tampil di kartu |

- **AC-03. Uji fakta Astra.** Satu jawaban dihapus dari berkas: penyebut turun.
  Sumber dua kutipan ditukar: cek menahan.
- **AC-04. Pengiriman.** Dari laporan Nirmala tersimpan, putar ulang sampai halaman
  pribadi, PDF, dan email tiruan; proses diputus sesudah PDF dan sesudah email lalu
  dilanjutkan: satu email, tautan tetap berlaku, PDF terbuka dengan kedua lampiran,
  nol panggilan data atau model.
- **AC-05. Antrean dan status menunggu.** Dalam mode sintetis: laporan lulus dan
  laporan tertahan sama-sama masuk antrean; Kirim tidak tersedia untuk yang
  tertahan; penerima tidak menerima apa pun sebelum Kirim; tidak ada email "gagal".
  Data kurang, jatah habis, dan tenggat terlewati berakhir di menunggu Yasir tanpa
  panggilan berbayar sesudahnya; wilayah tanpa cabang berhenti sebelum pertanyaan
  dikirim; Lanjutkan berjalan dari langkah terakhir dan batas naik sekali saja
  (klik ganda tidak menambah); Ke bengkel menghentikan mesin tanpa email ke
  penerima; Tutup mengembalikan pesanan ke aturan pembersihan; kartu menolak akses
  tanpa kode uji.
- **AC-05b. Satu kiriman per versi.** Kirim ditekan dua kali, dan proses diputus
  sesudah layanan email menerima pesan lalu dilanjutkan: penerima mendapat satu
  email, tautannya membuka versi yang dilepas, dan PDF versi itu bisa diunduh dan
  dibuka dari sisi penerima.
- **AC-06. Alur gratis.** Putar ulang paruh laporan pada berkas kasus Nirmala dengan
  jawaban model contoh (bukan model sungguhan): daftar bentuk nama yang disimpan
  sebagai berkas tes, lembar contoh berujukan (berangkat dari
  `m6-pendekatan/uji3/lembar-rujukan.md`), naskah dan pasangan pembaca contoh, berjalan dari berkas kasus sampai
  PDF dan email tiruan tanpa campur tangan. Batas waktu panggilan diukur di AC-07
  dan AC-08, bukan di sini. Tanda kata mutlak pada lembar contoh dihitung dan dibaca satu per
  satu; tanda palsu dicatat dan aturannya dibetulkan sebelum AC-07.
- **AC-06b.** `npm run verify` lulus.

### Berbayar (masing-masing dengan izin Yasir)

- **AC-07. Uji rujukan lewat website** (±USD 4, rangkaian baru dengan batas USD 10):
  pesanan uji dari data Nirmala tersimpan (R-13). Lulus bila:
  - nol hitungan diketik model di lembar dan naskah akhir;
  - ≥95% rujukan dikenal pada kiriman pertama penyelidik;
  - pembaca kedua (Fable atau Astra) menilai lembar tidak lebih dangkal daripada
    lembar NV-P93ZQN, mencocokkan 20 fakta acak ke data mentah dengan nol selisih,
    dan nol kesalahan isi dari daftar jenis kesalahan E5;
  - laporan sampai di antrean dan, setelah Kirim, di email penerima;
  - biaya nyata dan waktu tiap langkah tercatat, dan tidak ada panggilan model yang
    memakai lebih dari 80% batas waktunya (bila ada, lembar dipecah sebelum AC-08).
    Batas waktu panggilan 240 detik, jadi setiap panggilan selesai dalam ≤192 detik,
    diukur sejak permintaan dikirim sampai jawaban lengkap diterima; percobaan yang
    melewatinya tetap dihitung walaupun jawabannya tersimpan (keputusan Astra,
    `m6-pendekatan/91-astra-batas-waktu.md`);
  - nol panggilan DataForSEO atau Firecrawl, dan tanggal pengamatan sama dengan
    pesanan asal.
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

- **PR E1 (6 Desember 2026), tabel bukti.** Satu tabel bukti dari berkas kasus
  beku (`evidence-table.ts`): `C-`, `G-`, `H-` (halaman resep), `P-` (profil),
  dengan teks utuh, jenis sumber, label, dan status ambil (`terambil`, `gagal`,
  `tidak_muncul`). Cek kutipan, fakta `frasa`, dan pencarian (`cari`) hanya
  membaca tabel ini. Kutipan dari bukti berstatus `gagal` selalu ditolak (R-16).
  Merek masuk sidik berkas kasus; sidik diperiksa sebelum panggilan bentuk nama,
  saat langkah laporan mulai, dan sesudah setiap Lanjutkan (`case_changed`).
  Panen bentuk nama yang melewati 400 potongan dicatat di kartu. Sesudah
  tinjauan Fable (`74-fable-pr262.md`, dua putaran): `frasa` dan `cari` memakai
  satu pencocok (`phrase-match.ts`) dengan satu aturan: **angka dibandingkan
  menurut nilainya, bukan tulisannya** ("300.000" = "Rp300.000" = "Rp300 ribu";
  "Rp269.000,00" = "Rp269.000"; "269.000" bukan bagian "Rp269.000.000"), kata
  harus utuh ("IDI" tidak ada di "pendidikan"), dan frasa tanpa angka yang
  kurang dari tiga huruf ditolak sebagai kesalahan; `cari` hanya menerima indeks
  seluruh berkas kasus (jawaban beserta
  tautan dan kartunya, halaman resep, semua isi profil, semua halaman situs
  yang dijelajahi); `{{…|x}}` berpenyebut nol menahan seperti bentuk penuh. Angka AC-01
  pada ekspor Nirmala tetap (15/70, 7/70 tanpa varian, Google 6/30, FDC 44/70).
- **PR E1b (6 Desember 2026), angka dibaca sekali.** Batas C dan D putaran 3
  Fable dibereskan dengan memisahkan "mencari tulisan" dari "menghitung nilai"
  (arahan Astra, `75-astra-angka.md`). Pembaca angka (`numbers.ts`) membaca
  setiap bukti sekali menjadi daftar angka: jenis (`harga`, `rating`,
  `angka_lain`, `ambigu`), nilai tunggal atau dua ujung rentang dengan Rp dan
  satuan berlaku untuk keduanya ("Rp5–13 juta" = Rp5 juta sampai Rp13 juta,
  bukan lima rupiah), skala rating, nomor bukti, letak, dan teks asli. Titik
  desimal dan titik ribuan dibedakan dari angka dan konteksnya ("4.9" rating =
  4,9; "Rp1.500.000" ribuan); jam, telepon, tahun, nomor alamat, dan jumlah
  ulasan tidak pernah menjadi harga. Kunci baru `harga:` dan `rating:` (R-04);
  `frasa` dan pencarian tulisan `cari` untuk kata. Angka di dalamnya hanya
  diterima bila pembaca angka menggolongkannya jam atau tahun, dan dicocokkan
  menurut tulisannya ("08.00" = "08:00"), tidak pernah menurut nilai. Angka
  lain, termasuk angka polos ("2100000"), ditolak dengan petunjuk jalannya
  (harga/rating, atau "hanya jam atau tahun"), jadi harga dan rating hanya
  dihitung dengan satu cara. **Nomor telepon belum bisa dihitung atau
  dicari** (putaran 3 Fable 77, pilihan 2): frasa yang memuatnya ditolak
  dengan petunjuk "pencarian nomor telepon belum tersedia", dan klaim tentang
  nomor telepon hanya lewat kutipan. Pembaca angka tetap mengenali telepon
  (termasuk "021-7760277", "021 7777 888", "+62 …", "628…") supaya tidak
  pernah menjadi harga; gerbang lokal memeriksa jenis dan alasannya terhadap
  semua potongan telepon di acuan (Nirmala 433, Orange 324, nol selisih).
  Angka berbentuk jam di klausa rating ("Rating 4.50") menjadi rating atau
  `ambigu`, tidak pernah jam. `cari` mencari nilai lewat daftar angka yang sama
  di seluruh kasus. Angka di dalam alamat situs tidak dibaca. Hitungan yang bisa berubah karena angka `ambigu`
  berstatus **belum dapat dipastikan** dan kalimatnya ditahan; klaim "tidak
  ada" (nilai 0) juga ditahan bila ada bukti di lingkupnya yang gagal diambil
  (R-16) atau yang menyebut nilai itu dalam bentuk "-an" dengan ejaan apa pun
  ("Rp2,9 jutaan", "Rp1.9 juta-an", "Rp350.000-an"; bentuk ini tidak dihitung
  sebagai nilainya, keputusan 6 Desember 2026). Angka yang tidak pasti menjadi
  `ambigu`, tidak pernah `angka_lain`: `angka_lain` hanya dengan tanda pasti
  bukan harga (telepon, jam, tahun, persen, nomor daftar, nomor alamat, kata
  hitungan yang menempel seperti "19.282 ulasan"), dan tanda harga di klausa
  yang sama (Rp, harga, biaya, tarif, mulai, cuma, hanya, ribu, juta) membuat
  angka itu harga atau `ambigu`. Salah ketik ("Rp7.500.00") ditahan untuk kedua
  bacaannya. Desimal kecil di klausa yang menyebut rating tidak pernah menjadi
  satuan ("turun ke 4,7 tahun ini" menjadi `ambigu`); angka sesudah "Rp"
  tidak pernah dianggap bagian alamat situs ("Rp300.000.Id card"); "-an"
  sesudah spasi ("Rp300.000 an") juga kira-kira. Putaran 2 dan 3 sesudah
  tinjauan Fable `77-fable-pr263.md` (FAIL, lalu PASS).
  **Batas yang diketahui:** bilangan yang ditulis dengan kata ("sejuta", "dua
  ratus lima puluh ribu", "setengah juta") tidak dihitung sebagai harga.
  Bentuk sederhana dibaca nilainya hanya untuk menahan klaim "tidak ada"
  tentang nilai itu; bentuk yang lebih rumit tidak dibaca sama sekali, jadi
  "tidak ada" tidak boleh bersandar pada ketiadaan angka seperti itu. Garis lulus:
  daftar acuan Fable (`76-fable-acuan-angka.md`, dibuat terpisah dari pembaca)
  untuk Nirmala dan Orange. Untuk setiap harga dan rating di acuan dan setiap
  lingkup (ChatGPT, Google, halaman, jawaban), daftar nomor bukti kode sama
  persis dengan acuan: 908 daftar Nirmala dan 472 daftar Orange, nol selisih.
  Dari 7.605 potongan acuan, semua tercatat; lima dibaca berbeda dan tidak
  mengubah daftar mana pun: "Harga 2025 Mulai 820.000" di iklan rental mobil
  (kode harga, acuan ambigu) dan "23.487+ pasien" (kode jumlah, acuan ambigu),
  yang keduanya diterima Fable; serta tiga "19 ribu+ ulasan" Orange tanpa
  rating di depannya (kode ambigu karena "ribu" tanda harga, acuan jumlah
  ulasan; arah aman). Rating 4,9 di jawaban Nirmala: 53, sama untuk
  "4,9" dan "4.9". `frasa`, `harga`, `rating`, dan `cari` belum dipakai jalur
  hidup; itu bagian E3.
- **Penyimpangan R-04 yang disengaja:** "disebut pertama" untuk Ringkasan AI
  Google belum dihitung. Kuncinya terbaca "tidak dikenal" (tidak pernah 0 diam-diam),
  dan kamus untuk penyelidik menyebut hal ini. Fakta `frasa` dihitung per mesin
  atau per kode pertanyaan, belum per kelompok (bernama, tanpa nama).
- **PR E2 (6 Desember 2026), rakit dan cek.** Satu fungsi `periksa`
  (`periksa.ts`) dipakai di L1, L3, setiap pasangan L5, dan rakit. Di tahap
  rakit kode memasang tabel per pertanyaan, tabel merek, daftar situs,
  tiruan Ringkasan AI Google, Lampiran A (beserta bentuk nama dan kalimat baku
  data gagal) dan Lampiran B dari tabel bukti (`fakta-rakit.ts`). Catatan
  `report` selalu disimpan bersama hasil R-08 di badannya, jadi hasil itu
  terikat pada versinya dan laporan tertahan terbaca di kartu. Kirim (kartu
  dan server) butuh R-08 lulus dan PDF versi itu sudah dicetak lewat
  `/r/print` dengan kode cetak khusus versi, lalu dibuka: berkas terbuka dan
  penanda Lampiran A dan B ada di daftar isi PDF (`proof-pdf.ts`). Langkah
  L1/L3/L5 (`fakta-report.ts`) memakai jawaban model dari luar; di PR ini
  hanya jawaban contoh (`npm run clinic:replay`). Jalur engine `fakta` belum
  dipindah (PR E5), jadi laporan dari jalur E5 belum punya hasil R-08 dan
  belum bisa dikirim. Sesudah tinjauan Fable (`78-fable-pr264.md`) dan Astra
  (`79-astra-monitor-4.md`): "salah satu jawaban" tetap hitungan diketik
  (lembar contoh memakai rujukan); pasangan pembaca yang menghapus bagian
  wajib dibatalkan, dan pasangan yang mengganti rujukan ditandai di kartu;
  kartu menampilkan bukti yang masih berdiri per saran; label kutipan
  menyebut teks pertanyaan, bukan kodenya; cetak bukti PDF yang gagal bisa
  diulang (Cetak ulang PDF), dan hanya cetak bukti yang memakai `tagged` dan
  `outline` (unduhan PDF penerima tidak berubah). Opsi itu belum dicoba di
  Browser Run sungguhan.
