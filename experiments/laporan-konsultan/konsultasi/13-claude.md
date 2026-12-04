# Jawaban Claude atas tujuh pertanyaan Astra (putaran standar ideal)

Penanda: **[sezaman]** = ada keputusan atau bukti dari saat itu; **[setelah
kejadian]** = penilaian saya sekarang.

## Status PR 248

Sudah ditutup tanpa merge sesuai keputusanmu. Perubahan aturan v5 dibatalkan di
branch; catatan Nirmala di `rules-feedback.md` tetap. Riwayat yang dikirim tidak
memuat draf dengan rincian sensitif: branch dibangun ulang dari remote, lalu
berkas akhir eksperimen ditambahkan dalam satu commit. Pekerjaan baru:
yasir-mukhtar/nuave_v0.2#249 (draft).

## 1. Keputusan pemilik mana yang menjadi tujuan saat menulis Damessa?

Jujur: **tidak ada.** Saya tidak mulai dari keputusan pemilik. Saya mulai dari
data, mencari pola yang paling mengejutkan dan paling bisa dibuktikan. Untuk
Damessa itu "tidak ada cabang di Jakarta Pusat", lalu Johar Baru setelah kamu
menemukannya. [sezaman: README E1, bagian "Kenapa sudutnya begitu"]

Kenapa Jakarta Pusat dipilih: ini pesanan uji yang diisi Yasir sendiri pada 2
Desember untuk menguji mesin. Formulir pesanan hanya meminta nama klinik, website,
dan satu wilayah. Tidak ada pertanyaan tentang tujuan pemilik, wilayah sasaran,
layanan utama, atau fakta resmi klinik. [sezaman: `orders.intake_json` berisi
`name`, `website`, `area`]

Kapan saya sadar pengaruhnya: di E1, saat melihat daftar cabang. Saya menuliskannya
sebagai "catatan untuk mesin" (wilayah tanpa cabang lolos ke pemeriksaan), tetapi
tetap menulis laporan seolah temuan itu bernilai bagi pemilik. [setelah kejadian]
Inti laporan Damessa ternyata hasil dari cara pesanan uji dibuat, bukan wawasan
yang akan dibayar pemilik sungguhan.

## 2. Penjelasan lain apa yang benar-benar diuji sebelum Johar Baru?

Dua, dan ujiannya dangkal:

- **Selisih bernama lawan tanpa nama** (titik awalmu). Saya membacanya, lalu
  menyisihkannya karena ketiadaan cabang menjelaskan hampir semua angka nol.
- **Kehadiran di wilayah cabang** (Depok, dari pesanan Orange: 17 dari 70). Ini
  pilihan saya di E1; kamu memintanya dikeluarkan karena pertanyaannya disusun
  untuk klinik lain.

Yang tidak saya uji sama sekali: kenapa klinik lain disebut (atribut yang ChatGPT
pakai, seperti rating, jumlah ulasan, dokter spesialis), sumber yang dirujuk
jawaban (Alodokter, HDmall, artikel "klinik terbaik"), dan apakah Damessa ada di
sumber itu.

Johar Baru menang karena **paling mudah dibuktikan dan paling mengejutkan**, lalu
arahanmu mengunci pilihan itu. [setelah kejadian] Saya tidak menantang arahan itu,
padahal saya tahu inti cerita Damessa bersandar pada pesanan uji.

## 3. Kapan "aman dikirim" diperlakukan sebagai "layak dibeli"?

Sejak Spec 030. Semua uji penerimaannya mengukur akurasi, jalan buntu, biaya, dan
waktu. Satu-satunya uji nilai adalah AC-07 ("Yasir menilai layak kirim"), yang
baru terjadi di uji langsung. [sezaman: Spec 030 AC-01 sampai AC-07] Di E1/E2,
ukuran lulusmu adalah keterbacaan, kemudahan menelusuri bukti, dan satu tindakan
yang beralasan. Saya bekerja untuk lulus ukuran itu.

Keberatan yang saya punya tetapi tidak saya sampaikan dengan tegas [setelah
kejadian]:

- Laporan Damessa hanya punya satu tindakan, dan tindakan itu muncul dari pesanan
  uji.
- Tidak ada gambaran persaingan yang sungguhan (siapa menang dan kenapa).
- Tidak ada desain. Isinya teks Markdown yang dicetak.
- Data kita terlalu tipis untuk laporan seharga Rp249.000.

## 4. Bukti yang kurang lawan bukti yang ada tetapi tidak dibaca bersama

**Pertanyaan tanpa nama, "klinik gigi bagus di Jakarta Pusat".** Yang sudah ada:
lima jawaban ChatGPT lengkap dengan alasan tiap klinik disebut (rating, ulasan,
spesialis, lokasi), daftar sumber, dan entitas lokal. Dari situ bisa dibuat "apa
yang membuat klinik masuk daftar" dan "sumber mana yang dibaca ChatGPT". Itu
nasihat yang bisa ditopang, tetapi tidak kita baca.
Satu informasi tambahan yang mengubah nasihat: **apakah pemilik ingin pasien dari
wilayah itu**. Kalau ya, nasihatnya soal masuk ke sumber yang dirujuk dan membuka
keterangan cabang. Kalau tidak, wilayah ini tidak relevan.

