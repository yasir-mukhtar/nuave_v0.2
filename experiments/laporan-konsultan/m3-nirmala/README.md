# Spec 031 M3: resep beku pada Nirmala (4 Desember 2026)

Rantai penuh L1–L7 pada data pesanan Nirmala Dental (2 Desember 2026, Depok,
satu lokasi), tanpa campur tangan: `rantai.py`. Isian pelanggan rekaan:
`isian-nirmala.md` (layanan behel; keputusan iklan Google lawan memperbarui
halaman behel). Hasil: `hasil/nirmala.pdf`, `hasil/nirmala.md`, Google Doc
https://docs.google.com/document/d/1Bm4SJGxECBIrR-wQP3XTpXYReIKrrqdx6Q1w70mmKUs/edit

## Cerita yang ditemukan

Berbeda dari Orange: ChatGPT merekomendasikan Nirmala untuk dokter spesialis
(ortodonti, operasi gigi bungsu, buka malam), dan tidak menyebutnya untuk
klinik yang bagus, harga, cicilan, veneer, dan BPJS. Untuk biaya scaling,
Nirmala muncul sebagai contoh harga termahal (Rp700.000, dari Alodokter).
Keputusan pemilik dijawab: dahulukan halaman behel, bukan iklan.

## Waktu dan biaya per langkah

| Langkah | Detik | USD |
|---|--:|--:|
| Urai 121 jawaban (GLM FlashX) | — | 0,27 |
| Halaman (Firecrawl, 19) | — | sekitar 0,03 |
| L1 A rencana (membuat cache paket) | 23 | 0,62 |
| L1 B1 lembar bagian 1–7 | 145 | 0,44 |
| L1 B2 lembar bagian 8–12 | 213 | 0,65 |
| L2 Qwen ×2 | 100 | 0,11 |
| L2 perbaikan Opus | 55 | 0,84 |
| L3 W1 penulis bagian 1–3 | 165 | 0,02 |
| L3 W2 penulis bagian 4–7 | 120 | 0,02 |
| L4 Qwen ×2 | 90 | 0,06 |
| L5 penyunting Opus | 137 | 0,60 |
| L6 Qwen ×2 | 70 | 0,05 |
| **Langkah laporan** | **sekitar 1.120 (19 menit)** | **3,71** |

Ditambah pengambilan data pesanan (sekitar USD 0,80, sudah tercatat pada
2 Desember): sekitar **USD 4,5 per pesanan**, di bawah plafon USD 5. Semua
panggilan selesai di bawah batas engine sesudah dipecah (terlama 213 detik,
batas analis 270).

Satu langkah L1 A sempat berjalan dua kali karena rantai dimulai ulang
(USD 0,62 tambahan). Biaya M3 seluruhnya sekitar USD 4,3; M1–M3 sekitar
USD 6,8, di atas plafon USD 6,5 sekitar 0,3 karena pengulangan itu.

## Pemeriksaan

- Lembar: 131 kutipan, 94 nomor bukti, 57 angka dicek kode; tinggal dua tanda
  yang bukan kutipan bukti (contoh kalimat dan petunjuk).
- Naskah akhir (L6): kode 0 tanda, Qwen 0 tanda di kedua putaran.
- 20 kutipan dan angka acak dari laporan akhir dicocokkan ke data mentah:
  20 dari 20 cocok.
- Klaim baru dari perbaikan L2 ("Orange rekomendasi utama di 3 dari 5 jawaban
  biaya scaling") dicek ke hasil urai: tepat.

## Pelajaran untuk engine

1. **Pemeriksa lembar (L2) harus menerima teks utuh setiap bukti yang
   dirujuk lembar, bukan hanya ringkasannya.** Dari 12 tanda Qwen, 7 keliru
   karena kutipannya ada di teks utuh yang tidak ia lihat. Perbaikan Opus juga
   tidak melihat teks utuh, sehingga menerima 13 tanda, termasuk yang keliru,
   dan mengganti beberapa kutipan yang sebenarnya benar dengan kalimat yang
   lebih umum. Isinya tetap benar, tetapi lembar kehilangan sebagian detail.
2. **Cache paket bukti harus bertahan lebih dari 5 menit** (cache 1 jam), atau
   perbaikan L2 dan penyunting membayar ulang paket (USD 0,55 per kali).
3. Waktu langkah laporan sekitar 19 menit; ditambah pengambilan data sekitar
   30 menit, total sekitar 50 menit, sedikit di atas target 45 menit.

## Pembaca kedua (Fable): BELUM, tiga kesalahan isi

Rincian: `pembaca-kedua-fable.md`. Ketiganya dicek ulang ke bukti dan benar.

1. "Kami tidak tahu dari mana angka itu diambil" untuk estimasi behel
   Rp12.000.000, padahal halaman Nirmala di Alodokter yang sudah dibaca (H-2)
   menulis "Biaya mulai dari Rp12.000.000" (dan implan Rp16.000.000).
2. Kisaran scaling Rp269.000–Rp538.000 ditulis "satu jawaban", padahal ada di
   dua (C-N2-3, C-N2-4), dan C-N2-4 menulis "Sumber: caribisnis.id".
3. Saran "temukan dan klaim profil Google", padahal AI mengutip rating 4,8
   dari 191 ulasan. Yang gagal adalah pencarian kami.

Tiga catatan kata (bukan kesalahan isi): judul Temuan 2 menulis dugaan
sebagai fakta; "Jam buka sampai 21.00 adalah alasan" tanpa "tampaknya";
"behel sering dibayar dengan cicilan" tidak ada di bukti.

**M3 belum lulus untuk syarat "nol kesalahan isi".** Perbaikan untuk resep:

- Aturan 14–16 ditambahkan ke `aturan-tulis.md` (dipakai penyelidik, penulis,
  dan penyunting).
- Kode (D2): daftar angka di jawaban AI yang juga muncul di halaman yang
  dibaca, beserta halamannya, dimasukkan ke paket bukti.
- Kode (D2b): kalau profil Google cabang sendiri tidak ditemukan tetapi AI
  mengutip rating atau ulasannya, paket bukti menulis "profil ada, tetapi
  tidak berhasil kami ambil".
- L2 menerima teks utuh bukti yang dirujuk (pelajaran 1 di atas).
