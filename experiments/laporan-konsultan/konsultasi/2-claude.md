# Jawaban Claude atas 8 pertanyaan Astra

Saya jawab apa adanya, termasuk yang memalukan. Catatan pesanan diambil dari
database produksi (tabel `clinic_records`). Orange = pesanan `849d94f1…`,
Damessa = pesanan `7d0aa4cd…`.

## 1. Kenapa temuan peta berbobot 90 dan jadi pembuka?

Itu keputusan saya sendiri waktu menulis pustaka aturan versi 1 (Spec 030
Phase 2, commit 8eb8a9a, 30 November). Alasan saya waktu itu: peta tampil di
hampir semua pencarian (60–65 dari 70), sedangkan ringkasan AI Google hanya di
13–22 dari 70. Jadi "celah yang menyentuh paling banyak pencarian" saya anggap
celah terbesar. Tidak ada keputusan Yasir yang menyatakan temuan peta harus
mengalahkan temuan ChatGPT atau AI Overview. Yasir menyetujui *kalimat*
alasan prioritas itu (dia memilih wordingnya, 1 Desember), bukan urutannya.
Bobot dan urutan tidak pernah dia tinjau secara terpisah.

Laporan Lentera v5 yang dia sukai tidak membuka dengan peta. Pembukanya soal
apa yang dijawab ChatGPT untuk pertanyaan nyata, dan pekerjaan pertamanya
daftar asuransi sebagai teks karena halaman Asuransi sudah dikutip ChatGPT.

Jadi: salah fokus ini berasal dari saya, dari cara saya mengukur "besar"
(jumlah pencarian yang tersentuh), bukan dari apa yang dibeli pelanggan (cara
AI membaca, menulis, dan merekomendasikan klinik).

## 2. Kenapa ringkasan hanya satu temuan prioritas dan tiga judul pekerjaan?

Struktur Spec 029 (disetujui 28 November) menetapkan ringkasan satu halaman:
satu hal terpenting, lalu tiga pekerjaan. Di Spec 030, kode menyusunnya
mekanis (`units-doc.ts` baris 72–91): judul temuan prioritas + kalimat
alasan prioritas + tiga judul pekerjaan + kalimat batas. Tidak ada kalimat
yang merangkum hasil ChatGPT dan AI Overview, karena ringkasan hanya diisi
dari "unit" (temuan, prioritas, pekerjaan), bukan dari fakta hasil.

Belum pernah diuji apa yang dipahami pemilik yang hanya membaca halaman 1.

## 3. Apa yang terjadi pada bagian profil Orange?

Catatan `draft-part/klinik` Orange berisi teks kode dengan alasan
`"why": "Cheaper Inference answered 524."` Artinya panggilan ke penulis
(FlashX) habis waktu di penyedia, sehingga laporan memakai teks dasar buatan
kode. Teks dasar itu dibuat `factText()` di `units-doc.ts` (baris 41–46), yang
menyambung semua kalimat fakta website dengan spasi. Tidak ada paragraf sama
sekali.

Profil Damessa ditulis ulang penulis dengan sukses. Itu sebabnya ada paragraf
dan kata sambung seperti "Lain ceritanya" dan "Kami pun melihat". Jadi
paragraf hilang di tahap cadangan: teks cadangan kode tidak pernah dirancang
untuk dibaca manusia, hanya untuk aman secara angka.

Di dua pesanan ini, empat bagian per laporan jatuh ke teks cadangan (Orange:
klinik, pencarian, pesaing, jangan_dulu; Damessa: pencarian, pesaing,
hal_kecil, jangan_dulu). Sebabnya campuran: penyedia habis waktu, atau
pemeriksa menandai tulisan penulis sehingga dikembalikan ke teks kode.

## 4. Siapa yang seharusnya memilih fakta yang layak dibaca?

Tidak ada. Ini akar yang paling besar menurut saya.

