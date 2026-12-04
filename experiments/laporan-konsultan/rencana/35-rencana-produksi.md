# Rencana: laporan klinik sekualitas E5 lewat alur website (draf 1, Opus)

> Status: **draf untuk ditinjau Astra dan Fable**. Sesudah ketiganya sepakat
> dan Yasir menyetujui, rencana ini menjadi Spec 031. Belum ada kode yang
> ditulis.
>
> Dasar: `../konsultasi/33-jawaban-bersama.md`, laporan E5 Orange versi 2
> (`../e5-orange/`), skill `laporan-klinik`, usul isian
> `34-isian-pelanggan.md`.

## 1. Tujuan dan ukuran lulus

Pesanan dari website menghasilkan laporan yang dinilai Yasir setara E5 Orange
versi 2, tanpa campur tangan manusia, berulang kali.

Lulus kalau, pada tiga klinik set uji (Orange, Nirmala, Damessa) dan tiga
pesanan nyata:

- Yasir menilai laporannya setara E5 versi 2 dalam isi dan cara bertutur;
- nol angka atau kutipan yang salah menurut pemeriksaan kode;
- nol kesalahan isi yang ditemukan pembaca kedua (Astra atau Fable) dari
  daftar jenis kesalahan E5;
- biaya nyata per pesanan di bawah USD 3, biaya terburuk di bawah USD 5;
- waktu dari persetujuan sampai email di bawah 45 menit.

## 2. Ruang lingkup

**Masuk:**

- Pembetulan hitungan penyebutan.
- Bahan bukti per pertanyaan, termasuk halaman pesaing.
- Penyelidik, pemeriksa lembar, penulis, penyunting, perakitan (menggantikan
  analis berbasis aturan, unit, penulis per bagian, pemeriksa Qwen dua arah).
- Lampiran A, Lampiran B, gambar Ringkasan AI Google, PDF.
- Isian pelanggan (layar sesuai putusan `34-isian-pelanggan.md`).
- Set uji beku dan alat menjalankannya.

**Tidak masuk:**

- Pembayaran dan desain ulang halaman depan.
- Skala ribuan pesanan bersamaan (dikerjakan sesudah rencana ini lulus).
- Klinik di luar Jabodetabek dan jenis usaha selain klinik gigi.

## 3. Alur pesanan

```
Pelanggan mengisi situs, nama, wilayah, email
  → (data) baca situs, buat 18 pertanyaan, tanya 5× ChatGPT dan Google,
    hitung, profil, volume
  → isian pelanggan (layar 1–4)            [baru]
  → (bukti) bahan per pertanyaan + halaman pesaing   [baru]
  → L1 penyelidik → L2 periksa lembar → L3 penulis → L4 periksa laporan
    → L5 penyunting → L6 periksa ulang → L7 rakit PDF   [baru]
  → email ke pelanggan, salinan ke Yasir
```

Setiap langkah tetap memakai penjadwal satu langkah per menit, menyimpan hasil
di `clinic_records`, dan aman diulang bila mati di tengah jalan.

Urutan isian: layar 1 menentukan pertanyaan, jadi layar 1 harus diisi sebelum
pertanyaan dibuat. Usul: layar 1 di formulir awal (bersama situs dan wilayah),
layar 2–4 sesudah situs terbaca. Kalau pelanggan tidak mengisi layar 2–4 dalam
24 jam, laporan jalan tanpa isian.

## 4. Langkah data yang diubah

### D1. Hitungan penyebutan dibetulkan

- Masalah: untuk "promo scaling" Orange, engine menghitung 3, teks jawaban 2.
- Kerja: telusuri penyebab di `count.ts` dan `brands.ts` (dugaan: pencocokan
  item jawaban atau varian nama), betulkan, tambah tes dari data Orange.
- Lulus: hitungan engine sama dengan hitungan per teks untuk ke-18 pertanyaan
  Orange, Nirmala, dan Damessa.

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
| L1 Penyelidik | Opus 5.5, satu panggilan + satu susulan | bukti D2, halaman D3, hitungan, isian pelanggan, `aturan-tulis.md`, contoh lembar E5 versi 2 (nama disamarkan) | lembar temuan Markdown, setiap angka dan kutipan bertanda nomor bukti | masukan ≤ 90 ribu token, keluaran ≤ 14 ribu; susulan ≤ 10 jawaban/halaman utuh |
| L2 Periksa lembar | kode, lalu Qwen 4 Max | lembar + bukti | daftar masalah | gagal → L1 ulang sekali dengan daftar masalah; gagal lagi → tahan |
| L3 Penulis | GLM 5.3 Flash, streaming | lembar bersih, `aturan-tulis.md`, contoh emas | laporan Markdown | dua draf paralel; panggilan mengalir, batas 8 menit |
| L4 Periksa laporan | kode | laporan + lembar | angka, kutipan, kata terlarang | pilih draf yang lolos; keduanya gagal → L3 ulang sekali |
| L5 Penyunting | Opus 5.5 | laporan, lembar, daftar pemindaian bagian 12 | pasangan ganti teks | ≤ 30 pasangan |
| L6 Periksa ulang | kode | laporan tersunting | sama dengan L4 | gagal → pakai laporan sebelum suntingan dan tandai untuk Yasir |
| L7 Rakit | kode | laporan, bukti | Lampiran A (templat), Lampiran B, gambar Ringkasan AI Google, PDF | — |

