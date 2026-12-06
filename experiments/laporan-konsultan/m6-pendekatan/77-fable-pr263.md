FAIL

# 77 — Tinjauan PR #263 (E1b, pembaca angka), Fable, peninjau independen

Yang ditinjau: `claude/pr-e1b-angka` di `af0980c`, terhadap `claude/pr-e1-tabel-bukti`. Arahan: [75-astra-angka.md](./75-astra-angka.md). Acuan lama: [76-fable-acuan-angka.md](./76-fable-acuan-angka.md). Saya tidak mengubah kode.

## Putusan singkat

Pembaca angkanya sendiri **bagus dan tidak overfit pada bentuk harga**: di teks yang belum pernah dilihat pembangun, hampir semua harga dan rating terbaca sama dengan acuan baru saya, dan sisanya ditahan sebagai ambigu (arah aman). Rentang, satuan bersama, "s.d./sampai/hingga", "jt/rb/k", "Rp." dan ",-" semuanya benar.

PR tetap **gagal** karena tiga hal yang bisa membuat hitungan salah atau "tidak ada" palsu lolos tanpa tanda apa pun:

1. **Masih ada jalan belakang lewat `frasa`.** Angka polos tanpa titik (`frasa:650000`) diterima dan dihitung menurut nilai oleh pencocok lama, yang masih punya salah baca rentang.
2. **Aturan "kalimat tentang ulasan = hitungan" menelan harga.** Harga tanpa "Rp" di kalimat yang menyebut ulasan menjadi `angka_lain`, bukan ambigu, sehingga tidak ada yang menahan.
3. **Bentuk "-an" bertanda hubung dihitung sebagai nilai pasti** ("Rp1.9 juta-an"), berlawanan dengan keputusan 6 Desember. Bentuk ini ada di data nyata kedua pesanan.

Ketiganya perbaikan kecil. Nomor 1 dan 2 wajib beres sebelum E3 memberi penulis akses ke `harga:`, `frasa:` dan `cari`.

## Yang dijalankan

| Pemeriksaan | Hasil |
|---|---|
| `npm run check` | lulus (0 galat; 24 peringatan lint lama) |
| `npx vitest run` | 3.638 uji; putaran pertama 1 gagal di `src/lib/clinic-report/pipeline.test.ts` (uji coba-ulang pemeriksa, berkas yang tidak disentuh PR), putaran kedua dan berkas itu sendirian lulus. Goyah, bukan dari PR ini. |
| `vitest run src/lib/clinic-report` | 24 berkas, 319 uji, lulus |
| Gerbang lokal `numbers.spec.ts` + `fact-book.spec.ts` (`CLINIC_REPLAY=1`) | 25 uji lulus: 0 selisih daftar id, sisa beda persis tiga baris yang tercatat di `numbers.spec.ts:35-47` |
| Seluruh `scripts/clinic-replay` | 55 lulus, 9 dilewati, 1 gagal: `rules-view-new.spec.ts` butuh `rules-rewrite.json` yang tidak ada di fixtures. Bukan bagian PR ini. |
| Build | tidak dijalankan |

Catatan: menjalankan seluruh folder replay menulis ulang berkas turunan di `.clinic-fixtures/*/replay/` dan `fakta-replay/` (di luar Git). Ekspor mentah tidak berubah.

## 1. Uji overfit dengan acuan baru

Acuan baru saya tulis dulu, baru pembaca dijalankan. Dua berkas, di luar Git:

- `.clinic-fixtures/acuan-angka/holdout-situs-tautan.json`: semua harga dan rating di teks indeks pencarian yang **bukan** bagian tabel bukti: label tautan, judul sumber dan judul peta pada `C-`/`G-`, dan halaman situs `S-n`. Nirmala 6 potongan, Orange 237 (232 harga, 5 rating; kebanyakan dari 100 halaman situs Orange).
- `.clinic-fixtures/acuan-angka/holdout-kalimat.json`: 58 kalimat buatan saya dengan bentuk yang belum muncul di ekspor.

