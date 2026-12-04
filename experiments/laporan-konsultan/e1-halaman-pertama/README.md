# E1: dua halaman pertama (Orange dan Damessa)

## Tujuan

Menguji satu keputusan: dari seluruh bukti yang tersedia, bisakah Nuave memilih
temuan yang membuat pemilik memahami sesuatu tentang kliniknya dan tahu apa yang
perlu ia lakukan? (Arahan Astra, `../konsultasi/4-astra.md`.)

## Cara

- Data: pesanan tersimpan `849d94f1…` (Orange Dental House, Depok) dan `7d0aa4cd…`
  (Damessa, Jakarta Pusat), keduanya diperiksa 2 Desember 2026, diekspor dengan
  `scripts/clinic-replay/export.sh` ke `.clinic-fixtures/` (di luar Git).
- Identitas dicocokkan: nama, website, wilayah (Depok / Jakarta Pusat), 18
  pertanyaan per pesanan (14 tanpa nama, 4 bernama), 5 pengulangan per pertanyaan
  di ChatGPT dan Google.
- Kode (skrip sekali pakai di luar Git) membongkar tiap jawaban ChatGPT (teks utuh,
  sumber, entitas lokal) dan tiap hasil Google (teks ringkasan AI, rujukan, daftar
  peta, 10 hasil biasa) per pertanyaan dan pengulangan. Hitungan dipakai dari
  catatan `counts` pesanan (hitungan resmi mesin), bukan hitungan ulang saya;
  hitungan ulang saya beda 1 di satu pertanyaan Orange (L2: 2 lawan 3). Sebabnya
  (ditemukan Astra): pada L2-4, Orange tidak ada di teks jawaban tetapi ada di
  daftar tempat yang menyertai jawaban ChatGPT; penghitung mesin ikut menghitung
  daftar itu, bongkaran saya hanya membaca teks. "Disebut dalam teks" dan "muncul
  di daftar tempat" dibedakan setiap kali itu memengaruhi klaim.
- Claude membaca jawaban untuk pertanyaan kunci, memilih sudut cerita, mencocokkan
  dengan halaman website yang tersimpan, lalu menulis.
- Biaya model: USD 0. Tidak ada panggilan berbayar.
- Jumlah kata (revisi 1): `orange.md` dan `damessa.md`, lihat bagian Revisi 1.

## Kenapa sudutnya begitu

**Orange.** Titik awal dari Astra (biaya scaling lawan klinik murah) bertahan,
dengan penjelasan yang lebih tajam setelah membaca isinya: ChatGPT memperkenalkan
Orange lewat satu angka yang konsisten (Rp249.000) dari halaman /depok, sedangkan
ringkasan AI Google untuk "murah" menyusun daftar dari profil bisnis Google
(nama klinik persis nama profil, rujukan ke daftar tempat Google), dan Orange tidak
pernah ada di peta. Jadi peta muncul di halaman pertama bukan sebagai pembuka,
tetapi karena ia menjelaskan perbedaan di ringkasan AI Google.

**Damessa.** Titik awal Astra (bernama lawan tanpa nama) diganti. Saat membaca
jawaban bernama, kelima jawaban ChatGPT untuk "jam buka dan lokasi Damessa
Jakarta Pusat" menyatakan Damessa tidak punya cabang di Jakarta Pusat. Halaman
`damessa.id/lokasi` membenarkan: 24 cabang, tidak ada di Jakarta Pusat. Itu
menjelaskan hampir semua angka nol, dan laporan lama tidak menyadarinya. Data
Depok dari pesanan Orange (hari sama, cara sama) memberi gambaran di wilayah
yang memang ada cabangnya.

## Rujukan klaim penting

Kode pertanyaan dan pengulangan merujuk ke pesanan masing-masing.

### Orange (`849d94f1…`)

| Klaim | Dasar |
|---|---|
| "biaya scaling gigi di Depok": ChatGPT 5/5, ringkasan AI Google 5/5 menyebut Orange | `counts.byQuestion.H1`: chatgptMentions 5, aiShown 5, aiMentions 5 |
| "klinik gigi murah di Depok": ChatGPT 5/5, urutan 2–5; ringkasan AI tampil 5, menyebut 0 | `byQuestion.H2`: chatgptMentions 5, listPositions [2,5,4,3,5], aiShown 5, aiMentions 0 |
| Kesepuluh jawaban H1 dan H2 memperkenalkan Orange dengan Rp249.000 dan mengutip /depok | Teks jawaban H1-1…5 dan H2-1…5; sumber tiap jawaban memuat `orangedentalhouse.com/depok/` |
| Kutipan "Harga scaling tercantum Rp249.000" | ChatGPT H1-1 |
| /depok dikutip di 17 dari 70 jawaban tanpa nama | `counts.chatgpt.ownPagesCitedUnnamed` |
| Ringkasan AI "biaya scaling" merujuk Alodokter dan menulis Orange Rp249.000 | Google H1-1…5 (teks sama), rujukan alodokter.com |
| Ringkasan AI "murah" menyebut 7 klinik dengan nama profil Google dan merujuk ke daftar tempat Google | Google H2-1…5 (teks sama); rujukan berupa tautan `google.com/searchviewer` (penampil tempat Google) |
| Orange 0 dari 60 peta | `counts.google.mapShownUnnamed` 60, `mapMentionsUnnamed` 0 |
| Cek ulang: 5/5 dan 0/5 | `byQuestion.H2` |

