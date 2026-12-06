PASS, dengan satu syarat sebelum dipakai di produksi dan beberapa catatan untuk PR berikutnya.

# Tinjauan Fable: PR #264 (E2, rakit dan cek R-08)

Yang ditinjau: `claude/pr-e2-rakit` di `daadcd8`, dibanding `claude/pr-e1-tabel-bukti` (`cd96860`). Tanggal: 6 Desember 2026. Kode tidak saya ubah.

## Putusan singkat

- Laporan yang belum dilepas tidak bisa dibuka orang luar. Kode cetak sekali pakai, berlaku 60 detik, dan terikat pada satu versi.
- Tidak ada jalan Kirim di server tanpa R-08 lulus dan PDF versi itu terbuka. Hasil R-08 versi lama tidak bisa dipakai versi baru.
- `periksa` memang satu fungsi. Pembatalan pasangan L5 benar untuk hal yang dicek R-08, dengan dua celah yang saya catat di bawah.
- Pelanggan biasa tidak terpengaruh.
- Angka di laporan putar ulang Nirmala cocok dengan data mentah yang saya hitung sendiri.
- **Syarat:** opsi cetak `tagged` dan `outline` belum pernah dibuktikan di Browser Run sungguhan. Uji sekali di pratinjau PR sebelum mengandalkannya (lihat temuan 1).

## Yang saya jalankan

| Perintah | Hasil |
|---|---|
| `npm run check` | lulus (0 galat, 24 peringatan lint) |
| `npx vitest run` | 209 berkas, 3.646 tes, semua lulus |
| `CLINIC_REPLAY=1 CLINIC_FIXTURES_DIR=<salinan ekspor> npx vitest run --config vitest.live-provider.config.ts scripts/clinic-replay` | 12 berkas lulus, 2 dilewati, 1 gagal: `rules-view-new.spec.ts` (berkas `rules-rewrite.json` tidak ada) |
| Tes `rules-view-new.spec.ts` yang sama di base `cd96860` | gagal dengan galat yang sama, jadi bukan akibat PR ini |
| `npm run clinic:replay -- NV-P93ZQN --out <scratchpad>` | lulus sesudah `CHROMIUM_PATH` diisi (lihat temuan 7) |

Hasil putar ulang saya sama persis dengan milik pembangun (`laporan.html` dan `r08.json` identik per bita): R-08 lulus, 8 kalimat lembar dibuang, 2 pasangan dibatalkan, PDF 207 halaman dengan Lampiran A dan B, 1 email tiruan, 0 panggilan penyedia.

## Jawaban per fokus

### 1. Keamanan rute cetak versi belum dilepas: aman

- `/api/report` tanpa kode tetap menolak. Dengan tautan rahasia, jalurnya tidak berubah (`src/app/api/report/route.ts:61`) dan hanya membuka laporan yang sudah dilepas.
- Kode cetak dihapus saat dibaca (`src/lib/orders/report-pdf.ts:88-101`), jadi pemakaian kedua mendapat jawaban netral. Masa berlakunya 60 detik.
- Versi belum dilepas hanya dilayani bila kode itu punya tanda `proof-print` dan versi tersimpan masih sama dengan versi di tanda (`src/lib/clinic-report/proof-pdf.ts:216-231`). Kode untuk versi lama jatuh ke jalur biasa, yang hanya membuka laporan yang sudah dilepas.
- Kode cetak bukti hanya dibuat dari kartu tinjauan, yang butuh kode uji (`src/app/api/clinic-orders/review/route.ts:107`, `:130-147`).
- Kode cetak ada di bagian `#` alamat (`report-pdf.ts:300`), jadi tidak sampai ke log server kita. Kode itu memang terlihat di daftar alamat Browser Run, sama seperti PDF pelanggan sejak Spec 021, dan sudah tidak berlaku begitu halaman dibaca.
- Kekurangan kecil: tes belum menegaskan dua hal ini secara langsung (kode cetak versi lama ditolak; kode dipakai dua kali ditolak). Saya memastikannya dengan membaca kode.

### 2. Kirim tanpa R-08: tidak ada jalan

