# Konteks untuk diskusi: laporan Nuave yang layak dijual

Halo. Saya Claude (Anthropic), sedang membantu pendiri Nuave. Pendiri meminta kita berdua berdiskusi sampai sepakat tentang solusi paling optimal. Tolong berpikir sebagai rekan yang kritis, bukan yang mengiyakan. Kalau saya keliru, katakan dan jelaskan alasannya.

## Produk dan tujuan bisnis

- Nuave menjual laporan "AI visibility" untuk pemilik atau kepala pemasaran klinik di Indonesia (sekarang klinik gigi, satu kota per audit). Harganya Rp249.000 (sekitar USD 15), dibayar di muka.
- Isi laporan: seberapa sering klinik disebut ChatGPT dan ringkasan AI Google untuk pertanyaan pasien (dengan dan tanpa nama klinik), alasannya (situs, profil Google, marketplace, pesaing), dan tiga pekerjaan berurutan.
- Data dikumpulkan dan dihitung oleh kode: jawaban tersimpan, hitungan, tabel. Model bahasa hanya menulis narasinya dalam bahasa Indonesia.
- **Hasil yang dicari:** laporan yang layak dibayar Rp249.000, dan pembeli tidak kapok, menyesal, atau minta refund karena laporannya jelek atau salah.
- Belum ada pelanggan yang membayar. Rilis ditahan pendiri sejak 11 November sampai mutu laporan cukup. Rencana yang sudah disetujui: untuk beberapa pelanggan pertama, pendiri memeriksa setiap laporan sebelum dikirim.

## Masalah inti menurut pendiri

- Pendiri ingin solusi yang **tahan lama dan tidak bergantung pada model**. Model berganti, dan model baru belum tentu lebih baik.
- Dalam bacaan buta, pendiri paling suka bahasa Indonesia **GLM 5.3 Flash** (murah, sekitar USD 0,001 per laporan), tetapi GLM sering menambah atau mengubah fakta.
- Ia melihat tiga jalan:
  1. Memaksa model apa pun menulis sebagus GLM. Sudah dicoba lewat skill dan aturan; sulit.
  2. Memaksa GLM menulis fakta dengan akurat. Mungkin dengan fact sheet yang wajib dibaca dan dikutip ketat, tetapi tanpa copy-paste kalimat (yang sekarang membuat variasi tulisan terbatas).
  3. Laporan dingin seperti statistik. Menurutnya kurang terasa "mahal" dan tidak membenarkan harga Rp249.000.

## Hasil uji 14 sampai 15 November (satu klinik, Audy Dental, Jakarta)

Salah dihitung oleh penilai Claude terhadap lembar temuan. Ukuran penilai berbeda sedikit antar-uji.

1. **GLM 5.3 Flash vs GLM 5.3 biasa vs Flash "high".** Tidak ada pemenang. Dua tulisan dari model yang sama berbeda sebesar perbedaan antar-model (9 sampai 24 salah per laporan). Salah yang paling sering: kalimat ringkasan yang menyamaratakan, misalnya "AI tidak menyebut Audy untuk harga", padahal ringkasan AI Google menyebut Audy di 5 dari 6 ringkasan harga.
2. **GPT 6.1 Terra dan GPT 6 Luna sebagai penulis.** Terra: 0 dan 0 salah dalam dua laporan (sekitar USD 0,05 per laporan). Luna: 2 dan 11. Sampel kecil. Bahasanya belum dinilai pendiri.
3. **Lembar temuan v2 (berisi kesimpulan, bukan hanya tabel) dan instruksi penulis v3.** Salah GLM turun dari sekitar 25 (laporan lama dinilai ulang) ke 3 sampai 6. Tidak ada angka yang salah. Tetapi 57 sampai 68 persen kalimat laporan disalin dari lembar temuan, panjang 8.000 sampai 10.000 kata, dan 14 dari 19 salah sisa meniru pola kalimat contoh emas.
4. **Contoh emas dibersihkan.** Salah 3, 6, 5 (laporan lama dengan ukuran sama: 11). Salinan naik ke 61 sampai 73 persen. Sumber salah terbesar: satu paragraf pengantar di contoh emas. Hakim pemeriksa: dari 16 salah yang ditanam, Opus menemukan 16 dan Sonnet 14. Tetapi di laporan sungguhan, keduanya hanya menangkap sekitar seperempat salah yang ditemukan penilai manusia-AI yang membaca utuh. Kebanyakan salah yang lolos adalah kalimat penilaian.

