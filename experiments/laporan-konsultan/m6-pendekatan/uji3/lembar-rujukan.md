## 2. Cerita utama

ChatGPT dan Ringkasan AI Google mengenal Nirmala Dental ketika orang menyebut namanya. ChatGPT menyebut Nirmala di {{chatgpt.bernama.sendiri}} jawaban untuk pertanyaan bernama, dan Ringkasan AI Google menyebutnya di {{google.bernama.sendiri}} kali muncul [hitungan dari tabel kode]. Ketika orang bertanya tanpa menyebut nama, ChatGPT menyebut "Nirmala Dental" hanya di {{chatgpt.tanpa_nama.sendiri}} jawaban. Ringkasan AI Google tidak menyebut "Nirmala Dental" sekali pun, {{google.tanpa_nama.sendiri}} kali muncul. [MAKNA-BERUBAH: kode menghitung beberapa sebutan, jadi "tidak sekali pun" tidak benar lagi]

Behel adalah layanan yang paling ingin Anda kembangkan, dan di sanalah kesenjangannya terlihat jelas. Untuk pertanyaan "dokter gigi spesialis ortodonti di Depok", ChatGPT menyebut Nirmala di {{chatgpt.P2.sendiri}} jawaban. Untuk pertanyaan "tempat pasang behel di Depok", ChatGPT menyebut Nirmala hanya di {{chatgpt.P1.sendiri}} jawaban, dan Ringkasan AI Google {{google.P1.sendiri}}. Untuk "klinik gigi behel bisa dicicil di Depok", ChatGPT menyebut Nirmala {{chatgpt.A2.sendiri}}. Untuk "klinik gigi Depok yang ada promo behel", ChatGPT menyebut Nirmala {{chatgpt.L1.sendiri}}. AI sudah membaca nama dokter ortodonti Anda, tetapi belum memakai Nirmala sebagai jawaban untuk orang yang mencari behel.

Dugaan terkuat kami, AI memakai harga dan cara bayar yang tertulis. Halaman pasang behel di situs Anda tidak mencantumkan harga, dan ChatGPT menuliskannya sendiri: "Untuk harga resmi saat ini, situs Nirmala Dental belum mencantumkan nominal secara terbuka." [C-N2-4] Akibatnya, AI mengisi harga behel Nirmala dengan angka dari luar situs Anda, yaitu Rp12.000.000. ChatGPT menyebut angka itu berasal dari artikel Espos tahun 2023, dan Ringkasan AI Google menyebut Alodokter [C-N2-2, C-N2-4, G-N2-4]. Sementara itu, ODAC Family Depok, Orange Dental, dan Natura Dental Center menulis harga atau cicilan sebagai teks di halaman mereka, dan ChatGPT mengutip halaman itu untuk pertanyaan cicilan dan promo behel [H-12, H-13, H-17]. Satu hal melemahkan dugaan ini. Untuk pertanyaan "tempat pasang behel di Depok", ChatGPT jarang menyebut harga. ChatGPT lebih sering memilih klinik berdasarkan dokter spesialis dan rating [C-P1-2, C-P1-4].

Untuk keputusan yang sedang Anda timbang, saran kami adalah memperbarui halaman pasang behel di situs Anda lebih dulu, sebelum memasang iklan Google. ChatGPT sudah mengutip halaman pasang behel Anda di {{chatgpt.N2.situs:nirmaladental.com}} jawaban untuk "harga behel di Nirmala Dental Depok" [C-N2-1, C-N2-2, C-N2-3, C-N2-4, C-N2-5]. ChatGPT juga memakai kalimat "promo cicilan" dari halaman itu di jawaban untuk "klinik gigi behel bisa dicicil di Depok" [C-A2-3, H-2]. Jadi halaman ini sudah dibaca AI, hanya isinya yang belum lengkap. Audit ini tidak memeriksa iklan Google, sehingga kami tidak bisa menilai pengaruh iklan pada jawaban AI. Penilaian kami, iklan akan membawa calon pasien ke halaman yang sama. Kalau halaman itu belum menulis harga dan cicilan, pasien tetap tidak menemukan jawabannya di sana.

Satu catatan hitungan. Kode kami menghitung nama "Nirmala Dental". AI juga menulis klinik Anda sebagai "Klinik Gigi Nirmala" atau "Klinik Gigi Nirmala Depok". Penulisan nama ini muncul di pertanyaan "biaya scaling gigi di Depok" dan "perbandingan biaya behel dan implan di Depok", dan tidak terhitung di angka kode (rincian di bagian 6).

