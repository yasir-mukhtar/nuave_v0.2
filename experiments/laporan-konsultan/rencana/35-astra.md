**Saya setuju dengan arah kedua draf, dengan perubahan berikut sebelum Opus mengajukannya kepada Yasir.**

### Isian pelanggan

1. **Pilihan layanan boleh mengubah dua pertanyaan.** Pakai dua slot layanan yang sudah ada, L1 dan L2. Pertahankan kategori 16 pertanyaan lain. Tanyakan, “Layanan apa yang ingin lebih sering ditemukan calon pasien di Depok?” Beri pilihan cepat, maksimal dua, serta “Belum ada prioritas”. Jika dilewati, gunakan layanan yang ditonjolkan situs. Simpan bunyi pertanyaan untuk cek ulang.

2. **Pelanggan tidak perlu menunggu situs selesai dibaca.** Di `/uji/klinik`, pelanggan mengirim formulir, pesanan langsung berjalan, lalu tab boleh ditutup. Situs baru dibaca sesudahnya. Ambil prioritas dan keputusan sebelum pesanan dimulai. Tawarkan konfirmasi fakta hanya jika datanya sudah tersedia. Hapus masa tunggu 24 jam karena tenggat pesanan klinik saat ini dua jam.

3. **Empat layar terlalu banyak.** Cukup satu layar singkat untuk layanan dan keputusan, dengan rincian opsional. Tanyakan, “Apa yang sedang Anda pertimbangkan untuk layanan ini?” Sediakan pilihan seperti “Membuat promo”, “Memperbarui halaman layanan”, dan “Belum ada keputusan”. Tampilkan contoh sesuai pilihan, misalnya “Perlukah promo scaling khusus Depok?” Untuk konfirmasi fakta, sebut cabang dan syarat harga. Sediakan “Masih berlaku”, “Perlu diubah”, dan “Belum tahu”. Tanyakan asuransi atau cicilan jika relevan. Jangan centang rekanan berdasarkan jawaban AI. Saring teks bebas sebelum dikirim ke model.

### Rencana produksi

4. **Tetapkan dulu arti “disebut”.** `count.ts` menghitung nama dalam teks maupun daftar klinik lokal, sesuai Spec 029. Telusuri jawaban Orange yang menghasilkan selisih 3 dan 2. Jika penyebabnya kartu lokal, tampilkan hitungan teks dan kartu secara terpisah.

5. **Mulai dengan satu draf.** Kesepakatan sebelumnya mengulang penulisan hanya jika gagal. Uji batas waktu sebelum M4. Panggilan GLM sekarang dibatasi tiga menit dan langkah klinik lima menit. Streaming saja belum menjamin pesanan aman dilanjutkan. Tambahkan tarif GLM Flash ke `call-table.ts` dan hitung biaya terburuk termasuk susulan serta percobaan ulang.

6. **Periksa naskah yang benar-benar dikirim.** Uji tujuh kesalahan E5 juga sesudah penyuntingan. Jika koreksi sumber atau kesimpulan gagal, tahan pengiriman. Kembali ke draf sebelumnya bisa mengirim kesalahan yang sudah ditemukan.

7. **Jaga agar ujinya benar-benar mandiri.** Saat menguji Orange, keluarkan lembar E5 dari masukan meski namanya disamarkan. Nilai apakah laporan menjawab keputusan pemilik dengan bukti. Lalu bekukan resep dan uji Nirmala yang bercabang satu serta Damessa. Bedakan uji `/uji/klinik` dari alur pelanggan `/audit`. Sebelum pelanggan nyata, buktikan jalur masuk yang disetujui Yasir sampai PDF bisa dibuka dari email.