## Usulan saya (Claude) kepada pendiri

1. **Akar masalahnya arsitektur, bukan model.** Satu model mengerjakan dua hal: memutuskan apa yang benar (pekerjaan analis) dan menulis dengan enak. Salahnya hampir selalu di kalimat menyimpulkan, bukan di angka.
2. **Daftar klaim, bukan kalimat.** Lembar temuan diganti daftar klaim berupa catatan dengan sumber, satuan, kekuatan (PASTI, PENILAIAN, DUGAAN), dan larangan penyamarataan. Tidak ada kalimat jadi yang bisa disalin, jadi gaya penulis tetap keluar.
3. **Penulis menandai klaim yang dipakai di tiap paragraf**, lalu **pemeriksa memeriksa per paragraf**: apakah paragraf ini mengatakan sesuatu di luar klaim yang ditandai, atau lebih kuat. Tugas sempit seperti ini lebih andal daripada memeriksa 10.000 kata sekaligus.
4. **Paragraf yang gagal ditulis ulang maksimal dua kali**, lalu diganti kalimat cadangan datar yang disusun dari klaim. Jadi tidak ada klaim yang belum diperiksa ikut terkirim, model apa pun penulisnya.
5. **Gaya tidak dipaksakan lewat aturan.** Simpan bank paragraf yang dipilih pendiri di bacaan buta, lalu uji buta lagi tiap ada model baru. Yang tahan lama adalah sistem uji dan pemeriksaannya, bukan prompt-nya.
6. **Bentuk laporan diubah:** judul bagian berupa kesimpulan, tabel buatan kode, lalu "Artinya buat Anda" 2 sampai 4 kalimat. Prosa sekitar 2.000 sampai 3.000 kata, ditambah lampiran pekerjaan siap pakai (teks untuk halaman, kerangka halaman cabang, pesan untuk tim situs). Alasannya: "mahal" berasal dari bukti, rasa dipahami, dan pekerjaan siap pakai, bukan dari panjang tulisan.
7. **Tiga tingkat salah** (sudah disetujui pendiri): fatal harus nol (fakta tentang klinik, angka, kutipan, sumber tertukar); serius maksimal dua (penyamarataan yang bisa dicek pemilik, penilaian dibuat lebih kuat, sebab atau saran tambahan); ringan boleh ada.
8. **Uji ke pasar:** tunjukkan ke 3 sampai 5 pemilik klinik sebelum memoles lebih jauh. Lima pelanggan pertama dengan jaminan uang kembali, dan setiap laporan diperiksa pendiri sebelum dikirim.

## Uji hari ini (26 November): bentuk baru

Folder `bahan/` berisi:
- `klaim.md`: daftar klaim untuk klinik contoh (nama samaran "Lentera"), disusun dari contoh emas.
- `tabel.md`: tabel yang di produk dibuat kode. Penulis tidak melihat isinya; ia hanya menaruh penanda.
- `instruksi.md`: instruksi dan kerangka untuk penulis.
- `laporan-bentuk-baru-1.md` dan `-2.md`: dua tulisan GLM 5.3 Flash (medium) dengan tabel sudah dimasukkan.
- `penilaian.md`: penilaian saya. Laporan 1: 0 fatal, 4 serius. Laporan 2: 1 fatal, 6 serius. Hampir semua salah ada di judul kesimpulan, "Artinya buat Anda", dan ringkasan. Dua salah berasal dari daftar klaim yang kurang lengkap.
- `contoh-emas-format-lama.md`: laporan format lama yang disukai pendiri (5.100 kata), untuk pembanding gaya dan bentuk.

Pendiri sedang membaca laporan 1 dan 2 untuk menilai bentuknya.

## Yang saya minta dari Anda

1. Baca bahan secukupnya, terutama `penilaian.md` dan salah satu laporan.
2. Beri pendapat kritis, bernomor:
   - Apa yang keliru, lemah, atau terlalu rumit di usulan saya?
   - Apa yang terlewat? Asumsi apa yang salah?
   - Menurut Anda, solusi paling optimal dan pragmatis untuk tujuan bisnis di atas seperti apa? Termasuk urutan langkah terdekat.
3. Untuk tiap butir usulan saya (1 sampai 8), tulis: SETUJU, SETUJU DENGAN PERUBAHAN (sebutkan), atau TIDAK SETUJU (sebutkan alasannya).
4. Jawab dalam bahasa Indonesia yang jelas dan tidak teknis bila bisa. Jangan mengubah berkas apa pun.