Profil Google (`P-n`) tidak saya masukkan: `savedTable` gerbang tidak memuatnya, jadi belum diuji siapa pun.

### Bagian A, teks nyata

| Pesanan | Sama persis | Ditahan (ambigu, aman) | Salah |
|---|---|---|---|
| Nirmala | 5 dari 6 | 1 ("300-400rb" tanpa kata harga) | 1 harga lebih: "Rp5" |
| Orange | 229 dari 237 | 7 ("800ribuan", "140ribuan", "4.9 Google Rating") | 1: "Rp1.9 juta-an" dihitung pasti |

Yang benar di luar dugaan: "3,499 juta" terbaca Rp3.499.000; dua salah ketik situs ("Rp 1.1499.000", "Rp 18.660.0" di ujung teks terpotong) menjadi ambigu, bukan harga.

Dua yang salah:

- **"Rp5" dari dalam alamat situs** (Nirmala `G-T1-3`, token acak di tautan `google.com/goto?url=…eRp5Ep87…`). `cari(indeks, "harga:5")` mengembalikan 1 temuan pasti. Ini uji negatif "lima rupiah" dari tinjauan 76, dan ia gagal di indeks pencarian. Sebabnya: awal angka boleh menempel pada huruf kecil sebelum "Rp" (`numbers.ts:258-264`), dan aturan "alamat situs" dikecualikan bila ada mata uang (`numbers.ts:356-357`, `&& !a.cur`). Hitungan jawaban tidak terkena karena badan jawaban tidak memuat alamat. Dampak kecil, tetapi polanya umum: token acak apa pun yang memuat "Rp" + angka menjadi harga pasti.
- **"-an" bertanda hubung**, lihat temuan T3.

### Bagian B, 58 kalimat buatan

| Hasil | Jumlah |
|---|---|
| Sama persis | 47 |
| Ditahan sebagai ambigu (aman) | 6 |
| Harga hilang tanpa tanda ("tidak ada" palsu bisa lolos) | 3 (K-33, K-51, K-56) |
| "-an" bertanda hubung dihitung pasti | 2 (K-5, K-27) |

Yang ditahan dengan benar: "250-300 ribu per gigi" (tanpa kata harga), tabel rating tanpa kata "rating" di barisnya, "kena 1,5 juta", "5 jutaan … 150rb per bulan". Menahan di sini wajar.

## 2. Temuan yang menggagalkan

### T1. `frasa` masih menghitung nilai (jalan belakang)

`phraseFact` menolak frasa hanya bila `valuesInPhrase` menemukan harga, rating atau ambigu (`fact-book.ts:423`). Angka polos empat digit atau lebih tanpa titik dan tanpa kata harga dibaca pembaca sebagai `angka_lain` (`numbers.ts:549-558`), jadi lolos. Setelah lolos, pencocok lama mencocokkannya **menurut nilai** (`phrase-match.ts:140-145`): `frasa:650000` cocok dengan "Rp650.000".

Bukti pada ekspor beku, dengan setiap nilai harga acuan ditulis polos:

| Pesanan | Nilai diuji | Diterima `frasa` | Daftar id beda dari `harga:` | Nol palsu |
|---|---|---|---|---|
| Nirmala | 223 | 223 | 14 | 4 |
| Orange | 114 | 114 | 12 | 7 |

Contoh Nirmala: `{{jawaban.frasa:2100000}}` menjadi "0 dari 140" tanpa masalah apa pun, padahal `{{jawaban.harga:2100000}}` = 3 dari 140 (C-P3-1, C-P3-2, C-P3-4, "Rp2,1–4,2 juta"). Kalimat "Tidak pernah disebut: {{jawaban.frasa:2100000}}" lolos `renderRefs` dengan nol masalah. Ini persis batas C tinjauan 74 yang hendak ditutup E1b; ia masih terbuka lewat ejaan polos, dan ejaan polos adalah ejaan yang dicontohkan kamus penulis (`fact-book.ts:527`, `{{jawaban.harga:650000}}`).

