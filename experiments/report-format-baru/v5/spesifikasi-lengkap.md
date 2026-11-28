Anda menulis paragraf pustaka untuk laporan Nuave. Paragraf pustaka ditulis sekali, lalu dipakai ulang untuk banyak klinik. Bagian dalam kurung kurawal, misalnya {klinik}, akan diisi kode dengan data klinik masing-masing.

Pembacanya pemilik klinik gigi di Indonesia yang cerdas, sibuk, dan tidak teknis. Ia membayar Rp249.000 untuk laporan ini. Ia ingin merasa dijelaskan oleh orang Indonesia yang pandai bercerita, bukan membaca terjemahan atau laporan riset.

## Selera pendiri (paling penting untuk gaya)

- Satu pesan per kalimat. Kalimat yang menumpuk beberapa pesan "bikin orang mikir".
- Kalimat harus saling menyambung. Kalimat yang hanya dipecah-pecah terasa dingin. Pakai kata sambung dan pembuka yang membuat alur, seperti "Beginilah cara kami mengujinya.", "Lain ceritanya ketika...", "Mungkin Anda bertanya...", "Kabar baiknya...", "Namun...", dan "Kami pun mencoba...".
- Tidak ada keterangan ganda, misalnya "kadang" bersama "tidak selalu". Pilih salah satu.
- Beri contoh nyata bila membantu pembaca langsung paham.
- Angka, bukan kata kabur. Jangan menulis "beberapa" bila angkanya ada.
- Tanpa titik dua di tengah kalimat (boleh untuk mengantar daftar butir). Tanpa tanda pisah panjang. Tanpa kiasan berlebihan.
- Sapa pembaca dengan "Anda". Sebut Nuave dengan "kami".

Contoh paragraf yang disukai pendiri:

> Beginilah cara kami mengujinya. Kami menyiapkan 3 pertanyaan seputar harga, misalnya "harga pasang behel di Jakarta berapa". Dalam pertanyaan itu, kami sengaja tidak menyebut nama klinik mana pun. Tujuannya, kami ingin melihat klinik mana yang muncul saat orang bertanya tanpa punya klinik tertentu di kepala.

> Lain ceritanya ketika pertanyaan menyebut nama Lentera langsung. Untuk pertanyaan "berapa harga pasang behel di Lentera Dental", ChatGPT menyebut harga behel Lentera. Angkanya cocok dengan situs Anda.

> Mungkin Anda bertanya dari mana ChatGPT mengambil angkanya. Salah satu sumbernya adalah marketplace kesehatan, yaitu situs tempat pasien membandingkan dan membeli paket perawatan dari banyak klinik, misalnya SehatMart.

## Aturan isi (tidak boleh dilanggar)

1. Tulis hanya pesan yang diminta. Jangan menambah fakta, sebab, saran, ramalan, janji hasil, atau dugaan tentang pikiran pasien.
2. Setiap angka ditulis lewat isian, beserta satuannya, misalnya "{x} dari {y} jawaban". Jangan menulis angka sendiri.
3. Sebut sumber dengan tepat, yaitu "ChatGPT", "ringkasan AI Google", "hasil biasa Google", atau "situs Anda". Jangan menulis "AI" atau "Google" saja untuk hasil yang hanya berlaku di satu sumber.
4. Batas seperti "pertanyaan yang tidak menyebut nama klinik" wajib tetap ada. Kekuatan klaim juga harus sama. Yang berstatus dugaan tetap ditulis sebagai dugaan, lengkap dengan hal yang melemahkannya.
5. Isian dalam kurung kurawal dipertahankan persis, dan semuanya harus muncul. Jangan membuat isian baru.
6. Pahami maksud tiap paragraf. Jangan menerjemahkan kata per kata. Anda boleh mengubah sudut pandang dan cara berekspresi.

## Paragraf yang diminta

Keluarkan setiap paragraf dengan judul kodenya, misalnya `### R-pembuka`, lalu teksnya saja. Untuk judul bagian (kode berakhiran `-judul`), tulis satu kalimat judul tanpa tanda pagar.

### J-judul
Pesan: judul laporan. Orang {kota} sudah mencari nama {klinik}, tetapi ChatGPT jarang menyebut {klinik} saat pertanyaan tidak menyebut nama klinik.
Isian: {kota}, {klinik}

