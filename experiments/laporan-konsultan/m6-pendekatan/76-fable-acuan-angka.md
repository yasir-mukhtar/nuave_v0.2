# 76 — Daftar acuan angka (Fable, peninjau independen)

Menjawab arahan Astra di [75-astra-angka.md](./75-astra-angka.md) poin 2: inventaris semua potongan berangka dari ekspor beku Nirmala dan Orange, dibuat terpisah dari pembaca angka yang sedang dibangun. Saya tidak membaca `phrase-match.ts` atau berkas pembaca angka baru.

## Berkas

Data mentah ada di luar Git (`.clinic-fixtures/` diabaikan Git):

| Pesanan | Berkas acuan | Potongan |
|---|---|---|
| Nirmala Dental, NV-P93ZQN (ekspor `b59e0901…`) | `.clinic-fixtures/acuan-angka/NV-P93ZQN.json` | 4.547 |
| Orange Dental House (ekspor `849d94f1…`; kode pesanan tidak tercatat di ekspor) | `.clinic-fixtures/acuan-angka/orange-849d94f1.json` | 3.058 |

Skrip ada di scratchpad sesi (`ekstrak.cjs`, `inventaris.py`, `rakit.py`, `silang.py`), tidak masuk repo.

Isi tiap berkas:

- `potongan`: satu baris per potongan berangka: `id`, `sumber`, `posisi` (awal dan akhir), `teks`, `konteks` (sekitar 45 huruf sebelum dan 35 sesudah), `jenis`, lalu `nilai` dan `mata_uang` atau `skala` untuk harga dan rating, `sub` untuk angka lain, `alasan` dan `tebakan` untuk yang ambigu.
- `ringkasan.harga` dan `ringkasan.rating`: untuk **setiap** nilai yang muncul, daftar id per sumber (`chatgpt`, `google`, `halaman`) dan gabungan `jawaban` (ChatGPT + Google).
- `bukti`: jumlah bukti per status dan daftar id yang tidak terambil.

## Metode

1. **Teks.** Id dan teks disejajarkan dengan tabel bukti E1: `C-<kode>-<putaran>` = `answerText(markdown).body`; `G-<kode>-<putaran>` = `answerText` atas semua `ai_overview` yang digabung dengan baris baru; `H-<n>` = `pageText` halaman resep menurut urutan `recipe-pages`. Pembersih teks saya ambil dari `answer-text.ts` di branch `origin/claude/pr-e1-tabel-bukti` dan saya jalankan apa adanya. Hanya itu kode repo yang dipakai.
2. **Posisi** adalah indeks UTF-16 pada teks bersih, jadi sama dengan `text.slice(awal, akhir)` di JS.
3. **Kelengkapan.** Setiap digit di setiap teks terambil berada di dalam tepat satu potongan. Skrip memeriksanya: 0 digit di luar potongan pada kedua pesanan.
4. **Pemilahan** memakai aturan yang saya tulis sendiri, berurutan: harga bertanda Rp/IDR (termasuk rentang), telepon, jam, rating, lalu sisanya menurut konteks dekat (nomor urut, alamat, jumlah ulasan, persen, tahun, dan seterusnya). Yang tidak bisa dipastikan aturan menjadi `ambigu`, bukan ditebak.
5. **Tinjauan.** Saya membaca semua bentuk harga (dikelompokkan menurut pola), semua pola rating, semua `ambigu`, dan semua angka "lain" pada jawaban, lalu memperbaiki aturan sampai tidak ada yang salah kelas. Saya tidak membaca 7.605 potongan satu per satu; angka lain yang polanya jelas (telepon, jam, nomor urut, alamat) saya periksa per pola.
6. **Uji silang.** Untuk nilai wajib di bawah, saya cari ejaannya dengan regex kasar yang terpisah dari inventaris. Daftar id sama persis di semua nilai. Satu-satunya selisih (Orange `C-H2-4`, Rp650.000) adalah kekurangan regex kasar: harga itu diikuti titik akhir kalimat.

### Aturan baca yang perlu diketahui pembangun

- **Harga** dalam rupiah penuh. Rentang disimpan `[bawah, atas]`. Bila hanya ujung atas bersatuan dan ujung bawah bukan ribuan penuh, satuan berlaku untuk keduanya ("Rp5–13 juta", "Rp2,1–4,2 juta", "Rp300–500 ribu"). "Rp500 ribu–2 juta" dan "Rp720.000–Rp3.500.000" memakai satuan masing-masing.
- **Daftar id ketat**: nilai tertulis sendiri atau sebagai ujung rentang. Angka di tengah rentang tidak dihitung; id-nya dicatat terpisah di `id_hanya_di_tengah_rentang` supaya bisa dijadikan uji negatif.
- **Bentuk "-an"** ("Rp2 jutaan", "Rp144 ribuan") **tidak** masuk daftar ketat; id-nya ada di `id_hanya_bentuk_an`. Ini keputusan saya, lihat "Yang perlu diputuskan".
- **Rating** skala 5: "4,9/5", "4.9 / 5", "5 dari 5", "rating 4,9", "★★★★★ 5,0", gaya peta Google "4.9 (428)", "4,9 · 1.234 ulasan", dan sel tabel di samping jumlah ulasan. Titik dan koma disatukan. "5 dari 5" adalah satu potongan bernilai 5, bukan dua angka. Rentang rating ("rating 4,9–5,0") disimpan `[4.9, 5]` dan kedua ujungnya dihitung.
- Tanda "+" ("Rp30.000.000+") tetap dihitung sebagai penyebutan nilai itu, dengan catatan `plus`.

