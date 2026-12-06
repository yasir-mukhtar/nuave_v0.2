FAIL, sempit: saran yang meminta hal yang sudah dikerjakan klinik masih lolos lewat empat jalan yang bukan soal parafrase. Sisanya lulus.

# Tinjauan Fable: PR #265 (E3, lembar L1 terstruktur)

Yang ditinjau: `claude/pr-e3-lembar` di `52d5f44`, dibanding `main` (`cdaadcd`). Tanggal: 6 Desember 2026. Kode tidak saya ubah. Jalur ini belum dipakai pesanan mana pun sampai PR E5, jadi tidak ada risiko ke pelanggan hari ini.

## Putusan singkat

- **Gagal di fokus 1.** Kode hanya menolak saran bila penyelidik sendiri memilih frasa yang ketemu. Dua kasus tetap (ortodonti, diskon pelajar) lolos dengan kata yang paling wajar, dan kartu menulis "lolos · prioritas 1" tanpa tanda apa pun. Empat perbaikan kecil di bawah (A1–A4) cukup untuk mengubah putusan ini.
- **Lulus:** hitungan dan acuan angka tidak bergeser oleh teks alt; Espos, rujukan asing, dan sumber gagal sesuai AC-02 dan R-16; pemulihan panggilan; `npm run check`, `vitest`, gerbang lokal, dan putar ulang.
- **Tabel biaya:** hitungannya benar dan gerbang USD 5,33 masih aman terhadap batas USD 10. Tetapi angkanya perkiraan, dan batas keluaran 8.000 token per bagian belum pernah diuji (temuan 6).
- **Saran S1–S3 di lembar contoh benar** terhadap data mentah. Kartu belum cukup untuk memutuskan Kirim tanpa membuka data sendiri (temuan 5).

## Yang saya jalankan

| Perintah | Hasil |
|---|---|
| `npm run check` | lulus (0 galat, 24 peringatan lint lama) |
| `npx vitest run` | 210 berkas, 3.717 tes, semua lulus |
| `CLINIC_REPLAY=1 CLINIC_FIXTURES_DIR=/home/user/nuave_v0.2/.clinic-fixtures npx vitest run --config vitest.live-provider.config.ts scripts/clinic-replay` | 14 berkas lulus, 2 dilewati, 1 gagal lama (`rules-view-new.spec.ts`, berkas `rules-rewrite.json` tidak ada) |
| `CHROMIUM_PATH=/usr/bin/google-chrome npm run clinic:replay -- NV-P93ZQN --out <scratchpad>` di `52d5f44` | lulus; `lembar.md`, `negatif.md`, `laporan.html`, `kunci.json`, `ringkasan.md` sama per bita dengan milik pembangun; `r08.json` hanya beda milidetik |
| Putar ulang yang sama di `cdaadcd` | `kunci.json` **identik** dengan E3; teks laporan hanya bertambah satu kalimat batasan di Lampiran A |
| Dua berkas uji sementara di atas indeks Nirmala asli (sudah dihapus) | hasilnya di temuan 1–4 |

Build tidak saya jalankan.

## Temuan

### 1. Empat jalan saran "sudah dikerjakan" lolos (menahan)

Semua dicoba pada indeks pencarian Nirmala asli, dengan `finalBagian` dan `rakitLembar`.

**a. Keadaan sekarang berjenis kutipan tidak pernah dicari.** Saran "tambah: sebut dokter spesialis ortodonti di halaman pasang behel" dengan keadaan `{{kutip:H-2:"Cek Harga Pasang Behel"}}` berstatus lolos. Kutipan dari halaman lain (`H-1`) atau dari jawaban ChatGPT (`C-P1-2`) juga lolos. Aturannya hanya "kutipan atau ketiadaan" (`fakta-lembar.ts:488-492`); tidak ada hubungan antara sasaran, sumber kutipan, dan isi perubahan. Saran diskon pelajar lolos dengan cara yang sama (kutipan `H-1` "Diskon 10% untuk Pelajar & Mahasiswa"). Saran 1 di lembar contoh memakai bentuk ini: ketiadaan harga di halaman dibuktikan lewat kalimat ChatGPT, bukan lewat pencarian kode.

**b. Frasa dipilih penyelidik, dan frasa yang paling wajar tidak ketemu.** Untuk klaim "halaman pasang behel belum menyebut dokter spesialis ortodonti", lingkup `H-2`:

| Frasa | Hasil |
|---|---|
| `Sp.Ort`, `Sp. Ort`, `ortodonti`, `orthodontist`, `drg. Yudi` | ditolak (benar) |
| `dokter spesialis ortodonti`, `spesialis ortodonti`, `ortodontis`, `nama dokter ortodonti`, `dokter ortodonsia`, `SpOrt`, `Sp.Ortho` | **lolos** |

