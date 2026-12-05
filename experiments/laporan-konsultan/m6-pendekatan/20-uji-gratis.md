# Uji gratis M6: fakta milik kode (5 Desember 2026)

Semua uji di sini memakai data tersimpan (ekspor hanya-baca dari D1 produksi,
di `.clinic-fixtures/`, tidak masuk Git). Tidak ada panggilan API berbayar.
Skrip: `fakta.py` (buku fakta), `cek_klaim.py` (cek angka yang ditulis bebas),
`render.py` (rujukan fakta diisi kode).

## Uji 1. Bisakah kode menghitung semua angka dengan benar?

`fakta.py` membaca 90 jawaban ChatGPT dan 90 pencarian Google pesanan Nirmala
terakhir (NV-P93ZQN), memakai **satu** pembersih teks (gambar, tautan, dan alamat
situs dibuang sebelum menghitung nama), dan menghasilkan kamus 482 fakta:
`kunci → [x, y]`, misalnya `chatgpt.P2.sendiri → [3, 5]`.

Hasil dibandingkan dengan angka yang dicocokkan satu per satu oleh pembaca kedua
(`m5-nirmala-selesai/hasil/laporan.md`):

| Fakta | Lembar temuan engine (ditulis Opus) | Kode M6 | Pembaca kedua |
|---|---|---|---|
| ChatGPT menyebut "Nirmala Dental", tanpa nama | 9 dari 70 | 7 dari 70 | 7 dari 70 |
| Sama, dengan varian "Klinik Gigi Nirmala" | tidak dihitung | 15 dari 70 | 15 dari 70 |
| Ringkasan AI Google, dengan varian | 0 dari 30 | 6 dari 30 | 6 dari 30 |
| ChatGPT, "dokter gigi spesialis ortodonti" | 4 dari 5 | 3 dari 5 | 3 dari 5 |
| FDC disebut ChatGPT / Google, tanpa nama | 45 / 24 | 44 dari 70 / 24 dari 30 | 45 / 24 |
| ODAC disebut / di urutan pertama, pertanyaan cicilan | 5 / 4 | 5 dari 5 / 4 dari 5 | 5 / 4 |
| Situs Nirmala dikutip, tanpa nama | 9 dari 70 | 9 dari 70 | 9 dari 70 |
| CariBisnis dikutip, N1 (tanda Qwen: "salah") | 5 dari 5 | 5 dari 5 | 5 dari 5 |
| Damessa dikutip, P2 (tanda Qwen: "salah") | 5 dari 5 | 5 dari 5 | 5 dari 5 |

Catatan FDC: versi pertama skrip menghitung kartu peta dan mendapat 45, sama dengan
pembaca kedua. Dengan definisi yang disetujui Yasir (isi jawaban saja), angkanya 44:
jawaban `C-H1-5` hanya memuat FDC di kartu (ditemukan Astra saat meninjau Spec 032).

**Lulus.** Kode menghasilkan angka yang sama dengan pembaca kedua, dalam satu
detik dan gratis. Dua tanda palsu pemeriksa Qwen di NV-P93ZQN langsung terjawab.

Pelajaran yang muncul di tengah uji: versi pertama `fakta.py` hanya membaca
potongan teks jawaban ChatGPT dan melewatkan 34 tabel harga, sehingga varian
"Klinik Gigi Nirmala" tidak terhitung. Ini persis kelas masalah nomor 2 di
brief. Kode juga bisa salah, jadi **hitungan kode perlu angka acuan yang sudah
diperiksa manusia** (seperti tabel di atas) yang dijalankan setiap kali kode
berubah. Hari ini ada dua penghitung teks di engine (`count.ts:withoutImages`
yang membiarkan alamat situs, dan `recipe-evidence.ts:cleanText`); keduanya harus
menjadi satu.

### Orange (data 2 Desember)

