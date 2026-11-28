# Jalur produksi laporan (tahap 1, mulai 28 November 2026)

Tujuan: satu jalur yang bisa dijalankan produk dengan model, tanpa Claude di percakapan.

1. Kode mengambil data (ChatGPT, Google, situs, profil Google, Google Ads).
2. **Kode menghitung semua angka** (`hitung.py` menghasilkan `fakta-kode.json`).
3. Model analis menulis penilaian, kesimpulan, dan tiga pekerjaan (model dipilih lewat uji).
4. GLM 5.3 FlashX menulis dari pustaka paragraf.
5. Qwen 4 Max memeriksa per bagian, dua arah, dua kali.

## Sudah ada

- `hitung.py`: semua angka ChatGPT dan Google dari data mentah. Aturan hitung sama dengan laporan Estetika: judul gambar tidak dihitung, dan satu jawaban dihitung satu kali per merek. Daftar merek pesaing (`merek.json`) masih manual. Rencananya disusun model analis dari nama klinik yang muncul.
- `uji-hitung.py`: 27 angka hasil kode dibandingkan dengan angka laporan Estetika yang sudah diverifikasi empat lapis. Saat ini **27/27 cocok**.
- `uji-estetika/`: data mentah Estetika dan konfigurasinya.

## Berikutnya

Fakta situs dihitung otomatis (halaman harga, jam buka di tiap halaman, isi tanpa JavaScript, logo, data terstruktur). Lalu pengambilan data dijadikan satu perintah per klinik, uji model analis, dan perangkaian penulis dan pemeriksa.