## 8. Temuan

Bagian sebelumnya menunjukkan di pertanyaan mana Nirmala muncul dan siapa yang muncul di tempatnya. Bagian ini menjelaskan mengapa hasilnya begitu.

**Simpulan.** Dengan nama "Nirmala Dental", ChatGPT menyebut Nirmala hanya di jawaban yang mengutip situs Anda. Di luar jawaban itu, ChatGPT menulis "Klinik Gigi Nirmala" sebagai satu baris di tabel harga dari direktori Alodokter, bukan sebagai klinik yang direkomendasikan. Di data peta Google, Nirmala tidak pernah muncul. Halaman pasang behel di situs Anda sudah dibaca, tetapi tidak memuat harga dan cara bayar. Akibatnya, ChatGPT dan Ringkasan AI Google mengambil angka dari luar situs, dan pesaing yang menulis angka itu sendiri lebih sering dikutip.

Ada delapan temuan. Pada tiap temuan, kami pisahkan apa yang kami lihat dari penilaian kami.

### Temuan 1. ChatGPT merekomendasikan Nirmala hanya di jawaban yang mengutip situs Anda, dan peta Google tidak pernah menampilkan Nirmala

**Yang kami lihat.**
- Untuk pertanyaan tanpa nama, ChatGPT menyebut "Nirmala Dental" di {{chatgpt.tanpa_nama.sendiri}} jawaban. ChatGPT mengutip situs Anda juga di {{chatgpt.tanpa_nama.situs:nirmaladental.com}} jawaban. [MAKNA-BERUBAH: jumlah sebutan dan jumlah kutipan situs tidak lagi sama] [kode]
- Jumlah per pertanyaannya sama persis. [MAKNA-BERUBAH: kode menunjukkan jumlah sebutan dan kutipan situs tidak sama persis, misalnya untuk "klinik gigi buka malam" dan "dokter gigi spesialis ortodonti"] Untuk "klinik gigi terdekat di Depok", Nirmala disebut {{chatgpt.T2.sendiri|x}} kali dan situs Anda dikutip {{chatgpt.T2.situs:nirmaladental.com|x}} kali. Untuk "klinik gigi buka malam di Depok", angkanya {{chatgpt.T3.sendiri|x}} dan {{chatgpt.T3.situs:nirmaladental.com|x}}. Untuk "tempat pasang behel di Depok", {{chatgpt.P1.sendiri|x}} dan {{chatgpt.P1.situs:nirmaladental.com|x}}. Untuk "dokter gigi spesialis ortodonti di Depok", {{chatgpt.P2.sendiri|x}} dan {{chatgpt.P2.situs:nirmaladental.com|x}}. Untuk "klinik gigi behel bisa dicicil di Depok", {{chatgpt.A2.sendiri|x}} dan {{chatgpt.A2.situs:nirmaladental.com|x}}. [kode; C-T2-4, C-T3-2, C-T3-3, C-P1-2, C-P2-1, C-P2-2, C-P2-4, C-P2-5, C-A2-3]
- Ada 23 [TIDAK-ADA-KUNCI] jawaban ChatGPT tanpa nama yang tidak mengutip situs apa pun. Jawaban ini disusun dari data peta dan profil klinik. Nirmala tidak disebut di satu pun dari 23 [TIDAK-ADA-KUNCI] jawaban itu. [hitungan: C-T1-1 sampai C-T1-5, C-T2-1, C-T2-5, C-T3-1, C-T3-4, C-T3-5, C-P1-1, C-P3-1, C-P3-2, C-A1-2, C-A3-1, C-A3-2, C-A3-4, C-A3-5, C-L2-1 sampai C-L2-5]
- Ada jawaban yang menyebut Nirmala tanpa mengutip situs Anda. Untuk "biaya scaling gigi di Depok", ChatGPT menulis "Klinik Gigi Nirmala Depok" atau "Klinik Gigi Nirmala" dengan harga scaling Rp700.000 di {{chatgpt.H1.sendiri}} jawaban. Angka itu adalah harga tertinggi di tabel harga kelima jawaban tersebut, dan ChatGPT menyebut Alodokter sebagai sumber harganya. [C-H1-1, C-H1-2, C-H1-3, C-H1-4, C-H1-5]
- Untuk "perbandingan biaya behel dan implan di Depok", ChatGPT menulis "Klinik Gigi Nirmala" dengan harga implan sekitar Rp16 juta dari Alodokter di {{chatgpt.H3.sendiri}} jawaban. [C-H3-3, C-H3-4, C-H3-5]
- Kedelapan [TIDAK-ADA-KUNCI] jawaban itu tidak mengutip situs Anda dan tidak terhitung di angka kode. Halaman Alodokter tidak termasuk halaman yang kami baca. [hitungan: C-H1-1 sampai C-H1-5, C-H3-3, C-H3-4, C-H3-5]
- Di peta Google, Nirmala muncul 0 dari 56 [TIDAK-ADA-KUNCI] kali peta tampil untuk pertanyaan tanpa nama. [kode]
- Profil Google Nirmala ada, dengan rating 4.8 dari 191 ulasan. [Profil Google, kode]
- Di jawaban ChatGPT untuk "tempat pasang behel di Depok", Nirmala adalah satu-satunya dari lima [TIDAK-ADA-KUNCI] klinik yang ditulis tanpa rating. Empat klinik lain ditulis dengan rating, misalnya Dental Aesthetica "4,9/5 (133 ulasan)". Kartu klinik di samping jawaban itu tidak memuat Nirmala. [C-P1-2]
- Di salah satu jawaban untuk "dokter gigi spesialis ortodonti di Depok", ChatGPT menulis Nirmala sebagai "(Pilihan utama)", tetapi kartu klinik di samping jawaban itu tidak memuat Nirmala. [C-P2-1]

