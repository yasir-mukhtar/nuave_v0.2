Menunggu hasil tes offline `poc.spec.ts` selesai.
Tes offline `poc.spec.ts` (7/7), gladi perakitan HTML (lulus 0 pelanggaran dan tolak 33 pelanggaran), serta gladi biaya Opus 2-langkah sudah tuntas; sedang menunggu `npm run check` selesai sebelum menulis laporan akhir.
Tiga warning lint di `guard.ts` dan `poc.spec.ts` sudah dibersihkan dan `poc.spec.ts` kembali lulus 7/7; sedang menunggu `npm run check` final selesai sebelum menyampaikan laporan penutup.
### 1. Berkas diubah, ditambah, dan dipertahankan (baris sebelum → sesudah)

| Berkas | Sebelum | Sesudah | Perubahan |
|---|---:|---:|---|
| [models.ts](scripts/poc-klinik/models.ts) | 482 | 310 | Hapus jalur GLM (`callGlm`, tarif Cheaper Inference) dan Sonnet; sisakan Opus saja (-172 baris) |
| [prepare.ts](scripts/poc-klinik/prepare.ts) | 281 | 280 | Hapus syarat `CHEAPERINFERENCE_API_KEY` dari `checkPrereqs` |
| [case-pack.ts](scripts/poc-klinik/case-pack.ts) | 662 | 1.195 | Cuplikan baris nama/tarif/rekomendasi (`smartAnswerExcerpt`), penanda mekanis baris tabel tarif (`classifyOwnMention`), jam buka + deskripsi profil Google utuh, `siteMapPaths`, `sharedPrices`, buang navigasi berulang lintas halaman, sambungan `pages-clean.ndjson` untuk klinik tanpa `recipe-pages` |
| [prompts.ts](scripts/poc-klinik/prompts.ts) | 361 | 569 | Hapus `GOLD_EXAMPLE` & aturan lama; ganti pedoman gaya Yasir netral (3 pasang contoh kalimat netral, tanpa tempel contoh emas v2), skema JSON terkunci 6 blok kartu modular, kuota **12 bukti** + jendela potong cerdas 8.000 kar (`sliceEvidenceForStep2`), prompt koreksi kartu |
| [guard.ts](scripts/poc-klinik/guard.ts) | 0 | 775 | *(Baru)* Pengaman tanpa editor: pencocokan kutipan harfiah ber-ID, `<mark>` wajib pada angka contoh kotak siap pakai, validasi angka grafik & Rupiah + `cekFakta`, saringan otomatis gaya bahasa Yasir, patch perbaikan |
| [assemble.ts](scripts/poc-klinik/assemble.ts) | 259 | 975 | Ganti perakit Markdown lama dengan perakit HTML mandiri bergaya contoh emas v2 (CSS responsif + `@media print`, 6 blok kartu modular, proporsi `%` grafik batang & ubin angka dari kode, tanggal cek ulang +42 hari, catatan peringatan `<mark>` otomatis, mode buang kartu gagal, laporan dasar HTML) |
| [runner.ts](scripts/poc-klinik/runner.ts) | 717 | 743 | Ganti rantai 3 langkah + GLM/Sonnet menjadi 2 langkah Opus (`01-rencana` → `02-kartu`) + maks 1 koreksi kecil (`02b-perbaikan`) lalu buang kartu yang tetap gagal |
| [cli-entry.ts](scripts/poc-klinik/cli-entry.ts) | 178 | 252 | Tambah `gladi-rakit` dan `--lokal`; tolak `--varian sonnet` |
| [cli.mjs](scripts/poc-klinik/cli.mjs) | 22 | 23 | Arahkan direktori kerja ke root repo agar CLI jalan dari mana saja |
| [poc.spec.ts](scripts/poc-klinik/poc.spec.ts) | 955 | 1.109 | Diperbarui penuh untuk v2 (100% data tiruan, `fetch` diblokir, cek nol GLM/Sonnet/Cloudflare/Next) |
| [blind.ts](scripts/poc-klinik/blind.ts) | 97 | 97 | Dipertahankan sesuai arahan untuk penilaian buta bila diperlukan |
| [r2.ts](scripts/poc-klinik/r2.ts) | 408 | 408 | Tidak diubah |
| **Total** | **4.422** | **6.736** | Jalur GLM, Sonnet, dan perakit/prompt lama sudah dihapus; tambahan baris berasal dari CSS mandiri v2, 6 blok kartu modular, dan pengaman tanpa editor di `guard.ts` |

