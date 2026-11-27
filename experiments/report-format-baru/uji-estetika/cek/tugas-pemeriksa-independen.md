# Tugas: pemeriksaan akhir laporan Nuave untuk klinik sungguhan

`laporan.md` adalah laporan Nuave lengkap untuk Estetika Dental Clinic, Cempaka Putih, Jakarta Pusat. Datanya diambil 27 November 2026. Laporan ini ditulis dari `klaim.md` (termasuk "Kesimpulan yang sudah disetujui") dan `tabel.md`. Tabel di dalam laporan disalin dari `tabel.md`.

Ada dua tugas.

## Tugas 1. Laporan terhadap klaim

Periksa setiap kalimat `laporan.md` terhadap `klaim.md` dan `tabel.md`. Laporkan hanya dua tingkat:
- **Fatal**: salah tentang klinik itu sendiri, angka, satuan, perbandingan angka, kutipan yang tidak persis, atau sumber yang tertukar (misalnya hasil ChatGPT ditulis sebagai hasil Google, atau hasil pertanyaan tanpa nama dipakai untuk pertanyaan yang menyebut nama).
- **Serius**: penyamarataan yang menghilangkan batas atau pengecualian di klaim, penilaian yang dibuat lebih kuat dari klaimnya, sebab atau saran yang ditambah sendiri, ramalan, atau klaim tentang pikiran atau perilaku pasien yang tidak diukur.

## Tugas 2. Klaim terhadap data mentah

Analis juga bisa salah. Folder `mentah/` berisi data asli:
- `chatgpt/`: 50 jawaban ChatGPT mentah (kolom `hasil.markdown`, `hasil.sources`, `hasil.items`).
- `google-dan-chatgpt-ringkas.json`: ringkasan hasil Google per halaman (ringkasan AI, daftar peta, 10 hasil biasa) dan per jawaban ChatGPT.
- `situs-teks/`: teks semua halaman situs estetikadental.com tanpa JavaScript, plus data terstruktur di bagian akhir tiap berkas.
- `hdmall-estetika.html`, `orange-jakpus.html`, `gbp.json` (profil Google), `ads-20440.json` (Google Ads, Jakarta), `kisi.png` dan `kisi2.png` (logo di bagian Rekanan Asuransi).

Cocokkan sedikitnya 12 klaim terpenting yang dipakai laporan dengan data mentah. Utamakan angka di judul dan ringkasan, hitungan merek pesaing, harga HDmall, jam buka, jadwal dokter, logo asuransi, dan kutipan. Laporkan setiap klaim yang tidak cocok dengan data mentah, dengan bukti dari berkasnya.

Jangan laporkan hal berikut, karena sudah diputuskan pendiri:
- Lampiran A meminta klinik memastikan daftar mitra, dan memakai angka "Sekitar 4 sampai 8 minggu" disertai kalimat bahwa kami tidak bisa memastikannya.
- Gaya bahasa, kalimat janggal, dan istilah yang belum dijelaskan.

Untuk tiap temuan, tulis tingkat, kutipan persis, alasan dengan merujuk ke klaim, tabel, atau berkas mentah, dan kalimat pengganti yang aman. Kalau tidak ada salah fatal atau serius, katakan dengan jelas. Jawab dalam bahasa Indonesia. Jangan mengubah berkas apa pun.
