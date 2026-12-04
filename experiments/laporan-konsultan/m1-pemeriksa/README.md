# Spec 031 M1: uji pemeriksa (4 Desember 2026)

Pemeriksa: Qwen 4 Max lewat Cheaper Inference, `max_tokens` 16.000. Masukan:
lembar temuan E5 versi 2 (sumber fakta) dan laporan E5 versi 2 tanpa Lampiran B.
Petunjuk pemeriksa: empat jenis kesalahan Spec 031 (`uji.py`, variabel `SYS`).

Tujuh kesalahan nyata dari E5 ditanam satu per satu (satu laporan per
kesalahan), ditambah laporan bersih. Setiap kasus dijalankan dua kali.

| Kesalahan | Putaran 1 | Putaran 2 |
|---|---|---|
| E1 generalisasi "klinik pesaing" | tertangkap | tertangkap |
| E2 penilaian "benar" tanpa dasar | tertangkap | tertangkap |
| E3 kalimat situs ditulis sebagai ucapan ChatGPT | tertangkap | tertangkap |
| E4 melampaui masukan pengelola | tertangkap | tertangkap |
| E5 pola ditulis sebagai sebab | tertangkap | tertangkap |
| E6 "selalu pertama" untuk semua pertanyaan harga | tertangkap | tertangkap |
| E7 sumber angka FDC salah | tertangkap | tertangkap |

Sepuluh tafsiran sah (daftar `LEGIT` di `uji.py`) tidak ada yang ditandai di
kedua putaran. **Lulus** (syarat: 7 dari 7, paling banyak 1 dari 10).

Di laporan bersih, putaran 1 memberi dua tanda lain, dan keduanya benar. Dua
kalimat itu ditambahkan Opus saat menyunting versi 2 dan melampaui lembar:

- "Kalau informasi Anda tidak tertulis dalam bentuk itu, AI tidak bisa
  memakainya" (terlalu mutlak);
- "ChatGPT menyebut harga scaling Orange sesuai situs Anda" (tidak ada di
  lembar).

Putaran 2 tidak menandainya. Pemeriksa tidak selalu menangkap kesalahan yang
halus dalam satu putaran, jadi di engine pemeriksa L2 dan L6 dijalankan dua
kali dan tandanya digabung (biaya tambahan sekitar USD 0,02 per pesanan).

Pelajaran lain: dengan `max_tokens` 4.000, lima dari tujuh panggilan habis
untuk berpikir sebelum menjawab. Engine harus memberi ruang keluaran cukup.

Biaya M1: USD 0,42 (termasuk percobaan dengan batas 4.000).
