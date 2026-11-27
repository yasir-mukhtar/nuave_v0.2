# Versi natural dari GLM 5.3 Flash dan FlashX

Perkiraan waktu membaca 20 menit. Silakan pakai fitur komentar.

## Kunci bacaan buta kemarin

- **Versi A**, yang Anda nilai lebih enak, dibuat dengan cara "penerjemah gaya". Opus menulis draf datar yang akurat, lalu GLM menulis ulang baris demi baris.
- **Versi B** dibuat dari pustaka paragraf yang diisi kode.

Ada tiga catatan yang kemarin sengaja saya tahan:

- Judul Versi A kehilangan batas "tanpa nama klinik". Saat pertanyaan menyebut nama Lentera, ChatGPT justru menyebut harga Lentera dengan benar. Pemeriksa kemarin melewatkannya, tetapi hari ini menangkapnya.
- Versi A menulis alamat halaman seperti /layanan/behel-gigi/ di badan laporan.
- Versi A menulis "tiga hal yang membatasi", padahal butirnya lebih dari tiga.

## 1. Keputusan S9 sudah diterapkan

Daftar mitra yang Nuave salin dari gambar kini disajikan siap pakai, tanpa meminta pelanggan mencocokkan lagi. Untuk halaman cabang, instruksinya dibuat sederhana: kalau ada cabang yang tidak menerima salah satu mitra, hapus nama itu dari halaman cabangnya.

## 2. Pustaka paragraf: sekarang lawan usulan Flash dan FlashX

Kedua model diminta memahami maksud tiap paragraf, bukan menerjemahkan kata per kata. Mereka boleh mengganti sudut pandang dan cara berekspresi, asal substansinya tetap.

Ada satu perbaikan dari saya. Kedua model sempat memunculkan lagi kalimat "Artinya, informasi harga di situs Anda sudah terbaca saat orang mencari nama Anda", karena kalimat itu masih tertinggal di spesifikasi saya. Kalimat itu sudah dibuang, karena kemarin pemeriksa menilainya lebih kuat dari klaimnya.

**H-judul-a**

Sekarang:

> Untuk pertanyaan harga tanpa nama klinik, ringkasan AI Google menyebut {klinik}, sedangkan ChatGPT belum.

GLM 5.3 Flash:

> Ringkasan AI Google sudah menyebut {klinik} untuk pertanyaan harga tanpa nama klinik. ChatGPT belum.

GLM 5.3 FlashX:

> Pertanyaan harga tanpa nama klinik mendapat perlakuan berbeda dari dua sumber ini. Ringkasan AI Google menyebut {klinik}. ChatGPT belum.

**H-konsep-ringkasan**

Sekarang:

> Ringkasan AI Google adalah kotak jawaban yang ditulis AI di bagian atas hasil pencarian Google. Kotak itu tidak selalu tampil.

GLM 5.3 Flash:

> Saat Anda mencari sesuatu di Google, kadang muncul kotak jawaban di bagian paling atas hasil pencarian. Kotak itu ditulis oleh AI, dan kami menyebutnya ringkasan AI Google. Kotak ini tidak selalu tampil di setiap pencarian.

GLM 5.3 FlashX:

> Sebelum jauh, ada satu istilah yang perlu Anda kenal, yaitu ringkasan AI Google. Ini kotak jawaban yang ditulis AI di bagian atas hasil pencarian Google. Kotak itu tidak selalu tampil.

**H-google**

Sekarang:

> Kami mengajukan {n_pertanyaan_harga} pertanyaan harga tanpa nama klinik. Setiap pertanyaan kami ajukan tiga kali di Google. Ringkasan AI Google tampil di {tampil} dari {halaman} halaman. Ringkasan AI Google menyebut {klinik} di {sebut} ringkasan. Halaman {klinik} yang dikutip adalah {daftar_halaman}.

GLM 5.3 Flash:

> Kami mengajukan {n_pertanyaan_harga} pertanyaan harga tanpa nama klinik, lalu setiap pertanyaan kami ulangi tiga kali di Google. Dari semua itu, ringkasan AI Google tampil di {tampil} dari {halaman} halaman. Ringkasan itu menyebut {klinik} di {sebut} ringkasan, dan halaman {klinik} yang dikutip adalah {daftar_halaman}.

GLM 5.3 FlashX:

> Beginilah cara kami mengujinya. Kami menyiapkan {n_pertanyaan_harga} pertanyaan harga tanpa nama klinik. Setiap pertanyaan kami ajukan tiga kali di Google. Hasilnya, ringkasan AI Google tampil di {tampil} dari {halaman} halaman. Dari ringkasan yang muncul itu, {klinik} disebut di {sebut} ringkasan. Halaman {klinik} yang dikutip adalah {daftar_halaman}.

**H-chatgpt-nol**

Sekarang:

> Untuk pertanyaan harga yang sama, ChatGPT tidak menyebut {klinik} di satu pun dari {jawaban} jawaban.

GLM 5.3 Flash:

> Untuk pertanyaan harga yang sama, ChatGPT tidak menyebut {klinik} di satu pun dari {jawaban} jawaban.

GLM 5.3 FlashX:

> Gambar di ChatGPT berbeda. Untuk pertanyaan harga yang sama, {klinik} tidak disebut sama sekali. Tidak di satu pun dari {jawaban} jawaban.

**H-bernama-cocok**

Sekarang:

> Lain halnya ketika pertanyaan menyebut nama {klinik}. Untuk pertanyaan "{pertanyaan_bernama}", ChatGPT menyebut harga {layanan} {klinik}. Angkanya cocok dengan situs Anda.

GLM 5.3 Flash:

> Lain halnya ketika pertanyaannya menyebut nama {klinik}. Untuk pertanyaan "{pertanyaan_bernama}", ChatGPT menyebut harga {layanan} {klinik}, dan angkanya cocok dengan situs Anda.

GLM 5.3 FlashX:

> Lain ceritanya ketika pertanyaan menyebut nama {klinik} langsung. Untuk pertanyaan "{pertanyaan_bernama}", ChatGPT menyebut harga {layanan} {klinik}. Angkanya cocok dengan situs Anda.

**H-cicilan**

Sekarang:

> Situs Anda memuat cicilan, yaitu "{kalimat_cicilan}". Tetapi untuk pertanyaan "{pertanyaan_cicilan}", ChatGPT tidak menyebut {klinik} di satu pun dari {jawaban_cicilan} jawaban.

GLM 5.3 Flash:

> Situs Anda memuat cicilan, yaitu "{kalimat_cicilan}". Tetapi untuk pertanyaan "{pertanyaan_cicilan}", ChatGPT tidak menyebut {klinik} di satu pun dari {jawaban_cicilan} jawaban.

GLM 5.3 FlashX:

> Situs Anda memuat cicilan, yaitu "{kalimat_cicilan}". Tetapi untuk pertanyaan tanpa nama, hasilnya berbeda. Untuk "{pertanyaan_cicilan}", {klinik} tidak disebut di satu pun dari {jawaban_cicilan} jawaban.

**H-marketplace**

Sekarang:

> Marketplace kesehatan adalah situs tempat pasien membandingkan dan membeli paket perawatan dari banyak klinik. ChatGPT mengutip {marketplace} {kali_dikutip} kali di {jawaban_marketplace} jawaban tanpa nama. Kutipan itu terutama untuk harga dan cicilan. Saat kami mencari "{nama_dicari}" di {marketplace}, hasilnya {hasil_pencarian}.

GLM 5.3 Flash:

> Marketplace kesehatan adalah situs tempat pasien membandingkan dan membeli paket perawatan dari banyak klinik. ChatGPT mengutip {marketplace} {kali_dikutip} kali di {jawaban_marketplace} jawaban tanpa nama, terutama untuk harga dan cicilan. Saat kami mencari "{nama_dicari}" di {marketplace}, hasilnya {hasil_pencarian}.

GLM 5.3 FlashX:

