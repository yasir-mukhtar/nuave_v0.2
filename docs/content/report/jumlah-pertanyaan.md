# Mengapa 30 pertanyaan, masing-masing ditanyakan berulang

> Status: dasar keputusan untuk Spec 028, disetujui pendiri pada 14 November 2026. Angka ini bawaan, bukan angka mati. Lihat "Kapan ditinjau ulang".

## Jawaban singkat

Audit memakai 30 pertanyaan. Dua puluh lima tidak menyebut nama klinik dan
diajukan tiga kali ke ChatGPT dan tiga kali ke Google. Lima menyebut nama
klinik, diajukan dua kali ke ChatGPT dan tiga kali ke Google. Seluruhnya 175
jawaban tersimpan.

Tiga puluh adalah jumlah terkecil yang membuat tiap kategori punya enam
pertanyaan atau lebih. Di bawah itu, satu pertanyaan saja bisa membalik
kesimpulan sebuah kategori. Di atas itu, ketelitian bertambah sedikit,
sedangkan waktu, biaya analisis, dan panjang laporan bertambah terus.

## Pembagiannya

| Kategori                | Jumlah | Yang ditanyakan                                                              |
| ----------------------- | -----: | ---------------------------------------------------------------------------- |
| Tempat                  |      6 | Klinik di kota dan wilayah tertentu, klinik yang buka malam atau hari Minggu |
| Perawatan               |      8 | Perawatan utama klinik, satu pertanyaan untuk tiap perawatan                 |
| Harga                   |      6 | Biaya perawatan yang paling sering dicari                                    |
| Asuransi dan cara pesan |      5 | Asuransi, BPJS, cashless, booking online, cicilan                            |
| Penyebutan nama         |      5 | Apa yang dikatakan AI tentang klinik itu, dicocokkan dengan situsnya         |

Pertanyaan yang menyebut nama tidak pernah ikut dihitung dalam "disebut di X
dari Y jawaban".

## Mengapa tiap pertanyaan diulang

Jawaban AI berubah dari satu kali tanya ke kali berikutnya. Pada percobaan
pertama (50 pertanyaan tanpa nama, tiga kali tanya), 13 dari 50 pertanyaan
memberi jawaban campuran: klinik kadang disebut, kadang tidak. Kalau tiap
pertanyaan hanya diajukan sekali, kira-kira satu dari empat hasil per
pertanyaan bisa menyesatkan.

Tiga kali adalah jumlah terkecil yang membedakan "selalu", "kadang", dan
"tidak pernah". Tiga jawaban atas pertanyaan yang sama tidak sepenuhnya
bebas satu sama lain, jadi pengulangan menunjukkan kestabilan, bukan
menambah jumlah pertanyaan.

## Mengapa bukan lebih sedikit

Kami menguji ini pada data percobaan pertama. Dari 13 pertanyaan perawatan,
kami mengambil sebagian secara acak, lima ribu kali, lalu melihat seberapa
jauh hasilnya bisa meleset dari hasil seluruh 13 pertanyaan, yaitu 26%.

| Pertanyaan per kategori | Hasil yang mungkin muncul (9 dari 10 pengambilan) |
| ----------------------: | ------------------------------------------------- |
|                       3 | 0% sampai 56%                                     |
|                       4 | 8% sampai 50%                                     |
|                       6 | 11% sampai 44%                                    |
|                       7 | 10% sampai 38%                                    |
|                      10 | 17% sampai 33%                                    |

Dengan tiga atau empat pertanyaan, kategori yang sama bisa terlihat nol
atau terlihat separuh, tergantung pertanyaan mana yang kebetulan dipilih.
Dengan enam atau tujuh, hasilnya tetap di bawah separuh, jadi kesimpulan
"klinik ini lemah di perawatan" tidak berubah.

Ada dua alasan lain.

- Klinik umumnya punya enam sampai delapan perawatan utama. Dengan kurang
  dari itu, ada perawatan penting yang tidak ditanyakan sama sekali.
- Sepuluh pertanyaan yang diajukan sekali, seperti laporan lama, memberi dua
  atau tiga pertanyaan per kategori. Itu contoh, bukan pemeriksaan.

## Mengapa bukan lebih banyak

- **Ketelitian bertambah lambat.** Dari tabel di atas, menambah dari 7 ke 10
  pertanyaan hanya menyempitkan rentang dari 28 menjadi 16 poin. Kesimpulan
  kategorinya sudah sama sejak enam atau tujuh.
- **Yang bertambah terus adalah pekerjaan sesudah bertanya.** Biaya bertanya
  kecil, sekitar USD 0,6 untuk 30 pertanyaan dan USD 1,2 untuk 65. Namun,
  setiap jawaban harus dibaca analis, dan itu bagian termahal. Waktu
  pengerjaan juga ikut naik.
- **Laporan dan daftar pertanyaan harus tetap bisa dipindai.** Tiga puluh
  baris muat dalam satu tabel. Daftar 65 pertanyaan memakan beberapa
  halaman.
- **Pertanyaan tambahan mulai berulang.** Sesudah perawatan utama, wilayah
  utama, dan harga utama tercakup, pertanyaan berikutnya adalah variasi dari
  yang sudah ada.

## Yang tidak diklaim angka ini

Tiga puluh pertanyaan adalah contoh yang disusun dengan sengaja, bukan
survei seluruh pertanyaan calon pasien. Laporan menyebut hal itu di bagian
cara kerja. Angkanya berlaku untuk pertanyaan yang diajukan pada hari itu.

Dasar angka di halaman ini satu percobaan pada satu jaringan klinik gigi di
Jakarta, pada satu hari. Pola yang sama perlu dilihat lagi pada klinik lain.

## Kapan ditinjau ulang

Sesudah 20 laporan pertama, ulangi uji di atas pada data laporan itu. Kalau
kesimpulan kategori masih sering berubah ketika satu pertanyaan dibuang,
tambah pertanyaan di kategori itu. Kalau tidak, 30 dipertahankan.
