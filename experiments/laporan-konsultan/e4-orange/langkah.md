# E4 Orange: jejak kerja

Arah: `../konsultasi/19-fable.md` dan `../konsultasi/20-astra.md`. Data: pesanan
`849d94f1…` (2 Desember 2026). Panggilan berbayar menunggu izin Yasir (plafon
yang diusulkan USD 1,50).

## Langkah 1 (kode, USD 0): peta sumber yang dikutip ChatGPT

Dari 90 jawaban ChatGPT, dihitung per jawaban unik (satu sumber dihitung sekali per
jawaban).

Domain teratas: orangedentalhouse.com 69, odac-corp.com 35 (pesaing), google.com
29, caribisnis.id 29 (direktori), dentalcaredepok.com 17, nirmaladental.com 17,
alodokter.com 15, hdmall.id 14, kliniksuhada.id 11, idalamat.com 10, damessa.id 9.

Halaman Orange yang dikutip: /depok 35, /location 10, /pricing 5,
/insurance-krl 5, beranda 4, /clinics/pekapuran 3, /harga-scaling-gigi-google-ads 3,
/scaling-gigi-gads 2, /clinics/sawangan 1.

Pihak ketiga dengan nama Orange di alamatnya: caribisnis.id Orange Dental Sawangan
(5) dan Pekapuran (5), halomewah.com Orange Dental Sawangan (2).

## Daftar halaman yang akan dibuka (langkah 4, menunggu izin)

1. Orange: /depok, /location, /pricing, /clinics/pekapuran, /clinics/sawangan,
   /insurance-krl (6 halaman; tak satu pun ada di 100 halaman tersimpan kecuali
   halaman iklan).
2. Pihak ketiga: dua halaman caribisnis.id Orange, halomewah.com, satu halaman
   daftar caribisnis Depok, satu halaman alodokter scaling Depok (5 halaman).
3. Pesaing: odac-corp.com cabang Depok, Horizon (sumber yang dirujuk), FDC Depok
   (3–5 halaman).
4. Profil Google per cabang: "Orange Dental Sawangan", "Orange Dental Pekapuran".

Semua dibaca pada tanggal pembacaan, bukan 2 Desember; laporan akan menyebutnya.

## Langkah 4 (berbayar, Firecrawl): halaman yang dikutip AI, dibaca 4 Desember 2026

Disimpan di `.clinic-fixtures/e4-orange-pages/` (di luar Git). 10 dari 12 berhasil;
odac-corp.com dan fixpalembang.com ditolak penyedia (429, terlalu banyak
permintaan), dicoba lagi nanti. Biaya: 10 kredit Firecrawl (beberapa sen).

Temuan:
- **/depok**: "Scaling gigi Rp 249.000 dan itu harga pasti, sama di semua cabang
  termasuk di Depok." "Hanya scaling yang punya harga pasti." Dua cabang: "Orange
  Dental Depok" (Jl. Raya Muchtar, Sawangan Baru) dan Pekapuran (Jl. Pekapuran
  No.128, Tapos); buka setiap hari 10.00–20.00. Judulnya terpotong: "2 cabang Orange
  Dental di Depok, dan Pekapuran".
- **/pricing**: Scaling Rp 249.000, Scaling All-in Rp 375.000 (bertentangan dengan
  halaman iklan "Harga Scaling Gigi Google Ads" yang menulis All-in Rp 349.000).
- **Nama cabang Sawangan tidak seragam**: halaman /clinics/sawangan dan /depok
  menyebutnya "Orange Dental Depok"; profil Google dan direktori menyebutnya
  "Orange Dental Sawangan".
