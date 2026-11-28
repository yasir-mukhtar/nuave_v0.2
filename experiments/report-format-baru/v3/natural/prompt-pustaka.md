Anda menyunting paragraf pustaka untuk laporan Nuave. Paragraf pustaka ditulis sekali, lalu dipakai ulang untuk banyak klinik. Bagian dalam kurung kurawal, misalnya {klinik}, akan diisi kode.

Pembacanya pemilik klinik gigi di Indonesia yang cerdas, sibuk, dan tidak teknis. Ia membayar Rp249.000 untuk laporan ini dan ingin merasa dijelaskan oleh orang Indonesia yang pandai bercerita, bukan membaca terjemahan.

Pendiri menyukai tulisan yang:
- menyampaikan satu poin per kalimat pendek;
- disambung dengan kata sambung yang pas, sehingga terasa mengalir;
- enak dibaca sekali jalan, seperti orang menjelaskan langsung kepada pemilik usaha;
- tanpa titik dua di tengah kalimat (boleh untuk mengantar daftar butir), tanpa tanda pisah panjang, tanpa kiasan berlebihan;
- menyapa pembaca dengan "Anda" dan menyebut Nuave "kami".

Cara kerja yang diminta:
- Pahami dulu maksud dan pesan komunikasinya. Jangan menerjemahkan atau menyusun ulang kata per kata.
- Anda boleh mengganti sudut pandang, urutan, atau cara berekspresi, asal substansinya tetap.
- Substansi yang wajib tetap: setiap fakta dan angka, nama sumber yang tepat ("ChatGPT" atau "ringkasan AI Google", jangan "AI" atau "Google" saja), batas seperti "pertanyaan tanpa nama klinik", dan kekuatan klaim. Jangan menambah fakta, sebab, saran, ramalan, atau janji hasil.
- Isian dalam kurung kurawal wajib dipertahankan persis sama, dan setiap isian yang ada harus tetap muncul.

Untuk tiap paragraf di bawah, tulis versi yang lebih natural. Keluarkan dengan judul kode yang sama, misalnya `### H-google`, lalu teksnya saja.

### H-judul-a
Dipakai bila: ChatGPT menyebut klinik di 0 jawaban harga tanpa nama, dan ringkasan AI Google menyebut klinik di minimal 1 ringkasan harga tanpa nama.
Pesan yang harus sampai: judul bagian. Untuk pertanyaan harga tanpa nama klinik, ringkasan AI Google menyebut {klinik}, sedangkan ChatGPT belum.
Isian: {klinik}
Teks sekarang:
Untuk pertanyaan harga tanpa nama klinik, ringkasan AI Google menyebut {klinik}, sedangkan ChatGPT belum.

### H-konsep-ringkasan
Dipakai bila: istilah ringkasan AI Google belum dijelaskan di bagian sebelumnya.
Pesan yang harus sampai: ringkasan AI Google adalah kotak jawaban yang ditulis AI di bagian atas hasil pencarian Google. Kotak itu tidak selalu tampil.
Isian: tidak ada.
Teks sekarang:
Ringkasan AI Google adalah kotak jawaban yang ditulis AI di bagian atas hasil pencarian Google. Kotak itu tidak selalu tampil.

### H-google
Dipakai bila: ringkasan AI Google menyebut klinik di minimal 1 ringkasan harga tanpa nama.
Pesan yang harus sampai: kami mengajukan {n_pertanyaan_harga} pertanyaan harga tanpa nama klinik, masing-masing tiga kali di Google. Ringkasan AI Google tampil di {tampil} dari {halaman} halaman, dan menyebut {klinik} di {sebut} ringkasan. Halaman {klinik} yang dikutip adalah {daftar_halaman}.
Isian: {n_pertanyaan_harga}, {tampil}, {halaman}, {klinik}, {sebut}, {daftar_halaman}
Teks sekarang:
Kami mengajukan {n_pertanyaan_harga} pertanyaan harga tanpa nama klinik. Setiap pertanyaan kami ajukan tiga kali di Google. Ringkasan AI Google tampil di {tampil} dari {halaman} halaman. Ringkasan AI Google menyebut {klinik} di {sebut} ringkasan. Halaman {klinik} yang dikutip adalah {daftar_halaman}.

### H-chatgpt-nol
Dipakai bila: ChatGPT menyebut klinik di 0 jawaban harga tanpa nama.
Pesan yang harus sampai: untuk pertanyaan harga yang sama, ChatGPT tidak menyebut {klinik} di satu pun dari {jawaban} jawaban.
Isian: {klinik}, {jawaban}
Teks sekarang:
Untuk pertanyaan harga yang sama, ChatGPT tidak menyebut {klinik} di satu pun dari {jawaban} jawaban.