**Penilaian kami.** ChatGPT memakai dua jalan untuk menemukan klinik yang direkomendasikan, yaitu situs web dan data peta. Untuk rekomendasi, Nirmala hanya hadir lewat jalan pertama. Di luar itu, Nirmala muncul sebagai baris di tabel harga dari Alodokter, bukan sebagai pilihan yang dianjurkan. Kami tidak tahu pasti mengapa profil Google Nirmala tidak tampil di peta. Dugaan kami, jumlah ulasan yang jauh lebih kecil dari pesaing ikut berperan (Temuan 8). Hal yang melemahkan dugaan ini, ChatGPT tetap bisa mengenali profil Nirmala saat nama disebut. Kartu Nirmala tampil di {{chatgpt.N1.kartu_sendiri}} jawaban "Nirmala Dental Depok bagus nggak ulasannya" dan {{chatgpt.N3.kartu_sendiri}} jawaban "jam buka Nirmala Dental Depok". [kode]

**Artinya bagi klinik Anda.** Untuk pertanyaan seperti "klinik gigi bagus di Depok" atau "klinik scaling yang bagus di Depok", ChatGPT menjawab dari data peta, dan di sana Nirmala belum ada. Situs Anda adalah jalan utama Nirmala ke rekomendasi ChatGPT saat ini, jadi isi situs itu sangat menentukan. Di luar situs Anda, direktori Alodokter menampilkan Nirmala dengan harga scaling Rp700.000, harga tertinggi di tabel harga ChatGPT untuk "biaya scaling gigi di Depok".

### Temuan 2. Untuk "tempat pasang behel di Depok", ChatGPT memilih Dental Aesthetica dan Audy Dental, walaupun ChatGPT tahu Nirmala punya dokter spesialis ortodonti

**Yang kami lihat.**
- Dental Aesthetica disebut di {{chatgpt.P1.merek:Dental Aesthetica}} jawaban ChatGPT untuk "tempat pasang behel di Depok". Audy Dental Depok GDC juga disebut di {{chatgpt.P1.merek:Audy Dental}}. Nirmala disebut di {{chatgpt.P1.sendiri}}. [hitungan: C-P1-1, C-P1-2, C-P1-3, C-P1-4, C-P1-5]
- Tentang Audy Dental Depok GDC, ChatGPT menulis "Rating 4,9/5 (426 ulasan)" dan "Tersedia pilihan behel metal dan estetik." [C-P1-4]
- Tentang klinik pertama di daftarnya, ChatGPT menulis "Tersedia perawatan ortodonti. - Ada ulasan pasien yang menjalani pemasangan dan kontrol behel." [C-P1-1]
- Tentang Dental Aesthetica, ChatGPT menulis "Cocok untuk konsultasi behel dengan dokter spesialis." [C-P1-2]
- Nama profil Google Dental Aesthetica memuat nama dokter ortodontinya, "Klinik Gigi Depok Dental Aesthetica - Drg. Ratna Indrati Sp. Ort". [G-P1-1]
- Untuk "dokter gigi spesialis ortodonti di Depok", ChatGPT menyebut Nirmala di {{chatgpt.P2.sendiri}} jawaban, dan mengutip halaman profil drg. Yudi Sugiarto di situs Anda. [kode; C-P2-1, C-P2-2, C-P2-4]
- Ringkasan AI Google untuk "tempat pasang behel di Depok" menyebut FDC, Klinik Gigi Dentes, SATU Dental, Natura, dan klinik lain, tetapi tidak menyebut Nirmala, {{google.P1.sendiri}}. [kode; G-P1-1 sampai G-P1-5]

