# Tinjauan PR #257 (Spec 032 PR C, PDF laporan klinik) oleh Fable

**Putusan: PASS.** Tidak ada temuan yang menahan. Tujuh catatan kecil di bawah.

Yang dijalankan: `npx vitest run src/lib/clinic-report src/lib/orders src/app/r` (47 berkas, 735 tes lulus) dan `npm run check` (0 galat, 24 peringatan lama). Satu tes sementara untuk `<br>` saya buat lalu hapus; pohon kerja bersih. Tidak ada build, panggilan berbayar, atau akses produksi. Browser Run asli dan rupa PDF tidak saya uji.

## Yang diperiksa dan benar

- **Hanya laporan fakta yang dilepas.** `releasedClinicPdf` (report-pdf.ts:198) menuntut `kind: clinic-v1`, `release_version` terisi, dan resep `fakta`. Laporan dua sumber tidak berubah (`!twoSource &&` di pdf/route.ts:107; jawaban `/api/report` tanpa kunci `pdf`). E5, klinik biasa, dan fakta tanpa Kirim tetap 501 `pdf_unavailable` dan tanpa tombol (diuji, termasuk E5 dengan `release_version` terisi). Email klinik lain tetap `pdf: false` (runner.ts:2259); `pdf: true` hanya di `sendReleasedClinicReport`.
- **PDF mencetak versi yang dilepas.** Halaman cetak membaca `orders.report_json`, yang ditulis sekali oleh Kirim dengan penjaga `report_json IS NULL` (release.ts:324-328; `saveReport` berpenjaga sama). Catatan `report` yang berubah sesudahnya tidak ikut tercetak (tes AC-05b).
- **Kode cetak** sekali pakai, 60 detik, dan bukan rahasia tautan; `countPdf` tetap dipanggil sebelum kode dibuat. Rahasia salah tetap mendapat jawaban netral sebelum cabang klinik. Log hanya berisi status dan angka.
- **`ClinicReport` jadi komponen klien.** Tidak ada data baru ke browser: komponen ini sudah dirender di dalam `SavedReport` (klien) sesudah fetch, jadi tidak ada risiko hidrasi. Impor barunya hanya tombol dan tipe. Halaman cetak (`via="print"`) tidak menampilkan tombol; penanda siap `[data-saved-report="ready"]` tetap ada.
- **`<br>`**: saya render tabel dengan kepala `ChatGPT<br>dari 5` lewat `ClinicReport`. Hasilnya `<th>ChatGPT<br>dari 5</th>` dengan elemen `<br>` sungguhan, tanpa teks "<br>". Sel isi dengan `<BR/>` dan `<br />` juga benar. `<script>`, `<img onerror>`, dan `<a href="javascript:">` di sel tetap keluar sebagai teks biasa, dan `` `<br>` `` dalam kode tetap harfiah. Pada laporan Nirmala tidak ada tabel yang masih memuat teks "<br".
- **Tes AC-04** benar-benar memutus dua kali: basis data melempar galat pada `INSERT INTO order_emails` sesudah pengirim menerima, dan Browser Run melempar galat sesudah membuka halaman cetak. Yang ditegaskan: satu email di kotak masuk, kunci idempotensi dan rahasia sama pada percobaan kedua, tautan tetap 200, PDF 200 dengan isi versi yang dilepas dan kedua lampiran, kode cetak kedua kali 404, nol panggilan penyedia, nol panggilan jaringan.

## Catatan kecil (tidak menahan)

1. **Margin PDF kemungkinan 14 mm, bukan 16/18 mm.** `audit.module.css:1499` punya `@page { size: A4 portrait; margin: 14mm; }` tanpa nama, dan modul itu ikut termuat di `/r/print` lewat `ReportView`. Di Chromium margin `@page` mengalahkan `margin` pada permintaan (report-pdf.ts:242). Belum saya buktikan; cek pada PDF dari preview apakah footer nomor halaman masih muat. Bila ingin pasti, beri halaman klinik `@page` bernama sendiri seperti `designed.module.css:8`.
2. **`<br>` di dalam teks tebal atau miring** (`**Tebal<br>dua**`) masih tampil sebagai teks "<br>", karena `withBreaks` (ClinicReport.tsx:105) hanya memeriksa anak langsung sel. Paragraf di luar tabel juga tetap harfiah, seperti sebelumnya. Bila penulis memakainya, terapkan `withBreaks` juga pada `strong` dan `em`.
3. **Tes kepala tabel hanya melihat tabel pertama** (clinic-report.test.tsx:54, `querySelector("table")`). Lebih kuat bila memeriksa semua tabel dan satu kepala `ChatGPT<br>dari 5` secara langsung.
4. **Kalimat email berkata "pilih Download PDF"**, sedangkan tombolnya "Unduh PDF" (mail.ts:93, kalimat lama untuk laporan bukan dua sumber). Sebaiknya disamakan untuk email klinik.
5. **AC-04 "PDF terbuka dengan kedua lampiran"** dan AC-05b "dibuka dari sisi penerima" hanya terbukti sampai data yang dibaca halaman cetak; Browser Run-nya tiruan. Bukti rupa PDF (lampiran di halaman baru, tabel tidak terpotong) masih harus dari preview PR atau `scripts/clinic-pdf-view.mjs`.
6. **`scripts/clinic-pdf-view.mjs` menyalin `pdfOptions` dan footer dengan tangan** (baris 35-46). Bila `clinicPdfRequest` berubah, skrip diam-diam tidak lagi sama.
7. **Urutan rilis.** `savedReport` (store.ts:1334) kini memilih kolom `release_version` untuk semua laporan, termasuk laporan pelanggan. Tanpa migrasi 0020, setiap tautan `/r` menjawab "belum bisa dibuka". CI sudah menjalankan migrasi sebelum deploy (ci.yml:372), jadi aman selama urutan itu dipertahankan dan tidak ada deploy manual.
