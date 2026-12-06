# PASS — PR #270, E5c: persiapan terakhir sebelum AC-07

Peninjau: Fable. Head `a3c4c9a`, dasar `42d961d`. Kode PR tidak saya ubah.

**Putusan: PASS untuk digabung.** Hitungan gerbang benar, Lanjutkan tidak punya jalan berulang tanpa batas, teks kartu jujur, dan catatan `f-naskah-akhir` tidak mengubah laporan atau versinya.

**Izin AC-07 belum boleh diminta sampai empat syarat di bawah beres.** Keempatnya kecil dan gratis.

1. **Daftar 20 fakta.** Dua fakta tambahan "dari buku" tidak sah untuk AC-07. Ganti dengan sel tabel laporan (bagian 2).
2. **Seed ditetapkan sebelum pesanan dibuat**, dan ditulis di permintaan izin (bagian 2).
3. **AC-06b (`npm run verify` lulus) belum terbukti.** Naikkan Next.js ke patch aman lewat PR tersendiri, lalu jalankan `verify` (bagian 5b).
4. **Tiga hal ditulis di permintaan izin:** cetak bukti pertama kali diuji oleh AC-07 sendiri (5a); L3 bisa terpotong pada 10.000 token (1c); Lanjutkan pada "jatah habis" menaikkan batas ke USD 20 (1b).

## Hasil pemeriksaan yang saya jalankan

