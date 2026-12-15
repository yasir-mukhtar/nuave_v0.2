### 1. Vonis

**Perlu perbaikan besar** sebelum boleh dibangun atau mengeluarkan saldo API. Fondasi daftar modul murninya sudah benar, tetapi ada tiga cacat rancangan yang akan langsung memacetkan PoC atau mengulang pemborosan biaya yang ditakuti Yasir: (1) rem biaya dan plafonnya saling bertabrakan sehingga bisa memblokir pesanan di tengah jalan, (2) penyimpanan di `.clinic-fixtures/` rawan hilang saat container dihapus, dan (3) kontrak input `cekFakta` tidak cocok dengan `case-pack.json` + `evidence-store.json`.

---

### 2. Masalah yang ditemukan (urut dari paling berat)

1. **Hitungan rem biaya dan plafon saling mematikan serta bertentangan antarbagian.**
   - *Bukti:* [60-plan-poc-carbon.md](experiments/laporan-konsultan/audit-independen/60-plan-poc-carbon.md#L40-L47), [baris 59](experiments/laporan-konsultan/audit-independen/60-plan-poc-carbon.md#L59), [baris 77–79](experiments/laporan-konsultan/audit-independen/60-plan-poc-carbon.md#L77-L79), tarif di [models.ts](src/lib/audit/models.ts#L153-L165).
   - *Apa:* Dengan rumus cadangan Carbon sendiri (`1,5 karakter/token` + penuh `max_tokens`), pada `case-pack` 120–180 KB, Langkah 1 Opus (`max_tokens: 4_000`, tulis cache 5m `$5/M`) butuh cadangan **USD 0,49–0,69**. Ini langsung ditolak oleh plafon per panggilan `≤USD 0,45` di baris 59. Pada `case-pack` 180 KB, setelah Langkah 1 Opus lunas (~USD 0,50), cadangan Langkah 2 hangat (~USD 0,45) mendorong total tertahan ke **USD 0,94 > plafon USD 0,85** (jika cache 5 menit dingin: **USD 1,53**!). Hal sama terjadi pada Sonnet 180 KB (**USD 0,48 > USD 0,45**). Selain itu, total plafon Bagian 7 (`0,85 + 0,45 + 0,85 + 0,45 + 0,85 = USD 3,45`) melewati plafon global USD 3,00 dan tidak cocok dengan Bagian 10 (`USD 2,20 + USD 0,80`).
   - *Akibat:* Langkah 1 sudah memakan uang nyata, lalu Langkah 2 diblokir rem biaya sendiri — mengulang persis roda hamster lama.
   - *Perbaikan:* Kecilkan batas keras `case-pack.json` ke ≤120 KB, batasi bukti Langkah 2 ke 6×5.000 karakter dan `max_tokens: 8_000`, hapus plafon `≤USD 0,45` per panggilan, dan samakan seluruh angka plafon Bagian 7 dan 10 agar puncak cadangan muat 100%.

2. **Penyimpanan di `.clinic-fixtures/` tidak tahan lama jika container dihapus.**
   - *Bukti:* [60-plan-poc-carbon.md](experiments/laporan-konsultan/audit-independen/60-plan-poc-carbon.md#L9), [baris 33](experiments/laporan-konsultan/audit-independen/60-plan-poc-carbon.md#L33), [baris 47](experiments/laporan-konsultan/audit-independen/60-plan-poc-carbon.md#L47), [.gitignore](.gitignore#L60), dan kejadian nyata di [20-jawaban-agen-pekerja.md](experiments/laporan-konsultan/audit-independen/20-jawaban-agen-pekerja.md#L14).
   - *Apa:* Seluruh checkpoint berbayar, `blind-map.json`, dan rem biaya `ledger-global.json` disimpan di folder kerja yang diabaikan Git.
   - *Akibat:* Jika container/worktree dihapus, hasil berbayar hilang dan `ledger-global.json` tereset ke USD 0 sehingga rem global USD 3,00 jebol diam-diam.
   - *Perbaikan:* Wajibkan env `NUAVE_POC_DIR` yang menunjuk ke direktori persisten di mesin host (di luar container sementara); tolak `--bayar` bila tidak disetel.

3. **Kontrak input `cekFakta` tidak cocok dengan `case-pack.json` dan `evidence-store.json`.**
   - *Bukti:* [60-plan-poc-carbon.md](experiments/laporan-konsultan/audit-independen/60-plan-poc-carbon.md#L33-L35) vs [cek-fakta.ts](src/lib/clinic-report/cek-fakta.ts#L55-L72) dan [cek.ts](src/lib/clinic-report/emas/cek.ts#L21-L36).
   - *Apa:* `evidence-store.json` hanya peta `id -> teks` (dipotong 8.000 karakter), padahal `cekFakta` menuntut `KasusCek` lengkap (`FactBook`, `SearchIndex` dengan `sitePages` dan teks gambar, `profiles`, `questions`, `brands`, `own`, `jawaban` mentah, `alamatLain`).
   - *Akibat:* Gagal kompilasi TypeScript atau banjir alarm palsu karena teks terpotong dan `SearchIndex` hilang.
   - *Perbaikan:* Simpan satu berkas terpisah `cek-kasus.json` (berisi `KasusCek` tanpa HTML mentah dan tanpa pemotongan 8.000 karakter) khusus untuk `cekFakta`.

4. **Parser streaming JSON manual untuk `page.json` rawan bug dan batas ≤160 baris mustahil realistis.**
   - *Bukti:* [60-plan-poc-carbon.md](experiments/laporan-konsultan/audit-independen/60-plan-poc-carbon.md#L20), [export.sh](scripts/clinic-replay/export.sh#L22-L24), [package.json](package.json#L40-L80) (tanpa library streaming JSON).
   - *Apa:* Menulis parser streaming JSON manual dari `fs.createReadStream` untuk format `[{"results":[...]}]` berisi string HTML 400 KB rawan rusak di batas chunk UTF-8/escape `\"`, terlebih dipaksa muat ≤160 baris bersama pembangun `FactBook`, sinyal celah, `laporan-dasar.md`, dan `lampiran.md`.
   - *Perbaikan:* Ubah `page.json` ke NDJSON sekali di skrip konversi kecil (atau pakai pembaca baris NDJSON) dan pisahkan perakit `laporan-dasar.ts`.

5. **Celah uji kegagalan dan tagihan streaming GLM.**
   - *Bukti:* [60-plan-poc-carbon.md](experiments/laporan-konsultan/audit-independen/60-plan-poc-carbon.md#L47-L54), [gerbang.ts](src/lib/clinic-report/emas/gerbang.ts#L20-L21), [providers.ts](src/lib/clinic-report/providers.ts#L750-L768), [vitest.live-provider.config.ts](vitest.live-provider.config.ts#L1-L14).
   - *Apa:* Uji kegagalan belum menguji: (a) jawaban kosong saat `finish_reason: "length"` (pernah terjadi pada GLM 8 Desember), (b) panggilan putus *sesudah* terkirim tanpa `usage` (harus menahan cadangan penuh dan menolak ulang otomatis tanpa `--ulang-langkah`), dan (c) data `{"cut":true}`. Selain itu, `vitest.live-provider.config.ts` tidak memuat `tests/offline-credentials.setup.mjs` (berbeda dari [vitest.config.ts](vitest.config.ts#L17)), sehingga tes bisa memanggil jaringan nyata bila `fetch` tidak diblokir keras; dan streaming Cheaper Inference sering tidak mengirim `usage.cost`.
   - *Perbaikan:* Blokir `globalThis.fetch` di `poc.spec.ts`, tambah tiga uji kegagalan di atas, dan hitung biaya GLM dari `usage` token bila `usage.cost` absen.

---

### 3. Hal yang hilang dari plan tapi wajib ada

1. **Gladi kering biaya dan waktu (`--kering`) pada `case-pack` asli** ketiga klinik sebelum Titik Berhenti 1, untuk membuktikan cadangan terburuk muat di plafon sebelum minta izin uang.
2. **Titik berhenti setelah 1 klinik pertama (Nirmala saja, ~USD 1,20)** sebelum lanjut ke Orange, agar bila kedua varian gagal pada Nirmala, Yasir tidak terlanjur membakar anggaran Orange.
3. **Penanganan JSON rusak / ID bukti tak ada** dari Langkah 1 (1× ulang teknis atau lanjut tanpa bukti tambahan, jangan crash).
4. **Cek prasyarat gratis di Tahap 1:** validasi keberadaan `NUAVE_ANTHROPIC_WORKSPACE_ID` dan pastikan ekspor `NV-ZQB3UF` bebas baris `{"cut":true}`.

---

### 4. Hal yang berlebihan dan sebaiknya dibuang

1. **Menulis ulang logika "sinyal celah terukur" (`harga-halaman`, `selisih-jam`) di `case-pack.ts`** ([baris 34](experiments/laporan-konsultan/audit-independen/60-plan-poc-carbon.md#L34)). Itu menggandakan [fakta-berkas.ts](src/lib/clinic-report/fakta-berkas.ts) (823 baris); untuk PoC, kirim saja tabel buku fakta + katalog bukti + profil Google dan biarkan Opus/Sonnet menemukannya.
2. **Batas kaku jumlah baris (`≤550`/`≤160` baris) dan pembungkus `esbuild` (`cli.mjs`).** Node 22 atau Vitest cukup untuk menjalankan skrip lokal tanpa lapisan bundler ekstra.
3. **Mekanisme pengacakan `blind-map.json` + penyeragaman kepala otomatis di dalam `runner.ts`.** Untuk 3–5 berkas, cukup skrip terpisah 15 baris agar `runner.ts` tetap sangat sederhana.

---

### 5. Klaim yang sudah dicek dan memang benar

- **11 modul "murni" (baris 28):** Benar. Graf impor transitifnya berisi tepat 16 berkas lokal dengan 0 dependensi eksternal, 0 `@opennextjs/cloudflare`, dan 0 `next/server`; semua 23 simbol yang disebut benar-benar diekspor.
- **Pelarangan `fakta-berkas.ts` (baris 29):** Benar, impor transitifnya memang menarik `provider-spend.ts` (`@opennextjs/cloudflare`) dan `deployment-gate.ts` (`next/server`).
- **Tarif model dan *prompt cache* (baris 40):** Benar, cocok dengan [models.ts](src/lib/audit/models.ts#L153-L165), [anthropic-report.ts](src/lib/audit/anthropic-report.ts#L177-L191), dan [call-table.ts](src/lib/clinic-report/call-table.ts#L19).
- **Konfigurasi tes dan ID pesanan:** `vitest.live-provider.config.ts` memang mencakup `scripts/**/*.spec.ts`, ID Nirmala dan Orange cocok dengan [emas-ekspor.ts](scripts/clinic-replay/emas-ekspor.ts#L28-L29), dan `.clinic-fixtures/` ada di `.gitignore:60`.