Hal yang sama berlaku untuk `cari`: `cari(indeks, "2100000")` memakai jalur tulisan (`evidence-table.ts:343-344`) dan menemukan 1 dokumen; jalur nilai menemukan lebih banyak. "650000,00" dan "0650000" juga lolos. Kalimat SPEC "`frasa` hanya untuk kata" (`SPEC.md:489`) belum benar.

Saran: `frasa` dan jalur tulisan `cari` menolak setiap frasa yang memuat angka 1.000 ke atas yang bukan tahun, atau mencocokkan angka di `frasa` menurut tulisan saja. Tambahkan uji `frasa:650000`, `frasa:2100000`, `frasa:13000000`.

### T2. Kata "ulasan" dan kata hitungan menelan harga

`numbers.ts:408-422` menjadikan angka `angka_lain/jumlah` (pasti bukan harga) dalam tiga keadaan. Dua di antaranya terlalu longgar:

- **Cabang "kalimat tentang ulasan"** (`numbers.ts:416-418`): kata "ulasan" atau "review" di 30 huruf sebelum angka, tanpa kata harga dari daftar `PRICE_WORDS` (`numbers.ts:92-93`). Daftar itu tidak memuat "cuma", "kena", "ditagih", "habis".
  - "Menurut ulasan, scaling di sana cuma 200 ribu." → `jumlah` 200. `{{chatgpt.harga:200000}}` = "0 dari 2", nol masalah, "Tidak pernah disebut" lolos.
  - "Ulasan menyebut 12 juta untuk implan" → `jumlah`. "Berdasarkan review, behel di sini 5 juta" → `jumlah`.
  - "Review pasien: scaling 350.000, tambal 400.000" → yang pertama `jumlah`, yang kedua ambigu. Hasilnya bergantung pada jendela 30 huruf, bukan pada makna.
- **Kata hitungan sesudah angka** (`COUNT_AFTER`, `numbers.ts:99-100`) berlaku walau barisnya berkata harga: "Biaya 350.000 pasien umum", "Harga 350 ribu orang dewasa", "Tarif 150.000 kali kunjungan" → semuanya `jumlah`.

Bukti bahwa cabang pertama disetel ke acuan: di seluruh indeks Nirmala dan Orange, cabang itu hanya menangkap **satu** potongan yang memang hitungan ("Ulasan sangat banyak, sekitar 19 ribu", Orange `C-T1-5`) dan dua tahun ("sejak 2005"). Sisanya ditangkap aturan yang lebih sempit ("Ulasan: 19.282", "1.203 ulasan"). Jadi satu aturan lebar dibuat untuk satu potongan acuan.

Dengan "Rp" di depan, harga selamat ("Ulasan pasien: biayanya Rp300.000" terbaca harga). Yang terkena hanya harga tanpa "Rp", dan itu bentuk yang biasa di kutipan ulasan dan label tautan.

Saran: di kedua keadaan itu hasilnya `ambigu` (bisa harga), bukan `angka_lain`, kecuali kata hitungannya menempel langsung ("19.282 ulasan", "Ulasan: 19.282"). Akibat di gerbang: satu potongan Orange pindah dari "lain" ke ambigu dan tidak mengubah daftar nilai mana pun.

### T3. "-an" bertanda hubung dihitung sebagai nilai pasti

`ATOM` hanya mengenali "an" yang menempel (`numbers.ts:81`). "Rp1.9 juta-an", "Rp300 ribu-an", "Rp 2jt-an", "2 juta-an", "Rp350.000-an" terbaca harga pasti. Contoh: bukti "Behel sekitar Rp1.9 juta-an." membuat `{{chatgpt.harga:1900000}}` = "1 dari 2"; dengan "Rp1,9 jutaan" hasilnya ditahan (`belum-pasti`), sesuai keputusan.