*(Tidak ada berkas dihapus; audit regex pada seluruh `scripts/poc-klinik/` memastikan **0** nama/harga/kutipan klinik nyata masuk ke repo. Tidak menyentuh `src/app`, `src/lib/orders/runner.ts`, migrasi, `wrangler.jsonc`, `package.json`, atau `package-lock.json`.)*

---

### 2. Bukti gratis bahan keempat temuan kunci kini tampak (tanpa menyalin isi klinik)

Diverifikasi secara lokal (`case-pack --lokal`, USD 0, tanpa mengubah R2) pada ketiga klinik uji:

- **Klinik acuan (`70bd8f53…`, `case-pack.json` 69.231 byte, turun dari 88.626 byte):**
  1. **Temuan kunci 1 (jebakan skor tabel tarif & perbandingan layanan):** 10 dari 10 jawaban pada pertanyaan biaya layanan utama kini memuat baris tarif klinik sendiri di `excerpt`, 5 dari 5 jawaban ChatGPT memuat baris tarif pesaing pembanding, penandaan mekanis `tabel_tarif` aktif (`unnamedOwnTableOnlyCount: 8` dari `unnamedOwnTotal: 21`), dan 4 dari 4 kemunculan pada pertanyaan perbandingan dua layanan menampilkan konteks layanan yang sebenarnya disebut.
  2. **Temuan kunci 2 (sumber tarif artikel lama + sandingan rumah sakit):** `sharedPrices` langsung menautkan tarif di jawaban AI ke ID halaman artikel berita (`H-11`, 14 pasangan `sharedPrices`); pemotong cerdas `sliceEvidenceForStep2` meringkas `H-11` dari 15.282 karakter menjadi **7.057 karakter** (di bawah batas 8.000) dengan **seluruh 5 penanda utuh** (`hasDate2023: true`, `hasArea: true`, `hasOwn: true`, tarif klinik `true`, tarif pembanding `true`); dan cuplikan rangkuman AI Google di katalog memuat tarif rumah sakit pembanding (`true`).
  3. **Temuan kunci 3 (jam buka & deskripsi profil Google milik klinik sendiri):** `profiles` untuk profil klinik sendiri memuat **7 hari jadwal buka lengkap** (`hours_count: 7`) dan **deskripsi utuh** (727 karakter), sehingga perbedaan jadwal dan ketiadaan kata kunci layanan utama langsung terlihat sejak Langkah 1.
  4. **Temuan kunci 4 (peta alamat blog/dokter, halaman pesaing cicilan, & kuota 12 bukti):** `siteMapPaths` memuat **74 alamat situs** (termasuk 19 alamat terkait layanan/blog), dua halaman yang memuat selisih pengalaman dokter serta halaman pesaing cicilan/keterangan medis tersedia di `evidenceStore` (`crawledPagesAttached: 6`), dan kuota Langkah 2 naik dari 6 → **12 bukti** (`MAX_EVIDENCE_IDS = 12`).
- **Klinik uji kedua (`849d94f1…`, tanpa `recipe-pages`):** `recipePagesTotal: 0` kini otomatis menyambungkan **18 halaman** dari `pages-clean.ndjson` (`crawledPagesAttached: 18`), `siteMapPaths: 100`, `sharedPrices: 11`, `unnamedOwnTotal: 23`, `casePackBytes: 64.132` byte.
- **Klinik uji ketiga (`39592ec6…`):** `crawledPagesAttached: 6`, `siteMapPaths: 100`, `sharedPrices: 7`, `casePackBytes: 59.589` byte.

---

### 3. Hasil pemeriksaan gratis, gladi perakitan, dan gladi biaya

