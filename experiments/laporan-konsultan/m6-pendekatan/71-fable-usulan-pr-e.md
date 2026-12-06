# Usulan Fable: rencana bangun PR E (Spec 032)

6 Desember 2026. Dasar: kode `main` di `5b713ef` dan ekspor Nirmala di `.clinic-fixtures/`. Tidak ada kode yang saya ubah atau jalankan berbayar.

## Tiga hal yang saya temukan di kode dan mengubah rencana

1. **Bukti punya dua teks.** Paket bukti E5 memakai `cleanText` dan memotong 12.000 karakter (`recipe-evidence.ts:277,290,301`). Cek kutipan memakai `answerText` utuh (`fact-book.ts:159,209`). Kutipan yang disalin model dari paket bisa gagal di cek tanpa salah siapa pun.
2. **Halaman situs dan profil tidak punya badan bukti.** `bodies` hanya berisi `C-…` dan `G-…`. Lembar contoh mengutip `H-2` untuk saran utama (`uji3/lembar-rujukan.md:8,56`). `source()` menamai semua yang bukan `C` sebagai "Ringkasan AI Google" (`fact-refs.ts:39-42`). Fakta `frasa` dan permintaan pencarian (R-04, R-05) belum ada sama sekali.
3. **Paket E5 memuat hitungan lama.** `recipe-evidence.ts:281,336,393` menghitung dengan `ownPattern` lama. Kalau L1 fakta menerima paket ini, model melihat dua angka (9 dan 15 dari 70).

Ukuran nyata Nirmala (NV-P93ZQN): paket 156.170 karakter; rencana USD 0,93 dalam 16 detik; lembar 1–7 USD 0,46 dalam 151 detik; lembar 8–12 USD 0,73 dalam **263 detik dari batas 270** (`providers.ts:99`). Itu 97%, sedangkan AC-07 meminta paling banyak 80%. Lembar harus dipecah sebelum uji berbayar, bukan sesudahnya.

## 1. Pecahan PR

Urutannya dari belakang ke depan, supaya sejak PR kedua ada laporan dan PDF yang bisa dibaca.

**E1. Satu tabel bukti dan buku fakta lengkap (tanpa model).**
- Satu daftar bukti `{id, jenis, label sumber, badan}` untuk jawaban, halaman (`H-n`), dan profil. Paket untuk L1, cek kutipan, pencarian, dan Lampiran B dibuat dari daftar ini saja.
- Fakta `frasa`, fungsi cari di seluruh berkas kasus, total kelompok yang kurang, dan "disebut pertama" Google (`fact-book.ts:14-19`; badan ringkasan sudah ada, jadi cukup memanggil `firstNamed`).
- Satu pemuat berkas kasus yang memeriksa sidik lewat `readFrozen` (`fakta-case.ts:138`) dan dipakai semua langkah laporan. `brands` masuk sidik. Dengan ini `frozenCaseHolds` (`:554`) terpakai atau dihapus. Jaringan bentuk nama yang melewati 400 (`name-forms.ts:70,95`) dicatat di kartu.
- Lulus bila: angka AC-01 tetap; kutipan dari `H-2` lolos dan tertulis "halaman situs"; AC-03 (hapus satu jawaban, tukar dua sumber); catatan diubah sesudah beku membuat langkah berhenti.

**E2. Rakit, cek, dan putar ulang (R-08, R-12), semua jawaban model dari berkas contoh.**
- `faktaReportStep` baru beserta satu pembantu panggilan model (lihat bagian 2). Jalur engine belum dipindah.
- Satu fungsi `periksa(teks, buku)` yang membungkus `renderRefs` ditambah bagian wajib (`missingSections`, `recipe-report.ts:366`). Tabel dan lampiran dibuat kode dari buku.
- Catatan `report` **selalu** disimpan bersama daftar masalahnya. `releaseChecksPassed` (`release.ts:282`) membaca daftar itu; kartu menampilkannya. Sekarang laporan tertahan tidak punya catatan `report`, jadi Yasir tidak bisa melihat teksnya.
- `npm run clinic:replay -- <id>`; kartu di lebar ponsel.
- Lulus bila: semua baris AC-02 sebagai tes tabel; PDF Chromium sungguhan dengan dua lampiran; satu angka di PDF, kartu, dan tabel ditelusuri ke nomor bukti yang sama.

**E3. L1 (R-05).** Permintaan pencarian, satu kali kembalikan, buang dan catat, lembar dipecah. Lulus bila: baris AC-02 untuk pencarian dan R-16; kalimat dasar saran dibuang lalu kartu menunjukkan saran mana yang kehilangan dasar.

**E4. L3 dan L5 (R-06, R-07).** Lulus bila: rujukan asing dari GLM ditulis ulang sekali lalu antre; pasangan pembaca yang merusak dibatalkan satu per satu dan tampil di kartu.

