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

Paragraf di bawah ini untuk pola klinik yang berbeda dari contoh di atas. Kliniknya hanya punya satu lokasi. ChatGPT sudah cukup sering menyebutnya untuk pertanyaan tanpa nama klinik, tetapi ada informasi penting di situsnya yang belum tertulis sebagai teks.

### J-judul
Pesan: judul laporan. Untuk pertanyaan yang tidak menyebut nama klinik, ChatGPT sudah menyebut {klinik} di {tanpa_nama_sebut} dari {tanpa_nama_jawaban} jawaban, tetapi harga {layanan_harga} yang disebutnya masih diambil dari {marketplace}.
Isian: {klinik}, {tanpa_nama_sebut}, {tanpa_nama_jawaban}, {layanan_harga}, {marketplace}

### R-pembuka
Pesan: untuk pertanyaan yang tidak menyebut nama klinik, ChatGPT sudah menyebut {klinik} di {tanpa_nama_sebut} dari {tanpa_nama_jawaban} jawaban, paling kuat untuk pertanyaan {topik_kuat}. Saat pertanyaan menyebut nama {klinik}, ChatGPT menyebutnya di {bernama_sebut} dari {bernama_jawaban} jawaban. Masalahnya ada di harga. Di {jawaban_marketplace} jawaban, ChatGPT menyebut harga {layanan_harga} {klinik} dari {marketplace}, padahal sejak {tanggal_tutup} {marketplace} tidak lagi menerima pemesanan. Di Google, ringkasan AI Google tampil di {ai_tampil} dari {halaman_tanpa_nama} halaman untuk pertanyaan tanpa nama klinik, dan tidak menyebut {klinik} di satu pun.
Isian: {klinik}, {tanpa_nama_sebut}, {tanpa_nama_jawaban}, {topik_kuat}, {bernama_sebut}, {bernama_jawaban}, {jawaban_marketplace}, {layanan_harga}, {marketplace}, {tanggal_tutup}, {ai_tampil}, {halaman_tanpa_nama}

### K-klinik
Pesan: di situs, klinik ini memakai nama {nama_lengkap}, juga ditulis {nama_lain}. Klinik ini punya satu lokasi, yaitu {alamat}. Situs menulis klinik sudah terakreditasi {akreditasi} dan mencantumkan {n_dokter} dokter, {n_spesialis_utama} di antaranya {spesialis_utama}. Karena klinik ada di {wilayah}, pertanyaan kami memakai {wilayah} dan sekitarnya.
Isian: {nama_lengkap}, {nama_lain}, {alamat}, {akreditasi}, {n_dokter}, {n_spesialis_utama}, {spesialis_utama}, {wilayah}

### C-cerita
Pesan: cerita pembuka berupa kontras dua pertanyaan. Kami menanyakan "{pertanyaan_kuat}" ke ChatGPT 3 kali. Di ketiga jawaban, {klinik} ada di urutan pertama. Lain ceritanya untuk "{pertanyaan_lemah}". Tidak satu pun dari 3 jawaban menyebut {klinik}, padahal situs Anda mencantumkan {fakta_lemah}. Dua hasil ini memperlihatkan pola laporan ini, yaitu ChatGPT menyebut {klinik} saat yang ditanyakan tertulis jelas di situs.
Catatan: kalimat terakhir adalah penilaian kami. Tulis sebagai penilaian, misalnya "Menurut penilaian kami, ...".
Isian: {pertanyaan_kuat}, {klinik}, {pertanyaan_lemah}, {fakta_lemah}

### C-cara
Pesan: cara kami memeriksa. Kami mengajukan {n_pertanyaan} pertanyaan berbahasa Indonesia. {n_tanpa_nama} di antaranya tidak menyebut nama klinik, untuk melihat klinik mana yang muncul dalam jawaban. {n_bernama} lainnya menyebut nama {klinik}. Pertanyaan tanpa nama diajukan 3 kali ke ChatGPT dan pertanyaan bernama 2 kali, karena jawaban ChatGPT bisa berubah dari satu kali tanya ke kali berikutnya. Karena itu, yang kami hitung adalah jawabannya. Totalnya {jawaban_total} jawaban ChatGPT dan {halaman_total} halaman Google. Semua diambil pada {tanggal}. ChatGPT kami tanya dari Indonesia, sedangkan Google kami cari dari {wilayah} dengan tampilan ponsel.
Isian: {n_pertanyaan}, {n_tanpa_nama}, {n_bernama}, {klinik}, {jawaban_total}, {halaman_total}, {tanggal}, {wilayah}

