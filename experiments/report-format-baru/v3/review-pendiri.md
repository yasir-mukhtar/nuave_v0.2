# Uji pustaka paragraf: bahan untuk Anda review

Dokumen ini berisi tiga hal. Perkiraan waktu membaca 15 sampai 20 menit. Silakan pakai fitur komentar Google Docs.

## 1. Satu keputusan dari Anda

Kesimpulan S9 menyangkut tindakan pembeli di lampiran asuransi. Pemeriksa menandainya karena isinya tidak ada di klaim asli. Isinya:

> Daftar mitra yang ditayangkan harus berasal dari tim kerja sama asuransi, bukan dari gambar. Nama di gambar hanya draf untuk dicocokkan. Di halaman cabang, cantumkan hanya mitra yang dikonfirmasi berlaku di cabang itu.

Pilihan:

- **Setuju.** Kalimat ini menjadi aturan tetap untuk semua laporan.
- **Ubah.** Tulis versi Anda di komentar.
- **Tolak.** Lampiran hanya menyuruh menulis daftar mitra sebagai teks, tanpa catatan cabang.

## 2. Pustaka paragraf untuk Anda setujui

Paragraf ini ditulis sekali, lalu dipakai ulang untuk setiap klinik yang memenuhi syaratnya. Bagian dalam kurung kurawal, misalnya {klinik}, diisi kode dari data klinik.

Catatan jujur: GLM hampir tidak mengubah kalimat makna yang ditulis Claude di spesifikasi. Jadi suara pustaka ini sebagian besar suara Claude. Kalau Anda ingin rasanya lebih seperti contoh emas, ubah langsung kalimatnya di komentar. Versi Anda yang akan dipakai.

**H-judul-a**

*Dipakai bila: ChatGPT menyebut klinik di 0 jawaban harga tanpa nama, dan ringkasan AI Google menyebut klinik di minimal 1 ringkasan harga tanpa nama.*

> Untuk pertanyaan harga tanpa nama klinik, ringkasan AI Google menyebut {klinik}, sedangkan ChatGPT belum.

**H-konsep-ringkasan**

*Dipakai bila: istilah ringkasan AI Google belum dijelaskan di bagian sebelumnya.*

> Ringkasan AI Google adalah kotak jawaban yang ditulis AI di bagian atas hasil pencarian Google. Kotak itu tidak selalu tampil.

**H-google**

*Dipakai bila: ringkasan AI Google menyebut klinik di minimal 1 ringkasan harga tanpa nama.*

> Kami mengajukan {n_pertanyaan_harga} pertanyaan harga tanpa nama klinik. Setiap pertanyaan kami ajukan tiga kali di Google. Ringkasan AI Google tampil di {tampil} dari {halaman} halaman. Ringkasan AI Google menyebut {klinik} di {sebut} ringkasan. Halaman {klinik} yang dikutip adalah {daftar_halaman}.

**H-chatgpt-nol**

*Dipakai bila: ChatGPT menyebut klinik di 0 jawaban harga tanpa nama.*

> Untuk pertanyaan harga yang sama, ChatGPT tidak menyebut {klinik} di satu pun dari {jawaban} jawaban.

**H-bernama-cocok**

*Dipakai bila: ada pertanyaan harga yang menyebut nama klinik, ChatGPT menyebut klinik, dan harga yang disebut cocok dengan situs.*

> Lain halnya ketika pertanyaan menyebut nama {klinik}. Untuk pertanyaan "{pertanyaan_bernama}", ChatGPT menyebut harga {layanan} {klinik}. Angkanya cocok dengan situs Anda.

**H-cicilan**

*Dipakai bila: situs klinik memuat cicilan, dan ChatGPT menyebut klinik di 0 jawaban pertanyaan cicilan tanpa nama.*

> Situs Anda memuat cicilan, yaitu "{kalimat_cicilan}". Tetapi untuk pertanyaan "{pertanyaan_cicilan}", ChatGPT tidak menyebut {klinik} di satu pun dari {jawaban_cicilan} jawaban.

**H-marketplace**

*Dipakai bila: ChatGPT mengutip sebuah marketplace kesehatan untuk pertanyaan harga atau cicilan, dan pencarian nama klinik di marketplace itu memberi 0 hasil.*

> Marketplace kesehatan adalah situs tempat pasien membandingkan dan membeli paket perawatan dari banyak klinik. ChatGPT mengutip {marketplace} {kali_dikutip} kali di {jawaban_marketplace} jawaban tanpa nama. Kutipan itu terutama untuk harga dan cicilan. Saat kami mencari "{nama_dicari}" di {marketplace}, hasilnya {hasil_pencarian}.