**Penilaian kami.** ChatGPT menghubungkan Nirmala dengan kata "ortodonti", tetapi belum dengan kata "behel". Klinik yang menang di pertanyaan behel punya keterangan behel yang mudah dibaca, yaitu rating dengan jumlah ulasan, jenis behel, dan ulasan pasien behel. Halaman pasang behel Anda menulis jenis behel, tetapi tidak menulis harga, nama penyedia cicilan, atau jadwal dokter (Temuan 3 dan 7).

**Artinya bagi klinik Anda.** Calon pasien yang mengetik "tempat pasang behel di Depok" jarang bertemu Nirmala, padahal Nirmala punya dokter Sp.Ort yang sudah dikenali ChatGPT. Inilah kesenjangan terbesar untuk layanan yang paling ingin Anda kembangkan.

### Temuan 3. Halaman pasang behel di situs Anda tidak menulis harga, sehingga ChatGPT dan Ringkasan AI Google memakai angka Rp12.000.000 dari luar situs

**Yang kami lihat.**
- Halaman pasang behel di situs Anda menulis empat jenis behel dan kalimat "promo cicilan", tetapi tidak menulis angka harga. Yang ada hanya tombol "Cek Harga Pasang Behel". [H-2]
- ChatGPT menulis bahwa situs Anda belum mencantumkan harga di 5 dari 5 [TIDAK-ADA-KUNCI] jawaban untuk "harga behel di Nirmala Dental Depok". [C-N2-1, C-N2-2, C-N2-3, C-N2-4, C-N2-5]
  - "Catatan harga: Saya belum menemukan nominal harga pemasangan untuk masing-masing jenis behel yang dipublikasikan secara resmi oleh Nirmala Dental." [C-N2-1]
  - "sayangnya harga pemasangan behel belum dicantumkan secara terbuka di website mereka" [C-N2-5]
- Angka Rp12.000.000 untuk behel Nirmala muncul di 7 [TIDAK-ADA-KUNCI] jawaban, yaitu 2 [TIDAK-ADA-KUNCI] jawaban ChatGPT dan 5 [TIDAK-ADA-KUNCI] Ringkasan AI Google. [kode, daftar harga: C-N2-2, C-N2-4, G-N2-1, G-N2-2, G-N2-3, G-N2-4, G-N2-5]
- ChatGPT menyebut sumber angka itu artikel Espos, dan menulis "Artikel tersebut sudah sekitar 3 tahun, sehingga bukan harga resmi terbaru." [C-N2-4]
- Artikel Espos itu bertanggal Senin, 30 Oktober 2023, dan menulis bahwa angkanya "dikutip dari laman Lifepal". Kode menemukan angka Rp12.000.000 di artikel itu. Bagian artikel yang kami simpan terpotong sebelum bagian yang mungkin menyebut Nirmala. [H-11; kode, daftar harga]
- Ringkasan AI Google menyebut sumber yang lain: "Estimasi biaya pemasangan kawat gigi (behel) di Nirmala Dental Clinic Depok tercatat mulai dari Rp12.000.000 berdasarkan data layanan Alodokter". Halaman Alodokter itu tidak termasuk halaman yang kami baca. [G-N2-4]
- Satu Ringkasan AI Google menghitung diskon pelajar 10% dari angka itu. Hasilnya potongan Rp1.200.000, sehingga estimasi harga menjadi sekitar Rp10.800.000. [G-N2-2]
- Situs Anda menulis promo "Diskon 10% untuk Pelajar & Mahasiswa", tanpa keterangan berlaku untuk behel atau tidak. [H-1]

**Penilaian kami.** Karena situs Anda tidak menulis harga behel, ChatGPT dan Ringkasan AI Google mencari angka di tempat lain dan memakai artikel lama atau direktori. Kami tidak tahu apakah Rp12.000.000 dekat dengan harga Anda yang sebenarnya. Yang pasti, angka itu bukan dari situs Anda.