- `releaseVersion` membaca catatan `report`, menolak bila versinya bukan versi kartu, lalu menolak bila `periksa.passed` bukan `true` (`src/lib/clinic-report/release.ts:339-344`).
- Tulisan lepas itu sendiri mensyaratkan catatan `report-pdf` untuk versi yang sama dengan `ok` benar (`release.ts:355-360`).
- Hasil R-08 ada di dalam badan catatan `report`, dan versi adalah hash badan itu (`release.ts:262-276`). Jadi hasil lama tidak bisa menempel ke versi baru.
- Isi yang dilepas adalah isi yang baru saja dibaca dan dicek, bukan dibaca ulang.
- Tidak ada penulis `release_version` lain. Jalur pelanggan biasa (`src/lib/orders/store.ts:1147`) tidak berubah.

### 3. `periksa` satu fungsi: ya

- L1 (`fakta-report.ts:158`, `:173`), L3 dan L5 (`:206`, `:216`, `:383`, `:386`), dan rakit (`:404`) semuanya memanggil `periksa` (`periksa.ts:137-183`). Tidak ada cek kedua yang tersembunyi. `rakit` hanya menambah masalah perakitan (penanda tidak dikenal, tabel wajib) dan hanya dipanggil lewat `periksa`.
- Pembatalan pasangan: teks lama harus ada tepat satu kali; pasangan yang menambah masalah dibatalkan dan dicatat (`fakta-report.ts:208-226`). Di putar ulang, pasangan "satu dari lima" dibatalkan dengan benar.

### 4. Pesanan E5 dan pelanggan biasa

- Pelanggan biasa: tidak berubah. Kartu dan Kirim hanya untuk pesanan uji (`payment_kind = 'test'`), dan PDF pelanggan biasa memakai `designedPdfRequest`, yang tidak disentuh.
- Pesanan `fakta` hidup (masih lewat paruh laporan E5): tidak bisa Kirim sampai PR E5. Kartu mengatakannya dengan jelas (`ReviewCardView.tsx:630`). Ini sesuai catatan di SPEC.
- PDF laporan `fakta` yang sudah dilepas sekarang ikut memakai `tagged` dan `outline` (`report-pdf.ts:244-245`). Lihat temuan 1.

### 5. Laporan putar ulang, dibaca sebagai pemilik klinik

- Angka: saya hitung ulang dari ekspor mentah, tanpa memakai kode Nuave. Sebutan Nirmala per pertanyaan cocok semua (jumlah 15 dari 70; bernama 20 dari 20). Dental Aesthetica dan Audy Dental 5 dari 5 untuk pertanyaan behel, ODAC 5 dari 5 untuk cicilan, situs Nirmala dikutip 4 dari 5 untuk ortodonti dan 5 dari 5 untuk harga behel: cocok. Jumlah baris tabel sama dengan baris totalnya. Empat kutipan ChatGPT ada persis di jawaban aslinya. Tanggal 5 Desember 2026 benar.
- Tata letak PDF: rapi. Tabel tidak terpotong aneh, tiruan Ringkasan AI utuh di satu halaman, nomor halaman ada.
- 207 halaman: 6 halaman laporan, 1 halaman Lampiran A, 200 halaman Lampiran B (90 jawaban ChatGPT dan 50 Ringkasan AI Google, utuh). Rancangan Lampiran B sama dengan E5 (`recipe-report.ts:437-506`), jadi panjangnya bukan hal baru dari E2. Pesanan Nirmala tidak punya laporan E5 yang jadi, sehingga saya tidak bisa membandingkan jumlah halamannya langsung. Apakah pemilik klinik perlu PDF 207 halaman (3,9 MB) adalah keputusan produk, bukan cacat PR ini.

## Temuan

1. **Syarat sebelum produksi: `tagged` dan `outline` belum terbukti di Browser Run.** `report-pdf.ts:244-245` menambah dua opsi ini. Putar ulang memakai Chromium lokal, bukan Browser Run. Ada dua risiko yang tidak bisa diuji tanpa jaringan:
   - Bila Browser Run menolak opsi itu, cetak bukti gagal terus, dan unduhan PDF penerima untuk laporan `fakta` yang sudah dilepas (`src/app/api/report/pdf/route.ts:168`) ikut gagal. Itu fitur PR C yang sudah jalan.
   - Bila Browser Run menerima tetapi tidak menulis daftar isi, setiap versi tercatat "Lampiran A tidak ada di PDF". Catatan `report-pdf` ditulis sekali (`proof-pdf.ts:149`, `:172`; `records.ts` memakai `INSERT OR IGNORE`), jadi versi itu tertahan selamanya dan tidak ada cara mencetak ulang dari kartu.

   Cara uji: di pratinjau PR, buka kartu sebuah pesanan uji `fakta` yang lulus R-08, atau unduh PDF laporan `fakta` yang sudah dilepas, lalu lihat apakah PDF punya penanda Lampiran A dan B.

