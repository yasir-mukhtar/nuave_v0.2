# Spec 031: Laporan klinik sekualitas E5, lewat website

> Status: **Approved** oleh Yasir pada 4 Desember 2026: isian pelanggan,
> rencana ini sebagai Spec 031, dan plafon biaya M1–M3 sekitar USD 6,5.
> Jalur masuk pelanggan: langsung di website v2.nuave.ai (bagian 13).
> Owner: Yasir (founder)
> Updated: 2026-12-04 (sesudah M2)
> Amends: [Spec 030](../030-clinic-report-bounded-analysis/SPEC.md) dan
> [Spec 029](../029-clinic-report-pipeline/SPEC.md) Part B (analisis,
> penulisan, pemeriksaan). Pengambilan data (Part A) dan pengiriman (Part C)
> tetap, dengan perubahan di bagian 4.
> Disusun Opus, ditinjau dan disetujui Astra dan Fable. Rekam diskusi:
> [`experiments/laporan-konsultan/rencana/`](../../experiments/laporan-konsultan/rencana/)
> dan [`konsultasi/`](../../experiments/laporan-konsultan/konsultasi/).
> Isian pelanggan: [`ISIAN.md`](./ISIAN.md).
> Acuan mutu: laporan E5 Orange versi 2
> ([`experiments/laporan-konsultan/e5-orange/`](../../experiments/laporan-konsultan/e5-orange/))
> dan skill [`laporan-klinik`](../../.agents/skills/laporan-klinik/SKILL.md).

## 1. Tujuan dan ukuran lulus

Pesanan dari website menghasilkan laporan yang dinilai Yasir setara E5 Orange
versi 2, tanpa campur tangan manusia, berulang kali.

Lulus kalau, pada pesanan yang menghasilkan laporan (set uji Orange dan
Nirmala, lalu tiga pesanan nyata):

- Yasir menilai laporannya setara E5 versi 2 dalam isi dan cara bertutur;
- nol angka atau kutipan yang salah menurut pemeriksaan kode, dan pembaca
  kedua mencocokkan 20 angka dan kutipan acak per laporan ke data mentah
  dengan nol selisih;
- nol kesalahan isi yang ditemukan pembaca kedua (Astra atau Fable) dari
  daftar jenis kesalahan E5;
- biaya nyata dan biaya terburuk per pesanan paling banyak USD 5 (Yasir,
  4 Desember 2026, sesudah M2);
- waktu dari persetujuan sampai email di bawah 45 menit.

Damessa adalah uji penjaga wilayah. Damessa lulus kalau pesanan berhenti
sebelum pertanyaan dikirim dan pelanggan bisa memilih wilayah yang benar.
Orange harus lolos penjaga itu.

## 2. Ruang lingkup

**Masuk:**

- Pembetulan hitungan penyebutan.
- Bahan bukti per pertanyaan, termasuk halaman pesaing.
- Penyelidik, pemeriksa lembar, penulis, penyunting, perakitan (menggantikan
  analis berbasis aturan, unit, penulis per bagian, pemeriksa Qwen dua arah).
- Lampiran A, Lampiran B, gambar Ringkasan AI Google, PDF.
- Isian pelanggan sesuai `ISIAN.md` (bagian A di
  formulir, bagian B konfirmasi yang tidak menahan pesanan, penjaga wilayah).
- Panel pertanyaan beku: 16 pertanyaan inti dari templat, 2 slot layanan,
  disimpan per klinik.
- Profil Google cabang klinik sendiri.
- Set uji beku dan alat menjalankannya.

**Tidak masuk:**

- Pembayaran dan desain ulang halaman depan.
- Halaman `/uji/klinik` tetap untuk set uji. Pelanggan nyata masuk lewat
  website v2.nuave.ai (bagian 13).
- Skala ribuan pesanan bersamaan (dikerjakan sesudah rencana ini lulus).
- Klinik di luar Jabodetabek dan jenis usaha selain klinik gigi.

## 3. Alur pesanan

```
Formulir: situs, nama, wilayah, email, A1 layanan, A2 keputusan
  → baca situs → penjaga wilayah (tahan kalau tidak ada cabang di wilayah)
  → tawarkan konfirmasi B (tidak menahan)
  → 18 pertanyaan dari templat + slot layanan → tanya 5× ChatGPT dan Google
  → hitung, profil (termasuk cabang sendiri), volume
  → bukti per pertanyaan + halaman pesaing
  → L1 penyelidik → L2 periksa lembar → L3 penulis → L4 periksa laporan
    → L5 penyunting → L6 periksa naskah akhir → L7 rakit PDF
  → email ke pelanggan, salinan ke Yasir
```

