# Komentar Haiku: pekerjaan Spec 032 terbaru

6 Desember 2026. Ditinjau: `main` (`cdaadcd`) dan `origin/claude/pr-e3-lembar` (`52d5f44`, PR #265). Tidak ada kode diubah, tidak ada commit, tidak ada panggilan model.

## Ringkasan

Pondasi di `main` (tabel bukti, cek R-08, Kirim yang terikat versi) sudah masuk akal. Tetapi laporan dari jalur fakta belum bisa dipercaya pelanggan. Belum ada pesanan hidup yang memakainya, dan bagian yang paling menentukan (L1 dengan model sungguhan dan pemulihan panggilan model sungguhan) belum dibangun.

## 1. Kepercayaan pelanggan

Yang mendukung:
- `src/lib/clinic-report/release.ts:344`: Kirim menolak versi yang tidak lulus R-08 (`not_ready`).
- `src/lib/clinic-report/periksa.ts:188` dan `:192`: rujukan tidak dikenal dan rujukan berpenyebut nol ditolak.
- `src/app/uji/klinik/page.tsx:16-20`: opsi fakta hanya tampil di mode sintetis; komentarnya mengakui jalur live masih memakai laporan E5.

Yang meragukan:
- Cabang E3, `fakta-lembar.ts:488-492`: klaim "tidak ada" lolos bila ada kutipan apa pun, tanpa hubungan ke sasaran. Fable (`81-fable-pr265.md` temuan 1) menemukan empat jalan lolos. Contoh: saran "tambah dokter ortodonti" lolos bila penyelidik memilih frasa lain, padahal halaman itu menulis "Sp.Ort".
- Parafrase: 17 dari 19 kalimat dugaan lolos (`81` temuan 2), termasuk "belum menyebut".
- `ReviewCardView.tsx:123-124` (cabang E3): status "lolos" tampil di kartu walau tidak ada pencarian sama sekali.

Temuan Fable ini belum saya jalankan ulang sendiri.

## 2. Keandalan dan pemulihan

Yang baik:
- Panggilan yang sudah tersimpan dilewati lewat kunci sidik (`fakta-report.ts`, catatan `f-l1-call`).
- Setiap panggilan berbayar didahului reservasi anggaran (`src/lib/spending/provider-spend.ts:104-121`), jadi batas biaya tetap berlaku.

Celah:
1. Percobaan gagal dicatat sesudah error tertangkap (`fakta-report.ts`, helper `fail` di cabang E3). Proses yang mati di tengah panggilan tidak meninggalkan catatan, jadi tidak terhitung. Saat Lanjutkan, panggilan berbayar yang sama terulang. Jawaban yang sudah diterima tetapi belum tersimpan juga terbayar ulang.
2. Di cabang E3 belum ada penyedia Opus nyata untuk penyelidik. Satu-satunya implementasi ada di `scripts/clinic-replay/fakta-order.ts:76`, dan ia hanya membaca jawaban contoh. Batas waktu yang ada (`CHAT_TIMEOUT_MS` 180 detik, `ANALYST_CALL_MS` 270 detik, `providers.ts:97-99`) belum dipasang ke langkah ini, jadi gerbang 80% di AC-07 belum punya dasar.
3. Jawaban yang terpotong karena batas token tidak dibedakan dari JSON rusak (`81` catatan b).
4. Di `main`, `faktaReportStep` hanya dipanggil dari skrip replay (`scripts/clinic-replay/fakta-replay.spec.ts:323`). Pipeline masih menjalankan laporan E5 setelah langkah data (`src/lib/clinic-report/pipeline.ts:827-829`). Jadi E1, E1b, dan E2 sudah tayang sebagai kode, tetapi pesanan hidup belum memakainya.

## 3. Efektivitas dan ukuran AC-07

Yang bisa diukur sekarang: rujukan dikenal dan hitungan diketik pada jawaban contoh. Tetapi jawaban contoh ditulis pembangun sendiri, jadi angkanya membuktikan kode, bukan model.

Yang belum bisa diukur tanpa panggilan sungguhan:
- panjang keluaran terhadap `maxTokens` 8.000 (`81` temuan 6);
- waktu terhadap batas 80%;
- tingkat jawaban terpotong;
- mutu "tidak lebih dangkal", yang sepenuhnya penilaian pembaca.

"20 fakta acak" juga masih manual. Saya tidak menemukan alat pengambilan sampel di repo. Satu-satunya `Math.random` (`scripts/clinic-replay/compare.spec.ts:324`) untuk mengacak urutan, bukan fakta. Kriteria ini perlu daftar atau skrip tertulis sebelum uji berbayar, supaya pembaca kedua tidak menilai sendiri-sendiri.

## 4. Risiko terbesar dan langkah berikutnya

Risiko terbesar: model menulis klaim negatif ("belum ada", "tidak tercantum") yang tidak bisa dicek kode, lalu lolos ke email pelanggan. Kartu sekarang belum cukup bagi Yasir untuk menangkapnya tanpa membuka data mentah.

Langkah terkecil dan paling berharga: sebelum PR #265 digabung, tambahkan tes yang memakai empat jalan lolos dari `81` temuan 1. Tes itu harus berakhir "ditolak" atau "belum dapat dipastikan". Ini mengunci celah utama tanpa biaya dan tanpa penyedia baru.

## Yang tidak bisa saya verifikasi

- Saya tidak menjalankan tes, replay, atau angka AC-01 (15 dari 70, 6 dari 30). Angka itu saya kutip dari spesifikasi dan laporan Fable.
- `81-fable-pr265.md` tidak ada di worktree ini. Saya membacanya dari `.claude/worktrees/agent-ac783bdc1ccf1a65d/`.
- Saya tidak membaca seluruh diff E3 (33 berkas).
