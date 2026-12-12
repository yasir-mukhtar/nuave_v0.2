# Spec 032: Laporan klinik dengan fakta milik kode

> Status: **Approved** oleh Yasir, 5 Desember 2026, sesudah Fable PASS (putaran
> 2–4) dan Astra PASS (putaran 5). Tinjauan: `experiments/laporan-konsultan/m6-pendekatan/50-*` sampai `57-*`.
> Amandemen 10 Desember 2026 (bagian berikut): **Approved, 10 Desember 2026,
> oleh Yasir**.
> Owner: Yasir (founder)
> Updated: 2026-12-11
> Amends: [Spec 031](../031-clinic-report-e5-recipe/SPEC.md) bagian 4 (D1, D2),
> 5 (L1–L7), 7 (penahanan), 9 (biaya), dan 13.3 (tahan sebelum kirim). Data
> (D1b, D2b, D3, penjaga wilayah, isian) dan acuan mutu E5 tetap.
> Dasar: sesi M6 ([`experiments/laporan-konsultan/m6-pendekatan/`](../../experiments/laporan-konsultan/m6-pendekatan/)),
> pendekatan yang disetujui Yasir 5 Desember 2026 (`30-pendekatan.md`,
> `DECISION_LOG.md` entri 2026-12-05 malam).
> Dasar amandemen: keputusan Yasir 7–10 Desember 2026 (`DECISION_LOG.md` entri
> 2026-12-07, 2026-12-08, dan 2026-12-10), PR #275 (digabung), PR #276, #277,
> dan #278 (draf, bertumpuk), dan hasil jalan di `.clinic-fixtures/` (di luar Git).

## Amandemen 10 Desember 2026

> Status amandemen: **Approved, 10 Desember 2026, oleh Yasir**. Keputusan yang
> dicatat di sini sudah diambil Yasir pada 7–10 Desember 2026. Yang perlu ia
> setujui adalah cara keputusan itu ditulis menjadi requirement dan kriteria
> (A11). Teks asli di bawah tidak dihapus. Setiap requirement dan kriteria
> diberi tanda **Tetap**, **Diubah**, atau **Diganti**, dengan tanggal dan
> alasannya. Tabel lengkapnya di A9. Yasir menyetujui amandemen ini pada 10
> Desember 2026. Jawabannya atas pertanyaan di A11, dan pertanyaan yang masih
> terbuka, dicatat di A11.

Ringkasnya:

- AC-07 (7 Desember) gagal pada mutu: laporan tanpa saran utama, dan 1 dari 20
  fakta acak berselisih (A1).
- Sesudah perbaikan lokal, uji 8 Desember menunjukkan bahwa rujukan di dalam
  prosa membuat tulisan mekanis (A3). Yasir menyetujui arah baru: **resep 5
  Desember + pagar fakta** (A4).
- Uji berbayar jalur program, 8 Desember: SIAP DIBACA, USD 4,73. Putusan Yasir:
  "75-80% dari standar ideal saya, tapi saya mulai berani menjual ini" (A7).
- Resep baru ini masih berupa alat lokal. Website masih memakai jalur rujukan,
  dan jalur itu dimatikan sejak 7 Desember (A10).
- 10 Desember: Yasir menyetujui amandemen ini dan menjawab sebagian pertanyaan
  A11. Uji klinik berikutnya berjalan dari website utama. Sebelum itu, resep
  emas di-porting ke mesin website, digabung ke `main`, dan di-deploy di balik
  saklar. Sesudah itu AC-08 lewat website (A11).

Istilah yang dipakai sejak 8 Desember:

- **Jalur rujukan:** jalur Spec 032 sampai 7 Desember (R-05 sampai R-07). Model
  menulis kunci buku fakta (`{{…}}`) di dalam prosa, lalu kode mengisinya. Di
  kode dan di website namanya resep `fakta`.
- **Resep emas:** cara menulis resep E5 5 Desember di atas fakta milik kode
  (R-17 sampai R-22).
- **Jalur agen:** agen AI di sesi menjalankan langkah dan membetulkan di tengah
  jalan, seperti laporan Nirmala 5 Desember.
- **Jalur program:** program menjalankan semua langkah dari data mentah, tanpa
  agen yang membetulkan.

### A1. Hasil AC-07 (7 Desember)

Pesanan uji 70bd8f53… (NV-AXCNEZ) dari data Nirmala tersimpan (R-13), lewat
jalur rujukan di website. Biaya pesanan USD 2,13. Ukuran tiap panggilan ada di
`.clinic-fixtures/70bd8f53…/ac07/ukuran.md`.

Lulus 3 dari 5 syarat yang dinilai:

- rujukan dikenal pada kiriman pertama penyelidik: 137 dari 137;
- semua panggilan di bawah 192 detik (terlama 162,7 detik, naskah L3);
- PDF terbuka dengan Lampiran A dan B.

Gagal:

- **20 fakta acak: 19 cocok, 1 selisih.** Untuk pertanyaan N1, Ringkasan AI
  Google tercatat menyebut Nirmala di 4 dari 5. Jawaban G-N1-3 menulis "Nirmala
  Dental Clinic" sebagai teks tautan di tengah kalimatnya, dan Lampiran B
  menampilkannya begitu. Pembaca independen (Fable) menghitung 5 dari 5. Selisih
  ini karena definisi R-02, bukan salah hitung.
- **Laporan tanpa saran utama.** Bagian 6 menulis bahwa belum ada saran utama
  yang bisa dibuktikan. Dua butir "Hal yang perlu Anda periksa" isinya layak,
  tetapi diturunkan dengan alasan yang tidak sesuai data mentah.

Kesalahan lain di laporan:

- "9 dari 140" ditulis sebagai harga behel Nirmala. Angka itu hitungan sah
  jawaban yang memuat Rp12.000.000, termasuk dua ujung rentang yang tidak
  berkaitan. Jawaban yang menyebut angka itu sebagai harga Nirmala hanya 7.
  Rujukannya dikenal, jadi kalimat itu lolos semua cek.
- Profil Google SATU Dental ditulis "gagal diambil", padahal terambil.
- Judul rusak karena tanda pisah diganti koma tanpa syarat.

Naskah L3 terpotong di 10.000 token sesudah 89 detik. PR #275 (digabung 7
Desember, keputusan Yasir) memberi L3 jatah bertahap 20.000, 30.000, lalu 40.000
token, dan batas waktu 285 detik. Naskah lalu selesai di jatah 20.000.

### A2. Keputusan Yasir, 7 Desember

