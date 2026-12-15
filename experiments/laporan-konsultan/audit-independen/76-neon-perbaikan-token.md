Perubahan konstanta di [runner.ts](scripts/poc-klinik/runner.ts) selesai, tes `poc.spec.ts` (9/9) dan gladi `--kering` Nirmala (`opus` dan `sonnet`) lulus; sedang menunggu `npm run check` tuntas sebelum menulis laporan akhir.
### 1. Perubahan yang dibuat

Hanya satu berkas diubah: [runner.ts](scripts/poc-klinik/runner.ts#L43-L58) (+9/-7 baris). Tidak ada berkas lain yang disentuh (`git status --short`: `M scripts/poc-klinik/runner.ts`).

| Konstanta | Nilai lama | Nilai baru | Alasan berbasis angka |
|---|---:|---:|---|
| `STEP1_MAX_TOKENS` | `6_000` | `6_000` *(tetap)* | Teruji nyata pada Nirmala `sonnet` (selesai 7,65 detik, USD 0,1266; output ~640 token, ~11% dari 6.000). `STEP1_TIMEOUT_MS` tetap `90_000`. |
| `STEP2_MAX_TOKENS` | `8_000` | `18_000` | Pada Nirmala `sonnet`, dua percobaan terpotong di 8.000 token pada 11.107 dan 10.338 karakter (rasio 0,72–0,77 token/karakter termasuk *adaptive thinking*). Untuk lembar temuan lengkap 12.000–15.000 karakter: rasio Sonnet butuh ~9.000–11.500 token, sedangkan rasio terpesimis Opus di [biaya.ts](src/lib/clinic-report/emas/biaya.ts#L80-L82) (`3.000 + karakter × 1,07`) untuk 14.000 karakter butuh **17.980 token**. Jatah 18.000 aman untuk keduanya dan tidak menaikkan biaya aktual (hanya menaikkan cadangan rem). |
| `STEP2_TIMEOUT_MS` | `150_000` | `210_000` | Pada kecepatan terukur penyelidik 128 token/detik ([biaya.ts](src/lib/clinic-report/emas/biaya.ts#L71)), 18.000 token + ~15 detik baca dingin butuh ~156 detik; 150 detik lama berisiko putus di tengah *stream*. |
| `STEP3_MAX_TOKENS` | `10_000` | `28_000` | Pada rasio terukur penulis GLM `0,6` token/karakter ([biaya.ts](src/lib/clinic-report/emas/biaya.ts#L85), sudah termasuk *reasoning* `low`), bahkan target ringkas 2.400 kata (~18.000 karakter) butuh 10.800 token (melampaui 10.000), dan panjang [contoh-emas.md](docs/content/report/acuan-bahasa/contoh-emas.md) (**5.111 kata / 37.718 karakter**) butuh **22.631 token**. Menaikkan ke 28.000 hanya menambah cadangan **+USD 0,0146** per jalan (tarif output GLM USD 0,8125/1M token). |
| `STEP3_TIMEOUT_MS` | `150_000` | `300_000` | Pada kecepatan pesimistis GLM 95 token/detik ([biaya.ts](src/lib/clinic-report/emas/biaya.ts#L71)), 28.000 token + baca butuh ~305 detik (~260 detik di kecepatan aktual ~110 token/detik). |
| `DEFAULT_RUN_LIMIT_USD` | `opus: 0.80`, `sonnet: 0.40` | `opus: 0.95`, `sonnet: 0.50` | Menyesuaikan puncak cadangan hangat (`step1 + step2 hangat`) yang naik ke USD 0,8786 (`opus`) dan USD 0,4452 (`sonnet`) agar gladi `--kering` lulus untuk jalan baru normal. |

**Pertimbangan `effort` Claude ([models.ts](scripts/poc-klinik/models.ts#L241)):** tetap `"medium"`, tidak diturunkan ke `"low"`.
- Pada Langkah 1, `medium` hanya memakai ~640 token output (~USD 0,0064 di Sonnet); menurunkan ke `low` nyaris tidak menghemat biaya.
- Pada Langkah 2, Gerbang A membandingkan mutu laporan secara buta terhadap acuan emas 8 Desember (yang juga memakai `medium`). Menurunkan ke `low` memang bisa menghemat ~USD 0,01–0,06, tetapi berisiko melemahkan ketajaman analisis harga dan bukti pelemah dugaan sehingga hasil tinjauan buta menjadi rancu. Penghematan lewat `low` lebih aman diuji terpisah sesudah Gerbang A.

---

### 2. Hasil pemeriksaan gratis (`check`, tes, gladi `--kering`)

- **`npm run check`:** **LULUS** (`typecheck`, `eslint .` dengan 0 error dan 0 warning di `scripts/poc-klinik/`, `format:check`, `check:typography`).
- **`poc.spec.ts`:** **9/9 LULUS, 0 gagal** (`npx vitest run --config vitest.live-provider.config.ts scripts/poc-klinik/poc.spec.ts`, offline, `fetch` diblokir).
- **Gladi `--kering` Nirmala (`<id-pesanan-nirmala>`, `case-pack.json` 88.626 byte, 0 panggilan AI, ledger R2 tidak disentuh):**

| Varian | Cadangan S1 | Cadangan S2 hangat | Cadangan S2 dingin | Cadangan S3 | Puncak hangat | Estimasi puncak dingin | Plafon default | Muat hangat |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| `opus` | $0,4187 | $0,4599 | $0,6852 | $0,0348 | **$0,8786** | $0,9656 | $0,95 | Ya |
| `sonnet` | $0,2094 | $0,2359 | $0,3426 | $0,0348 | **$0,4452** | $0,4828 | $0,50 | Ya |

---

### 3. Perkiraan biaya menyelesaikan Gerbang A vs sisa izin (USD 0,8419)

Sudah terpakai lunas di R2 `ledger/ledger-global.json`: **USD 0,3581** (3 baris `settled`: S1 `sonnet` USD 0,1266 + dua percobaan S2 `sonnet` USD 0,2315). Sisa izin Gerbang A dari USD 1,20: **USD 0,8419** (sisa plafon global USD 3,00: **USD 2,6419**).

Catatan penting: checkpoint `01-rencana.json` `sonnet` di R2 disimpan lebih dari 5 menit lalu, jadi **Langkah 2 `sonnet` pasti memakai cache dingin** (`useCacheControl: false`, tanpa bayar tulis cache 1,25×). Sementara `opus` berjalan baru beruntun dari Langkah 1 → Langkah 2 sehingga **Langkah 2 `opus` hangat** di kondisi normal.

| Bagian yang tersisa | Perkiraan realistis (Opus hangat, Sonnet S2 dingin) | Terburuk cadangan — Opus hangat, Sonnet S2 dingin (1x/langkah) | Terburuk semua dingin (1x/langkah) |
|---|---:|---:|---:|
| `sonnet` sisa: S1 dari checkpoint R2 | $0,0000 | $0,0000 | $0,0000 |
| `sonnet` sisa: S2 dingin (`~60,5k` tok in / `~11,5k` out vs 18k maks) | $0,2360 | $0,3426 | $0,3426 |
| `sonnet` sisa: S3 GLM (`~24k` in / `~15k` out vs 28k maks) | $0,0180 | $0,0348 | $0,0348 |
| **Subtotal sisa `sonnet`** | **$0,2540** | **$0,3774** | **$0,3774** |
| `opus` penuh: S1 tulis cache 5m (`~48k` in / `~1k` out vs 6k maks) | $0,2604 | $0,4187 | $0,4187 |
| `opus` penuh: S2 (`~13,5k` out vs 18k maks) | $0,3292 *(hangat)* | $0,4599 *(hangat)* | $0,6852 *(dingin)* |
| `opus` penuh: S3 GLM | $0,0180 | $0,0348 | $0,0348 |
| **Subtotal `opus` penuh** | **$0,6076** | **$0,9134** | **$1,1387** |
| **TOTAL SISA MENYELESAIKAN GERBANG A** | **$0,8616** | **$1,2907** | **$1,5161** |
| **Total gabungan Gerbang A (+ $0,3581 terpakai)** | **$1,2197** | **$1,6488** | **$1,8742** |
| **Selisih terhadap sisa izin USD 0,8419** | **+$0,0197** *(melewati)* | **+$0,4488** *(melewati)* | **+$0,6742** *(melewati)* |

**Tambahan izin yang perlu diminta ke Yasir:**
- **Disarankan: +USD 0,50** (menaikkan batas Gerbang A dari USD 1,20 menjadi **USD 1,70**, sisa belanja baru **USD 1,3419**). Angka ini menutup penuh skenario **terburuk hangat (USD 1,2907)** sehingga rem biaya tidak menghentikan jalan di tengah proses; pengeluaran nyatanya diperkirakan sekitar **USD 0,86** (total Gerbang A ~USD 1,22).
- Bila Yasir juga ingin menutup kemungkinan terburuk `opus` Langkah 2 dingin tanpa berhenti: **+USD 0,70** (total Gerbang A **USD 1,90**).
- Plafon global R2 **USD 3,00 tidak perlu dinaikkan** (terburuk semua dingin pun masih menyisakan USD 1,1258).
- Catatan eksekusi bila diizinkan nanti: lanjutan `sonnet` Nirmala perlu `--batas-usd 0.75` karena ledger R2 sudah mencatat USD 0,3581 historis untuk `(Nirmala, sonnet)` (`$0,3581 + $0,3426 = $0,7007 ≤ $0,75`), sedangkan `opus` Nirmala langsung memakai default baru USD 0,95.

STATUS: SIAP MINTA IZIN — perbaikan jatah token, batas waktu, dan plafon default selesai dan lulus `npm run check`, `poc.spec.ts` (9/9), serta gladi `--kering` Nirmala (`opus` dan `sonnet`); menyelesaikan Gerbang A diperkirakan butuh USD 0,86 (realistis) sampai USD 1,29 (terburuk hangat), sehingga perlu tambahan izin Yasir minimal +USD 0,50 (total Gerbang A USD 1,70) sebelum menjalankan `--bayar`.
