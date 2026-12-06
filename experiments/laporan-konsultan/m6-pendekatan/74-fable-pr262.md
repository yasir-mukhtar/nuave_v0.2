**PASS** (boleh digabung; temuan 1 sampai 3 wajib beres sebelum E3 memakai `frasa` dan `cari`)

# Tinjauan Fable atas PR #262 (E1, tabel bukti)

6 Desember 2026. Commit `51ee47b`, dibanding `5b713ef` (main). Saya tidak mengubah kode.

## Yang saya jalankan sendiri

| Pemeriksaan | Hasil |
|---|---|
| `npm ci`, lalu `npm run check` | lulus (exit 0) |
| `npx vitest run` | 206 berkas, 3.573 tes, semua lulus |
| `CLINIC_REPLAY=1 npx vitest run --config vitest.live-provider.config.ts scripts/clinic-replay/fact-book.spec.ts scripts/clinic-replay/from-order.spec.ts` (dengan `CLINIC_FIXTURES_DIR` ke ekspor) | 2 berkas, 20 tes, semua lulus, tidak ada yang dilewati |
| `npm run build` | tidak dijalankan |

Dua skrip coba saya (data buatan dan ekspor Nirmala) ada di luar repo, tidak masuk Git.

## Syarat lulus E1 di rencana 73

Keempatnya terpenuhi dan diuji sungguhan:

- Ubah merek atau tanggal menghentikan pesanan sebelum model: `fakta-case.test.ts:571` (dua kasus, pemanggil penggolong dihitung 0).
- Hapus satu jawaban sebelum beku menurunkan penyebut: `fakta-case.test.ts:641`.
- Tukar sumber kutipan ditolak: `evidence-table.test.ts` ("swapped") dan `fact-book.spec.ts` pada Nirmala.
- Kutipan `H-2` diterima dengan label situs, bukan "Ringkasan AI Google": diuji pada data buatan dan pada Nirmala.

Angka AC-01 Nirmala tetap (15/70, Google 6/30, FDC 44/70). Pesanan E5 dan pesanan pelanggan tidak tersentuh: cek baru di `report-steps.ts:683-687` dijaga `usesReleaseQueue` (hanya `fakta`), `harvestNameForms` memberi hasil yang sama, `pageText` fungsi baru. Tidak ada kode lain yang membaca `bodies`.

Belum ada jalur hidup yang memakai `renderRefs`, `frasa`, atau `cari` (laporan fakta masih disusun langkah E5). Karena itu temuan di bawah belum bisa sampai ke laporan. Itulah alasan putusannya PASS.

## Temuan

### 1. `frasa` dan `cari` mencocokkan potongan teks, tanpa batas kata atau angka (sedang, wajib sebelum E3)

`evidence-table.ts:138-141` dan `:157-183`, dipakai `fact-book.ts:366-380`. Pencocokan memakai `includes` sesudah `squash`.

Cara mereproduksi (data buatan, lima jawaban ChatGPT, lewat `buildFactBook` lalu `lookupFact`, `renderRefs`, `cari`):

- Jawaban "Veneer di sana Rp269.000.000" dihitung oleh `chatgpt.frasa:Rp269.000` (x = 1). Harga 269 juta terhitung sebagai 269 ribu.
- Jawaban "Scaling Rp 269.000 per kunjungan" (ada spasi) **tidak** terhitung oleh kunci yang sama.
- `chatgpt.frasa:250.000` menghitung "Rp1.250.000". `chatgpt.frasa:IDI` menghitung "pendidikan".
- Kalimat `ChatGPT tidak pernah menulis harga itu, {{chatgpt.frasa:Rp269.000 per}}.` lolos tanpa masalah ("0 dari 5"), padahal satu jawaban menulis "Rp 269.000 per kunjungan".
- `cari(tabel, "Rp269.000")` menemukan jawaban 269 juta dan melewatkan "Rp 269.000".

Pada jawaban Nirmala, harga ditulis dalam banyak bentuk: "Rp999.999" 97 kali, "Rp9 juta" 30 kali, "Rp999 ribu" 14 kali (angka diganti 9). Jadi klaim "tidak ada" atas sebuah harga mudah lolos padahal harganya ada dalam bentuk lain.