Setiap langkah tetap memakai penjadwal satu langkah per menit, menyimpan hasil
di `clinic_records`, dan aman diulang bila mati di tengah jalan. Satu-satunya
status tunggu baru adalah penjaga wilayah.

## 4. Langkah data yang diubah

### D1. Hitungan penyebutan dibetulkan

- Masalah: untuk "promo scaling" Orange, engine menghitung 3, teks jawaban 2.
- Kerja: telusuri penyebab di `count.ts` dan `brands.ts` (dugaan: pencocokan
  item jawaban atau varian nama), betulkan, tambah tes dari data Orange.
- Tetapkan dulu arti "disebut". `count.ts` menghitung nama di teks dan di
  daftar klinik lokal yang ditampilkan ChatGPT (sesuai Spec 029). Telusuri
  jawaban Orange yang membuat selisih 3 dan 2. Kalau penyebabnya daftar lokal,
  simpan dan tampilkan dua hitungan terpisah: disebut di teks, dan muncul di
  daftar lokal.
- Lulus: hitungan teks engine sama dengan hitungan per teks untuk ke-18
  pertanyaan Orange, Nirmala, dan Damessa.

### D1b. Panel pertanyaan beku

- Templat 16 pertanyaan inti untuk klinik gigi, ditambah 2 slot layanan dari
  A1 (atau layanan yang paling ditonjolkan situs).
- Menggantikan pembuatan pertanyaan oleh GLM di setiap pesanan.
- Panel disimpan per klinik dan dipakai lagi saat cek ulang.

### D2. Bahan bukti per pertanyaan

Untuk setiap pertanyaan, kode menyusun satu blok bukti:

- teks pertanyaan dan kodenya;
- untuk setiap jawaban ChatGPT: nomor bukti (misalnya `C-H1-3`), klinik yang
  disebut beserta urutannya, kalimat tentang klinik pelanggan, situs yang
  dikutip;
- Ringkasan AI Google: muncul atau tidak, nomor bukti, klinik yang disebut;
- hitungan dari D1.

Ringkasan per jawaban memakai urai GLM seperti E4 (klinik, urutan, peran,
kutipan). Kutipan yang tidak cocok persis dengan teks asli dibuang.

### D2b. Profil Google cabang sendiri

Profil Google setiap cabang di wilayah diambil dengan nama cabang dari situs
(atau dari konfirmasi B). Kalau tidak ditemukan, pemeriksaan kode melarang
klaim tentang rating dan ulasan klinik sendiri kecuali dikutip dari jawaban
AI.

### D3. Halaman yang dibaca

- Situs klinik: halaman yang dikutip AI, ditambah halaman harga, lokasi,
  asuransi bila ada di peta situs. Sudah sebagian ada di pembacaan situs.
- Pesaing: untuk setiap pertanyaan tanpa nama, situs pesaing yang paling
  sering dikutip; dari semua itu, paling banyak 6 halaman berbeda, diurutkan
  menurut jumlah pertanyaan yang mengutipnya.
- Dibaca lewat pembaca halaman yang sudah ada (Firecrawl). Halaman yang gagal
  dicatat sebagai "gagal dibuka" dengan alasannya.
- Setiap halaman diberi nomor bukti (`H-…`) dan dipotong ke bagian yang relevan
  (paling banyak 6.000 karakter per halaman).

## 5. Langkah laporan

| Langkah | Siapa | Masukan | Keluaran | Batas |
|---|---|---|---|---|
| L1 Penyelidik | Opus 5.5, satu panggilan + satu susulan | bukti D2, halaman D3, hitungan, isian pelanggan, `aturan-tulis.md`, contoh emas (tanpa lembar E5 selama uji Orange) | lembar temuan Markdown, setiap angka dan kutipan bertanda nomor bukti | masukan ≤ 90 ribu token, keluaran ≤ 14 ribu; susulan ≤ 10 jawaban/halaman utuh |
| L2 Periksa lembar | kode, lalu Qwen 4 Max | lembar + bukti | daftar masalah | gagal → penyelidik memperbaiki dengan daftar masalah, paling banyak dua kali, dan sesudah setiap perbaikan seluruh lembar diperiksa lagi; masih gagal → tahan (Yasir, 5 Desember 2026) |
| L3 Penulis | GLM 5.3 Flash | lembar bersih, `aturan-tulis.md`, contoh emas | laporan Markdown | satu draf; ulang sekali bila gagal L4; batas waktu dibuktikan di M2 |
| L4 Periksa laporan | kode | laporan + lembar | angka, kutipan, kata terlarang | gagal → L3 ulang sekali; gagal lagi → tahan |
| L5 Penyunting | Opus 5.5 | laporan, lembar, daftar pemindaian bagian 12 | pasangan ganti teks | ≤ 30 pasangan |
| L6 Periksa naskah akhir | kode, lalu Qwen 4 Max | naskah yang akan dikirim, bukti yang dirujuknya, isian A2 | pemeriksaan L4 ditambah empat jenis kesalahan L2 | gagal → tahan; tidak kembali ke draf sebelumnya |
| L7 Rakit | kode | laporan, bukti | Lampiran A (templat), Lampiran B, gambar Ringkasan AI Google, PDF | PDF gagal dibuka atau lampiran hilang → tahan |