**Artinya bagi klinik Anda.** Calon pasien yang sudah mencari nama Nirmala untuk behel diberi angka Rp12.000.000, bahkan dihitungkan diskonnya. Kalau harga Anda lebih rendah, calon pasien bisa mundur sebelum menghubungi klinik. Kalau harga Anda berbeda, pasien datang dengan harapan yang keliru.

### Temuan 4. Pesaing yang dikutip untuk pertanyaan cicilan, promo, dan harga menulis angka dan nama penyedia cicilan sebagai teks

**Yang kami lihat.**
- Untuk "klinik gigi behel bisa dicicil di Depok", ODAC Family Depok disebut di {{chatgpt.A2.merek:ODAC Family}} jawaban ChatGPT, dan di {{chatgpt.A2.pertama:ODAC Family}} jawaban di urutan pertama. Halaman cabangnya dikutip di {{chatgpt.A2.situs:odac-corp.com}}. [hitungan: C-A2-1 sampai C-A2-5]
- Halaman cabang ODAC Family Depok menulis "tersedia pembayaran bertahap melalui Shopee PayLater, Kredivo, CareNow, Indodana, Blibli" dan kisaran behel "Rp 5.000.000 – Rp 13.000.000". [H-12]
- Di jawaban yang sama, ChatGPT menulis Nirmala di urutan keempat dengan keterangan "Menawarkan promo cicilan." Di tabel perbandingan jawaban itu, kolom biaya behel Nirmala berisi "Konfirmasi klinik", sedangkan ODAC berisi "Rp5–13 juta". [C-A2-3]
- Untuk "klinik gigi Depok yang ada promo behel", ChatGPT mengutip halaman promo behel Natura di {{chatgpt.L1.situs:naturadental.id}} jawaban. Halaman itu menulis harga promo "Rp 1,9 Jutaan". Nirmala disebut {{chatgpt.L1.sendiri}}. [hitungan: C-L1-1 sampai C-L1-5; H-17; kode]
- Untuk pertanyaan yang sama, ChatGPT juga mengutip halaman daftar promo Klinik Suhada di {{chatgpt.L1.situs:kliniksuhada.id}} jawaban. Halaman itu gagal kami buka. [hitungan: C-L1-1, C-L1-2, C-L1-3, C-L1-5; H-19]
- Untuk "perbandingan biaya behel dan implan di Depok", ChatGPT mengutip situs ODAC di {{chatgpt.H3.situs:odac-corp.com}} jawaban. [hitungan: C-H3-1 sampai C-H3-5]
- Contoh yang melemahkan pola ini:
  - Orange Dental tidak menulis harga behel. Halaman Depok-nya menulis "Estimasi disetujui sebelum tindakan". Orange tetap disebut di {{chatgpt.A2.merek:Orange Dental}} jawaban untuk "klinik gigi behel bisa dicicil di Depok", karena halaman itu menulis cicilan "CARE NOW" dengan "bunga 0%" untuk behel. [H-13; hitungan: C-A2-1, C-A2-2, C-A2-3, C-A2-5]
  - Damessa Grand Depok City disebut di {{chatgpt.A2.merek:Damessa}} jawaban untuk pertanyaan cicilan. Halaman cabang Damessa Margonda menulis "Pembayaran dapat dicicil pada tindakan tertentu, contohnya gigi tiruan dan orthodontic.", tetapi untuk harga menulis "Anda dapat langsung chat atau hubungi kami lewat whatsapp." [hitungan: C-A2-1 sampai C-A2-5; H-14]

**Penilaian kami.** Harga bukan satu-satunya kunci. Yang sama dari klinik yang dikutip adalah keterangan yang tegas dan tertulis untuk behel, misalnya nama penyedia cicilan, bunga 0%, atau harga promo. Kalimat "promo cicilan" di halaman Anda sudah terbaca, tetapi terlalu umum untuk membuat ChatGPT menaruh Nirmala di depan.

**Artinya bagi klinik Anda.** Pasien yang mencari behel dengan cicilan atau promo di Depok diarahkan ChatGPT ke ODAC, Orange, Damessa, dan Natura. Nirmala hadir di {{chatgpt.A2.sendiri|x}} jawaban, di urutan keempat, dengan keterangan "Konfirmasi klinik".

### Temuan 5. Direktori di luar situs Anda menulis harga, asuransi, dan jam buka Nirmala yang berbeda dari situs Anda