> Mungkin Anda bertanya dari mana ChatGPT mengambil angkanya. Salah satu sumbernya adalah marketplace kesehatan, yaitu situs tempat pasien membandingkan dan membeli paket perawatan dari banyak klinik. ChatGPT mengutip {marketplace} {kali_dikutip} kali di {jawaban_marketplace} jawaban tanpa nama, terutama untuk harga dan cicilan. Kami pun mencoba mencari "{nama_dicari}" di {marketplace}. Hasilnya, {hasil_pencarian}.

**L-catatan**

Sekarang:

> Daftar ini kami salin dari gambar di halaman Asuransi situs Anda. Anda tinggal menayangkannya sebagai teks.

GLM 5.3 Flash:

> Daftar di bawah ini kami salin dari gambar di halaman Asuransi situs klinik Anda. Daftar itu sudah siap ditayangkan sebagai teks, jadi pembaca tidak perlu mencocokkan apa-apa lagi.

GLM 5.3 FlashX:

> Daftar di bawah ini kami salin dari gambar di halaman Asuransi situs klinik Anda. Daftar itu sudah siap ditayangkan sebagai teks. Anda tidak perlu mencocokkan apa pun lagi.

**L-cabang**

Sekarang:

> Kalau ada cabang yang tidak menerima salah satu mitra ini, hapus nama itu dari halaman cabangnya.

GLM 5.3 Flash:

> Untuk halaman tiap cabang, pakai daftar yang sama. Lalu hapus nama mitra yang tidak berlaku di cabang itu.

GLM 5.3 FlashX:

> Kalau klinik Anda punya lebih dari satu cabang, pakai daftar yang sama untuk halaman tiap cabang. Cukup hapus nama mitra yang tidak berlaku di cabang itu.

**L-cara-memeriksa**

Sekarang:

> - Buka halaman Asuransi di browser, lalu pastikan nama mitra bisa diblok dan disalin sebagai teks.
> - Beberapa minggu kemudian, tanyakan "{pertanyaan_asuransi_bernama}" ke ChatGPT beberapa kali, lalu bandingkan nama mitra yang disebutnya dengan daftar di situs.

GLM 5.3 Flash:

> - Buka halaman Asuransi di browser, lalu pastikan nama mitra bisa diblok dan disalin sebagai teks.
> - Beberapa minggu kemudian, tanyakan "{pertanyaan_asuransi_bernama}" ke ChatGPT beberapa kali, lalu bandingkan nama mitra yang disebutnya dengan daftar di situs.

GLM 5.3 FlashX:

> Dua cara ini bisa Anda pakai untuk memeriksa sendiri.
>
> - Buka halaman Asuransi di browser, lalu pastikan nama mitra bisa diblok dan disalin sebagai teks.
> - Beberapa minggu kemudian, tanyakan "{pertanyaan_asuransi_bernama}" ke ChatGPT beberapa kali, lalu bandingkan nama mitra yang disebutnya dengan daftar di situs Anda.


## 3. Empat versi utuh bagian harga dan lampiran asuransi

Semua versi sudah diperiksa Opus per paragraf. Kalimat yang gagal diganti versi aman:

- Judul kedua versi A ditambah batas "tanpa nama klinik".
- Di versi pustaka FlashX, kalimat "Sayangnya, ini belum sampai ke ChatGPT" diganti, karena menyiratkan sebab yang tidak ada di data.

Mohon catat versi mana yang paling dekat dengan standar Anda, kalimat mana yang masih terasa tidak alami, dan berapa menit Anda butuh sampai siap kirim.

### 3a. Versi A ditulis ulang GLM 5.3 Flash

Catatan review dari Flash:

- Paragraf pembuka terasa seperti terjemahan. Frasa "meski tidak selalu muncul" menggantung di ujung kalimat, dan "Untuk tiga pertanyaan harga tanpa nama klinik" terlalu formal untuk cara orang Indonesia menjelaskan lisan.
- Kalimat "Ada tiga hal yang membatasi temuan ini" tidak cocok dengan isinya. Yang menyusul lebih dari tiga poin, dan penilaian "angka kecil" bukan batas data melainkan kesimpulan, jadi ia tercampur tanpa penanda.
- Paragraf tentang marketplace memaksakan tiga gagasan dalam satu kalimat panjang, yaitu definisi marketplace, angka kutipan SehatMart, dan hasil pencarian 0. Pembaca sibuk akan kehilangan benang merahnya.
- Lampiran masih menulis daftar mitra "belum dikonfirmasi klinik" dan meminta pembaca mencocokkan dulu dengan tim kerja sama. Ini melawan keputusan pendiri 27 November 2026 bahwa daftar dari gambar sudah akurat dan siap ditayangkan.
- Bagian isi menyebut alamat halaman seperti /layanan/behel-gigi/ dan /asuransi/. Untuk pembaca non-teknis, menyebut nama halaman jauh lebih enak dibaca daripada alamat.
- Kalimat "Artinya buat Anda" menggabungkan empat gagasan dalam satu tarikan napas. Ia perlu dipecah agar pesan utamanya tidak tenggelam.

#### Untuk pertanyaan harga tanpa nama klinik, ringkasan AI Google menyebut Lentera, sedangkan ChatGPT tidak

Kami jelaskan dulu istilah pentingnya. Ringkasan AI Google adalah jawaban singkat buatan AI yang kadang muncul di bagian atas halaman hasil Google. Munculnya tidak selalu.

Kami mengajukan tiga pertanyaan harga yang tidak menyebut nama klinik mana pun. Ringkasan ini tampil di 6 dari 9 halaman hasil untuk pertanyaan-pertanyaan itu. Dari sana, Lentera disebut di 4 ringkasan. Semuanya berkaitan dengan harga behel dan biaya scaling.

Ringkasan AI Google itu mengutip tiga halaman Lentera, yaitu halaman layanan behel gigi, artikel biaya perawatan behel, dan halaman layanan scaling gigi. Salah satu ringkasan bahkan menjadikan Lentera contoh klinik terjangkau dengan tarif Rp1.499.000 sampai Rp1.799.000. Sebagai pembanding, klinik spesialis disebut dengan tarif Rp8.000.000 sampai Rp12.000.000.

Cerita ChatGPT berbeda. Untuk pertanyaan harga tanpa nama klinik, ChatGPT tidak menyebut Lentera di satu pun dari 9 jawaban. Untuk pertanyaan cicilan 0% untuk behel, nama Lentera juga tidak muncul di satu pun dari 3 jawaban. Padahal halaman promo di situs Lentera memuat kalimat "Cicil 0% s/d 6 bulan dengan paylater".

Lalu ada soal SehatMart. Marketplace kesehatan adalah situs pihak ketiga yang memuat paket layanan dari banyak klinik, dan SehatMart salah satunya. Di jawaban ChatGPT untuk pertanyaan tanpa nama, alamat sehatmart.example dikutip 18 kali di 9 jawaban, terutama untuk pertanyaan cicilan dan harga. Namun saat kami mencari "lentera dental" di SehatMart, hasilnya justru "Ditemukan 0 hasil".

Kami juga mencatat beberapa batas temuan ini. Saat pertanyaan menyebut nama Lentera, ChatGPT menyebut harga behel yang sama dengan halaman behel di situs Lentera. Satu ringkasan AI Google menyebut SehatMart sebagai "platform partner" untuk promo behel Lentera. Situs Lentera sendiri tidak menyebut SehatMart, dan kami tidak memeriksa status pendaftaran Lentera di SehatMart. Terakhir, menurut penilaian kami angka ringkasan AI Google di atas kecil, jadi perlu dibaca dengan hati-hati.

**Artinya buat Anda.** Untuk pertanyaan harga tanpa nama klinik, halaman harga di situs Lentera sudah dikutip ringkasan AI Google. Namun untuk pertanyaan harga dan cicilan tanpa nama klinik, ChatGPT tidak menyebut Lentera. Pada pertanyaan yang sama, ChatGPT sering mengutip SehatMart. Sementara itu, pencarian "lentera dental" di SehatMart pada hari pemeriksaan hanya memberi 0 hasil.