- **`npm run check`:** **LULUS** (`typecheck`, `eslint .` dengan **0 error & 0 warning** di `scripts/poc-klinik/`, `format:check`, `check:typography`).
- **`poc.spec.ts`:** **7/7 LULUS, 0 gagal** (`1,27 detik`, offline, `fetch` diblokir).
- **Gladi perakitan — JSON kartu contoh (LULUS):**
  - Jalur lokal HTML: [<gladi>.html](.clinic-fixtures/poc-cache/gladi-v2/<gladi>.html) (40.621 byte, **8 kartu**, **2.307 kata** teks terlihat, 9 tag `<mark>`, 2 kotak catatan peringatan kuning otomatis, tanggal cek ulang `16 Januari 2027` dihitung kode +42 hari, `@media print` aktif, 0 em-dash).
  - Hasil pengaman: **`ok: true`**, `violationCount: 0`, `cekFaktaTanda: 0`, `droppedCardIds: []`.
- **Gladi perakitan — JSON sengaja salah (DITOLAK):**
  - Hasil pengaman ketat: **`ok: false`** (exit 1, tidak menghasilkan HTML), **`violationCount: 33`** (termasuk `cekFaktaTanda: 3`) pada 5 kartu — menangkap seluruh kategori pengaman (`kutipan-tidak-harfiah`, `angka-contoh-tanpa-mark`, `angka-grafik-tidak-bersumber`, `angka-rupiah-tidak-bersumber`, `cek-fakta`, `gaya-em-dash`, `gaya-titik-dua`, `gaya-jembatan`, `gaya-kamus-istilah`, `kode-pertanyaan-tidak-valid`).
  - Perilaku buang kartu gagal sesudah 1 perbaikan terverifikasi di `poc.spec.ts` (`droppedCardIds: ["temuan:1"]`, kartu tersisa dinomori ulang rapi).
- **Gladi `--kering` biaya klinik acuan (2 langkah Opus, `claude-opus-5-5`, 0 panggilan AI, ledger R2 tidak disentuh):**

| Ukuran biaya (klinik acuan, `case-pack.json` 69,2 KB) | Nilai |
|---|---:|
| Langkah 1 (`01-rencana`, maks 4.000 tok) — perkiraan nyata / cadangan | **$0,2224** / $0,3272 |
| Langkah 2 hangat (`02-kartu`, baca cache + maks 12 bukti, maks 12.000 tok) — perkiraan nyata / cadangan | **$0,2682** / $0,3791 |
| **Perkiraan biaya nyata total (hangat, 2 langkah)** | **$0,4906** *(target $0,50–$0,60)* |
| **Puncak cadangan hangat di ledger (`S1 nyata + S2 cadangan`)** | **$0,6015** *(target $0,50–$0,60)* |
| Jumlah cadangan terburuk serempak (`S1 cadangan + S2 cadangan`) | $0,7063 ≤ plafon default $0,75 (`fitsWarmLimit: true`) |
| Cadangan Langkah 2 dingin (bila jeda >5 menit) | $0,5651 |

---

### 4. Hal yang belum beres / catatan sebelum Titik Berhenti 1

- Berkas `case-pack.json`, `evidence-store.json`, dan `cek-kasus.json` v2 yang baru baru tersimpan di cache lokal `.clinic-fixtures/poc-cache/cases/` (belum diunggah ke R2 karena sesi ini tanpa penulisan R2). Saat Titik Berhenti 1 diizinkan nanti, jalankan `case-pack <orderId>` (tanpa `--lokal`) dulu agar versi v2 ikut tersinkron ke R2 sebelum `--bayar`.
- Tiga berkas yang diedit setelah commit WIP terakhir Opus masih menunggu commit oleh Opus (`git status --short`: `M scripts/poc-klinik/case-pack.ts`, `M scripts/poc-klinik/guard.ts`, `M scripts/poc-klinik/poc.spec.ts`).

STATUS TAHAP 1: SELESAI — paket bahan v2 terbukti memuat bahan keempat temuan kunci klinik acuan dan menyambungkan `pages-clean.ndjson` untuk klinik tanpa `recipe-pages`, perakit HTML standar v2 + pengaman tanpa editor lolos gladi lulus (0 pelanggaran, 2.307 kata, 8 kartu) dan menolak gladi salah (33 pelanggaran), `poc.spec.ts` (7/7) serta `npm run check` hijau (0 warning di `scripts/poc-klinik/`), dan gladi biaya Opus 2-langkah klinik acuan berada di USD 0,49 nyata / USD 0,60 puncak cadangan hangat.
