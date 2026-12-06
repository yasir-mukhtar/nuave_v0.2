# Tinjauan Fable: PR #259 (Spec 032 PR D), 6 Desember 2026

**Putusan: FAIL** (dua temuan menahan, keduanya perbaikan kecil). Hitungan dan R-13 selebihnya lolos.

Yang dijalankan: `vitest src/lib/clinic-report src/lib/orders` 666/666 lulus; `npm run check` lulus; gerbang putar ulang lokal (`fact-book.spec.ts`, `from-order.spec.ts`) 16/16 lulus; dua skrip uji saya sendiri pada data Nirmala (di luar repo). Tidak ada panggilan berbayar. Catatan: berkas `64-astra-pantau-1.md` tidak ada di repo; saya memakai arahan yang tertulis di tugas.

## Menahan

1. **Nama tanpa kata khas diterima sebagai bentuk "klinik ini".** `src/lib/clinic-report/name-forms.ts:156-164` dan `:202-214`. `readNameFormAnswer` hanya memeriksa bahwa `nama` ada di dalam potongan; `tokens` dikirim ke `buildNameForms` tetapi tidak dipakai. Skenario (saya jalankan): potongan "rekomendasi Klinik Gigi Nirmala di Depok", model menjawab `klinik_ini` dengan `nama: "Klinik Gigi"` → pola `\bKlinik\s+Gigi\b` masuk daftar, "FDC adalah klinik gigi terbaik di Depok" terhitung menyebut Nirmala, dan `conflicts` kosong (kartu tidak memberi tanda). `nama: "a"` menghasilkan `\ba\b`. Angka utama naik diam-diam. Perbaikan: terima `nama` hanya bila memuat salah satu `tokens` di awal kata; bila tidak, pakai potongan utuh (atau anggap jawaban tidak terbaca). Tambah tes.

2. **Tanggal pengamatan pesanan dari data tersimpan salah di dua tempat.** `src/lib/orders/runner.ts:1246` (email sesudah Kirim memakai `order.started_at` pesanan baru: "Jawaban diamati pada <hari ini>") dan `src/lib/clinic-report/recipe-data.ts:276` (`readOn: deps.now()`, paket bukti menulis "Halaman dibaca: <hari ini>" padahal halaman disalin). Catatan `source-order.started_at` (`api/clinic-orders/route.ts:183-190`) disimpan tetapi tidak dibaca siapa pun. Skenario: pesanan dari NV-P93ZQN dijalankan minggu depan; Lampiran B benar (5 Desember, dari `created_at` salinan), email penerima dan paket bukti menulis tanggal minggu depan. Melanggar R-13 "tanggal pengamatan diambil dari pesanan asal" dan syarat AC-07. Perbaikan: email memakai `firstRecordAt(ask-chatgpt)` (atau `source-order.started_at`); `readOn` memakai `created_at` pertama `recipe-page`.

## Lolos (diperiksa)

- Hitungan Nirmala: 2.914 kunci; setiap total kelompok (sendiri, label_tautan, kartu_sendiri, merek, situs, pertama, tanpa_situs) sama dengan jumlah selnya untuk x, y, dan jumlah id; nol selisih.
- Kamus ringkas (627 kunci) dibaca `lookupFact` sama persis dengan buku penuh pada semua 2.914 kunci. Merek/situs tak dikenal, beda huruf besar, sel tak ada, `google.*.pertama:`, dan `google.tanpa_nama.muncul` semuanya "tidak dikenal", bukan 0.
- R-02 terjaga: badan saja; kartu, peta, dan label tautan terpisah; gagal diambil keluar dari penyebut; Ringkasan AI tidak muncul = y 0. AC-01 (15/70, 6/30, 3/5, FDC 44/70) lulus lewat jalur `from_order`.
- Pola nama: karakter khusus di-escape benar; nama isian selalu ikut; cabang lain dan nama jalan dikecualikan; jawaban tak terbaca tiga kali → menunggu Yasir.
- R-13: daftar salin = data mentah saja; merek, hitungan, paket, bentuk nama, buku fakta dibuat ulang; batas sendiri USD 10; nol panggilan DataForSEO/Firecrawl; berhenti `stored_data_incomplete` / `budget_short` sebelum panggilan pertama; email lain, bukan `payment_kind='test'`, atau data tak lengkap ditolak dengan jawaban yang sama (tidak membocorkan keberadaan pesanan).
- E5 dan pesanan tanpa resep: gerbang, `stored`, dan langkah 9 hanya untuk `fakta`; `recipeTestLimitUsd` setara rumus lama.

## Catatan kecil (tidak menahan)

