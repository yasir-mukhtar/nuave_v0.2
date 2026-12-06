# PASS (bersyarat) — PR #268, E5a: adaptor model untuk jalur fakta

Peninjau: Fable. Head `478d641`, dasar `f5fec77`. Kode PR tidak saya ubah.

**Putusan: PASS untuk digabung.** Adaptor belum disambung ke engine, tidak ada jalan ke panggilan berbayar, semua pemeriksaan lulus, dan putar ulang sama per bita dengan `main`.

**Tetapi desain "terpotong → jatah 2×" belum tahan terhadap batas waktu.** Ini tidak merusak apa pun di E5a karena belum ada yang memanggilnya. Ini wajib beres di E5b, sebelum izin AC-07 diminta. Rinciannya di bagian 1, syaratnya di bagian 7.

## Hasil pemeriksaan yang saya jalankan

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run check` (typecheck, lint, format:check, tipografi) | lulus; 24 peringatan lint lama, tidak ada di berkas PR |
| `npx vitest run` | 212 berkas, 3.778 tes, semua lulus |
| Gerbang lokal (`CLINIC_REPLAY=1`, `vitest.live-provider.config.ts`, `scripts/clinic-replay`) | 15 berkas lulus, 2 dilewati, 1 gagal lama (`rules-view-new.spec.ts`, `rules-rewrite.json` tidak ada) |
| `npm run clinic:replay -- NV-P93ZQN` | lulus, 23 tes, 1 dilewati |
| Putar ulang PR dibanding putar ulang `main` (`f5fec77`), keduanya saya jalankan sendiri | 11 berkas isi sama per bita (`lembar.md`, `lembar-penulis.md`, `masukan-l3.md`, `masukan-l5.md`, `laporan.html`, `kunci.json`, `ringkasan.md`, `tanda-mutlak.md`, `negatif.md`, `naskah-negatif.md`, `pembaca-kasus.md`). Yang beda hanya berkas berisi waktu: di `r08.json` dan `kartu.json` hanya `ms`, `printedAt`, `since`, `version`, nomor pesanan |

Gerbang lokal dan putar ulang saya jalankan dengan kunci penyedia dihapus dari lingkungan. Build tidak saya jalankan.

## 1. Waktu melawan jatah keluaran

### Kecepatan yang terukur

Data lama Nirmala (NV-TG9QQZ, `m4/40-data-produksi.md:28-29`), Opus:

| Panggilan | Biaya | Waktu | Token keluaran (taksiran) | Kecepatan |
| --- | --- | --- | --- | --- |
| lembar 1–7 | USD 0,458 | 151 detik | ±20.700 | ±137 token/detik |
| lembar 8–12 | USD 0,728 | 263 detik | ±34.000 | ±129 token/detik |
| `r-l2-fix-2` (terukur langsung) | USD 0,708 | 31,5 detik | 3.541 | 112 token/detik |

Jumlah token dua panggilan lembar tidak tersimpan. Saya menaksirnya dari biaya: biaya dikurangi bacaan cache paket (±110.000 token × USD 0,4 per juta), dibagi harga keluaran USD 20 per juta. Jadi angka ini taksiran, bukan ukuran. Rentang wajarnya **112–137 token/detik**, sudah termasuk waktu menunggu token pertama dan token berpikir.

### Hitungan

Batas panggilan di PR ini 240 detik (`fakta-models.ts:44`).

| Jatah | Waktu pada 129 token/detik | Waktu pada 112 token/detik | Kecepatan minimum agar selesai ≤240 detik | Kecepatan minimum agar selesai ≤192 detik |
| --- | --- | --- | --- | --- |
| 16.000 (bagian L1, L5) | 124 detik | 143 detik | 67 | 83 |
| 24.000 (L3 sesudah terpotong) | 186 detik | 214 detik | 100 | 125 |
| **32.000 (bagian L1 atau L5 sesudah terpotong)** | **248 detik** | **286 detik** | **133** | **167** |

Jatah kecil aman: rencana 3.000 → 6.000 dan koreksi/sintesis 4.000 → 8.000 selesai dalam ±63 detik walau dipakai habis.

### Temuan

**1a. Percobaan ulang 32.000 token tidak dijamin muat.** Kalau model memakai seluruh jatah, pada kecepatan lama panggilan butuh 248–286 detik, di atas 240. Panggilan itu putus karena waktu, bukan terpotong. Akibat di kode (`fakta-report.ts:768-770`):

- putus waktu dihitung percobaan teknis, dan `count.cuts` tetap 1, jadi percobaan berikutnya **memakai 32.000 lagi**;
- urutan terburuk untuk satu bagian: terpotong di 16.000, lalu dua kali putus waktu di 32.000, lalu menunggu Yasir;
- tiap putus waktu menahan reservasi penuh (±USD 0,78 untuk satu bagian: masukan 72.000 karakter ÷ 2 × USD 4 per juta, tambah 32.000 × USD 20 per juta), karena biaya tak diketahui tetap ditahan (`provider-spend.ts:127-145`). Satu bagian bisa menahan ±USD 2, dibanding ±USD 0,83 yang dihitung gerbang untuk bagian itu.

Uang tetap aman karena batas pesanan menolak sebelum kirim. Yang hilang adalah waktu, ruang anggaran, dan jawaban.

**1b. "80% batas waktu" punya dua bacaan, dan PR memilih yang longgar tanpa menyebutnya.** `fakta-models.ts:16-19` membaca AC-07 sebagai "panggilan ≤ 80% dari langkah 300 detik", jadi batas panggilan dipasang tepat 240 detik. Dengan bacaan itu syarat AC-07 otomatis terpenuhi oleh setiap panggilan yang berhasil, sehingga tidak mengukur apa-apa. Tinjauan saya sebelumnya (`71-fable-usulan-pr-e.md:11`) membaca batas itu sebagai batas panggilannya sendiri: 263 dari 270 detik = 97%. Dengan bacaan itu batasnya di sini **192 detik** (80% × 240).

Saya tidak menebak hasil AC-07. Yang bisa dikatakan dari angka di atas:

- jatah pertama 16.000 muat di kedua bacaan selama kecepatan ≥83 token/detik;
- jatah 2× (32.000) melewati 192 detik begitu jawaban butuh lebih dari ±21.500–26.000 token, dan melewati 240 detik di ±27.000–33.000 token. Jadi ya: **desain "potong → gandakan" bertentangan dengan syarat ≤80% untuk bagian L1 dan L5**, di bacaan mana pun, bila jawaban memang panjang.
- L3 (GLM, 12.000 → 24.000): kecepatan GLM belum pernah diukur di engine. Tidak bisa dinilai.

**1c. Putus waktu tercatat USD 0.** `fail()` untuk galat memakai biaya 0 (`fakta-report.ts:841`), padahal reservasinya ditahan penuh. Kartu akan menulis "USD 0,0000" untuk percobaan yang mungkin sudah makan ±USD 0,6. Arahan Astra butir 2 meminta biaya yang mungkin terpakai dicatat (`89-astra-e5.md`).

### Usul desain yang tahan

Urut dari yang paling penting. Semua di E5b, sebelum AC-07.

1. **Tetapkan bacaan AC-07 secara tertulis.** Usul saya: batas = batas panggilan (240 detik), lulus bila setiap panggilan ≤192 detik. Minta Astra memutuskan; jangan biarkan konstanta yang memutuskan.
2. **Jatah harus muat dalam waktu, dijaga kode.** Tambah satu angka `KECEPATAN_MIN` (mulai 100 token/detik, di bawah yang terendah terukur) dan batasi jatah tertinggi: `jatah ≤ 0,8 × batas panggilan × KECEPATAN_MIN` = 19.200 token. `allowed()` (`fakta-models.ts:66-75`) menolak di atas itu, menggantikan "2× jatah terbesar" (`:56-60`). Sesudah AC-07, ganti angka itu dengan yang terukur; rekaman kini menyimpan token dan waktu, jadi bisa dihitung.
3. **Bagian L1 yang terpotong dipecah dua, bukan digandakan.** Satu bagian adalah `{fokus, bukti[]}` (`fakta-lembar.ts:322-329`). Kode membagi daftar `bukti` jadi dua, fokus sama, masing-masing jatah 16.000. Tidak perlu panggilan model tambahan untuk memecah. Total keluaran tetap 32.000, tetapi tiap panggilan tetap ±124–143 detik. Rekaman langkah: `bagian-2a`, `bagian-2b`.
4. **L5 dan L3 yang terpotong: langsung menunggu Yasir** sampai ada ukuran nyata. Pembaca membaca sekali; mengulang dengan 32.000 berisiko putus waktu dan mahal (±USD 0,8 ditahan). Kalau AC-07 menunjukkan L5 sering terpotong, pecah per kelompok saran.
5. **Putus waktu tidak diulang dengan jatah yang sama.** Putus waktu pada jatah yang sudah dinaikkan langsung ke Yasir, bukan percobaan ketiga yang sama.
6. **Catat taksiran biaya pada percobaan gagal** (batas reservasi, ditandai "ditahan, biaya tidak diketahui") dan tampilkan persen batas waktu di kartu, agar AC-07 bisa dibaca langsung.

Jatah kecil (rencana, koreksi, sintesis) boleh tetap 2×.

## 2. Jalan ke panggilan berbayar

Tidak ada jalan tak sengaja.

- `faktaModelsFromEnv` dan `faktaModels` tidak dipanggil kode produksi mana pun. Pemanggilnya hanya dua berkas tes (`fakta-models.test.ts`, `fakta-report.test.ts:1338` dengan klien tiruan). `liveClinicProviders` di produksi hanya dipanggil `orders/cron.ts:74`, tidak berubah.
- `faktaModelsFromEnv` memberi `null` bila `VITEST` ada, `NODE_ENV=test`, mode bukan `live`, atau salah satu kunci kosong (`fakta-models.ts:150-156`).
- Tes unit tidak punya kunci: `tests/offline-credentials.setup.mjs` menghapusnya sebelum tiap berkas. Tes klien sungguhan memakai `fetch` tiruan.
- Reservasi sebelum kirim: `chat` di `providers.ts:404`, `analyst` di `:518`, keduanya sebelum permintaan. Klien Anthropic `maxRetries: 0` (`anthropic-report.ts:148`), jadi tidak ada pengulangan tersembunyi.
- `SpendCapError`: `order_limit` dilempar ke runner, lainnya menunggu, keduanya dicatat `belumTerkirim` dan tidak dihitung percobaan (`fakta-report.ts:836-839`). Ada tesnya (`fakta-report.test.ts:1570-1596`).

Catatan untuk E5b:

- **2a.** Di mode `live`, reservasi tanpa pesanan ditolak `order_refused` (`provider-spend.ts:113`). `savedCall` memperlakukan `order_refused` dan `unavailable` seperti batas harian: menunggu, menulis dua rekaman, dan mengulang di langkah berikutnya **tanpa batas**. Kode ini sudah ada sejak E3, tetapi baru bisa terjadi sungguhan dengan adaptor nyata. Di E5b: `order_refused` harus ke Yasir, dan tunggu batas harian perlu batas ulang.
- **2b.** Di luar mode `live`, `reserveProviderSpend` tidak mereservasi apa pun tetapi panggilan tetap dikirim (`provider-spend.ts:109-111`). `faktaModelsFromEnv(env)` dengan `env` buatan bisa lolos gerbangnya sementara `process.env` bukan `live`. Sekarang tidak berbahaya (hanya tes, tanpa kunci). Di E5b, panggil tanpa argumen, atau buat adaptor menolak bila `auditMode()` bukan `live`.
- **2c.** Sesi ini memegang kunci penyedia sungguhan di lingkungan, dan `vitest.live-provider.config.ts` tidak punya berkas penghapus kunci. `VITEST` membuat `faktaModelsFromEnv()` tetap `null`, jadi aman. Tetap jalankan gerbang lokal dengan kunci dihapus.

## 3. Pemeriksa Qwen

Tidak ada jalan ke L2/L4/L6.

- Adaptor hanya menerima `analyst` dan `chat` (`fakta-models.ts:64`), dan `chat` selalu dikirim dengan `FAKTA_MODEL.naskah` = `glm-5.3-flash` (`:107`).
- Berkas jalur fakta tidak menyebut `CHECKER_MODEL`, `checkSection`, atau `recipeReportStep` di luar komentar. `CHECKER_MODEL` hanya ada di `fakta-case.ts:318`, penggolong nama R-03, tidak disentuh PR.
- Tesnya memeriksa teks berkas (`fakta-models.test.ts:323-358`). Itu cukup untuk E5a. Bukti yang diminta Astra (pencatat setiap panggilan dari formulir, nol Qwen L2/L4/L6) adalah tugas E5b.

## 4. `providers.ts` dan pemanggil lama

Perilaku lama tidak berubah.

- `timeoutMs` opsional. Tidak ada pemanggil lama yang mengisinya (`report-steps.ts:771,800,900`, `recipe-report.ts:588,691,830`, `pipeline.ts`, `checker.ts`, `recipe-data.ts`, `fakta-case.ts:317`). Mereka tetap 270 detik (analis dan chat streaming) dan 180 detik (chat biasa) (`providers.ts:439,552`).
- **240 detik hanya untuk adaptor fakta** (`fakta-models.ts:91,117`).
- Jawaban kini membawa `meta`. Pemanggil lama hanya membaca `text`, `costUsd`, `cut`; tidak ada yang menyimpan objek jawaban utuh, jadi rekaman lama tidak berubah bentuk.

Satu cacat kecil di jalur baru:

- **4a. GLM yang habis jatah tanpa teks tidak dikenali sebagai terpotong.** `chat` melempar "empty answer" sebelum melihat `finish_reason` (`providers.ts:489-490`). `analyst` sudah menangani kasus ini (`:581`). Akibatnya naskah L3 yang jatahnya habis oleh token berpikir diulang tiga kali dengan jatah yang sama, dan tiap kali dicatat USD 0 padahal sudah ditagih. Perilaku ini lama, tetapi baru penting untuk L3. Betulkan di E5b: teks kosong dengan `finish_reason: "length"` dikembalikan sebagai `cut`.

## 5. Rekaman dan kartu

Ukuran aman.

- Jawaban yang lolos disimpan utuh (`fakta-report.ts:880`). Paling besar 32.000 token keluaran, kira-kira 100–200 ribu karakter. `putRecord` memotong di 1.500.000 karakter (`records.ts:9`), di bawah batas baris D1 2 MB. Jauh dari batas.
- Jawaban gagal dipotong 20.000 karakter (`fakta-report.ts:254,814`). Paling banyak tiga per panggilan sebelum menunggu Yasir.
- Hati-hati satu hal lama: bila suatu saat rekaman melewati 1,5 juta karakter, `putRecord` menyimpan `{cut, start}` tanpa `text`, dan `savedCall` akan membaca `saved.text` yang kosong. Dengan jatah sekarang ini tidak bisa terjadi.

Kartu tidak memuat teks mentah.

- `failedCallsOf` hanya mengambil langkah, percobaan, alasan, tanda, model, waktu, biaya (`fakta-report.ts:679-712`). `mentah` tidak ikut ke `r-held` maupun kartu (`release.ts:616-621`, `ReviewCardView.tsx:847-872`).
- **5a (kecil).** `alasan` untuk JSON rusak adalah pesan `JSON.parse` sampai 120 karakter (`fakta-lembar.ts:199-201`), yang bisa memuat potongan pendek jawaban model. Kartu hanya untuk Yasir, jadi tidak bocor ke pelanggan.
- **5b (kecil).** Belum ada tes yang mengunci "kartu tidak memuat `mentah`". Tambah satu baris di `ReviewCardView.test.tsx`.

## 6. Hal kecil lain

- `FAKTA_STEP_MS` menyalin angka 300.000 alih-alih mengimpor `CLINIC_STEP_MS` (`fakta-models.ts:42`). Ada tes yang mengikat keduanya (`fakta-models.test.ts:65-69`). Cukup.
- Anggaran gerbang USD 7,016 memang tidak berubah, tetapi gerbang menghitung "tiap panggilan dua kali pada jatah dasar" (`call-table.ts:260-265`). Percobaan ulang 2× lebih mahal dari itu (bagian: ±USD 0,74 dibanding 0,42). Arahan Astra butir 4 meminta perkiraan yang memuat jatah berlipat. Kalau usul bagian 1 dipakai (pecah, bukan gandakan), selisih ini hilang dengan sendirinya.

## 7. Syarat sebelum izin AC-07 (kerjakan di E5b)

1. Putuskan bacaan "80% batas waktu" (1b) dan tulis di spec atau lembar AC-07.
2. Ganti "gandakan jatah" untuk bagian L1, L3, dan L5 dengan desain yang muat dalam waktu (usul 2–5 di bagian 1).
3. Catat taksiran biaya pada percobaan yang putus waktu (1c).
4. `order_refused` ke Yasir; tunggu batas harian tidak tanpa batas (2a).
5. GLM kosong karena habis jatah dikenali sebagai terpotong (4a).
6. Tes "kartu tanpa `mentah`" (5b).

Butir 1–3 wajib. Butir 4–6 kecil, tetapi murah dikerjakan sekaligus.