### P-judul
Pesan: judul bagian. Untuk pertanyaan tanpa nama klinik, ChatGPT menyebut {klinik} di {q_sebut} dari {q_total} pertanyaan.
Isian: {klinik}, {q_sebut}, {q_total}

### P-isi
Pesan: tabel di bawah menunjukkan hasil per kategori pertanyaan. Ke-{tanpa_nama_sebut} jawaban yang menyebut {klinik} berasal dari {q_sebut} pertanyaan. Yang paling kuat adalah "{pertanyaan_kuat}" dan "{pertanyaan_kuat2}", masing-masing 3 dari 3 jawaban. Sebaliknya, ChatGPT tidak menyebut {klinik} sekali pun untuk {daftar_nol}.
Isian: {tanpa_nama_sebut}, {klinik}, {q_sebut}, {pertanyaan_kuat}, {pertanyaan_kuat2}, {daftar_nol}

### S-judul
Pesan: judul bagian. Nama {klinik} masih jarang diketik di Google.
Isian: {klinik}

### S-isi
Pesan: angka di tabel adalah rata-rata pencarian per bulan di Google dari {kota_data}, menurut data Google Ads untuk {periode}. Angka ini minat di Google, bukan jumlah pertanyaan ke ChatGPT, yang tidak diumumkan siapa pun. "{kw_klinik}" dicari {vol_klinik} kali per bulan, sedangkan "{kw_wilayah}" {vol_wilayah} kali dan "{kw_lokal}" {vol_lokal} kali. Kami menduga lebih banyak calon pasien bertemu klinik lewat pertanyaan yang tidak menyebut nama. Namun dugaan ini dilemahkan oleh dua hal, yaitu data ini hanya mencatat Google, dan pasien juga datang lewat rujukan, Instagram, atau datang langsung.
Isian: {kota_data}, {periode}, {kw_klinik}, {vol_klinik}, {kw_wilayah}, {vol_wilayah}, {kw_lokal}, {vol_lokal}

### Pes-isi
Pesan: untuk pertanyaan tanpa nama klinik, ChatGPT paling sering menyebut {pesaing1} ({pes1} dari {tanpa_nama_jawaban} jawaban), {pesaing2} ({pes2}), dan {pesaing3} ({pes3}). {klinik} menyusul dengan {tanpa_nama_sebut} jawaban. Kolom kanan tabel menunjukkan seberapa sering tiap merek masuk daftar peta Google, yaitu kotak berisi tiga klinik dari Google Maps di hasil pencarian.
Isian: {pesaing1}, {pes1}, {tanpa_nama_jawaban}, {pesaing2}, {pes2}, {pesaing3}, {pes3}, {klinik}, {tanpa_nama_sebut}

### Pes-bukti
Pesan: kami membaca halaman pesaing yang paling sering dikutip ChatGPT. Halaman {halaman_pesaing} milik {pesaing_contoh} dikutip ChatGPT {kali_kutip} kali. Halaman itu menulis sebagai teks {isi_pesaing}.
Isian: {halaman_pesaing}, {pesaing_contoh}, {kali_kutip}, {isi_pesaing}

### Pes-penilaian
Pesan: menurut penilaian kami, yang membedakan {pesaing_contoh} dari {klinik} adalah informasi praktis seperti harga, jam buka, dan cicilan yang tertulis sebagai teks di satu halaman. Ini penilaian dari bukti tidak langsung, bukan bukti sebab-akibat. {pesaing_contoh} juga punya {cabang_pesaing} cabang, sedangkan {klinik} satu.
Isian: {pesaing_contoh}, {klinik}, {cabang_pesaing}

### N-judul
Pesan: judul bagian. Saat pertanyaan menyebut nama {klinik}, ChatGPT mengutip situs Anda, tetapi harga dan jam buka yang disebutnya tidak satu suara.
Isian: {klinik}

### N-isi
Pesan: untuk {bernama_kutip} dari {bernama_jawaban} jawaban yang menyebut nama {klinik}, ChatGPT mengutip halaman situs Anda. Tabel di bawah membandingkan yang dikatakan ChatGPT dan ringkasan AI Google dengan yang tertulis di situs dan profil Google Anda.
Isian: {bernama_kutip}, {bernama_jawaban}, {klinik}