Halaman itu menulis "drg. Yudi Sugiarto, Sp.Ort MARS, Dokter Gigi Spesialis Orthodontist". Penyelidik yang mencari kata-kata klaimnya sendiri akan lolos. Frasa karangan seperti `zzqq` juga diterima sebagai bukti ketiadaan. Diskon pelajar tanpa `S-60`: `termasuk behel`, `diskon pelajar berlaku untuk behel`, `diskon pelajar untuk behel` di lingkup `situs` lolos; hanya frasa yang persis sama dengan teks alt (`berlaku untuk semua perawatan gigi`, `semua perawatan`) yang menolak. Jadi contoh negatif di `contoh/nirmala/negatif/` lulus karena penulis contoh sudah tahu frasa mana yang ketemu.

**c. Lingkup bisa dipersempit atau dialihkan.** `Sp.Ort` dicari di `P-1` (profil Google) untuk saran tentang halaman behel: lolos. `termasuk behel` dicari di `H-1` padahal `S-60` ada di indeks: lolos. Lingkup `semua` malah tidak bisa dipakai: di Nirmala selalu berakhir "belum dapat dipastikan" karena `H-10` (tautan wa.me), `H-19`, `P-4`, dan `P-6` gagal diambil (`fakta-lembar.ts:370-379`), lalu kalimatnya dibuang. Ini mendorong penyelidik memilih lingkup sempit.

**d. Koreksi mencuci temuan pencarian.** Jawaban pertama: `Sp.Ort` di `H-2`, ditolak "sudah ada". Koreksi mengganti frasa menjadi `dokter spesialis ortodonti`: status **lolos, prioritas 1, `alasan` kosong**. Kartu hanya menulis "Butir yang dikembalikan sekali: 1". Kode sudah tahu dokter itu ada di halaman, lalu melupakannya (`applyKoreksi` dan `finalBagian`, `fakta-lembar.ts:752-872`, hanya memeriksa isi pengganti).

Cara reproduksi: salin `negatif/saran-ortodonti.json`, ganti `cari` atau jenis keadaan seperti di atas, jalankan `finalBagian(b, b, ctxOf([2]), null)` di `scripts/clinic-replay/lembar.spec.ts`. Untuk (d), pakai `applyKoreksi` dengan `saran.S3` berisi saran yang sama dan frasa baru.

**Aturan desain yang saya usulkan (bukan daftar kata):**

- **A1. Temuan pencarian melekat pada nomor butir.** Sekali pencarian untuk `S3` atau `T3.2` menemukan sesuatu, butir itu tidak bisa kembali sebagai klaim ketiadaan atau saran "tambah". Koreksi yang sah hanya menarik butir atau mengutip tempat yang ditemukan. Temuan itu tetap tampil di kartu.
- **A2. Saran "tambah" adalah klaim ketiadaan, apa pun bunyi keadaannya.** Wajib ada pencarian yang dijalankan kode di dalam sasaran. Sasaran ditulis sebagai data (`sasaran_bukti`: nomor bukti, `situs`, atau `profil`). Kutipan untuk keadaan sekarang harus berasal dari sasaran itu; kutipan jawaban AI boleh di temuan, bukan sebagai keadaan halaman klinik. Untuk harga, sediakan pencarian menurut jenis ("ada harga apa pun di `H-2`?"); angka per bukti sudah ada di `doc.numbers`.
- **A3. Kode yang melebarkan lingkup.** Setiap pencarian saran juga dijalankan kode di `situs` dan `semua`. Lingkup dari penyelidik hanya menentukan bunyi kalimat. Temuan di luar lingkup membuat status "belum dapat dipastikan" dan tampil di kartu ("tertulis di halaman lain situs Anda: S-60"). Sumber gagal yang tidak berkaitan cukup disebut di dasar kalimat ("kecuali 4 sumber yang gagal diambil"), tidak menggugurkan klaim.
- **A4. Kode menyajikan, pembaca menilai.** Kode tidak bisa menilai kesamaan makna, tetapi bisa mengambil dua atau tiga potongan teks dari sasaran yang paling banyak memuat kata dari `perubahan` (di sini: baris "Dokter Gigi Spesialis Orthodontist"), lalu menaruhnya di kartu dan di masukan pembaca L5. Di kartu, pencarian kosong ditulis "frasa persis tidak ditemukan", bukan "lolos". Frasa yang tidak muncul di mana pun dalam berkas kasus tidak dihitung sebagai bukti.

A1–A3 adalah syarat untuk PASS. A4 boleh masuk E4 bersama pembaca.

### 2. Ketiadaan menyamar sebagai jenis lain (dicatat; sebagian menahan)