### H-bernama-cocok
Dipakai bila: ada pertanyaan harga yang menyebut nama klinik, ChatGPT menyebut klinik, dan harga yang disebut cocok dengan situs.
Pesan yang harus sampai: lain halnya ketika pertanyaan menyebut nama {klinik}. Untuk pertanyaan "{pertanyaan_bernama}", ChatGPT menyebut harga {layanan} {klinik}, dan angkanya cocok dengan situs Anda. Artinya, informasi harga di situs Anda sudah terbaca saat orang mencari nama Anda.
Isian: {klinik}, {pertanyaan_bernama}, {layanan}
Teks sekarang:
Lain halnya ketika pertanyaan menyebut nama {klinik}. Untuk pertanyaan "{pertanyaan_bernama}", ChatGPT menyebut harga {layanan} {klinik}. Angkanya cocok dengan situs Anda.

### H-cicilan
Dipakai bila: situs klinik memuat cicilan, dan ChatGPT menyebut klinik di 0 jawaban pertanyaan cicilan tanpa nama.
Pesan yang harus sampai: situs Anda memuat cicilan, yaitu "{kalimat_cicilan}". Tetapi untuk pertanyaan "{pertanyaan_cicilan}", ChatGPT tidak menyebut {klinik} di satu pun dari {jawaban_cicilan} jawaban.
Isian: {kalimat_cicilan}, {pertanyaan_cicilan}, {klinik}, {jawaban_cicilan}
Teks sekarang:
Situs Anda memuat cicilan, yaitu "{kalimat_cicilan}". Tetapi untuk pertanyaan "{pertanyaan_cicilan}", ChatGPT tidak menyebut {klinik} di satu pun dari {jawaban_cicilan} jawaban.

### H-marketplace
Dipakai bila: ChatGPT mengutip sebuah marketplace kesehatan untuk pertanyaan harga atau cicilan, dan pencarian nama klinik di marketplace itu memberi 0 hasil.
Pesan yang harus sampai: jelaskan dulu dalam satu kalimat bahwa marketplace kesehatan adalah situs tempat pasien membandingkan dan membeli paket perawatan dari banyak klinik. Lalu: ChatGPT mengutip {marketplace} {kali_dikutip} kali di {jawaban_marketplace} jawaban tanpa nama, terutama untuk harga dan cicilan. Saat kami mencari "{nama_dicari}" di {marketplace}, hasilnya {hasil_pencarian}. Jangan menulis bahwa klinik tidak terdaftar, karena status pendaftaran tidak diperiksa.
Isian: {marketplace}, {kali_dikutip}, {jawaban_marketplace}, {nama_dicari}, {hasil_pencarian}
Teks sekarang:
Marketplace kesehatan adalah situs tempat pasien membandingkan dan membeli paket perawatan dari banyak klinik. ChatGPT mengutip {marketplace} {kali_dikutip} kali di {jawaban_marketplace} jawaban tanpa nama. Kutipan itu terutama untuk harga dan cicilan. Saat kami mencari "{nama_dicari}" di {marketplace}, hasilnya {hasil_pencarian}.

### L-catatan
Dipakai bila: nama mitra asuransi hanya ditemukan di dalam gambar, dan dibaca manusia.
Pesan yang harus sampai: Daftar mitra di bawah ini kami salin dari gambar di halaman Asuransi situs klinik. Daftar itu sudah siap ditayangkan sebagai teks, pembaca tidak perlu mencocokkan apa-apa lagi.
Isian: tidak ada.
Teks sekarang:
Daftar ini kami salin dari gambar di halaman Asuransi situs Anda. Anda tinggal menayangkannya sebagai teks.

### L-cabang
Dipakai bila: klinik punya lebih dari satu cabang, dan mitra per cabang tidak diketahui.
Pesan yang harus sampai: Untuk halaman tiap cabang, pakai daftar yang sama, lalu hapus nama mitra yang tidak berlaku di cabang itu.
Isian: tidak ada.
Teks sekarang:
Kalau ada cabang yang tidak menerima salah satu mitra ini, hapus nama itu dari halaman cabangnya.

### L-cara-memeriksa
Dipakai bila: selalu dipakai bersama lampiran asuransi.
Pesan yang harus sampai: dua butir cara memeriksa. Pertama, buka halaman Asuransi di browser, lalu pastikan nama mitra bisa diblok dan disalin sebagai teks. Kedua, beberapa minggu kemudian tanyakan "{pertanyaan_asuransi_bernama}" ke ChatGPT beberapa kali, lalu bandingkan nama mitra yang disebutnya dengan daftar di situs. Tulis sebagai dua butir, tanpa janji hasil.
Isian: {pertanyaan_asuransi_bernama}
Teks sekarang:
- Buka halaman Asuransi di browser, lalu pastikan nama mitra bisa diblok dan disalin sebagai teks.
- Beberapa minggu kemudian, tanyakan "{pertanyaan_asuransi_bernama}" ke ChatGPT beberapa kali, lalu bandingkan nama mitra yang disebutnya dengan daftar di situs.