### Pemeriksaan kode (L2, L4, L6)

- Setiap angka di laporan ada di lembar; setiap angka di lembar ada di
  hitungan atau di bukti bernomornya.
- Setiap kutipan ada persis di bukti bernomornya, dan sumbernya benar (kalimat
  situs tidak boleh ditulis sebagai kalimat ChatGPT).
- Pasangan "x dari y" cocok dengan pertanyaan dan kliniknya.
- Kata terlarang dari tabel kata `aturan-tulis.md`.
- Bagian wajib ada di naskah: judul dengan kota, "Klinik yang kami periksa",
  tabel per pertanyaan, tiga hal yang perlu dikerjakan. Jawaban atas keputusan
  pemilik wajib hanya bila A2 diisi.
- Sesudah L7: PDF terbuka, dan Lampiran A dan B ada, sebelum email dikirim.

### Pemeriksaan lembar oleh model (L2)

Qwen 4 Max membaca lembar dan bukti, dan hanya mencari empat jenis kesalahan:

1. generalisasi dari satu contoh ("klinik pesaing" padahal satu klinik);
2. klaim tanpa nomor bukti, termasuk penilaian "benar" atau "sesuai";
3. pola ditulis sebagai sebab yang pasti;
4. bagian tanpa simpulan, atau jawaban atas keputusan pelanggan yang hilang.

Penjelasan, contoh, dan "artinya" tidak dianggap kesalahan. Pemeriksa ini diuji
dulu dengan tujuh kesalahan E5 dan sepuluh tafsiran sah dari lembar E5 versi 2:
lulus kalau menangkap 7 dari 7 dan menandai paling banyak 1 dari 10.

### Batas waktu

Engine memutus panggilan model biasa sesudah 180 detik dan panggilan analis
sesudah 270 detik (`providers.ts`), dan satu langkah klinik dibatasi beberapa
menit (`runner.ts`). Di E5, draf GLM butuh 106 sampai 336 detik, dan analis
Opus untuk Orange pernah terputus lewat 300 detik. Karena itu lama setiap
panggilan dicatat di M2. Kalau L1 atau L3 lewat batas, keduanya dipecah
(misalnya lembar per kelompok bagian, laporan per dua bagian) sebelum M3,
dan resep yang dibekukan di M3 sudah memakai pecahan itu.

### Gambar Ringkasan AI Google

Kode memilih Ringkasan AI Google yang menyebut klinik pelanggan (bila ada),
atau yang paling relevan dengan cerita utama. Isinya disalin, nama klinik
pelanggan disorot, lalu dirender menjadi gambar dengan templat
`mockup-ringkasan-ai.html`.

## 6. Sumber aturan

- `aturan-tulis.md` di skill `laporan-klinik` dikirim apa adanya ke L1, L3,
  dan L5. Engine membacanya saat build, bukan salinan.
- Contoh lembar E5 versi 2 disamarkan namanya, disimpan sebagai acuan lembar,
  seperti contoh emas.
- Komentar baru Yasir masuk lewat skill, lalu set uji dijalankan ulang.

## 7. Penahanan dan kegagalan

Pesanan ditahan, tidak dikirim, dan Yasir diberi tahu kalau:

- lembar masih gagal L2 sesudah dua kali diperbaiki;
- sebuah putaran pemeriksa gagal karena gangguan teknis tiga kali berturut-turut
  ("pemeriksaan belum lengkap"). Gangguan teknis tidak dihitung sebagai masalah
  mutu: putaran itu diulang, dan laporan hanya lolos kalau kedua putaran
  selesai dan terbaca (Yasir, 5 Desember 2026);
- laporan gagal L4 dua kali;
- naskah akhir gagal L6;
- tidak ada cabang di wilayah yang dipilih (pelanggan diminta memilih
  wilayah lain);
- lebih dari 10% jawaban gagal diambil (aturan yang sudah ada);
- biaya terburuk yang tersisa tidak cukup untuk langkah berikutnya.