Bentuk ini nyata: "Rp1.9 juta-an" ada di judul sumber Google pada kedua ekspor (Orange `G-H3-5` dan lainnya; Nirmala juga). Hari ini ia hanya ada di teks indeks (`cari`), belum di badan jawaban, jadi daftar acuan lama tidak terkena. Itu kebetulan data, bukan jaminan.

Saran: terima "-an" dengan atau tanpa tanda hubung, juga sesudah angka penuh ("Rp350.000-an").

## 3. Dua sisa beda di gerbang

Keduanya saya terima; pembaca lebih tepat daripada acuan saya.

- **H-16 "Harga 2025 Mulai 820.000"** (daftar iklan rental mobil): memang harga. Acuan saya menahannya karena tanpa "Rp". `halaman.harga:820000` = 1 (H-16).
- **H-17 "23.487+ pasien"**: memang jumlah pasien. Kata hitungannya menempel langsung, jadi ini bukan kasus T2.

Tidak ada nilai wajib yang tersentuh. Satu catatan dari tinjauan 76 belum terpenuhi: salah ketik hanya ditahan untuk **satu** bacaan. "Rp7.500.00" (H-11) ditahan untuk Rp750.000 saja, tidak untuk Rp7.500.000 (`numbers.ts:156-161`); "Rp 18.660.0" (Orange `S-16`, teks terpotong) terbaca 186.600, jadi `cari "harga:18660000"` kosong tanpa tanda. Kecil, tetapi "tidak ada" untuk bacaan yang lain bisa lolos.

## 4. Satu cara menghitung, dan `uncertain`

- **Satu cara menghitung: belum.** Lihat T1. Frasa bertitik, ber-"Rp", bersatuan, dan rating berdesimal memang ditolak dengan petunjuk "pakai harga: atau rating:" (`fact-book.ts:389-401`); yang lolos adalah angka polos.
- **`uncertain` menahan: ya, di tempat ia terpasang.** `renderRefs` mengganti rujukan dengan `[[belum-pasti:…]]` dan mencatat masalah `uncertain`, juga untuk `|x` dan `|y` (`fact-refs.ts:123-130`). Saya uji: angka ambigu di bukti lain; sumber gagal dengan x = 0; bentuk "-an" menempel dengan x = 0; "4.900" di samping kata rating. Semua tertahan. Tidak ada pemanggil `lookupFact` lain di `src` yang merender angka.
- Batasnya: `uncertain` hanya sebaik pemilahan ambigu. T2 dan T3 adalah kasus yang tidak pernah sampai ke sana.

## 5. Catatan kecil (tidak menggagalkan)

- Rentang campur "Rp350.000 – 4,9 bintang" menjadi satu ambigu "bisa harga" saja; ratingnya hilang untuk `rating:4,9`. Jarang, tetapi gaya peta bisa menulis harga dan rating bersebelahan.
- Bilangan dengan kata ("sejuta", "tiga ratus ribu", "setengah juta") tidak dibaca sama sekali. Batas ini belum tertulis di SPEC; "tidak ada" tidak boleh bersandar padanya.
- Profil Google (`P-n`) belum punya acuan dan belum masuk gerbang.

## Syarat lulus putaran berikut

1. `frasa:` dan jalur tulisan `cari` menolak angka bernilai harga yang ditulis polos; uji dengan `frasa:2100000` pada Nirmala (harus ditolak, bukan "0 dari 140").
2. Angka di kalimat ulasan atau di depan kata hitungan menjadi ambigu bila bisa harga; uji dengan K-33, K-51, K-56 dari `holdout-kalimat.json`.
3. "-an" bertanda hubung tidak dihitung; uji dengan K-5, K-27 dan `cari "harga:1900000"`.
4. Angka di dalam alamat situs tidak pernah menjadi harga walau ada "Rp"; `cari "harga:5"` pada indeks Nirmala kosong.
5. Gerbang lama tetap 0 selisih daftar id.