- **caribisnis.id** (direktori; halaman Orange dikutip di kelima jawaban "bagus
  nggak ulasannya", N1-1…5): Sawangan 4.9★ 583 ulasan, peringkat #25 dari 281 dokter
  gigi di Depok; Pekapuran 5.0★ 362 ulasan, #28 dari 281. **Harga scaling di
  direktori: Sawangan "Rp 270–540rb", Pekapuran "Rp 229–458rb"**, bertentangan
  dengan harga pasti Rp 249.000. Angka direktori ini belum muncul di jawaban ChatGPT
  mana pun (0 kemunculan "270").
- **halomewah.com** (dikutip 2 kali): halaman sudah tidak ada (404).
- **Alodokter daftar scaling Depok** (dibaca 4 Des): tidak memuat Orange, padahal
  ringkasan AI Google 2 Des untuk "biaya scaling" menulis Orange Rp249.000 sambil
  merujuk Alodokter. Isi halaman bisa berubah; dicatat sebagai keterbatasan.

## Langkah 3 (berbayar, GLM 5.3 FlashX): urai 124 jawaban

90 jawaban ChatGPT dan 34 ringkasan AI Google yang tampil. Per jawaban: klinik yang
disebut, urutan, peran (rekomendasi utama, dalam daftar, contoh harga, disebut
lain), atribut, kutipan. Disimpan di `.clinic-fixtures/e4-orange-bongkar/`.
- Putaran pertama: 29 jawaban gagal diurai (keluaran terpotong), diulang dengan
  batas keluaran lebih besar; tersisa 1 gagal.
- Kutipan dicocokkan kode dengan teks asli (setelah membuang tanda markdown).
  Keluaran model ini dipakai sebagai alat bantu; setiap klaim yang masuk laporan
  dicek ulang ke teks asli.
- Biaya: sekitar USD 0,30 (USD 0,27 tercatat di berkas, ditambah putaran gagal).

Klinik di urutan pertama untuk pertanyaan tanpa nama (ChatGPT): ODAC Family Depok
7, Family Dental Care Depok Timur 5, FDC Margonda 5, Dentes 4.

Biaya berbayar E4 sejauh ini: sekitar USD 0,35 dari plafon USD 1,50.

## Langkah 7–8 (Opus sebagai penyelidik dan penulis, dari berkas ringkas)

Bahan: tabel per pertanyaan (`counts`), hasil urai 124 jawaban, 10 halaman yang
dibaca 4 Desember, bongkaran jawaban per pertanyaan, isian pelanggan rekaan.
Pemeriksaan tambahan yang dilakukan penyelidik (semua dari data tersimpan, tanpa
biaya): peran Orange per pertanyaan; klinik urutan pertama per pertanyaan dan
atributnya; kutipan persis pesaing (P1 Audy, P2 Sp.Ort, P3 Global Aesthetic, T1/A3
ulasan); isi halaman /insurance-krl (kampanye akhir 2024, "19 Cabang"); jawaban N1
(kelima positif, rating 4,9; catatan biaya hanya di N1-1).

Temuan utama yang tidak ada di tabel hitungan: Orange hanya muncul di pertanyaan
harga, promo, dan cicilan (5 dari 14); 0 dari 35 jawaban untuk mutu, lokasi,
perawatan; pemenang perawatan menulis hal spesifik (jenis behel, dokter Sp.Ort,
jenis veneer); daftar asuransi di jawaban AI berasal dari halaman promo 2024;
dua harga All-in di website sendiri; harga scaling direktori berbeda per cabang;
nama cabang Sawangan tidak seragam; "buka malam" bukan celah (tutup 20.00).

Keluaran: `orange.md`, `orange.pdf` (7 halaman, sekitar 1.900 kata), dibuat
dengan `buat-pdf.sh` dan `gaya.css`. Campur tangan manual: pemilihan sudut,
penulisan, dan pengecekan setiap kutipan oleh Opus (belum diotomatiskan).

Biaya berbayar E4: sekitar USD 0,35 (Firecrawl 10 kredit, GLM FlashX sekitar
USD 0,30). Peran penyelidik dan penulis dikerjakan Opus dalam sesi; perkiraan
biaya pengganti bila dijalankan model kuat per pesanan: belum diukur.

## Revisi 1 setelah pembacaan Fable dan Astra (`../konsultasi/24-*`)

Kesalahan yang ditemukan dan diperbaiki:
- **Urutan pertama salah**: Orange adalah klinik pertama di bagian rekomendasi
  kelima jawaban "biaya scaling gigi di Depok" (H1-1…5). Kini di judul dan kartu
  angka halaman 1.
- **Angka sumber salah karena bug skrip langkah 1** (menghitung setiap halaman,
  bukan setiap jawaban, per domain). Hitung ulang per jawaban unik dari kolom
  `sources`: website Orange 37 dari 90 (17 tanpa nama, 20 bernama), /depok 35,
  ODAC 23 (semuanya tanpa nama), caribisnis 14, Alodokter 12, HDmall 11.
- **Behel**: halaman /depok sudah menulis "Metal, keramik, sampai Damon" dan cicilan
  0%. Pekerjaan 2 diubah menjadi melengkapi dokter, gelar, jadwal, dan kisaran
  harga.
- **Pesaing**: semua keterangan pesaing kini ditandai sebagai "menurut jawaban
  ChatGPT"; halaman pesaing tidak dibuka (ODAC ditolak 429).
- **Profil Google**: rujukan ke profil dihapus (tidak diambil di E4).
- **Nama cabang**: diturunkan menjadi opsional di lampiran (ChatGPT memakai kedua
  nama).
- **Direktori**: diturunkan menjadi catatan kecil (kemungkinan taksiran otomatis).
- **Asuransi**: ditulis sebagai "perlu dipastikan", bukan keliru.
- **Cakupan "0 dari 35"** disebut: tujuh pertanyaan (mutu, lokasi, behel,
  ortodonti, veneer).

## Proyeksi biaya per pesanan (perkiraan, belum diukur)

| Komponen | Dasar | USD |
|---|---|---|
| Pengumpulan data (ChatGPT, Google, situs, volume) | tercatat pesanan 2 Des | ~0,80 |
| Urai 124 jawaban (GLM FlashX) | tercatat E4 | ~0,30 |
| Baca halaman yang dikutip (Firecrawl, 10–15 halaman) | tercatat E4 | ~0,02–0,05 |
| Penyelidik model kuat, dua panggilan | perkiraan: masukan ringkas ~50–70 ribu token, keluaran ~6–8 ribu, tarif Opus 5.5 lewat Cheaper Inference (USD 2,6/13 per juta) | ~0,30–0,45 per panggilan, ~0,6–0,9 |
| Penulis (GLM FlashX atau Sonnet) | ~15 ribu masukan, ~5 ribu keluaran | ~0,02–0,15 |
| Pemeriksa dan pembacaan utuh | ~0,2–0,4 | ~0,2–0,4 |
| **Jumlah** | | **~1,9–2,6** |

Penyelidik dan penulis di E4 dikerjakan Opus dalam sesi; angka di atas adalah
biaya pengganti bila dijalankan model per pesanan, belum diuji.

## Revisi 2 (putusan Astra `../konsultasi/26-astra.md`)

- Cek ulang harga All-in: ukuran selesai kini mengikuti status promo (sah atau
  berakhir), bukan hilangnya angka Rp349.000.
- Kalimat ringkasan AI Google dibatasi ke pertanyaan tanpa nama klinik.
- Fable (`26-fable.md`) meluluskan revisi 1; tiga catatan kecilnya dicek: "0%"
  ada di /depok; "Admedika" ada di 5 dari 5 jawaban asuransi menurut pencarian tanpa
  membedakan huruf besar; /depok 35 lawan 39 karena kolom sumber yang dipakai
  berbeda, diseragamkan saat dibuat kode.
- **Belum dikerjakan**: uji pemeriksa pada tafsiran yang didukung bukti, angka yang
  sengaja dipindah ke klinik lain, dan dugaan yang ditulis sebagai sebab. Dijadwalkan
  di E5.

## Google Docs untuk komentar Yasir

https://docs.google.com/document/d/1srU7cExLfBC6rM8yGFzrujqfgk2S6plLU0gYhX5Xnbk/edit (dibuat 4 Desember 2026 dari `orange.md`; matriks warna menjadi teks tebal berwarna).