**L-catatan**

*Dipakai bila: nama mitra asuransi hanya ditemukan di dalam gambar, dan dibaca manusia.*

> Daftar di bawah ini kami baca dari gambar di halaman Asuransi situs Anda. Daftar ini hanya draf. Sebelum ditayangkan, cocokkan dulu dengan daftar resmi dari tim kerja sama asuransi.

**L-cabang**

*Dipakai bila: klinik punya lebih dari satu cabang, dan mitra per cabang tidak diketahui.*

> Untuk halaman tiap cabang, cantumkan hanya mitra yang sudah dikonfirmasi berlaku di cabang itu. Mitra di daftar pusat belum tentu berlaku di semua cabang.

**L-cara-memeriksa**

*Dipakai bila: selalu dipakai bersama lampiran asuransi.*

> - Buka halaman Asuransi di browser, lalu pastikan nama mitra bisa diblok dan disalin sebagai teks.
> - Beberapa minggu kemudian, tanyakan "{pertanyaan_asuransi_bernama}" ke ChatGPT beberapa kali, lalu bandingkan nama mitra yang disebutnya dengan daftar di situs.


## 3. Bacaan buta: dua versi bagian harga dan lampiran asuransi

Keduanya dibuat dari bukti yang sama dan sudah melewati pemeriksaan otomatisnya masing-masing. Mohon catat tiga hal:

1. Versi mana yang lebih enak dibaca?
2. Berapa menit Anda butuh untuk membuat tiap versi siap dikirim?
3. Kalimat mana yang menurut Anda salah atau berlebihan?

Kunci (versi mana dibuat dengan cara apa) ada di repo dan baru saya beri tahu setelah Anda menjawab.

### Versi A

#### Pada pertanyaan harga, ringkasan AI Google menyebut Lentera sedangkan ChatGPT tidak

Ringkasan AI Google adalah jawaban singkat buatan AI yang kadang tampil di bagian atas halaman hasil Google, meski tidak selalu muncul. Untuk tiga pertanyaan harga tanpa nama klinik, ringkasan ini tampil di 6 dari 9 halaman, menyebut Lentera di 4 ringkasan, dan keempatnya untuk pertanyaan harga behel serta biaya scaling.

Ringkasan AI Google mengutip tiga halaman Lentera, yaitu /layanan/behel-gigi/, /artikel/biaya-perawatan-behel/, dan /layanan/scaling-gigi/. Salah satu ringkasan menempatkan Lentera sebagai contoh klinik terjangkau dengan tarif Rp1.499.000 sampai Rp1.799.000, sementara klinik spesialis disebut dengan tarif Rp8.000.000 sampai Rp12.000.000.

Untuk pertanyaan harga tanpa nama klinik, ChatGPT tidak menyebut Lentera di satu pun dari 9 jawaban. Untuk pertanyaan cicilan 0% untuk behel, ChatGPT tidak menyebut Lentera di satu pun dari 3 jawaban. Halaman promo Lentera memuat kalimat "Cicil 0% s/d 6 bulan dengan paylater".

Marketplace kesehatan adalah situs pihak ketiga yang memuat paket layanan dari banyak klinik, dan SehatMart adalah salah satunya. Di jawaban ChatGPT untuk pertanyaan tanpa nama, sehatmart.example dikutip 18 kali di 9 jawaban, terutama untuk pertanyaan cicilan dan harga, sementara pencarian "lentera dental" di SehatMart memberi hasil "Ditemukan 0 hasil".

Ada tiga hal yang membatasi temuan ini. Saat pertanyaan menyebut nama Lentera, ChatGPT menyebut harga behel Lentera sama dengan halaman behel di situs. Satu ringkasan AI Google menyebut SehatMart sebagai "platform partner" untuk promo behel Lentera. Situs Lentera tidak menyebut SehatMart. Kami tidak memeriksa status pendaftaran Lentera di SehatMart. Menurut penilaian kami, angka ringkasan AI Google ini kecil dan perlu dibaca dengan hati-hati.

**Artinya buat Anda.** Halaman harga di situs Lentera sudah dikutip ringkasan AI Google untuk pertanyaan harga tanpa nama klinik. Namun untuk pertanyaan harga dan cicilan tanpa nama klinik, ChatGPT tidak menyebut Lentera, dan pada pertanyaan yang sama ChatGPT sering mengutip SehatMart, sementara pencarian "lentera dental" di SehatMart pada hari pemeriksaan memberi 0 hasil.