### Pemeriksaan kode (L2, L4, L6)

- Setiap angka di laporan ada di lembar; setiap angka di lembar ada di
  hitungan atau di bukti bernomornya.
- Setiap kutipan ada persis di bukti bernomornya, dan sumbernya benar (kalimat
  situs tidak boleh ditulis sebagai kalimat ChatGPT).
- Pasangan "x dari y" cocok dengan pertanyaan dan kliniknya.
- Kata terlarang dari tabel kata `aturan-tulis.md`.
- Bagian wajib ada: judul dengan kota, "Klinik yang kami periksa", tabel per
  pertanyaan, tiga hal yang perlu dikerjakan, Lampiran A dan B.

### Pemeriksaan lembar oleh model (L2)

Qwen 4 Max membaca lembar dan bukti, dan hanya mencari empat jenis kesalahan:

1. generalisasi dari satu contoh ("klinik pesaing" padahal satu klinik);
2. klaim tanpa nomor bukti, termasuk penilaian "benar" atau "sesuai";
3. pola ditulis sebagai sebab yang pasti;
4. bagian tanpa simpulan, atau jawaban atas keputusan pelanggan yang hilang.

Penjelasan, contoh, dan "artinya" tidak dianggap kesalahan. Pemeriksa ini diuji
dulu dengan tujuh kesalahan E5 dan sepuluh tafsiran sah dari lembar E5 versi 2:
lulus kalau menangkap 7 dari 7 dan menandai paling banyak 1 dari 10.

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

- lembar gagal L2 dua kali;
- kedua draf gagal L4 dua kali;
- lebih dari 10% jawaban gagal diambil (aturan yang sudah ada);
- biaya terburuk yang tersisa tidak cukup untuk langkah berikutnya.

Pelanggan menerima email "laporan Anda sedang kami periksa ulang".

## 8. Set uji dan gerbang mutu

- Set uji: data tersimpan Orange (2 Desember), Nirmala, Damessa, ditambah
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
| L3 dua draf | 0,02 |
| L5 penyunting | 0,20–0,30 |
| **Jumlah** | **sekitar 2,2–2,5** |

Waktu tambahan langkah laporan: sekitar 15–20 menit.

## 10. Urutan kerja

| Tahap | Isi | Lulus | Bayar |
|---|---|---|---|
| M0 | D1 hitungan dibetulkan, tes | sama dengan hitungan teks di tiga klinik | tidak |
| M1 | Uji pemeriksa lembar (7 kesalahan, 10 tafsiran sah) | 7/7 tertangkap, ≤1/10 salah tanda | < USD 0,50 |
| M2 | Penyelidik otomatis pada Orange tanpa lembar E5 | menemukan cerita utama E5 dan ≥6 dari 8 temuan; biaya nyata tercatat | < USD 2 |
| M3 | Rantai L1–L7 penuh pada Nirmala dan Damessa, resep dibekukan | Yasir menilai satu setara; pembaca kedua nol kesalahan isi | < USD 6 |
| M4 | Bangun ke engine (D2, D3, L1–L7, isian) | pesanan uji dari website sampai PDF di email | < USD 5 |
| M5 | Tiga pesanan nyata | ukuran lulus bagian 1 | < USD 10 |

M0–M3 dikerjakan dengan skrip di `experiments/`, memakai data tersimpan,
supaya resep teruji sebelum masuk engine.

## 11. Yang belum diketahui

- Apakah satu panggilan Opus dengan bukti per pertanyaan menemukan cerita
  setajam E5 (diuji di M2).
- Klinik kecil berdata tipis (diuji di M3 dengan Damessa).
- Batas waktu Worker untuk panggilan 5–8 menit (diperiksa di M4; kalau tidak
  muat, L3 dipecah atau dijalankan di antrean).
- Apakah Qwen cukup sebagai pemeriksa lembar (diuji di M1).

## 12. Keputusan yang dibutuhkan dari Yasir

1. Layar isian mana yang dipakai (dari `34-isian-pelanggan.md` setelah
   ditinjau).
2. Persetujuan rencana ini menjadi Spec 031.
3. Plafon biaya M1–M3: sekitar USD 8,5.
