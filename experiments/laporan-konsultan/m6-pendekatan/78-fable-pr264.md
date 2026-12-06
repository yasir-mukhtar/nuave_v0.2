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