###### Lampiran A. Teks untuk halaman Asuransi

*Daftar di bawah ini dibaca manusia dari gambar spanduk di halaman /asuransi/ dan belum dikonfirmasi klinik. Cocokkan dulu dengan daftar dari tim kerja sama asuransi sebelum ditayangkan sebagai teks.*

Kalimat yang kini ada di halaman /asuransi/ adalah "Berikut adalah daftar provider asuransi yang telah bekerja sama dengan Lentera Dental:". Setelah kalimat itu tidak ada nama mitra sebagai teks.

Nama mitra yang terbaca di gambar:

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

Di halaman cabang, cantumkan hanya mitra yang sudah dikonfirmasi berlaku di cabang tersebut.

**Berikut cara memeriksanya.**

- Buka /asuransi/ dengan JavaScript dimatikan, lalu periksa apakah setiap nama mitra tampil sebagai teks dan bukan hanya di dalam gambar.
- Ajukan pertanyaan "apakah Lentera Dental bisa pakai asuransi" ke ChatGPT beberapa kali, lalu bandingkan nama mitra di jawaban ChatGPT dengan daftar di halaman. Ingat bahwa jawaban ChatGPT bisa berubah dari hari ke hari.


### Versi B

#### Untuk pertanyaan harga tanpa nama klinik, ringkasan AI Google menyebut Lentera, sedangkan ChatGPT belum.

Ringkasan AI Google adalah kotak jawaban yang ditulis AI di bagian atas hasil pencarian Google. Kotak itu tidak selalu tampil. Kami mengajukan 3 pertanyaan harga tanpa nama klinik. Setiap pertanyaan kami ajukan tiga kali di Google. Ringkasan AI Google tampil di 6 dari 9 halaman. Ringkasan AI Google menyebut Lentera di 4 ringkasan. Halaman Lentera yang dikutip adalah halaman behel, artikel biaya perawatan behel, dan halaman scaling.

Untuk pertanyaan harga yang sama, ChatGPT tidak menyebut Lentera di satu pun dari 9 jawaban.

Lain halnya ketika pertanyaan menyebut nama Lentera. Untuk pertanyaan "berapa harga pasang behel di Lentera Dental", ChatGPT menyebut harga behel Lentera. Angkanya cocok dengan situs Anda.

Situs Anda memuat cicilan, yaitu "Cicil 0% s/d 6 bulan dengan paylater". Tetapi untuk pertanyaan "klinik gigi di Jakarta yang bisa cicilan 0% untuk behel", ChatGPT tidak menyebut Lentera di satu pun dari 3 jawaban.

Marketplace kesehatan adalah situs tempat pasien membandingkan dan membeli paket perawatan dari banyak klinik. ChatGPT mengutip SehatMart 18 kali di 9 jawaban tanpa nama. Kutipan itu terutama untuk harga dan cicilan. Saat kami mencari "lentera dental" di SehatMart, hasilnya "Ditemukan 0 hasil".

**Artinya buat Anda.** Kabar baiknya, ringkasan AI Google sudah menyebut Lentera pada pertanyaan harga tanpa nama dan mengutip halaman serta artikel di situs Anda. Namun untuk pertanyaan harga dan cicilan tanpa nama, ChatGPT belum menyebut Lentera sama sekali, meski situs Anda memuat cicilan 0 persen. Sebagai gantinya, ChatGPT sering mengutip SehatMart untuk topik harga dan cicilan, dan pencarian "lentera dental" di sana justru menampilkan "Ditemukan 0 hasil".

###### Lampiran A. Teks untuk halaman Asuransi

*Daftar di bawah ini kami baca dari gambar di halaman Asuransi situs Anda. Daftar ini hanya draf. Sebelum ditayangkan, cocokkan dulu dengan daftar resmi dari tim kerja sama asuransi.*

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

Untuk halaman tiap cabang, cantumkan hanya mitra yang sudah dikonfirmasi berlaku di cabang itu. Mitra di daftar pusat belum tentu berlaku di semua cabang.

**Cara memeriksa:**

- Buka halaman Asuransi di browser, lalu pastikan nama mitra bisa diblok dan disalin sebagai teks.
- Beberapa minggu kemudian, tanyakan "apakah Lentera Dental bisa pakai asuransi" ke ChatGPT beberapa kali, lalu bandingkan nama mitra yang disebutnya dengan daftar di situs.