- **Jenis `hitungan` bebas dari cek kata ketiadaan** (`fakta-lembar.ts:543`). "Halaman pasang behel tidak mencantumkan nama dokter, padahal ChatGPT menyebut Nirmala di {{chatgpt.P2.sendiri}} jawaban." lolos tanpa pencarian. Usul: bebas hanya bila kata ketiadaan berada di klausa yang sama dengan rujukan bernilai nol, seperti aturan kata mutlak. Ini kecil dan sebaiknya ikut diperbaiki sekarang.
- **Parafrase.** Dari 19 kalimat dugaan yang saya coba, 17 lolos, termasuk "belum menyebut" dan "tidak menyebut" (kata yang dipakai contoh negatif pembangun sendiri), "tidak punya", "tidak memiliki", "tidak muncul", "minim info", "kurang jelas", "belum menjawab soal harga", "hanya ada di gambar", dan "Artikel Espos terpotong sebelum bagian Depok". Judul "Halaman behel Anda tidak menyebut dokter" juga lolos. Pembangun sudah menyebut batas ini. Saya tidak meminta daftar kata lebih panjang: dengan A2, jalan dari parafrase ke saran tertutup, dan sisanya urusan pembaca L5 di E4. Kalimat dugaan sudah tampil di kartu; itu cukup untuk sekarang.
- Lembar contoh sendiri memuat satu: "halaman yang sama, yang belum menjawab soal harga" (K3, dugaan, tanpa pencarian). Isinya benar, tetapi tidak dicek kode.

### 3. Dua kasus tetap, Espos, dan teks alt

- Bentuk asli kedua kasus tetap ditolak, dan diskon pelajar ditolak lewat teks alt saja tanpa `S-60`. Tetapi lihat temuan 1: varian wajar lolos.
- Espos: "tidak tahu dari mana Rp12.000.000" ditolak dengan tempatnya (jawaban AI dan `H-11`). "Artikel Espos terpotong" ditolak bila dicari `Klinik Gigi Nirmala` di `H-11`; lolos bila dicari `Nirmala Dental Clinic Depok`, dan lolos sebagai dugaan. Sama dengan 1b.
- Rujukan asing dan sumber gagal: sesuai. Saran "tambah" di atas sumber gagal keluar dari prioritas dengan alasannya.
- **Teks alt tidak menggeser angka.** `kunci.json` E3 identik per bita dengan `main`. `book.evidence["H-1"].text` tidak memuat frasa alt. Gerbang acuan angka lulus. 91 dari 279 dokumen indeks punya teks alt.
- Perbaikan jam berbentuk rating dan "belum-pasti" ganda: tesnya lulus, gerbang acuan tetap lulus.

### 4. Pemulihan: lulus, tiga catatan

- Tiga kegagalan teknis lalu menunggu Yasir; Lanjutkan memberi tiga percobaan baru dan meneruskan dari bagian yang gagal; bagian tersimpan dibaca, tidak ditanya lagi; jawaban bukan JSON dihitung percobaan dan biayanya dicatat; koreksi tidak memakai jatah percobaan (`fakta-report.ts:496-506`, `:565-606`; tes `fakta-report.test.ts:752`, `:824`).
- Catatan a: percobaan baru ditulis **sesudah** kegagalan tertangkap (`fakta-report.ts:574`, `:597`). Proses yang mati di tengah panggilan tidak meninggalkan catatan, jadi tidak masuk hitungan tiga. Saat E5 memasang penyedia, pastikan cadangan biaya dibuat sebelum panggilan, atau tulis catatan "mulai" lebih dulu.
- Catatan b: jawaban yang terpotong karena batas token tidak dibedakan dari JSON rusak (`penyelidik` tidak mengembalikan `cut`). Akibatnya tiga panggilan berbayar yang sama, lalu menunggu. Teruskan `cut` dan jangan ulang dengan batas yang sama.
- Catatan c: nomor temuan dan saran berasal dari model; nomor ganda hanya dicek di dalam satu bagian (`fakta-lembar.ts:728-738`). Nomor saran yang sama di dua bagian membuat prioritas menempel ke yang pertama. Kecil.

### 5. Lembar dan kartu, dibaca sebagai pemilik klinik

Saya cek ke ekspor mentah (`.clinic-fixtures/b59e…/`):

