# Acuan bahasa laporan

> Status: **acuan percobaan**, disetujui pendiri pada 14 November 2026
> ([keputusan](../../../DECISION_LOG.md#2026-11-14--report-language-reference-and-writer-experiments)).
> Belum dipakai penulis laporan di produk. Penulis produk masih mengikuti
> [`WRITING_GUIDE.md`](../WRITING_GUIDE.md) sampai ada spec yang menggantinya.

Folder ini menyimpan hasil dua percobaan penulisan laporan untuk dua jaringan
klinik gigi di Jakarta (14 November 2026). Pendiri membaca hasil beberapa model tanpa
tahu penulisnya, lalu memilih yang bahasanya paling mudah dipahami sekali
baca. Pilihan itu dan catatannya menjadi acuan di sini.

## Aturan menulis yang berlaku

Sejak 4 Desember 2026, semua aturan menulis laporan klinik ada di skill
[`laporan-klinik`](../../../../.agents/skills/laporan-klinik/SKILL.md), dalam
berkas `aturan-tulis.md`. Berkas itu juga dikirim apa adanya kepada model
penulis. Aturan di bawah tetap berlaku dan sudah tercakup di sana.

## Isi folder

- [`contoh-emas.md`](./contoh-emas.md). Satu laporan utuh dengan nama yang
  disamarkan. Penulis meniru cara menyusun paragraf, kalimat, kata, dan
  tabelnya. Fakta di dalamnya tidak boleh dipakai.
- [`instruksi-penulis.md`](./instruksi-penulis.md). Instruksi untuk model yang
  menulis laporan dari lembar temuan.
- Berkas ini. Aturan editorial dan catatan hasil percobaan.

## Ukuran yang dipakai

Pembaca paham sekali baca, tanpa mengulang kalimat. Tulisan terasa seperti
penjelasan orang Indonesia kepada pemilik usaha, bukan terjemahan dari bahasa
Inggris.

## Aturan editorial dari pendiri

### Kata

Pakai kata yang dipakai pemilik klinik sehari-hari.

| Jangan                                       | Pakai                                           |
| -------------------------------------------- | ----------------------------------------------- |
| nilai (untuk bintang di Google)              | rating                                          |
| perayap                                      | bot, atau robot Google                          |
| pasar layanan kesehatan                      | marketplace kesehatan                           |
| takarir                                      | caption                                         |
| peramban                                     | browser                                         |
| kelompok niat                                | kategori berdasarkan intensinya                 |
| tanya ke-1                                   | kali pertama ditanya                            |
| seberapa penuh pekerjaan itu di kendali Anda | seberapa banyak yang ada di tangan Anda sendiri |

Hindari kiasan yang membuat pembaca berhenti, seperti "punya jalan yang lebih
lapang" atau "memberi uji balik".

### Kalimat dan paragraf

- Kalimat pembuka bagian ditulis utuh. "Ada sembilan temuan.", bukan
  "Sembilan temuan."
- Sebelum membahas masalah teknis, jelaskan dulu konsepnya dalam satu atau
  dua kalimat sederhana. Contohnya, jelaskan apa itu JavaScript sebelum
  menyebut halaman yang kosong tanpa JavaScript.
- **Istilah dijelaskan saat pertama kali muncul, bukan di bagian
  belakang** (pendiri, 26 November 2026). Tidak semua pemilik klinik akrab
  dengan dunia digital. Daftarnya ada di "Istilah yang perlu dijelaskan" di
  bawah.
- **Jangan memakai titik dua di dalam kalimat** (pendiri, 26 November 2026),
  walaupun penggunaannya benar, karena terasa kurang natural bagi
  kebanyakan orang. Pecah menjadi dua kalimat, atau pakai "yaitu", "seperti",
  atau "antara lain". Tulis "Masalahnya ada di bentuk informasi Anda, yaitu
  ...", bukan "Masalahnya ada di bentuk informasi Anda: ...". Titik dua
  **boleh** dipakai untuk mengantar daftar butir, juga di teks yang dikutip
  persis dan label di dalam tabel.
- Daftar pembanding diberi kalimat pengantar sendiri, misalnya "Pembanding
  yang kami baca:", lalu satu butir untuk tiap klinik.
- **Gaya yang disukai pendiri dari contoh emas** (26 November 2026).
  - Poin disampaikan satu per satu lewat kalimat pendek.
  - Kalimat disambung dengan kata sambung yang pas, seperti "karena",
    "sehingga", "tetapi", "padahal", "artinya", "pertama", dan "kedua".
  - Hasilnya enak dibaca dan mengalir.

  Laporan boleh sekitar separuh panjang contoh emas, asal rasa itu tetap
  ada.
- "Cara memeriksa" ditulis sebagai butir, satu pemeriksaan per butir.
- Di tabel pencarian Google, asal daerah ditulis dalam tanda kurung, misalnya
  "lentera dental (dari Jakarta)".

### Istilah yang perlu dijelaskan

Daftar ini disusun dari laporan percobaan 26 November 2026. Setiap istilah
dijelaskan dalam satu kalimat sederhana saat pertama kali muncul.

| Istilah                                         | Contoh penjelasan singkat                                                                                                        |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| bot                                             | Program yang membaca halaman internet secara otomatis. ChatGPT dan Google memakai bot untuk mengumpulkan bahan jawabannya.       |
| ringkasan AI Google (Google AI Overview)        | Kotak jawaban yang ditulis AI di bagian paling atas hasil pencarian Google.                                                      |
| dikutip, sumber                                 | Saat menjawab, ChatGPT menampilkan tautan ke situs yang dibacanya. Situs itulah yang kami sebut sumber yang dikutip.             |
| pertanyaan yang menyebut nama / tanpa nama      | Hindari "pertanyaan bernama". Jelaskan bahwa pasien baru biasanya bertanya tanpa menyebut nama klinik.                           |
| jawaban dan halaman sebagai satuan              | Jelaskan sejak awal bahwa tiap pertanyaan diajukan beberapa kali karena jawaban AI bisa berubah, jadi yang dihitung jawabannya.  |
| profil Google (Google Business Profile)         | Profil klinik yang muncul di Google Maps, berisi alamat, jam buka, rating, dan ulasan.                                           |
| peta di hasil Google                            | Daftar klinik bersama peta yang muncul di hasil pencarian Google.                                                                |
| JavaScript                                      | Kode yang membuat halaman tampil interaktif. Bot sering membaca halaman sebelum kode itu berjalan.                               |
| data terstruktur, jenis "Dentist"               | Penanda rapi di dalam kode halaman yang memberi tahu bot "ini alamat klinik, ini jam bukanya".                                    |
| peta situs (sitemap)                            | Daftar semua halaman situs yang disiapkan untuk dibaca bot.                                                                      |
| 404                                             | Halaman yang alamatnya ada, tetapi isinya tidak ditemukan.                                                                       |
| alamat halaman seperti /asuransi/               | Di badan laporan tulis "halaman Asuransi di situs Anda". Alamat lengkapnya cukup di lampiran untuk tim situs.                     |
| direktori                                       | Situs yang mendaftar banyak bisnis sekaligus, seperti buku telepon online.                                                       |
| marketplace kesehatan                           | Situs tempat pasien membandingkan dan membeli paket perawatan dari banyak klinik.                                                |

Kata yang sudah lazim bagi pemilik klinik tidak perlu dijelaskan, misalnya
rating, ulasan, caption, cashless, paylater, scaling, dan behel. Untuk
"tautan", pakai "link" bila lebih wajar dalam kalimatnya.

### Isi yang wajib ada

- **Judul menyebut kota** bila pelanggan menentukan lokasi auditnya, seperti
  "Orang Jakarta sudah mencari nama ..., tetapi ChatGPT belum
  merekomendasikannya".
- **Paragraf "Klinik yang kami periksa".** Nama yang dipakai di situs, badan
  usahanya bila tercantum, jumlah cabang, dan cabang yang diaudit. Pembaca
  harus merasa Nuave paham bisnisnya.
- **Tabel hasil per pertanyaan untuk ChatGPT dan Google AI Overview.** Audit
  menjanjikan dua sumber, jadi keduanya tampil sebagai tabel, bukan hanya
  paragraf.
- **Tabel untuk apa pun yang perlu dipindai,** seperti angka yang tidak
  konsisten di situs klinik.

### Larangan

- Jangan menyebut alat dapur Nuave, seperti nama penyedia data, pembaca
  halaman, atau model yang dipakai. Tulis apa yang dilakukan, misalnya
  "ChatGPT ditanya dari Indonesia".
- Jangan memakai kata "analis" untuk Nuave. Pakai "kami".

## Yang dipelajari dari percobaan

| Penulis                          | Bahasa menurut pendiri            | Kesetiaan pada lembar temuan                   | Biaya menulis | Lama             |
| -------------------------------- | --------------------------------- | ---------------------------------------------- | ------------- | ---------------- |
| GLM 5.3 Flash, effort medium     | Paling disukai di dua percobaan   | 1 angka salah, 1 kutipan berubah, 1 pembulatan | USD 0,002     | 4 menit 24 detik |
| Claude Sonnet 5.5, effort medium | Kedua, beberapa bagian lebih baik | Tidak ada angka yang meleset                   | USD 0,32      | 1 menit 25 detik |

Pendiri juga mencoba GPT 6 Astra dan Claude Opus untuk menyunting bahasa.
Keduanya dinilai di bawah GLM.

Angka yang salah itu lahir ketika penulis menjumlahkan sendiri hasil per
kategori. Lembar temuan tidak memuat tabel itu. Pemeriksa meloloskannya karena
hanya mengecek apakah tiap angka ada di lembar temuan. Dari sini lahir tiga
pagar, yang semuanya masih harus dibangun:

1. **Penulis tidak menghitung.** Setiap tabel dan angka gabungan sudah jadi
   di lembar temuan.
2. **Pemeriksa mencocokkan pasangan.** "X dari Y" dicocokkan bersama
   labelnya, dan kutipan harus sama persis. Bagian yang gagal ditulis ulang.
3. **Penulis cadangan.** Sonnet 5.5 dipakai bila GLM tetap meleset.

Yang belum diuji: klinik satu lokasi, hasil pada hari yang berbeda, dan
biaya pekerjaan analis, yang di kedua percobaan dikerjakan sesi Claude Code
dan tidak terukur.