#### Lampiran A. Teks untuk halaman Asuransi

Kalimat yang kini ada di halaman Asuransi adalah "Berikut adalah daftar provider asuransi yang telah bekerja sama dengan Lentera Dental:". Setelah kalimat itu, tidak ada satu pun nama mitra sebagai teks. Nama mitranya hanya tampil di gambar spanduk.

Kami membaca nama-nama itu langsung dari gambar di halaman Asuransi. Daftar berikut kami anggap akurat dan siap Anda tayangkan sebagai teks.

- Asuransi Angsa
- Asuransi Bima
- Asuransi Cakra
- Asuransi Dewi
- Asuransi Elang
- Asuransi Fajar
- Asuransi Garuda
- Asuransi Harum
- Asuransi Intan
- Asuransi Jaya

Kalau Anda ingin memakainya di halaman cabang, pakai daftar yang sama, lalu hapus mitra yang tidak berlaku di cabang tersebut.

**Berikut cara memeriksanya.**

Sebelum mulai, satu istilah dulu. JavaScript adalah kode yang membuat halaman web bisa bergerak dan berubah, jadi mematikannya membantu Anda melihat teks apa yang benar-benar ada di halaman.

- Buka halaman Asuransi dengan JavaScript dimatikan, lalu periksa apakah setiap nama mitra tampil sebagai teks dan bukan hanya di dalam gambar.
- Ajukan pertanyaan "apakah Lentera Dental bisa pakai asuransi" ke ChatGPT beberapa kali, lalu bandingkan nama mitra di jawabannya dengan daftar di atas. Ingat, jawaban ChatGPT bisa berubah dari hari ke hari.


### 3b. Versi A ditulis ulang GLM 5.3 FlashX

Catatan review dari FlashX:

- Kalimat pembuka data Google menumpuk tiga informasi dalam satu napas, yaitu "tampil di 6 dari 9 halaman, menyebut Lentera di 4 ringkasan, dan keempatnya untuk pertanyaan harga behel serta biaya scaling". Ini terasa seperti hasil terjemahan laporan riset, bukan orang menjelaskan. Lebih baik dipecah jadi kalimat pendek yang mengalir.
- Alamat situs ditulis mentah, misalnya /layanan/behel-gigi/ dan /asuransi/. Pembaca pemilik klinik tidak teknis dan tidak akan mengetik alamat itu. Menyebut "halaman Behel Gigi" atau "halaman Asuransi" jauh lebih manusiawi dan sudah dipinta pendiri.
- Istilah JavaScript muncul di langkah pemeriksaan lampiran tanpa penjelasan sama sekali. Bagi pembaca non-teknis, ini seperti bahasa asing yang tidak dijelaskan.
- Lampiran masih menulis "belum dikonfirmasi klinik" dan menyuruh pembaca mencocokkan daftar mitra dengan tim kerja sama. Ini bertentangan dengan keputusan pendiri 27 November 2026 bahwa daftar dari gambar sudah dianggap akurat dan siap ditayangkan, dan hanya menambah kerjaan untuk pembaca yang membayar Rp249.000.
- Frasa "tidak menyebut Lentera di satu pun dari 9 jawaban" diulang dua kali hampir persis. Pengulangan kaku seperti ini membuat ritme baca terputus, dan bisa divariasikan agar tetap mengalir.

#### Untuk pertanyaan harga tanpa nama klinik, ringkasan AI Google menyebut Lentera, sedangkan ChatGPT tidak

Sebelum masuk ke temuan, ada satu istilah yang perlu Anda kenal dulu. Ringkasan AI Google adalah jawaban singkat buatan AI yang kadang tampil di bagian atas halaman hasil Google. Ringkasan ini tidak selalu muncul.