## Jumlah

Bukti: Nirmala 90 jawaban ChatGPT, 50 Ringkasan AI Google terambil, 40 tidak muncul (140 jawaban terbaca); 17 halaman terbaca, 2 gagal (`H-10`, `H-19`). Orange 90 ChatGPT, 34 Google terambil, 56 tidak muncul (124 jawaban terbaca); ekspornya tidak punya halaman resep.

| | Harga | Rating | Angka lain | Ambigu | Jumlah |
|---|---|---|---|---|---|
| Nirmala, ChatGPT | 303 | 227 | 1.881 | 0 | 2.411 |
| Nirmala, Google | 169 | 200 | 724 | 0 | 1.093 |
| Nirmala, halaman | 308 | 34 | 690 | 11 | 1.043 |
| Orange, ChatGPT | 382 | 149 | 1.799 | 0 | 2.330 |
| Orange, Google | 147 | 129 | 452 | 0 | 728 |

Rincian yang relevan untuk pembaca angka:

- **Rentang harga di jawaban:** Nirmala 169 dari 472 potongan harga; 91 menulis "Rp" sekali, 79 berbagi satuan. Orange 182 dari 529; 98 menulis "Rp" sekali, 85 berbagi satuan. (Angka "88 dari 98" di tinjauan 74 memakai batasan rentang yang lebih sempit; yang ini mencakup "hingga" dan "sampai".)
- **Ejaan rating di jawaban:** Nirmala 276 berkoma dan 109 bertitik (sisanya bilangan bulat); Orange 123 dan 66. Nilai rating yang muncul di jawaban Nirmala: 4,6 (1 jawaban), 4,8, 4,9, 5. Orange: 4,4 (1 jawaban), 4,8, 4,9, 5.
- **Angka lain terbanyak di jawaban:** nomor urut, telepon, alamat, jam, jumlah ulasan. Inilah sumber salah hitung bila angka dibaca tanpa konteks.
- Nilai harga berbeda: Nirmala 223 (110 di antaranya muncul di jawaban), Orange 114.

## Acuan untuk nilai wajib

Jumlah jawaban yang menyebut nilai itu (daftar id lengkap ada di berkas JSON, di `ringkasan`). "Tengah" = jawaban yang hanya memuat nilai itu di tengah rentang, jadi **tidak** dihitung.

**Nirmala (NV-P93ZQN), dari 140 jawaban**

| Nilai | ChatGPT | Google | Jawaban | Tengah (C / G) | Id ChatGPT |
|---|---|---|---|---|---|
| Rp650.000 | 2 | 0 | 2 | 3 / 6 | C-H1-1, C-H1-2 |
| Rp4,2 juta | 3 | 0 | 3 | 8 / 5 | C-P3-1, C-P3-2, C-P3-4 |
| Rp2,1 juta | 3 | 0 | 3 | 5 / 6 | C-P3-1, C-P3-2, C-P3-4 |
| Rp300.000 | 6 | 7 | 13 | 5 / 4 | lihat JSON |
| Rp269.000 | 0 | 0 | 0 | 8 / 11 | tidak ada; hanya halaman H-9 |
| Rp13 juta | 10 | 3 | 13 | 1 / 3 | lihat JSON |
| Rating 4,9 | 36 | 17 | **53** | – | lihat JSON |
| Rating 4,8 | 9 | 7 | 16 | – | lihat JSON |

**Orange, dari 124 jawaban**

| Nilai | ChatGPT | Google | Jawaban | Tengah (C / G) |
|---|---|---|---|---|
| Rp650.000 | 6 | 0 | 6 | 3 / 8 |
| Rp4,2 juta | 2 | 0 | 2 | 7 / 6 |
| Rp2,1 juta | 1 | 0 | 1 | 5 / 4 |
| Rp300.000 | 8 | 5 | 13 | 1 / 5 |
| Rp269.000 | 0 | 0 | 0 | tidak muncul sama sekali |
| Rp13 juta | 9 | 5 | 14 | 0 / 2 |
| Rating 4,9 | 33 | 11 | 44 | – |
| Rating 4,8 | 1 | 6 | 7 | – |