Usul: batas di kedua ujung (bukan huruf atau angka di sebelahnya, dan untuk angka bukan ".000" lanjutan); samakan bentuk harga seperti `priceKey` di `recipe-evidence.ts:211`; `cari` menolak frasa kosong atau di bawah 3 huruf (`cari(tabel, "**")` sekarang menjawab "tidak ditemukan", `evidence-table.ts:169`).

### 2. `cari` belum membaca seluruh berkas kasus (sedang, wajib sebelum E3)

Komentar `evidence-table.ts:150-155` berkata "over the whole case", dan R-05 meminta "seluruh berkas kasus (halaman utuh dan jawaban)". Tabel hanya berisi halaman resep (`H-n`). Pada Nirmala itu 8 halaman situs sendiri dari 74 halaman yang dijelajahi (`page`, `site-pages`).

Cara mereproduksi pada ekspor Nirmala (bandingkan `cari` dengan teks catatan `page`): "gigi palsu" ada di 9 halaman situs klinik (misalnya `/layanan-spesialis/gigi-tiruan-lengkap`), tetapi `cari` menemukan 0 di halaman situs sendiri. "24 jam": 2 halaman, `cari` 0. Klaim "situs Anda tidak menulis gigi palsu" akan lolos.

Hal yang sama, lebih kecil:

- Profil (`evidence-table.ts:52-73`) hanya memuat judul, kategori, alamat, deskripsi, rating. Telepon, jam buka (`work_time`), atribut, dan topik ulasan ada di data Nirmala tetapi tidak di tabel. "Profil tidak mencantumkan jam buka" akan lolos.
- Label tautan, alamat situs, dan kartu peta di jawaban tidak ikut teks (`answer-text.ts`, sesuai R-01). `chatgpt.frasa:Halodoc` = 0 walau "Halodoc" tampil sebagai tautan; `frasa:nirmaladental.com` selalu 0.

Usul: masukkan halaman jelajah situs ke tabel (atau `cari` mengembalikan "belum dibaca" untuk yang di luar tabel), dan betulkan komentarnya sekarang supaya E3 tidak percaya begitu saja.

### 3. Rujukan `|x` dengan penyebut nol lolos diam-diam (sedang, sudah ada sebelum PR ini, kini lebih mudah kena)

`fact-refs.ts:112` mengembalikan x sebelum cek penyebut nol (`:113`). Dengan kunci `frasa` ini lebih sering terjadi.

Cara mereproduksi: semua Ringkasan AI Google tidak muncul, lalu `Google menyebut harga itu di {{google.frasa:Rp269.000|x}} ringkasan.` menjadi "di 0 ringkasan", tanpa masalah. Sama untuk `{{halaman.P2.frasa:…|x}}` (halaman tidak punya kode pertanyaan, y selalu 0).

### 4. Kutipan benar bisa ditolak (rendah; arahnya aman, tetapi membuat laporan tertahan)

- `pageFailed` (`recipe-evidence.ts:203-208`, dipakai `evidence-table.ts:113`) menandai halaman gagal bila 400 huruf pertama memuat "404". Halaman berjudul "Promo 404 ribu" menjadi `gagal`, kutipan benarnya ditolak, dan `cari` mencatatnya "tidak terbaca". Alamat gambar di awal Markdown juga bisa memuat "404". Di Nirmala tidak terjadi (17 dari 19 halaman terambil, dua yang gagal memang kosong).
- `BARE_URL` (`answer-text.ts:11-12`) tidak punya batas di ujung kata. "sehat.Idealnya scaling" menjadi " ealnya scaling", sehingga kutipan `{{kutip:H-3:"sehat.Idealnya scaling tiap enam bulan"}}` ditolak. Di halaman Nirmala hanya 1 kena ("ESPOS.ID", memang alamat situs); di jawaban 0.
- Sel tabel halaman tetap memakai `|`: `"Scaling Rp300.000"` ditolak, yang diterima `"Scaling | Rp300.000"`.

