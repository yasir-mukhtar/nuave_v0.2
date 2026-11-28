# Hasil diskusi Claude dan Astra 6.2 (medium)

26 November 2026 · dua putaran · lewat Codex, model `gpt-6.2-astra`, pengaturan medium

Tujuan: laporan yang layak dibayar Rp249.000, pembeli tidak kapok atau minta refund, dan cara membuatnya tidak bergantung pada satu model.

## Kesepakatan

1. **Kerangka tidak boleh memuat kesimpulan.** Uji hari ini membuktikan: petunjuk judul "pertanyaan wilayah kosong" yang ditulis Claude menyuruh penulis menulis hal yang salah. Kesimpulan hanya datang dari daftar klaim.
2. **Yang dijaga persis adalah makna, bukan kalimat.** Kutipan, angka beserta satuannya, sumber (ChatGPT, ringkasan AI Google, peta, situs), pembanding, dan pengecualian yang menentukan arti tidak boleh berubah. Di luar itu penulis bebas berbahasa. Penulis juga diberi tabel, bukan hanya penanda tempat tabel.
3. **Kalimat cadangan yang aman.** Analis menyiapkan kesimpulan setiap bagian dalam kalimat datar. Kalau tulisan penulis gagal diperiksa, kalimat datar itu yang dipakai. Kalau buktinya sendiri meragukan, kesimpulan itu dikeluarkan atau diputuskan pendiri. Tidak ada tulis ulang berulang-ulang.
4. **Tingkat salah.** Nol fatal dan maksimal dua serius dipakai untuk membandingkan draf. Laporan yang dikirim harus bebas dari semua salah fatal dan serius yang sudah ditemukan. Salah satuan diperlakukan sama dengan salah angka.
5. **Bentuk laporan.** Ringkasan satu halaman, tabel bukti, dan lampiran yang bisa diteruskan ke tim dipertahankan. "Artinya buat Anda" dipakai hanya bila mengubah keputusan pemilik. Target jumlah kata dilepas. Judul deskriptif boleh dipakai kalau bukti belum mendukung kesimpulan.
6. **Memilih penulis (GLM, Terra, atau model berikutnya)** berdasarkan bacaan buta pendiri dan menit koreksi sampai draf siap kirim, bukan jumlah salah menurut hakim AI.
7. **Lima pesanan pertama dikerjakan manual dengan bantuan kode.** Bukti dikumpulkan dan disimpan sekali per klinik, lalu analisis dan penyuntingan dikerjakan manual. Pendiri menyetujui kesimpulan penting dan membaca naskah akhir. Ada jaminan uang kembali. Rugi terbatas diterima sebagai biaya belajar.
8. **Pemeriksa otomatis membantu editor sejak awal, tetapi baru boleh meloloskan pengiriman setelah terbukti.** Syaratnya:
   - setiap koreksi pendiri dicatat (kalimat asli, perbaikan, tingkat salah, bukti, asal masalah: data, penafsiran, atau penulisan);
   - beberapa klinik utuh disisihkan untuk uji akhir;
   - pada laporan sungguhan, pemeriksa menangkap semua salah fatal dan minimal 90 persen salah serius, dengan waktu untuk alarm palsu ikut dihitung;
   - pemeriksaan dilepas bertahap: kasus yang polanya sudah teruji lebih dulu, sambil tetap mengambil sampel acak setelah dibuka;
   - satu salah fatal yang lolos membuat kasus sejenis kembali ditahan;
   - setiap ganti model, uji yang sama dijalankan ulang.
9. **Spec 028 dibangun bertahap selama pilot.** Yang didahulukan adalah pekerjaan berulang yang paling banyak menyita waktu menurut catatan pesanan nyata.

## Urutan langkah yang disepakati

1. **Perbaiki contoh Lentera:**
   - kerangka tanpa kesimpulan;
   - satuan K24 dipastikan dari bukti asal, atau angkanya dikeluarkan;
   - penulis melihat tabel;
   - halaman pertama menjelaskan bahwa audit dilakukan dalam satu hari dan ChatGPT ditanya dari Indonesia;
   - satu contoh pertanyaan beserta hasilnya ditampilkan di awal.
2. **Tunjukkan contoh itu ke 3 sampai 5 pemilik klinik.** Tanyakan apa yang mereka pelajari, pekerjaan mana yang mereka dahulukan, dan bagian mana yang akan mereka kirim ke timnya. Sambil menunggu tanggapan, jalankan dua hal berikut.
3. **Latihan pesanan penuh untuk satu klinik satu cabang,** dari awal sampai siap kirim. Catat biaya agen, waktu kerja aktif pendiri, dan lama sampai selesai. Sekalian uji buta GLM lawan Terra pada bahan yang sama.
4. **Buka slot berbayar satu per satu** sampai lima pesanan, dengan tenggat yang bisa dipenuhi. Catat pekerjaan mana yang benar-benar diteruskan pembeli ke timnya.
5. **Bangun Spec 028 bertahap,** lalu buka pengiriman otomatis secara terbatas setelah syarat di butir 8 terpenuhi.

## Yang berubah dari usulan awal Claude

- **Tulis ulang maksimal dua kali: ditarik.** Diganti langsung dengan kalimat cadangan.
- **Mengunci judul dan semua kalimat berangka: ditolak Astra.** Alasannya, cara itu terlalu membatasi gaya tetapi tidak menangkap lompatan tanpa angka, misalnya "usaha pemasaran Anda bekerja pada orang yang hampir pasti sudah memilih". Diganti dengan menjaga makna (kesepakatan 2).
- **"Jual segera" (usul awal Astra): direvisi.** Mesin laporan belum ada, jadi biaya dan waktu satu laporan perlu diukur dulu lewat satu latihan penuh sebelum menerima pembayaran.
- **Penilaian Claude atas laporan 1 dan 2 terlalu keras di satu titik.** Judul "kemungkinan besar sebabnya" turun dari serius ke ringan, karena klaim aslinya memang "salah satu alasan yang paling mungkin".

## Yang belum diuji

- Semua penilaian salah hari ini berasal dari satu penilai (Claude).
- Biaya dan waktu satu laporan konsultan dari awal sampai akhir belum pernah diukur.
- Belum ada pemilik klinik yang membaca laporan.

Transkrip lengkap: `KONTEKS.md`, `astra-1.md`, `claude-2.md`, `astra-2.md` di folder ini.
