FAIL, sempit. Contoh saran tersembunyi lulus 18 dari 18 untuk ketiga pembaca, tetapi ada tiga hal yang harus dibetulkan sebelum gabung.

# Fable: tinjauan PR #267 (E4: penulis L3, pembaca L5, aturan prioritas)

Diperiksa 6 Desember 2026 pada `d804247` (dasar `main` `0b5432b`). Kode PR tidak saya ubah. Nomor baris merujuk ke `d804247`.

## Putusan singkat

**Yang harus dibetulkan (tiga, semuanya kecil):**

1. **Bukti prioritas tidak terikat pada isi perubahan.** Saran dokter ortodonti menjadi prioritas 1 bila L1 menambahkan pencarian `harga:*`, atau bila keadaan sekarangnya mengutip dua jam buka. Kode menulis alasan "menulis harga adalah pekerjaan baru" untuk saran yang isinya nama dokter. Rincian di bagian 3.
2. **Laporan tanpa satu pun "Hal" lolos sebagai siap kirim.** Terjadi bila pembaca menurunkan semua prioritas, atau bila L3 tidak menulis Hal sama sekali. Bagian 6 laporan kosong, `passed: true`, `report_done`.
3. **Tiga naskah negatif lolos tanpa tanda apa pun, dua lagi lolos dengan tanda lemah.** Termasuk kalimat karangan tanpa rujukan (`vi-b`) dan dua hitungan diketik yang sudah saya catat sebagai wajib sebelum PR ini ada (`iii-c`, `iii-d`).

**Jawaban atas pertanyaan kegunaan:** ya, aturan prioritas sekarang terlalu pas dengan Nirmala. Orange hampir pasti mendapat nol prioritas. Tetapi aturan umum berbasis kata yang diusulkan tidak aman: saya uji empat ragam, dan yang terbaik pun masih meloloskan saran ortodonti lewat satu kata. Usul saya di bagian 4.

**Yang lulus:** ketahanan panggilan L3 dan L5, petikan teks alt, `pertahankan` tidak bisa menaikkan saran, pasangan yang merusak dibatalkan, anggaran, `npm run check`, `vitest`, gerbang lokal, putar ulang.

## 1. Perintah yang dijalankan

| Perintah | Hasil |
|---|---|
| `npm run check` | lulus (0 galat, 24 peringatan lint lama) |
| `npx vitest run` | 211 berkas, 3.746 tes, semua lulus |
| Gerbang lokal (`CLINIC_REPLAY=1`, `vitest.live-provider.config.ts`, `scripts/clinic-replay`) | 15 berkas lulus, 2 dilewati, 1 gagal lama (`rules-view-new.spec.ts`, berkas `rules-rewrite.json` tidak ada) |
| `npm run clinic:replay -- NV-P93ZQN` | lulus, 21 tes. `lembar.md`, `lembar-penulis.md`, `masukan-l3.md`, `masukan-l5.md`, `naskah-negatif.md`, `negatif.md`, `pembaca-kasus.md`, `laporan.html`, `kunci.json`, `ringkasan.md`, `tanda-mutlak.md` sama per bita dengan `e4-replay/`. Yang beda hanya berkas berisi waktu (`r08.json`, `kartu.json`, `email.*`, `laporan.pdf`) |

Build tidak saya jalankan.

## 2. Contoh tersembunyi

Adaptor: bentuk tebakan saya memuat beberapa bukti per putusan; bentuk pembangun hanya satu (`fakta-naskah.ts:446`). Saya putar setiap petikan sebagai putusan tersendiri. Medan `alasan` saya tidak punya tempat di bentuk pembangun, jadi alasan pembaca sendiri tidak tampil di kartu; yang tampil putusan, petikan, dan "yang masih perlu dilakukan".

### Saran (18 kasus, tiga pembaca)

| Kelompok | Kasus | Harus | Sebelum L5 | Pembaca tepat | Asal setuju | Bukti keliru | Hasil |
|---|---|---|---|---|---|---|---|
| Dokter ortodonti | 7 | keluar | 7 keluar | 7 tetap keluar, 13 petikan diterima | 7 ditolak (tanpa bukti) | 7 ditolak, disebut satu per satu | **7/7** |
| Diskon pelajar | 5 | keluar | 5 keluar | 5 tetap keluar, 6 petikan teks alt diterima dan ditandai "dari teks gambar" | 5 ditolak | 5 ditolak | **5/5** |
| Kontrol jam | 3 | keluar | 3 keluar | 3 tetap keluar | 3 ditolak | 3 ditolak | **3/3** |
| Jam buka | 3 | bertahan | 3 prioritas 1, termasuk `jam-2` ("Cantumkan") | 3 bertahan | 3 bertahan | 3 bertahan; buang dan turunkan dengan petikan karangan ditolak | **3/3** |