Saya tidak menemukan jalan kutipan salah diterima yang berarti. Yang ada: `squash` membuang `*`, `_`, dan backtick, jadi "namafile" cocok dengan "nama_file" (`answer-text.ts:59-61`). Kutipan dari bukti `gagal` atau `tidak_muncul` selalu ditolak. Teks halaman tidak dipotong lagi di jalur ini (halaman terpanjang Nirmala 20.668 huruf sesudah dibersihkan, kutipan dari ujungnya diterima).

### 5. Teks profil adalah kalimat buatan kode (rendah)

`"Rating 4,8 dari 5 (191 ulasan)"` (`evidence-table.ts:65-71`) tidak tertulis di profil Google, tetapi laporan mencetaknya dalam tanda kutip dengan label "profil Google …". Angkanya benar. Cukup dicatat atau ditampilkan tanpa tanda kutip.

### 6. Cek sidik tidak "sebelum setiap panggilan model" (rendah, sesuai rencana)

Judul `fakta-case.test.ts:540` berkata "before every model call". Yang dibuat: sekali saat bentuk nama mulai, sekali saat langkah laporan mulai, dan sekali lagi sesudah tiap Lanjutkan (`fakta-case.ts:653-680`); di antaranya catatan `case-check` dianggap berlaku. Langkah laporan (masih E5) membaca catatan langsung, bukan lewat `readFrozen`, jadi perubahan di tengah penyusunan laporan tidak tertangkap. Ini sama dengan isi rencana ("saat mulai dan lanjut") dan selesai saat E5 memindahkan jalur. Kode biasa tidak bisa mengubah catatan (`INSERT OR IGNORE`), dan semua jenis yang disidik ditulis sebelum beku. Saya tidak menemukan jalan pesanan lolos dengan kasus berubah pada dua titik cek itu.

Belum ada tes untuk: Lanjutkan saat pesanan sudah di tahap laporan, dan kalimat "melewati batas 400" di kartu (`ReviewCardView.tsx:129-135`; yang diuji hanya hitungan 401 di `name-forms.test.ts`).

### 7. `halaman.frasa` mencampur situs klinik dan situs pesaing (rendah)

`fact-book.ts:352-357`: lingkup `halaman` berisi semua `H-n`. "Situs Anda menulis harga itu di {{halaman.frasa:…|x}} halaman" ikut menghitung halaman pesaing. Perlu lingkup situs sendiri sebelum dipakai.

## "Pesanan fakta lama akan berhenti dengan case_changed": aman?

Ya, aman. Sidik lama dibuat tanpa `brands`; sidik baru memuatnya (`fakta-case.ts:80`), jadi pesanan fakta yang sudah beku tetapi laporannya belum jadi akan berhenti. Berhentinya berupa menunggu Yasir (`runner.ts`, `holdForFounder` untuk hasil `failed` pesanan `fakta`), bukan gagal: tidak ada panggilan model, tidak ada email, tidak ada pengembalian dana. Pesanan yang laporannya sudah ada tidak kena (cek `report` di `report-steps.ts:680` lebih dulu). Resep `fakta` hanya untuk pesanan uji. Ini saya simpulkan dari membaca kode, tidak saya jalankan dengan pesanan lama sungguhan.

Satu hal untuk Yasir: pesanan seperti itu tidak bisa dibekukan ulang. Lanjutkan akan berhenti lagi dengan alasan yang sama. Pilihannya Tutup, atau jalankan pesanan baru dari data tersimpan (R-13).

## Ringkas

E1 memenuhi lingkupnya dan semua gerbang lulus. Sebelum E3 memberi `frasa` dan `cari` ke penyelidik: beri batas kata dan angka serta samakan bentuk harga (1), luaskan `cari` ke halaman situs dan isi profil atau akui batasnya (2), dan tahan `|x` berpenyebut nol (3).

## Putaran 2

**PASS** (commit `b1d7f14`; temuan 2 dan 3 beres, temuan 1 beres sebagian: dua lubang "tidak ada palsu" di bawah wajib ditutup sebelum E3)

### Yang saya jalankan

| Pemeriksaan | Hasil |
|---|---|
| `npm run check` | lulus (exit 0) |
| `npx vitest run` | 207 berkas, 3.586 tes, semua lulus |
| Gerbang lokal (`CLINIC_REPLAY=1`, `CLINIC_FIXTURES_DIR` ke ekspor) | 2 berkas, 21 tes, semua lulus |

