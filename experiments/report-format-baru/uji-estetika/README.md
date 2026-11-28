# Uji di klinik sungguhan: Estetika Dental Clinic, Cempaka Putih (27 November 2026)

Langkah 4 dari urutan yang disepakati: menjalankan cara laporan versi 5 pada satu klinik gigi sungguhan dengan satu lokasi. Pendiri memilih Estetika Dental Clinic dari lima kandidat yang disaring dari sekitar 470 klinik gigi di Google Maps Jakarta. Kandidat pertama, ERHA Ultimate, dibatalkan karena situsnya menolak akses otomatis, dan karena ERHA adalah klinik kulit dengan banyak cabang.

Laporan akhir ada di `laporan-estetika.md` dan di Google Docs.

## Hasil singkat

- Estetika disebut ChatGPT di 13 dari 42 jawaban tanpa nama klinik, urutan ketiga setelah FDC dan Orange Dental (masing-masing 14). Paling kuat untuk pertanyaan akreditasi dan dokter spesialis ortodonti (3 dari 3).
- Temuan utama: di 4 dari 50 jawaban, ChatGPT menyebut harga behel Estetika dari HDmall, yang sejak 31 Oktober 2026 tidak lagi menerima pemesanan. Situs belum punya halaman harga.
- Temuan lain: mitra asuransi hanya berupa logo (bercampur logo pembayaran), jam buka ditulis dua versi, jadwal dokter hanya tampil lewat JavaScript.

## Pelajaran untuk cara kerja

1. **Pustaka Lentera hampir tidak bisa dipakai ulang.** Dari 37 paragraf pustaka versi 5, hanya penjelasan konsep dan kalimat penghubung yang cocok. Judul, pembuka, dan isi bagian Lentera terikat pada ceritanya ("nama dicari, tetapi ChatGPT jarang menyebut"). Untuk Estetika, FlashX menulis 33 paragraf pustaka baru dengan isian (`tulis/pustaka-flashx.md`, USD 0,004). Pustaka perlu disusun per pola temuan, bukan per klinik contoh.
2. **Daftar klaim analis tetap sumber salah terbesar.** Pemeriksaan kesimpulan menemukan 7 kesimpulan yang terlalu luas. Pemeriksa independen yang mencocokkan klaim dengan data mentah menemukan 2 salah fatal (jumlah artikel 24, seharusnya 23; tabel rating tidak lengkap) dan cara hitung merek yang ikut menghitung judul gambar, sehingga urutan pesaing berubah. Pemeriksaan klaim terhadap data mentah perlu menjadi langkah tetap.
3. **Perbaikan Claude sendiri sekali lagi memunculkan salah baru** (putaran 6: kalimat "harga sebagai teks belum ada di situs", padahal harga ada di artikel promo).
4. **Pemeriksa Opus per paragraf**: 30 temuan di putaran pertama, 0 serius di putaran akhir (`cek/`). Biaya sekitar USD 3,70 untuk 10 putaran ditambah pemeriksaan kesimpulan.
5. **Astra 6.2 dengan data mentah** (`cek/hasil-astra.md`) masih menemukan 4 salah fatal kecil dan 6 serius setelah Opus bersih, antara lain daftar peta Google yang kadang berisi 4 klinik, angka 2 cabang Orange Dental yang hanya berlaku di Jakarta Pusat, dan kutipan yang tidak persis huruf demi huruf. Setiap pemeriksa independen menemukan salah baru, jadi lapisan pemeriksaan kedua tetap diperlukan.

Urutan pemeriksaan yang terbukti berguna di uji ini:
1. Kesimpulan diperiksa terhadap klaim sebelum menulis.
2. Laporan diperiksa Opus per paragraf sampai bersih.
3. Pemeriksa independen mencocokkan klaim dan laporan dengan data mentah.
4. Astra memeriksa lagi dengan data mentah.

## Data (folder `data/`)

- `pertanyaan.json`: 18 pertanyaan (14 tanpa nama, 4 bernama).
- `chatgpt-jawaban.jsonl`: 50 jawaban aplikasi ChatGPT (lewat DataForSEO), ringkas.
- `olah.json`: hitungan per jawaban ChatGPT dan per halaman Google (54 halaman, tampilan ponsel, dari Jakarta Pusat).
- `situs-teks/`: teks semua halaman estetikadental.com tanpa JavaScript.
- `gbp.json`, `ads-*.json`, `kisi*.png`: profil Google, volume Google Ads, dan logo "Rekanan Asuransi".

## Penulisan (folder `tulis/`)

`spesifikasi.md` (pesan tiap paragraf), `pustaka-flashx.md` (tulisan FlashX), `pustaka.md` (setelah dibetulkan), `data.json` (isian), `kerangka.md`, `rakit.py`, `artinya*.md`.

## Alat (folder `alat/`)

`cari-kandidat.mjs` (Google Maps), `ambil.mjs` (halaman dengan JavaScript), `kumpul.mjs` (ChatGPT dan Google), `olah.py` (hitungan).

Biaya pengambilan data sekitar USD 0,50.