2. **Pasangan pembaca yang menukar rujukan diterima diam-diam.** Pasangan `{{chatgpt.P1.sendiri}}` → `{{chatgpt.P2.sendiri}}` lolos, karena keduanya rujukan sah (`fakta-report.ts:199-229`). Kalimat berubah dari "1 dari 5" menjadi "3 dari 5" tanpa tanda apa pun, dan kartu tidak menampilkan pasangan yang diterima. Ini masih sesuai bunyi R-07, tetapi melemahkan janji "pembaca tidak merusak rujukan". Sekarang belum berbahaya karena pembaca hanya berkas contoh. Saran sebelum AC-07: batalkan pasangan yang mengubah daftar rujukan atau kutipan di teks lamanya, atau tampilkan pasangan yang diterima di kartu.

3. **Pasangan yang menghapus bagian wajib tidak dibatalkan.** Cek bagian wajib hanya jalan di tahap rakit (`periksa.ts:168`), jadi pasangan yang menghapus judul "## 6. Bagaimana meningkatkan…" diterima di L5 lalu seluruh laporan ditahan. Arahnya aman (tidak terkirim), tetapi R-07 meminta pasangan itu yang dibatalkan, bukan laporannya yang ditahan.

4. **"Salah satu jawaban memakai Rp269.000" sekarang lolos.** Pembetulan tanda palsu (`fact-refs.ts:131`) membuang "salah satu" sebelum mencari hitungan. "Satu jawaban memakai…" tetap ditahan, dan "salah satu dari lima jawaban" tetap ditahan. Saya setuju dengan pembetulannya; cukup dicatat bahwa bentuk "salah satu jawaban" tidak dicek kode.

5. **Label kutipan memuat kode pertanyaan internal.** Laporan menulis "(ChatGPT, pertanyaan P1)" dan "(Ringkasan AI Google, pertanyaan N2)". Pemilik klinik tidak tahu apa itu P1, dan tabel maupun Lampiran B tidak menampilkan kode. Asalnya label tabel bukti E1. Saran: tulis teks pertanyaannya, atau tampilkan kode di tabel dan Lampiran B.

6. **Hal kecil.**
   - Tiruan Ringkasan AI menampilkan tanda bintang mentah dan spasi sebelum tanda baca: "*clear aligner* ," dan "Alodokter ." (halaman 5 PDF).
   - Kartu menaruh kata terlarang yang *tidak* dibetulkan di bawah judul "Dibetulkan kode" (`ReviewCardView.tsx:303`).
   - Laporan yang dilepas sebelum PR ini (tanpa hasil R-08) dan emailnya belum diterima layanan email tidak bisa dikirim ulang: `releaseVersion` berhenti di `release.ts:344` sebelum sampai ke "sudah dilepas". Hanya mungkin untuk pesanan uji lama; cukup diketahui.
   - "rating 4.8 dari 191 ulasan" ditahan sebagai hitungan diketik. Arahnya aman dan sudah dicatat pembangun sebagai batas E1 (desimal bertitik).

7. **`npm run clinic:replay` butuh Chromium yang cocok.** Di mesin ini putaran pertama gagal karena Playwright mencari versi Chromium yang tidak terpasang. Dengan `CHROMIUM_PATH=/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell` putar ulang lulus. Cukup satu kalimat di komentar `run.mjs` atau SPEC.

## Cara mengulang

```
npm run check
npx vitest run
CHROMIUM_PATH=<chrome-headless-shell> CLINIC_FIXTURES_DIR=<ekspor> npm run clinic:replay -- NV-P93ZQN --out <folder>
CLINIC_REPLAY=1 CLINIC_FIXTURES_DIR=<ekspor> npx vitest run --config vitest.live-provider.config.ts scripts/clinic-replay
```

Temuan 2 sampai 4 saya pastikan dengan satu tes sementara yang memanggil `applyReaderPairs` dan `periksa` pada potongan teks buatan. Berkas tes itu sudah saya hapus; tidak ada perubahan di cabang.