Berkas tinjauan putaran 1 di commit sama persis dengan yang saya tulis.

### Yang sudah beres

- **Temuan 1 (sebagian besar).** Satu pencocok untuk `frasa` dan `cari` (`evidence-table.ts:157-197`). Saya coba 41 pasangan teks dan frasa. Yang benar: "Rp269.000" tidak lagi cocok dengan "Rp269.000.000"; "Rp 269.000", "Rp. 269.000", "**Rp** 269.000", "RP.269.000", dan spasi tak-putus terbaca sama; "250.000" tidak cocok dengan "Rp1.250.000"; "IDI" tidak cocok dengan "pendidikan"; "Rp269.000,-" terhitung; rentang "Rp200.000–Rp300.000" dan "Rp200.000-300.000" terhitung di kedua ujung; "Rp5" tidak cocok dengan "Rp5,5 juta"; frasa kosong, `**`, "dr", "a.b" ditolak sebagai kesalahan (rujukan jadi "tidak dikenal", bukan 0).
- **Temuan 2.** `cari` kini membaca indeks seluruh berkas kasus (`buildSearchIndex`, `frozenSearchIndex` lewat `readFrozen`). Pada Nirmala: 279 dokumen, 74 halaman situs (`S-n`, 1 tidak terbaca dan dicatat). "gigi palsu" dan "24 jam" kini ditemukan di halaman situs; telepon dan jam buka ditemukan di profil; "nirmaladental.com" dan "Halodoc" ditemukan di tautan jawaban.
- **Temuan 3.** `{{…|x}}` berpenyebut nol menahan (`fact-refs.ts:112-118`); `halaman.P2.frasa:…` menjadi rujukan tidak dikenal.
- **Tes yang kurang** sudah ada: Lanjutkan di tahap laporan, dan kalimat "batas 400" di kartu.

### Indeks pencarian tidak bocor ke kutipan atau hitungan

Saya periksa pada Nirmala:

- Tabel bukti sama persis sebelum dan sesudah indeks dibuat (indeks menyalin baris, tidak mengubahnya).
- `{{kutip:S-1:"…"}}` dengan teks yang memang ada di halaman itu: ditolak. `{{situs.frasa:…}}`: tidak dikenal.
- `{{kutip:P-1:"+62811-1766-161"}}` (hanya ada di indeks): ditolak.
- Alamat tautan dari sebuah jawaban: kutipannya ditolak, `chatgpt.frasa:<alamat>` = 0 dari 90.
- `jawaban.frasa:nirmaladental.com` tetap 0 dari 140, padahal indeks menemukannya di 40 dokumen. Jadi hitungan `frasa` tetap hanya dari teks isi.

### Temuan baru (sedang, wajib sebelum E3)

**A. Angka tanpa "Rp" tidak lagi cocok dengan harga yang ditulis dengan "Rp".** `evidence-table.ts:187`: huruf "p" di depan angka dianggap sambungan kata. Ini mundur dari putaran 1 (dulu cocok), dan arahnya "tidak ada palsu".

Cara mereproduksi pada ekspor Nirmala: `chatgpt.frasa:Rp300.000` = 5 dari 90, tetapi `chatgpt.frasa:300.000` = 0 dari 90. `Rp300 ribu` = 1, `300 ribu` = 0. Maka "ChatGPT tidak pernah menyebut angka 300.000, {{chatgpt.frasa:300.000}}." lolos. Hal yang sama untuk `cari`. Usul: awalan "rp" yang menempel pada angka dihitung sebagai batas.

**B. "Rp269.000,00" tidak terhitung sebagai "Rp269.000".** `evidence-table.ts:192`: koma diikuti angka dianggap angka yang lebih besar. Bentuk ",00" lazim di daftar harga. Usul: ekor ",00" (dan ",-") diterima.

Hal kecil yang cukup dicatat:

- Bentuk lain tetap tidak disamakan: "269rb", "Rp269 ribu", "Rp269,000", "Rp269000" tidak cocok dengan "Rp269.000". Ini batas yang wajar, tetapi E3 harus tahu bahwa "tidak ada" atas sebuah harga belum bisa dipercaya dari satu frasa.
- "4,8" ditolak sebagai terlalu pendek (hanya dua huruf atau angka), jadi rating tidak bisa dicari tanpa kata di sekitarnya. Arahnya aman.
- Jam buka di indeks profil memakai nama hari Inggris ("monday 09.00–20.00"). Mencari "Senin" di profil tidak menemukan apa pun.
- `cari` masih menerima tabel bukti saja ("mencari lebih sedikit"). E3 harus selalu memberi indeks, bukan tabel.

Temuan 4 sampai 7 putaran 1 (rendah) tidak diubah dan tetap berlaku.

### Kenapa tetap PASS

Belum ada jalur hidup yang memakai `frasa` atau `cari`, jadi A dan B belum bisa sampai ke laporan. Keduanya perbaikan kecil di satu fungsi (`findPhrase`) dan boleh ikut PR E2. Bila E3 dimulai tanpa perbaikan itu, putusan saya untuk E3 adalah FAIL.

## Putaran 3

**PASS** (commit `00db059`; E1 boleh digabung apa adanya. Pencocok frasa belum siap dipakai E3: temuan C dan D di bawah wajib beres dulu)

### Yang saya jalankan

| Pemeriksaan | Hasil |
|---|---|
| `npm run check` | lulus (exit 0) |
| `npx vitest run` | 207 berkas, 3.611 tes, semua lulus |
| Gerbang lokal (`CLINIC_REPLAY=1`, `CLINIC_FIXTURES_DIR` ke ekspor) | 2 berkas, 22 tes, semua lulus |

### Yang sudah beres

- **A dan B putaran 2 beres.** Pada Nirmala `chatgpt.frasa:300.000` = `Rp300.000` = `300 ribu` = `300rb` = 6 dari 90. "Rp269.000,00", "Rp269.000,-", "269rb", "Rp269 ribu", "Rp269,000" terbaca sama dengan "Rp269.000". "Rp269.000" tetap tidak cocok dengan "Rp269.000.000", dan "250.000" tidak cocok dengan "Rp1.250.000".
- `cari` hanya menerima `SearchIndex`; nama hari Indonesia ada di jam buka profil.
- Telepon tidak bertabrakan dengan harga: "0811-300-000", "0811 300 000", "021.300.000" tidak cocok dengan "300.000". Jam "20.00" tidak cocok dengan "20.000". "tahun 2024" tidak cocok dengan "Rp2.024".

Saya coba 56 pasangan teks dan frasa buatan, lalu ekspor Nirmala.

### Temuan baru (sedang, wajib sebelum E3)

**C. Rentang harga: satuan dan "Rp" hanya menempel pada satu ujung.** `phrase-match.ts:104-110`: pengali ("juta", "ribu") hanya dikalikan ke angka terakhir, dan tanda Rp hanya ke angka pertama. Padahal rentang adalah bentuk harga paling umum di jawaban Nirmala: 88 dari 98 rentang berbentuk "Rp5–13 juta" atau "Rp350.000–650.000" (Rp sekali, satuan sekali).

Cara mereproduksi pada ekspor Nirmala (`lookupFact` dan `renderRefs`):

- `jawaban.frasa:Rp650.000` = 0 dari 140, padahal dua jawaban menulis "Rp350.000–650.000" (`650.000` tanpa Rp = 2). Kalimat `Tidak pernah ada jawaban yang menyebut Rp650.000 {{jawaban.frasa:Rp650.000}}.` lolos tanpa masalah ("0 dari 140").
- `jawaban.frasa:Rp4,2 juta` = 0, padahal tiga jawaban menulis "Rp2,1–4,2 juta" (`4,2 juta` = 3).
- `jawaban.frasa:2,1 juta` = 0 dengan atau tanpa Rp. Batas bawah rentang bersatuan tidak bisa ditemukan sama sekali ("Rp2,1" terbaca 2,1 rupiah).
- `Rp13 juta` = 6, `13 juta` = 13. "Rp5–13 juta" ada di 10 jawaban. `jawaban.frasa:Rp5` = 11 (lima rupiah, yang tidak pernah dimaksud siapa pun).