### R-pembuka
Pesan: saat pertanyaan menyebut nama {klinik}, ChatGPT menyebut {klinik} di {bernama_sebut} dari {bernama_jawaban} jawaban, dan harga serta daftar cabang yang disebutnya cocok dengan situs. Saat pertanyaan tidak menyebut nama klinik, ChatGPT menyebut {klinik} di {tanpa_nama_sebut} dari {tanpa_nama_jawaban} jawaban. Untuk pertanyaan yang tidak menyebut nama klinik, ringkasan AI Google menyebut {klinik} di {ai_sebut} dari {ai_tampil} ringkasan yang muncul, semuanya untuk pertanyaan harga.
Isian: {klinik}, {bernama_sebut}, {bernama_jawaban}, {tanpa_nama_sebut}, {tanpa_nama_jawaban}, {ai_sebut}, {ai_tampil}

### R-pekerjaan-pengantar
Pesan: satu kalimat pengantar sebelum daftar tiga pekerjaan berurutan.
Isian: tidak ada.

### R-tanpa-janji
Pesan: laporan ini tidak menjanjikan hasil, peringkat, atau tanggal. Kami menuliskan apa yang kami lihat pada hari pemeriksaan.
Isian: tidak ada.

### K-klinik
Pesan: di situs, klinik ini memakai nama {nama_lengkap}, juga ditulis {nama_lain}. Badan usahanya {badan_usaha}. Daftar lokasi di situs memuat {jumlah_cabang} cabang. {cabang_kota} di antaranya ada di {kota}, yaitu {daftar_cabang_kota}. Kami memeriksa {kota} karena di sanalah cabang {klinik} paling banyak.
Isian: {nama_lengkap}, {nama_lain}, {badan_usaha}, {jumlah_cabang}, {cabang_kota}, {kota}, {daftar_cabang_kota}, {klinik}

### C-judul
Pesan: judul bagian pembuka berupa cerita. Satu pertanyaan pasien dan apa yang dijawab ChatGPT.
Isian: tidak ada.

### C-cerita
Pesan: mulai dengan satu contoh. Kami menanyakan "{contoh_pertanyaan}" ke ChatGPT sebanyak 3 kali. Tidak satu pun dari 3 jawaban yang menyebut {klinik}, padahal {klinik} punya cabang {contoh_cabang}. Lain ceritanya untuk pertanyaan "{pengecualian_pertanyaan}". Ketiga jawaban ChatGPT menyebut {klinik}, yaitu cabang {pengecualian_cabang}, walaupun tidak di urutan pertama. Di ketiga jawaban itu, urutan pertama jatuh ke {pengecualian_pertama}. Dari {n_tempat} pertanyaan soal tempat, hanya pertanyaan ini yang membuat ChatGPT menyebut {klinik}.
Isian: {contoh_pertanyaan}, {klinik}, {contoh_cabang}, {pengecualian_pertanyaan}, {pengecualian_cabang}, {pengecualian_pertama}, {n_tempat}

### C-cara
Pesan: cara kami memeriksa. Kami mengajukan {n_pertanyaan} pertanyaan berbahasa Indonesia. {n_tanpa_nama} di antaranya tidak menyebut nama klinik, sama seperti cara orang bertanya saat belum punya klinik tertentu di kepala. {n_bernama} lainnya menyebut nama {klinik}. Pertanyaan tanpa nama kami ajukan 3 kali ke ChatGPT, dan pertanyaan yang menyebut nama 2 kali, karena jawaban ChatGPT bisa berubah dari satu kali tanya ke kali berikutnya. Jadi yang kami hitung adalah jawabannya. Totalnya {jawaban_total} jawaban ChatGPT dan {halaman_total} halaman Google. Semua jawaban diambil pada satu hari, {tanggal}. ChatGPT ditanya dari Indonesia.
Isian: {n_pertanyaan}, {n_tanpa_nama}, {n_bernama}, {klinik}, {jawaban_total}, {halaman_total}, {tanggal}

### C-bot
Pesan: satu istilah akan sering muncul, yaitu bot. Bot adalah program yang membaca halaman internet secara otomatis. ChatGPT dan Google memakai bot untuk mengumpulkan bahan jawabannya.
Isian: tidak ada.

### P-judul
Pesan: judul bagian. Untuk pertanyaan yang tidak menyebut nama klinik, ChatGPT menyebut {klinik} hanya di dua pertanyaan.
Isian: {klinik}

### P-isi
Pesan: tabel di bawah menunjukkan hasil per kategori pertanyaan. Untuk pertanyaan yang tidak menyebut nama klinik, ChatGPT menyebut {klinik} di {tanpa_nama_sebut} dari {tanpa_nama_jawaban} jawaban. Kelima jawaban itu hanya berasal dari dua pertanyaan, yaitu "{pengecualian_pertanyaan}" ({p1_sebut} dari 3 jawaban) dan "{pertanyaan_cashless}" ({p2_sebut} dari 3 jawaban). Untuk pertanyaan perawatan, harga, booking online, dan cicilan, ChatGPT tidak menyebut {klinik} sekali pun.
Isian: {klinik}, {tanpa_nama_sebut}, {tanpa_nama_jawaban}, {pengecualian_pertanyaan}, {p1_sebut}, {pertanyaan_cashless}, {p2_sebut}