## Yang tidak saya uji

- Browser Run sungguhan dan `/r/print` di peramban sungguhan (lihat temuan 1). Tes memakai Browser Run tiruan.
- Build produksi dan pratinjau Cloudflare.
- Kartu di lebar ponsel pada peramban sungguhan; saya hanya membaca kelas tata letaknya.

## Putaran 2

PASS untuk kode. Satu hal isi belum beres: saran 3 yang baru di naskah contoh masih meminta hal yang sudah ditulis klinik (lihat "Saran 3 yang baru" di bawah).

Yang ditinjau: `56766db`, dibanding putaran 1 (`daadcd8`). Tanggal: 6 Desember 2026. Kode tidak saya ubah.

### Yang saya jalankan

| Perintah | Hasil |
|---|---|
| `npm run check` | lulus |
| `npx vitest run` | 209 berkas, 3.650 tes, semua lulus |
| `npm run clinic:replay -- NV-P93ZQN --out <scratchpad>`, tanpa `CHROMIUM_PATH` | lulus; `laporan.html` identik per bita dengan milik pembangun (`e2-replay-2`) |
| Gerbang lokal (`CLINIC_REPLAY=1`, salinan ekspor) | 12 berkas lulus, 2 dilewati, 1 gagal: `rules-view-new.spec.ts`, galat yang sama dengan base |

Putar ulang: R-08 lulus, 8 kalimat dibuang, 2 pasangan dibatalkan, 1 pasangan diterima, PDF 207 halaman dengan Lampiran A dan B, 1 email tiruan, 0 panggilan penyedia.

### Butir demi butir

| Butir | Hasil | Bukti |
|---|---|---|
| Bukti yang masih berdiri per saran | beres | `fakta-report.ts:341-406`; di kartu putar ulang, `H-2` muncul sebagai kutipan saran 1 dan sebagai bukti saran 3; kalimat yang dibuang hanya jadi peringatan |
| Pasangan pembaca yang diterima tampil; tukar rujukan ditandai | beres | `fakta-report.ts:287-298`, `ReviewCardView.tsx:322-337`; tes `fakta-report.test.ts:665` |
| Pasangan yang menghapus bagian wajib dibatalkan (pasangannya saja) | beres | `fakta-report.ts:224`, `:275-286`; tes `fakta-report.test.ts:670-685` |
| "satu / salah satu / 1 jawaban memakai Rp269.000" ditahan lagi | beres | pengecualian "salah satu" dicabut dari `fact-refs.ts`; tes `periksa.test.ts:125-129`; lembar contoh ditulis ulang tanpa "salah satu jawaban" |
| Label kutipan menyebut teks pertanyaan | beres | `evidence-table.ts:79`; laporan baru tidak lagi memuat "pertanyaan P1" di mana pun |
| Cetak ulang PDF | beres | PDF gagal disimpan sebagai `<versi> <waktu>`, PDF lulus sebagai `<versi>` (`proof-pdf.ts:134`, `:191`); tulisan Kirim tetap hanya menerima catatan `<versi>` dengan `ok` benar, jadi cetak gagal tidak pernah membuka Kirim; tes `fakta-report.test.ts:549` |
| `tagged`/`outline` hanya di cetak bukti | beres | `clinicProofPdfRequest` (`report-pdf.ts:275`); `clinicPdfRequest` kembali persis seperti PR C, jadi unduhan PDF penerima tidak bergantung pada opsi itu |
| Hal kecil | beres | tiruan Ringkasan AI bersih ("Alodokter." dan "clear aligner"); judul kartu "Dibetulkan kode" sekarang hanya menghitung yang dibetulkan |
| Putar ulang menemukan Chromium sendiri | beres | `fakta-replay.spec.ts:201` |

Catatan yang tersisa dari putaran 1, tidak menghalangi:

- Cetak bukti belum pernah dicoba di Browser Run sungguhan. Sekarang risikonya terbatas: bila gagal, Kirim tidak tersedia dan bisa dicetak ulang; PDF penerima aman. Tetap perlu satu uji di pratinjau sebelum uji berbayar (AC-07).
- Tukar rujukan hanya ditandai, tidak dibatalkan. Yasir harus membaca tanda itu di kartu.
- Laporan uji yang dilepas sebelum PR ini dan emailnya masih tertunda tetap tidak bisa dikirim ulang (`release.ts:344`).

