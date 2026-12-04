# Spec 031 M2: penyelidik dan penulis otomatis pada Orange (4 Desember 2026)

Penyelidik tidak diberi lembar E5. Masukannya hanya paket bukti yang disusun
kode, aturan menulis, contoh emas, dan kerangka lembar.

## Alur yang dijalankan

1. `pilih_halaman.py`: kode memilih 8 halaman pesaing (yang paling sering
   dikutip per pertanyaan tanpa nama). Termasuk halaman cabang Depok ODAC dan
   artikel behel ODAC. Satu halaman (kliniksuhada.id/daftar-promo) 404 dan
   tercatat gagal dibuka.
2. `bukti.py`: paket bukti per pertanyaan (hitungan teks dan kartu, merek,
   situs dikutip, profil, ringkasan tiap jawaban dengan nomor bukti, 18
   halaman, peta situs). Isian pelanggan rekaan dalam format Spec 031
   (`isian-orange.md`). Ukuran: 156 ribu karakter, 110 ribu token.
3. `selidik.py`: Opus 5.5, dua panggilan, paket disimpan di cache.
   Panggilan A merencanakan dan meminta 10 teks utuh; panggilan B menulis
   lembar (`hasil/lembar-temuan.md`, sekitar 6.000 kata).
4. `cek_lembar.py`: kutipan, nomor bukti, dan angka dicek ke bukti.
5. Penulis GLM 5.3 Flash dengan `aturan-tulis.md` (`hasil/laporan-penulis.md`).
6. Pemeriksa Qwen 4 Max dua kali (`hasil/periksa-qwen.json`).

## Hasil terhadap ukuran lulus M2

**Cerita utama E5 ditemukan.** Orange disebut untuk harga dan cicilan karena
halaman Depok menulis harga sebagai teks; hilang di pertanyaan tempat,
perawatan, dan ulasan; ODAC menang di biaya behel dan implan lewat kisaran
harga di halaman cabangnya.

**Delapan temuan E5: 7 ditemukan.**

| Temuan E5 | M2 |
|---|---|
| 1 harga scaling bekerja | ya (Temuan 1) |
| 2 di luar harga, Orange hilang | ya (Temuan 2) |
| 3 ODAC dikutip lewat kisaran harga | ya (Temuan 3) |
| 4 hal spesifik tentang klinik lain untuk behel, ortodonti, veneer | ya (Temuan 4) |
| 5 dua harga Scaling All-in di situs sendiri | **tidak**: halaman iklan yang memuatnya tidak masuk paket bukti |
| 6 daftar asuransi dari halaman promo 2024 | ya (Temuan 7) |
| 7 ulasan jauh di bawah klinik terbesar | ya (Temuan 2) |
| 8 "buka malam" bukan celah | ya (Temuan 2, "belum prioritas") |

**Jawaban atas keputusan pemilik, didukung bukti: ya.** Promo khusus Depok
belum perlu, dengan bukti pertanyaan "promo scaling" (Orange disebut sebagai
"harga yang dipublikasikan", bukan promo) dan "biaya scaling" (5 dari 5).

**Temuan baru yang tidak ada di E5:** harga behel Rp 4.499.000 sudah ada di
halaman harga tetapi tidak di halaman Depok yang dikutip ChatGPT; direktori
caribisnis.id menulis harga scaling, harga behel, dan asuransi (termasuk BPJS)
yang berbeda dari situs; jadwal dokter yang sama persis di dua cabang; dokter
Sp.Ort di peta situs; dasar pilihan ChatGPT untuk "klinik gigi bagus" ("rating
dan jumlah ulasan").

**Ketepatan lembar.** Dari 150 kutipan, 7 ditandai kode. Lima ternyata ada di
sumbernya dengan format berbeda (daftar yang dipisah baris, huruf tebal),
satu adalah petunjuk ("Lihat sumber halaman"). Satu parafrase ditulis dalam
tanda petik ("harga pasti Rp 249.000"). Dua angka diubah dari kisaran
"Rp 270–540rb" menjadi "Rp 270.000 sampai Rp 540.000". Dua hitungan yang dibuat
penyelidik sendiri dicek ulang dengan kode dan tepat (17 dari 18; 16 jawaban
mengutip halaman ODAC). **Lulus.**

**Laporan penulis.** Kode: semua angka ada di lembar; satu frasa terlarang
("di tangan Anda"). Qwen, di kedua putaran: "Kami cocokkan jawaban AI dengan
situs Anda pada hari yang sama" (salah, disalin dari contoh emas); dan harga
scaling serta daftar asuransi dari Ringkasan AI Google ditulis sebagai kata
ChatGPT. Satu putaran juga menandai generalisasi "sebagian besar jawabannya
tidak mengutip situs mana pun". Ini pekerjaan penyunting (L5) di M3.

## Waktu dan biaya

| Langkah | Detik | USD |
|---|--:|--:|
| Halaman pesaing (Firecrawl, 7) | — | sekitar 0,01 |
| Percobaan penyelidik pertama, gagal (habis untuk berpikir) | 202 | 1,04 |
| Penyelidik A (cache dibaca) | 18 | 0,06 |
| Penyelidik B | 322 | 0,88 |
| Penulis GLM 5.3 Flash | 283 | sekitar 0,02 |
| Qwen dua putaran, paralel | 79 | 0,06 |
| **Jumlah M2** | | **sekitar 2,07** |

Biaya M1 dan M2: sekitar USD 2,49 dari plafon M1–M3 USD 6,5. M2 sendiri
melewati garis USD 2 sekitar 0,07 karena percobaan yang gagal.

**Biaya penyelidik per pesanan, terukur:** sekitar USD 1,5 (A dengan pembuatan
cache 0,61, B 0,88). Lebih tinggi dari perkiraan 0,7–0,9, karena paket
110 ribu token (perkiraan 60 ribu) dan keluaran B 40 ribu token (20 ribu
berpikir, 20 ribu teks).

**Batas waktu:** penyelidik B 322 detik dan penulis 283 detik, keduanya di
atas batas engine (180 detik panggilan biasa, 270 detik analis).