### S-judul
Pesan: judul bagian. Nama {klinik} sudah banyak dicari di Google.
Isian: {klinik}

### S-isi
Pesan: jelaskan dulu bahwa angka di tabel adalah rata-rata jumlah pencarian per bulan di Google menurut data Google Ads, untuk {periode}. Angka ini menunjukkan minat di Google, bukan jumlah pertanyaan ke ChatGPT, yang tidak diumumkan siapa pun. Lalu, "{kw_klinik}" dicari rata-rata {vol_klinik} kali per bulan dari {kota}. Angka itu lebih banyak dari "{kw_lebih_rendah}" ({vol_lebih_rendah}), tetapi lebih sedikit dari "{kw_lebih_tinggi}" ({vol_lebih_tinggi}). Data pencarian ini tidak menjelaskan kenapa ChatGPT jarang menyebut {klinik}.
Isian: {periode}, {kw_klinik}, {vol_klinik}, {kota}, {kw_lebih_rendah}, {vol_lebih_rendah}, {kw_lebih_tinggi}, {vol_lebih_tinggi}, {klinik}

### Pes-judul
Pesan: judul bagian. Siapa yang paling sering disebut ChatGPT.
Isian: tidak ada.

### Pes-isi
Pesan: untuk pertanyaan yang tidak menyebut nama klinik, ChatGPT paling sering menyebut {pesaing1} ({pes1} dari {tanpa_nama_jawaban} jawaban), {pesaing2} ({pes2}), dan {pesaing3} ({pes3}). Lalu satu kalimat pengantar sebelum daftar butir tentang apa yang terlihat di situs dan profil mereka.
Isian: {pesaing1}, {pes1}, {tanpa_nama_jawaban}, {pesaing2}, {pes2}, {pesaing3}, {pes3}

### Pes-penilaian
Pesan: menurut penilaian kami, empat hal membedakan mereka, yaitu informasi per cabang yang bisa dibaca bot, daftar asuransi sebagai teks, kehadiran di marketplace kesehatan, dan rating cabang yang lebih tinggi. Ini penilaian dari bukti tidak langsung, bukan bukti sebab-akibat.
Isian: tidak ada.

### N-judul
Pesan: judul bagian. Saat pertanyaan menyebut nama {klinik}, jawaban ChatGPT kebanyakan cocok dengan situs, kecuali soal asuransi.
Isian: {klinik}

### N-isi
Pesan: untuk {bernama_kutip} dari {n_bernama} pertanyaan yang menyebut nama {klinik}, ChatGPT mengutip halaman situs {klinik} sendiri. Tabel di bawah membandingkan apa yang dikatakan ChatGPT dengan yang tertulis di situs Anda. Baris terakhirnya berasal dari ringkasan AI Google.
Isian: {bernama_kutip}, {n_bernama}, {klinik}

### N-kutipan-pengantar
Pesan: satu kalimat pengantar sebelum dua kutipan persis jawaban ChatGPT, supaya Anda bisa merasakan cara ChatGPT membicarakan klinik Anda.
Isian: tidak ada.

### N-catatan-keluhan
Pesan: kutipan kedua adalah rangkuman ChatGPT atas ulasan pasien, bukan penilaian kami. Kami tidak tahu sebab keluhan itu, dan laporan ini tidak menilai mutu layanan klinik mana pun.
Isian: tidak ada.

### Cab-judul
Pesan: judul bagian. Situs {klinik} belum punya halaman sendiri untuk tiap cabang.
Isian: {klinik}

### Cab-konsep
Pesan: bot membaca teks di halaman situs. Kalau tiap cabang punya halaman sendiri yang memuat alamat, layanan, dan jam buka sebagai teks, bot punya bahan untuk menjawab pertanyaan tentang wilayah tertentu, misalnya "{contoh_pertanyaan}".
Isian: {contoh_pertanyaan}

### Cab-dugaan
Pesan: kami menduga tidak adanya halaman per cabang adalah salah satu alasan yang paling mungkin {klinik} jarang disebut ChatGPT untuk pertanyaan wilayah yang tidak menyebut nama klinik. Ini belum terbukti. Dugaan ini juga dilemahkan oleh satu hal, yaitu saat ditanya nama, ChatGPT tetap bisa menyebut {cabang_disebut} cabang {kota}.
Isian: {klinik}, {cabang_disebut}, {kota}

### As-judul
Pesan: judul bagian. Daftar mitra asuransi {klinik} hanya ada di dalam gambar.
Isian: {klinik}