### N-kota
Pesan: ada satu hal kecil lagi. Di {n_tanya_kota} dari {bernama_jawaban} jawaban, ChatGPT bertanya apakah yang dimaksud {klinik} di {kota_lain}. Kami tidak menemukan klinik gigi bernama sama di kota-kota itu lewat Google Maps. Kami hanya menemukan satu {nama_mirip} di {lokasi_mirip}.
Isian: {n_tanya_kota}, {bernama_jawaban}, {klinik}, {kota_lain}, {nama_mirip}, {lokasi_mirip}

### H-judul
Pesan: judul bagian. Harga {layanan_harga} {klinik} yang disebut ChatGPT berasal dari {marketplace}, yang sudah berhenti menerima pemesanan.
Isian: {layanan_harga}, {klinik}, {marketplace}

### H-situs
Pesan: situs Anda belum punya halaman harga. Harga {layanan_harga} hanya ada di artikel promo, yaitu {harga_situs}. Artikel itu terbit {tanggal_artikel} dan tidak menulis kapan promonya berakhir. Untuk {layanan_tanpa_harga}, situs hanya menulis "{kalimat_diskon}" tanpa angka rupiah.
Isian: {layanan_harga}, {harga_situs}, {tanggal_artikel}, {layanan_tanpa_harga}, {kalimat_diskon}

### H-google
Pesan: saat kami bertanya "{pertanyaan_harga_bernama}" di Google, ketiga ringkasan AI Google menulis bahwa tarif resmi tidak dicantumkan di situs Anda. Di {ai_estimasi} dari 3 ringkasan, Google lalu memakai estimasi "{estimasi}" sebagai perkiraan, dan salah satunya menyebut sumbernya {sumber_estimasi}.
Isian: {pertanyaan_harga_bernama}, {ai_estimasi}, {estimasi}, {sumber_estimasi}

### H-marketplace
Pesan: jelaskan dulu dalam satu kalimat bahwa marketplace kesehatan adalah situs tempat pasien membandingkan dan membeli paket perawatan dari banyak klinik. Lalu: di {jawaban_marketplace} jawaban, ChatGPT menyebut harga {layanan_harga} {klinik} {harga_marketplace} dari {marketplace}. Kami pun membuka halaman {klinik} di {marketplace}. Isinya pengumuman, "{kutipan_tutup}"
Isian: {jawaban_marketplace}, {layanan_harga}, {klinik}, {harga_marketplace}, {marketplace}, {kutipan_tutup}

### H-dua-harga
Pesan: saat pertanyaan menyebut nama {klinik}, ChatGPT menyebut dua daftar harga sekaligus, yaitu promo dari situs Anda dan paket {marketplace}. Angkanya berbeda, dan ChatGPT sendiri menulis "{kutipan_beda}"
Isian: {klinik}, {marketplace}, {kutipan_beda}

### As-judul
Pesan: judul bagian. Mitra asuransi dan cara cicilan {klinik} hanya ada di dalam logo bergambar.
Isian: {klinik}

### As-isi
Pesan: di beranda situs Anda ada bagian "{judul_bagian}" berisi {n_logo} logo, tanpa nama sebagai teks. Dari logo itu, {n_asuransi} adalah asuransi atau pengelola klaim, dan {n_bayar} lainnya logo pembayaran, cicilan, dan marketplace. Situs Anda juga tidak menulis kata cicilan di halaman mana pun.
Isian: {judul_bagian}, {n_logo}, {n_asuransi}, {n_bayar}

### As-chatgpt
Pesan: untuk pertanyaan "{pertanyaan_asuransi}", ChatGPT menyebut {klinik} di {as_sebut} dari 3 jawaban. Di jawaban itu, ChatGPT menulis "{kutipan_asuransi}" Empat klinik lain di jawaban yang sama disertai nama mitra asuransinya.
Isian: {pertanyaan_asuransi}, {klinik}, {as_sebut}, {kutipan_asuransi}

### Jd-judul
Pesan: judul bagian. Jadwal dokter di situs {klinik} hanya tampil lewat JavaScript.
Isian: {klinik}

### Jd-konsep
Pesan: jelaskan dalam satu kalimat bahwa JavaScript adalah kode yang membuat halaman tampil interaktif. Lalu: di halaman {halaman_jadwal}, nama dan jam praktik dokter baru muncul setelah kode itu berjalan. Tanpa JavaScript, halaman itu tidak menampilkan nama maupun jam praktik dokter sebagai teks.
Isian: {halaman_jadwal}