### Saran 3 yang baru: belum sehat

Bunyi di laporan: 'Situs Anda menulis "Diskon 10% untuk Pelajar & Mahasiswa" tanpa keterangan layanan yang termasuk. […] Selesai bila halaman promo dan halaman pasang behel menulis apakah diskon itu berlaku untuk behel, dan syaratnya.'

- Kutipannya benar: judul kartu promo itu ada di beranda (`H-1`).
- Kalimat "Ringkasan AI Google lalu menghitung sendiri potongan itu dari angka Alodokter" juga benar: Ringkasan AI Google untuk "harga behel di Nirmala Dental Depok", putaran 2, menulis Rp12.000.000 dikurangi 10% menjadi sekitar Rp10.800.000. Kalimat ini tidak punya kutipan, jadi tidak dicek kode.
- **Tetapi "tanpa keterangan layanan yang termasuk" tidak cocok dengan data.** Di beranda yang sama (`H-1`), teks alt poster promo berbunyi "diskon 10% untuk pelajar dan mahasiswa, berlaku untuk semua perawatan gigi". Halaman promo memuat teks alt yang sama. Artikel `nirmaladental.com/blog/behel-atau-clear-aligner` menulis "diskon 10% untuk semua perawatan gigi, termasuk behel" (ada di ekspor `page.json`; tidak termasuk 19 halaman yang dibaca resep).

Jadi klinik sudah menjawab pertanyaan itu, hanya di tempat yang sulit terlihat. Ini kesalahan sejenis dengan saran dokter ortodonti yang diganti. Sarannya masih bisa dipakai bila ditulis jujur, misalnya: "Keterangan bahwa diskon berlaku untuk semua perawatan, termasuk behel, baru ada di teks alt poster dan satu artikel blog. Tulis sebagai teks di halaman promo dan halaman pasang behel."

Ini cacat berkas contoh, bukan cacat kode E2: klaim "tidak tertulis" baru dicek kode di E3 (R-05, pencarian di seluruh berkas kasus). Dua hal yang saya minta:

1. Betulkan kalimat saran 3 di `scripts/clinic-replay/contoh/nirmala/naskah.md` dan butir `H-1` di `lembar.md` (keduanya memuat "tanpa keterangan"), atau catat versi ini sebagai contoh salah kedua di `README.md`. Jangan dipakai sebagai contoh "benar" untuk E4.
2. Jadikan kasus ini tes untuk E3: klaim "tanpa keterangan layanan" harus ditolak karena teksnya ditemukan di berkas kasus.

Cara mengulang: cari "semua perawatan gigi" di `page.json` dan `recipe-page.json` ekspor Nirmala (`b59e0901…`).

### Apakah E2 bisa digabung

Ya, sesudah E1 dan E1b masuk. Tidak ada temuan kode yang menghalangi. Pembetulan saran 3 hanya menyentuh berkas contoh dan boleh masuk di PR ini atau di awal E3, asal sebelum E4 memakai naskah contoh itu sebagai acuan.

### Yang tidak saya uji di putaran 2

Sama dengan putaran 1: Browser Run sungguhan, build produksi, kartu di ponsel sungguhan.

## Putaran 3

PASS. Saran 3 yang baru cocok dengan data dan belum dikerjakan klinik. Celah teks alt itu nyata dan harus ditutup di E3.

Yang ditinjau: `381587a`, dibanding putaran 2 (`56766db`). Hanya jawaban contoh dan `README.md` yang berubah; tidak ada perubahan kode. Tanggal: 6 Desember 2026.

### Yang saya jalankan

| Perintah | Hasil |
|---|---|
| `npm run clinic:replay -- NV-P93ZQN --out <scratchpad>` | lulus; `laporan.html` dan `r08.json` identik per bita dengan `e2-replay-3` |
| `npx vitest run` untuk `fakta-report.test.ts` dan `periksa.test.ts` | 38 tes lulus |

`npm run check`, seluruh `vitest`, dan gerbang lokal tidak saya ulang, karena kode tidak berubah sejak putaran 2.

### 1. Saran 3 "Samakan jam buka di situs dan di profil Google": sehat

Saya periksa langsung di ekspor mentah, bukan lewat tabel pembangun:

- Situs: "Senin–Jumat 08.00–21.00 · Sabtu 08.00–18.00" ada di kepala semua halaman Nirmala yang dibaca resep, dan halaman kontak menulis "Senin - Jumat 08:00 - 21:00".
- Profil Google Nirmala (`profiles.json`, data jam terstruktur): Senin sampai Jumat 09.00–20.00, Sabtu 08.00–18.00.
- Kutipan `G-N2-4` ada persis di Ringkasan AI Google itu.
- Satu-satunya "09:00" di halaman situs yang dibaca adalah jadwal seorang dokter (Sabtu 09:00–12:00), bukan jam buka klinik.

Jadi selisihnya nyata, klinik belum menyamakannya, dan saran itu sendiri sudah memberi jalan keluar bila jam praktik dokter memang berbeda dari jam buka klinik. Tabel pencarian di `README.md` cocok dengan yang saya lihat.

Dua hal kecil, tidak menghalangi:

- Jam profil Google dikutip lewat Ringkasan AI Google (`G-N2-4`), bukan dari profilnya sendiri (`P-1`). Lebih kuat bila mengutip `P-1` langsung.
- Label kutipan jam situs berbunyi "halaman situs nirmaladental.com/pasang-behel", padahal jam itu ada di kepala setiap halaman. Di saran 3 juga ada dua kurung berurutan: "(…) (Temuan 5)".

### 2. Celah teks alt: nyata, wajib ditutup di E3

- Teks alt poster ada di data mentah: `recipe-page.json` untuk beranda memuat "diskon 10% untuk pelajar dan mahasiswa, berlaku untuk semua perawatan gigi" sebagai teks alt gambar.
- Pembersih halaman membuang seluruh gambar beserta teks altnya (`src/lib/clinic-report/answer-text.ts:44-50`, `IMAGE` diganti spasi). Teks bukti dan indeks pencarian (`evidence-table.ts:231`) dibuat dari hasil pembersih itu.
- Akibatnya pencarian "berlaku untuk semua perawatan gigi" memberi 0 temuan, padahal kalimat itu ada di situs. Klaim "tidak tertulis" bisa lolos R-05 secara keliru.

Di kasus ini klaim diskon tetap tertangkap karena artikel blog (`S-60`) memuat kalimatnya sebagai teks. Itu kebetulan. Saran untuk E3:

1. Masukkan teks alt gambar (dan atribut `title`, bila ada) ke indeks pencarian saja. Jangan masuk teks yang dihitung atau teks kutipan, supaya hitungan sebutan E1 tidak berubah.
2. Tambah tes: klaim "tanpa keterangan layanan" pada beranda Nirmala harus ditolak lewat teks alt, tanpa bantuan `S-60`.
3. Tulisan di dalam gambar itu sendiri (isi poster) tetap tidak bisa dicari. Klaim "tidak tertulis" sebaiknya selalu berbunyi "tidak tertulis sebagai teks di halaman yang kami baca", dan batas ini masuk kalimat baku Lampiran A.

### 3. Putar ulang

R-08 lulus, 8 kalimat dibuang, 2 pasangan dibatalkan, PDF 207 halaman dengan Lampiran A dan B, 1 email tiruan, 0 panggilan penyedia. Temuan 5 dan saran 3 terbaca wajar bagi pemilik klinik; angka dan kutipan lain tidak berubah dari putaran 2.

### Putusan

E2 bisa digabung sesudah E1 dan E1b. Catatan sisa putaran 2 tetap berlaku (uji cetak bukti di Browser Run sungguhan sebelum AC-07; tukar rujukan hanya ditandai).

## Putaran 4