Angka ini cocok dengan tinjauan 74 putaran 3: Rp650.000 = 2, Rp4,2 juta = 3, Rp2,1 juta = 3, rating 4,9 = 53 pada Nirmala. Rp13 juta kini 13 jawaban (10 ChatGPT + 3 Google).

"Lima rupiah" (`Rp5`) tidak muncul sebagai nilai harga di pesanan mana pun. Itu uji negatif yang murah.

## Ambigu

**Di jawaban (ChatGPT dan Google): 0 pada kedua pesanan.** Jadi tidak ada potongan ambigu yang bisa mengubah hitungan jawaban atau klaim "tidak ada" untuk jawaban.

**Di halaman Nirmala: 11.** Semuanya dicatat dengan lokasi:

| Id | Teks | Kenapa ambigu |
|---|---|---|
| H-9 | "4.8", "4.6", "4.8" (3 potongan) | nilai aspek: "pelayanan 4.8, harga 4.6, lokasi 4.8"; bukan rating keseluruhan |
| H-11 | "Rp7.500.00" | salah ketik; bisa Rp7.500.000 atau Rp750.000 |
| H-16 | "15.00K" | salah ketik di tabel tarif; mungkin 15.000K |
| H-16 | "125K", "120K" | di judul artikel lain, tanpa kata harga |
| H-16 | "820.000" | ribuan tanpa Rp: "Harga 2025 Mulai 820.000" |
| H-16 | "1,2" (2 potongan) | "Residence 1,2": nomor ruko, bukan desimal |
| H-17 | "23.487" | "23.487+ pasien": jumlah pasien, tanpa Rp |

Tidak ada satu pun yang menyentuh nilai wajib. Bila halaman dipakai untuk klaim "situs tidak mencantumkan harga X", H-11 dan H-16 perlu ditahan untuk nilai Rp7,5 juta, Rp750.000, Rp15 juta, dan Rp820.000.

## Yang perlu diputuskan

1. **Bentuk "-an".** Saya tidak menghitung "Rp2,9 jutaan" sebagai penyebutan Rp2,9 juta. Yang terkena di jawaban: Nirmala 5 nilai (Rp1,7 juta, Rp2 juta, Rp2,9 juta, Rp3 juta, Rp4 juta; total 12 id), Orange 2 nilai (2 id). Bila pembangun memilih menghitungnya, daftar acuan = `id` digabung `id_hanya_bentuk_an`. Yang penting pilihannya satu dan tertulis.
2. **Ujung rentang rating.** "rating 4,9–5,0" saya hitung untuk 4,9 dan 5. Ada 5 potongan di Nirmala (C-A3-2, C-A3-3, C-A3-5, G-P1-3, G-A3-5) dan 1 di Orange (C-A3-5). Semua jawaban itu juga menyebut 4,9 di tempat lain, jadi 53 tidak berubah apa pun pilihannya; untuk rating 5 bisa berubah.
3. **Status halaman.** Saya menandai halaman gagal bila markdown-nya kosong. Kode memakai `pageFailed`, yang bisa lebih ketat. Bila daftar gagalnya berbeda, bandingkan hanya halaman yang sama-sama terbaca.

## Batas acuan ini

- Pemilahan dikerjakan aturan plus tinjauan pola oleh satu peninjau, bukan dua orang yang menandai terpisah. Harga dan rating di jawaban saya periksa paling teliti; halaman pihak ketiga (H-9, H-16, H-17) paling berantakan dan paling mungkin masih salah kelas di "angka lain".
- "K" tanpa Rp di halaman (H-16, tabel tarif dan judul berkata "murah") saya baca sebagai harga dengan catatan `tanpa_rp`. Di jawaban bentuk itu tidak muncul sebagai harga; "2.1K" di jawaban Google selalu jumlah ulasan.
- Acuan hanya mencakup isi tabel bukti (badan jawaban dan halaman resep). Label tautan, judul peta, profil Google, dan halaman situs `S-n` di indeks pencarian belum diinventaris.
- Orange tidak punya kode pesanan di ekspor, jadi berkasnya dinamai menurut id ekspor.

## Cara memakai sebagai garis lulus

Untuk setiap kunci hitungan yang diterbitkan pembaca angka (`jawaban.harga:<nilai>`, `chatgpt.…`, `google.…`, `rating:<nilai>`), bandingkan **himpunan id**-nya dengan `ringkasan.harga[<nilai>].<sumber>.id` atau `ringkasan.rating[<nilai>].<sumber>.id`. Total yang sama dengan id berbeda tetap gagal. Uji khusus yang sudah tersedia di berkas: dua ujung rentang (semua nilai wajib), angka di tengah rentang (`id_hanya_di_tengah_rentang`), dan 53 jawaban rating 4,9 Nirmala.
