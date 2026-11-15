# Acuan bahasa laporan

> Status: **acuan percobaan**, disetujui pendiri pada 14 November 2026
> ([keputusan](../../../DECISION_LOG.md#2026-11-14--report-language-reference-and-writer-experiments)).
> Belum dipakai penulis laporan di produk. Penulis produk masih mengikuti
> [`WRITING_GUIDE.md`](../WRITING_GUIDE.md) sampai ada spec yang menggantinya.

Folder ini menyimpan hasil dua percobaan penulisan laporan untuk dua jaringan
klinik gigi di Jakarta (14 November 2026). Pendiri membaca hasil beberapa model tanpa
tahu penulisnya, lalu memilih yang bahasanya paling mudah dipahami sekali
baca. Pilihan itu dan catatannya menjadi acuan di sini.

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
- Daftar pembanding diberi kalimat pengantar sendiri, misalnya "Pembanding
  yang kami baca:", lalu satu butir untuk tiap klinik.
- "Cara memeriksa" ditulis sebagai butir, satu pemeriksaan per butir.
- Di tabel pencarian Google, asal daerah ditulis dalam tanda kurung, misalnya
  "lentera dental (dari Jakarta)".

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

### Versi 3 instruksi penulis (15 November 2026)

Uji berikutnya menunjukkan angka hampir selalu benar. Kesalahan lahir di
kalimat yang merangkum dan menilai. Penulis menulis "AI" padahal hasilnya
hanya dari ChatGPT, menukar satuan "jawaban" dengan "pertanyaan", menguatkan
kata penilaian, menambah sebab atau perbandingan sendiri, dan memindahkan
kutipan ke pertanyaan atau sumber yang salah. Pembagian kerjanya kini tegas.
Penulis merangkai, analis menyimpulkan. Lembar temuan v2 memuat penilaian dan
kalimat ringkasan yang boleh dipakai untuk tiap temuan. Versi 3 meminta
penulis memakai kalimat itu, menyebut sumbernya, mempertahankan satuan dan
kata penilaian, dan memindahkan kutipan bersama asalnya (aturan 16 sampai 20).
Uji sesudahnya menunjukkan sebagian besar kesalahan yang tersisa adalah kalimat
penilaian yang ditiru dari contoh emas. Karena itu contoh emas disunting agar
juga mengikuti aturan 16 sampai 20, dan aturan 21 dan 22 melarang penulis
menyebut dokumen kerja kepada pembaca dan memindahkan penilaian dari contoh
emas.