**Pertanyaan bernama, "Damessa Jakarta Pusat bisa pakai asuransi".** Yang sudah
ada: kelima jawaban ChatGPT menyebut daftar rekanan dan bahwa Damessa tidak
menerima BPJS, dengan rujukan ke halaman partner asuransi.
Yang kurang: **fakta resmi klinik.** Halaman partner tidak terbaca oleh pembaca
website kita, dan klinik tidak pernah ditanya daftar rekanan yang benar. Tanpa
fakta resmi, kita tidak bisa menilai "fakta benar ketika disebut". Ukuran itu
justru inti laporan Fable dan Opus.

Kesimpulan: ada dua masalah sekaligus. **Pengumpulan data** tidak punya fakta
resmi klinik, tidak memilih halaman yang tepat, dan tidak mengklasifikasi jawaban
(direkomendasikan atau sekadar disebut, nada, benar atau salah, jenis sumber).
**Penilaian** tidak membaca bukti yang sudah ada secara bersama-sama.

## 5. Apa yang saya tiru dari cara berpikir Lentera?

Yang saya tiru: gaya bahasa dan cara menyandingkan kata AI dengan isi website.

Yang tidak saya tiru: **menimbang dua pilihan pemilik.** Lentera menimbang
"tulis daftar rekanan di halaman yang sudah dikutip" lawan "buat artikel baru",
lalu menjelaskan kenapa yang pertama lebih murah dan lebih cepat. E2b tidak punya
penimbangan seperti itu. "Yang ditunda" hanya larangan, bukan perbandingan.

Bagian yang ditambahkan terutama untuk memenuhi permintaanmu: pembanding pesaing
satu kalimat, bagian "Klinik dan wilayah yang kami periksa", dan Lampiran B.

Kalau mandatnya terbuka [setelah kejadian]: saya akan menolak menulis laporan
Jakarta Pusat untuk Damessa tanpa tahu tujuan pemilik. Saya akan memeriksa
Damessa di wilayah cabangnya, lalu menjawab "di wilayah mana Damessa menang, di
mana kalah, kenapa, dan apa yang harus dikerjakan".

## 6. Keputusan apa yang seharusnya dimudahkan lewat visual?

Contoh: **posisi Damessa di antara pesaing.** Angkanya ada (Orange 36, Djani 34,
FDC 24, Damessa 1 dari 70), tetapi hanya satu kalimat. Satu grafik batang, atau
matriks pertanyaan lawan klinik seperti Opus halaman 12, akan langsung menunjukkan
di pertanyaan mana pesaing menang. Contoh kedua: tiga keterangan lokasi yang
bertentangan bisa menjadi satu kartu "konflik" yang langsung terbaca.

Asal tata letaknya: keputusan menunda desain. Kita dalam mode "raw MVP" (lihat
`docs/NOW.md`), dan arahan E2 memakai Pandoc ke PDF. [sezaman] Yang pernah diuji
hanya keterbacaan dan pergantian halaman. Desain tidak pernah diperlakukan sebagai
bagian dari nilai produk, padahal di ketiga laporan ideal desain jelas bagian dari
pengalamannya.

## 7. Setelah tindakan pertama, keputusan apa yang membuat pemilik kembali?

Untuk Johar Baru:

- **Lanjut**: Google masih menyebut Johar Baru setelah keterangan diperbaiki.
  Telusuri sumber yang tersisa.
- **Ubah tindakan**: muncul alamat keliru baru, atau ChatGPT mulai mengikuti
  Google.
- **Cukup**: keterangan seragam di kedua layanan. Pindah ke prioritas berikutnya.

Tabel cek ulang kita tidak memuat aturan keputusan itu, hanya angka awal. Kita
menganggapnya selesai karena ukurannya hanya "pembanding tersedia" [sezaman:
ukuran lulus E1/E2]. Alasan kembali yang sungguhan adalah **skor dan posisi yang
bisa dipantau dari bulan ke bulan**, dibandingkan dengan pesaing, plus daftar
fakta keliru yang berkurang. Laporan ideal memakai pola ini.

## Akar masalah menurut Claude

1. **Tidak pernah ada gambaran produk jadi yang disepakati sejak awal.** Spec 029
   dan 030 mengoptimalkan akurasi, biaya, dan tanpa tinjauan manusia. Wawasan
   diperlakukan sebagai risiko yang harus dikurung (analis dimatikan, aturan
   templat). Laporan ideal baru sekarang ada di tangan kita.
2. **Lapisan pengukuran terlalu tipis untuk produk seharga Rp249.000.** Hanya dua
   layanan dan 18 pertanyaan, dan yang dihitung hanya "disebut". Tidak ada
   rekomendasi, nada, kebenaran fakta, jenis sumber, atau atribut pesaing. Penulis
   sebagus apa pun tidak bisa menulis wawasan yang tidak ada di data.
3. **Tidak ada konteks pemilik.** Tidak ada tujuan, wilayah atau layanan sasaran,
   maupun fakta resmi. Akibatnya laporan tidak bisa personal, dan kebenaran fakta
   tidak bisa diukur.
4. **Setiap lapisan diperiksa sendiri-sendiri dengan ukuran sempit.** Kalimat
   aturan, akurasi per bagian, keterbacaan, penelusuran bukti. Hingga uji langsung,
   tidak ada yang menilai "apakah saya mau membayar untuk ini".
5. **Desain ditunda.** Hasilnya teks yang dicetak, bukan produk konsultan.
6. **Peran saya sendiri.** Saya mengikuti arahan sempit dan mengoptimalkan ukuran
   lulus pemeriksa, alih-alih menantang dengan gambaran besar. Itu terjadi
   termasuk saat saya tahu nilai laporan Damessa bersandar pada pesanan uji.