Pelanggan menerima email "laporan Anda sedang kami periksa ulang".

## 8. Set uji dan gerbang mutu

- Set uji: data tersimpan Orange (2 Desember, jaringan besar), Nirmala
  (satu cabang, data lebih tipis), dan Damessa (uji penjaga wilayah), ditambah
  isian rekaan yang dicatat.
- Alat: satu perintah menjalankan L1–L7 pada satu klinik dari data tersimpan,
  dengan model sungguhan, dan menyimpan semua keluaran.
- Setiap perubahan aturan, model, atau langkah: jalankan ketiganya. Yasir
  membaca satu, Astra atau Fable membaca dua dengan daftar jenis kesalahan.
- Sesudah lulus: Yasir menerima salinan semua laporan sampai ia bilang cukup,
  lalu sampel satu dari sepuluh.

## 9. Biaya dan waktu (perkiraan, diukur di M2)

| Bagian | USD |
|---|---|
| Data (sudah ada) | 0,80 |
| Urai jawaban GLM | 0,30 |
| Halaman pesaing | 0,05 |
| L1 penyelidik (90 ribu masuk, 14 ribu keluar, plus susulan) | 0,70–0,90 |
| L2 Qwen | 0,10–0,15 |
| L3 satu draf, plus ulang | 0,01–0,02 |
| L5 penyunting | 0,20–0,30 |
| L6 Qwen | 0,05–0,10 |
| **Jumlah** | **sekitar 2,3–2,6** |

Waktu tambahan langkah laporan: sekitar 15–20 menit. Tarif GLM 5.3 Flash
ditambahkan ke `call-table.ts`, dan biaya terburuk dihitung ulang termasuk
susulan L1 dan semua percobaan ulang, tetap di bawah USD 5.

## 10. Urutan kerja

| Tahap | Isi | Lulus | Bayar |
|---|---|---|---|
| M0 | D1 arti "disebut" dan hitungan dibetulkan, tes | sama dengan hitungan teks di tiga klinik | tidak |
| M1 | Uji pemeriksa lembar (7 kesalahan, 10 tafsiran sah) | 7/7 tertangkap, ≤1/10 salah tanda | < USD 0,50 |
| M2 | Penyelidik dan penulis otomatis pada Orange, tanpa lembar E5 di masukan | cerita utama E5, ≥6 dari 8 temuan, dan jawaban atas keputusan pemilik yang didukung bukti; lama dan biaya tiap panggilan tercatat | < USD 2 |
| M3 | Resep dibekukan (termasuk pecahan bila perlu), rantai L1–L7 pada Nirmala; Damessa untuk penjaga wilayah | Yasir menilai Nirmala setara; pembaca kedua nol kesalahan isi dan nol selisih pada 20 cek acak | < USD 4 |
| M4 | Bangun ke engine: D1b, D2, D2b, D3, L1–L7, isian A dan B, penjaga wilayah; sambungkan alur pesanan v2.nuave.ai dengan pengaman bagian 13 | pesanan uji dari `/uji/klinik` dan dari v2.nuave.ai sampai PDF di email | < USD 5 |
| M5 | Tiga pesanan nyata lewat v2.nuave.ai, dengan pengaman bagian 13 | ukuran lulus bagian 1 | < USD 10 |

M0–M3 dikerjakan dengan skrip di `experiments/`, memakai data tersimpan,
supaya resep teruji sebelum masuk engine.

## 11. Yang belum diketahui

- Apakah satu panggilan Opus dengan bukti per pertanyaan menemukan cerita
  setajam E5 (diuji di M2).
- Klinik kecil berdata tipis (diuji di M3 dengan Nirmala).
- Batas waktu panggilan dan langkah (diukur di M2, dipecah sebelum M3 bila
  perlu).
- Apakah Qwen cukup sebagai pemeriksa lembar (diuji di M1).

## 12. Keputusan Yasir (4 Desember 2026)

1. Isian pelanggan sesuai `ISIAN.md`: setuju.
2. Rencana ini menjadi Spec 031: setuju.
3. Plafon biaya M1–M3 sekitar USD 6,5: setuju.
4. Jalur masuk pelanggan nyata: "di website aja langsung, v2.nuave.ai.
   Usulin mitigasinya kalau perlu." Pengaman di bagian 13.

### Keputusan Yasir sesudah M2 (4 Desember 2026)

