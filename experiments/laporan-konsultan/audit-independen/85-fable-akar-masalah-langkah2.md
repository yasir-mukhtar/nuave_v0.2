## Akar masalah

Yang terpotong adalah gejala. Akarnya ada empat, dan semuanya soal cara kerja.

1. **Angka batas ditebak agar biaya terlihat cocok dengan janji, bukan diukur.** Riwayat git menunjukkan batas Langkah 2 sudah pernah dinaikkan dari 8.000 ke 18.000 sesudah Gerbang A. Saat perombakan v2, batas itu diturunkan lagi ke 12.000, padahal tugas Langkah 2 justru membesar menjadi menulis seluruh laporan. Penurunan itu membuat perkiraan pas di target USD 0,50–0,60.
2. **Data untuk menghitungnya sudah ada, tetapi tidak dipakai.** Gerbang A mengukur sekitar 0,7 token per karakter. JSON gladi buatan tangan kira-kira 19–20 ribu karakter (taksiran saya), jadi butuh sekitar 13–14 ribu token. Hitungan gratis ini sudah menunjukkan 12.000 tidak cukup.
3. **Keluaran yang sudah dibayar dibuang.** Kode hanya mencatat panjangnya, tidak menyimpan teksnya. USD 0,35 itu tidak menghasilkan pelajaran apa pun, misalnya berapa kartu yang sudah selesai.
4. **Gladi tidak pernah menguji perilaku model.** Gladi kering hanya berhitung dengan angka tebakan, dan gladi rakit memakai JSON sempurna buatan tangan. Tidak ada satu pun tes "model berhenti karena batas".

Satu pihak (Neon) menulis kode, memilih angka, menghitung perkiraan, dan menyatakan siap. Peninjau memeriksa rencana, bukan angka. Itu sebabnya masalah berulang.

Penyakit yang sama masih ada di dua tempat lain:
- **Langkah 1** berbatas 4.000 token, dan dari biayanya (0,268) saya taksir terpakai sekitar 3.400. Ini juga penjelasan melesetnya perkiraan Langkah 1.
- **Panggilan perbaikan** juga berbatas 4.000, cukup untuk kira-kira dua kartu saja.

## Pilihan solusi dan rekomendasi

Biaya per laporan tanpa perubahan desain sekitar USD 0,70–0,80 (lihat bagian Biaya).

| Pilihan | Biaya per laporan | Tambahan kode | Risiko |
|---|---|---|---|
| A. Naikkan angka saja | tetap | 1 baris | Pola lama. Batas waktu 210 detik jadi korban berikutnya. |
| B. Satu panggilan, batas jadi plafon teknis, keluaran selalu disimpan | tetap | sekitar 50 baris | Masih semua-atau-hangus bila JSON rusak, tetapi kegagalan menghasilkan data. |
| C. Pecah jadi 2–3 panggilan dengan checkpoint | tambah 0,03–0,10 | 150+ baris, prompt baru, penggabung | Kode baru yang belum teruji. Kartu bisa tidak nyambung. |
| D. Lanjutkan dari potongan | mahal saat terjadi | sedang | Menyambung JSON di tengah kalimat rapuh. Mengobati gejala. |
| E. Keluaran terstruktur API | tetap | sedang | Tidak mencegah terpotong, hanya menjamin bentuk. Dokumentasinya belum bisa saya periksa di sesi ini. |
| F. Ganti format JSON | – | tulis ulang pengaman dan perakit | Tidak perlu. JSON per kartu sudah tepat. |

**Saya merekomendasikan B.** Bedanya dari tambalan lama ada pada aturan, bukan angkanya:
- Batas token berhenti menjadi alat hemat. Batas tidak menghemat apa pun saat berhasil dan menghanguskan semuanya saat nyaris berhasil. Pasang 24.000 untuk Langkah 2 (sama dengan setelan mesin website) dan 8.000 untuk Langkah 1 dan perbaikan.
- Batas waktu Langkah 2 naik ke 420 detik.
- Keluaran berbayar selalu disimpan, termasuk yang ditolak.
- Tidak ada coba ulang otomatis dengan setelan yang sama.
- Perkiraan biaya dihitung dari ukuran nyata.
- Model diminta menulis JSON rapat tanpa indentasi, supaya lebih hemat.

C saya tetapkan sekarang sebagai langkah cadangan, bukan tambalan dadakan.

## Kriteria berhenti (anti roda hamster)

- **Percobaan:** Nirmala mendapat tepat satu percobaan berbayar Langkah 2, sesudah semua gerbang gratis di bawah lulus.
- **Lulus teknis**, semuanya wajib:
  - berhenti normal dan JSON sah;
  - pemakaian token paling banyak 70% dari batas;
  - 8 kartu utuh, nol kartu dibuang, nol pelanggaran sesudah paling banyak satu perbaikan;
  - satu perintah dari awal sampai HTML;
  - biaya paling banyak USD 0,85.