Pada tiga pertanyaan harga tanpa nama klinik, ringkasan ini muncul di 6 dari 9 halaman hasil. Lentera disebut di 4 ringkasan. Keempatnya menjawab pertanyaan harga behel dan biaya scaling.

Dalam ringkasan itu, Google mengutip tiga halaman situs Lentera, yaitu halaman Behel Gigi, artikel biaya perawatan behel, dan halaman Scaling Gigi. Salah satu ringkasan menempatkan Lentera sebagai contoh klinik terjangkau. Tarifnya Rp1.499.000 sampai Rp1.799.000. Sebagai pembanding, klinik spesialis disebut dengan tarif Rp8.000.000 sampai Rp12.000.000.

Ceritanya berbeda di ChatGPT. Untuk pertanyaan harga tanpa nama klinik, Lentera tidak disebut sama sekali di 9 jawaban. Untuk pertanyaan cicilan 0% untuk behel pun sama. ChatGPT tidak menyebut Lentera di 3 jawaban. Padahal halaman promo di situs Lentera memuat kalimat "Cicil 0% s/d 6 bulan dengan paylater".

Ada satu pemain lain yang justru sering muncul di jawaban ChatGPT. Marketplace kesehatan adalah situs pihak ketiga yang memuat paket layanan dari banyak klinik. SehatMart adalah salah satunya. Di jawaban ChatGPT untuk pertanyaan tanpa nama klinik, sehatmart.example dikutip 18 kali di 9 jawaban, terutama untuk pertanyaan cicilan dan harga. Sementara itu, pencarian "lentera dental" di SehatMart memberi hasil "Ditemukan 0 hasil".

Ada beberapa hal yang perlu Anda pegang agar temuan ini tidak dilebih-lebihkan. Saat pertanyaan menyebut nama Lentera, ChatGPT menyebut harga behel yang sama dengan harga di halaman behel situs. Satu ringkasan AI Google juga menyebut SehatMart sebagai "platform partner" untuk promo behel Lentera. Namun situs Lentera sendiri tidak menyebut SehatMart. Kami tidak memeriksa status pendaftaran Lentera di SehatMart. Menurut penilaian kami, angka ringkasan AI Google ini kecil, jadi perlu dibaca dengan hati-hati.

**Artinya buat Anda.** Halaman harga di situs Lentera sudah dikutip ringkasan AI Google untuk pertanyaan harga tanpa nama klinik. Namun pada pertanyaan harga dan cicilan tanpa nama klinik, ChatGPT tidak menyebut Lentera. Pada pertanyaan yang sama, ChatGPT sering mengutip SehatMart. Sementara pencarian "lentera dental" di SehatMart pada hari pemeriksaan memberi 0 hasil.

#### Lampiran A. Teks untuk halaman Asuransi

Kalimat yang kini ada di halaman Asuransi adalah "Berikut adalah daftar provider asuransi yang telah bekerja sama dengan Lentera Dental:". Setelah kalimat itu, tidak ada nama mitra sebagai teks. Nama mitra hanya tampil di gambar spanduk, dan caption gambarnya tidak memuat nama tersebut.

Daftar di bawah ini kami baca langsung dari gambar spanduk di halaman Asuransi. Daftar ini dianggap akurat dan siap ditayangkan sebagai teks, sehingga Anda tidak perlu mencocokkannya lagi.

- Asuransi Angsa
- Asuransi Bima
- Asuransi Cakra
- Asuransi Dewi
- Asuransi Elang
- Asuransi Fajar
- Asuransi Garuda
- Asuransi Harum
- Asuransi Intan
- Asuransi Jaya

Di halaman cabang, gunakan daftar yang sama, lalu hapus mitra yang tidak berlaku di cabang tersebut.

**Berikut cara memeriksanya.**

