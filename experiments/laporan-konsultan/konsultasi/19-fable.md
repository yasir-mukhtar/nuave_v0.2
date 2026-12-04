# Tahap 2 Fable (analis kedua): akar masalah, perbaikan, rencana iterasi

Diserahkan Fable ke sesi Claude, 4 Desember 2026. Ringkasan setia isi laporannya.

## Putusan
Laporan flop karena bagian yang menghasilkan nilai contoh emas, yaitu
penyelidikan, tidak pernah dibangun di mesin. Yang dibangun: pengukur hitungan,
penulis, pemeriksa, batas biaya. Fable tidak setuju dengan arah E1–E3 (laporan
satu keputusan); Yasir tidak pernah memintanya.

## Lima akar (urut paling menentukan)
A. Penyelidik tidak pernah diproduksikan (terlewat, bukan keputusan); contoh emas
   diwariskan sebagai gaya, bukan jenis bukti.
B. Urutan bukti terbalik: situs dibaca sebelum AI ditanya; halaman yang dikutip AI
   (Orange: /depok/ 39, /location/ 19, /clinics/pekapuran/ 9, /pricing/ 5) dan
   sumber pihak ketiga (caribisnis.id 247) tidak dibaca.
C. Lapisan fakta hanya hitungan; isi jawaban tidak dibongkar meski sudah dibayar.
D. Ukuran mutu diganti tanpa disadari: sejak 28 Nov tak ada yang membaca laporan
   utuh; pemeriksa memperlakukan wawasan sebagai risiko; belum diuji pada contoh emas.
E. Sasaran tidak pernah dikunci; tiap putaran memperbaiki kegagalan putaran lalu.

Koreksi atas dugaannya sendiri: halaman utuh tersimpan (yang dipotong 1.200 karakter
adalah masukan analis); pickPages mendahulukan halaman wilayah tetapi /depok/ tidak
ada di daftar tautan; sisa anggaran USD 3,7 nyata tetapi penyelidik harus dibatasi.
Temuan baru: perbandingan analis lawan aturan (1 Des) tidak menguji analis sebagai
penyelidik (satu panggilan tanpa alat, diberi hitungan, kerangka sama).

## Perbaikan: sembilan langkah, bertanya dulu baru membaca
1 panel 18 pertanyaan disusun dengan tahu cabang/layanan, dibekukan per klinik;
2 tanya ChatGPT dan Google; 3 bongkar tiap jawaban (urutan, direkomendasikan/
terdaftar, atribut, klaim, sumber, kutipan diperiksa kode) dengan model murah;
4 baca halaman klinik yang dikutip, 5–8 sumber pihak ketiga, halaman 3 pesaing;
5 profil Google per nama cabang; 6 cocokkan klaim AI dengan halaman dan isian
pelanggan; 7 penyelidik model kuat, dua panggilan, boleh minta ≤10 halaman;
8 penulis laporan utuh dengan contoh emas sebagai acuan (GLM Flash, cadangan
Sonnet); 9 pemeriksa dikalibrasi agar contoh emas lolos, plus satu pembacaan utuh.

Bentuk: kerangka contoh emas, 2.000–2.800 kata, 8–10 halaman bergambar (jawaban
singkat; matriks posisi; tabel kata AI lawan fakta + jawaban beranotasi; 4–7
temuan; pesaing dan sumber; 1–3 pekerjaan + yang ditunda; lembar cek ulang;
lampiran). Tanpa skor, proyeksi pendapatan, rencana 90 hari. Alasan kembali: panel
beku + lembar cek ulang.

Biaya per pesanan (perkiraan): sekitar USD 2,3–4,0; risiko terbesar penyelidik.
Isian pelanggan minimal: cabang di wilayah; 1–3 layanan yang didorong; fakta
resmi singkat (harga mulai, jam buka, BPJS/asuransi), boleh dilewati.

## Rencana: E4 laporan utuh Orange (2 Des) dengan cara yang bisa ditiru mesin
Opus menjalankan sembilan langkah berurutan dan mencatat tiap langkah; tulisan
bebas tidak dihitung. Panggilan berbayar ≤ USD 1,50 (ambil ~35 halaman, bongkar
180 jawaban, penulis GLM, cari profil cabang); peran penyelidik oleh Opus dari
berkas ringkas, ≤10 permintaan halaman. Keluaran: PDF, lembar temuan, catatan
langkah dengan proyeksi biaya, hasil uji pemeriksa pada contoh emas.
Ukuran lulus: lima jawaban ada; ≥5 temuan dari bukti di luar tabel hitungan dan
≥1 hal yang sudah berjalan baik; semua angka/kutipan tertelusur; uji tukar nama;
pembaca buta model baru; tidak lebih rendah dari contoh emas; proyeksi ≤ USD 4.
Lalu Yasir membaca PDF utuh. E5: resep yang sama tanpa diubah pada Nirmala.

## Tidak setuju dengan Astra
Laporan satu keputusan; konteks pemilik sebagai syarat; letak kekurangan (juga
pengumpulan, bukan hanya analisis); eksperimen tulis tangan USD 0 tidak menguji
mesin; ukuran lulus yang bergeser. Setuju: peta bukan pembuka, tiga pekerjaan
tidak wajib, disebut lawan direkomendasikan, kutipan lawan halaman resmi, cek
ulang dengan aturan keputusan, PR 248 ditutup.

## Untuk Yasir
1. Sasaran contoh emas + tiga hal (tabel kata AI lawan fakta, sebut lawan
   rekomendasi, tiga gambar), bukan tiga laporan ideal utuh?
2. E4 boleh memakai panggilan berbayar sampai USD 1,50?
3. Panel pertanyaan dibekukan per klinik?