- **Lulus mutu:** Yasir membaca HTML dan menjawab ya atau tidak atas "berani kirim tanpa ubah satu huruf". Itu penilaian, bukan suntingan.
- **Gagal teknis sekali:** pindah ke C, satu percobaan. Gagal lagi berarti desain ini berhenti, tanpa tambahan dana.
- **Lulus teknis tetapi Yasir menjawab tidak:** paling banyak satu putaran perbaikan aturan umum, bukan aturan khusus Nirmala. Masih tidak berarti berhenti.
- **Tanda roda hamster:** setiap perubahan angka tanpa data ukur yang tertulis.

Status "selesai" di kode sekarang tidak cukup sebagai definisi berhasil. Kode boleh membuang kartu yang gagal, termasuk kartu tiga prioritas, dan tetap melapor selesai.

**Soal tanpa suntingan, terus terang:**
- Tanpa campur tangan teknis itu realistis.
- "Setara contoh emas di setiap laporan tanpa dilihat manusia" belum pernah terbukti sekali pun. Mesin belum pernah menghasilkan satu laporan v2 utuh, dan hasil Gerbang A masih butuh suntingan 30–45 menit.
- Pengaman hanya bisa memeriksa angka, kutipan, dan tanda baca, bukan ketajaman bisnis.
- Tiga klinik lulus membuktikan "bisa", bukan "selalu".
- Keputusan untuk Yasir: laporan yang gagal pengaman diapakan tanpa manusia? Pilihannya ulang otomatis sekali, lalu tunda dan beri tahu pembeli, atau kembalikan uang. Jangan diam-diam mengirim versi yang dipangkas.

## Kegagalan berikutnya dan cara menangkapnya gratis

1. **Putus karena batas waktu.** Langkah 1 berjalan sekitar 110 token per detik, jadi 16–18 ribu token butuh 150–170 detik atau lebih, mepet 210. Bila putus, statusnya "tertahan" dan butuh perintah manual. Tangkap dengan hitungan ini, lalu naikkan batas waktu.
2. **JSON rusak satu karakter**, misalnya tanda kutip biasa di dalam kalimat. Tangkap dengan tes model tiruan yang mengembalikan JSON rusak dan jawaban terpotong. Tes seperti ini belum ada.
3. **Bentuk JSON tak terduga membuat perakit macet.** Tangkap dengan menghapus tiap kolom dari JSON gladi satu per satu. Perakit tidak boleh macet.
4. **Pengaman terlalu galak terhadap tulisan model asli**, misalnya aturan titik dua atau kutipan harfiah. Tangkap dengan menjalankan pengaman pada tulisan Opus yang sudah lunas, yaitu rencana Langkah 1 dan berkas Gerbang A.
5. **Perbaikan terpotong di 4.000 token**, lalu kartu dibuang. Tangkap dengan hitungan ukuran kartu.
6. **Cache dingin.** Melanjutkan dari checkpoint lebih dari 5 menit kemudian menambah sekitar USD 0,17. Ini pasti terjadi pada Nirmala.
7. **Klinik lain berbeda bentuk datanya.** Tangkap dengan gladi kering, plus cetak ukuran prompt Langkah 2 yang sebenarnya untuk ketiga klinik.

## Biaya

- **Per laporan** (taksiran saya dari tagihan nyata dan harga di kode): Langkah 1 sekitar 0,27, Langkah 2 hangat 0,39–0,47, perbaikan 0–0,08. Totalnya **sekitar USD 0,70–0,80**, bukan 0,49.
- **Nirmala sekarang:** hanya Langkah 2, tetapi dingin, sekitar USD 0,55–0,65.
- **Sisa USD 1,25 tidak cukup untuk tiga klinik.** Cukup untuk Nirmala, dan sisanya (sekitar 0,60) tidak aman untuk satu klinik penuh.
- **Tiga klinik** butuh sekitar USD 2,10, atau sekitar 2,60 dengan cadangan satu kegagalan.
- **Usul:** jangan tambah dana sekarang. Bila Nirmala lulus teknis dan lulus baca Yasir, baru naikkan plafon sekitar USD 1,50 (menjadi 4,50) untuk dua klinik lain.

REKOMENDASI: Pilih B, lalu jalankan tepat satu percobaan Nirmala sesudah gerbang gratis lulus; bila gagal teknis pindah sekali ke C, dan dana untuk dua klinik lain (sekitar USD 1,50) baru diminta sesudah Nirmala lulus teknis dan lulus baca Yasir.