- **S1 (tulis harga behel sebagai teks): benar.** Tidak ada satu pun harga rupiah di teks maupun teks alt halaman pasang behel (`H-2`, `S-50`), dan tidak ada harga behel di 82 dokumen situs. Halaman itu punya 20 gambar, jadi kata "sebagai teks, bukan di dalam gambar" tepat.
- **S2 (nama penyedia cicilan): benar.** Situs hanya menulis "promo cicilan" dan judul "(Cicilan Tersedia)". Saya cari juga nama lain (Akulaku, Atome, Home Credit, kartu kredit, tenor, bunga): tidak ada. Yang muncul hanya nama asuransi. Bukti di kartu sendiri lemah: tiga nama pilihan penyelidik.
- **S3 (jam buka): benar.** Semua halaman situs menulis Senin–Jumat 08.00–21.00; jam kerja di data profil Google (`profiles.json`) adalah 09.00–20.00. Lebih kuat bila keadaan mengutip profil (`P-1`), bukan bacaan Ringkasan AI Google.
- T2.8 ("klinik yang dipilih punya keterangan behel yang mudah dibaca, misalnya jenis behel dan dokter spesialisnya") menyiratkan Nirmala tidak punya, padahal `H-2` punya keduanya. Ini kasus ortodonti dalam bentuk halus. Untuk pembaca L5.

Kartu belum cukup untuk memutuskan Kirim:

- "lolos" terbaca "sudah dicek kode". Untuk S1 tidak ada pencarian sama sekali (`ReviewCardView.tsx:123-124`).
- Butir yang dikembalikan hanya tampil sebagai jumlah. Isi yang ditolak dan penggantinya tidak tampil (lihat 1d).
- Kegagalan teknis (`f-l1-try`) dan biaya per panggilan tidak tampil; hanya karakter dan detik.
- Daftar saran L1 dan daftar saran laporan akhir berdiri sendiri-sendiri, tanpa penghubung nomor.

### 6. Tabel biaya dan gerbang

- Hitungan cocok: rencana 0,112; bagian 0,220 × 4; koreksi 0,094 × 5; sintesis 0,098; L1 = USD 1,56. Gerbang = 2 × (0,064 + 1,56 + 0,04 + 1,0) = USD 5,33 (`call-table.ts:156-208`). Satu pengulangan per panggilan terpenuhi, dan semua koreksi dihitung seolah terjadi.
- **Masukan bagian terlalu kecil.** 52.000 karakter diambil dari contoh tulisan tangan, yang hanya meminta sedikit bukti. Kamus 26.654 karakter, sistem 1.728; bila rencana memakai jatah 40.000 karakter bukti, satu bagian menjadi sekitar 72.000 karakter (saya ukur). Dengan 3 karakter per token, L1 naik ke sekitar USD 1,72 dan gerbang ke sekitar USD 5,65. Pakai batas itu, bukan ukuran contoh.
- **Batas keluaran 8.000 token (termasuk berpikir) belum terbukti.** Di data produksi (`m4/40-data-produksi.md`), setengah lembar adalah 29.000 karakter teks dan USD 0,728, artinya sebagian besar token keluaran adalah berpikir. Seperempat lembar dalam JSON bisa melewati 8.000. Bila terpotong, lihat catatan 4b. Bila batas harus naik ke 16.000, gerbang menjadi sekitar USD 6,9.
- Penurunan dari 6,44 ke 5,33 beralasan secara hitungan, tetapi menukar angka terukur (2,115 untuk L1 lama) dengan perkiraan. R-10 meminta biaya nyata terukur. Saran: sampai AC-07 mengukur, pakai yang lebih besar di antara perkiraan baru dan angka lama. Taruhannya kecil: batas USD 10 tetap menjadi rem.
- Cakupan: seluruh teks bukti 448.724 karakter dalam 205 bukti; empat bagian membaca paling banyak 160.000, dan rencana memilih bukti hanya dari labelnya. Ini perlu dilihat saat AC-07 menilai "tidak lebih dangkal". Ini juga alasan A2–A4: penyelidik sering menulis frasa pencarian untuk halaman yang teksnya tidak ia terima.

## Yang perlu dikerjakan

Sebelum digabung (atau PR kecil susulan sebelum E4 bersandar padanya):

1. A1: temuan pencarian melekat pada nomor butir sampai kartu; koreksi tidak bisa menghapusnya.
2. A2: saran "tambah" wajib pencarian kode di dalam sasaran; kutipan jawaban AI tidak diterima sebagai keadaan sekarang.
3. A3: kode melebarkan lingkup ke `situs` dan `semua`; sumber gagal yang tidak berkaitan tidak menggugurkan klaim.
4. Jenis `hitungan` tidak bebas dari cek ketiadaan.
5. Tes: varian wajar kedua kasus tetap (frasa lain, lingkup sempit, kutipan, koreksi) harus berakhir ditolak atau "belum dapat dipastikan" dengan tempat teksnya di kartu.

Sebelum AC-07:

6. A4 dan label kartu ("frasa persis tidak ditemukan"; butir yang dikembalikan beserta penggantinya).
7. `cut` diteruskan; masukan bagian memakai batas 72.000; batas keluaran diuji pada panggilan berbayar pertama.