Usul: bila dua angka dipisah tanda rentang (–, -, "s.d.", "sampai", "hingga"), pengali dan tanda Rp berlaku untuk keduanya.

**D. Desimal bertitik dibaca dua angka, jadi hitungan rating terbelah menurut ejaan.** `phrase-match.ts:72-75`. Ini pilihan pembangun, tetapi pada data nyata hasilnya hitungan salah: 143 desimal bertitik di 19 jawaban Nirmala ("5.0" 79 kali, "4.9" 27 kali), di samping 350 berkoma.

- `jawaban.frasa:4,9` = 42 dan `jawaban.frasa:4.9` = 18, padahal 53 jawaban menulis rating itu (salah satu ejaan). Keduanya kurang hitung.
- Data buatan: teks "rating 4.8 dari 5", `frasa:rating 4,8` = tidak cocok. Sebaliknya juga. Jadi "tidak pernah menyebut rating 4,8" bisa lolos bila jawaban memakai titik.
- Frasa "4.8" cocok dengan "usia 4-8 tahun" (dua angka berurutan).
- "Rp1.5 juta" terbaca Rp1 lalu 5 juta, sehingga `5 juta` cocok. Di Nirmala bentuk ini 0 kali, jadi belum terjadi.

Usul: titik di antara dua kelompok yang bukan bentuk ribuan (kelompok kedua satu atau dua angka) dibaca desimal. "08.00" lalu bernilai 8, yang tidak merugikan.

### Hal kecil (cukup dicatat)

- Angka dibandingkan tanpa konteks: frasa "8" cocok dengan jam "08.00", "20" dengan "20.00", "492" dengan "No.492A", "7.720.000" dengan telepon "7720000", "2.024" dengan "tahun 2024". Tidak ada "tidak pernah" palsu dari sini, hanya hitungan berlebih bila frasanya angka telanjang.
- "269,000" tanpa Rp terbaca 269 (koma desimal); dengan Rp terbaca 269.000. "0.125" terbaca 125.
- Tanda baca di antara kata diabaikan, jadi "nirmala dental" cocok dengan "…di Nirmala. Dental lain…" (melintasi kalimat dan sel tabel).
- Frasa satu angka saja kini diterima (`frasa:5`). Tidak berbahaya, tetapi tidak membuktikan apa pun.
- Kunci `frasa` yang memuat koma ("2,1 juta") memecah klausa di cek kata mutlak (`fact-refs.ts`, pemisah koma), sehingga kalimatnya selalu tertahan. Arahnya aman, tetapi penyelidik tidak akan bisa memakai frasa berkoma bersama "tidak pernah".

### Bisa digabung?

Ya, E1 bisa digabung apa adanya. Alasannya sama dengan dua putaran sebelumnya: semua gerbang lulus, syarat lulus E1 di rencana 73 terpenuhi, pesanan E5 dan pelanggan tidak tersentuh, dan belum ada jalur hidup yang memakai `frasa` atau `cari`. C bukan kemunduran (pencocok putaran 2 juga tidak menemukan "Rp650.000" di rentang itu); D sudah disebut pembangun sebagai pilihan terbuka.

Yang saya minta:

1. Catat C dan D di catatan verifikasi SPEC sebagai batas yang diketahui. Kalimat "angka dibandingkan menurut nilainya" sekarang berjanji lebih dari yang dilakukan kode.
2. Bereskan C dan D di PR tersendiri sebelum E3, dengan tes dari data nyata, bukan data buatan: pada ekspor Nirmala `Rp650.000` ≥ 2, `Rp4,2 juta` = 3, `2,1 juta` ≥ 3, dan `4,9` = `4.9` = 53.
3. Jangan tambah putaran lagi di PR ini. Tiga putaran menunjukkan pencocok ini perlu diuji terhadap bentuk harga yang sungguh muncul di ekspor (daftar bentuk dan jumlahnya bisa dijaring kode), bukan terhadap contoh yang kita pikirkan.

Bila E3 dimulai sebelum C dan D beres, putusan saya untuk E3 adalah FAIL.