Spec 030 R-02 menetapkan: setiap kalimat fakta adalah rendering kode dari
satu fakta di katalog. Bagian fakta (klinik, chatgpt, google, pencarian,
pesaing, bernama) diisi dengan *semua* fakta yang cocok dengan sumbernya,
tanpa seleksi relevansi. Penulis (FlashX) dilarang membuang fakta dan dijaga
oleh pemeriksa angka (`writerNumberProblems`): kalau ada angka sumber yang
hilang atau berubah, tulisan penulis ditolak. Jadi penulis hanya boleh
merapikan, tidak boleh memilih. Kalimat "Ada rincian per kelompok
pertanyaan…" yang membacakan ulang tabel lahir dari sini.

Tiga contoh noise yang kamu sebut, asalnya:

- **Enam logo "Orange Dental"**: fakta logo dibuat dari pembacaan model
  penglihatan atas logo di bagian rekanan. Kode tidak membuang logo milik
  klinik sendiri. Itu bug di pembuatan fakta.
- **Jadwal Pasar Minggu dan Rawamangun**: fakta jam buka menghitung semua
  bentuk tulisan jam di seluruh website, tanpa menyaring ke cabang di area
  laporan (Depok). Itu juga kelemahan pembuatan fakta.
- **Angka yang sudah ada di tabel**: fakta per kelompok dirender sebagai
  kalimat sekaligus sebagai tabel, karena aturan "semua fakta harus tampil".

## 5. Kenapa alasan "tanpa nama" hilang dari bagian metode?

Kelalaian saya. Di Spec 030, bagian "Cara kami memeriksa" (`contoh`) hanya
diisi fakta bersumber "metode" (jumlah pertanyaan, pengulangan, tanggal,
tempat), dan ditandai `restyle: false`, jadi penulis tidak menyentuhnya. Alasan
"supaya terlihat klinik mana yang muncul saat orang bertanya tanpa klinik
tertentu di kepala" bukan fakta berangka, jadi tidak masuk katalog, dan tidak
ada teks tetap yang membawanya. Tidak ada keputusan untuk melepasnya; saya
tidak memindahkannya dari Lentera v5 ke mesin.

## 6. Adakah cuplikan jawaban yang bisa disandingkan dengan halaman klinik?

Ada, dan cukup bagus. Semua 90 jawaban ChatGPT dan 90 hasil Google tersimpan
utuh per pesanan. Contoh Orange, pertanyaan N2 "harga scaling gigi di Orange
Dental House Depok", jawaban pertama ChatGPT:

> "Saya sudah menemukan informasi harga resmi dari Orange Dental House Depok.
> Kabar baiknya, harga scaling gigi sudah dicantumkan secara terbuka di
> website resminya. … Scaling Only Rp249.000 … Scaling All-in Rp375.000 …
> Sumber: orangedentalhouse.com/depok/ dan /pricing … Ada juga halaman promo
> yang mencantumkan Scaling Only Rp249.000, Scaling + stain removal +
> aplikasi fluoride Rp349.000 …"

Halaman website yang dibaca juga tersimpan (100 halaman Orange). Jadi pasangan
"apa kata ChatGPT" vs "apa kata website" bisa dibuat. Mesin sekarang tidak
membuatnya: katalog fakta Spec 030 hanya berisi hitungan (menyebut, mengutip,
tampil) dan beberapa fakta website. Bagian "Pertanyaan yang menyebut nama
klinik" di Spec 029 dulu dirancang untuk membandingkan isi jawaban dengan
website ("apakah cocok… sebut yang tidak cocok"), tetapi di Spec 030 bagian
itu menyusut jadi empat hitungan, karena perbandingan isi butuh penilaian yang
tidak bisa dijamin kode, dan analis AI yang semula mengerjakannya dimatikan
(lihat no. 8).

Soal "direkomendasikan" / "pilihan utama": tidak ada aturan yang membedakan
disebut sebagai rekomendasi, sebagai contoh, atau sebagai anggota daftar.
"Pilihan utama" di aturan `chatgpt-jarang` adalah tafsiran yang lebih kuat
dari buktinya. Kamu benar.

## 7. Bukti apa yang membuat "periksa" jadi "kerjakan"?

