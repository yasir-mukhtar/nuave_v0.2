Saya telah memverifikasi seluruh temuan ulasan Neon terhadap kode repo, menghitung ulang batas cadangan biaya agar konsisten di semua tahap, serta merancang protokol sinkronisasi ke bucket privat Cloudflare R2. Berikut revisi utuh rencana *proof of concept* lokal.
| Masalah review | Tindakan pada rencana ini |
|---|---|
| §2.1 Plafon dan cadangan biaya bertabrakan | `case-pack.json` dibatasi keras ≤100 KB, bukti Langkah 2 maks 6 × 5.000 karakter, `max_tokens` Langkah 1 `3_000`, Langkah 2 `8_000`, Langkah 3 `10_000`. Plafon per panggilan dihapus; puncak cadangan `opus` (USD 0,68 hangat, USD 0,76 dingin) muat di plafon jalan **USD 0,80**, dan `sonnet` (USD 0,35 hangat, USD 0,38 dingin) muat di **USD 0,40**. Seluruh tahap berbayar tunduk pada rem global **USD 3,00**. |
| §2.2 `.clinic-fixtures/` hilang saat container dihapus (keputusan Yasir, R2) | Semua ekspor, acuan 8 Desember, checkpoint berbayar, `blind-map.json`, dan `ledger-global.json` disimpan di bucket **Cloudflare R2 privat baru** khusus PoC. Checkpoint diunggah segera sesudah selesai, ledger dibaca dan dikunci di R2 sebelum setiap panggilan, dan `--bayar` ditolak bila R2 tidak terjangkau. |
| §2.3 Kontrak `cekFakta` tidak cocok dengan `evidence-store.json` | Ditambah berkas `cek-kasus.json` yang menyimpan objek `KasusCek` utuh (`FactBook`, `SearchIndex` dengan `sitePages` dan teks gambar, `profiles`, `questions`, `brands`, `own`, `jawaban` mentah, `alamatLain`, tanpa HTML mentah dan tanpa pemotongan) sesuai [cek-fakta.ts](src/lib/clinic-report/cek-fakta.ts#L55-L72). |
| §2.4 Parser streaming JSON manual rawan bug dan berkas terlalu padat | Konversi satu kali di `prepare.ts` mengubah `page.json` menjadi `pages-clean.ndjson` (memakai `halamanSitus`, tanpa HTML), lalu `case-pack.ts` membacanya lewat `node:readline`. Perakitan laporan dipisah ke `assemble.ts`. |
| §2.5 Celah uji kegagalan dan biaya streaming GLM | `poc.spec.ts` memblokir `globalThis.fetch` dan menghapus kredensial, menambah uji jawaban kosong `finish_reason: "length"`, putus tanpa `usage`, data `{"cut":true}`, serta kegagalan R2. Biaya GLM dihitung dari token `usage` bila `usage.cost` kosong ([providers.ts](src/lib/clinic-report/providers.ts#L67-L78), [call-table.ts](src/lib/clinic-report/call-table.ts#L19)). |
| §3.1 sampai §3.4 Gladi kering, berhenti per klinik, JSON rusak, cek prasyarat | Ditambah gladi `--kering` pada ketiga `case-pack` asli, titik berhenti sesudah Nirmala saja (≤USD 1,20), penangan JSON rusak dan penyaring ID bukti tidak dikenal, serta validasi `NUAVE_ANTHROPIC_WORKSPACE_ID` dan bebas `{"cut":true}` di Tahap 1. |
| §4.1 dan §4.3 Logika sinyal celah ganda dan pengacak buta di `runner.ts` | Penulisan ulang sinyal celah (`harga-halaman`, `selisih-jam`) dihapus dari `case-pack.ts`; pengacak buta dipisah ke `blind.ts`. |
| §4.2 Batas baris kaku dan pembungkus `esbuild` | Batas baris kaku dihapus. Pembungkus tipis `esbuild` (~15 baris) dipertahankan dengan bukti repo, yaitu modul murni seperti [fact-book.ts](src/lib/clinic-report/fact-book.ts#L29-L39) memakai impor tanpa ekstensi ([tsconfig.json](tsconfig.json#L11) `"moduleResolution": "bundler"`) yang ditolak Node 22 polos, sedangkan runtime Vitest melampaui heap 48 MB; pola `esbuild` ini sudah baku di [support.mjs](scripts/support.mjs#L53-L65) dan [hemat-memori.test.ts](src/lib/clinic-report/emas/hemat-memori.test.ts#L135-L159). |

---

## 1. Tujuan dan pertanyaan tunggal PoC

Membuktikan di Node.js lokal (tanpa menyentuh kode website) satu jalur laporan klinik yang tahan gangguan, muat di memori kecil, dan hemat biaya. Satu pertanyaan yang dijawab adalah apakah rantai **3 panggilan** di atas `case-pack` ringkas (`Opus ke Opus ke GLM` atau `Sonnet ke Sonnet ke GLM`) mampu menghasilkan laporan ±2.200 kata yang dinilai Yasir layak jual Rp249.000 pada tiga klinik dengan biaya laporan ≤USD 0,75, waktu sunting ≤10 menit, dan nol salah angka tabel.

## 2. Bahan masuk dan penyimpanan Cloudflare R2 privat

Repo `nuave_v0.2` bersifat **publik**, sehingga dilarang keras memasukkan data klinik, ekspor D1, laporan uji, `blind-map.json`, atau buku belanja ke Git. Cache kerja lokal hanya berada di `.clinic-fixtures/poc-cache/` yang dikecualikan Git ([.gitignore](.gitignore#L60)), dan skrip wajib menolak jalan bila `git check-ignore -q .clinic-fixtures` gagal.

- **Bucket R2 privat khusus PoC (`nuave-poc-klinik-privat`).** Dibuat hanya sesudah izin Yasir (Titik Berhenti 0) dengan `npx wrangler r2 bucket create nuave-poc-klinik-privat` (bawaan privat penuh, tanpa `r2.dev` dan tanpa domain publik). Variabel lingkungan di `.env.local` berupa `NUAVE_POC_R2_ACCOUNT_ID`, `NUAVE_POC_R2_BUCKET`, `NUAVE_POC_R2_ACCESS_KEY_ID`, dan `NUAVE_POC_R2_SECRET_ACCESS_KEY` (token S3 R2 dengan hak baca-tulis terbatas pada satu bucket ini saja, nol akses ke D1 atau Worker produksi).
- **Bahan di R2 (disalin dari container sesi lama pada Tahap 1):**
  1. Ekspor D1 format [export.sh](scripts/clinic-replay/export.sh) di `exports/<order_id>/` (dengan `page.json` yang sudah dikonversi menjadi `pages-clean.ndjson`) untuk Nirmala (`70bd8f53feca367a204fbf4fa5c35ef9`), Orange (`849d94f1f2c5860f402aeaaf3abad841`, tidak punya `name-forms.json` dan `intake.answers` kosong sehingga wajib jatuh aman ke pola `brands.own` sesuai [fact-book.spec.ts](scripts/clinic-replay/fact-book.spec.ts#L69)), serta `NV-ZQB3UF` (`39592ec6…`, ID 32-hex lengkap dari sesi lama, 100 halaman).
  2. Naskah pembanding Nirmala 8 Desember di `acuan/nirmala-8-des/laporan.md` beserta `ringkasan.md` (pembanding tambahan yang sudah ada di repo adalah [laporan.md](experiments/laporan-konsultan/m5-nirmala-selesai/hasil/laporan.md) dan [orange.md](experiments/laporan-konsultan/e5-orange/orange.md)).
  3. Buku belanja awal `ledger/ledger-global.json` berisi `{"limitUsd":3.0,"entries":[]}`.
- **Aturan sinkron R2:** (a) Saat `--bayar` mulai, `GET ledger/ledger-global.json` wajib menjawab HTTP `200`; bila variabel kosong, jaringan putus, atau status `404`/`403`/`5xx`, tolak `--bayar` dengan nol panggilan AI; (b) sebelum tiap langkah, cek checkpoint `runs/<order_id>/<varian>/<berkas>` di R2 dan lewati panggilan bila sudah ada; (c) sebelum mengirim panggilan AI, baca `ledger-global.json` beserta `ETag` dari R2, pastikan muat, lalu tulis baris `status: "reserved"` ke R2 memakai `If-Match: <ETag>` (bila gagal atau `412`, batalkan pengiriman); (d) segera setelah jawaban selesai, unggah berkas checkpoint ke R2 lalu ubah baris ledger di R2 menjadi `status: "settled"`.

## 3. Yang dibangun dan modul murni yang dipakai ulang

Dibangun di `scripts/poc-klinik/`, satu tanggung jawab jelas per berkas:
- `r2.ts`, klien S3 REST R2 murni memakai `node:crypto` (AWS SigV4 `GET`, `PUT`, `HEAD` dengan `ETag`/`If-Match`) dan `fetch`, tanpa paket npm baru, serta antarmuka tiruan di memori untuk tes.
- `prepare.ts`, memeriksa prasyarat Tahap 1, memvalidasi seluruh JSON ekspor bebas baris terpotong `{"cut":true,"start":…}` ([records.ts](src/lib/clinic-report/records.ts#L52-L54)), mengubah `page.json` menjadi `pages-clean.ndjson` lewat `halamanSitus` (membuang HTML mentah), dan mengunggah bahan awal ke R2.
- `case-pack.ts`, membaca `pages-clean.ndjson` baris demi baris lewat `node:readline` dan catatan ekspor lain, lalu membangun `case-pack.json`, `evidence-store.json`, dan `cek-kasus.json`.
- `assemble.ts`, merakit `laporan-dasar.md`, `lampiran.md`, kotak "Cara kerja audit ini", penyisipan tabel kode pada naskah model, serta `perlu-dilihat.md` dari `cekFakta`.
- `prompts.ts`, menyusun prompt tiga langkah dan membersihkan `GOLD_EXAMPLE` agar selaras dengan `WRITING_RULES`.
- `models.ts`, klien HTTP streaming Anthropic (`NUAVE_ANTHROPIC_API_KEY`, header `anthropic-workspace-id` dari `NUAVE_ANTHROPIC_WORKSPACE_ID`, [anthropic-report.ts](src/lib/audit/anthropic-report.ts#L140-L154)) dan Cheaper Inference (`CHEAPERINFERENCE_API_KEY`, `stream_options: { include_usage: true }`).
- `runner.ts`, orkestrator satu pesanan satu varian (mode `--kering` dan `--bayar --batas-usd <n>`), sinkron checkpoint dan ledger R2, serta fallback kegagalan.
- `blind.ts`, skrip terpisah pengemas naskah acak `Naskah-A/B/C` dan pengunggah `blind-map.json` ke R2.
- `cli.mjs`, pembungkus tipis `esbuild` seperti [support.mjs](scripts/support.mjs#L53-L65) yang menjalankan perintah di subproses Node.
- `poc.spec.ts`, rangkaian tes offline gratis.

**Modul `src/lib/` yang dipakai ulang** (terbukti 0 dependensi eksternal, 0 `@opennextjs/cloudflare`, 0 `next/server`): [intake.ts](src/lib/clinic-report/intake.ts) (`parseClinicIntake`, `intakeAnswersText`), [answer-text.ts](src/lib/clinic-report/answer-text.ts) (`answerText`, `pageText`, `hostOf`), [halaman.ts](src/lib/clinic-report/emas/halaman.ts) (`halamanSitus`), [fact-book.ts](src/lib/clinic-report/fact-book.ts) (`buildFactBook`, `lookupFact`, `COUNTING_RULE`), [evidence-table.ts](src/lib/clinic-report/evidence-table.ts) (`buildSearchIndex`, `shortUrl`), [recipe-evidence.ts](src/lib/clinic-report/recipe-evidence.ts) (`QUESTION_ORDER`, `cleanText`, `pageFailed`), [cek-fakta.ts](src/lib/clinic-report/cek-fakta.ts) (`cekFakta`, `perluDilihat`), [recipe-texts.ts](src/lib/clinic-report/recipe-texts.ts) (`WRITING_RULES`, `GOLD_EXAMPLE`), dan [models.ts](src/lib/audit/models.ts) (`CLAUDE_WRITERS`). **Dilarang mengimpor** `fakta-case.ts`, `fakta-berkas.ts`, `fakta-rakit.ts`, `recipe-report.ts`, `providers.ts`, dan `emas/{kasus,bahan,rakit,cek}.ts`.

## 4. Bentuk `case-pack`, berkas pendamping, dan laporan dasar

Diunggah ke `cases/<order_id>/` di R2 dan disimpan di cache lokal:
- **`case-pack.json` (batas keras ≤100 KB UTF-8):** identitas klinik, `intake`, tanggal tanya, `NameForms`, tabel buku fakta lengkap, ringkasan profil Google (`P-1..P-n`), serta katalog bukti bernomor (`C-…`, `G-…`, `H-…`, `P-…`) dengan daftar situs dikutip dan cuplikan pendek (dipangkas proporsional bila mendekati 100 KB). Seluruh HTML mentah dan `recipe-parse` dibuang.
- **`evidence-store.json` (tidak dikirim utuh ke model):** peta `id -> teks bersih` untuk mengambil maksimal 6 bukti terpilih (masing-masing dipotong ≤5.000 karakter saat dikirim ke Langkah 2).
- **`cek-kasus.json`:** objek `KasusCek` lengkap tanpa pemotongan teks untuk `cekFakta`.
- **`laporan-dasar.md` dan `lampiran.md` (USD 0):** dirakit kode dari `case-pack.json` dan `evidence-store.json`, memuat kotak cara kerja, empat tabel utama, 5 kutipan asli, dan lampiran jawaban per putaran.

## 5. Tiga langkah model dan matematika rem biaya

Varian `opus` memakai `"claude-opus-5-5"` ($4/$20 per juta token, tulis *cache* 5m $5, baca $0,20; plafon jalan **USD 0,80**). Varian `sonnet` memakai `"claude-sonnet-5-5"` ($2/$10, tulis *cache* 5m $2,50, baca $0,20; plafon jalan **USD 0,40**). Keduanya memakai `thinking: { type: "adaptive" }` dan `output_config: { effort: "medium" }`. Langkah 3 memakai `"glm-5.3-flash"` dengan `reasoning_effort: "low"` ($0,2405/$0,8125).

1. **Langkah 1 (`01-rencana.json`).** Input sistem (≤5 KB) + `case-pack.json` (≤100 KB, `cache_control: { type: "ephemeral" }`). Output JSON berisi tesis cerita, 4 judul temuan, 3 saran, 1 ID Google (`G-…`), dan `minta_bukti` (≤6 ID). Batas `max_tokens: 3_000`, waktu `90 detik` (cadangan terburuk `opus` USD 0,410, `sonnet` USD 0,205). Bila JSON rusak, ulang teknis maksimal 1 kali; bila tetap rusak, berhenti aman dengan `laporan-dasar.md` utuh. ID `minta_bukti` yang tidak ada di `evidence-store.json` disaring keluar dengan catatan peringatan.
2. **Langkah 2 (`02-temuan.md`).** Input membaca *cache* Langkah 1 (tanpa menulis *cache* baru bila dingin) ditambah ≤6 bukti utuh (≤30 KB). Output lembar temuan padat (~1.200 sampai 1.500 kata). Batas `max_tokens: 8_000`, waktu `150 detik` (cadangan hangat `opus` USD 0,270, dingin USD 0,536; `sonnet` hangat USD 0,142, dingin USD 0,268).
3. **Langkah 3 (`03-draf.md`).** Input `WRITING_RULES` + `02-temuan.md` + contoh emas bersih (≤54 KB). Output naskah ±2.200 kata berpenanda `[[tabel:…]]`. Batas `max_tokens: 10_000`, waktu `150 detik` (cadangan USD 0,017). Biaya GLM memakai `billing.billed_cost_usd` atau `usage.cost` bila ada, atau rumus token `usage`, atau cadangan terburuk bila `usage` absen.

**Aturan rem dan pemulihan:** Cadangan sebelum kirim dihitung pada `1,5 karakter/token` ditambah penuh `max_tokens`. Panggilan yang gagal sebelum terkirim (401/403/429/529 awal) melepas cadangannya; panggilan yang putus sesudah terkirim tanpa `usage` mempertahankan cadangan penuh di R2 dan menolak ulang otomatis tanpa `--ulang-langkah`.

## 6. Uji kegagalan gratis

Dijalankan dengan `npx vitest run --config vitest.live-provider.config.ts scripts/poc-klinik/poc.spec.ts` (`globalThis.fetch` diblokir keras dan kredensial dihapus di `beforeEach`, biaya USD 0):
1. **Memori 48 MB dan data terpotong:** konversi 64 halaman × 400 KB HTML ke `pages-clean.ndjson`, lalu jalankan `case-pack.ts` di subproses `node --max-old-space-size=48` (bundel `esbuild`). Lulus bila kode keluar `0`, `case-pack.json` ≤100 KB, `cekFakta` berjalan pada `cek-kasus.json` tanpa galat tipe, dan baris `{"cut":true}` pada sampel rusak ditolak tegas.
2. **R2 mati, putus tanpa `usage`, dan pemulihan lintas-container:** simulasikan R2 gagal/404 pada `ledger-global.json` (`--bayar` wajib batal dengan 0 panggilan); simulasikan Langkah 2 putus sesudah terkirim tanpa `usage` (cadangan tetap terkunci di R2 tiruan dan jalan ulang otomatis menolak kirim ulang tanpa `--ulang-langkah`); hapus folder cache lokal untuk meniru container baru lalu jalankan ulang sesudah prompt Langkah 3 diubah (Langkah 1 dipulihkan dari R2 tanpa dipanggil ulang).
3. **Jawaban kosong `length`, JSON rusak, rem plafon, dan kemurnian modul:** simulasikan GLM `content: ""` dengan `finish_reason: "length"` (ditolak, diulang maksimal 1 kali, lalu jatuh aman ke `02-temuan.md` + tabel kode), simulasikan ID bukti tidak dikenal di Langkah 1 (tersaring tanpa crash), simulasikan saldo R2 kurang (0 panggilan), dan pastikan impor `scripts/poc-klinik/*.ts` memuat 0 rujukan ke `@opennextjs/cloudflare` atau `next/server`.

## 7. Uji berbayar bertahap dan penilaian buta

Total plafon keras di `ledger-global.json` adalah **USD 3,00**, dibagi tiga gerbang:
- **Gerbang A (Nirmala saja, izin ≤USD 1,20):** `opus` (plafon USD 0,80) dan `sonnet` (plafon USD 0,40), perkiraan nyata total ±USD 0,65. Kemas buta bersama acuan Nirmala 8 Desember (`Naskah-A/B/C`) lewat `blind.ts`. Jika keduanya ditolak Yasir, berhenti di sini tanpa membakar saldo Orange.
- **Gerbang B (Orange, izin ≤USD 1,20):** `opus` (USD 0,80) dan `sonnet` (USD 0,40), kemas buta (`Naskah-D/E`).
- **Gerbang C (`NV-ZQB3UF`, 1 jalan pemenang, izin di dalam sisa plafon USD 3,00):** jalankan hanya varian pemenang sekali (plafon USD 0,80 bila `opus` atau USD 0,40 bila `sonnet`; sisa saldo nyata sesudah 4 laporan diperkirakan ±USD 1,70).
- **Lembar Yasir dan ukuran objektif:** per naskah Yasir menilai kelayakan jual (`Ya` / `Ya dengan sunting kecil` / `Tidak`), menyebut pekerjaan pertama dan alasannya, serta menyunting langsung sambil dicatat menitnya. Skrip mencatat tanda `cekFakta`, cek 15 angka/kutipan acak ke `cek-kasus.json`, detik per panggilan, dan biaya nyata `usage`.

## 8. Kriteria lulus atau gagal untuk lanjut ke website

- **Lulus** bila seluruh uji Bagian 6 dan gladi `--kering` lulus, minimal satu varian dinilai Yasir layak jual pada Nirmala, Orange, dan `NV-ZQB3UF` dengan suntingan ≤10 menit, biaya nyata laporan ≤USD 0,75, tiap panggilan <120 detik, dan 0 salah angka tabel (pilih `sonnet` bila keduanya seimbang).
- **Gagal** bila kedua varian ditolak Yasir di Nirmala atau di klinik berikutnya, atau butuh suntingan >20 menit. Jika gagal, jangan menyentuh mesin website dan layani 10 pesanan pertama lewat `laporan-dasar.md` ditambah suntingan sesi lokal.

## 9. Yang sengaja tidak dibangun

Tidak menyentuh `src/app/`, `src/lib/orders/runner.ts`, API pesanan, migrasi atau D1 produksi, `wrangler.jsonc`, `package.json`, dan kartu tinjauan web; tanpa pemeriksa Qwen, tanpa penyunting Opus, tanpa 140 panggilan `recipe-parse`, tanpa sinyal celah ganda, tanpa token `{{...}}`, tanpa pengunci `buildId`, dan tanpa PDF Browser Run.

## 10. Urutan kerja dan titik berhenti

1. **TITIK BERHENTI 0 (izin infrastruktur):** Minta izin Yasir membuat bucket privat `nuave-poc-klinik-privat` dan token R2 terbatasnya.
2. **Tahap 1 (USD 0):** Bangun `scripts/poc-klinik/`, validasi kunci env termasuk `NUAVE_ANTHROPIC_WORKSPACE_ID`, konversi ketiga ekspor dan acuan 8 Desember dari sesi lama ke R2 lewat `prepare.ts`, pastikan `git status` bersih dari data klinik.
3. **Tahap 2 (USD 0):** Jalankan `npm run check`, `poc.spec.ts`, serta gladi `--kering` pada ketiga klinik asli (memastikan puncak cadangan muat di USD 0,80 dan USD 0,40 serta menghasilkan ketiga `laporan-dasar.md`).
4. **TITIK BERHENTI 1 (izin ≤USD 1,20):** Tunjukkan hasil gladi kering ketiga klinik ke Yasir; minta izin menjalankan Gerbang A (Nirmala saja, 2 varian) dan lakukan penilaian buta Nirmala.
5. **TITIK BERHENTI 2 (izin ≤USD 1,20):** Bila minimal satu varian lulus di Nirmala, minta izin Gerbang B (Orange, 2 varian) dan lakukan penilaian buta Orange.
6. **TITIK BERHENTI 3 (izin di dalam sisa plafon USD 3,00):** Buka `blind-map.json`, minta izin menjalankan 1 varian pemenang pada `NV-ZQB3UF`, lalu tetapkan putusan Bagian 8.

## 11. Risiko dan pertanyaan terbuka

- **Risiko:** Satu panggilan GLM untuk ±2.200 kata dapat meringkas bagian tindakan terlalu cepat; bila tampak pada Gerbang A, pecah hanya langkah GLM menjadi 2 panggilan (tambahan biaya USD 0,02) sebelum lanjut ke Gerbang B.
- **Pertanyaan terbuka untuk sesi lama saat Tahap 1:** Berapa ID 32-hex lengkap pesanan `NV-ZQB3UF` (`39592ec6…`), dan apakah semua berkas ekspornya utuh tanpa baris `{"cut":true}`?