- Buka halaman Asuransi dengan JavaScript dimatikan, lalu periksa apakah setiap nama mitra tampil sebagai teks dan bukan hanya di dalam gambar. JavaScript adalah teknologi yang membuat isi halaman web ditampilkan di layar, jadi dengan mematikannya Anda bisa melihat isi mana yang benar-benar tampil sebagai teks biasa.
- Ajukan pertanyaan "apakah Lentera Dental bisa pakai asuransi" ke ChatGPT beberapa kali, lalu bandingkan nama mitra di jawabannya dengan daftar di halaman Asuransi. Perlu diingat, jawaban ChatGPT bisa berubah dari hari ke hari.


### 3c. Pustaka versi Flash, diisi data Lentera

#### Ringkasan AI Google sudah menyebut Lentera untuk pertanyaan harga tanpa nama klinik. ChatGPT belum.

Saat Anda mencari sesuatu di Google, kadang muncul kotak jawaban di bagian paling atas hasil pencarian. Kotak itu ditulis oleh AI, dan kami menyebutnya ringkasan AI Google. Kotak ini tidak selalu tampil di setiap pencarian.

Kami mengajukan 3 pertanyaan harga tanpa nama klinik, lalu setiap pertanyaan kami ulangi tiga kali di Google. Dari semua itu, ringkasan AI Google tampil di 6 dari 9 halaman. Ringkasan itu menyebut Lentera di 4 ringkasan, dan halaman Lentera yang dikutip adalah halaman behel, artikel biaya perawatan behel, dan halaman scaling.

Untuk pertanyaan harga yang sama, ChatGPT tidak menyebut Lentera di satu pun dari 9 jawaban.

Lain halnya ketika pertanyaannya menyebut nama Lentera. Untuk pertanyaan "berapa harga pasang behel di Lentera Dental", ChatGPT menyebut harga behel Lentera, dan angkanya cocok dengan situs Anda.

Situs Anda memuat cicilan, yaitu "Cicil 0% s/d 6 bulan dengan paylater". Tetapi untuk pertanyaan "klinik gigi di Jakarta yang bisa cicilan 0% untuk behel", ChatGPT tidak menyebut Lentera di satu pun dari 3 jawaban.

Marketplace kesehatan adalah situs tempat pasien membandingkan dan membeli paket perawatan dari banyak klinik. ChatGPT mengutip SehatMart 18 kali di 9 jawaban tanpa nama, terutama untuk harga dan cicilan. Saat kami mencari "lentera dental" di SehatMart, hasilnya "Ditemukan 0 hasil".

**Artinya buat Anda.** Kabar baiknya, ringkasan AI Google sudah menyebut Lentera pada pertanyaan harga tanpa nama dan mengutip halaman serta artikel di situs Anda. Namun untuk pertanyaan harga dan cicilan tanpa nama, ChatGPT belum menyebut Lentera sama sekali, meski situs Anda memuat cicilan 0 persen. Sebagai gantinya, ChatGPT sering mengutip SehatMart untuk topik harga dan cicilan, dan pencarian "lentera dental" di sana justru menampilkan "Ditemukan 0 hasil".

#### Lampiran A. Teks untuk halaman Asuransi

*Daftar di bawah ini kami salin dari gambar di halaman Asuransi situs klinik Anda. Daftar itu sudah siap ditayangkan sebagai teks, jadi pembaca tidak perlu mencocokkan apa-apa lagi.*

Berikut adalah daftar provider asuransi yang telah bekerja sama dengan Lentera Dental:

- Asuransi Angsa
- Asuransi Bima
- Asuransi Cakra
- Asuransi Dewi
- Asuransi Elang
- Asuransi Fajar
- Asuransi Garuda
- Asuransi Harum
- Asuransi Intan
- Asuransi Jaya

Untuk halaman tiap cabang, pakai daftar yang sama. Lalu hapus nama mitra yang tidak berlaku di cabang itu.

**Cara memeriksa:**

- Buka halaman Asuransi di browser, lalu pastikan nama mitra bisa diblok dan disalin sebagai teks.
- Beberapa minggu kemudian, tanyakan "apakah Lentera Dental bisa pakai asuransi" ke ChatGPT beberapa kali, lalu bandingkan nama mitra yang disebutnya dengan daftar di situs.


