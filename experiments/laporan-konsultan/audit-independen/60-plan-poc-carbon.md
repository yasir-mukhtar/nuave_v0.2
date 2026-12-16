Saya sudah memeriksa ID pesanan lengkap, aturan `.gitignore`, serta graf impor transitif di `src/lib/clinic-report/` dan menemukan batas tegas antara modul murni dan modul yang menarik `@opennextjs/cloudflare`. Selanjutnya saya memeriksa fungsi spesifik di modul murni tersebut sebelum menulis rencana PoC.
Semua modul murni, tanda tangan fungsi, variabel lingkungan, dan batas memori sudah terverifikasi di repo. Berikut rencana *proof of concept* lokal yang berdiri sendiri untuk ditinjau Neon dan dibangun oleh agen pembangun.
## 1. Tujuan dan pertanyaan tunggal PoC

Membuktikan di Node.js lokal (tanpa menyentuh kode website) satu jalur pembuatan laporan klinik yang tahan gangguan, muat di memori kecil, dan hemat biaya. Satu pertanyaan yang dijawab adalah apakah rantai **3 panggilan** di atas `case-pack` ringkas (`Opus ke Opus ke GLM` atau `Sonnet ke Sonnet ke GLM`) mampu menghasilkan laporan ±2.200 kata yang dinilai Yasir layak jual Rp249.000 pada tiga klinik dengan biaya laporan ≤USD 0,75, waktu sunting ≤10 menit, dan nol salah angka tabel.

## 2. Bahan masuk

