# PASS — PR #271: sampel AC-07 dari laporan saja, seed dicatat lebih dulu, gerbang USD 9,22

Peninjau: Fable. Head `c15f9b1`, dasar `3a2c910`. Kode PR tidak saya ubah.

**Putusan: PASS untuk digabung.** Syarat 1 dan 2 dari tinjauan E5c
(`94-fable-pr270.md`) terpenuhi, dan temuan gerbang 1b sudah masuk ke kode.
Laporan tidak berubah satu bita pun.

**Satu syarat untuk permintaan izin AC-07 (bukan untuk PR ini):** angka seed
harus tertulis di permintaan izin yang masuk Git atau komentar PR **sebelum**
pesanan dibuat. Berkas `seed.json` saja bukan bukti, karena ia berkas lokal
biasa (bagian 1c).

## Hasil pemeriksaan yang saya jalankan

Semua kunci penyedia dihapus dari lingkungan. Build, `scripts/eval`, dan
`scripts/kopikenangan` tidak saya jalankan. `.clinic-fixtures/` yang asli
hanya saya baca; seed saya catat di folder salinan.

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run check` | lulus, 0 galat (peringatan lint lama saja) |
| `npx vitest run` penuh, dua kali | 214 berkas, 3.820 tes, lulus semua di kedua putaran. Tes yang habis waktu di putaran pembangun tidak terulang (bagian 5). |
| Gerbang lokal (`CLINIC_REPLAY=1`, `scripts/clinic-replay`) | 16 berkas lulus, 3 dilewati, 1 gagal lama (`rules-view-new.spec.ts`, `rules-rewrite.json` tidak ada) |
| `npm run clinic:replay -- NV-P93ZQN` di PR | lulus, 4 berkas, 24 tes, 1 dilewati |
| Putar ulang yang sama di `main` (`3a2c910`) | lulus, angka sama |
| `laporan.html` PR dibanding `main` | sama per bita (SHA-256 `72bf4a29…c45986`), juga sama dengan putar ulang pembangun |
| `clinic:ac07-seed`, `clinic:ac07-sample`, `clinic:ac07-measure` | berjalan seperti yang ditulis pembangun (bagian 1 dan 4) |

## 1. Undian

### a. Populasi dan cara undi: benar

- Populasi 70 = 18 fakta di kalimat + 52 sel tabel lain (pertanyaan 26, merek
  16, situs 10). Saya hitung sendiri dari `laporan.html`: empat tabel pertama
  memuat 24 + 10 + 18 + 11 = **63** sel "x dari y". 63 − 52 = 11 sel yang
  faktanya sudah disebut kalimat atau sel lain. Cocok.
- Buku fakta di luar laporan tidak lagi ikut (`ac07.ts:170-201`,
  `fakta-rakit.ts:212-277`). Bila populasi kurang dari 20, semua diambil dan
  itu ditulis, tidak ditambah dari luar (`ac07.ts:286-290`).
- Satu seed, satu pembangkit: kalimat dikocok dulu, lalu sel
  (`ac07.ts:258-271`). 12 dari kalimat, 8 dari sel. Seed yang sama dua kali:
  berkas sama per bita.
- Kedelapan sel tabel yang terundi saya cari di `laporan.html` lewat baris dan
  kolomnya: delapan dari delapan nilainya sama.

### b. Penjagaan seed yang ada di kode: berjalan

Saya uji di folder salinan (`CLINIC_FIXTURES_DIR` ke scratchpad):

| Uji | Hasil |
| --- | --- |
| Sampel tanpa seed tercatat | ditolak, keluar 1, berkas tidak dibuat (`ac07.mjs:79-85`) |
| Catat seed 20261206 | tercatat dengan waktu |
| Catat seed 7 sesudahnya | ditolak, `seed.json` tidak berubah (`ac07.mjs:32-40`) |
| Sampel dengan `--seed 7` | ditolak, berkas tidak dibuat (`ac07.mjs:87-92`) |
| `order.json` bertanggal sesudah seed | sampel dibuat, tertulis "seed dicatat sebelum pesanan dibuat" |
| `order.json` bertanggal sebelum seed | ditolak, berkas tidak dibuat (`ac07.spec.ts:148-151`) |
| Tanpa `order.json` (putar ulang) | sampel dibuat, tertulis "pesanan dibuat: tidak diketahui" |

### c. Yang tidak dijaga kode

Tiga jalan masih terbuka. Ketiganya tidak menahan PR, tetapi pembaca AC-07
harus tahu.

1. **`seed.json` bisa disunting atau dihapus dengan tangan.** Berkasnya di
   luar Git dan waktunya ditulis oleh mesin yang sama. Alat sendiri menyuruh
   "hapus berkas itu dengan tangan" untuk AC-07 baru (`ac07.mjs:36-38`).
   Penghapusan itu tidak meninggalkan jejak.
2. **`CLINIC_FIXTURES_DIR` memindahkan berkas seed** (`ac07.mjs:21-22`).
   Orang bisa mencatat beberapa seed di beberapa folder sebelum pesanan, lalu
   memilih. Semua waktunya sah.
3. **Tanpa `order.json`, urutan waktu tidak diperiksa** (`ac07.spec.ts:149`).
   Alat jujur menulis "tidak diketahui", tetapi tidak menolak.

Jadi bukti yang sebenarnya adalah **angka seed di permintaan izin**, bukan
berkasnya. `93-tabel-ac07.md` butir 1 "Permintaan izin AC-07" sudah
memintanya. Pembaca AC-07 cukup memeriksa dua baris di kepala sampel:

- seed sama dengan yang tertulis di permintaan izin;
- tertulis "seed dicatat sebelum pesanan dibuat". Bila tertulis "tidak
  diketahui", sampel itu belum sah untuk AC-07.

### d. Seed 20261206 dari putar ulang

`.clinic-fixtures/ac07/seed.json` yang asli **belum ada**. Pembangun mencatat
seed ujinya di folder uji. Jadi AC-07 bisa mencatat seed dengan cara biasa,
tanpa menghapus apa pun.

Memakai 20261206 lagi atau angka lain sama-sama jujur, asal angkanya tertulis
di permintaan izin sebelum pesanan dibuat. Satu hal perlu diketahui: AC-07
memakai data Nirmala tersimpan, jadi tabel buatan kodenya sama dengan putar
ulang. Bila jumlah fakta di kalimat kebetulan 18 lagi, delapan sel yang
terundi dengan 20261206 sudah diketahui sekarang. Itu bukan pilih-pilih (sel
tabel dibuat kode dari data, bukan oleh model), tetapi **angka baru lebih
bersih**. Saya sarankan angka baru.

### e. Usul, untuk PR kecil berikutnya atau sesudah AC-07

Pilih satu, yang pertama paling murah:

1. **Seed masuk Git.** Tulis angka dan waktunya di berkas permintaan izin dan
   gabungkan sebelum pesanan dibuat. Waktu commit jadi bukti yang tidak bisa
   disunting diam-diam. Tidak perlu kode.
2. **Ganti "hapus dengan tangan" dengan riwayat.** Seed lama dipindah ke
   `seed-riwayat.json` beserta alasannya, dan kepala sampel mencetak berapa
   seed pernah dicatat.
3. **Seed dari nomor pesanan** (misalnya 8 digit heksa pertama SHA-256 id
   pesanan). Id dibuat server secara acak sesudah izin, jadi tidak ada yang
   bisa memilih, dan tidak ada berkas yang perlu dijaga. Satu-satunya cara
   mengulang undian adalah membuat pesanan berbayar baru, dan itu tercatat.

## 2. Helper tabel di `fakta-rakit.ts`: laporan tidak berubah

- `questionGroups`, `brandRows`, `siteRows` (`fakta-rakit.ts:99-112`,
  `:138-153`, `:166-179`) berisi saringan, urutan, dan batas yang sama dengan
  kode lama (8 merek, 10 situs). Tabel dan `selTabel` membaca baris yang sama,
  jadi sampel tidak bisa menyimpang dari tabel yang dicetak.
- Bukti: `laporan.html` putar ulang PR dan `main`, keduanya saya jalankan,
  **sama per bita**. Sama juga: `lembar.md`, `lembar-penulis.md`,
  `masukan-l3.md`, `masukan-l5.md`, `kunci.json`, `ringkasan.md`, `negatif.md`,
  `naskah-negatif.md`, `pembaca-kasus.md`, `tanda-mutlak.md`.
- Yang beda hanya nomor pesanan, tautan, waktu, `ms`, dan versi (versi memuat
  `ms`): `email.*`, `kartu.json`, `r08.json`, `mesin.md`, `laporan.pdf`.

## 3. Gerbang 9,22 dan 9,348

Saya hitung ulang dari `call-table.ts:164-275` dan `faktaGateRows`
(`call-table.ts:330-351`):

| Baris | Hitungan | USD |
| --- | --- | ---: |
| Bentuk nama | 2 × 0,064 | 0,128 |
| Rencana | 0,120 + ulang ganda 0,180 | 0,300 |
| Empat bagian, terpecah | 4 × 3 × 0,416 | 4,992 |
| Lima koreksi | 5 × (0,096 + 0,176) | 1,360 |
| Sintesis | 0,100 + 0,180 | 0,280 |
| L3 naskah dan tulis ulang | 2 × 0,04 + 2 × 0,04 | 0,160 |
| L5 | 2 × 1,0 | 2,000 |
| **Paruh laporan** | | **9,220** |
| Ditambah analis merek 2 × 0,064 | | **9,348** |

- Ulang ganda cocok dengan kode kirim: jatah dua kali untuk panggilan kecil
  L1 (`fakta-report.ts:959-964`, bawaan `"double"` di `:1155`). Harga Opus 4
  dan 20 per juta token memberi 0,180, 0,176, 0,180.
- Gerbang dipakai di dua tempat yang sama seperti sebelumnya:
  `fakta-case.ts:544` dan `pipeline.ts:859`. Tes mengunci kedua angka
  (`call-table.test.ts:221`, `:237`).
- **Batas USD 10 tetap menolak sebelum kirim.** PR ini tidak menyentuh
  `providers.ts` atau `spend-ledger.ts`; reservasi sebelum panggilan tidak
  berubah. Sisa terhadap USD 10: 0,78 (paruh laporan) atau 0,65 (dengan
  merek).

Satu catatan di luar PR ini, untuk sesudah AC-07: pesanan biasa (bukan dari
data tersimpan) menghabiskan sekitar USD 1,5 di paruh data
(`m4/40-data-produksi.md:44-46`). Sisanya sekitar 8,5, di bawah gerbang 9,22,
jadi pesanan biasa akan berhenti dengan `budget_short` di pembekuan. Ini sudah
begitu pada gerbang 8,68. Angka gerbang masih taksiran; perbarui dari ukuran
AC-07 sebelum pesanan biasa memakai jalur `fakta`. Saya tidak menguji jalur
pesanan biasa di tinjauan ini.

## 4. `export.sh` dan alat ukur

### a. `export.sh:26-30`

- Hanya `SELECT`. Tidak ada tulis ke basis data produksi.
- Id pesanan sudah disaring `^[0-9a-f]{32}$` (`export.sh:11`), jadi tidak ada
  sisipan SQL.
- Kolom: `id, kind, status, provider, stage, reserved_units, held_units,
  created_at, settled_at`. Semuanya ada di skema
  (`migrations/0001_provider_spend.sql:3-13`,
  `0002_ledger_order_columns.sql:6-7`). Tidak ada rahasia: `provider` hanya
  nama penyedia.
- Keluaran masuk `.clinic-fixtures/`, yang diabaikan Git (`.gitignore:60`).
- **Belum pernah dijalankan ke basis data sungguhan**, oleh pembangun maupun
  saya. Risikonya kecil: bila kueri ini gagal, skrip berhenti sesudah rekaman
  pesanan tertulis, dan alat ukur menulis "provider_spend tidak ada".

### b. Alat ukur

- Percobaan pertama: hanya percobaan paling awal tiap langkah yang dihitung.
  Bila ia tidak tersimpan, bagian itu ditulis "tidak dihitung" dan hasilnya
  "belum bisa dinyatakan lulus" (`ac07.ts:513-540`, `:684-690`). Lebih ketat
  daripada sebelumnya, dan itu arah yang benar.
- Tabel buku biaya membandingkan per tahap (`report`, `observation`) dan
  memisahkan yang selesai dari yang masih ditahan (`ac07.ts:577-621`). Nama
  tahap dan status cocok dengan `spend-ledger.ts:84-91`.
- Rekaman kini dimuat ke basis data di memori, jadi tidak ada salinan 8 MB
  yang tertinggal (`ac07.spec.ts:99-102`).
- Di putar ulang: 12 panggilan, rujukan dikenal 47 dari 48 (97,9%), gerbang
  tercetak USD 9,22.

## 5. Tes yang habis waktu 5 detik

Di dua putaran penuh saya tidak ada yang gagal. Tetapi waktunya dekat batas.
Putaran kedua saya, mesin 4 inti:

| Berkas | Tes ≥ 2 detik | Terlama |
| --- | ---: | ---: |
| `src/lib/clinic-report/fakta-case.test.ts` | 12 dari 18 | 5,0 dtk |
| `tests/offline-env.guard.test.ts` | 1 | 5,0 dtk |
| `src/lib/clinic-report/fakta-engine.test.ts` | 3 dari 5 | 4,1 dtk |
| `src/lib/clinic-report/release.test.ts` | 5 dari 14 | 3,3 dtk |
| `src/lib/clinic-report/pipeline.test.ts` | 4 dari 27 | 2,9 dtk |
| `src/lib/clinic-report/release-send.test.ts` | 1 dari 8 | 2,9 dtk |

Hanya dua tes yang sudah memakai `FULL_RUN_TIMEOUT_MS` (`release.test.ts:316`,
`pipeline.test.ts:383`). Sisanya memakai batas bawaan 5 detik.

**Perlu perbaikan menyeluruh, lewat PR kecil tersendiri, bukan di PR ini.**
Polanya sama di lima berkas alur penuh, dan menambal satu tes tiap kali gagal
tidak akan selesai. `fakta-case.test.ts` paling berisiko, bukan
`release-send.test.ts`. Cara paling sederhana: satu batas 20 detik per berkas
untuk kelima berkas `clinic-report` di atas (`vi.setConfig({ testTimeout })`
di kepala berkas), dan batas sendiri untuk `offline-env.guard.test.ts`, yang
lambat karena memindai `src/`. Ini penting sebelum AC-06b, karena `npm run
verify` harus lulus dengan andal.

## 6. Yang tidak saya periksa

- `npm run build` dan `npm run verify`: tidak dijalankan.
- `export.sh` ke basis data sungguhan: tidak dijalankan.
- Sampel pada pesanan dengan `order.json` asli: hanya dengan `order.json`
  buatan saya di folder salinan.
- CI di GitHub untuk head ini: tidak saya lihat.