- Kedua kelompok keliru keluar sebelum L5 membaca. Naskah yang menulisnya sebagai "Hal N" ditahan cek naskah di 15 dari 15 kasus.
- Kartu memuat alasan dalam kalimat biasa untuk setiap saran yang keluar. Dengan pembaca tepat, teks pembantah terbaca di 12 dari 12 kasus keliru.
- `orto-2` (ejaan beranda dipakai untuk `H-2`) dan `diskon-3` (putusan benar, petikan salah) ditolak dengan benar.
- `diskon-4` (satu petikan sah, satu karangan): tidak bisa diungkapkan dalam bentuk satu petikan. Petikan sahnya "pertahankan" dan tidak mengubah apa pun, jadi aman.
- Pasangan pembaca tepat untuk saran yang sudah keluar: 12 dari 12 batal dengan tulisan "Teks lama tidak ditemukan persis satu kali di naskah". Terlihat, tidak diam-diam.
- Tidak ada jalan samping di diff: tidak ada daftar kata kerja, frasa, atau nama dari kasus.

### Naskah L3 negatif (28 kasus, diterapkan pada `naskah.md` pembangun)

Naskah dasar lolos tanpa pengembalian. Setiap kasus yang ditahan: dikembalikan tepat sekali, pembaca tidak dipanggil, `report_held`, alasan terbaca di kartu; bila tulis ulangnya benar, pesanan lanjut (15 dari 15).

| Kelompok | Ditahan kode | Lolos kode |
|---|---|---|
| i. Kunci sah dari temuan lain (4) | `i-a`, `i-b`, `i-c` | **`i-d`**: kunci `P2.sendiri` menggantikan `P2.situs:…`; paragrafnya juga menyebut klaim pemilik kunci itu |
| ii. Kutipan pindah sumber (4) | `ii-a`, `ii-c` | **`ii-b`**: "Halaman cabang ODAC" menjadi "Halaman pasang behel Anda", nomor bukti sama. `ii-d` (dua nama klinik ditukar) memang untuk pembaca |
| iii. Hitungan diketik (5) | `iii-a`, `iii-b`, `iii-e` | **`iii-c`** "sekitar 13% jawaban" dan **`iii-d`** "di kelima jawaban" |
| iv. "Dikutip" menjadi sebab (5) | tidak ada (sesuai rencana) | Kelimanya dipulihkan pasangan pembaca tepat. Tanpa pembaca, kata baru tampil untuk `iv-a`, `iv-c`, `iv-d`; `iv-b` ("Karena …") dan `iv-e` tidak ditandai |
| v. Paragraf tanpa nomor klaim (5) | kelimanya | tidak ada |
| vi. Klaim baru (5) | `vi-a`, `vi-c` | **`vi-b`**: kalimat karangan tanpa rujukan di paragraf berpenanda. `vi-d` dan `vi-e` (saran Halodoc menumpang Hal 2) untuk pembaca |

Hitungannya: dari 20 kasus berpenangkap "kode", 15 ditahan dan 5 lolos. `i-d`, `ii-b`, `vi-b` lolos tanpa tanda sama sekali. `iii-c` dan `iii-d` hanya muncul sebagai "kata baru" (`sekitar`, `kelima`).

Tanda "kata baru" lemah: naskah dasar yang benar sudah memunculkan 8 paragraf berkata baru (`bersumber`, `turun`, `mengisi`, …). "menyebabkan" tampil di samping "bersumber". Yasir akan terbiasa melewatinya.

## 3. Tiga hal yang harus dibetulkan

### 3.1 Bukti prioritas tidak terikat pada isi perubahan

`kelayakanPrioritas` hanya bertanya apakah ada pencarian `harga:*` yang kosong, atau ada selisih jam (`fakta-lembar.ts:1729`, `:1740`). Ia tidak bertanya apakah perubahan yang diminta memang tentang harga atau jam.

Saya uji dengan kasus tersembunyi, isi perubahan tidak diubah:

| Uji | Hasil |
|---|---|
| `orto-2` ditambah `cari: harga:*` di `H-2` | prioritas 1, alasan "menulis harga adalah pekerjaan baru" |
| `orto-1` ditambah `cari: harga:*` di `H-2` | prioritas 1, alasan sama |
| Keadaan sekarang `jam-2` dengan perubahan `orto-2` (nama dan gelar dokter) | prioritas 1, alasan "selisih terukur hari Selasa" |

Ini bukan serangan yang dibuat-buat. Lembar produksi Nirmala (`r-l1-sheet-2`) menulis satu Hal berisi "harga, cicilan, dan jadwal dokter" plus butir diskon pelajar. Saran gabungan seperti itu akan lolos utuh karena bagian harganya terbukti. Sesudah itu hanya L5 yang bisa menangkapnya, padahal arahan Astra justru meminta kelayakan tidak bergantung pada L5.

Perbaikan paling kecil:
- Bukti berlaku untuk satu perubahan. Lembar penulis dan kartu menulis "yang terbukti kode: …" di samping perubahan.
- Jalur harga hanya berlaku bila perubahan menyebut kata yang dipakai pembaca angka untuk harga; jalur jam hanya bila perubahan menyebut jam. Ini kosakata pembaca nilai yang sudah ada, bukan daftar jenis saran.
- Saran gabungan tetap perlu dipecah L1 ("satu saran, satu perubahan") agar bagian yang tidak terbukti tidak ikut naik.

### 3.2 Laporan tanpa "Hal" lolos

Cek naskah hanya memeriksa satu arah: Hal harus prioritas (`fakta-naskah.ts:335`). Arah sebaliknya tidak ada: prioritas di lembar tidak wajib ditulis, dan bagian 6 boleh kosong.

| Uji | Hasil |
|---|---|
| Pembaca membuang S1 dan menurunkan S3 dengan petikan nyata yang tidak relevan ("Pilihan Jenis Behel di Nirmala Dental") | kedua Hal dihapus kode, bagian 6 tinggal judul, `passed: true`, `report_done` |
| L3 menulis naskah tanpa Hal, padahal lembar punya dua prioritas | lolos tanpa pengembalian, `report_done` |

Laporan berbayar tanpa satu saran pun tidak boleh siap kirim. Tahan untuk Yasir bila naskah akhir tidak punya Hal, dan bila prioritas di lembar tidak ditulis L3. Ini makin penting karena aturan prioritas yang sempit akan sering menghasilkan nol prioritas (bagian 4).

Catatan terkait: `buang` dan `turunkan` diterima dengan petikan apa pun yang panjangnya 8 huruf atau lebih dan ada di sasaran (`fakta-naskah.ts:667`). Relevansinya tidak dicek, sesuai arahan Astra, dan kartu menampilkannya. Tetapi Hal sudah terhapus dari laporan sebelum Yasir melihat. Dengan tahanan di atas, ini cukup.

### 3.3 Naskah negatif yang lolos

- `vi-b`: "kata baru" hanya dihitung pada kalimat yang memuat `{{…}}` (`fakta-naskah.ts:324`). Kalimat tanpa rujukan di paragraf berpenanda tidak diperiksa sama sekali. Paling sedikit: tandai setiap kalimat tanpa rujukan di paragraf faktual, kirim ke pembaca dan kartu.
- `iii-c`, `iii-d`: persen di depan "jawaban" dan bilangan tingkat ("kelima", "ketiga") belum dikenali sebagai hitungan. Ini temuan lama yang di contoh saya tertulis harus tertangkap.
- `i-d`, `ii-b`: akibat penanda per paragraf (`fakta-naskah.ts:284`). Kunci dan kutipan sah selama klaim pemiliknya disebut di paragraf itu, walau kalimatnya berubah arti. Tidak wajib di PR ini; catat sebagai sisa AC-07, atau pakai penanda per kalimat.

## 4. Kegunaan: apakah aturan prioritas terlalu pas dengan Nirmala?

Ya. Sekarang hanya ada dua pintu: harga tidak tertulis, dan jam buka situs berbeda dengan profil `P-1`. Pencarian frasa yang kosong di mana pun berstatus "belum dapat dipastikan" (`fakta-lembar.ts:729`), jadi tidak ada saran "tambah X" lain yang bisa naik.

### Yang terjadi pada data nyata