### Jd-chatgpt
Pesan: untuk pertanyaan "{pertanyaan_dokter}", ChatGPT menyebut {klinik} di ketiga jawaban, menyebut nama dokter spesialisnya, dan mengutip halaman jadwal Anda. Namun tidak satu pun jawaban menyebut jam praktik dokter {klinik}. Di jawaban yang sama, ChatGPT menyebut jam praktik dokter klinik lain, misalnya {contoh_jam_lain}.
Isian: {pertanyaan_dokter}, {klinik}, {contoh_jam_lain}

### Jd-dugaan
Pesan: kami menduga jadwal yang hanya tampil lewat JavaScript adalah salah satu sebabnya, tetapi ini belum terbukti. Dugaan ini dilemahkan oleh dua hal, yaitu ChatGPT tetap mengutip halaman jadwal dan menyebut nama dokternya, dan data kami tidak menunjukkan cara ChatGPT membaca halaman.
Isian: tidak ada.

### G-judul
Pesan: judul bagian. Di Google, {klinik} jarang terlihat untuk pertanyaan tanpa nama klinik.
Isian: {klinik}

### G-isi
Pesan: untuk pertanyaan tanpa nama klinik, daftar peta Google tampil di {peta_tampil} dari {halaman_tanpa_nama} halaman, dan {klinik} masuk daftar itu {peta_sebut} kali. Situs {domain} tidak masuk 10 hasil biasa teratas di satu pun dari {halaman_tanpa_nama} halaman. Ringkasan AI Google tampil di {ai_tampil} halaman, dan yang paling sering disebutnya adalah {ai_klinik}. Angka Google ini kecil, jadi bacalah dengan hati-hati.
Isian: {peta_tampil}, {halaman_tanpa_nama}, {klinik}, {peta_sebut}, {domain}, {ai_tampil}, {ai_klinik}

### Rt-isi
Pesan: saat memberi rekomendasi lokal, ChatGPT menampilkan rating dan jumlah ulasan Google di samping nama klinik. Tabel di bawah memuat klinik di {area_rating} seperti yang ditampilkan ChatGPT. Rating {klinik} sedikit di bawah sebagian klinik di sekitarnya, tetapi {klinik} tetap disebut di {rt_sebut} dari 3 jawaban untuk "{pertanyaan_area}". Data ini tidak menunjukkan apakah rating ikut memengaruhi pilihan ChatGPT.
Isian: {area_rating}, {klinik}, {rt_sebut}, {pertanyaan_area}

### Kc-jam
Pesan: situs Anda menulis jam buka dengan dua cara. Tabel di bawah memperlihatkannya. Saat kami bertanya "{pertanyaan_jam}", ChatGPT mencatat perbedaan jam tutup itu dan menyarankan calon pasien mengonfirmasi dulu sebelum datang.
Isian: {pertanyaan_jam}

### Pk1
Pesan: pekerjaan pertama adalah membuat satu halaman Harga di situs. Isinya harga layanan utama sebagai teks, periode promo bila ada, dan cara cicilan. Pemilik atau manajer klinik menetapkan angkanya, lalu admin situs menayangkannya. Perkiraannya 3 sampai 5 hari kerja. Kami dahulukan karena harga yang sekarang disebut ChatGPT berasal dari {marketplace}, yang sudah tidak menerima pemesanan. Kerangka halamannya ada di Lampiran B.
Isian: {marketplace}

### Pk2
Pesan: pekerjaan kedua adalah merapikan tiga hal di situs sebagai teks, yaitu daftar mitra asuransi yang dipisahkan dari metode pembayaran, cara cicilan, dan jam buka yang sama di semua halaman. Pekerjaan ini dikerjakan admin situs, dengan perkiraan 1 sampai 2 hari kerja. Teks asuransinya sudah kami siapkan di Lampiran A.
Isian: tidak ada.

### Pk3
Pesan: pekerjaan ketiga adalah menampilkan jadwal dokter sebagai teks biasa di halaman {halaman_jadwal}, tidak hanya lewat JavaScript. Pekerjaan ini dikerjakan pengembang situs, dengan perkiraan 1 sampai 3 hari kerja. Kami letakkan ketiga karena dasarnya masih dugaan.
Isian: {halaman_jadwal}

### L-harga-pengantar
Pesan: pengantar Lampiran B. Isi halaman Harga dengan urutan berikut. Bagian dalam kurung siku diisi tim Anda, dan angkanya ditetapkan klinik.
Isian: tidak ada.
