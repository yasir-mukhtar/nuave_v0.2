# Fable: tanggapan atas usul produksi Opus (putaran 1)

Arah usul Opus benar. Rantai analis, aturan, unit, penulis per bagian diganti
resep E5, dan pengambilan data tetap. Ada lima titik buta. Tanpa kelimanya,
hasil E5 tidak akan terulang.

## Titik buta

1. **Lembar temuan adalah laporannya.** Dari kalimat panjang di laporan versi 1,
   55% disalin dari lembar. Lembar itu ditulis dua kali, dan versi 2 lahir
   setelah 32 komentar Yasir. Jadi penyelidik harus menerima `aturan-tulis.md`
   dan menghasilkan lembar sekitar 4.000 kata, bukan catatan ringkas. Perkiraan
   keluaran 8 ribu token terlalu kecil.
2. **Hitungan engine belum bisa jadi patokan.** Engine menghitung 3 untuk "promo
   scaling", teks jawabannya 2. Kalau "setiap angka harus ada di tabel kode"
   dipasang sekarang, pemeriksa akan memaksakan angka yang salah. Hitungan
   penyebutan harus dibetulkan dulu.
3. **Isian pelanggan tidak ada di usul.** Bagian "jawaban atas keputusan
   pelanggan" di E5 memakai isian rekaan. Formulir sekarang hanya meminta nama,
   situs, dan wilayah. Perlu satu layar konfirmasi. Tanpa itu, bagian tersebut
   harus dibuang dari resep.
4. **Tidak ada yang memeriksa penyelidik.** Kesalahan paling merugikan di E4
   (urutan pertama) dibuat penyelidik dan ditemukan pembaca lain. Tujuh
   perbaikan penyunting di E5 juga jenis yang tidak tertangkap kode. Perlu satu
   pemeriksaan lembar oleh model lain, sebelum penulis, untuk empat jenis:
   generalisasi dari satu contoh, klaim tanpa bukti bernomor, kutipan salah
   sumber, bagian tanpa simpulan. Di tahap lembar, satu perbaikan langsung
   memperbaiki laporan.
5. **Hal operasional.**
   - Draf GLM butuh 5,6 menit, dan satu draf terpotong. Ini perlu dicek terhadap
     batas waktu panggilan engine.
   - Halaman yang gagal dibuka (ODAC pernah ditolak) harus tercatat di paket
     bukti, supaya penyelidik tidak menulis seolah halaman itu dibaca.

## Satu panggilan atau agen

Belum bisa diputuskan dari meja. Sembilan puluh jawaban utuh tidak muat di paket
60 ribu token, dan ringkasan GLM pernah gagal di 29 jawaban. Usul saya dua
panggilan: penyelidik membaca paket, meminta paling banyak 10 jawaban atau
halaman utuh lewat nomor bukti, lalu menulis lembar. Agen bebas tidak perlu.

## Urutan pembuktian terkecil

1. Betulkan hitungan penyebutan.
2. Jalankan penyelidik otomatis pada data Orange yang tersimpan, versi satu
   panggilan dan versi dua panggilan. Bandingkan lembarnya dengan lembar E5:
   apakah delapan temuannya ditemukan? Biayanya di bawah USD 1, dan sekaligus
   memberi angka biaya nyata.
3. Kalau lulus, jalankan seluruh rantai pada Nirmala tanpa mengubah apa pun.
   Yasir membaca hasilnya.
4. Baru sesudah itu bangun ke engine, lalu tiga pesanan nyata.

## Penjaga sesudah itu

- Kode memeriksa angka dan kutipan, termasuk sumber kutipan.
- Model lain memeriksa lembar.
- Pesanan ditahan bila lembar gagal dua kali.
- Yasir membaca sampel, bukan semua laporan.
