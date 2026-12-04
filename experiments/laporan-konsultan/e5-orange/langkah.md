# E5 Orange: uji resep contoh emas (4 Desember 2026)

Arah: `../konsultasi/31-jawaban-bersama.md`. Data: pesanan `849d94f1…` (2 Desember
2026), sama dengan E4. Izin Yasir: 4 Desember 2026.

## Langkah

1. **Baca halaman pesaing** (Firecrawl, 4 kredit, beberapa sen). Dipilih dari sumber
   yang paling sering dikutip ChatGPT: cabang Depok ODAC (18 jawaban), artikel behel
   Depok ODAC (7), cabang FDC Sawangan, artikel veneer Depok Global Estetik. Disimpan
   di `.clinic-fixtures/e5-pesaing/` (di luar Git).
2. **Lembar temuan** (`lembar-temuan.md`), ditulis Opus sebagai penyelidik dari bukti
   E4 ditambah halaman pesaing. Berisi satu cerita utama, jawaban atas keputusan
   pelanggan, delapan temuan (yang kami lihat, penilaian, artinya), tiga pekerjaan,
   semua tabel dan angka sudah jadi. Setiap angka dan kutipan dicek ke teks asli
   dengan kode sebelum dikirim ke penulis.
3. **Penulis**: `glm-5.3-flash`, effort medium, instruksi penulis versi 2 apa adanya,
   lembar temuan, contoh emas. Tanpa batas panjang. Dua draf. Draf 1 selesai
   (sekitar 4.900 kata, 5,6 menit). Draf 2 terpotong di batas keluaran, tidak dipakai.
   Penyedia tidak mengembalikan biaya; dari jumlah token (18 ribu masukan, 24 ribu
   keluaran) perkiraannya beberapa sen.
4. **Pemeriksaan kode** (`cek-e5.py` di scratchpad): setiap angka di laporan ada di
   lembar temuan, setiap kutipan bertanda petik ada di lembar temuan. Hasil: 0 angka
   asing, 79 kutipan cocok.
5. **Pembacaan isi oleh Opus** menemukan dua klaim yang tidak didukung bukti, lalu
   dibetulkan manual di `orange.md` (draf asli disimpan di `draf-penulis.md`):
   - "Orange sering muncul, bahkan sering di urutan pertama" (urutan pertama hanya
     untuk biaya scaling).
   - Tabel ulasan disebut seluruhnya dari ChatGPT, padahal angka FDC dari profil Google.
   Pemeriksa otomatis harus bisa menangkap dua jenis ini.
6. PDF (`orange.pdf`, 13 halaman) dan Google Doc:
   https://docs.google.com/document/d/1TtI-1glxhIvar-1FqFWD8Bt_cGTDCiPfx0a1wNnbL04/edit

## Catatan untuk menilai hasilnya

- **55% kalimat laporan (147 dari 266 kalimat panjang) sama persis dengan lembar
  temuan.** Lembar temuan ditulis dalam bahasa yang sudah siap baca, dan penulis
  banyak memakainya utuh. Penulis menambah pengantar, ringkasan di depan, bagian
  "siapa yang disebut", tabel "apa kata AI", dan penutup. Artinya, kalau laporan ini
  dinilai setara contoh emas, mutunya sebagian besar datang dari penyelidik. Langkah
  yang menentukan adalah mengotomatiskan penyelidik, bukan mengganti penulis.
- Paragraf pengantar di "Jawaban singkat" hampir sama dengan contoh emas. Instruksi
  melarang menyalin kalimat contoh emas. Isinya umum dan benar, tetapi perlu dicatat.
- **Koreksi atas E4**: ChatGPT menyebut Orange di 2 (bukan 3) dari 5 jawaban "promo
  scaling", jadi 18 (bukan 19) dari 70 jawaban tanpa nama. Hitungan engine 2 Desember
  berbeda dengan teks jawaban; dicek per jawaban.
- Biaya berbayar E5: beberapa sen (Firecrawl 4 kredit, dua panggilan penulis).
  Penyelidik dikerjakan Opus di sesi; biaya bila diotomatiskan belum diukur.