### 3d. Pustaka versi FlashX, diisi data Lentera

#### Pertanyaan harga tanpa nama klinik mendapat perlakuan berbeda dari dua sumber ini. Ringkasan AI Google menyebut Lentera. ChatGPT belum.

Sebelum jauh, ada satu istilah yang perlu Anda kenal, yaitu ringkasan AI Google. Ini kotak jawaban yang ditulis AI di bagian atas hasil pencarian Google. Kotak itu tidak selalu tampil.

Beginilah cara kami mengujinya. Kami menyiapkan 3 pertanyaan harga tanpa nama klinik. Setiap pertanyaan kami ajukan tiga kali di Google. Hasilnya, ringkasan AI Google tampil di 6 dari 9 halaman. Dari ringkasan yang muncul itu, Lentera disebut di 4 ringkasan. Halaman Lentera yang dikutip adalah halaman behel, artikel biaya perawatan behel, dan halaman scaling.

Gambar di ChatGPT berbeda. Untuk pertanyaan harga yang sama, Lentera tidak disebut sama sekali. Tidak di satu pun dari 9 jawaban.

Lain ceritanya ketika pertanyaan menyebut nama Lentera langsung. Untuk pertanyaan "berapa harga pasang behel di Lentera Dental", ChatGPT menyebut harga behel Lentera. Angkanya cocok dengan situs Anda.

Situs Anda memuat cicilan, yaitu "Cicil 0% s/d 6 bulan dengan paylater". Tetapi untuk pertanyaan tanpa nama, hasilnya berbeda. Untuk "klinik gigi di Jakarta yang bisa cicilan 0% untuk behel", Lentera tidak disebut di satu pun dari 3 jawaban.

Mungkin Anda bertanya dari mana ChatGPT mengambil angkanya. Salah satu sumbernya adalah marketplace kesehatan, yaitu situs tempat pasien membandingkan dan membeli paket perawatan dari banyak klinik. ChatGPT mengutip SehatMart 18 kali di 9 jawaban tanpa nama, terutama untuk harga dan cicilan. Kami pun mencoba mencari "lentera dental" di SehatMart. Hasilnya, "Ditemukan 0 hasil".

**Artinya buat Anda.** Kabar baiknya, ringkasan AI Google sudah menyebut Lentera pada pertanyaan harga tanpa nama dan mengutip halaman serta artikel di situs Anda. Namun untuk pertanyaan harga dan cicilan tanpa nama, ChatGPT belum menyebut Lentera sama sekali, meski situs Anda memuat cicilan 0 persen. Sebagai gantinya, ChatGPT sering mengutip SehatMart untuk topik harga dan cicilan, dan pencarian "lentera dental" di sana justru menampilkan "Ditemukan 0 hasil".

#### Lampiran A. Teks untuk halaman Asuransi

*Daftar di bawah ini kami salin dari gambar di halaman Asuransi situs klinik Anda. Daftar itu sudah siap ditayangkan sebagai teks. Anda tidak perlu mencocokkan apa pun lagi.*

Berikut adalah daftar provider asuransi yang telah bekerja sama dengan Lentera Dental:

- Asuransi Angsa
- Asuransi Bima
- Asuransi Cakra
- Asuransi Dewi
- Asuransi Elang
- Asuransi Fajar
- Asuransi Garuda
- Asuransi Harum
- Asuransi Intan
- Asuransi Jaya

Kalau klinik Anda punya lebih dari satu cabang, pakai daftar yang sama untuk halaman tiap cabang. Cukup hapus nama mitra yang tidak berlaku di cabang itu.

**Cara memeriksa:**

Dua cara ini bisa Anda pakai untuk memeriksa sendiri.

- Buka halaman Asuransi di browser, lalu pastikan nama mitra bisa diblok dan disalin sebagai teks.
- Beberapa minggu kemudian, tanyakan "apakah Lentera Dental bisa pakai asuransi" ke ChatGPT beberapa kali, lalu bandingkan nama mitra yang disebutnya dengan daftar di situs Anda.