Seluruh data mentah dan keluaran PoC wajib berada di dalam `.clinic-fixtures/` yang sudah dikecualikan Git ([.gitignore](.gitignore#L60)):
- **Tiga ekspor pesanan D1** (disalin dari container sesi lama, format keluaran [export.sh](scripts/clinic-replay/export.sh) berisi `order.json`, `questions.json`, `ask-chatgpt.json`, `ask-google.json`, `page.json`, `site-map.json`, `profiles.json`, `brands.json`, `name-forms.json`, `recipe-pages.json`, `recipe-page.json`):
  1. Nirmala Dental (`NV-AXCNEZ`), folder `.clinic-fixtures/70bd8f53feca367a204fbf4fa5c35ef9/`.
  2. Orange Dental House (2 Desember), folder `.clinic-fixtures/849d94f1f2c5860f402aeaaf3abad841/` (catatan penting, ekspor Orange tidak punya `name-forms.json` dan `intake.answers` kosong, sehingga kode wajib jatuh aman ke pola `brands.own` seperti di [fact-book.spec.ts](scripts/clinic-replay/fact-book.spec.ts#L69)).
  3. Klinik validasi (`NV-ZQB3UF`, 100 halaman, 22,5 juta karakter HTML), folder `.clinic-fixtures/39592ec6…/` (32 karakter hex lengkap dari sesi lama).
- **Naskah pembanding Nirmala 8 Desember** (yang dinilai Yasir 75 sampai 80%), disalin dari sesi lama ke `.clinic-fixtures/70bd8f53feca367a204fbf4fa5c35ef9/acuan-8-des/laporan.md` beserta `ringkasan.md`.
- **Pembanding di repo** untuk pemeriksaan silang, yaitu [laporan.md](experiments/laporan-konsultan/m5-nirmala-selesai/hasil/laporan.md) (Nirmala M5) dan [orange.md](experiments/laporan-konsultan/e5-orange/orange.md) (Orange E5).

## 3. Yang dibangun dan modul murni yang dipakai ulang

Dibangun di `scripts/poc-klinik/` dengan batas total **≤550 baris kode non-tes** (plus satu berkas tes ≤240 baris):
- `scripts/poc-klinik/case-pack.ts` (≤160 baris), membaca berkas ekspor (`page.json` dibaca bertahap lewat `fs.createReadStream` per elemen `results` dan dipindai dengan `halamanSitus`, bukan `JSON.parse(readFileSync)` utuh; menolak baris `{"cut":true}`), lalu menulis `case-pack.json`, `evidence-store.json`, `laporan-dasar.md`, dan `lampiran.md`.
- `scripts/poc-klinik/prompts.ts` (≤130 baris), menyusun prompt tiga langkah serta menyelaraskan `GOLD_EXAMPLE` dengan `WRITING_RULES`.
- `scripts/poc-klinik/models.ts` (≤120 baris), klien HTTP streaming untuk Anthropic (`NUAVE_ANTHROPIC_API_KEY`, header `anthropic-workspace-id` dari `NUAVE_ANTHROPIC_WORKSPACE_ID`) dan Cheaper Inference (`CHEAPERINFERENCE_API_KEY`), lengkap dengan antarmuka tiruan untuk tes.
- `scripts/poc-klinik/runner.ts` (≤140 baris), orkestrator checkpoint berkas, buku belanja `ledger-global.json`, perakit tabel kode dan kotak cara kerja, pemanggil `cekFakta`, serta pengacak label buta.
- `scripts/poc-klinik/cli.mjs` (≤60 baris), pembungkus Node 22 yang mem-bundle `runner.ts` memakai `esbuild` dan menjalankannya dengan `--max-old-space-size=64` (bawaan `--kering`; mode nyata wajib `--bayar --batas-usd <angka>`).
- `scripts/poc-klinik/poc.spec.ts` (≤240 baris), tes offline gratis untuk tiga uji kegagalan.

**Modul `src/lib/` yang boleh diimpor** (sudah diperiksa graf impor transitifnya, nol dependensi eksternal, nol `@opennextjs/cloudflare`, nol `next/server`):
- [intake.ts](src/lib/clinic-report/intake.ts) (`parseClinicIntake`, `intakeAnswersText`), [answer-text.ts](src/lib/clinic-report/answer-text.ts) (`answerText`, `pageText`, `hostOf`), [halaman.ts](src/lib/clinic-report/emas/halaman.ts) (`halamanSitus`), [fact-book.ts](src/lib/clinic-report/fact-book.ts) (`buildFactBook`, `lookupFact`, `COUNTING_RULE`), [evidence-table.ts](src/lib/clinic-report/evidence-table.ts) (`buildSearchIndex`, `cari`, `shortUrl`), [recipe-evidence.ts](src/lib/clinic-report/recipe-evidence.ts) (`QUESTION_ORDER`, `cleanText`, `pageFailed`), [numbers.ts](src/lib/clinic-report/numbers.ts) (`readNumbers`), [jam-buka.ts](src/lib/clinic-report/jam-buka.ts) (`bacaJam`, `jamText`), [cek-fakta.ts](src/lib/clinic-report/cek-fakta.ts) (`cekFakta`, `perluDilihat`), [recipe-texts.ts](src/lib/clinic-report/recipe-texts.ts) (`WRITING_RULES`, `GOLD_EXAMPLE`), dan [models.ts](src/lib/audit/models.ts) (`CLAUDE_WRITERS`).
- **Dilarang diimpor:** `fakta-case.ts`, `fakta-berkas.ts`, `fakta-rakit.ts`, `recipe-report.ts`, `providers.ts`, dan `emas/{kasus,bahan,rakit,cek}.ts` karena semuanya menarik `provider-spend.ts` (`@opennextjs/cloudflare`) serta `deployment-gate.ts` (`next/server`).

## 4. Bentuk `case-pack` dan laporan dasar

Setiap pesanan menghasilkan dua berkas data matang di `.clinic-fixtures/poc-hasil/<order_id>/case/` sehingga ekspor mentah 25 MB tidak pernah dibaca lagi:
- **`case-pack.json` (batas keras ≤180 KB):** memuat identitas klinik, `intake`, tanggal tanya, `NameForms`, tabel buku fakta lengkap, sinyal celah terukur kode (halaman layanan tanpa harga `Rp`, selisih jam situs lawan `P-1`, kecocokan harga jawaban AI dengan halaman), serta katalog bukti bernomor (`C-…`, `G-…`, `H-…`, `P-…`) dengan cuplikan ≤300 karakter per bukti. **Yang dibuang:** seluruh HTML mentah, halaman duplikat/artikel blog di luar 25 halaman kunci, dan seluruh catatan `recipe-parse`.
- **`evidence-store.json` (di disk lokal, tidak dikirim utuh ke model):** peta `id -> teks bersih` (dipotong maksimal 8.000 karakter per ID) untuk mengambil bukti terpilih pada Langkah 2 dan pemeriksaan `cekFakta`.
- **`laporan-dasar.md` dan `lampiran.md` (biaya model USD 0):** dibuat langsung dari `case-pack.json`, berisi judul faktual, kotak "Cara kerja audit ini", tabel hasil 18 pertanyaan ChatGPT dan Ringkasan AI Google, tabel merek pesaing, tabel situs dikutip, tabel profil Google, daftar 5 kutipan asli tentang klinik, serta berkas lampiran terpisah.

## 5. Tiga langkah model, penyimpanan, dan rem biaya

Varian `opus` memakai `"claude-opus-5-5"` ($4/$20 per juta token, tulis *cache* 5m $5, baca $0,20) dan varian `sonnet` memakai `"claude-sonnet-5-5"` ($2/$10, tulis *cache* 5m $2,50, baca $0,20), keduanya dengan `thinking: { type: "adaptive" }` dan `output_config: { effort: "medium" }`. Langkah 3 memakai `"glm-5.3-flash"` dengan `reasoning_effort: "low"` ($0,2405/$0,8125).

1. **Langkah 1 (`01-rencana.json`).** Input berupa peran penyelidik + `case-pack.json` berpenanda `cache_control: { type: "ephemeral" }`. Output JSON berisi tesis cerita utama, 4 judul temuan, 3 calon saran, 1 ID tiruan Google (`G-…`), dan `minta_bukti` (≤8 ID). Batas `max_tokens: 4_000`, waktu `90 detik`.
2. **Langkah 2 (`02-temuan.md`).** Input membaca *cache* Langkah 1 ditambah teks utuh ≤8 ID dari `evidence-store.json`. Output lembar temuan padat (~1.200 sampai 1.500 kata) dengan angka dari tabel fakta dan kutipan persis. Batas `max_tokens: 12_000`, waktu `150 detik`.
3. **Langkah 3 (`03-draf.md`).** Input berupa `WRITING_RULES`, `02-temuan.md`, dan contoh emas bersih. Output naskah laporan ±2.200 kata dengan penanda `[[tabel:pertanyaan]]`, `[[tabel:merek]]`, `[[tabel:situs]]`, `[[tabel:profil]]`. Batas `max_tokens: 12_000`, waktu `150 detik`. Kode lalu merakit `laporan-akhir.md` dan `perlu-dilihat.md`.

**Penyimpanan dan pemulihan:** Setiap langkah disimpan ke disk segera setelah `stop_reason` sah (`end_turn` atau `stop`). Jalan ulang membaca berkas langkah yang sudah ada tanpa memanggil API lagi, tidak peduli jika kode langkah sesudahnya diubah.
**Rem biaya (`ledger-global.json`):** Sebelum mengirim panggilan, kode menghitung cadangan terburuk pada `1,5 karakter/token` ditambah penuh `max_tokens`. Jika `totalTerpakai + cadangan` melewati plafon jalan atau plafon global **USD 3,00**, panggilan dibatalkan sebelum dikirim. Panggilan yang putus sesudah terkirim tanpa data `usage` tetap membukukan cadangan terburuknya dan tidak diulang otomatis tanpa `--ulang-langkah`.

## 6. Uji kegagalan gratis

Dijalankan dengan `npx vitest run --config vitest.live-provider.config.ts scripts/poc-klinik/poc.spec.ts` (tanpa jaringan, USD 0):
1. **Uji memori situs besar:** bangkitkan `page.json` sintetis 64 halaman × 400.000 karakter (25,6 juta karakter HTML), jalankan pembuat `case-pack` di subproses `node --max-old-space-size=48`. Lulus bila kode keluar `0`, `case-pack.json` ≤180 KB, dan `laporan-dasar.md` lengkap.
2. **Uji putus tengah jalan dan lanjut lintas-perubahan:** simulasikan HTTP 529/timeout pada Langkah 2, pastikan hanya 1 ulangan terjadi dan `laporan-dasar.md` tetap utuh; lalu ubah teks prompt Langkah 3 dan jalankan ulang, pastikan Langkah 1 hanya dipanggil 1 kali total.
3. **Uji terpotong, rem anggaran, dan kemurnian modul:** simulasikan GLM `finish_reason: "length"` (wajib ditolak dan turun ke `02-temuan.md` + tabel kode), simulasikan sisa saldo di bawah cadangan (wajib batal dengan 0 panggilan HTTP), serta pindai impor `scripts/poc-klinik/*.ts` (wajib 0 rujukan ke `@opennextjs/cloudflare` atau `next/server`).

## 7. Uji berbayar dan penilaian buta

Hanya dijalankan sesudah Bagian 6 hijau dan Yasir memberi izin tertulis:
- **Urutan dan plafon (total keras ≤USD 3,00):** (a) Nirmala `opus` (plafon USD 0,85) dan `sonnet` (plafon USD 0,45); (b) Orange `opus` (USD 0,85) dan `sonnet` (USD 0,45). Setelah Yasir memilih pemenang, jalankan **1 kali** varian pemenang pada `NV-ZQB3UF` (plafon USD 0,85; plafon per panggilan ≤USD 0,45).
- **Penamaan buta:** Skrip menyalin hasil Nirmala (`opus`, `sonnet`, dan acuan Nirmala 8 Desember yang diseragamkan kepalanya) serta Orange (`opus`, `sonnet`) ke folder `tinjau-buta/` dengan kode acak (`Naskah-A`, `Naskah-B`, `Naskah-C`). Kunci pemetaan disimpan terpisah di `blind-map.json` dan baru dibuka sesudah penilaian Yasir tercatat.
- **Lembar penilaian Yasir (per naskah):** (1) Layak kirim ke pembeli Rp249.000? (`Ya` / `Ya dengan sunting kecil` / `Tidak`); (2) Apa pekerjaan pertama klinik ini dan alasannya?; (3) Sunting langsung kalimat yang mengganjal sambil mencatat menit sunting.
- **Ukuran objektif:** jumlah tanda salah di `cekFakta`, kecocokan 15 angka/kutipan acak ke `evidence-store.json`, detik tiap panggilan, biaya nyata `usage` USD, dan menit sunting Yasir.

## 8. Kriteria lulus atau gagal untuk lanjut ke website

- **Lulus ke tahap integrasi website** bila seluruh 3 uji kegagalan hijau, minimal satu varian mendapat putusan layak jual dari Yasir pada Nirmala, Orange, dan `NV-ZQB3UF` dengan waktu sunting ≤10 menit, biaya laporan ≤USD 0,75, tiap panggilan <120 detik, dan 0 salah angka di tabel. Jika `sonnet` dan `opus` sama-sama lulus, pilih `sonnet`.
- **Gagal** bila kedua varian ditolak Yasir atau butuh suntingan >20 menit per laporan. Tindakan bila gagal adalah tidak menyentuh mesin website sama sekali dan melayani 10 pesanan pertama lewat draf dasar kode ditambah suntingan sesi lokal.

## 9. Yang sengaja tidak dibangun

Tidak menyentuh `src/app/`, `src/lib/orders/runner.ts`, API pesanan, migrasi atau D1 produksi, dan kartu tinjauan web; tidak membangun pemeriksa Qwen, penyunting Opus, 140 panggilan `recipe-parse`, token rujukan `{{...}}`, pengunci `buildId`, maupun pencetak PDF Cloudflare Browser Run.

## 10. Urutan kerja dan titik berhenti

1. **Tahap 1 (USD 0):** Salin tiga ekspor pesanan dan naskah Nirmala 8 Desember dari container sesi lama ke `.clinic-fixtures/`, pastikan `git status` bersih dan tidak ada data mentah terlacak.
2. **Tahap 2 (USD 0):** Bangun `scripts/poc-klinik/`, jalankan `npm run check` dan ketiga uji kegagalan di `poc.spec.ts`, serta hasilkan `laporan-dasar.md` untuk ketiga klinik.
3. **TITIK BERHENTI 1:** Laporkan bukti kelulusan Tahap 2 dan ukuran `case-pack.json` ketiga klinik kepada Yasir; minta izin pengeluaran maksimal USD 2,20 untuk 4 laporan adu varian (Nirmala dan Orange).
4. **Tahap 3 (≤USD 2,20):** Jalankan kedua varian, siapkan folder `tinjau-buta/`, terima penilaian buta Yasir, lalu buka `blind-map.json`.
5. **TITIK BERHENTI 2:** Jika ada pemenang, minta izin ≤USD 0,80 untuk 1 jalan validasi pada `NV-ZQB3UF`, lalu ambil keputusan akhir bagian 8.

## 11. Risiko dan pertanyaan terbuka

- **Risiko:** Satu panggilan GLM untuk ±2.200 kata bisa meringkas bagian tindakan terlalu cepat; jika terlihat pada Tahap 3, pecah hanya langkah GLM menjadi 2 panggilan berurutan (tambahan biaya USD 0,02, tetap dalam arsitektur yang sama).
- **Pertanyaan terbuka untuk sesi lama saat Tahap 1:** Berapa ID 32-hex lengkap pesanan `NV-ZQB3UF` (`39592ec6…`), dan apakah berkas `name-forms.json` sudah ada di ekspornya?