**E5. Pindah jalur dan bukti pemulihan (R-11, AC-04, AC-06).**
- Cabang `usesE5Steps` di `report-steps.ts:681` dipisah: `fakta` ke `faktaReportStep`. `pipeline.ts:793` tidak lagi membuat paket E5 untuk `fakta`.
- Tabel biaya (`call-table.ts:150`) diperbarui dari ukuran nyata.
- Lulus bila: urutan panggilan tercatat dan sama dengan tabel; nol Qwen, nol panggilan data, nol catatan `r-l2*`, `r-l4*`, `r-l6*`; putus sesudah draf dan sesudah email tiruan menghasilkan satu email; tabel ukuran masukan dan biaya per panggilan dengan satu pengulangan.

## 2. Langkah model

Satu pembantu untuk ketiganya, mengikuti pola `opus()` (`recipe-report.ts:578-607`): baca catatan; bila belum ada, panggil, simpan di jenis catatannya sendiri, kembalikan `progress`. Gagal teknis atau terpotong disimpan sebagai `<jenis>-try` dan dihitung sejak Lanjutkan terakhir (pola `triesSinceResume`, `fakta-case.ts:369`); tiga kali lalu menunggu Yasir. Hasil olahan kode tidak disimpan sebagai sumber, tetapi dihitung ulang dari catatan panggilan.

| | Masukan | Keluaran | Bila gagal isi |
|---|---|---|---|
| **L1** Opus | Paket dari tabel bukti E1 dan kamus `compactFacts` (`fact-book.ts:366`), lewat cache. Rencana dan `MINTA` dipakai ulang (`:612-621`). | Lembar Markdown berisi `{{kunci}}`, `{{kutip:ID:"…"}}`, `{{cari:"frasa"}}`, dalam empat bagian atau lebih (sasaran di bawah 200 detik). | Kode memberi nomor tiap kalimat. Kalimat bermasalah dikembalikan **sekali** dengan nomor dan alasannya (`r-l1-return`); jawabannya dialamatkan ke nomor, bukan salinan teks. Yang masih gagal dibuang dan dicatat. |
| **L3** GLM | Aturan menulis, lembar berujukan, dan nilai kunci yang dipakai lembar. Dua panggilan alir (`:834-864`). | Bagian 1–7 saja. Tabel dan lampiran dipasang kode. | "Dikenal" berarti rujukan dan kutipan **ada di lembar**, bukan sekadar ada di buku. Ini menggantikan L4. Satu tulis ulang per bagian, lalu antre dengan teksnya. |
| **L5** Opus | Naskah, lembar, kamus kunci terpakai. | Pasangan ganti teks, paling banyak 40 (`readPairs`, `applyPairs`, `:176,346`). | Dipasang satu per satu; pasangan yang menambah masalah `periksa` dibatalkan dan dicatat. Tidak ada putaran kedua. |

Dibuang dari jalur fakta: `qwenTwice` (`:659-755`), putaran L2 (`:768-829`), L4 (`:867-876`), L6 (`:896-909`), `sheetCodeCheck`, `codeCheck`, `cited`, dan `hold()` yang tidak menyimpan laporan (`:565`). `recipe-report.ts` tetap utuh untuk `e5`.

## 3. Risiko tambal sulam dan pencegahnya

1. **Dua teks untuk satu bukti.** Pencegah: tabel bukti E1. Ini yang terbesar, karena setiap kutipan gagal palsu akan mengundang pengecualian baru.
2. **Cek tumbuh per tahap.** Pencegah: satu `periksa`, satu jenis masalah, dipanggil di L1, L3, tiap pasangan L5, dan rakit. Aturan baru berarti satu baris di tabel tes AC-02, tidak di tempat lain.
3. **Perbaikan dialamatkan dengan salinan teks.** `applyPairs` menuntut "lama" muncul persis sekali; di E5 ini melahirkan tanda "perbaikan tidak diterapkan" (`:809-815`). Pencegah: nomor kalimat untuk pengembalian L1.
4. **Putaran tambahan saat AC-07 mengecewakan.** Pencegah: daftar panggilan adalah data (`FAKTA_REPORT_CALLS_USD`). Mesin langkah hanya menjalankan yang ada di daftar, dan gerbang anggaran memakai daftar yang sama.
5. **Laporan tertahan tidak terlihat.** Pencegah: `report` selalu disimpan bersama masalahnya; tombol Kirim bergantung pada daftar itu.

## 4. Yang tidak boleh masuk PR E

- Panggilan berbayar, dan menyetel kalimat perintah demi mutu sebelum ada keluaran model sungguhan.
- Jalan mundur "penyelidik menulis bebas" (butuh keputusan Yasir).
- Menghapus atau merapikan E5, `count.ts`, atau `recipe-evidence.ts`; pilihan E5 baru dihapus sesudah AC-08.
- Satu cek Qwen "kecil", putaran kedua pembaca, atau perbaikan lembar kedua.
- Lepas otomatis, memasukkan laporan bengkel, antrean atau penyedia baru, perubahan pengambilan data.
- Rancang ulang kartu di luar kolom baru dan lebar ponsel.

## Yang perlu diputuskan sebelum E3

`maxTokens` bentuk nama 12.000 (`fakta-case.ts:229`) dan jumlah pecahan lembar baru terbukti di AC-07. Usul saya: E5 menyerahkan tabel ukuran, dan Yasir memutuskan uji berbayar dari tabel itu.
