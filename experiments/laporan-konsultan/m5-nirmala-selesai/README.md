# Laporan Nirmala, diselesaikan dari lembar temuan tersimpan (5 Desember 2026)

Permintaan Yasir: laporan Nirmala selesai, dengan solusi yang disepakati Opus, Astra, dan
Fable. Engine otomatis menahan tiga pesanan uji (lihat `../m4/41-kesimpulan-batch-nirmala.md`),
jadi laporan ini diselesaikan lewat jalur skrip yang terbukti di M3, dengan pembacaan akhir
setara manusia.

Langkah:

1. Ekspor pesanan NV-P93ZQN dari D1 produksi (`scripts/clinic-replay/export.sh`, hanya baca;
   data mentah tidak masuk Git).
2. Lembar temuan yang sudah dua kali diperbaiki diambil dari catatan `r-held`. Tiga tanda
   terakhir dicek ke data mentah: CariBisnis memang dikutip di 5 dari 5 jawaban N1, artikel
   Damessa memang dikutip di 5 dari 5 jawaban P2 (dua tanda pemeriksa keliru). Satu kalimat
   behel yang terlalu mutlak dibetulkan. `sheetCodeCheck` engine lulus tanpa tanda.
3. `rantai-l3.py` (salinan `m3-nirmala/rantai.py` mulai L3): penulis GLM dua panggilan,
   pemeriksaan kode dan Qwen, penyunting Opus (31 pasangan, 0 gagal), pemeriksaan akhir kode
   0 tanda, Qwen 0 tanda. Biaya USD 0,69.
4. Pembaca kedua (Fable) mencocokkan semua hitungan dan lebih dari 150 kutipan dengan data
   mentah lewat skrip. Tiga kesalahan isi ditemukan dan dibetulkan:
   - "Nirmala Dental" disebut di 7 dari 70 jawaban tanpa nama, bukan 9: dua jawaban hanya
     memuat alamat nirmaladental.com sebagai tautan sumber (pola hitungan kode ikut
     menangkap alamat itu). P2 menjadi 3 dari 5, T3 1 dari 5, dengan varian nama 15 dari 70.
   - Artikel Espos memang menulis "Klinik Gigi Nirmala, Mulai dari Rp12.000.000"; lembar
     menyebut bagian itu terpotong karena hanya melihat ringkasan paket.
   - Klaim "ChatGPT menjawab dari data peta" diturunkan menjadi penilaian.
   Sembilan perbaikan kecil lain (iklan sebagai penilaian, rasio ulasan, jumlah halaman
   terbaca, kata internal "kode", dan lain-lain). Semua 33 pasangan diterapkan.
5. Rakit dengan fungsi engine (`placeOverview`, `withAppendix`, `appendixB`), gambar tiruan
   Ringkasan AI Google G-N2-2 (`m3-nirmala/mockup.py`), PDF lewat Pandoc dan Chromium
   (204 halaman, sebagian besar Lampiran B). Semua halaman dicek tampil.

`hasil/L6-akhir.json`: tiga tanda kode tersisa berasal dari perbaikan pembaca kedua yang sudah
dicek ke data mentah (angka 29 dan 100, dan kutipan tanpa tanda "#" Markdown).

Pelajaran untuk engine: pola hitungan nama ikut menangkap alamat situs di tautan sumber
(`nirmala\s*dental` cocok dengan "nirmaladental.com"). Hitungan "disebut" harus mengabaikan
tautan dan daftar sumber.