### Damessa (`7d0aa4cd…`)

| Klaim | Dasar |
|---|---|
| 1 dari 70 jawaban ChatGPT; ringkasan AI tampil 13, menyebut 0 | `counts.chatgpt.unnamedMentions` 1; `google.aiShownUnnamed` 13, `aiMentionsUnnamed` 0 |
| 24 cabang, tidak ada di Jakarta Pusat | halaman tersimpan `damessa.id/lokasi`: daftar per wilayah (Jakarta Selatan, Jakarta Timur, Cibubur, Bekasi, Bogor, Depok, Tangerang, Tangerang Selatan) dan kalimat "24 cabang klinik gigi" |
| Kelima jawaban N3 menyatakan cabang Jakarta Pusat belum tercantum; kutipan | ChatGPT N3-1…5; kutipan dari N3-4 (aslinya bercetak tebal) |
| Promo Rp249.000 dan syarat "Khusus pasien baru…" | ChatGPT N2-1 (merujuk halaman promo Damessa; halaman promo itu tidak ada di 100 halaman yang kami simpan) |
| Harga normal Rp550.000–770.000 sama dengan halaman layanan | ChatGPT N2-1; halaman tersimpan `damessa.id/layanan/dental-treatment/scaling-gigi` ("Rp 550,000 sampai Rp 770,000") |
| Satu kemunculan tanpa nama: A2, urutan kelima, kutipan cicilan, sumber /keuntungan | ChatGPT A2-1; `counts.chatgpt.ownPagesCitedUnnamed` [/keuntungan, 1] |
| Depok: 17 dari 70; Damessa Grand Depok City 5/5 di "terdekat di Depok Timur"; ringkasan AI 5 dari 22 | Pesanan Orange: `counts.chatgpt.brandsUnnamed` Damessa 17; ChatGPT T2-1…5; `google.brandsAi` Damessa 5, `aiShownUnnamed` 22 |

## Bukti yang membatasi simpulan

- **Orange.** Halaman /depok tidak termasuk 100 halaman website yang dibaca mesin
  (mesin banyak membaca halaman promo cabang lain). Jadi kecocokan Rp249.000 dengan
  cabang Depok belum bisa dipastikan. Halaman promo umum menulis "mulai dari Rp
  249.000" untuk "cabang tier 1", sedangkan halaman promo pembukaan Sawangan
  menulis harga lain (Rp199.000). Profil Google Orange sendiri gagal diambil
  (`profiles`: own profile null), sehingga pekerjaan pertama ditulis sebagai
  pemeriksaan, bukan perbaikan. Kalimat "Google menyusun jawabannya dari profil
  bisnis yang ia kenal" adalah penilaian (bertanda), bukan sebab yang terbukti.
- **Damessa.** Data Depok berasal dari pertanyaan yang disusun untuk Orange, jadi
  tidak setara dengan pemeriksaan Damessa sendiri. Disebut di halaman sebagai
  gambaran awal.

## Fakta yang sengaja disisihkan

- **Orange:** ChatGPT menyebut FDC di 43 dari 70 jawaban (pembanding terkuat).
  Disisihkan karena halaman pertama sudah punya kontras yang lebih tajam di dalam
  klinik itu sendiri (dua pertanyaan, dua layanan), dan pembanding pesaing lebih
  cocok di bagian dalam laporan.
- **Damessa:** promo Rp249.000 dan syaratnya memang masuk, tetapi soal skema
  markup dan JavaScript (temuan laporan lama) disisihkan. Tidak ada bukti bahwa
  keduanya mengubah hasil, dan ChatGPT terbukti membaca website dengan benar.

## Catatan untuk mesin (temuan sampingan)

1. **Wilayah tanpa cabang lolos ke pemeriksaan.** Damessa dipesan untuk Jakarta
   Pusat, wilayah tanpa cabang. Mesin tidak mendeteksinya dan menulis laporan
   berisi celah palsu. Mesin perlu mencocokkan wilayah dengan daftar cabang
   (dari website) sebelum bertanya, atau setidaknya menyebutnya di laporan.
