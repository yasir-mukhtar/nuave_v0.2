**Arah mengubah laporan dari "buku" menjadi "deck" adalah langkah produk yang tepat untuk memangkas kalimat bertele-tele, tetapi target "nol suntingan manusia" hanya realistis jika model AI dilarang menulis naskah bebas dan diganti menjadi pengisi kartu JSON terstruktur yang setiap angka serta kutipannya diverifikasi paksa oleh kode.**

### 1. Apakah format deck membuat "nol suntingan manusia" realistis?

Jawabannya **ya untuk masalah bahasa, tetapi tidak otomatis untuk ketajaman dan kebenaran isi**. Kita harus memisahkan penyakit yang sembuh karena ganti format dari penyakit yang tetap tinggal:

- **Yang hilang berkat format deck (sekitar 80 persen keluhan bahasa Anda).** Prosa panjang, pengulangan angka antarbab, dan kalimat jembatan kaku di awal tiap bagian langsung lenyap karena perpindahan kartu sudah menjadi pemisah visual. Ruang bagi model untuk menulis gaya terjemahan juga menyempit drastis saat setiap kartu dibatasi pada satu judul simpulan dan beberapa butir pendek. Waktu baca pemilik klinik pun turun dari setengah jam menjadi sekitar lima menit, selaras dengan janji produk di [PRODUCT.md](docs/PRODUCT.md#L69-L70).
- **Yang sama sekali tidak hilang hanya dengan ganti format.** Pipa bahan yang memotong halaman bukti di 5.000 karakter ([prompts.ts](scripts/poc-klinik/prompts.ts#L9)), hanya memberi 240 karakter pembuka jawaban ([case-pack.ts](scripts/poc-klinik/case-pack.ts#L584)), dan membuang jam buka profil Google ([case-pack.ts](scripts/poc-klinik/case-pack.ts#L541-L558)) akan tetap menghasilkan sepuluh kartu yang rapi tetapi dangkal dan keliru membaca posisi klinik.
- **Salah fakta tanpa editor justru jauh lebih berbahaya di dalam deck.** Di laporan sepuluh ribu kata, satu klaim meleset sering tenggelam di antara ratusan fakta benar. Di deck sepuluh kartu, setiap kalimat berdiri di bawah lampu sorot. Satu salah baca tabel tarif atau satu klaim keliru bahwa nama klinik tidak tercantum di artikel berita langsung merusak sepuluh persen isi produk dan meruntuhkan kepercayaan pembeli dalam hitungan detik.

### 2. Empat pengaman minimal agar "nol suntingan" aman

Tanpa editor manusia, kode harus mengambil alih peran penjaga gerbang dengan empat aturan minimal:

1. **Keluaran JSON terkunci per kartu yang dirender kode.** Model tidak pernah menulis Markdown utuh. Kode yang mencetak kotak cara kerja, empat tabel fakta, judul kartu, dan lampiran. Model hanya mengisi kolom JSON pendek per kartu (`simpulan`, `id_bukti`, `kutipan_persis`, `arti_bisnis`, `tindakan`).
2. **Wajib tunjuk ID bukti dan lulus cek kode keras.** Setiap kutipan dicocokkan huruf demi huruf oleh kode ke gudang bukti pada `id_bukti` yang ditunjuk, dan seluruh kalimat kartu diperiksa oleh [cek-fakta.ts](src/lib/clinic-report/cek-fakta.ts).
3. **Saringan otomatis gaya bahasa.** Sebelum kartu diterima, kode menolak kalimat yang terlalu panjang, titik dua di tengah kalimat, catatan dapur internal, serta daftar kata terjemahan (memakai aturan mekanis seperti di [periksa_teks.py](.agents/skills/bahasa-indonesia-luwes/scripts/periksa_teks.py)). Kartu yang melanggar hanya boleh diulang otomatis satu kali.
4. **Aturan "kalau ragu atau gagal cek, buang kartunya".** Model dilarang menyimpulkan sesuatu "tidak ada di sumber" bila sumber itu terpotong atau gagal dibuka. Bila satu kartu temuan tetap gagal verifikasi kutipan atau angka sesudah satu kali ulang, kode membuang kartu tersebut sehingga pelanggan menerima sembilan kartu yang seratus persen sahih, bukan sepuluh kartu dengan satu kebohongan.

### 3. Bentuk deck konkret untuk klinik gigi Indonesia (10 kartu, total maksimal 1.400 kata)

| Kartu | Isi tiap kartu | Batas kata |
|---|---|---:|
| **1. Ringkasan posisi dan keputusan** | Satu kalimat simpulan utama, tiga skor kemunculan dari kode, dan jawaban langsung atas keputusan yang ditanyakan pemilik klinik di formulir pesanan | 120 kata |
| **2. Cara kerja dan potret jawaban AI** | Lima butir tetap metode pengujian buatan kode ditambah satu kotak kutipan utuh jawaban AI pada layanan utama klinik | 140 kata |
| **3. Peta hasil per pertanyaan** | Tabel kode seluruh pertanyaan ditambah dua butir penjelasan konteks, yaitu di mana klinik benar-benar direkomendasikan lawan sekadar masuk baris tabel tarif | 110 kata (di luar tabel) |
| **4. Temuan 1, celah layanan utama** | Satu judul simpulan aktif, dua butir bukti ber-ID tentang mengapa layanan prioritas klinik kalah dipilih, dan satu kalimat dampak bisnis | 130 kata |
| **5. Temuan 2, informasi luar yang dipakai AI** | Sumber pihak ketiga yang dipakai AI saat halaman klinik belum memuat angka resmi, serta bagaimana klinik disandingkan dengan fasilitas lain | 130 kata |
| **6. Temuan 3, selisih data milik sendiri** | Perbedaan informasi antara situs resmi dan Profil Bisnis Google milik klinik sendiri yang memicu keraguan di jawaban AI (dilewati otomatis bila data sudah selaras) | 120 kata |
| **7. Peta pesaing dan alasan mereka dipilih** | Tabel pesaing serta profil Google dari kode, diikuti bedah dua halaman pesaing pemenang (pola penulisan kisaran biaya, catatan pemeriksaan medis, dan cara bayar) | 150 kata (di luar tabel) |
| **8. Klaim AI lawan fakta klinik Anda** | Tabel ringkas lima sampai tujuh baris yang mencocokkan klaim AI dengan isi situs atau profil klinik (`Cocok`, `Bertentangan`, atau `Sumber luar`) | 140 kata |
| **9. Tiga prioritas perbaikan** | `Prioritas 1` sampai `3`, masing-masing memuat apa yang diubah (beserta contoh kalimat siap pakai), alasan urutan berdasarkan kendali klinik, dan cara memeriksa hasil | 200 kata |
| **10. Yang ditunda dulu dan jadwal cek ulang** | Tiga langkah buang biaya atau waktu yang belum perlu dikerjakan sekarang, ditambah tabel lima pertanyaan kunci untuk cek ulang empat sampai enam minggu lagi | 150 kata |

### 4. Perubahan atas urutan langkah di [78-carbon-langkah-lanjut.md](experiments/laporan-konsultan/audit-independen/78-carbon-langkah-lanjut.md)

1. **Perbaikan bahan di `case-pack.ts` tetap wajib dikerjakan pertama (USD 0).** Keempat perbaikan bahan (cuplikan baris penyebutan dan tarif pada jawaban AI, profil Google utuh beserta peta alamat situs, halaman tidak dipotong buta di 5.000 karakter dengan kuota 12 bukti, serta sambungan halaman ramban) tetap harus lulus cek lokal gratis sebelum memanggil model.
2. **Rantai model menyusut dari 3 panggilan menjadi 2 panggilan Opus saja (tanpa GLM dan tanpa contoh emas panjang).** Karena keluaran Langkah 2 langsung berupa JSON sepuluh kartu pendek yang dirakit kode, kita tidak lagi membutuhkan penulis prosa Langkah 3 maupun naskah contoh emas 35 KB. Satu sumber gaya terjemahan langsung hilang, dan biaya uji turun ke **sekitar USD 0,40 sampai USD 0,50 per klinik** (ketiga klinik uji muat di sisa saldo USD 1,87).
3. **Kriteria lulus dan batas berhenti keras.** Laporan dinyatakan lulus hanya bila lulus seratus persen cek kutipan, `cekFakta`, dan saringan bahasa otomatis, memuat minimal **3 dari 4 temuan kunci**, serta Anda menjawab **"Ya, berani kirim sekarang dengan mengubah nol huruf"**. Batasi maksimal **dua putaran uji berbayar** pada klinik acuan (total sekitar USD 0,90). Bila sesudah dua putaran Anda masih ingin menyunting satu kalimat pun, berhenti keras dan jangan memoles skema lagi, artinya produk tanpa editor saat ini harus dibatasi pada kartu data dan tabel faktual kode tanpa narasi konsultasi terbuka.

### 5. Bentuk berkas keluaran serta dampak ke website dan penjualan

Keluaran tetap berupa **Markdown satu halaman yang dirender menjadi HTML dan PDF** (ditambah lampiran bukti terpisah), **bukan** berkas presentasi `.pptx`. Setiap kartu hanyalah satu blok visual yang nyaman digulir di layar ponsel maupun dicetak per bagian. Dampaknya ke kode tampilan website ([ClinicReportV2.tsx](src/app/r/ClinicReportV2.tsx#L21-L40)) sangat kecil karena halaman itu sudah membaca Markdown biasa dan hanya butuh perapian kotak kartu. Dari sisi penjualan, sepuluh kartu tajam plus lampiran bukti penuh justru lebih terasa seperti ringkasan eksekutif konsultan yang mudah diteruskan pemilik klinik ke timnya, dengan catatan contoh laporan di halaman penawaran nanti perlu ikut disesuaikan agar pembeli sejak awal mengharapkan kartu aksi yang padat, bukan buku panjang.