Semua dengan kunci penyedia dihapus dari lingkungan. Build tidak saya jalankan.

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run check` | lulus; 24 peringatan lint lama, 0 galat |
| `npx vitest run` penuh | 214 berkas, 3.814 tes. Satu tes habis waktu 5 detik saat mesin sibuk (`release.test.ts:222`, berkas yang tidak disentuh PR). Diulang sendiri tiga kali: 14 dari 14 lulus setiap kali. |
| Gerbang lokal (`CLINIC_REPLAY=1`, `scripts/clinic-replay`) | 16 berkas lulus, 3 dilewati, 1 gagal lama (`rules-view-new.spec.ts`, `rules-rewrite.json` tidak ada) |
| `npm run clinic:replay -- NV-P93ZQN` | lulus, 4 berkas, 24 tes, 1 dilewati; PDF 207 halaman dengan Lampiran A dan B |
| Putar ulang PR dibanding putar ulang `main`, keduanya saya jalankan | `laporan.html`, `lembar.md`, `lembar-penulis.md`, `masukan-l3.md`, `masukan-l5.md`, `kunci.json`, `ringkasan.md`, dan empat berkas lain sama per bita. Yang beda hanya waktu, nomor pesanan, dan versi (versi memuat `ms`, jadi beda di tiap putaran). |
| `clinic:ac07-sample` di rekaman putar ulang | lulus. Seed yang sama dua kali: berkas sama per bita. Seed lain: 18 fakta kalimat sama, 2 tambahan berbeda. |
| `clinic:ac07-measure` di rekaman putar ulang | lulus. 12 panggilan, rujukan dikenal 47 dari 48 (97,9%), sama dengan `ringkasan.md`. |
| CI di GitHub | semua lulus, termasuk Build |

## 1. Gerbang biaya

### a. Hitungan cocok dengan kode

Saya hitung ulang dari `call-table.ts:164-250`:

- Sekali tiap panggilan: bentuk nama 0,064 + L1 2,364 (rencana 0,12; empat bagian 4 × 0,416; lima koreksi 5 × 0,096; sintesis 0,10) + L3 2 × 0,04 + L5 1,0 = **3,508**.
- Gerbang: 2 × 3,508 + 4 × 0,416 = **8,680** (`call-table.ts:290-295`).
- Pesanan dari data tersimpan: 8,680 + 2 × 0,064 = **8,808** (`call-table.ts:299-304`), dipakai di langkah merek (`pipeline.ts:624`, `:855-862`).
- Sisa terhadap USD 10: 1,19. Benar.

Jatah di tabel sama dengan jatah yang dikirim: L1 3.000/16.000/4.000/4.000, L3 10.000, L5 16.000.

### b. Yang tidak dihitung

Tabel menyebut tiga: paruh yang gagal lagi, percobaan ketiga, dan Lanjutkan. **Ada satu lagi yang tidak disebut:** panggilan kecil L1 (rencana, koreksi, sintesis) yang terpotong diulang dengan jatah **dua kali lipat** (`fakta-report.ts:959-964`), tetapi gerbang menghitung ulangannya dengan jatah biasa. Arahan Astra butir 4 meminta ini ikut dihitung.

| Panggilan | Ulangan di gerbang | Ulangan jatah ganda | Selisih |
| --- | ---: | ---: | ---: |
| Rencana (6.000) | 0,120 | 0,180 | 0,06 |
| Koreksi (8.000), lima kali | 0,096 | 0,176 | 5 × 0,08 |
| Sintesis (8.000) | 0,100 | 0,180 | 0,08 |

Jumlah selisih 0,54. Gerbang yang lengkap **USD 9,22**, atau **9,35** dengan analis merek. Masih di bawah USD 10, sisa sekitar 0,65. Jadi kesimpulan "muat" tetap benar, tetapi sisanya lebih kecil daripada yang ditulis. Betulkan tabel dan, bila sempat, gerbangnya.

Dua salah tulis kecil:

- `93-tabel-ac07.md` baris "Bentuk nama" menulis "Dihitung 1", padahal kode dan jumlah tabel menghitungnya dua kali (`call-table.ts:319`).
- Komentar `call-table.ts:288` menulis batas reservasi "about 8.82". Hitungan saya 8,35 (sama dengan tinjauan E5b). Angka itu tidak dipakai kode.

**Batas USD 10 menolak sebelum kirim di semua jalur.** Setiap panggilan berbayar pesanan ini (analis merek, bentuk nama, L1, L3, L5) lewat dua klien yang mereservasi dulu (`providers.ts:417`, `:542`). PR ini tidak menyentuhnya. Reservasi memakai 2 karakter per token dan seluruh jatah keluaran, jadi selalu di atas tagihan.

**Satu pengecualian yang harus diketahui Yasir:** bila pesanan berhenti dengan "jatah habis" (`order_limit` atau `budget_short`) lalu Lanjutkan ditekan, batasnya naik USD 10 satu kali, paling tinggi USD 20 (`release.ts:53-60`). Untuk AC-07, jangan tekan Lanjutkan pada alasan itu kecuali memang mau menaikkan batas.

### c. Apakah 10.000 token cukup untuk naskah Nirmala?

**Kemungkinan cukup, belum terbukti.**

- Naskah contoh Nirmala: 6.940 karakter (895 kata), masukan 13.934 karakter. Itu sekitar 2.200–2.500 token tulisan. Sisa untuk berpikir sekitar 7.500 token.
- Satu-satunya bacaan GLM nyata (E5 Orange, `e5-orange/langkah.md:18-21`): 24.000 token keluaran untuk 4.900 kata. Artinya sekitar 13.000 token berpikir, kira-kira 1,2 kali tulisannya.
- Dengan perbandingan itu, naskah Nirmala butuh sekitar 5.500 token. Muat, dengan sisa sekitar 45%.
- **Batasnya:** bila GLM menulis naskah dua kali lebih panjang daripada contoh, kebutuhannya sekitar 10.500 token dan jawabannya terpotong.

Bila terpotong: biayanya di bawah satu sen, pesanan menunggu, dan hasil L1 tetap tersimpan. Tetapi Lanjutkan mengirim ulang dengan jatah yang sama (`fakta-report.ts:956-958`), jadi kemungkinan besar terpotong lagi. Jalan keluarnya PR kecil yang menaikkan jatah sesudah kecepatan GLM terukur. Tulis risiko ini di permintaan izin.

Kecepatan 60 token per detik untuk GLM wajar: 10.000 token selesai dalam 167 detik, ditambah 12 detik baca, jadi 179 detik.

## 2. Alat AC-07

### a. Undian

- Acak dan bisa diulang: `mulberry32` dan Fisher–Yates (`ac07.ts:53-73`). Seed dicetak di keluaran.
- Untuk fakta di kalimat tidak ada bias: Nirmala punya 18 fakta berbeda (22 rujukan), dan ke-18 diambil semua. Ke-18 kalimatnya saya cocokkan: semuanya ada persis di laporan tersimpan.

### b. Dua fakta tambahan dari buku: tidak sah

AC-07 meminta "20 fakta acak" dari laporan dicocokkan ke data mentah (`SPEC.md:432-434`). Tambahan diambil dari seluruh buku fakta (`ac07.ts:191-202`), bukan dari laporan.

- Buku fakta Nirmala berisi 2.632 fakta berpenyebut. **2.165 di antaranya (82%) bernilai nol.** Sebagian besar adalah pasangan merek × pertanyaan yang tidak pernah dicetak di laporan.
- Dua yang terundi: `chatgpt.H2.pertama:SB Dental` dan `chatgpt.H3.pertama:Teman Dental`, keduanya 0 dari 5. Angka itu tidak ada di laporan.
- Jadi tambahan ini condong ke fakta yang mudah dan tidak dilihat pelanggan. Bila naskah GLM sungguhan menyebut 12 fakta saja, 8 dari 20 akan seperti ini.

Alatnya jujur menandai baris itu "tabel/buku", tetapi tanda itu keliru: fakta itu bukan dari tabel.

**Usul yang benar.** Laporan Nirmala (sebelum Lampiran B) memuat 63 sel "x dari y" di tiga tabel buatan kode: "Hasil pertanyaan demi pertanyaan", "Merek yang disebut untuk pertanyaan tanpa nama", dan "Situs yang dikutip ChatGPT". Itulah fakta laporan yang belum masuk undian.

1. Populasi = fakta di kalimat + sel tabel itu. Buku fakta di luar laporan tidak ikut.
2. Undi dengan satu seed, dalam dua kelompok: 12 dari kalimat (atau semua, bila kurang dari 12) dan sisanya dari sel tabel, sampai 20.
3. Bila alat belum sempat diubah: pembaca membuang baris "tabel/buku", menomori sel tabel ketiga tabel itu dari atas ke bawah, lalu mengundi penggantinya dengan seed yang sama. Cara ini ditulis di permintaan izin.

### c. Seed

Seed diberikan saat alat dijalankan, sesudah laporan ada. Orang bisa mencoba beberapa seed dan memilih hasilnya. **Tetapkan seed sebelum pesanan AC-07 dibuat** dan tulis di permintaan izin.

### d. Alat ukur

Benar untuk ketiga ukuran:

- **Rujukan pada jawaban pertama:** dihitung dari jawaban tersimpan pertama tiap bagian, sebelum koreksi; bagian terpecah dari dua paruhnya (`ac07.ts:402-431`). Sama dengan hitungan mesin.
- **Waktu:** detik dan persen dari 192 detik per panggilan; yang lewat disebut dan dinyatakan tidak lulus (`ac07.ts:486`).
- **Biaya:** per panggilan, jumlah, terhadap gerbang dan USD 10.

Tiga catatan untuk pembacaan AC-07, tidak menahan:

1. Bila jawaban pertama suatu bagian tak terbaca lalu percobaan kedua tersimpan, alat menghitung percobaan kedua sebagai "pertama". Lihat kolom Percobaan: bila bukan 1, sebut di laporan AC-07.
2. Biaya dibaca dari catatan pesanan, bukan dari buku biaya. Cocokkan jumlahnya dengan `provider_spend` pesanan itu (hanya baca).
3. Alat meninggalkan salinan rekaman pesanan (8 MB) di folder sementara tiap dijalankan (`ac07.spec.ts:61-63`). Pola ini sudah ada di putar ulang. Hapus berkasnya sesudah dipakai.

## 3. Catatan `f-naskah-akhir`

Aman.

- Ditulis ke `clinic_records` pesanan yang sama, tempat laporan itu sendiri disimpan (`fakta-report.ts:1733-1739`). Isinya teks laporan sebelum rujukan diisi (7.533 karakter), tidak lebih peka daripada laporannya.
- Tidak dibaca langkah mana pun. Di kode produksi namanya hanya muncul di baris tulis itu.
- Tidak ikut tersalin ke pesanan baru dari data tersimpan: yang disalin hanya jenis data mentah (`resume.ts:164-173`).
- **Versi rilis tidak berubah:** versi adalah sidik isi catatan `report` saja (`release.ts:264-283`). `laporan.html` PR dan `main` sama per bita.
- Bila proses mati di antara dua tulisan, catatan ini ada tanpa laporan. Itu tidak berbahaya: langkah berikutnya menulis ulang dengan kunci yang sama.

## 4. Lanjutkan sesudah terpotong atau putus waktu

Tidak ada pengulangan tanpa batas. Tiap Lanjutkan paling banyak mengirim satu permintaan yang pernah terpotong.

| Kejadian | Sebelum Lanjutkan | Sesudah Lanjutkan | Baris |
| --- | --- | --- | --- |
| Bagian L1 pernah terpotong | langsung dua paruh | tetap dua paruh, tidak pernah utuh lagi; paruh tersimpan dibaca | `fakta-report.ts:944` |
| Paruh, L3, L5 terpotong | menunggu | dikirim sekali; terpotong lagi, menunggu lagi | `:956-958` |
| Panggilan kecil terpotong | sekali lagi dengan jatah ganda, lalu menunggu | dikirim sekali dengan jatah terbesar yang muat | `:959-968` |
| Putus waktu | menunggu | dikirim sekali | `:947` |
| Bagian dengan kurang dari dua bukti | menunggu | tidak mengirim apa pun | `:1249` |

Tesnya ada dan lulus (`fakta-report.test.ts:1064`, `:1122`, `:1149`). Batas pesanan tetap berlaku di atas semua itu.

**Teks kartu jujur.** `model_cut` dan `model_timeout` kini menulis persis yang dilakukan Lanjutkan, termasuk "biayanya dihitung lagi" dan "pilih Ke bengkel" untuk bagian yang tidak bisa dipecah (`ReviewCardView.tsx:1142-1145`, `:147`).

Tes pemulihan kini menghidupkan runner tiga kali sesudah putus PDF dan putus email: nol panggilan model, nol panggilan data, nol email tambahan ke penerima (`fakta-engine.test.ts:549-575`, `:606-619`).

## 5. Dua penghalang

### a. Cetak bukti lewat Browser Run: boleh diuji oleh AC-07 sendiri

Tidak wajib di pratinjau dulu. Alasannya:

1. **Uang tidak terancam.** Cetak bukti terjadi sesudah semua panggilan model selesai dan tersimpan. Bila cetak gagal, Kirim tertahan dan laporan tetap ada; cetak bisa diulang.
2. **Uji pratinjau tidak menguji risiko utamanya.** Pratinjau memakai data buatan yang kecil. Risiko nyata adalah laporan Nirmala 207 halaman terhadap batas tunggu cetak 30 dan 20 detik (`report-pdf.ts:183-184`). Itu hanya teruji dengan laporan penuh.
3. Menyiapkan pratinjau butuh kerja Yasir (kode uji dan runner sementara) untuk bukti yang lemah.

Ini menyimpang dari arahan Astra butir 3 (`89-astra-e5.md`), jadi **Astra atau Yasir yang memutuskan.** Bila disetujui, tulis di permintaan izin: cetak bukti pertama kali diuji oleh AC-07; bila gagal, AC-07 berhenti di antrean tanpa biaya tambahan dan diperbaiki lewat PR; periksa kuota Browser Run sebelum mulai.

### b. Peringatan keamanan Next.js: PR tersendiri, sebelum AC-07

- Terpasang `next` 16.4.3 (`package.json:45`). Daftar npm mencatat tujuh peringatan tingkat sedang untuk versi sampai 16.4.4; perbaikannya di 16.4.5 (terbaru di seri ini 16.4.6).
- Yang menghentikan build adalah pengingat bawaan Next.js untuk agen (`node_modules/next/dist/lib/upgrade/nudge.js`). Ia tidak berjalan di CI, jadi Build CI lulus.
- Ketujuhnya menyangkut `use cache`, rute Edge, dan pengoptimal gambar. Kode Nuave tidak memakai `use cache` atau rute Edge. Jadi AC-07 tidak menambah risiko: produksi sudah berjalan di versi ini.
- **Tetapi AC-06b meminta `npm run verify` lulus** (`SPEC.md:424`), dan Astra memintanya sebelum izin. Sekarang belum terbukti.

Usul: satu PR kecil yang hanya menaikkan `next` ke 16.4.6 (dan `eslint-config-next` bila perlu), dengan CI penuh. Sesudah digabung, jalankan `npm run verify` sekali. Jangan dicampur ke PR ini.

## 6. Catatan lama yang masih berlaku

- Label "proses berhenti" bisa salah untuk jawaban yang datang tetapi gagal dibaca (catatan 4, `92-fable-pr269.md`). Hanya tampilan.
- Periksa antrean sebelum menyalakan `NUAVE_FAKTA_AC07`: pesanan fakta live lama yang menunggu akan berjalan di jalur baru bila Lanjutkan ditekan.
- Kecepatan Opus 100 token per detik juga belum pernah diukur di mesin. AC-07 yang mengukurnya; alat ukur sudah mencetak token keluaran dan detik untuk itu.