## Putaran 2

PASS

Yang ditinjau: `b93790c` (tiga aturan dari tinjauan di atas). E1b **layak digabung**. Tiga temuan yang menggagalkan sudah beres, dan perbaikannya berlaku umum: ia lulus pada acuan baru yang belum pernah dilihat pembangun, bukan hanya pada contoh di tinjauan saya. Ada empat catatan lanjutan; satu di antaranya (pencarian jam dan telepon) perlu diputuskan sebelum E3.

### Yang dijalankan

| Pemeriksaan | Hasil |
|---|---|
| `npm run check` | lulus (0 galat) |
| `npx vitest run` | 207 berkas, 3.654 uji, semua lulus |
| Gerbang lokal `numbers.spec.ts`, `fact-book.spec.ts`, `from-order.spec.ts` (`CLINIC_REPLAY=1`) | 31 uji lulus; daftar id acuan tetap 0 selisih |
| Build | tidak dijalankan |

### Acuan baru putaran 2

Ditulis dulu, baru pembaca dijalankan. Keduanya di luar Git:

- `.clinic-fixtures/acuan-angka/holdout2-teks-lain.json`: teks nyata yang belum pernah dipakai, yaitu profil Google, laporan dan draf tersimpan, lembar temuan, dan fakta situs dari kedua pesanan. 170 teks, 291 potongan.
- `.clinic-fixtures/acuan-angka/holdout2-kalimat.json`: 58 kalimat baru, lain dari putaran 1 dan lain dari contoh di tinjauan saya.

| Acuan | Sama persis | Ditahan (ambigu, aman) | Salah |
|---|---|---|---|
| Teks nyata: 163 harga, 34 rating | 197 dari 197 | 0 | 0 |
| Teks nyata: 22 jumlah (ulasan, pasien) | 19 | 3 | 0 jadi harga |
| Teks nyata: 71 hitungan "N dari 5 jawaban" | 0 | 71 (ambigu "bisa rating") | 0 jadi rating pasti |
| 58 kalimat baru | 46 | 11 | 1 (L-51) |
| Acuan putaran 1, teks nyata | Nirmala 5 dari 6, Orange 230 dari 237 | 1 dan 7 | 0 |
| Acuan putaran 1, 58 kalimat | 52 | 6 | 0 |

Satu rating lebih di teks nyata: sel tabel laporan "5 dari 5 / 5" terbaca rating "5 / 5" (tiga kali, di laporan Nuave sendiri, bukan bukti). Tidak berbahaya, tetapi menunjukkan bilangan bulat di depan "/ 5" selalu dianggap rating.

### Tiga temuan putaran 1

- **T1, jalan belakang `frasa`: tertutup.** Semua ejaan polos yang dulu lolos ("650000", "650000,00", "0650000", "13000000", "4 9", "5") kini ditolak di `frasa` dan di `cari`, dengan galat, bukan "tidak ditemukan" (`phrase-match.ts`, `evidence-table.ts:349`, `:361`). `{{jawaban.frasa:2100000}}` menjadi rujukan tidak dikenal; `harga:2100000` tetap 3 dari 140.
- **T2, ulasan dan kata hitungan: beres.** K-33, K-51, K-56 dan sembilan kalimat baru sejenis ("habis 400 ribu", "Biaya 275.000 pasien baru", "Harga 450 ribu orang", "14 juta orang bilang mahal") terbaca harga atau ambigu; tidak ada lagi yang menjadi `angka_lain`. Hitungan yang jelas ("4.500 pasien", "1.850 review", "12 ribu ulasan") tidak menjadi harga pasti.
- **T3, "-an": beres** untuk "juta-an", "rb-an", "jt-an", "Rp499.000-an", juga rentang ("Rp 3 jutaan – Rp 5 jutaan"). `cari "harga:1900000"` kini menandai judul "Rp1.9 juta-an" sebagai belum pasti.
- Alamat situs: `cari "harga:5"` kosong di kedua indeks. Salah ketik kini ditahan untuk dua bacaan ("Rp 18.660.0" menahan `harga:18660000`).
- Tidak ada penahanan berlebih: dari 223 nilai harga Nirmala dan 114 Orange di acuan lama, tidak satu pun yang kini berstatus belum pasti di jawaban. Yang baru tertahan hanya `harga:19000` Orange (dari "19 ribu+ ulasan"), nilai yang memang bukan harga. Nilai wajib tidak berubah.