- `fakta-case.ts:326`: sesudah `name_forms_failed`, Lanjutkan langsung gagal lagi karena `name-forms-try` lama tetap dihitung (tidak disaring `release_resumed_at` seperti `step-error`). Lanjutkan jadi tidak berguna untuk alasan ini.
- `api/clinic-orders/route.ts:134`: `from_order` dengan resep bukan `fakta` diabaikan diam-diam dan pesanan baru berbayar penuh berjalan. Lebih aman ditolak. Pilihan `fakta`/`from_order` juga belum ada di formulir `/uji/klinik` (R-13 memintanya).
- Pembekuan: `frozenCaseHolds` belum dipanggil siapa pun; paruh laporan E5 yang masih menyusul membaca catatan langsung, dan `brands` (dipakai buku fakta) di luar sidik. Sidik tidak mencakup `created_at` (sumber tanggal pengamatan). Wajib ditutup di PR E.
- Metrik sel tanpa total kelompok: `muncul`, `peta`, `peta_sendiri`, `tidak_terambil`. Sekarang "tidak dikenal" (aman), tetapi "Ringkasan AI muncul x dari y di kelompok tanpa nama" tidak bisa dirujuk.
- `pertanyaan_sendiri`: `ids` berisi id jawaban, sedangkan x menghitung pertanyaan (x ≠ jumlah id).
- `literalPattern` memakai `\b` tanpa tanda `u`: nama berawalan/berakhiran huruf beraksen ("Élan Dental") tidak pernah cocok, termasuk nama isian.
- `SpendCapError` batas harian di langkah bentuk nama dicatat sebagai `step-error` (tiga kali → `clinic_step_failed`), bukan diulang seperti di `recipe-data.ts`. Tetap antrean, alasannya kurang tepat.
- Lebih dari 400 potongan dipotong tanpa catatan; potongan sesudahnya tidak punya penjaga. Nirmala hanya 86, jadi belum terasa. `maxTokens` 12.000 belum diuji dengan model sungguhan.

## Putaran 2 (commit 4f23deb), 6 Desember 2026

**Putusan: PASS.** Tidak ada temuan menahan yang tersisa.

Yang dijalankan ulang: `vitest src/lib/clinic-report src/lib/orders` 671/671 lulus; `npm run check` lulus; gerbang putar ulang lokal 16/16 lulus; dua skrip uji saya pada data Nirmala. Tidak ada panggilan berbayar.

- Temuan 1 tertutup. `nama: "Klinik Gigi"` dan `nama: "a"` sekarang diganti potongan utuh (`nameInPhrase`, dipakai saat jawaban dibaca dan di `buildNameForms`); "FDC adalah klinik gigi terbaik di Depok" tidak lagi terhitung. Hitungan Nirmala tetap: 2.914 kunci, nol selisih total kelompok, kamus ringkas sama dengan buku penuh.
- Temuan 2 tertutup menurut pembacaan kode: email sesudah Kirim memakai catatan `ask-chatgpt` pertama (`runner.ts:1250`), "Halaman dibaca" memakai catatan `recipe-page` pertama (`recipe-data.ts:279`), dan sidik berkas kasus kini mencakup `created_at`.
- Catatan kecil yang dibetulkan dan saya periksa di kode: Lanjutkan sesudah `name_forms_failed` memberi tiga percobaan baru; `from_order` tanpa resep `fakta` ditolak; batas harian di langkah bentuk nama diulang tanpa dihitung sebagai percobaan; kekurangan R-04 tertulis di `fact-book.ts`.

Sisa, tidak menahan (untuk PR E atau sebelum AC-07):
- `frozenCaseHolds` masih belum dipanggil; paruh laporan E5 yang menyusul tetap membaca catatan langsung, dan `brands` di luar sidik.
- `literalPattern` masih memakai `\b` tanpa tanda `u`: nama berhuruf aksen di tepi ("Élan Dental") tidak pernah cocok.
- Nama satu kata yang memuat kata khas ("Nirmala") tetap diterima bila model menggolongkannya "klinik ini"; penjaganya hanya frasa lain yang ikut terjaring. Ini sesuai rancangan, tetapi Yasir perlu membaca daftar bentuk nama di kartu sebelum Kirim.
- Batas 400 potongan dan `maxTokens` 12.000 belum diuji dengan model sungguhan; lihat di AC-07.
- Bagian kartu tinjauan yang baru (bentuk nama, frasa bersengketa, angka dengan dan tanpa varian) dan pilihan baru di formulir `/uji/klinik` hanya saya baca dan lewat tes unit, tidak saya buka di peramban.

## Putaran 3 (commit 29fcde7, hanya `git diff 1581a52..29fcde7`), 6 Desember 2026

**Putusan: PASS.** Tidak ada temuan menahan.

- Dijalankan: `vitest src/lib/clinic-report src/app/uji` 246/246 lulus; `npm run typecheck` lulus; gerbang putar ulang `fact-book.spec.ts` dan `from-order.spec.ts` 16/16 lulus.
- Mode live lewat formulir: tidak bisa. `page.tsx` membaca `auditMode()` per permintaan (`force-dynamic`); di live pilihan "Resep fakta" tidak dirender dan badan permintaan tidak pernah memuat `recipe: "fakta"` atau `from_order`. API tetap menerima keduanya di live, jadi jalan yang tersisa hanya POST langsung dengan kode uji (sengaja, tercatat di komentar).
- Tanda `u`: tidak mengubah hitungan yang ada. AC-01 lewat `from_order` tetap 15 dari 70 dan 6 dari 30; skrip saya pada data Nirmala tetap 2.914 kunci, nol selisih total kelompok, kamus ringkas sama dengan buku penuh. "Café", "Élan Dental" sekarang cocok; karakter khusus tetap di-escape dan sah di bawah `u`.
- Pola pesaing tetap dikompilasi dengan `i` saja; satu-satunya tempat pola klinik dikompilasi (`fact-book.ts:137`, `name-forms.ts`) sudah memakai `iu`. Catatan `name-forms` lama yang masih berisi `\b` tetap sah di bawah `u`.
- Perbaikan pemenggalan id di kartu hanya saya baca, tidak saya buka di peramban.
- Di luar PR ini: `scripts/clinic-replay/rules-view-new.spec.ts` gagal di mesin ini karena berkas `.clinic-fixtures/rules-rewrite.json` tidak ada.