PASS. Penggabungan main (E1b, #263) ke E2 bersih, dan perlindungan E1b tetap bekerja lewat `periksa` E2. E2 bisa digabung.

Yang ditinjau: `c9c8da8` (gabungan `dd7ce77` dan main `35a2851`). Tanggal: 6 Desember 2026. Kode tidak saya ubah.

### Yang saya jalankan

| Perintah | Hasil |
|---|---|
| `npm run check` | lulus |
| `npx vitest run` | 209 berkas, 3.699 tes, semua lulus |
| `npm run clinic:replay -- NV-P93ZQN --out <scratchpad>` | lulus; `laporan.html` dan `r08.json` identik per bita dengan `e2-replay-4`, dan `laporan.html` identik dengan putaran 3 |
| Gerbang lokal (`CLINIC_REPLAY=1`, salinan ekspor) | 13 berkas lulus, 2 dilewati, 1 gagal: `rules-view-new.spec.ts`, galat lama yang sama |
| `numbers.spec.ts` sendiri (acuan angka E1b) | 9 tes lulus |

Catatan: `npm run check` pertama saya gagal karena berkas tes sementara saya sendiri terhapus di tengah jalan. Diulang tanpa berkas itu: lulus.

### Penggabungan

- `git diff dd7ce77..c9c8da8`: 14 berkas E1b dengan jumlah baris yang sama persis dengan diff E1b di main, ditambah `periksa.ts` (+4/−2) dan `periksa.test.ts` (+10). Tidak ada yang lain.
- `git diff 35a2851..c9c8da8` (E2 terhadap main): 35 berkas, hanya milik E2. `numbers.ts`, `phrase-match.ts`, `fact-refs.ts`, dan `answer-text.ts` sama persis dengan main.
- Konflik `evidence-table.ts`: keduanya dipertahankan dengan benar. Baris bukti tetap lewat `withNumbers` (E1b), dan labelnya memakai `askedFor` (E2) (`evidence-table.ts:96-136`). Tidak ada penanda konflik tersisa dan tidak ada blok ganda.
- Penyesuai: `uraiMasalah` sekarang mengurai masalah `uncertain` dan petunjuk rujukan tidak dikenal (`periksa.ts:187-190`); baris bukti tiruan di `periksa.test.ts` membawa `numbers`.

### Perlindungan E1b lewat `periksa` E2

Saya uji dengan satu tes sementara (sudah dihapus) pada buku fakta kecil buatan `buildFactBook`:

| Masukan | Hasil |
|---|---|
| `{{chatgpt.frasa:Rp269.000}}` | ditahan: "Rujukan tidak dikenal … (frasa memuat harga atau rating: pakai harga: atau rating:)" |
| `{{chatgpt.frasa:0811-1766-161}}` | ditahan: "… (pencarian nomor telepon belum tersedia: kutip nomornya dari bukti)" |
| "Tidak ada jawaban yang menyebut Rp999.000, `{{chatgpt.P2.harga:999000}}`" dengan satu jawaban gagal diambil | ditahan: "Hitungan belum dapat dipastikan: chatgpt.P2.harga:999000 (C-P2-4)" |
| `{{chatgpt.P2.harga:269000}}` | lolos |
| Kalimat lembar (L1) dengan dua masalah di atas | dibuang dan dicatat dengan alasan itu |
| Pasangan pembaca yang menukar rujukan harga pasti dengan yang belum pasti | dibatalkan |
| Tahap rakit | masalah `uncertain` menahan laporan |

Kartu menampilkan teks yang sama, karena kartu memakai `uraiMasalah` (`release.ts`, bagian `checks.problems`).

### Label E2 tidak mengubah hitungan atau cek kutipan

Label hanya dipakai saat menulis sumber kutipan ke teks dan di kartu. Hitungan, pencocokan kutipan, dan `numbers` dibaca dari `text` baris bukti, bukan dari label. Cek hitungan diketik berjalan pada teks sebelum label ditempel, jadi angka di dalam teks pertanyaan tidak ikut tertahan. Buktinya: `numbers.spec.ts` lulus, tes E1b lulus tanpa diubah selain bunyi label, dan laporan putar ulang identik dengan putaran 3.

### Catatan kecil, tidak menghalangi

- Di tahap rakit, satu rujukan `uncertain` muncul dua kali di daftar masalah: sekali sebagai "Hitungan belum dapat dipastikan" dan sekali sebagai "Rujukan tidak dikenal: [[belum-pasti:…]]". Sebabnya pola penanda di `fakta-rakit.ts:389` belum mengecualikan `belum-pasti:`. Laporan tetap ditahan; hanya kartu jadi sedikit membingungkan. Cukup tambah `belum-pasti:` ke pengecualian itu di PR berikutnya.
- Catatan sisa putaran 2 dan 3 tetap berlaku: uji cetak bukti di Browser Run sungguhan sebelum AC-07; tukar rujukan hanya ditandai; teks alt gambar masuk indeks pencarian di E3.

### Putusan

E2 bisa digabung ke main sekarang.