2. **Pembacaan website melewatkan halaman cabang.** Untuk Orange, 100 halaman
   yang dibaca didominasi promo cabang lain; halaman /depok yang paling sering
   dikutip ChatGPT justru tidak terbaca. Halaman yang dikutip AI perlu dibaca
   ulang secara khusus.
3. **Isi ringkasan AI Google menyimpan rujukannya.** Rujukan `searchviewer`
   (tempat Google) dan nama klinik bercetak tebal bisa dipakai kode untuk
   membedakan ringkasan yang bersumber dari daftar tempat dan yang bersumber dari
   artikel.


## Hasil draf pertama

Astra: belum lulus (`../konsultasi/5-astra.md`). Orange gagal karena kesimpulan
tentang *mengapa* klinik disebut (halaman cabang "membawa masuk", Google memilih
dari profil "yang ia kenal") tidak diuji oleh data, dan urutan "kedua sampai
kelima" diambil dari daftar tempat, bukan dari teks. Damessa gagal karena
melewatkan temuan terpenting: ringkasan AI Google menyebut alamat Johar Baru,
padahal daftar cabang di website tidak mencantumkan Jakarta Pusat. Draf juga
menyatakan "tidak punya cabang" sebagai fakta (website hanya menunjukkan tidak
tercantum), dan memakai angka Depok dari pesanan klinik lain.

## Revisi 1

Perubahan sesuai arahan Astra:

- **Orange:** judul jadi temuan yang bisa diuji. Kalimat sebab dihapus. Urutan
  dihapus. Tindakan pertama diganti menjadi mencocokkan Rp249.000 dengan tarif
  dan syarat cabang Depok, karena itu angka yang dibaca calon pasien dan halaman
  /depok belum terbaca. Batas itu kini tertulis di halaman pelanggan.
- **Damessa:** dibuka dengan dua keterangan lokasi yang berbeda, ChatGPT dan
  Google dipisah dengan pertanyaannya masing-masing. "Tidak punya cabang",
  "membaca dengan benar", rincian harga, dan angka Depok dihapus. Tindakan pertama
  jadi memastikan status alamat Johar Baru. Cek ulang memakai dua pertanyaan dari
  pesanan Damessa sendiri.

### Rujukan tambahan (revisi 1)

| Klaim | Dasar |
|---|---|
| Orange: kelima ringkasan AI "biaya scaling" menulis Orange dengan Rp249.000 | Google H1-1…5: teks "**Rp249.000** (Orange Dental Depok)" |
| Orange: promo "mulai dari Rp 249.000" untuk cabang tier 1 | halaman tersimpan `orangedentalhouse.com/promotions` dan `/promo/*` ("Promo Cabang Tier 1 … mulai dari Rp 249.000") |
| Orange: promo pembukaan Sawangan Rp199.000 | halaman tersimpan `orangedentalhouse.com/grand-opening-promo-orange-dental-sawangan` ("Promo Scaling Gigi hanya Rp 345.000 Rp 199.000") |
| Damessa: 4 dari 5 ringkasan AI untuk harga scaling menyebut Jl. Percetakan Negara II No.19A, Johar Baru | Google N2-1, N2-2, N2-4, N2-5 (N2-3 tidak) |
| Damessa: kutipan "Dalam unggahan resmi Damessa tercantum lokasi di area Johar Baru" | Google N2-1 (aslinya "Johar Baru" bercetak tebal) |
| Damessa: ringkasan yang menyarankan konfirmasi | Google N2-5 ("sebaiknya konfirmasi langsung ke CS sebelum berkunjung") |
| Damessa: rujukan Instagram | Google N2-1, rujukan `instagram.com/p/DE7E7wNSVKh/` |
| Damessa: 1 dari 5 ringkasan untuk asuransi menyebut Johar Baru | Google N4-1 |
| Damessa: alamat Johar Baru tidak ada di website yang dibaca | pencarian "percetakan" dan "johar" di 100 halaman tersimpan (`page.json`, `site-pages.json`): 0 hasil |

### Bukti yang membatasi tindakan pertama

- **Orange:** halaman /depok tidak terbaca dan profil Google Orange gagal
  diambil; tindakan ditulis sebagai pencocokan, bukan perbaikan yang pasti.
- **Damessa:** website yang dibaca hanya 100 halaman; alamat Johar Baru bisa saja
  ada di halaman yang tidak terbaca. Dua ringkasan lain (N1-4, N1-5, pertanyaan
  "bagus nggak") juga menyebut Johar Baru, dan N1-5 menambah alamat di Gambir;
  belum dimasukkan ke halaman supaya halaman pertama tetap fokus pada satu alamat.
  Tindakan ditulis sebagai memastikan status, dengan dua cabang keputusan.

## Hasil revisi 1

Menunggu penilaian Astra.
