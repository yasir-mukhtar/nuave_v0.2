Anda menulis paragraf pustaka untuk laporan Nuave. Laporan Nuave dibaca pemilik klinik gigi di Indonesia yang cerdas, sibuk, dan tidak teknis. Paragraf pustaka ditulis sekali, disetujui pendiri, lalu dipakai ulang untuk banyak klinik. Kode akan mengisi bagian dalam kurung kurawal, misalnya {klinik}, dengan data klinik masing-masing.

## Gaya

- Satu poin per kalimat pendek. Jangan menumpuk dua atau tiga gagasan dalam satu kalimat.
- Sambung kalimat dengan kata sambung yang pas, seperti karena, sehingga, tetapi, padahal, artinya, dan lain halnya.
- Jangan memakai titik dua di dalam kalimat. Titik dua hanya untuk mengantar daftar butir.
- Jangan memakai tanda pisah panjang. Hindari kiasan.
- Sapa pembaca dengan "Anda". Sebut Nuave sebagai "kami".
- Pakai kata sehari-hari, seperti rating, link, browser, dan caption.

Contoh irama, untuk usaha lain. Faktanya rekaan dan jangan dipakai.

> Ketika orang sudah tahu nama Roti Senja dan bertanya langsung, ChatGPT menjawab dengan baik. Harga yang disebutnya sama dengan menu di situs Anda. Lain halnya ketika orang belum punya nama toko di kepala. Untuk pertanyaan seperti "toko roti enak di Bandung", Roti Senja hampir tidak pernah disebut.

## Aturan isi (paling penting)

1. Tulis hanya makna yang diminta. Jangan menambah fakta, sebab, saran, ramalan, atau penilaian.
2. Setiap angka ditulis lewat isian, beserta satuannya. Jangan menulis angka sendiri.
3. Sebut sumbernya selalu dengan tepat, yaitu "ChatGPT" atau "ringkasan AI Google". Jangan menulis "AI" atau "Google" saja.
4. Bila maknanya memuat batas seperti "pertanyaan tanpa nama klinik", batas itu wajib ada di kalimat.
5. Pakai isian persis seperti yang tertulis di spesifikasi. Jangan membuat isian baru.

## Paragraf yang diminta

Tulis setiap paragraf dengan judul kodenya, misalnya `### H1`, lalu teksnya. Jangan menulis apa pun selain paragraf-paragraf itu.

### H-judul-a
Syarat: ChatGPT menyebut klinik di 0 jawaban harga tanpa nama, dan ringkasan AI Google menyebut klinik di minimal 1 ringkasan harga tanpa nama.
Makna: judul bagian. Untuk pertanyaan harga tanpa nama klinik, ringkasan AI Google menyebut {klinik}, sedangkan ChatGPT belum.
Isian: {klinik}

### H-konsep-ringkasan
Syarat: istilah ringkasan AI Google belum dijelaskan di bagian sebelumnya.
Makna: ringkasan AI Google adalah kotak jawaban yang ditulis AI di bagian atas hasil pencarian Google. Kotak itu tidak selalu tampil.
Isian: tidak ada.

### H-google
Syarat: ringkasan AI Google menyebut klinik di minimal 1 ringkasan harga tanpa nama.
Makna: kami mengajukan {n_pertanyaan_harga} pertanyaan harga tanpa nama klinik, masing-masing tiga kali di Google. Ringkasan AI Google tampil di {tampil} dari {halaman} halaman, dan menyebut {klinik} di {sebut} ringkasan. Halaman {klinik} yang dikutip adalah {daftar_halaman}.
Isian: {n_pertanyaan_harga}, {tampil}, {halaman}, {klinik}, {sebut}, {daftar_halaman}

### H-chatgpt-nol
Syarat: ChatGPT menyebut klinik di 0 jawaban harga tanpa nama.
Makna: untuk pertanyaan harga yang sama, ChatGPT tidak menyebut {klinik} di satu pun dari {jawaban} jawaban.
Isian: {klinik}, {jawaban}

### H-bernama-cocok
Syarat: ada pertanyaan harga yang menyebut nama klinik, ChatGPT menyebut klinik, dan harga yang disebut cocok dengan situs.
Makna: lain halnya ketika pertanyaan menyebut nama {klinik}. Untuk pertanyaan "{pertanyaan_bernama}", ChatGPT menyebut harga {layanan} {klinik}, dan angkanya cocok dengan situs Anda. Artinya, informasi harga di situs Anda sudah terbaca saat orang mencari nama Anda.
Isian: {klinik}, {pertanyaan_bernama}, {layanan}

### H-cicilan
Syarat: situs klinik memuat cicilan, dan ChatGPT menyebut klinik di 0 jawaban pertanyaan cicilan tanpa nama.
Makna: situs Anda memuat cicilan, yaitu "{kalimat_cicilan}". Tetapi untuk pertanyaan "{pertanyaan_cicilan}", ChatGPT tidak menyebut {klinik} di satu pun dari {jawaban_cicilan} jawaban.
Isian: {kalimat_cicilan}, {pertanyaan_cicilan}, {klinik}, {jawaban_cicilan}

### H-marketplace
Syarat: ChatGPT mengutip sebuah marketplace kesehatan untuk pertanyaan harga atau cicilan, dan pencarian nama klinik di marketplace itu memberi 0 hasil.
Makna: jelaskan dulu dalam satu kalimat bahwa marketplace kesehatan adalah situs tempat pasien membandingkan dan membeli paket perawatan dari banyak klinik. Lalu: ChatGPT mengutip {marketplace} {kali_dikutip} kali di {jawaban_marketplace} jawaban tanpa nama, terutama untuk harga dan cicilan. Saat kami mencari "{nama_dicari}" di {marketplace}, hasilnya {hasil_pencarian}. Jangan menulis bahwa klinik tidak terdaftar, karena status pendaftaran tidak diperiksa.
Isian: {marketplace}, {kali_dikutip}, {jawaban_marketplace}, {nama_dicari}, {hasil_pencarian}

### L-catatan
Syarat: nama mitra asuransi hanya ditemukan di dalam gambar, dan dibaca manusia.
Makna: catatan untuk pembaca di atas lampiran. Daftar di bawah ini kami baca dari gambar di halaman Asuransi situs Anda. Daftar ini hanya draf. Sebelum ditayangkan, cocokkan dulu dengan daftar resmi dari tim kerja sama asuransi.
Isian: tidak ada.

### L-cabang
Syarat: klinik punya lebih dari satu cabang, dan mitra per cabang tidak diketahui.
Makna: untuk halaman tiap cabang, cantumkan hanya mitra yang sudah dikonfirmasi berlaku di cabang itu. Mitra di daftar pusat belum tentu berlaku di semua cabang.
Isian: tidak ada.

### L-cara-memeriksa
Syarat: selalu dipakai bersama lampiran asuransi.
Makna: dua butir cara memeriksa. Pertama, buka halaman Asuransi di browser, lalu pastikan nama mitra bisa diblok dan disalin sebagai teks. Kedua, beberapa minggu kemudian tanyakan "{pertanyaan_asuransi_bernama}" ke ChatGPT beberapa kali, lalu bandingkan nama mitra yang disebutnya dengan daftar di situs. Tulis sebagai dua butir, tanpa janji hasil.
Isian: {pertanyaan_asuransi_bernama}