### Akibat samping: jam, telepon, dan tahun tidak bisa dicari sebagai tulisan

Penilaian saya: **bisa diterima untuk E1b, tetapi harus dicatat dan diputuskan sebelum E3.**

- Arahnya aman. `cari "0811-1766-161"`, `cari "08.00"`, `cari "24 jam"`, `frasa:24 jam` semuanya berakhir galat atau rujukan tidak dikenal, tidak pernah "0" atau "tidak ditemukan". Jadi tidak ada klaim "tidak ada" palsu yang bisa lolos dari sini.
- Mengutip tetap jalan: `{{kutip:C-P1-1:"08.00–21.00"}}` dan kutipan nomor telepon lolos seperti biasa. Kata tetap bisa dicari ("whatsapp", "senin").
- Yang hilang adalah kemampuan, bukan keamanan. "Situs tidak mencantumkan nomor WhatsApp" hanya bisa didukung dengan mencari **kata** "whatsapp"; itu membuktikan katanya tidak ada, bukan nomornya. "N jawaban menulis jam buka 08.00–21.00" dan "nomor ini tidak ada di situs" tidak bisa dihitung atau dicari sama sekali.
- Ini menyimpang dari arahan Astra (75, butir 1: jam, telepon, dan tahun tetap bisa dicari sebagai tulisan), dan SPEC belum mencatatnya sebagai batas. Petunjuk galatnya juga menyesatkan untuk kasus ini: "pakai harga: atau rating:" (`fact-book.ts:394`).
- Saran sebelum E3: catat batas ini di SPEC, lalu pilih satu. (a) Klaim tentang jam dan telepon hanya lewat kutipan dan fakta terstruktur (profil, fakta situs). (b) Tambah pencarian angka menurut **tulisan** saja, tidak pernah menurut nilai, dan hanya untuk bentuk yang pembaca angka pilah sebagai telepon, jam, atau tahun.

### Catatan lanjutan (tidak menggagalkan)

1. **Rating di depan kata satuan hilang** (L-51): "Rating turun dari 4,9 ke 4,7 tahun ini." → "4,7" menjadi `angka_lain/satuan` karena "tahun" (`numbers.ts:586`). `rating:4,7` bisa "tidak ada" tanpa tanda. Saran: desimal 1–5 di klausa yang memuat kata rating menjadi ambigu, bukan satuan.
2. **Aturan alamat situs bisa menelan harga yang menempel pada titik** (`numbers.ts:94`): "Harga scaling Rp300.000.Id card…" tidak terbaca sama sekali, karena "Rp300.000.Id" cocok sebagai nama domain. Jarang, tetapi arahnya tidak aman. Saran: label domain wajib memuat huruf, dan tidak boleh diawali mata uang.
3. **"N dari 5 jawaban" menjadi ambigu "bisa rating".** Aman, tetapi bila kalimat seperti itu muncul di bukti, `rating:5` dan `rating:4` akan tertahan. Kata "jawaban", "kali", "dokter" sesudah "dari 5" bisa dijadikan tanda pasti bukan rating.
4. "Rp300.000 an" (dengan spasi) dihitung pasti. Bilangan dengan kata ("sejuta") tetap tidak dibaca; belum tertulis di SPEC.