Hasil M2: `experiments/laporan-konsultan/m2-penyelidik/README.md`. Yasir:
"Saya ga yakin trim evidence pack mengantarkan kita pada kualitas yang
diharapkan. Kalau isunya di biaya, naikkan dulu, fleksibel aja, goalnya
laporan dengan standar emas bisa durable replicable scalable. 5 USD maks masih
ok lah. Pecah panggilan penyelidik dan penulis oke. Baca halaman yang ada harga
oke."

1. Paket bukti tidak dipangkas. Plafon biaya per pesanan USD 5.
2. Panggilan penyelidik (L1 tahap B) dan penulis (L3) masing-masing dipecah
   dua, supaya setiap panggilan selesai di bawah batas waktu engine.
3. D3: halaman situs klinik sendiri yang memuat harga (angka "Rp") selalu
   dibaca, selain halaman yang dikutip AI.

## 13. Jalur masuk v2.nuave.ai dan pengamannya

Pesanan pelanggan masuk lewat alur pesanan yang sudah ada di v2.nuave.ai.
Isian bagian A ditambahkan ke formulir itu, dan konfirmasi bagian B ke halaman
kemajuan pesanan. Pengaman yang diusulkan, semuanya bisa dilepas satu per satu
sesudah terbukti:

1. **Saklar resep.** Resep baru hanya dipakai untuk klinik gigi di wilayah
   Jabodetabek dalam daftar `areas.ts`. Pesanan lain mengikuti alur lama.
   Satu pengaturan server mematikan resep baru untuk semua pesanan baru.
2. **Daftar email tetap dipakai sampai M5 lulus.** Selama M4 dan M5 hanya
   alamat di `NUAVE_ORDER_EMAIL_ALLOWLIST` yang bisa memesan, termasuk tiga
   klinik nyata yang dipilih Yasir.
3. **Tahan sebelum kirim untuk 10 laporan pertama.** Laporan yang lulus semua
   pemeriksaan dikirim ke Yasir dulu dengan tombol "Kirim ke pelanggan".
   Selama masa ini, halaman pesanan menulis bahwa laporan dikirim paling
   lambat 24 jam. Sesudah 10 laporan tanpa koreksi, penahanan dilepas dan
   Yasir menerima salinan seperti biasa.
4. **Plafon biaya.** Biaya terburuk per pesanan di bawah USD 5, dihitung
   termasuk semua percobaan ulang. Batas harian server (default USD 50) tetap.
5. **Pesanan tertahan diberi tahu.** Pelanggan menerima email bahwa
   laporannya sedang diperiksa ulang. Yasir menerima pemberitahuan dengan
   alasannya.
6. **Belum ada pembayaran.** Pembayaran tetap di luar spec ini.


## 14. Urutan bangun M4 (4 Desember 2026, sesudah Yasir memilih A)

Yasir menilai laporan Nirmala M3 apa adanya dan meminta lanjut ke M4. Perbaikan
dari pembaca kedua M3 (`experiments/laporan-konsultan/m3-nirmala/README.md`)
ikut dibangun. Semua tahap berjalan di belakang satu saklar resep; pesanan tanpa
saklar memakai alur Spec 030 seperti sekarang.

| Tahap | Isi | Selesai bila |
|---|---|---|
| M4.1 | Bukti per pertanyaan di engine: urai jawaban (GLM), pilih dan baca halaman (D3), paket bukti dan teks utuh bernomor (D2), cocokkan angka di jawaban AI dengan halaman yang dibaca, profil cabang sendiri (D2b) | tes unit; paket bukti engine untuk Orange dan Nirmala sama isinya dengan paket M2/M3 |
| M4.2 | Langkah laporan L1–L7 di engine: penyelidik dipecah tiga panggilan dengan cache 1 jam, L2 dengan teks utuh, penulis dipecah dua dan mengalir, penyunting, pemeriksaan akhir, penahanan, Lampiran B, tiruan Ringkasan AI Google sebagai blok HTML di halaman laporan dan PDF | tes unit dengan penyedia palsu; satu pesanan uji di `/uji/klinik` dengan model sungguhan sampai PDF di email |
| M4.3 | Isian A di formulir, panel 16 + 2 beku, penjaga wilayah, konfirmasi B yang tidak menahan | tes unit; Damessa tertahan, Orange lolos |
| M4.4 | Alur pesanan v2.nuave.ai memakai resep ini dengan pengaman bagian 13 (saklar, daftar email, 10 laporan pertama ditahan untuk Yasir) | satu pesanan uji dari v2.nuave.ai sampai PDF di email |

Setiap tahap: satu atau beberapa commit dengan tes, putusan peninjau yang
bukan penulisnya, dan biaya nyata dicatat. Penggabungan ke `main` dan deploy
tetap keputusan Yasir.