1. **Aturan hitung nama.** Nama klinik yang menjadi teks tautan *di dalam*
   kalimat jawaban dihitung "disebut". Label sumber saja, alamat situs polos,
   dan kartu peta tidak dihitung. Dibangun 8 Desember (commit `2603107`,
   dirapikan di `84a850e`): kode menghitung dari teks hitung yang menyimpan
   label seperti itu di tempatnya. Tautan dianggap bagian kalimat bila ada
   paling sedikit dua kata di sekitarnya, dari kedua sisi bersama. Teks bukti
   dan cek kutipan tidak berubah. Lampiran B dan gambar tiruan menampilkan semua
   label tautan yang dilihat pasien, dan Lampiran A menjelaskan aturan baru ini.
   Akibatnya di buku fakta: Nirmala, Ringkasan AI Google N1 4/5 menjadi 5/5 dan
   pertanyaan bernama 19/20 menjadi 20/20; Orange, Ringkasan AI Google N4 4/5
   menjadi 5/5 dan pertanyaan bernama 11/12 menjadi 12/12. Angka AC-01 Nirmala
   yang lain tidak berubah. Tambahan 11 Desember (PR #282): butir daftar di
   bawah baris sumber dikenali dari tanda butir mentahnya, jadi tetap tidak
   dihitung; buku fakta menyimpan versi aturan hitung, dan buku lama tanpa
   versi tetap memakai angka dan kalimat Lampiran A aturan lama.
2. **Saran dari berkas kode.** Kode menyiapkan satu berkas bukti untuk tiap
   kekurangan yang terukur; model memeringkat dan menulis saran. Model boleh
   menambah paling banyak dua pengamatan berlabel, yang naik menjadi prioritas
   hanya dengan persetujuan Yasir. Ujinya contoh emas (gratis) dan uji baca
   Yasir; uji tukar nama tidak dipakai. Dibangun di PR #277 (G2) untuk jalur
   rujukan.
3. **Lanjut lokal, bukan pesanan baru.** Yasir menolak pesanan baru lewat
   website hanya untuk mengulang ("Keluar uang terus tapi gak ada progres
   nyata"). Pesanan yang sama diteruskan secara lokal dengan alat lanjut lokal
   (PR #276) dan berkas saran (PR #277), dengan batas USD 1 untuk langkah
   berbayar. Perubahan buku fakta yang lain ditunda.

### A3. Putusan 8 Desember: rujukan di dalam prosa membuat tulisan mekanis

Jalan berbayar lanjut lokal (8 Desember, USD 0,40) mengisi bagian 6 dengan tiga
saran yang benar dan spesifik. Tetapi prosanya padat dan mekanis: rata-rata 112
kata per paragraf di bagian 6, lawan 21 di standar emas. Laporan tertahan karena
satu kalimat, dan "harga 9 dari 140" masih ada. Pada uji baca buta, Yasir
menilai versi GLM dan contoh tulisan Claude "keduanya jelek, di bawah standar
emas, kayak ditulis Claude".

Diagnosis Neon, Fable, dan Astra, lalu Fable sebagai pemimpin sesi dengan
pendapat kedua Astra: akar masalahnya ada di rancangan, bukan di tambalan
terakhir.

1. **Rujukan di dalam prosa melawan tulisan yang baik.** Penulis sibuk menyalin
   token, dan keterangan sumber menempel di tengah kalimat. Nasihat konsultan
   berubah menjadi berita acara.
2. **Penulis jalur rujukan tidak menerima aturan tulis dan contoh emas.**
   Permintaannya (`L3_SYSTEM` di `fakta-naskah.ts`) hampir seluruhnya aturan
   rujukan. Aturan tulis dan contoh emas hanya dikirim di jalur E5
   (`recipe-report.ts`).
3. **Mutu baca tidak pernah menjadi syarat lulus.** AC-01 sampai AC-07 mengukur
   hitungan, rujukan, waktu, dan pengiriman. Satu-satunya syarat mutu ada di
   AC-08, sesudah semua uang keluar.
4. **Saran dipersempit menjadi yang bisa dibuktikan kode.** Penilaian konsultan
   hilang, dan berkas saran menumpuk semua bukti ke bagian 6.
5. **Rujukan melahirkan jenis salah baru.** "Harga 9 dari 140" lolos karena
   rujukannya dikenal, padahal maknanya salah.

Laporan Nirmala 5 Desember (resep E5, jalur agen,
[`m5-nirmala-selesai/`](../../experiments/laporan-konsultan/m5-nirmala-selesai/))
sudah mendekati standar emas. Yasir membaca bagian 1 dan 6-nya: "Sudah cukup
bagus meski nanti perlu minor improvement." Laporan itu tidak tanpa cacat:
lembarnya dua kali diperbaiki, dan pembaca kedua masih menemukan tiga kesalahan
isi (lihat README-nya).

### A4. Arah yang disetujui 8 Desember: resep 5 Desember + pagar fakta

**Tetap dari Spec 032:** buku fakta kode (R-04), tabel bukti dan pencarian
kode, tabel dan lampiran dari kode (R-08), berkas saran sebagai bahan (R-22),
antrean lepas (R-09), tabel panggilan dan batas waktu (R-10).

**Kembali ke jalur E5 untuk prosa:**

- penyelidik menulis lembar siap baca dengan angka biasa dari tabel buku fakta
  (R-17);
- penulis menulis dengan aturan tulis dan contoh emas (R-18);
- penyunting memakai pasangan ganti-teks (R-19).

**Pagar fakta:** pemeriksa fakta hanya memberi tanda dan tidak menahan apa pun
(R-20). Pagar terakhir untuk tafsir adalah Yasir: ia membaca setiap laporan
sebelum Kirim untuk 10 pesanan pertama ("Tentu. Dari kemarin juga saya selalu
bersedia"). Untuk 10 pesanan itu, keputusan ini menggantikan butir 30 November
bahwa Yasir tidak memeriksa laporan satu per satu.

**Syarat lulus mutu:** hanya satu. Yasir menjawab "ya, saya mau mengirim ini ke
klinik yang membayar". Putusan model tidak dihitung.

Pembela lawan (Fable terpisah) memberi izin dengan syarat, dan Yasir menerima
syaratnya:

- rancangan pemeriksa satu halaman sebelum kode (rancangan 105);
- contoh benar dan salah dibekukan oleh agen lain yang tidak membaca kode
  pemeriksa;
- uji berbayar yang jujur: dari data mentah, kode dibekukan dalam satu commit,
  tanpa jawaban model tersimpan, tanpa suntingan agen, satu naskah; daftar
  "perlu dilihat" diberikan sesudah Yasir menjawab;
- anggaran keras untuk putaran itu;
- aturan berhenti: bila Yasir menjawab "tidak", tidak ada rencana kedelapan, dan
  kerja pindah ke jalur agen untuk 3 klinik nyata.

Keputusan lain hari itu: yang diuji jalur program, bukan jalur agen.

Uji beku pemeriksa (70 contoh, dibekukan agen lain): 0 dari 30 kalimat benar
ditandai; 21 dari 32 kalimat salah tertangkap; 6 lolos sebagai "tidak bisa
dicek"; 5 lolos diam-diam.

### A5. Komentar Yasir menang atas contoh emas

Keputusan Yasir, 8 Desember: "Standar emas dong", lalu dipertegas: "Komentar
saya sendiri menang atas contoh emas. Contoh emas hanya 80% attempt mencapai
standar ideal. Kalau saya gak ada komentar, baru ikuti standar emas."

Artinya:

- Komentar Yasir dicatat di
  `.agents/skills/laporan-klinik/references/komentar-yasir.md` dan ditarik
  menjadi aturan di `aturan-tulis.md`. Bila aturan itu berbeda dengan contoh
  emas, aturan yang menang.
- Contoh emas (`docs/content/report/acuan-bahasa/contoh-emas.md`) mengisi hal
  yang belum pernah ia komentari.
- Fakta dan angka tidak pernah diambil dari contoh emas.

Keadaan kode: commit `174c155` (H1) memakai versi yang lebih sempit. Aturan
menang untuk kata, nama, judul, tanda baca, perkiraan lama pengerjaan, dan janji
hasil; contoh emas menang untuk bentuk. Bunyi keputusan Yasir sudah tertulis di
`aturan-tulis.md` cabang `laporan-pola-yasir`, yang belum digabung.

### A6. Jalur program sekarang: alat resep emas lokal

`npm run clinic:resep-emas -- <id pesanan> [--bayar --batas-usd <n>]`
(`scripts/clinic-replay/resep-emas.ts`, PR #278) menjalankan resep emas pada
satu pesanan yang diekspor. Alat ini tidak memakai antrean, tidak membuat PDF,
dan tidak mengirim email.

Urutannya:

1. Kode menyusun paket bukti seperti E5, dengan tabel buku fakta yang bisa
   dibaca dan berkas saran sebagai bahan. Kode juga menulis bagian lembar yang
   bisa dibuatnya sendiri.
2. Penyelidik (Opus) menulis rencana, lalu bagian lain dalam panggilan kecil:
   temuan tiga-tiga, pembanding, saran, tutup, dan cerita paling akhir.
3. Kode mencocokkan hitungan lembar dengan buku fakta. Bila ada tanda, satu
   panggilan koreksi.
4. Penulis (GLM) menulis satu naskah dalam lima panggilan kecil.
5. Penyunting (Opus) bekerja dalam dua paruh. Pasangan ganti-teksnya diterapkan
   kode.
6. Kode memasang tabel, gambar tiruan Ringkasan AI Google, Lampiran A dan B.
   Pemeriksa fakta lalu menulis `perlu-dilihat.md` terpisah.

Pengamannya:

- Bahan hanya data mentah dan hitungan kode. Tidak ada lembar, naskah, atau
  laporan tersimpan yang dibaca. Satu pengecualian yang diakui: merek, bentuk
  nama, dan urai halaman dibuat dengan bantuan model di paruh data, dan tetap
  dibaca (`kasus-ekspor.ts`).
- Mode kering adalah bawaan dan menjadi gladi. Gladi gagal bila satu panggilan
  diharapkan menulis lebih dari 55% batas keluarannya, diharapkan lebih dari 150
  detik, atau batas keluarannya tidak muat di 240 detik. Mode bayar menolak
  mulai selama gladi gagal.
- Mode bayar butuh dua tanda (`--bayar` dan `--batas-usd`). Rem berlaku per
  pesanan, untuk semua jalan, lewat buku belanja pesanan. Sebelum tiap
  panggilan, biaya terpakai ditambah biaya terburuk panggilan itu harus di
  dalam rem. Rem paling tinggi USD 9,00.
- Biaya terburuk dihitung dengan 1,5 karakter per token dan seluruh jatah
  keluaran. Panggilan dicatat di buku belanja sebelum dikirim, lalu dilunasi
  dengan biaya nyata.
- Gangguan sebelum ada tagihan (kunci, 401/403, 429, 529, sambungan ditolak)
  tidak dicatat sebagai belanja. Kedua kunci dicek sebelum jalan bayar.
- Batas waktu 240 detik per panggilan, sama dengan mesin. Panggilan diulang
  sekali hanya untuk gangguan teknis (galat, jawaban terpotong, atau jawaban
  tidak terbaca), tidak pernah karena isinya. Langkah yang dua kali gagal
  teknis pada commit yang sama butuh `--ulang-teknis`.
- Setiap jawaban disimpan begitu kembali. Jalan ulang pada commit yang sama
  memakai jawaban yang sudah selesai tanpa membayar lagi. Tidak ada yang
  dilanjutkan dari teks terpotong.
- Kode dibekukan per commit. Kode yang berubah berarti commit baru, dan jawaban
  tersimpan dari commit lama tidak dipakai.
- Jalan berakhir SIAP DIBACA hanya bila laporan lengkap (R-21). Selain itu
  statusnya TERHENTI dan perintahnya gagal.
- `--asap` menjalankan satu panggilan penulis dari lembar 5 Desember, paling
  banyak USD 0,10, di folder sendiri. Jawabannya tidak pernah dibaca jalan yang
  dinilai.

**Upaya berpikir penulis: "low".** Dua uji asap pada "medium" menghabiskan
seluruh jatah 21.468 token untuk berpikir (190 dan 222 detik) dan tidak menulis
apa pun. Pada "low", panggilan yang sama selesai dalam 27 detik dengan 7.337
karakter (commit `05cd90a`). Ketiga uji asap menghabiskan USD 0,09.

**Rem.** Rancangan 105 memasang rem USD 3,00 dan anggaran putaran USD 5. Yasir
menaikkan rem ke USD 4 sebelum jalan bayar pertama (commit `1306837`).
Praterbang Fable (106) lalu menunjukkan bahwa resep ini tidak muat di USD 4,
bahkan untuk pesanan yang belum pernah dibayar, dan bahwa biayanya melewati
anggaran putaran. Yasir kemudian menaikkan rem ke USD 9 (commit `a890854`).
Belanja resep emas dan uji asap untuk pesanan ini akhirnya USD 6,76, di atas
anggaran putaran USD 5.

**Ukuran.** Pesanan 70bd8f53…, jalan bayar pada commit `05cd90a`
(`resep-emas/2026-12-08T09-53-03-839Z-bayar/ringkasan.md`):

| Peran | Panggilan | USD | Detik |
|---|---:|---:|---:|
| Penyelidik: rencana, 3 temuan, pembanding, saran, tutup, cerita, koreksi lembar | 9 | 3,42 | 491,6 |
| Penulis | 5 | 0,16 | 171,5 |
| Penyunting | 2 | 1,15 | 132,0 |
| **Jumlah** | **16** | **4,73** | **795,1** |

Semua panggilan berhasil pada percobaan pertama. Yang terlama 106 detik
(pembanding), jauh di bawah 192 detik. Jalan selesai dalam sekitar 13 menit;
gladi memperkirakan 22 menit. Panggilan termahal adalah rencana (USD 1,24),
karena panggilan itu yang menulis tembolok bahan penyelidik, sekitar 276 ribu
karakter. Panggilan penyelidik berikutnya membaca tembolok itu.

Belanja untuk pesanan 70bd8f53… pada 7–8 Desember:

| Jalan | USD |
|---|---:|
| AC-07 lewat website (7 Desember) | 2,13 |
| Lanjut lokal, mode bayar (8 Desember) | 0,40 |
| Resep emas, commit `1306837`: berhenti di lembar pertama, dua jawaban terpotong di batas 19.927 token | 1,94 |
| Uji asap penulis, tiga kali | 0,09 |
| Resep emas, commit `05cd90a`: jalan penuh | 4,73 |
| **Jumlah** | **9,28** |

### A7. Uji berbayar 8 Desember dan putusan Yasir

Jalan yang dinilai: commit `05cd90a`, satu jalan penuh dari data mentah pesanan
70bd8f53… (Nirmala). Jawaban dari jalan `1306837` tidak dipakai. Hasilnya SIAP
DIBACA, 16 panggilan semuanya pada percobaan pertama, terlama 106 detik, USD
4,73.

- Koreksi lembar: 1 tanda hitungan, 1 pasangan diterapkan.
- Penyunting: 31 pasangan diterapkan, 1 tidak ditemukan.
- Gambar tiruan: G-N2-1, dipilih penyelidik.
- Dari 465 kalimat laporan: 63% sama persis dengan lembar penyelidik, 28%
  ditulis atau diubah GLM, dan 9% hasil suntingan Opus.

Putusan Yasir: "Ini jauh lebih baik dari berbagai usaha sebelumnya" dan "75-80%
dari standar ideal saya, tapi saya mulai berani menjual ini". Saran Astra dan
Neon: jual; jangan bongkar resep; satu putaran masukan bahasa, lalu kunci.

Sesuai kunci kejujuran yang diterima 8 Desember, hasil ini dibaca sebagai
"tulisan otomatis lulus", bukan "siap untuk pelanggan". Jalur website, PDF, dan
email untuk resep ini belum diuji.

### A8. Masukan bahasa 8–10 Desember

Yasir memberi 36 komentar (8 Desember) dan 21 saran dalam mode saran (10
Desember) pada laporan Nirmala jalur program. Semuanya dicatat di
`komentar-yasir.md` dan ditarik menjadi aturan di `aturan-tulis.md`, di cabang
`laporan-pola-yasir` (commit `7d86bbe` dan `6435d38`, belum digabung).
Pokok-pokoknya:

- baris "Audit <tanggal>" di bawah judul;
- kotak "Cara kerja audit ini" sebelum Jawaban singkat, tanpa urusan dapur;
- batasan hanya yang mengubah cara membaca angka, ditutup dengan "Tidak ada
  pihak yang bisa menjamin hasil yang pasti dalam jawaban AI, termasuk
  rekomendasi kami.";
- sel tabel "x dari y jawaban" dan "Ringkasan tidak muncul"; kepala kolom
  "Disebut di ChatGPT" dan "Disebut di Ringkasan AI Google*";
- tanpa baris peran "Dikerjakan …";
- catatan kaki berisi alamat untuk sumber di luar situs klinik;
- kata-kata baru di tabel kata;
- bagian 13, arahan gaya yang fleksibel. Yasir: "Tidak perlu terlalu mengikat,
  tetap fleksibel sesuai konteks customer."

Hal lain dari Yasir: gambar tiruan Ringkasan AI Google hanya visualisasi dan
tidak boleh menahan laporan; benang merah antarbagian penting; ringkasan proses
(STATUS PROSES) wajib ada di setiap jalan.

Penyesuaian kode supaya laporan berikutnya otomatis berbentuk begitu sedang
dikerjakan di cabang `laporan-pola-yasir`, yang bertumpuk di atas
`resep-emas-h1`. Spec ini merujuk aturan itu (R-24) dan tidak menyalinnya.

### A9. Status setiap requirement dan kriteria

| ID | Status | Sejak | Keterangan |
|---|---|---|---|
| R-01 | Diubah | 7 Des | Hitungan membaca teks hitung yang menyimpan label tautan di dalam kalimat jawaban. Teks bukti dan cek kutipan tetap. Tampilan punya teksnya sendiri (A2). |
| R-02 | Diubah | 7 Des | Nama sebagai teks tautan di dalam kalimat jawaban dihitung "disebut" (A2). |
| R-03 | Tetap | | |
| R-04 | Tetap | | Dipakai sebagai tabel yang bisa dibaca penyelidik (R-17) dan acuan pemeriksa (R-20), bukan sebagai kunci rujukan di prosa. |
| R-05 | Diganti | 8 Des | Oleh R-17. Rujukan di prosa membuat tulisan mekanis (A3). |
| R-06 | Diganti | 8 Des | Oleh R-18. |
| R-07 | Diganti | 8 Des | Oleh R-19. |
| R-08 | Diubah | 8 Des | Perakitan oleh kode tetap. Cek fakta hanya memberi tanda (R-20); yang menahan hanya cek kelengkapan (R-21). Perbaikan kosmetik tetap dikerjakan kode. |
| R-09 | Diubah | 8 Des | Yasir membaca setiap laporan sebelum Kirim (10 pesanan pertama); kartu memuat daftar "perlu dilihat". Belum tersambung ke resep emas. |
| R-10 | Tetap | | Angka gerbang perlu diperbarui untuk resep emas saat porting (A10). |
| R-11 | Diubah | 8 Des | Urutan langkah baru (R-17 sampai R-21). Resep emas baru ada sebagai alat lokal, belum sebagai fungsi mesin (R-23). |
| R-12 | Tetap | | Untuk resep emas, gladi dan putar ulang dengan model tiruan ada di alat lokal. Putar ulang sampai halaman, PDF, dan email menyusul saat porting. |
| R-13 | Tetap | | Sudah dibangun. Sejak 7 Desember tidak dipakai untuk mengulang (A2). |
| R-14 | Tetap | | |
| R-15 | Tetap | | |
| R-16 | Diubah | 8 Des | Data yang gagal diambil tidak didaftar di laporan (A8, R-24). Larangan menyimpulkan atau menyarankan dari data itu tetap; status profil ditandai R-20. |
| R-17 sampai R-24 | Baru | 8–10 Des | Lihat bagian Requirements. |
| AC-01 | Diubah | 7 Des | Orange kini 36 dari 36 sel sama dengan tabel E5 (sel N4 Google 5/5). Angka Nirmala tetap. |
| AC-02 | Sebagian diganti | 8 Des | Hasil "tidak bisa ditulis" (hitungan hanya lewat rujukan) tidak berlaku untuk prosa bebas. Kesalahan sejenis kini diuji sebagai tanda pemeriksa, lewat contoh beku (A4). |
| AC-03 | Diubah | 8 Des | Penyebut yang turun tetap diuji. Sumber kutipan yang ditukar diberi tanda, tidak ditahan. |
| AC-04 | Tetap | | Berlaku untuk resep emas sesudah porting. "Kedua lampiran" mengikuti R-24. |
| AC-05, AC-05b | Tetap | | "Tertahan" kini berarti tidak lulus R-21. |
| AC-06 | Diubah | 8 Des | Untuk resep emas: gladi dan putar ulang dengan model tiruan (sudah ada, lokal); sampai PDF dan email tiruan sesudah porting. |
| AC-06b | Tetap | | |
| AC-07 | Selesai, gagal | 7 Des | Lulus 3 dari 5 (A1). Tidak diulang; diganti AC-09. |
| AC-08 | Diubah | 8 Des | Resep emas; satu syarat mutu, yaitu "ya" dari Yasir. Belum dijalankan. 10 Des: lewat website utama sesudah porting, pada klinik mana saja yang belum pernah diuji; Yasir memesan sendiri (A11). |
| AC-09 | Baru | 8 Des | Uji jalur program pada data tersimpan. Hasil: A7. 10 Des: lulus; "ya" Yasir hanya berlaku untuk laporan Nirmala ini (A11). |

### A10. Pekerjaan terbuka

1. **Porting ke mesin website.** Resep emas baru berjalan lokal. Website masih
   memakai jalur rujukan, dan bendera `NUAVE_FAKTA_AC07` mati sejak 7 Desember.
   Porting berarti: satu fungsi yang dijalankan mesin langkah demi langkah
   (R-11, R-23); daftar "perlu dilihat" di kartu (R-09, R-20); halaman laporan,
   PDF, dan email (R-15); angka gerbang biaya baru di `call-table.ts` (R-10);
   lalu AC-04, AC-05, AC-05b, dan AC-06 pada resep baru.
   *10 Desember:* porting kini langkah berikutnya. Uji klinik berikutnya
   berjalan dari website utama, jadi resep emas harus di-porting ke mesin
   website, digabung ke `main`, dan di-deploy di balik saklar sebelum uji itu
   (A11). Acuannya alat lokal `scripts/clinic-replay/resep-emas.ts` versi
   terbaru, di cabang `laporan-pola-yasir` (PR #280). Dua pertanyaan yang masih
   terbuka menyangkut porting: syarat Kirim di website dan ulang per panggilan
   (A11, no. 3 dan 5). Keputusan lampiran terpisah (butir 3) ikut menentukan
   bentuk PDF di website.
2. **AC-08 pada klinik yang belum pernah diuji.** Perkiraan data ±USD 1,2 dan
   laporan ±USD 4,7. Semua uji berbayar Spec 032 sejauh ini memakai Nirmala. Ekspor
   Orange tidak menghasilkan satu berkas saran pun (layanan tidak diisi, profil
   sendiri gagal diambil).
   *10 Desember:* AC-08 adalah pesanan lewat website utama, sesudah porting.
   Klinik mana saja yang belum pernah diuji boleh dipakai, dan Yasir sendiri
   yang memesan lewat website. Usulan sebelumnya, menjalankan uji ini lebih dulu
   dengan alat lokal dari cabang, tidak dipakai (A11).
3. **PDF 204 halaman,** sebagian besar karena Lampiran B (ukuran laporan M5).
   Jarak antarparagraf dan kotak "Cara kerja audit ini" juga belum ada di PDF.
   Alat lokal belum membuat PDF.
   *10 Desember:* lampiran panjang yang berisi semua pertanyaan dan jawaban AI
   menjadi berkas terpisah, supaya laporan utama tetap pendek ("Dipisah"). Yasir
   menimbang harga tambahan untuk lampiran itu, misalnya Rp300.000. Itu masih
   ide harga, belum keputusan (A11).
4. **Biaya per pesanan sekitar USD 6** (data ±1,2 dan laporan 4,73), lawan harga
   Rp249.000 (±USD 15). Target lama paling banyak USD 5 (30 November dan 4
   Desember), dan pesanan pelanggan sekarang berbatas USD 5 (5 Desember). Bagian
   termahal: penyelidik USD 3,42 (rencana 1,24) dan penyunting 1,15.
   *10 Desember:* biaya sekitar USD 6 per pesanan diterima untuk 10 pesanan
   pertama ("Ya"): kira-kira USD 1,2 untuk data dan USD 4,9 untuk laporan.
   Angka gerbang biaya resep emas di website ditetapkan saat porting (R-10).
   Batas USD 5 per pesanan pelanggan dari 5 Desember lebih rendah dari biaya
   yang diterima ini. Biaya sesudah 10 pesanan pertama belum diputuskan (A11).
5. **PR bertumpuk, semuanya draf.** #276 (`lanjut-lokal-g1`, dasar `main`) →
   #277 (`saran-berkas-g2`) → #278 (`resep-emas-h1`) → PR amandemen ini (dasar
   `resep-emas-h1`). Cabang `laporan-pola-yasir` juga bertumpuk di atas
   `resep-emas-h1` dan belum punya PR. Urutan gabung mengikuti tumpukan, karena
   H1 memakai kode G1 (biaya terburuk, buku belanja) dan G2 (`bangunBerkas`).
   Syarat Fable sebelum #277 digabung ke `main`: spec ini diperbarui dan
   disetujui Yasir. Yang perlu diketahui sebelum gabung:
   - #277 mengubah `L3_SYSTEM`. Sesudah G2 di-deploy, menekan "Setujui" pada
     pesanan `fakta` yang laporannya dibuat sebelum G2 akan menahan pesanan itu.
   - Di jalur rujukan, penurunan saran oleh pembaca L5 selalu menahan laporan
     (#277). Belum diputuskan, tetapi tidak relevan bila jalur rujukan tidak
     dipakai lagi.
   - Badan PR #278 belum diperbarui. Ia masih menyebut rem USD 4,00 dan "tidak
     ada berkas mesin yang disentuh". Sesudah itu rem naik ke USD 9,00, dan
     aturan hitung 7 Desember mengubah `answer-text.ts`, `fact-book.ts`, dan
     `fakta-rakit.ts` di `src/lib/clinic-report/`, yang dipakai jalur `fakta`.
   - #278 ditulis sebagai alat untuk satu uji penentu, dengan catatan "Jangan
     digabung".

   *10 Desember:* amandemen ini menuju `main` lewat PR baru yang berdasar
   `main`. PR itu menggantikan #279 untuk jalan ke `main`; #279 dibiarkan apa
   adanya. Cabang `laporan-pola-yasir` kini punya PR #280 (draf, dasar
   `resep-emas-h1`). Persetujuan Yasir yang menjadi syarat #277 di atas sudah
   ada sejak 10 Desember. Kode resep emas sampai ke `main` lewat porting.
   Apakah #276, #277, #278, dan #280 digabung, atau hanya menjadi acuan
   porting, masih terbuka (A11, no. 9).
6. **Pemeriksa fakta.** Pada contoh beku, 11 dari 32 kalimat salah tidak
   ditandai (6 tidak bisa dicek, 5 lolos diam-diam). Catatan sumber per kalimat
   dari rancangan 105 tidak dibangun; pemeriksa memetakan lewat konteks.
7. **Catatan sesi di luar Git.** Diagnosis 8 Desember, pembela lawan (104),
   rancangan pemeriksa (105), praterbang (106), dan tinjauan G1/G2 (103) belum
   ada di Git. Isinya yang mengikat sudah ditulis di amandemen ini.

### A11. Perlu keputusan Yasir

1. **Amandemen ini.** Setujui tanda di A9, R-17 sampai R-24, AC-08 yang diubah,
   dan AC-09. Sesudah itu status menjadi Approved dan `specs/README.md`
   diperbarui.
2. **Putusan 8 Desember sebagai "ya".** Apakah "75-80% ... saya mulai berani
   menjual ini" dihitung sebagai "ya, saya mau mengirim ini ke klinik yang
   membayar" untuk AC-09?
3. **Syarat Kirim di website.** Usulan: Kirim tersedia bila laporan lulus R-21
   dan PDF versi itu terbuka, tanpa syarat cek fakta lulus, karena Yasir membaca
   setiap laporan. Apa yang berlaku sesudah 10 pesanan pertama?
4. **Pengamatan berlabel di resep emas.** Apakah batas 7 Desember (paling banyak
   dua, naik hanya dengan persetujuan Yasir) tetap berlaku, atau cukup dengan
   Yasir membaca laporan?
5. **Ulang per panggilan sesudah porting.** Tiga kali seperti mesin sekarang
   (R-14), atau sekali seperti alat lokal?
6. **AC-08.** Kapan, lewat jalur mana (sesudah porting, atau lebih dulu dengan
   alat lokal pada data klinik baru), dan izin biaya sekitar USD 6.
7. **Biaya per pesanan** sekitar USD 6, lawan target USD 5: diterima untuk 10
   pesanan pertama, atau dihemat dulu?
8. **PDF 204 halaman:** lampiran utuh, dipendekkan, atau dipisah?
9. **PR bertumpuk:** urutan gabung, dan apakah #278 digabung ke `main` atau
   hanya menjadi acuan porting.
10. **Catatan keputusan:** periksa tiga entri baru di `docs/DECISION_LOG.md` (7,
    8, dan 10 Desember) dan butir baru di `docs/NOW.md`. Agen menulisnya dari
    ringkasan sesi.

**Jawaban Yasir, 10 Desember 2026.** Nomor mengikuti daftar di atas. Jawaban
Yasir dengan kata-katanya sendiri ada di dalam tanda kurung.

- **No. 1, amandemen: disetujui** ("Ya"). Statusnya kini Approved, 10 Desember
  2026, oleh Yasir. Tanda di A9, R-17 sampai R-24, AC-08 yang diubah, dan
  AC-09 berlaku. `specs/README.md` belum diperbarui; itu menyusul di luar PR
  amandemen ini.
- **No. 2, putusan 8 Desember dihitung sebagai "ya, saya mau mengirim ini ke
  klinik yang membayar"** untuk AC-09, jadi AC-09 lulus. Ini hanya untuk
  laporan Nirmala itu. Laporan klinik baru tetap butuh "ya" dari Yasir sendiri
  ("Betul").
- **No. 6, AC-08:** pesanan lewat website pada klinik yang belum pernah diuji.
  Klinik mana saja boleh, dan Yasir sendiri yang memesan lewat website.
  Waktunya sesudah porting (lihat "Jalur uji klinik berikutnya" di bawah).
  Biayanya mengikuti jawaban no. 7.
- **No. 7, biaya sekitar USD 6 per pesanan: diterima untuk 10 pesanan
  pertama** ("Ya"). Kira-kira USD 1,2 untuk data dan USD 4,9 untuk laporan.
- **No. 8, PDF 204 halaman: lampiran dipisah** ("Dipisah"). Lampiran panjang
  yang berisi semua pertanyaan dan jawaban AI menjadi berkas sendiri, supaya
  laporan utama tetap pendek. Yasir menimbang harga tambahan untuk lampiran
  itu, misalnya Rp300.000. Itu masih ide harga, belum keputusan.

**Jalur uji klinik berikutnya (keputusan 10 Desember).** Uji klinik berikutnya
berjalan dari website utama, bukan dari cabang atau alat lokal. Ini menggantikan
usulan sebelumnya untuk menjalankan uji itu dengan alat lokal dari cabang
(pilihan "lebih dulu dengan alat lokal" di no. 6). Urutannya:

1. Resep emas di-porting ke mesin website. Sekarang resep itu ada di alat lokal
   `scripts/clinic-replay/resep-emas.ts`, versi terbarunya di cabang
   `laporan-pola-yasir` (PR #280).
2. Hasil porting digabung ke `main` dan di-deploy di balik saklar.
3. AC-08 lewat website utama.

**Masih terbuka sesudah jawaban 10 Desember:**

- **No. 3, syarat Kirim di website,** dan apa yang berlaku sesudah 10 pesanan
  pertama. Perlu dijawab sebelum resep emas bisa dikirim dari website.
- **No. 4, pengamatan berlabel** di resep emas.
- **No. 5, ulang per panggilan sesudah porting.** Perlu dijawab saat porting.
- **No. 9, PR bertumpuk.** Kode resep emas sampai ke `main` lewat porting, dan
  amandemen ini lewat PR sendiri yang berdasar `main`. Apakah #276, #277, #278,
  dan #280 digabung, atau hanya menjadi acuan porting, belum diputuskan.
- **No. 10, catatan keputusan.** Tidak dijawab terpisah. Entri 7, 8, dan 10
  Desember di `docs/DECISION_LOG.md` dan butir di `docs/NOW.md` ikut di PR
  amandemen ini dan bisa diperiksa di sana.
- **Harga lampiran terpisah.** Ide harga tambahan (misalnya Rp300.000) belum
  diputuskan. Begitu juga apakah lampiran itu ikut dikirim bersama laporan
  Rp249.000 selama harganya belum diputuskan.
- **Biaya sesudah 10 pesanan pertama**, dan angka gerbang biaya resep emas di
  website (R-10). Batas USD 5 per pesanan pelanggan dari 5 Desember lebih
  rendah dari biaya yang diterima untuk 10 pesanan pertama.

**Jawaban Yasir, 11 Desember 2026.** Rencana porting resep emas ke mesin
website mengajukan enam usulan. Yasir menyetujui keenamnya ("1-6 setuju").
Nomor di daftar ini adalah butir jawaban 11 Desember ("butir 4 jawaban 11
Desember"), bukan nomor pertanyaan A11 di atas. Di bagian ini, pertanyaan itu
selalu ditulis "pertanyaan A11 no. N".

1. **Uji klinik berikutnya (AC-08) adalah pesanan uji Yasir sendiri lewat
   `/uji/klinik` di `main` yang sudah di-deploy,** dengan kode uji dan email
   yang ada di daftar izin. Uji ini tidak lewat pesanan pelanggan dengan
   pembayaran (Spec 031 M4.4); jalur itu diuji terpisah.
2. **Tidak ada pesanan E5 baru.** API pesanan uji (`/api/clinic-orders`)
   menolaknya dengan pesan yang jelas, dan formulir `/uji/klinik` tidak lagi
   menawarkan E5 sebagai pesanan baru (PR porting 5). Ini lebih awal dari
   R-11, yang menulis pilihan E5 dihapus sesudah AC-08 lulus. Pesanan E5 yang
   berhenti tetap bisa dilanjutkan lewat kontrol tersendiri di formulir itu,
   dengan nomor pesanannya. Pesanan E5 yang sudah berjalan, atau yang berhenti
   lalu dilanjutkan, tetap memakai aturan tulis dan teks yang dipakainya sejak
   awal. Teks itu dibekukan khusus untuk E5, jadi aturan tulis baru resep emas
   tidak mengubahnya di tengah jalan.
3. **Ulang per panggilan sesudah porting** (menjawab pertanyaan A11 no. 5):
   satu kali ulang otomatis untuk gangguan teknis, pada putaran cron
   berikutnya. Sesudah itu pesanan menunggu Yasir menekan Lanjutkan.
4. **Batas keras USD 10 per pesanan uji resep emas.** Usulan yang dijawab
   Yasir menyangkut uji resep emas di website, jadi batas ini berlaku untuk
   pesanan uji resep emas. Pesanan uji `fakta` yang sudah ada tetap memakai
   satu kenaikan USD 10 sesudah Lanjutkan dari R-14 dan R-10, jadi totalnya
   paling banyak USD 20, sampai Yasir memutuskan lain.
5. **Klinik menerima lampiran lengkap tanpa biaya,** sebagai berkas kedua di
   tautan yang sama dengan laporan. Ini menjawab pertanyaan 10 Desember apakah
   lampiran ikut dikirim bersama laporan Rp249.000.
6. **Tanda dari pemeriksa fakta (R-20) baru ditampilkan kepada Yasir sesudah ia
   mencatat putusannya** atas laporan. Ini menyangkut kartu tinjauan (R-09).

**Masih terbuka sesudah jawaban 11 Desember:**

- **Pertanyaan A11 no. 3, syarat Kirim di website,** dan apa yang berlaku
  sesudah 10 pesanan pertama.
- **Pertanyaan A11 no. 4, pengamatan berlabel** di resep emas.
- **Pertanyaan A11 no. 9, PR bertumpuk:** digabung, atau hanya menjadi acuan
  porting.
- **Biaya sesudah 10 pesanan pertama**, dan angka gerbang biaya resep emas di
  website (R-10).
- **Lanjutkan di bawah batas keras resep emas.** R-14 dan R-10 menulis bahwa,
  bila jatah habis, Lanjutkan menaikkan batas pesanan sekali sebesar USD 10,
  sehingga totalnya paling banyak USD 20. Butir 4 jawaban 11 Desember
  menetapkan batas keras USD 10 untuk pesanan uji resep emas. Usulan kepada
  Yasir masih menunggu jawabannya, belum diputuskan: untuk pesanan uji resep
  emas, Lanjutkan hanya mengulang di dalam batas USD 10; bila batas itu
  tercapai, pesanan berhenti dan menunggu; menaikkan batas butuh persetujuan
  Yasir yang terpisah dan tegas. Ini perlu dijawab sebelum langkah mesin
  di-porting.

**Jawaban Yasir, 11 Desember 2026 (lanjutan).** Dua keputusan lagi pada hari
yang sama:

- **Lanjutkan di bawah batas keras resep emas: diputuskan.** Usulan yang
  tadinya menunggu jawaban (butir terakhir di "Masih terbuka sesudah jawaban
  11 Desember") kini berlaku seperti tertulis. Untuk pesanan uji resep emas,
  Lanjutkan hanya mengulang di dalam batas USD 10. Bila batas itu tercapai,
  pesanan berhenti dan menunggu. Menaikkan batas butuh persetujuan Yasir yang
  terpisah dan tegas. Pesanan uji `fakta` yang sudah ada tidak berubah: tetap
  satu kenaikan USD 10 sesudah Lanjutkan dari R-14 dan R-10, jadi totalnya
  paling banyak USD 20.
- **Satu kalimat di kotak "Cara kerja audit ini"** (bentuk "kotak-depan" saja)
  memakai kata-kata Yasir sendiri: "Label sumber yang berdiri sendiri,
  misalnya di baris “Sumber” atau sesudah kalimat selesai, tidak dihitung.
  Alamat situs juga tidak dihitung." Sebelumnya tertulis "atau di akhir
  kalimat". Alasannya, menurut aturan hitung 7 Desember, nama yang ditulis
  sebagai tautan di akhir kalimat tetap dihitung. Yang tidak dihitung hanya
  label sumber yang ditulis sesudah kalimatnya selesai. Bentuk bawaan
  ("lampiran-a-b") tidak berubah. Keputusan ini juga dicatat di
  `.agents/skills/laporan-klinik/references/komentar-yasir.md`.

**Masih terbuka sesudah jawaban lanjutan 11 Desember:** pertanyaan A11 no. 3
(syarat Kirim di website, dan apa yang berlaku sesudah 10 pesanan pertama),
pertanyaan A11 no. 4 (pengamatan berlabel di resep emas), pertanyaan A11 no. 9
(PR bertumpuk), dan biaya sesudah 10 pesanan pertama beserta angka gerbang
biaya resep emas di website (R-10).

## Required context

Baca berurutan:

1. `AGENTS.md`, `docs/NOW.md`.
2. `experiments/laporan-konsultan/m6-pendekatan/40-ringkasan-yasir.md`,
   `30-pendekatan.md`, `20-uji-gratis.md`.
3. Spec 031 (resep E5) dan skill `.agents/skills/laporan-klinik/`.
4. Kode: `src/lib/clinic-report/` (`count.ts`, `brands.ts`, `recipe-evidence.ts`,
   `recipe-report.ts`, `facts.ts`, `slots.ts`, `report-steps.ts`, `resume.ts`,
   `providers.ts`, `call-table.ts`), `src/lib/orders/runner.ts`,
   `src/app/api/clinic-orders/route.ts`, `src/app/uji/klinik/`.
5. Skrip uji M6: `fakta.py`, `render.py`, `cek_klaim.py`.

Tambahan untuk amandemen 10 Desember:

6. Bagian Amandemen 10 Desember di atas, dan `docs/DECISION_LOG.md` entri
   2026-12-07 sampai 2026-12-10.
7. `.agents/skills/laporan-klinik/aturan-tulis.md` dan
   `references/komentar-yasir.md` (versi terbaru ada di cabang
   `laporan-pola-yasir` sampai digabung), dan contoh emas
   `docs/content/report/acuan-bahasa/contoh-emas.md`.
8. Laporan 5 Desember: `experiments/laporan-konsultan/m5-nirmala-selesai/`.
9. Kode resep emas: `scripts/clinic-replay/resep-emas.ts`, `kasus-ekspor.ts`,
   `lanjut-lokal.ts`; `src/lib/clinic-report/cek-fakta.ts`, `fakta-berkas.ts`,
   `answer-text.ts`, `recipe-report.ts`.

Jangan memuat: arsip, Spec 029/030 selain bagian yang dirujuk di sini.

## Problem

Bukti (lihat `m4/41-kesimpulan-batch-nirmala.md`, `m6-pendekatan/20-uji-gratis.md`):

- Tiga pesanan uji engine (USD 6,74) tidak mengirim satu laporan pun; ketiganya
  berhenti di pemeriksaan lembar (L2).
- Lembar temuan Opus memuat 161 hitungan "x dari y" yang diketik model. Semua tanda
  L2 yang benar adalah salah hitung atau salah sumber; sebagian tanda palsu karena
  pemeriksa kurang data. Dua putaran perbaikan tidak membuat lembar lolos.
- Hitungan kode sendiri salah: `count.ts` menghitung nama di alamat situs
  (9 dari 70, seharusnya 7) dan melewatkan varian "Klinik Gigi Nirmala".
- Laporan yang lolos semua penjaga (M3) masih memuat tiga kesalahan isi.
- Paruh belakang rantai (L3–L7, PDF, email) belum pernah jalan di engine.

Tafsiran: masalahnya ada di cara membagi kerja (model mengetik fakta, model lain
menjaga), bukan di penyedia data atau model.

**Tambahan 10 Desember.** Sesudah spec ini dibangun, AC-07 gagal pada mutu
(A1), dan uji lokal 8 Desember menunjukkan bahwa rujukan di dalam prosa membuat
tulisan mekanis (A3). Diagnosis 8 Desember: masalah pemeriksaan fakta
diperlakukan sebagai alasan membangun ulang cara menulis, padahal mutu baca
datang dari lembar siap baca dan penulis yang menerima aturan tulis dan contoh
emas.

## Desired outcome

Pesanan uji resep klinik di website menghasilkan laporan yang **angka, kutipan,
dan sumbernya tidak bisa salah karena dibuat kode**, yang tidak pernah berhenti
karena pemeriksa model atau putaran perbaikan, dan yang sampai di email penerima
setelah Yasir menekan "Kirim".

> **Status 10 Desember 2026: Diubah** (keputusan Yasir, 8 Desember). Janji
> "tidak bisa salah karena dibuat kode" tetap berlaku untuk buku fakta, tabel,
> dan lampiran, tetapi tidak lagi untuk prosa. Hasil yang diinginkan sekarang:
> pesanan klinik menghasilkan laporan yang **Yasir mau kirim ke klinik yang
> membayar**. Tabel, lampiran, dan semua hitungan dibuat kode. Angka di prosa
> diambil penyelidik dari buku fakta dan diperiksa kode yang memberi tanda.
> Tafsir dijaga Yasir, yang membaca setiap laporan sebelum Kirim untuk 10
> pesanan pertama. Laporan tetap tidak berhenti karena pemeriksa model, dan
> sampai di email penerima setelah Yasir menekan Kirim.

## User and situation

- **Yasir**, yang menjalankan pesanan uji di `/uji/klinik` dan melepas laporan.
  Sejak 8 Desember ia membaca setiap laporan sebelum Kirim, untuk 10 pesanan
  pertama.
- **Penerima laporan** (pemilik klinik uji atau Yasir sendiri), yang membuka
  laporan dari email.

## Scope

- Satu pembersih teks dan definisi "disebut" (R-01, R-02).
- Bentuk nama klinik (R-03).
- Buku fakta (R-04).
- Lembar temuan, naskah, dan pembaca dengan rujukan (R-05 sampai R-07).
  *Diganti 8 Desember oleh R-17 sampai R-19.*
- Perakitan dan cek kode (R-08).
- Antrean lepas untuk Yasir (R-09), status menunggu Yasir (R-14), dan lepas yang
  terikat pada satu versi (R-15).
- Anggaran dan cara menjalankan paruh laporan (R-10, R-11).
- Putar ulang gratis dengan satu program (R-12).
- Pesanan uji dari data tersimpan (R-13).

Tambahan amandemen 10 Desember (Approved 10 Desember):

- Lembar siap baca, penulis dengan aturan tulis dan contoh emas, dan penyunting
  (R-17 sampai R-19), menggantikan R-05 sampai R-07.
- Pemeriksa fakta yang hanya memberi tanda, dan cek siap dibaca (R-20, R-21).
- Berkas saran sebagai bahan penyelidik (R-22).
- Jalur program dan pengamannya: sekarang alat lokal, nanti di mesin website
  (R-23).
- Bentuk laporan dari masukan Yasir 8–10 Desember (R-24).

## Non-scope

- Janji waktu kepada pelanggan (keputusan Yasir: urusan pemasaran nanti).
- Pesanan pelanggan di v2.nuave.ai dan pembayaran (Spec 031 M4.4 tetap tertunda).
- Sepuluh pesanan, lepas otomatis, dan sampel 1 dari 10.
- Skala ribuan pesanan, antrean per penyedia, atau penjadwal baru.
- Perubahan pada pengambilan data (pertanyaan, DataForSEO, Firecrawl, penjaga
  wilayah, isian A/B).
- Perubahan pada gaya dan susunan laporan E5 selain yang tertulis di sini.

## Experience

- Yasir membuat pesanan uji seperti sekarang, atau memilih "jalankan dari pesanan
  tersimpan" (R-13).
- Selama berjalan, halaman kemajuan menulis "Laporan sedang disiapkan." Tidak ada
  janji jam.
- Setelah laporan siap, Yasir menerima email "Laporan siap ditinjau" dengan tautan
  ke kartu tinjauan (R-09). Penerima belum menerima apa pun.
- Yasir menekan **Kirim**: penerima menerima email laporan dengan tautan pribadi;
  PDF versi yang dilepas diunduh dari halaman laporan (R-15). Atau **Ke bengkel**:
  mesin berhenti, laporan diselesaikan di luar engine dan dikirim manual, lalu Yasir
  menutup pesanan dengan **Tutup** (R-14).
- Selama menunggu Yasir, halaman kemajuan tetap menulis "Laporan sedang disiapkan."
- Mesin tidak pernah mengirim email "belum bisa diselesaikan" untuk pesanan resep
  ini. Pesanan yang tidak bisa dirakit masuk antrean yang sama dengan alasannya.

Tambahan amandemen 10 Desember:

- Untuk 10 pesanan pertama, Yasir membaca setiap laporan sebelum menekan Kirim.
  Kartu tinjauan memuat daftar "perlu dilihat" dari pemeriksa fakta (R-20),
  yang tidak mengubah dan tidak menahan laporan.
- Sampai porting selesai, resep emas hanya berjalan lokal (A6). Laporannya
  tidak masuk antrean dan tidak sampai ke penerima.

## Requirements

### R-01. Satu pembersih teks

> **Status 10 Desember: Diubah** (keputusan Yasir, 7 Desember; A2). Hitungan
> sebutan membaca teks hitung yang menyimpan label tautan yang menjadi bagian
> kalimat jawaban. Teks bukti dan cek kutipan tetap memakai teks tanpa label.
> Lampiran B dan gambar tiruan punya teks tampilan sendiri, dengan semua label
> tautan yang dilihat pasien; teks itu tidak pernah dipakai untuk mengecek.

Satu fungsi membersihkan teks jawaban (ChatGPT `markdown` utuh, termasuk tabel;
Ringkasan AI Google): membuang gambar, tautan catatan kaki, target tautan, alamat
situs, dan label tautan (label disimpan terpisah). Semua hitungan, paket bukti,
dan cek kutipan memakai fungsi ini. `count.ts:withoutImages` dan
`recipe-evidence.ts:cleanText` tidak lagi dipakai untuk menghitung.

### R-02. Definisi "disebut" (keputusan Yasir, 5 Desember 2026)

> **Status 10 Desember: Diubah** (keputusan Yasir, 7 Desember; A2). Nama klinik
> yang menjadi teks tautan di dalam kalimat jawaban dihitung "disebut". Label
> sumber yang berdiri sendiri, alamat situs polos, dan kartu peta tetap tidak
> masuk angka utama. Butir lain tetap.

- **Disebut** = salah satu bentuk nama yang digolongkan "klinik ini" (R-03) muncul
  di teks isi jawaban sesudah R-01.
- Dihitung terpisah, tidak masuk angka utama: kartu peta (`chat_gpt_local_businesses`,
  peta Google), label tautan, dan cabang lain dari jaringan yang sama.
- Jawaban yang gagal diambil tidak masuk penyebut dan dicatat "tidak terambil".
- Ringkasan AI Google yang tidak muncul ditulis "tidak muncul", bukan "0 dari 0".

### R-03. Bentuk nama

> **Status 10 Desember: Tetap.**

- Kode menjaring semua untaian di jawaban dan halaman yang memuat kata khas nama
  klinik (misalnya "nirmala") beserta kata di sekitarnya.
- Model (satu panggilan) menggolongkan setiap bentuk: klinik ini, cabang lain,
  klinik lain, atau bukan nama. Kode menghitung dengan daftar itu. Pesaing memakai
  cara yang sama.
- Daftar bentuk nama dan golongannya disimpan, dicetak di Lampiran A, dan tampil
  di kartu tinjauan bersama angka utama dengan dan tanpa varian.
- Kalimat yang dibuang (R-05) dan bentuk nama yang mengubah angka utama hanya
  dicatat di kartu, tidak menahan, karena setiap laporan di spec ini dilepas Yasir.
  Aturan menahan untuk keduanya ditetapkan bila lepas otomatis dibahas nanti.

### R-04. Buku fakta

> **Status 10 Desember: Tetap.** Sejak 8 Desember buku fakta dipakai sebagai
> tabel yang bisa dibaca penyelidik (R-17) dan sebagai acuan pemeriksa fakta
> (R-20), bukan sebagai kunci rujukan di dalam prosa. Tabel untuk penyelidik
> memuat merek dan "paling awal" secara lengkap; situs dari dua jawaban ke atas,
> sisanya dijumlah dan ditandai bukan nol.

Kode menghitung dari berkas kasus (R-11) satu kamus fakta. Setiap fakta punya kunci
yang bisa dibaca, nilai `[x, y]` atau nilai tunggal, dan daftar nomor bukti
penyusunnya. Kosakata minimum:

- disebut / kartu / label tautan, per mesin × pertanyaan dan per kelompok
  (bernama, tanpa nama);
- Ringkasan AI Google muncul, per pertanyaan;
- peta Google tampil dan klinik di peta, per pertanyaan;
- merek pesaing disebut, dan disebut pertama, per mesin × pertanyaan dan kelompok;
- situs atau halaman dikutip, per mesin × pertanyaan dan kelompok;
- jawaban tanpa kutipan situs;
- jumlah pertanyaan yang memunculkan klinik;
- frasa: jawaban atau halaman yang memuat tulisan persis tertentu, berupa kata
  (permintaan dari penyelidik, R-05), misalnya `{{chatgpt.frasa:gigi palsu}}`.
  Frasa yang memuat harga atau rating ditolak ("pakai harga atau rating"),
  jadi harga dan rating hanya dihitung dengan satu cara. Angka lain hanya
  boleh berupa jam atau tahun, dan dicocokkan menurut tulisannya, bukan
  nilainya ("08.00" = "08:00"). Nomor telepon belum bisa dihitung atau
  dicari: klaim tentang nomor telepon hanya lewat kutipan;
- harga dan rating: jawaban atau halaman yang menyebut satu harga atau rating,
  dihitung menurut **nilai** yang dibaca kode sekali per bukti, misalnya
  `{{jawaban.harga:650000}}` dan `{{chatgpt.rating:4,9}}`. Harga dihitung bila
  tertulis sendiri atau sebagai ujung rentang ("Rp350.000–650.000" menyebut
  Rp350.000 dan Rp650.000, bukan Rp500.000); "4,9" dan "4.9" sama.

Tabel per pertanyaan, tabel merek, daftar situs dikutip, dan Lampiran B dibuat
kode dari buku fakta, tidak ditulis model.

### R-05. Lembar temuan dengan rujukan (L1)

> **Status 10 Desember: Diganti** (keputusan Yasir, 8 Desember) oleh R-17.
> Alasan: rujukan di dalam prosa membuat tulisan mekanis dan melahirkan salah
> makna seperti "harga 9 dari 140" (A3). Yang hidup lagi di R-17 dalam bentuk
> lain: klaim "tidak tertulis" hanya dari pencarian kode, dan setiap panggilan
> muat di batas waktunya.

Opus menulis lembar seperti resep E5, dengan aturan:

- Setiap hitungan ditulis sebagai rujukan ke kunci buku fakta. Penyelidik menerima
  kamus beserta nilainya.
- Setiap kutipan ditulis sebagai nomor bukti + teks persis. Kode memastikan teks
  ada **di bukti itu** dan menulis sendiri keterangan sumbernya.
- Angka yang bukan hitungan (harga, rating, jam, jumlah ulasan) hanya lewat
  kutipan.
- Klaim "tidak ada / tidak tertulis / tidak tahu" hanya lewat permintaan pencarian;
  kode mencari di seluruh berkas kasus (halaman utuh dan jawaban). Bila ditemukan,
  klaim itu ditolak dan tempatnya dikembalikan.
- Rujukan atau permintaan yang tidak bisa dijawab kode dikembalikan ke penyelidik
  **satu kali**. Kalimat yang masih gagal dibuang kode dan dicatat di kartu
  tinjauan.
- Setiap panggilan selesai dengan selang aman di bawah batas waktunya; lembar dipecah
  bila perlu (diukur di AC-07 dan AC-08).

### R-06. Naskah laporan (L3)

> **Status 10 Desember: Diganti** (keputusan Yasir, 8 Desember) oleh R-18.
> Alasan: penulis jalur rujukan tidak menerima aturan tulis dan contoh emas
> (A3). Catatan riwayat: pada 7 Desember PR #275 memberi L3 jatah bertahap dan
> batas waktu 285 detik, dan PR #277 menambah aturan L3 serta pemicu satu tulis
> ulang (bagian 1 harus menyebut setiap prioritas). Keduanya milik jalur
> rujukan.

GLM menulis laporan dari lembar **berujukan**, dengan rujukan dan kutipan
dipertahankan apa adanya. Bila keluaran memuat rujukan yang tidak dikenal atau
hitungan yang diketik, satu kali tulis ulang; bila masih gagal, pesanan masuk
antrean (R-09) dengan alasannya.

### R-07. Satu pembaca (L5)

> **Status 10 Desember: Diganti** (keputusan Yasir, 8 Desember) oleh R-19,
> penyunting E5 dengan pasangan ganti-teks dan contoh emas. Yang tetap: satu
> kali jalan, tanpa putaran kedua.

Opus membaca naskah, lembar, dan kamus fakta sekali, lalu mengeluarkan pasangan
ganti teks untuk hal yang tidak bisa dicek kode: generalisasi, dugaan sebagai
fakta, perbandingan antar-angka yang tidak berlaku ("juga", "sama persis"),
jawaban atas keputusan pemilik. Pasangan yang membuat cek R-08 gagal dibatalkan
satu per satu. Tidak ada putaran kedua.

### R-08. Rakit dan cek kode (L7)

> **Status 10 Desember: Diubah** (keputusan Yasir, 8 Desember). Perakitan oleh
> kode tetap: tabel, lampiran, gambar tiruan, halaman, dan PDF. Untuk resep
> emas, cek di daftar "menahan" di bawah tidak menahan lagi. Cek fakta hanya
> memberi tanda (R-20), dan yang menahan hanya cek kelengkapan (R-21). Hal
> kosmetik tetap dibetulkan kode. Tambahan dari PR #277 (jalur rujukan): status
> profil Google yang diketik harus cocok dengan tabel bukti, dan tanda pisah
> diganti menurut tempatnya (pasangan yang mengapit daftar pendek menjadi
> kurung, yang lain menjadi koma). Gambar tiruan Ringkasan AI Google tidak boleh
> menahan laporan (A8).

Kode mengisi rujukan, memasang tabel dan lampiran, tiruan Ringkasan AI Google,
halaman laporan, dan PDF. Cek yang **menahan** (masuk antrean R-09):

- rujukan tidak dikenal atau berpenyebut nol;
- kutipan tidak ditemukan di bukti yang disebut;
- hitungan diketik di luar rujukan: pola "N dari M" dengan angka atau kata ("tiga
  dari lima"), dan "N jawaban / N pertanyaan / N kali" dengan angka atau kata. Bukan
  hitungan: rating ("4,8 dari 5", "rating 5 dari 5" di dalam kutipan), angka di
  dalam kutipan yang lolos cek, harga, jam, tanggal, nomor bagian;
- kata mutlak tanpa rujukannya sendiri di klausa yang sama, atau yang bertentangan
  dengan rujukan itu: "sekali pun", "tidak pernah", "tidak ada satu" butuh nilai 0;
  "selalu", "semua jawaban", "setiap jawaban" butuh nilai penuh. Klausa dipisah oleh
  titik, koma, titik koma, "sedangkan", "tetapi", "namun"; rujukan sesudah **koma
  dalam kalimat yang sama** ikut klausa sebelumnya hanya bila bagian sesudah koma itu
  berisi rujukan saja ("…, {{kunci}}."), tetapi
  rujukan dari kalimat lain tidak pernah dipinjam. Teks di dalam kutipan yang lolos
  cek tidak diperiksa kata mutlaknya;
- bagian wajib hilang (judul bernomor seperti "## 8. Lampiran A" diterima);
- PDF tidak terbuka atau lampiran hilang.

Hal kosmetik **dibetulkan kode, tidak menahan**: kata terlarang yang punya
pengganti baku, tanda pisah panjang, judul lampiran.

### R-09. Antrean lepas

> **Status 10 Desember: Diubah** (keputusan Yasir, 8 Desember). Antrean tetap.
> Tambahan: untuk 10 pesanan pertama Yasir membaca setiap laporan sebelum
> Kirim, dan kartu memuat daftar "perlu dilihat" dari R-20. Usulan syarat Kirim
> untuk resep emas: laporan lulus R-21 dan PDF versi itu terbuka, tanpa syarat
> cek fakta lulus (perlu keputusan Yasir, A11). PR #277 menambah berkas saran,
> label gabungan, label pengamatan, dan klaim yang tidak diberikan ke penulis ke
> kartu jalur rujukan. Antrean belum tersambung ke resep emas (A10).

- Setiap laporan resep, lulus atau tertahan, masuk antrean Yasir. Tidak ada
  laporan yang terkirim ke penerima tanpa **Kirim** dari Yasir.
- Kartu tinjauan memuat: judul dan cerita utama, jawaban atas keputusan pemilik,
  tiga saran dan bukti di baliknya, daftar bentuk nama (R-03), kalimat yang dibuang
  (R-05), pasangan pembaca yang dibatalkan (R-07), hasil cek R-08, biaya nyata, dan
  tautan ke laporan.
- Kartu ada di `/uji/klinik/tinjau/<nomor pesanan>`, hanya terbuka dengan kode uji
  yang sama dengan formulir `/uji/klinik`. Pemberitahuan "Laporan siap ditinjau"
  dikirim ke `NUAVE_FOUNDER_ALERT_EMAIL`, berisi nomor pesanan dan alamat kartu,
  tanpa isi laporan.
- Tombol **Kirim** (hanya bila cek R-08 lulus), **Lanjutkan** dan **Tutup** (R-14),
  dan **Ke bengkel**. Ke bengkel hanya menandai pesanan dan menghentikan mesin; laporan
  diselesaikan di luar engine seperti M5 dan dikirim manual. **Memasukkan laporan
  dari bengkel kembali ke engine di luar cakupan spec ini.**
- Waktu dari kartu dibuka sampai keputusan dicatat.
- Pemberitahuan internal "laporan terkirim" dibuat hanya sesudah layanan email
  menerima pesan.

### R-10. Anggaran

> **Status 10 Desember: Tetap** untuk jalur website. Angka gerbang di
> `call-table.ts` masih untuk jalur rujukan (PR #275 menaikkannya dari USD 9,22
> ke 9,30). Untuk resep emas angkanya perlu diganti dengan ukuran nyata saat
> porting (A6, A10). Alat lokal punya rem sendiri (A6).

- Pesanan uji dari data tersimpan (R-13) adalah **rangkaian baru**, bukan lanjutan
  pesanan lama: biaya data lama tidak dihitung, dan pesanan ini punya batas uji
  sendiri USD 10. Melanjutkan pesanan lama tetap memakai batas rangkaian yang ada.
- Saat berkas kasus dibekukan, kode menghitung apakah sisa jatah cukup untuk paruh
  laporan memakai biaya nyata terukur ditambah satu pengulangan per panggilan. Bila
  tidak cukup, pesanan masuk antrean sebelum L1.
- Angka gerbang: biaya nyata per langkah dari tabel di `call-table.ts` yang
  diperbarui dari pesanan resep ini (awal: angka `m4/40-data-produksi.md` dan
  `20-uji-gratis.md`), ditambah satu pengulangan per panggilan model.
- Sesudah itu pesanan tidak dihentikan karena biaya di tengah langkah. Satu-satunya
  rem adalah batas pesanan uji (USD 10, atau USD 20 sesudah Lanjutkan, R-14) dan
  batas harian yang ada: sebelum setiap
  panggilan, bila cadangannya akan melampaui batas, pesanan pindah ke status
  menunggu Yasir (R-14) sebelum panggilan itu, tidak gagal. Semua percobaan ulang
  dihitung.
- Cadangan per panggilan memakai perkiraan dari ukuran nyata, bukan batas atas
  yang dua kali lipat; selisih dicatat.

### R-11. Berkas kasus dan cara menjalankan paruh laporan

> **Status 10 Desember: Diubah** (keputusan Yasir, 8 Desember). Berkas kasus
> beku dan penghapusan pemeriksa Qwen tetap. Urutan untuk resep emas: bekukan
> berkas kasus → bentuk nama → buku fakta → berkas saran (R-22) → lembar (R-17)
> → koreksi lembar bila ada tanda → naskah (R-18) → penyunting (R-19) → rakit
> (R-08) → pemeriksa fakta (R-20) → siap dibaca (R-21) → antrean (R-09). Resep
> emas baru ada sebagai alat lokal, belum sebagai fungsi yang dijalankan mesin
> (R-23, A10). Jalur `fakta` di website dimatikan sejak 7 Desember (bendera
> `NUAVE_FAKTA_AC07`). Nama tanda resep untuk resep emas belum ditetapkan.

- Sesudah langkah data, kode membekukan berkas kasus: daftar catatan data pesanan
  beserta sidiknya. Paruh laporan hanya membaca berkas ini.
- Paruh laporan (R-03 sampai R-08) adalah satu fungsi TypeScript yang dijalankan
  engine langkah demi langkah; setiap panggilan model disimpan dan aman diulang.
- Urutan: bekukan berkas kasus → bentuk nama (R-03) → buku fakta (R-04) → L1 (R-05)
  → L3 (R-06) → L5 (R-07) → rakit dan cek (R-08) → antrean (R-09).
- Pemeriksa Qwen L2, L4, L6 dan putaran perbaikan L2 dihapus dari jalur resep.
- Alur ini memakai tanda resep baru pada pesanan uji (misalnya `recipe: "fakta"`).
  Pesanan dengan `recipe: "e5"` yang sudah ada tidak berubah, dan pilihan E5 di
  formulir uji dihapus sesudah AC-08 lulus. Pesanan klinik tanpa resep dan pesanan
  pelanggan biasa tidak berubah.

### R-12. Putar ulang gratis dengan satu program

> **Status 10 Desember: Tetap** sebagai syarat. Untuk resep emas, alat lokal
> sudah punya gladi (mode kering) dan putar ulang dengan model tiruan
> (`resep-emas.spec.ts`). Putar ulang sampai halaman laporan, PDF, dan email
> tiruan menyusul saat porting.

- Satu perintah (`npm run clinic:replay -- <id-pesanan>`) menjalankan fungsi R-11
  yang sama pada ekspor `.clinic-fixtures/`, sampai halaman laporan, PDF, dan email
  tiruan. Jawaban model diambil dari rekaman bila ada (pesanan yang sudah berjalan
  dengan resep ini), atau dari jawaban contoh yang disimpan bersama tes bila belum.
  Sesudah AC-07, rekaman pesanan itu menjadi set putar ulang tetap.
- Angka acuan di AC-01 (berlaku bila berbeda dengan `20-uji-gratis.md`) disimpan
  sebagai tes; setiap perubahan kode hitung harus mempertahankannya.
- Data mentah tetap di luar Git. Tes CI memakai potongan sintetis; putar ulang data
  nyata adalah gerbang lokal sebelum uji berbayar.

### R-13. Pesanan uji dari data tersimpan

> **Status 10 Desember: Tetap** (sudah dibangun dan dipakai untuk AC-07). Sejak
> 7 Desember tidak dipakai untuk mengulang uji: Yasir menolak pesanan baru lewat
> website hanya untuk mengulang, dan pesanan yang sama diteruskan secara lokal
> (A2).

Pilihan di `/uji/klinik` untuk menjalankan paruh laporan dari pesanan tersimpan,
sebagai rangkaian baru (R-10). Syarat pesanan asal: pesanan klinik dengan
`payment_kind = 'test'` (resep apa pun, status apa pun) yang langkah datanya
lengkap, dengan email pemesan yang sama. Ekspor Orange (pesanan Spec 030) hanya dipakai untuk AC-01, bukan untuk R-13.

- **Disalin:** catatan data mentah saja: pertanyaan beku, jawaban ChatGPT dan Google
  (`ask-*`), halaman dan peta situs, fakta situs, profil, volume, logo, halaman
  pilihan dan daftarnya (`recipe-page*`). Urai GLM (`recipe-parse`) boleh disalin
  karena hanya bahan bacaan, bukan sumber angka.
- **Tidak disalin, dihitung ulang:** bentuk nama, merek, hitungan, paket bukti, buku
  fakta, dan semua catatan langkah laporan.
- Tanggal pengamatan diambil dari pesanan asal.
- Tes: daftar jenis catatan yang disalin, tanggal asal terjaga, dan nol panggilan
  data (DataForSEO, Firecrawl) di buku biaya pesanan baru. Kode `resume.ts`
  sekarang ikut menyalin hasil olahan lama; itu diubah.

### R-14. Status menunggu Yasir

> **Status 10 Desember: Tetap.** Sesudah porting, keadaan berhenti resep emas
> (A6) masuk status ini. Jumlah ulang per panggilan untuk resep emas di mesin
> belum diputuskan (A11).
>
> *11 Desember:* lihat jawaban 11 Desember di A11. Ulang per panggilan untuk
> resep emas sudah diputuskan: sekali, lalu pesanan menunggu Lanjutkan (butir
> 3). Batas keras USD 10 berlaku untuk pesanan uji resep emas (butir 4).
> Kenaikan sekali sesudah Lanjutkan di bawah ini tetap berlaku untuk pesanan
> `fakta` sampai Yasir memutuskan lain. Untuk resep emas, usulan tentang
> Lanjutkan di bawah batas keras masih menunggu jawabannya.
>
> *11 Desember (lanjutan):* usulan itu sudah diputuskan (A11, jawaban lanjutan
> 11 Desember). Untuk pesanan uji resep emas, Lanjutkan hanya mengulang di
> dalam batas USD 10. Bila batas itu tercapai, pesanan berhenti dan menunggu.
> Menaikkan batas butuh persetujuan Yasir yang terpisah dan tegas. Kenaikan
> sekali di bawah ini untuk pesanan `fakta` tidak berubah.

- Pesanan resep yang tidak bisa diselesaikan mesin (data kurang lebih dari 10%,
  jatah tidak cukup, batas akan terlampaui, panggilan gagal tiga kali, cek R-08
  gagal, atau tenggat internal terlewati) masuk status **menunggu Yasir**, bukan
  gagal. Status ini menghentikan semua panggilan berbayar, menyimpan alasan, dan
  tidak terkena tenggat atau pembersihan pesanan lama.
- Dari status ini Yasir bisa: **Kirim** (bila ada laporan yang lulus R-08),
  **Ke bengkel**, atau **Lanjutkan** (menjalankan ulang dari langkah terakhir yang
  tersimpan). Bila jatah habis, Lanjutkan menaikkan batas pesanan **sekali** sebesar
  USD 10, sehingga total paling banyak USD 20 per pesanan; menekan dua kali atau
  mengulang tidak menambah lagi. Batas harian tetap berlaku.
- **Tutup**: Yasir menutup pesanan yang selesai di bengkel atau tidak dilanjutkan.
  Pesanan tertutup kembali mengikuti aturan pembersihan biasa. Tidak ada email ke penerima dari
  status ini.
- Tenggat internal pesanan uji (4 jam) hanya berlaku sampai pesanan masuk status
  ini; sesudahnya tenggat dan pembersihan pesanan lama tidak berlaku sampai Yasir
  menekan Kirim atau Tutup.
- Untuk pesanan resep ini, `failOrder` dan email "belum bisa diselesaikan" tidak
  dipakai pada kegagalan mana pun (`clinic_data_missing`, `order_limit`,
  `clinic_step_failed`, tenggat, `report_held`, dan `region_mismatch`). Wilayah
  tanpa cabang juga masuk status ini dengan alasannya, sebelum pertanyaan dikirim;
  memilih wilayah lain di luar cakupan.
- Tes: lihat AC-05.

### R-15. Lepas terikat pada satu versi

> **Status 10 Desember: Tetap.**

- Setiap laporan yang dirakit punya nomor versi. **Kirim** melepas versi yang
  sedang ditinjau Yasir, dan hanya Yasir yang bisa menekannya.
- Tautan pribadi untuk versi itu dibuat **sekali**, sebelum email dikirim, dan
  dipakai ulang oleh setiap percobaan ulang. Klik ganda atau pemulihan sesudah
  gangguan tidak membuat email atau tautan kedua.
- Email berisi tautan pribadi; PDF versi yang dilepas bisa diunduh dari halaman
  laporan. Jalur klinik sekarang (`pdf: false`) diubah untuk ini.

### R-16. Data yang gagal diambil

> **Status 10 Desember: Diubah** (komentar Yasir, 8 Desember: "Ini tidak perlu
> ada di laporan. Ini teknis dan dapur."). Daftar jawaban, profil, atau halaman
> yang gagal diambil tidak dimuat di laporan. Satu kegagalan yang mengubah arti
> sebuah angka disebut dalam satu kalimat, di tempat angka itu dibahas (R-24).
> Yang tetap: kalimat model tidak boleh menyatakan sesuatu "tidak ada" atau
> memberi saran berdasarkan data yang gagal diambil. Pada resep emas, pemeriksa
> fakta menandai status profil yang bertentangan dengan catatan profil dan
> klaim ketiadaan yang ditemukan pencarian kode (R-20).

Jawaban, profil, atau halaman yang gagal diambil hanya muncul sebagai kalimat baku
di bagian batasan, dibuat kode. Kalimat model tidak boleh menyatakan sesuatu "tidak
ada" atau memberi saran berdasarkan data yang berstatus gagal diambil; R-05
(pencarian) menolaknya.

### Requirement baru, amandemen 10 Desember (Approved 10 Desember)

R-17 sampai R-24 menuliskan arah yang disetujui Yasir pada 8 Desember (A4)
dan yang sudah dibangun di alat lokal (A6). Sampai porting, R-17 sampai R-22
hanya berjalan di alat lokal.

### R-17. Lembar siap baca dari penyelidik (menggantikan R-05)

Penyelidik (Opus, dengan teks sistem dan setelan panggilan penyelidik E5)
menulis lembar temuan dalam kerangka E5, dengan angka biasa, bukan kunci
rujukan.

- **Bahan:** paket bukti E5; tabel buku fakta yang bisa dibaca (R-04); berkas
  saran (R-22); catatan potongan cuplikan dan pencarian kode per halaman; contoh
  emas.
- **Bagian dari kode:** data laporan, klinik dan profil Google-nya, masukan
  pengelola, angka ringkasan, dan penanda tabel.
- **Bagian dari penyelidik**, hanya yang perlu pertimbangan, dalam panggilan
  kecil: rencana berupa daftar pertanyaan dan kerangka, bukan kesimpulan;
  temuan, tiga per panggilan, sesuai kerangka; "Klinik yang kami periksa" dan
  "Siapa yang disebut" dengan satu atau dua pembanding; tiga hal yang perlu
  dikerjakan; cek ulang dan hal yang belum menjadi prioritas; lalu judul dan
  cerita utama paling akhir, dari semua yang sudah ditulis. Kode memasang
  cerita itu di depan lembar.
- Setiap hitungan diambil dari tabel buku fakta, tidak dihitung sendiri. Klaim
  "tidak tertulis" hanya berdasar pencarian kode per halaman. Penilaian diberi
  tanda, paling banyak sekali per temuan dan per alasan, tidak pada fakta.
- Sesudah lembar dirakit, kode mencocokkan hitungannya dengan buku fakta. Bila
  ada tanda, satu panggilan koreksi. Koreksi yang gagal tidak menghentikan
  jalan; lembar asli dipakai dan ringkasan mencatatnya.
- Nomor bukti hanya ada di lembar, tidak sampai ke laporan. Catatan sumber per
  kalimat dari rancangan 105 tidak dipakai (A10).
- Setiap panggilan harus muat di batas waktunya (R-23).

### R-18. Penulis dengan aturan tulis dan contoh emas (menggantikan R-06)

- Penulis (GLM) menerima aturan tulis (`aturan-tulis.md`), lembar tanpa nomor
  bukti, dan contoh emas, seperti jalur E5 (`recipe-report.ts`). Ia menulis
  satu naskah dalam beberapa panggilan kecil berurutan; tiap panggilan melihat
  bagian yang sudah ditulis.
- **Urutan yang menang:** komentar Yasir, lewat aturan tulis, menang atas
  contoh emas. Contoh emas mengisi yang belum diatur. Fakta dan angka tidak
  pernah diambil dari contoh emas (A5).
- Penulis tidak menulis tabel kode, bagian 8, daftar isi, atau lampiran.
  Penanda tabel disalin, lalu kode memasang tabelnya. Tabel yang ditulis
  penulis sendiri dibuang.
- Penulis menulis apa yang dilakukan AI dan apa yang tertulis di halaman, tanpa
  janji sebab-akibat.
- Upaya berpikir penulis "low" (A6). Tidak ada tulis ulang karena isi.

### R-19. Penyunting (menggantikan R-07)

- Penyunting (Opus) bekerja seperti L5 resep E5: ia mengirim pasangan
  ganti-teks, dan kode menerapkannya dengan pencocokan yang longgar pada spasi
  dan tanda petik.
- Penyunting bekerja dalam dua paruh. Tiap paruh membaca seluruh naskah dan
  diminta menyelaraskan istilah dan nada. Penyunting menerima contoh emas dan
  boleh membetulkan pelanggaran aturan kata.
- Tidak ada putaran kedua. Pasangan yang tidak ditemukan dicatat.
- Bila satu paruh gagal teknis dua kali, laporan tetap dirakit dari naskah, dan
  ringkasan mencatatnya. Tanpa satu pun suntingan, statusnya SIAP DIBACA (TANPA
  PENYUNTING).

### R-20. Pemeriksa fakta yang hanya memberi tanda

- Sesudah laporan dirakit, kode (`cek-fakta.ts`) memeriksa tiap kalimat:
  - hitungan "x dari y": nilainya berbeda dari buku fakta, atau hanya cocok
    dengan ukuran lain (misalnya situs dikutip, bukan nama disebut);
  - kutipan bertanda petik: tidak ditemukan, atau ditemukan di sumber lain;
  - harga, jam, rating, dan jumlah ulasan: tidak ada di bukti yang disebut;
  - status profil Google: bertentangan dengan catatan profil;
  - klaim ketiadaan: pencarian kode menemukannya.
- Kalimat berangka yang tidak bisa dipetakan dihitung dan didaftar terpisah
  sebagai "tidak bisa dicek otomatis". Itu bukan tanda salah.
- Hasilnya daftar "perlu dilihat". Tidak ada yang diterapkan ke laporan, dan
  tidak ada yang menahan, paling sedikit untuk 10 pesanan pertama. Di website,
  daftar itu tampil di kartu tinjauan (R-09).
- Yang tidak dijanjikan tertangkap: tafsir dan sebab-akibat, generalisasi,
  fakta benar di cerita yang salah, kesalahan aturan hitung di buku fakta
  sendiri, dan saran yang sudah dikerjakan klinik di tempat yang tidak dibaca
  kode. Pagar untuk semua itu adalah Yasir yang membaca setiap laporan sebelum
  Kirim.

### R-21. Siap dibaca

Cek kelengkapan oleh kode. Untuk resep emas, cek ini satu-satunya yang menahan.
Laporan SIAP DIBACA hanya bila:

- ada judul dan bagian 1 sampai 7;
- tabel pertanyaan, merek, situs, dan profil dari kode ada, tanpa salinan ganda
  (tabel pertanyaan satu per kelompok pertanyaan), dan semua pertanyaan ada di
  tabel pertanyaan;
- tabel buatan penulis tidak tertinggal;
- bagian 6 memuat tiga hal, dan ketiganya berisi;
- Lampiran A dan Lampiran B ada;
- tidak ada sisa penanda, rujukan `{{…}}`, kunci buku fakta, tanda dalam kurung
  siku, teks pengganti, atau catatan sumber.

Bila bagian 1 tidak menyebut ketiga hal, kode menambah satu baris penutup
berisi judul Hal 1 sampai 3 dan mencatatnya. Isi yang pendek, judul hal keempat,
dan susunan kata di bagian 1 menjadi catatan untuk pembaca, tidak menahan.
Gambar tiruan Ringkasan AI Google tidak termasuk syarat ini. Bila syarat tidak
terpenuhi, statusnya TERHENTI dengan alasannya. Daftar bagian ini ikut berubah
bila bentuk laporan berubah (R-24).

### R-22. Berkas saran sebagai bahan

- Kode membangun satu berkas untuk tiap kekurangan yang terukur di kasus beku,
  sebelum saran ditulis (`fakta-berkas.ts`, PR #277). Jenisnya sekarang: harga
  tidak terbaca di halaman layanan, jam buka situs dan profil Google berbeda,
  dan deskripsi profil Google tanpa kata layanan.
- Isi berkas: inti yang terbukti dan jejak pencarian kode, pertanyaan pasien
  yang terdampak, posisi klinik, pesaing yang lebih sering disebut, calon
  kutipan, apa kata AI tentang klinik sekarang, kekuatan klinik, dan keadaan
  sasaran.
- Di resep emas, berkas adalah bahan penyelidik. Penyelidik memilih dan
  menulis tiga hal dengan pertimbangannya sendiri, dan wajib menimbang setiap
  berkas. Berkas yang tidak dijadikan salah satu dari tiga hal disebut di
  "Hal-hal yang belum menjadi prioritas", dengan alasannya.
- Batas dari keputusan 7 Desember (paling banyak dua pengamatan berlabel, naik
  menjadi prioritas hanya dengan persetujuan Yasir) dibangun untuk jalur
  rujukan. Untuk resep emas belum diputuskan (A11).

### R-23. Jalur program dan pengamannya

- Resep emas berjalan sebagai jalur program: dari data mentah sampai laporan,
  tanpa agen yang membetulkan di tengah jalan.
- Sekarang jalur ini berupa alat lokal (A6). Sesudah porting, mesin website
  menjalankan langkah yang sama dan mempertahankan pengamannya: batas 240 detik
  per panggilan dengan tanda di atas 192 detik; gladi sebelum uji berbayar;
  rem yang dicek sebelum setiap panggilan dengan biaya terburuk; setiap jawaban
  disimpan dan aman diulang; ulang hanya untuk gangguan teknis; dan status akhir
  yang tegas.
- Keadaan berhenti di website masuk status menunggu Yasir (R-14), tanpa email
  gagal.

### R-24. Bentuk laporan dari masukan Yasir

- Laporan mengikuti `aturan-tulis.md` terbaru. Berkas itu (di cabang
  `laporan-pola-yasir`) memperlakukan format angka, nama, judul bagian, dan
  urutan bagian sebagai ketetapan, dan arahan gaya di bagian 13 sebagai pola
  yang ditimbang per klinik, sesuai arahan Yasir (A8).
- Perubahan yang menyentuh rakitan kode: baris "Audit <tanggal>"; kotak "Cara
  kerja audit ini" sebelum Jawaban singkat, yang mengambil isi Lampiran A lama
  tanpa daftar data yang gagal diambil; sel dan kepala kolom tabel pertanyaan;
  satu lampiran berisi pertanyaan dan jawaban lengkap; catatan kaki alamat
  sumber; dan jarak antarparagraf (tampilan).
- Keadaan: dikerjakan di cabang `laporan-pola-yasir`. R-08, R-16, R-21, dan
  AC-04 ikut disesuaikan saat cabang itu digabung.
- *10 Desember:* lampiran yang berisi semua pertanyaan dan jawaban AI dipisah
  dari laporan utama menjadi berkas sendiri, supaya laporan utama tetap pendek
  (A11, no. 8). Harga tambahan untuk lampiran itu belum diputuskan.

## Failure and recovery

| Keadaan | Perilaku |
|---|---|
| Lebih dari 10% jawaban gagal diambil sesudah diulang | menunggu Yasir (R-14) sebelum L1 |
| Jatah tidak cukup saat berkas dibekukan, atau batas akan terlampaui | menunggu Yasir sebelum panggilan berikutnya |
| Panggilan model gagal teknis | diulang (paling banyak 3 kali per panggilan); lalu menunggu Yasir dengan alasan |
| Tenggat internal terlewati | menunggu Yasir, tidak gagal |
| Wilayah tanpa cabang | menunggu Yasir sebelum pertanyaan dikirim, tanpa email |
| Rujukan gagal sesudah satu pengembalian | kalimat dibuang, dicatat di kartu |
| Cek R-08 gagal | antrean; tombol Kirim tidak tersedia; Ke bengkel |
| Email gagal atau proses berhenti sesudah email | dicoba ulang dengan tautan dan kiriman yang sama (R-15); pemberitahuan "terkirim" hanya sesudah diterima layanan email |

*Status 10 Desember:* baris "Rujukan gagal sesudah satu pengembalian" hanya
berlaku untuk jalur rujukan (diganti 8 Desember). Baris "Cek R-08 gagal" untuk
resep emas berarti tidak lulus R-21; tanda pemeriksa fakta tidak menahan.

Tambahan untuk resep emas di alat lokal (A6). Sesudah porting, keadaan yang
menghentikan jalan masuk status menunggu Yasir (R-14).

| Keadaan | Perilaku di alat lokal |
|---|---|
| Gladi gagal (keluaran di atas 55% batas, di atas 150 detik, atau batas tidak muat di 240 detik) | mode bayar tidak mulai |
| Rem akan terlampaui | berhenti sebelum panggilan itu |
| Gangguan teknis pada satu panggilan | diulang sekali; dua kali gagal berarti TERHENTI, dan langkah itu butuh `--ulang-teknis` |
| Gangguan sebelum ada tagihan | tidak dicatat sebagai belanja |
| Koreksi lembar gagal | lembar asli dipakai; ringkasan mencatatnya |
| Satu paruh penyunting gagal dua kali | laporan dirakit dari naskah; ringkasan mencatatnya |
| Laporan tidak lengkap (R-21) | TERHENTI dengan alasannya; perintah gagal |
| Tanda pemeriksa fakta | daftar "perlu dilihat"; laporan tidak diubah dan tidak ditahan |

## Evidence, data, privacy, and cost

- Data mentah penyedia tetap di `clinic_records` dan `.clinic-fixtures/` (di luar
  Git). Kartu tinjauan hanya untuk Yasir.
- Tidak ada data pribadi baru yang dikumpulkan.
- Perkiraan biaya per pesanan USD 3,5–4,5 (data 0,74 + urai 0,39 + bentuk nama
  ±0,06 + L1 ±2,1 + L3 ±0,04 + L5 0,5–1,0). Ini perkiraan; angka nyata dicatat.
  *Status 10 Desember: diganti oleh angka terukur.* Jalur rujukan pada AC-07:
  USD 2,13 untuk pesanan dari data tersimpan. Resep emas pada 8 Desember: USD
  4,73 untuk paruh laporan (penyelidik 3,42, penulis 0,16, penyunting 1,15).
  Dengan data ±USD 1,2, satu pesanan baru sekitar USD 6 (A6, A10).
- Uji berbayar hanya dengan izin Yasir, satu per satu (AC-07, AC-08, AC-09).

## Acceptance criteria

### Gratis (sebelum uji berbayar)

- **AC-01. Hitungan.** Dengan daftar bentuk nama yang disimpan sebagai berkas tes
  (bukan panggilan model), buku fakta TypeScript pada ekspor Nirmala (NV-P93ZQN) dan
  Orange menghasilkan angka acuan `20-uji-gratis.md`: Nirmala tanpa nama 15 dari 70
  (7 dari 70 tanpa varian), Ringkasan AI Google 6 dari 30, ortodonti 3 dari 5,
  CariBisnis N1 5 dari 5, Damessa P2 5 dari 5, FDC 44 dari 70 (jawaban `C-H1-5`
  hanya memuat FDC di kartu, jadi tidak dihitung: contoh tetap bahwa R-02 juga
  berlaku untuk pesaing); Orange 35 dari 36 sel tabel E5 sama, dan sel ke-36
  (Ringkasan AI Google, "... menerima asuransi apa saja") 4 dari 5 karena sebutan
  kelima hanya label tautan.
  *Status 10 Desember: Diubah* (aturan hitung 7 Desember). Sebutan kelima di sel
  ke-36 ditulis sebagai teks tautan di dalam kalimat jawaban (G-N4-2), jadi kini
  dihitung: sel itu 5 dari 5, dan Orange sama dengan tabel E5 di 36 dari 36 sel.
  Angka Nirmala di atas tidak berubah. `scripts/clinic-replay/fact-book.spec.ts`
  pada ekspor: 18 tes lulus (10 Desember, cabang `resep-emas-h1`).
- **AC-02. Kesalahan lama, satu per satu.** Pada putar ulang, setiap kesalahan di
  bawah dimasukkan dengan sengaja ke lembar atau naskah contoh, dan hasilnya harus
  seperti tertulis:

  | Kesalahan | Sumber | Aturan | Hasil yang diharapkan |
  |---|---|---|---|
  | "9 dari 70" (alamat situs ikut terhitung) | `m5-nirmala-selesai/README.md` | R-01, R-05 | tidak bisa ditulis: hitungan hanya lewat rujukan, rujukan bernilai 7/15 |
  | "biaya scaling 3 dari 5 sebagai Klinik Gigi Nirmala" (seharusnya 5) dan daftar buktinya | `m4/38-lanjutan-tertahan-l2.md` tanda 2–3 | R-03, R-04 | tidak bisa ditulis; rujukan bernilai 5 dari 5 |
  | "kartu klinik tidak memuat Nirmala" | `m4/38` tanda 4 | R-04 (kartu) | tidak bisa ditulis; rujukan kartu bernilai sebenarnya |
  | "ortodonti 4 dari 5" (seharusnya 3) | `20-uji-gratis.md` | R-05 | tidak bisa ditulis |
  | "satu jawaban memakai Rp269.000" (seharusnya dua) | `m3-nirmala/pembaca-kedua-fable.md` no. 2 | R-04 (harga), R-08 | hitungan diketik ditahan; rujukan `harga:269000` bernilai 2 |
  | Kutipan situs ditulis sebagai kalimat ChatGPT | Spec 031 §5 | R-05, R-08 | ditahan: kutipan tidak ada di bukti yang disebut |
  | "Artikel Espos terpotong" / "kami tidak tahu dari mana Rp12.000.000" | `m5` README; `m3` no. 1 | R-05 (pencarian) | permintaan ditolak, tempat teks dikembalikan |
  | "Kami tidak menemukan profil Google" padahal data kita gagal | `m3` no. 3 | R-02 (gagal diambil), R-16 | kalimat baku batasan saja; tidak boleh jadi saran |
  | "Ringkasan AI Google tidak menyebut sekali pun", rujukan 6 dari 30; "selalu" 0 dari 5; "tidak pernah" 5 dari 5; "Klinik selalu disebut" tanpa rujukan | `20-uji-gratis.md`, `52-astra-spec032-r2.md` | R-08 (kata mutlak) | ditahan; "tidak pernah" dengan 0 dari 5 tidak ditahan; "A selalu disebut (5 dari 5), B tidak pernah disebut (0 dari 5)" tidak ditahan; "Klinik selalu disebut. {{rujukan}} jawaban memuat harga." ditahan (rujukan kalimat lain tidak dipinjam); "Klinik selalu disebut, {{harga}} jawaban memuat harga." ditahan walaupun rujukan harga bernilai 5 dari 5 (bagian sesudah koma bukan rujukan saja); kata mutlak di dalam kutipan ("klinik selalu buka sampai 21.00") tidak ditahan |
  | "ChatGPT menjawab dari data peta"; "juga" dan "sama persis" yang tidak berlaku | `m5` README; `20-uji-gratis.md` | **dikecualikan dari kode** | tugas pembaca R-07 dan Yasir; kalimat bertanda dugaan tampil di kartu |

  *Status 10 Desember: Sebagian diganti* (8 Desember). Hasil "tidak bisa
  ditulis" dan "ditahan" bergantung pada rujukan di dalam prosa dan cek yang
  menahan, jadi tidak berlaku untuk resep emas. Untuk resep emas, kesalahan
  sejenis diuji sebagai tanda pemeriksa fakta (R-20), lewat 70 contoh beku dari
  agen lain: 0 dari 30 kalimat benar ditandai, 21 dari 32 kalimat salah
  tertangkap, 6 lolos sebagai "tidak bisa dicek", dan 5 lolos diam-diam (A4).
  Baris terakhir tabel tetap: tafsir adalah tugas Yasir.

- **AC-03. Uji fakta Astra.** Satu jawaban dihapus dari berkas: penyebut turun.
  Sumber dua kutipan ditukar: cek menahan.
  *Status 10 Desember: Diubah* (8 Desember). Penyebut yang turun tetap diuji.
  Untuk resep emas, sumber kutipan yang ditukar diberi tanda (R-20), tidak
  ditahan.
- **AC-04. Pengiriman.** Dari laporan Nirmala tersimpan, putar ulang sampai halaman
  pribadi, PDF, dan email tiruan; proses diputus sesudah PDF dan sesudah email lalu
  dilanjutkan: satu email, tautan tetap berlaku, PDF terbuka dengan kedua lampiran,
  nol panggilan data atau model.
  *Status 10 Desember: Tetap.* Harus lulus juga untuk resep emas sesudah porting.
  "Kedua lampiran" mengikuti bentuk laporan R-24.
- **AC-05. Antrean dan status menunggu.** Dalam mode sintetis: laporan lulus dan
  laporan tertahan sama-sama masuk antrean; Kirim tidak tersedia untuk yang
  tertahan; penerima tidak menerima apa pun sebelum Kirim; tidak ada email "gagal".
  Data kurang, jatah habis, dan tenggat terlewati berakhir di menunggu Yasir tanpa
  panggilan berbayar sesudahnya; wilayah tanpa cabang berhenti sebelum pertanyaan
  dikirim; Lanjutkan berjalan dari langkah terakhir dan batas naik sekali saja
  (klik ganda tidak menambah); Ke bengkel menghentikan mesin tanpa email ke
  penerima; Tutup mengembalikan pesanan ke aturan pembersihan; kartu menolak akses
  tanpa kode uji.
- **AC-05b. Satu kiriman per versi.** Kirim ditekan dua kali, dan proses diputus
  sesudah layanan email menerima pesan lalu dilanjutkan: penerima mendapat satu
  email, tautannya membuka versi yang dilepas, dan PDF versi itu bisa diunduh dan
  dibuka dari sisi penerima.
  *Status 10 Desember (AC-05 dan AC-05b): Tetap.* Harus lulus juga untuk resep
  emas sesudah porting. "Tertahan" berarti tidak lulus R-21. Kartu juga harus
  menampilkan daftar "perlu dilihat" (R-20).
- **AC-06. Alur gratis.** Putar ulang paruh laporan pada berkas kasus Nirmala dengan
  jawaban model contoh (bukan model sungguhan): daftar bentuk nama yang disimpan
  sebagai berkas tes, lembar contoh berujukan (berangkat dari
  `m6-pendekatan/uji3/lembar-rujukan.md`), naskah dan pasangan pembaca contoh, berjalan dari berkas kasus sampai
  PDF dan email tiruan tanpa campur tangan. Batas waktu panggilan diukur di AC-07
  dan AC-08, bukan di sini. Tanda kata mutlak pada lembar contoh dihitung dan dibaca satu per
  satu; tanda palsu dicatat dan aturannya dibetulkan sebelum AC-07.
  *Status 10 Desember: Diubah* (8 Desember). Untuk resep emas, alur gratisnya
  adalah gladi (mode kering) dan putar ulang dengan model tiruan di
  `scripts/clinic-replay/resep-emas.spec.ts`. Pemeriksaan praterbang 106 juga
  memutar ulang seluruh jalur dengan model tiruan yang menjawab dari lembar dan
  laporan 5 Desember, dan hasilnya SIAP DIBACA. Putaran sampai PDF dan email
  tiruan menyusul saat porting.
- **AC-06b.** `npm run verify` lulus. *Status 10 Desember: Tetap.*

### Berbayar (masing-masing dengan izin Yasir)

- **AC-07. Uji rujukan lewat website** (±USD 4, rangkaian baru dengan batas USD 10):
  pesanan uji dari data Nirmala tersimpan (R-13). Lulus bila:
  - nol hitungan diketik model di lembar dan naskah akhir;
  - ≥95% rujukan dikenal pada kiriman pertama penyelidik;
  - pembaca kedua (Fable atau Astra) menilai lembar tidak lebih dangkal daripada
    lembar NV-P93ZQN, mencocokkan 20 fakta acak ke data mentah dengan nol selisih,
    dan nol kesalahan isi dari daftar jenis kesalahan E5;
  - laporan sampai di antrean dan, setelah Kirim, di email penerima;
  - biaya nyata dan waktu tiap langkah tercatat, dan tidak ada panggilan model yang
    memakai lebih dari 80% batas waktunya (bila ada, lembar dipecah sebelum AC-08).
    Batas waktu panggilan 240 detik, jadi setiap panggilan selesai dalam ≤192 detik,
    diukur sejak permintaan dikirim sampai jawaban lengkap diterima; percobaan yang
    melewatinya tetap dihitung walaupun jawabannya tersimpan (keputusan Astra,
    `m6-pendekatan/91-astra-batas-waktu.md`);
  - nol panggilan DataForSEO atau Firecrawl, dan tanggal pengamatan sama dengan
    pesanan asal.

  *Status 10 Desember: Selesai 7 Desember, gagal* (A1). Lulus: 137 dari 137
  rujukan dikenal; semua panggilan di bawah 192 detik; PDF terbuka dengan
  Lampiran A dan B. Gagal: 20 fakta acak 19 dari 20; laporan tanpa saran utama.
  Biaya USD 2,13. AC-07 tidak diulang lewat website (keputusan Yasir, 7
  Desember); uji mutu berikutnya adalah AC-09.
- **AC-08. Satu pesanan baru ujung ke ujung** (±USD 5): klinik yang belum pernah
  diuji, dari formulir sampai email sesudah Kirim. Kriteria mutu sama dengan AC-07;
  Yasir menilai laporan setara E5 Orange.

  *Status 10 Desember: Diubah* (8 Desember). Usulan bunyi baru: satu pesanan
  baru dengan resep emas, pada klinik yang belum pernah diuji, dari formulir
  sampai email sesudah Kirim. Syarat mutu hanya satu: Yasir menjawab "ya, saya
  mau mengirim ini ke klinik yang membayar". Sesudah ia menjawab, ia menerima
  daftar "perlu dilihat" dan hasil cek 20 fakta acak ke data mentah. Biaya
  nyata dan waktu tiap langkah tercatat, dan panggilan di atas 192 detik ditandai
  sebagai risiko. Perkiraan: data ±USD 1,2 dan laporan ±USD 4,7. Belum
  dijalankan; kapan dan lewat jalur mana perlu keputusan Yasir (A11).

  *Status 10 Desember: Diubah lagi* (jawaban Yasir, A11). Bunyi usulan 8
  Desember di atas kini berlaku, karena amandemen disetujui. Tambahannya:
  - jalurnya website utama, bukan cabang atau alat lokal. Sebelum uji ini,
    resep emas di-porting ke mesin website, digabung ke `main`, dan di-deploy
    di balik saklar;
  - kliniknya klinik mana saja yang belum pernah diuji, dan Yasir sendiri yang
    memesan lewat website;
  - syarat mutunya "ya" dari Yasir untuk laporan klinik itu sendiri. Putusannya
    atas laporan Nirmala (AC-09) tidak berlaku untuk AC-08;
  - biaya sekitar USD 6 per pesanan (data ±USD 1,2, laporan ±USD 4,9) diterima
    untuk 10 pesanan pertama.

  Belum dijalankan.

- **AC-09. Uji jalur program pada data tersimpan** (amandemen 10 Desember; izin
  Yasir 8 Desember). Satu laporan Nirmala penuh dengan resep emas, dari data
  mentah pesanan 70bd8f53…, dengan kunci kejujuran yang diterima 8 Desember:
  - kode dan instruksi dibekukan dalam satu commit sebelum panggilan berbayar;
  - tidak ada jawaban model tersimpan yang dipakai, hanya data mentah dan
    hitungan kode;
  - ulang hanya untuk gangguan teknis, sekali, dengan aturan yang sudah ada di
    kode;
  - tidak ada suntingan tangan atau agen, dan hanya satu naskah;
  - batas 240 detik per panggilan, dan panggilan di atas 192 detik dicatat
    sebagai risiko jalur website;
  - Yasir membaca keluaran mentah dengan tabel dan lampiran terpasang; daftar
    "perlu dilihat" diberikan sesudah ia menjawab.

  Lulus bila Yasir menjawab "ya, saya mau mengirim ini ke klinik yang
  membayar". Bila lulus, hasilnya dibaca "tulisan otomatis lulus", bukan "siap
  untuk pelanggan". Bila ia menjawab "tidak", aturan berhenti berlaku (A4).

  *Hasil, 8 Desember* (A7): commit `05cd90a`, SIAP DIBACA, 16 panggilan
  semuanya pada percobaan pertama, terlama 106 detik, USD 4,73. Putusan Yasir:
  "Ini jauh lebih baik dari berbagai usaha sebelumnya" dan "75-80% dari standar
  ideal saya, tapi saya mulai berani menjual ini". Dicatat sebagai lulus,
  menunggu konfirmasi Yasir bahwa putusan itu adalah "ya" (A11).

  *Status 10 Desember: Lulus.* Yasir menegaskan bahwa putusan 8 Desember
  dihitung sebagai "ya, saya mau mengirim ini ke klinik yang membayar" untuk
  AC-09. Ini hanya untuk laporan Nirmala itu. Laporan klinik baru tetap butuh
  "ya" dari Yasir sendiri ("Betul"). Hasilnya tetap dibaca "tulisan otomatis
  lulus", bukan "siap untuk pelanggan".

Bila AC-07 gagal karena mutu lembar turun, jalan mundur: penyelidik menulis bebas,
kode mengganti setiap hitungan dengan nilai buku fakta yang cocok (subjek,
pertanyaan, mesin) dan menahan yang tidak bisa dipetakan. Perubahan ini butuh
keputusan Yasir.

*Status 10 Desember: Diganti* (keputusan Yasir, 8 Desember). Jalan mundur ini
dipakai dalam bentuk lain (A4). Penyelidik menulis dengan angka biasa dari
tabel buku fakta, kode tidak mengganti hitungan, dan pemeriksa fakta hanya
memberi tanda (R-20).

## Open questions

Tidak ada yang menahan pembangunan. Dicatat untuk nanti: janji waktu ke pelanggan;
lepas otomatis dan sampel; sepuluh pesanan; skala.

*Status 10 Desember:* pekerjaan terbuka ada di A10, dan hal yang perlu
keputusan Yasir di A11. Janji waktu ke pelanggan, lepas otomatis dan sampel,
dan skala tetap dicatat untuk nanti. "Sepuluh pesanan" kini terikat keputusan 8
Desember: Yasir membaca setiap laporan sebelum Kirim untuk 10 pesanan pertama.
Yang belum diputuskan adalah apa yang berlaku sesudah itu.

## Implementation notes

- Mekanisme penanda Spec 030 (`slots.ts`: `{F12}`, `{E07:"…"}`) boleh dipakai ulang,
  tetapi kunci harus bisa dibaca penyelidik dan angkanya berasal dari buku fakta R-04,
  bukan dari `count.ts` lama. *Status 10 Desember: tidak berlaku untuk prosa
  resep emas* (R-17, R-18). Penanda tabel (`[[tabel:…]]`) tetap dipakai.
- Skrip M6 (`fakta.py`, `render.py`) adalah acuan perilaku, bukan kode produksi.
- Urutan bangun yang disarankan: R-01/R-02/R-04 + AC-01..03 → R-08/R-09 + AC-04/05
  → R-03, R-05..R-07, R-10..R-13 + AC-06 → AC-07 → AC-08.
- **Amandemen 10 Desember, urutan yang disarankan:** (1) Yasir memutuskan hal di
  A11; (2) gabung #276, #277, #278 berurutan, lalu amandemen ini dan cabang
  `laporan-pola-yasir`; (3) porting resep emas ke mesin (R-23), dengan AC-04,
  AC-05, AC-05b, dan AC-06 pada resep baru; (4) AC-08. Alat lokal
  (`resep-emas.ts`) adalah acuan perilaku untuk porting.
  *Status 10 Desember:* langkah (1) sudah, kecuali pertanyaan yang masih
  terbuka di A11. Amandemen ini menuju `main` lewat PR sendiri dan tidak
  menunggu tumpukan. Urutan berikutnya: porting resep emas ke mesin website,
  dengan acuan `resep-emas.ts` di cabang `laporan-pola-yasir` (PR #280); gabung
  ke `main`; deploy di balik saklar; lalu AC-08 lewat website utama. Nasib
  #276, #277, #278, dan #280 menunggu jawaban A11 no. 9.

## Verification record

- **PR E1 (6 Desember 2026), tabel bukti.** Satu tabel bukti dari berkas kasus
  beku (`evidence-table.ts`): `C-`, `G-`, `H-` (halaman resep), `P-` (profil),
  dengan teks utuh, jenis sumber, label, dan status ambil (`terambil`, `gagal`,
  `tidak_muncul`). Cek kutipan, fakta `frasa`, dan pencarian (`cari`) hanya
  membaca tabel ini. Kutipan dari bukti berstatus `gagal` selalu ditolak (R-16).
  Merek masuk sidik berkas kasus; sidik diperiksa sebelum panggilan bentuk nama,
  saat langkah laporan mulai, dan sesudah setiap Lanjutkan (`case_changed`).
  Panen bentuk nama yang melewati 400 potongan dicatat di kartu. Sesudah
  tinjauan Fable (`74-fable-pr262.md`, dua putaran): `frasa` dan `cari` memakai
  satu pencocok (`phrase-match.ts`) dengan satu aturan: **angka dibandingkan
  menurut nilainya, bukan tulisannya** ("300.000" = "Rp300.000" = "Rp300 ribu";
  "Rp269.000,00" = "Rp269.000"; "269.000" bukan bagian "Rp269.000.000"), kata
  harus utuh ("IDI" tidak ada di "pendidikan"), dan frasa tanpa angka yang
  kurang dari tiga huruf ditolak sebagai kesalahan; `cari` hanya menerima indeks
  seluruh berkas kasus (jawaban beserta
  tautan dan kartunya, halaman resep, semua isi profil, semua halaman situs
  yang dijelajahi); `{{…|x}}` berpenyebut nol menahan seperti bentuk penuh. Angka AC-01
  pada ekspor Nirmala tetap (15/70, 7/70 tanpa varian, Google 6/30, FDC 44/70).
- **PR E1b (6 Desember 2026), angka dibaca sekali.** Batas C dan D putaran 3
  Fable dibereskan dengan memisahkan "mencari tulisan" dari "menghitung nilai"
  (arahan Astra, `75-astra-angka.md`). Pembaca angka (`numbers.ts`) membaca
  setiap bukti sekali menjadi daftar angka: jenis (`harga`, `rating`,
  `angka_lain`, `ambigu`), nilai tunggal atau dua ujung rentang dengan Rp dan
  satuan berlaku untuk keduanya ("Rp5–13 juta" = Rp5 juta sampai Rp13 juta,
  bukan lima rupiah), skala rating, nomor bukti, letak, dan teks asli. Titik
  desimal dan titik ribuan dibedakan dari angka dan konteksnya ("4.9" rating =
  4,9; "Rp1.500.000" ribuan); jam, telepon, tahun, nomor alamat, dan jumlah
  ulasan tidak pernah menjadi harga. Kunci baru `harga:` dan `rating:` (R-04);
  `frasa` dan pencarian tulisan `cari` untuk kata. Angka di dalamnya hanya
  diterima bila pembaca angka menggolongkannya jam atau tahun, dan dicocokkan
  menurut tulisannya ("08.00" = "08:00"), tidak pernah menurut nilai. Angka
  lain, termasuk angka polos ("2100000"), ditolak dengan petunjuk jalannya
  (harga/rating, atau "hanya jam atau tahun"), jadi harga dan rating hanya
  dihitung dengan satu cara. **Nomor telepon belum bisa dihitung atau
  dicari** (putaran 3 Fable 77, pilihan 2): frasa yang memuatnya ditolak
  dengan petunjuk "pencarian nomor telepon belum tersedia", dan klaim tentang
  nomor telepon hanya lewat kutipan. Pembaca angka tetap mengenali telepon
  (termasuk "021-7760277", "021 7777 888", "+62 …", "628…") supaya tidak
  pernah menjadi harga; gerbang lokal memeriksa jenis dan alasannya terhadap
  semua potongan telepon di acuan (Nirmala 433, Orange 324, nol selisih).
  Angka berbentuk jam di klausa rating ("Rating 4.50") menjadi rating atau
  `ambigu`, tidak pernah jam. `cari` mencari nilai lewat daftar angka yang sama
  di seluruh kasus. Angka di dalam alamat situs tidak dibaca. Hitungan yang bisa berubah karena angka `ambigu`
  berstatus **belum dapat dipastikan** dan kalimatnya ditahan; klaim "tidak
  ada" (nilai 0) juga ditahan bila ada bukti di lingkupnya yang gagal diambil
  (R-16) atau yang menyebut nilai itu dalam bentuk "-an" dengan ejaan apa pun
  ("Rp2,9 jutaan", "Rp1.9 juta-an", "Rp350.000-an"; bentuk ini tidak dihitung
  sebagai nilainya, keputusan 6 Desember 2026). Angka yang tidak pasti menjadi
  `ambigu`, tidak pernah `angka_lain`: `angka_lain` hanya dengan tanda pasti
  bukan harga (telepon, jam, tahun, persen, nomor daftar, nomor alamat, kata
  hitungan yang menempel seperti "19.282 ulasan"), dan tanda harga di klausa
  yang sama (Rp, harga, biaya, tarif, mulai, cuma, hanya, ribu, juta) membuat
  angka itu harga atau `ambigu`. Salah ketik ("Rp7.500.00") ditahan untuk kedua
  bacaannya. Desimal kecil di klausa yang menyebut rating tidak pernah menjadi
  satuan ("turun ke 4,7 tahun ini" menjadi `ambigu`); angka sesudah "Rp"
  tidak pernah dianggap bagian alamat situs ("Rp300.000.Id card"); "-an"
  sesudah spasi ("Rp300.000 an") juga kira-kira. Putaran 2 dan 3 sesudah
  tinjauan Fable `77-fable-pr263.md` (FAIL, lalu PASS).
  **Batas yang diketahui:** bilangan yang ditulis dengan kata ("sejuta", "dua
  ratus lima puluh ribu", "setengah juta") tidak dihitung sebagai harga.
  Bentuk sederhana dibaca nilainya hanya untuk menahan klaim "tidak ada"
  tentang nilai itu; bentuk yang lebih rumit tidak dibaca sama sekali, jadi
  "tidak ada" tidak boleh bersandar pada ketiadaan angka seperti itu. Garis lulus:
  daftar acuan Fable (`76-fable-acuan-angka.md`, dibuat terpisah dari pembaca)
  untuk Nirmala dan Orange. Untuk setiap harga dan rating di acuan dan setiap
  lingkup (ChatGPT, Google, halaman, jawaban), daftar nomor bukti kode sama
  persis dengan acuan: 908 daftar Nirmala dan 472 daftar Orange, nol selisih.
  Dari 7.605 potongan acuan, semua tercatat; lima dibaca berbeda dan tidak
  mengubah daftar mana pun: "Harga 2025 Mulai 820.000" di iklan rental mobil
  (kode harga, acuan ambigu) dan "23.487+ pasien" (kode jumlah, acuan ambigu),
  yang keduanya diterima Fable; serta tiga "19 ribu+ ulasan" Orange tanpa
  rating di depannya (kode ambigu karena "ribu" tanda harga, acuan jumlah
  ulasan; arah aman). Rating 4,9 di jawaban Nirmala: 53, sama untuk
  "4,9" dan "4.9". `frasa`, `harga`, `rating`, dan `cari` belum dipakai jalur
  hidup; itu bagian E3.
- **Penyimpangan R-04 yang disengaja:** "disebut pertama" untuk Ringkasan AI
  Google belum dihitung. Kuncinya terbaca "tidak dikenal" (tidak pernah 0 diam-diam),
  dan kamus untuk penyelidik menyebut hal ini. Fakta `frasa` dihitung per mesin
  atau per kode pertanyaan, belum per kelompok (bernama, tanpa nama).
- **PR E2 (6 Desember 2026), rakit dan cek.** Satu fungsi `periksa`
  (`periksa.ts`) dipakai di L1, L3, setiap pasangan L5, dan rakit. Di tahap
  rakit kode memasang tabel per pertanyaan, tabel merek, daftar situs,
  tiruan Ringkasan AI Google, Lampiran A (beserta bentuk nama dan kalimat baku
  data gagal) dan Lampiran B dari tabel bukti (`fakta-rakit.ts`). Catatan
  `report` selalu disimpan bersama hasil R-08 di badannya, jadi hasil itu
  terikat pada versinya dan laporan tertahan terbaca di kartu. Kirim (kartu
  dan server) butuh R-08 lulus dan PDF versi itu sudah dicetak lewat
  `/r/print` dengan kode cetak khusus versi, lalu dibuka: berkas terbuka dan
  penanda Lampiran A dan B ada di daftar isi PDF (`proof-pdf.ts`). Langkah
  L1/L3/L5 (`fakta-report.ts`) memakai jawaban model dari luar; di PR ini
  hanya jawaban contoh (`npm run clinic:replay`). Jalur engine `fakta` belum
  dipindah (PR E5), jadi laporan dari jalur E5 belum punya hasil R-08 dan
  belum bisa dikirim. Sesudah tinjauan Fable (`78-fable-pr264.md`) dan Astra
  (`79-astra-monitor-4.md`): "salah satu jawaban" tetap hitungan diketik
  (lembar contoh memakai rujukan); pasangan pembaca yang menghapus bagian
  wajib dibatalkan, dan pasangan yang mengganti rujukan ditandai di kartu;
  kartu menampilkan bukti yang masih berdiri per saran; label kutipan
  menyebut teks pertanyaan, bukan kodenya; cetak bukti PDF yang gagal bisa
  diulang (Cetak ulang PDF), dan hanya cetak bukti yang memakai `tagged` dan
  `outline` (unduhan PDF penerima tidak berubah). Opsi itu belum dicoba di
  Browser Run sungguhan.
- **PR #275 (7 Desember 2026, digabung), jatah L3.** Naskah AC-07 terpotong di
  10.000 token. L3 kini mulai di 20.000 token, lalu naik ke 30.000 dan 40.000
  bila terpotong; tiap jatah adalah satu percobaan yang tercatat dengan
  biayanya. Batas waktu L3 285 detik, tanda 192 detik tetap. Gerbang biaya paruh
  laporan naik dari USD 9,22 ke 9,30 (dari data tersimpan: 9,348 ke 9,428).
- **AC-07 (7 Desember 2026): gagal pada mutu.** Lihat A1.
- **PR #276, G1 (draf, `lanjut-lokal-g1`), alat lanjut lokal.** `npm run
  clinic:lanjut-lokal` menjalankan langkah mesin `fakta` pada ekspor tanpa
  mengulang L1. Bukti langkah 0, pada commit `57787ea` dan `e4847e1`: laporan
  AC-07 sama persis (sidik `9ffe8c10eaf942f3`), nol panggilan. Rem: biaya
  terburuk dengan 1,5 karakter per token, buku belanja per pesanan untuk semua
  jalan, batas paling tinggi USD 1,00, satu jalan bayar per pesanan. Tinjauan
  Fable, tiga putaran: lulus untuk uji bayar lokal. Jalan bayar 8 Desember: USD
  0,40, laporan tertahan (`report_held`).
- **PR #277, G2 (draf, `saran-berkas-g2`), berkas saran.** `fakta-berkas.ts`
  membangun berkas dari kasus beku. Sintesis memeringkat, dan usulan penyelidik
  hanya menjadi calon yang butuh "Setujui" dari Yasir. `periksa.ts` mendapat
  cek status profil dan aturan tanda pisah; kartu menampilkan berkas. Pada
  ekspor AC-07 terbentuk tiga berkas: harga tidak terbaca di `/pasang-behel`,
  jam situs 08.00–21.00 lawan profil 09.00–20.00, dan deskripsi profil tanpa
  kata "behel". Ekspor Orange memberi nol berkas. Tinjauan Fable, tiga putaran:
  lulus untuk uji bayar lokal, dengan syarat spec ini diperbarui dan disetujui
  Yasir sebelum digabung ke `main`. Perubahan L3, L5, dan sintesis di PR ini
  milik jalur rujukan, yang diganti 8 Desember.
- **PR #278, H1 (draf, `resep-emas-h1`), resep emas lokal dan pemeriksa fakta.**
  `npm run clinic:resep-emas` (A6) dan `npm run clinic:cek-fakta` (R-20), dengan
  aturan hitung 7 Desember (`2603107`, `84a850e`). Praterbang Fable (106) pada
  `4883484`: BELUM, karena rem USD 4 tidak cukup dan gangguan sebelum tagihan
  dicatat sebagai belanja. Pencatatan belanja dibetulkan di `342f516`, dan Yasir
  menaikkan rem ke USD 9 (`a890854`). Jalan bayar: `1306837` berhenti di lembar
  pertama (USD 1,94); `05cd90a` SIAP DIBACA (USD 4,73).