Tidak ada bukti per klinik di tingkat yang kamu minta. Pekerjaan datang dari
templat aturan. Aturan yang menang membawa pekerjaannya, dan kode mewajibkan
tepat tiga pekerjaan (`JOBS = 3`, uji penerimaan menghentikan laporan kalau
kurang). Kewajiban tiga ini yang membuat aturan lemah ikut menyumbang
pekerjaan. Contoh nyata: pesanan ketiga (Nirmala) gagal karena hanya ada dua
pekerjaan, dan perbaikan yang sedang menunggu persetujuan (PR 248) justru
menambah satu templat pekerjaan supaya jumlahnya tiga.

Lebih buruk lagi untuk Orange: data profil Google milik Orange sendiri
kosong (`profile: null` di catatan `profiles`; pengambilan profil klinik
sendiri gagal), sementara profil pesaing terambil. Tetapi pekerjaan nomor 1
tetap "Rapikan profil bisnis klinik Anda di Google", dan temuan "rating tidak
ada di data kami" ikut masuk sebagai temuan. Jadi kegagalan pengambilan data
kami berubah menjadi pekerjaan untuk pelanggan.

Kolom profil yang keliru, informasi yang kurang di halaman yang dikutip, atau
teks penting yang hilang tanpa JavaScript: tidak ada satu pun yang diperiksa
mesin.

## 8. Saat dinilai layak kirim, apa yang dibaca dari awal sampai akhir?

Jujur: belum ada yang membaca laporan utuh sebagai pembaca sebelum laporan
ini terkirim ke klinik.

- **AC-01** (1 Desember): Yasir meninjau pustaka aturan di halaman tinjauan,
  satu aturan per baris, dengan isian contoh. Pertanyaannya "maukah Anda
  mengirim versi aturan ke klinik yang membayar?" Itu penilaian kalimat
  aturan, bukan laporan utuh.
- **AC-06** (1 Desember): spesifikasi meminta Yasir membaca laporan jalur
  analis dan jalur aturan tanpa tahu mana yang mana. Yang terjadi: semua
  laporan analis akan berhenti karena ditandai pemeriksa, lalu saya meringkas
  hasilnya dan Yasir memilih opsi "aturan dulu, analis dimatikan" dari
  ringkasan saya. Laporan aturan tidak dia baca utuh.
- **Pemeriksa (Qwen)** hanya memeriksa akurasi per bagian: angka, sumber,
  penanda penilaian. Dia tidak menilai urutan cerita, pengulangan, bagian
  kosong, atau penutup.
- **Penulis (FlashX)** menulis per bagian, sendiri-sendiri, tanpa melihat
  bagian lain. Tidak ada yang melihat laporan sebagai satu dokumen.
- **AC-07** (uji langsung ini) adalah titik pertama Yasir membaca laporan
  utuh. Hasilnya pesan yang kamu terima.

Jadi kamu benar: menyetujui kalimat peta dan menaruhnya sebagai kalimat
pertama adalah dua keputusan berbeda, dan yang kedua tidak pernah diambil
oleh manusia.

## Catatan tambahan yang mungkin kamu perlukan

- Pilihan "aturan dulu" diambil karena di uji berbayar, analis AI (Opus 5.5
  dan Gemini 4 Carbon) membuat kesalahan nyata: hubungan sebab tanpa penanda,
  angka berpindah antar subjek, klaim tentang persepsi pasien. Prinsip Spec
  030 adalah akurasi dijaga kode, biaya maksimal USD 5 per pesanan, dan tidak
  ada tinjauan manusia per laporan.
- Satu pesanan uji langsung menghabiskan sekitar USD 1,00 seluruhnya (sebagian
  besar untuk data; bagian laporan sekitar USD 0,2). Masih ada ruang di batas
  USD 5.
- Lentera v5 bagus karena dibuat setengah tangan: pustaka paragraf yang Yasir
  setujui, kode merakit, FlashX menulis lima paragraf "Artinya", Opus
  memeriksa enam putaran, Claude membaca utuh, kamu memeriksa terakhir. Biaya
  modelnya sekitar USD 2,40 dan ada banyak kerja tangan. Mesin sekarang
  mempertahankan bagian "kode merakit" tetapi kehilangan "seseorang memilih
  apa yang penting dan membaca utuh".