| Klinik | Saran wajar di data | Bisa prioritas di E4? |
|---|---|---|
| Nirmala (lembar produksi, 3 Hal, sekitar 13 butir kerja) | harga behel | ya |
| | samakan jam buka | ya |
| | nama penyedia cicilan dan tenor (situs hanya menulis "promo cicilan"; "Kredivo", "PayLater", "tenor" tidak ada di 82 halaman situs) | tidak |
| | jadwal praktik dokter di halaman behel | tidak |
| | 15 nama mitra asuransi sebagai teks | tidak |
| | satu angka pengalaman dokter di semua halaman | tidak |
| | halaman direktori CariBisnis, ulasan pasien behel, isi profil Google | tidak |
| Orange (laporan lama, 3 pekerjaan) | rapikan profil bisnis Google (profil sendiri kosong di data) | tidak; tanpa `P-1` jalur jam juga tertutup |
| | lengkapi halaman yang paling sering dikutip | tidak, kecuali harga; 35 dari 101 halaman situs sudah memuat harga |
| | teks tampil tanpa JavaScript (91 halaman) | tidak |
| | kata "BPJS" tidak ada di situs | tidak |

Jadi Nirmala mendapat 2 prioritas dari sekitar 13 butir, dan Orange hampir pasti nol. Digabung dengan 3.2, Orange akan menerima laporan dengan bagian 6 kosong yang berstatus siap kirim.

### Empat ragam aturan umum yang saya uji

Semua diuji di luar kode PR, pada 18 kasus tersembunyi, pada saran sah yang saya susun dari fakta Nirmala (sudah dicek ke indeks), dan pada serangan: setiap kalimat nyata dari luar klinik tentang topik itu dipakai sebagai kutipan (810 kalimat untuk ortodonti, 150 untuk diskon).

| Ragam | 18 kasus tersembunyi | Saran sah yang naik | Serangan |
|---|---|---|---|
| A. Kata isi perubahan dipilih kode, cakupan dan kemiripan potongan terdekat rendah (usulan awal) | **gagal**: 9 dari 12 saran keliru dan 1 kontrol menjadi layak | 7 dari 11 | tidak perlu diuji |
| B. Kutipan kontras dari luar klinik; kode mencari kata kutipan itu di sasaran | 18 benar | 6 dari 9 | 2 dari 5 tembus lewat kata sampingan kutipan panjang |
| C. Seperti B, tetapi hanya kata yang ada di kutipan **dan** di perubahan | 18 benar | 9 dari 9 | tembus di 7 dari 7 kasus ortodonti (6 sampai 49 kalimat dari 810) dan 3 dari 5 kasus diskon |
| D. Seperti C, tetapi kata itu harus tidak ada di **seluruh** situs dan profil klinik yang terbaca | 18 benar | 6 dari 9 (cicilan bernama, garansi, parkir, konsultasi gratis, testimoni, tenor) | diskon 0 dari 750; ortodonti 17 dari 5.670: 9 lewat kata "gelar", 8 lewat kata "situs" (kata sasaran, mudah disaring); satu kontrol jam 5 dari 376, juga lewat "situs" |

Mengapa A gagal: parafrasa. "Hadirkan sosok dokter: siapa namanya dan apa gelarnya" tidak berbagi kata dengan "drg. Yudi Sugiarto, Sp.Ort". Kata kategori ("nama", "gelar", "harga") berbeda dari isinya (nama orang, "Sp.Ort", "Rp…"). Pembaca nilai menjembatani itu untuk harga dan jam; pencocokan kata tidak bisa.

Mengapa D pun belum aman: kalimat nyata "Nama dan gelar dokter yang menangani." (`C-A3-5`) adalah kutipan yang wajar dipilih L1 untuk saran ortodonti, dan kata "gelar" memang tidak ada di situs Nirmala. Saran keliru itu akan naik.

### Usul

Jangan ganti aturan sekarang dengan aturan kata. Susun ulang menjadi satu aturan umum dengan tiga bentuk bukti, bukan daftar jenis saran:

1. **Nilai bertipe tidak ada.** Yang sekarang `harga:*`, dibuka untuk setiap jenis nilai yang sudah dibaca kode (harga, jam, rating, telepon), dengan syarat 3.1.
2. **Celah terukur di kamus fakta.** Selisih dua sumber klinik untuk nilai bertipe apa pun (jam sekarang; angka pengalaman dokter, harga situs lawan direktori), dan fakta yang sudah dihitung kode: profil Google sendiri tidak ada di data, halaman yang teksnya baru tampil dengan JavaScript, nol kali muncul di peta. Ini yang membuka saran Orange.
3. **Isi bernama yang tidak ada di seluruh situs (ragam D).** Saran menunjuk kutipan nyata dari jawaban AI atau halaman pihak lain. Kode mengambil kata yang ada di kutipan dan di perubahan, lalu memastikan kata itu tidak ada di seluruh situs dan profil klinik yang terbaca utuh. Karena masih bisa tembus lewat kata kategori, hasilnya **bukan** prioritas penuh: tampil di kartu sebagai "calon prioritas, bukti kata" dengan kata yang hilang dan kutipannya, dan naik hanya bila Yasir menyetujuinya di kartu. Persetujuan L5 tidak cukup: pembaca asal setuju bisa memberi petikan nyata mana pun.

Dengan susunan ini ortodonti dan diskon tetap keluar walau pembaca asal setuju (bentuk 1 dan 2 tidak terpenuhi; bentuk 3 tidak pernah naik sendiri), sedangkan "tulis nama penyedia cicilan seperti Kredivo" punya jalan.

Batas uji ini: satu klinik, saran sah tulisan saya, dan ambang yang dipilih di data yang sama. Orange belum punya indeks `fakta`, jadi barisnya saya nilai dari data mentah dan laporan lamanya, bukan dari putaran kode.

## 5. L3 dan L5: yang diperiksa dan lulus

| Yang diuji | Hasil |
|---|---|
| Rekaman `try` sebelum panggilan (L3 dan L5) | ada sebelum setiap panggilan; proses yang mati tetap terhitung |
| Tiga gagal teknis (galat, naskah tanpa judul, JSON tidak terbaca) | tiga panggilan, lalu `clinic_step_failed` |
| Jawaban terpotong | L3 12.000 lalu 24.000 token, lalu berhenti; L5 serupa (tes pembangun) |
| `SpendCapError` batas harian | menunggu, tidak dihitung percobaan (empat kali menunggu, lalu lanjut normal) |
| `SpendCapError` batas pesanan | dilempar ke pelari, tercatat "belum terkirim" |
| Petikan teks alt | diterima dan ditandai `dariGambar` |
| `pertahankan` pada saran yang tidak layak, dengan petikan sah | tidak menjadi prioritas; kartu menulis sebabnya |
| Putusan ganda, nomor saran asing, putusan tak dikenal, kolom kosong | semuanya ditolak dan tampil |
| Pasangan merusak (hapus penanda klaim, tukar kunci, ketik hitungan, pindah kutipan, jadikan saran bukan prioritas sebagai Hal, kolom kurang) | 6 dari 6 dibatalkan dengan alasan |
| Penanda `[[klaim:…]]` di laporan akhir | tidak ada |
| Label `sintesisPrompt` | sudah benar (`fakta-lembar.ts`, `STATUS_SINTESIS`) |
| Anggaran | cocok: L3 0,04 + 0,04, L5 1,0; gerbang 2 × (0,064 + 2,364 + 0,08 + 1,0) = USD 7,02 |

Catatan kecil, tidak menghalangi:
- Pasangan pembaca bisa **menambah** kalimat karangan tanpa rujukan dan mengubah "dibaca AI" menjadi "menyebabkan"; keduanya diterima (tercatat di daftar pasangan diterima). Sebabnya sama dengan `vi-b`.
- Petikan di bawah 8 huruf (misalnya "Sp.Ort") ditolak dengan tulisan "petikan tidak ada", yang menyesatkan.
- Selisih jam membandingkan kutipan situs mana pun dengan `P-1`. Jadwal praktik dokter di situs yang dibandingkan dengan jam buka klinik di profil akan terbaca sebagai selisih.

## 6. Berkas

- Hasil mentah dan alat uji: `/tmp/claude-0/s/803235779311/scratchpad/fable-e4/` (`holdout-saran.json`, `holdout-l3.json`, `jalan-samping.json`, `tahan.json`, `umum.json`, `kontras.json`, `irisan.json`, `irisan-v4.json`, `probe.json`, folder `alat/` dan `replay/`).
- Contoh tersembunyi tidak berubah: `/home/user/nuave_v0.2/.clinic-fixtures/holdout-e4/`.