Kode yang sama tanpa perubahan pada data Orange, dengan definisi "disebut = nama di
isi jawaban" (lihat `30-pendekatan.md`): **35 dari 36 sel** cocok dengan tabel laporan
E5 Orange yang disukai Yasir. Total tanpa nama 18 dari 70, sama dengan hitungan
Fable dan Astra yang dikerjakan terpisah.

Satu sisanya bukan salah hitung, melainkan **definisi**: Ringkasan AI Google untuk
"... menerima asuransi apa saja" ditulis 5 dari 5 di laporan, kode 4 dari 5, karena
satu jawaban hanya memuat nama Orange sebagai label tautan. Versi pertama skrip juga
menghitung kartu peta "Klinik Gigi Orange Dental Sawangan" (cabang lain) sehingga
"promo scaling" menjadi 3 dari 5; Astra menunjukkan ini bertentangan dengan definisi di
rancangan, dan skrip sudah dibetulkan. Jadi arti "disebut" (teks, kartu, label tautan,
cabang lain) adalah **keputusan produk yang ditulis sekali**, dan kode harus diuji
terhadap jawaban yang sudah diperiksa satu per satu, bukan hanya terhadap skrip lain.

## Uji 2. Bisakah angka yang ditulis bebas oleh model dicek sesudahnya?

`cek_klaim.py` mencoba memetakan setiap "x dari y" di lembar temuan ke sel kamus
fakta.

| Naskah | "x dari y" | Terpetakan otomatis | Di tabel/daftar | Di kalimat |
|---|---|---|---|---|
| Lembar NV-P93ZQN (engine, 2× diperbaiki) | 161 | 28 | 92 | 69 |
| Laporan Nirmala akhir (sesudah pembaca kedua) | 165 | 24 | 92 | 73 |
| Laporan E5 Orange | 178 | – | 66 | 112 |

**Hasil: dengan pencocok ini, tidak bisa dengan andal.** 82% angka tidak bisa dipetakan otomatis
karena subjek, mesin, atau pertanyaannya hanya tersirat di kalimat. Dari yang
terpetakan, sebagian "selisih" ternyata salah baca oleh pencocok, bukan salah
angka. Pemeriksa model (Qwen) mengalami masalah yang sama dari sisi lain: tanda
palsu ketika datanya kurang, dan lolos ketika kesalahannya halus.

Batas uji ini (catatan Astra): yang terbukti adalah pencocok sederhana ini sering
kehilangan konteks, bukan bahwa setiap cara mencocokkan pasti gagal. Tetapi biaya
membuat pencocok yang andal untuk 160 kalimat bebas per laporan jauh lebih besar
daripada meminta model menulis rujukan sejak awal.

Kesimpulan: **memeriksa angka sesudah ditulis adalah pendekatan yang salah.**
Lebih dari separuh angka ada di tabel dan daftar yang bisa langsung dicetak kode.
Sisanya harus ditulis sebagai rujukan, bukan angka.

## Uji 3. Bisakah model menulis rujukan, bukan angka?

Bagian 2 dan Temuan 1–4 lembar NV-P93ZQN (15 ribu karakter, 41 angka) diberikan
ke model yang lebih kecil dari Opus (Sonnet, lewat sesi ini, tanpa biaya API),
bersama kamus fakta. Tugasnya: ganti setiap hitungan dengan `{{kunci}}`, jangan
menulis angka sendiri. `render.py` lalu mengisi angka dari kamus.

| Ukuran | Hasil |
|---|---|
| Rujukan ditulis | 41 |
| Rujukan tidak dikenal kode | 0 |
| Hitungan yang belum punya kunci | 9 (peta Google, "jawaban tanpa situs", jumlah jawaban yang memuat harga Rp12.000.000) |
| Kalimat yang maknanya berubah setelah angka benar diisi | 3 |

Tiga kalimat yang maknanya berubah adalah **kesalahan isi yang sesungguhnya** di
lembar engine:

1. "Ringkasan AI Google tidak menyebut Nirmala Dental sekali pun, 0 dari 30":
   dengan varian nama, 6 dari 30. Kalimat "sekali pun" salah. (Laporan akhir yang
   sudah dibaca pembaca kedua pun masih membuka bagian 2 dengan kalimat ini dan
   baru meluruskannya di bagian 6.)
2. "ChatGPT menyebut Nirmala di 9 dari 70 jawaban, dan mengutip situs Anda juga
   di 9 dari 70": sebutan sebenarnya 15 (atau 7 tanpa varian); kata "juga" tidak
   berlaku.
3. "Jumlah per pertanyaannya sama persis": tidak sama untuk "buka malam" (1 lawan 2)
   dan "ortodonti" (3 lawan 4).

**Lulus sebagai uji kelayakan, dengan batas.** Dengan rujukan, angka yang salah tidak
bisa lagi masuk ke naskah. Tetapi ketiga kalimat yang maknanya berubah di atas
ditandai oleh **model** yang menulis rujukan, bukan oleh skrip (koreksi Astra: versi
pertama `render.py` mencetak "tidak menyebut sekali pun, 6 dari 30" tanpa peringatan).
Sesudah itu `render.py` diberi cek kata mutlak: kalimat dengan "sekali pun", "tidak
pernah", "selalu", dan sejenisnya harus bersandar pada rujukan bernilai 0 atau penuh.
Cek ini kini menangkap kalimat 1 sendiri, tanpa tanda palsu pada bagian yang diuji.
Kalimat 2 ("juga") dan 3 ("sama persis") adalah perbandingan antar-angka; kode belum
menangkapnya, jadi tetap tugas pembaca. Rujukan membuat kesalahan seperti ini
terlihat jelas bagi pembaca karena angkanya sudah benar. Kamus perlu ditambah sekitar lima jenis
kunci (peta Google, kartu, jawaban tanpa kutipan situs, jawaban yang memuat harga
tertentu, halaman yang memuat atau tidak memuat sebuah kata).

Catatan jujur: uji ini memakai lembar yang sudah ada. Yang belum diuji adalah
Opus menulis lembar baru dari awal dengan rujukan. Itu butuh satu panggilan
berbayar (perkiraan USD 1–2) dan izin Yasir.

Naskah uji ini disimpan di `uji3/` (lembar asli, lembar berujukan, hasil render, dan
laporan render) supaya bisa diputar ulang: `python3 render.py <fakta.json> uji3/lembar-rujukan.md`.

## Apa arti uji ini untuk kesalahan yang sudah diketahui

| Kesalahan nyata | Sumber | Dengan rancangan baru |
|---|---|---|
| 9 dari 70 seharusnya 7 (alamat situs ikut terhitung) | `count.ts` | Hilang: satu pembersih teks, diuji dengan angka acuan |
| Varian "Klinik Gigi Nirmala" tidak terhitung (4 tanda L2 NV-924VFT) | pola nama | Hilang: definisi "disebut" ditulis sekali; varian dihitung dan ditampilkan terpisah |
| "4 dari 5" ortodonti, seharusnya 3 | Opus menulis angka | Hilang: model tidak menulis angka |
| Dua tanda palsu Qwen (CariBisnis, Damessa) | pemeriksa kurang data | Hilang: sumber kutipan dicek kode dari data, tanpa pemeriksa model |
| "Google tidak menyebut sekali pun" | angka + kata mutlak | Ketahuan saat render; kata mutlak ("sekali pun", "hanya", "tidak pernah") wajib bersandar pada rujukan bernilai 0 atau penuh |
| Artikel Espos disebut "terpotong" | model menilai halaman dari ringkasan | Sebagian: klaim "halaman tidak memuat X" hanya boleh lewat rujukan yang dicek kode ke teks halaman utuh |
| "ChatGPT menjawab dari data peta" | tafsiran terlalu yakin | Tidak hilang oleh kode; tetap tugas pembaca manusia |