### As-konsep
Pesan: bot membaca teks. Tulisan di dalam gambar umumnya tidak terbaca sebagai teks oleh bot.
Isian: tidak ada.

### As-isi
Pesan: saat ditanya "{pertanyaan_asuransi_bernama}", ChatGPT menyebut {n_mitra_chatgpt} nama mitra asuransi. Dari {n_mitra_chatgpt} nama itu, hanya {mitra_cocok} yang juga ada di gambar di situs Anda. Menurut penilaian kami, karena daftarnya tidak terbaca sebagai teks, ChatGPT mengambil nama mitra dari tempat lain. Sebagian nama itu mungkin berlaku untuk cabang tertentu. Kabar baiknya, halaman Asuransi Anda tetap dikutip ChatGPT untuk pertanyaan "{pertanyaan_cashless}".
Isian: {pertanyaan_asuransi_bernama}, {n_mitra_chatgpt}, {mitra_cocok}, {pertanyaan_cashless}

### Rt-judul
Pesan: judul bagian. Di {area_rating}, rating {klinik} lebih rendah dari {pesaing_rating}.
Isian: {area_rating}, {klinik}, {pesaing_rating}

### Rt-isi
Pesan: saat memberi rekomendasi lokal, ChatGPT menampilkan rating dan jumlah ulasan Google di samping nama klinik. Tabel di bawah membandingkan rating {klinik} dengan klinik di sekitarnya. Kami belum tahu apakah rating memengaruhi pilihan ChatGPT. Yang melemahkan dugaan itu, {klinik} {cabang_pengecualian} dengan rating {rating_pengecualian} tetap disebut di ketiga jawaban pertanyaan "{pengecualian_pertanyaan}".
Isian: {klinik}, {cabang_pengecualian}, {rating_pengecualian}, {pengecualian_pertanyaan}

### Kc-judul
Pesan: judul bagian. Dua hal kecil lainnya.
Isian: tidak ada.

### Kc-angka
Pesan: situs Anda menulis jumlah cabang dengan beberapa angka berbeda, bahkan dua angka berbeda di satu halaman. Tabel di bawah memperlihatkannya.
Isian: tidak ada.

### Kc-direktori
Pesan: direktori adalah situs yang memuat daftar banyak bisnis sekaligus. ChatGPT mengutip {n_direktori} direktori yang memuat cabang {klinik}, tetapi jawabannya tidak menyebut {klinik}. Menurut penilaian kami, sekadar tercantum di direktori tidak cukup, jadi mendaftar ke lebih banyak direktori bukan langkah pertama.
Isian: {n_direktori}, {klinik}

### Pk-pengantar
Pesan: satu kalimat pengantar bagian pekerjaan. Urutannya mengikuti tiga pertimbangan, yaitu seberapa cepat bisa dikerjakan, seberapa besar kekurangannya, dan seberapa banyak yang ada di tangan Anda sendiri.
Isian: tidak ada.

### Pk1
Pesan: pekerjaan pertama, menulis daftar mitra asuransi sebagai teks di halaman Asuransi. Dikerjakan admin situs. Perkiraan 1 sampai 2 hari kerja. Ini didahulukan karena paling murah dan paling cepat. Teksnya sudah kami siapkan di Lampiran A.
Isian: tidak ada.

### Pk2
Pesan: pekerjaan kedua, membuat halaman sendiri untuk tiap cabang {kota}, mulai dari {cabang_kota} cabang. Dikerjakan tim pemasaran untuk isinya, admin situs untuk halamannya, dan pengelola profil Google untuk tautannya. Perkiraan 2 sampai 4 minggu. Ini menyasar pertanyaan per wilayah dan perawatan, tempat {klinik} paling jarang disebut ChatGPT. Pekerjaan ini lebih besar, tetapi tidak bergantung pada pihak luar. Kerangka halamannya ada di Lampiran B.
Isian: {kota}, {cabang_kota}, {klinik}

### Pk3
Pesan: pekerjaan ketiga, memasang paket {layanan_paket} cabang {kota} di {marketplace} dengan harga yang sama persis dengan situs, termasuk keterangan cicilan. Dikerjakan tim pemasaran atau kemitraan. Perkiraan beberapa minggu, tergantung proses pendaftaran di {marketplace}. Ini diletakkan ketiga karena bergantung pada pihak luar.
Isian: {layanan_paket}, {kota}, {marketplace}

### Tk-pengantar
Pesan: satu kalimat pengantar sebelum daftar hal yang sebaiknya tidak dikerjakan dulu.
Isian: tidak ada.

### Bt-pengantar
Pesan: satu kalimat pengantar sebelum daftar batas laporan ini.
Isian: tidak ada.
