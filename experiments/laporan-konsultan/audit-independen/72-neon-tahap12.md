Tes `poc.spec.ts` sudah jalan (8 dari 9 lulus pada percobaan pertama; 1 gagal karena filter hook simulasi `412` di berkas tes mencocokkan status `settled` milik Langkah 1). Menunggu `npm run check` selesai sebelum merapikan sekaligus.
Seluruh `prepare`, `case-pack`, `laporan-dasar.md`, dan gladi `--kering` untuk ketiga klinik sudah selesai tanpa panggilan AI berbayar; sedang menunggu `npm run check` terakhir selesai untuk laporan akhir.
Tahap 1 dan Tahap 2 PoC lokal sudah selesai dikerjakan di `/home/user/nuave_v0.2` tanpa panggilan API AI berbayar, tanpa `wrangler`, tanpa `curl`, tanpa commit/push, dan tanpa data klinik di repo Git (`git status --short` hanya menampilkan berkas kode di `scripts/poc-klinik/`).

### 1. Berkas di `scripts/poc-klinik/` (dibuat/disederhanakan)

| Berkas | Tugas | Baris |
|---|---|---:|
| [r2.ts](file:///home/user/nuave_v0.2/scripts/poc-klinik/r2.ts) | Klien S3 REST R2 murni (AWS SigV4 `node:crypto`), klien tiruan memori, penguncian `ETag`/`If-Match` ledger, ulang baca `ETag` saat `settled` kena `412` | 398 |
| [prepare.ts](file:///home/user/nuave_v0.2/scripts/poc-klinik/prepare.ts) | Cek prasyarat env, guard `git check-ignore -q .clinic-fixtures/poc-cache`, sanitasi allowlist 5 kolom `order.json`, tolak `{"cut":true}`, konversi `page.json` → `pages-clean.ndjson` via `halamanSitus` | 281 |
| [case-pack.ts](file:///home/user/nuave_v0.2/scripts/poc-klinik/case-pack.ts) | Baca `pages-clean.ndjson` baris demi baris (`node:readline`), bangun `case-pack.json` (≤100 KB), `evidence-store.json`, dan `cek-kasus.json` (`KasusCek` utuh) | 662 |
| [assemble.ts](file:///home/user/nuave_v0.2/scripts/poc-klinik/assemble.ts) | Rakit `laporan-dasar.md` (USD 0), `lampiran.md`, kotak cara kerja, sisip 4 tabel kode, dan `perlu-dilihat.md` lewat `cekFakta` | 261 |
| [prompts.ts](file:///home/user/nuave_v0.2/scripts/poc-klinik/prompts.ts) | Susun prompt 3 langkah, selaraskan `GOLD_EXAMPLE` dengan `WRITING_RULES`, parser JSON Langkah 1, penyaring ID bukti asing | 234 |
| [models.ts](file:///home/user/nuave_v0.2/scripts/poc-klinik/models.ts) | Klien HTTP streaming Anthropic (header `anthropic-workspace-id`) & Cheaper Inference (`include_usage`), rumus cadangan `1,5 karakter/token`, hitung biaya GLM cadangan dari token | 482 |
| [runner.ts](file:///home/user/nuave_v0.2/scripts/poc-klinik/runner.ts) | Orkestrator `--kering`/`--bayar` dengan helper terpusat `executeGuardedStep` (disederhanakan -156 baris dari versi awal), `STEP1_MAX_TOKENS = 6_000`, checkpoint R2, dan fallback aman | 649 |
| [blind.ts](file:///home/user/nuave_v0.2/scripts/poc-klinik/blind.ts) | Pengemas naskah acak `Naskah-A/B/C` khusus di `.clinic-fixtures/poc-cache/tinjau-buta/` dan unggah `blind-map.json` ke R2 | 84 |
| [cli-entry.ts](file:///home/user/nuave_v0.2/scripts/poc-klinik/cli-entry.ts) + [cli.mjs](file:///home/user/nuave_v0.2/scripts/poc-klinik/cli.mjs) | Pembungkus tipis `esbuild` + subperintah `check-prereqs`, `prepare`, `case-pack`, `run`, `blind` | 189 |
| [poc.spec.ts](file:///home/user/nuave_v0.2/scripts/poc-klinik/poc.spec.ts) | Rangkaian 9 tes kegagalan offline (`globalThis.fetch` diblokir keras & kredensial dihapus di `beforeEach`) | 912 |

*(Total non-tes: 3.240 baris; termasuk tes: 4.152 baris. Berkas yang diubah sesudah commit `2fb25f5`: `prepare.ts`, `blind.ts`, `runner.ts`, serta penambahan `poc.spec.ts`.)*

---

### 2. Hasil `npm run check` dan `poc.spec.ts`

- **`npm run check`:** **LULUS** (exit code 0) — `typecheck` lulus, `eslint .` lulus (0 error, 0 warning pada `scripts/poc-klinik/`), `format:check` lulus, `check:typography` lulus.
- **`npx vitest run --config vitest.live-provider.config.ts scripts/poc-klinik/poc.spec.ts`:** **9/9 LULUS, 0 gagal** (1,21 detik, 100% offline).
- **`node scripts/poc-klinik/cli.mjs check-prereqs`:** `{"ok": true, "missing": []}` (seluruh kunci R2 & AI terpasang).

---

### 3. Hasil tiga uji kegagalan (`poc.spec.ts`)

1. **Uji kegagalan 1 — Memori 48 MB, data terpotong, PII, & `cekFakta`:** **LULUS (2/2).**
   - 64 halaman × 400 KB HTML (25,6 juta karakter) dikonversi ke `pages-clean.ndjson`, lalu `case-pack.ts` berjalan di subproses `node --max-old-space-size=48` dengan exit code `0` dan `case-pack.json` ≤100 KB; kolom sensitif `email`/`link_hash`/`paid_transaction_id` tersaring bersih; `cekFakta` berjalan mulus pada `cek-kasus.json`.
   - Ekspor berisi `{"cut":true,"start":...}` ditolak tegas dengan `CutRecordError`.
2. **Uji kegagalan 2 — R2 mati, putus tanpa `usage`, `ETag 412`, & pemulihan lintas-container:** **LULUS (3/3).**
   - R2 `404` pada `ledger-global.json` menolak `--bayar` dengan `0` panggilan AI.
   - Langkah 2 putus tanpa `usage` menahan cadangan penuh di R2 (`uncertain: true`), `laporan-dasar.md` tetap utuh, jalan ulang tanpa `--ulang-langkah` menolak kirim ulang; setelah cache lokal dihapus total (simulasi container baru) dan prompt Langkah 3 diubah, jalan ulang dengan `--ulang-langkah` memulihkan Langkah 1 dari R2 tanpa memanggil ulang (`s1Calls === 1`).
   - Konflik `412` saat menulis `settled` diulang dengan baca ulang `ETag` sampai berhasil.
3. **Uji kegagalan 3 — GLM kosong `length`, JSON rusak & ID asing, rem plafon, & kemurnian modul:** **LULUS (4/4).**
   - GLM `content: ""` + `finish_reason: "length"` ditolak, diulang 1×, lalu jatuh aman ke `02-temuan.md` + tabel kode (`fallback_temuan`).
   - `PreSendError` (529) melepas cadangan; JSON Langkah 1 rusak berhenti aman di `laporan-dasar.md`; ID bukti asing (`C-PALSU-99`, `__proto__`) tersaring tanpa crash.
   - Saldo R2 di bawah cadangan dibatalkan dengan `0` panggilan; biaya GLM dari token terverifikasi; pemindaian impor langsung & transitif `scripts/poc-klinik/*.ts` bersih (0 rujukan ke `@opennextjs/cloudflare` atau `next/server`).

---

### 4. Ukuran `case-pack` dan hasil laporan dasar per klinik (data asli dari R2)

Seluruh `prepare` dan `case-pack` berhasil mengunduh dari R2, menyaring `order.json` ke 5 kolom aman (`business_name, id, intake_json, started_at, website`), mengonversi halaman ke `pages-clean.ndjson`, dan mengunggah `pages-clean.ndjson` + `cases/<order_id>/{case-pack,evidence-store,cek-kasus}.json` ke R2:

| Klinik (`order_id`) | Halaman situs | `name-forms` | `case-pack.json` | `laporan-dasar.md` | `lampiran.md` | Ringkasan ChatGPT / Google (tanpa nama) |
|---|---:|---|---:|---:|---:|---|
| Nirmala (`70bd8f53…`) | 74 | Ada | **88.626 B** (86,5 KB) | 6.892 B (kotak + 4 tabel OK) | 301.706 B | 15 dari 70 / 6 dari 30 |
| Orange (`849d94f1…`) | 100 | Tidak ada (jatuh aman ke `brands.own`) | **78.376 B** (76,5 KB) | 7.253 B (kotak + 4 tabel OK) | 273.508 B | 18 dari 70 / 5 dari 22 |
| `NV-ZQB3UF` (`39592ec6…`) | 100 (dari 24 MB HTML) | Ada | **81.389 B** (79,5 KB) | 7.901 B (kotak + 4 tabel OK) | 276.136 B | 0 dari 70 / 0 dari 20 |

---

### 5. Tabel gladi `--kering` (biaya USD 0, `STEP1_MAX_TOKENS = 6_000`)

| Klinik | Varian | Cadangan L1 | Cadangan L2 (hangat / dingin) | Cadangan L3 (GLM) | Puncak hangat | Perkiraan puncak dingin | Plafon jalan | Status |
|---|---|---:|---:|---:|---:|---:|---:|---|
| Nirmala | `opus` | $0,415 | $0,260 / $0,482 | $0,020 | **$0,675** | $0,760 | $0,80 | Muat |
| Nirmala | `sonnet` | $0,207 | $0,136 / $0,241 | $0,020 | **$0,343** | $0,380 | $0,40 | Muat |
| Orange | `opus` | $0,381 | $0,258 / $0,455 | $0,020 | **$0,640** | $0,705 | $0,80 | Muat |
| Orange | `sonnet` | $0,191 | $0,134 / $0,228 | $0,020 | **$0,325** | $0,353 | $0,40 | Muat |
| `NV-ZQB3UF` | `opus` | $0,391 | $0,259 / $0,463 | $0,020 | **$0,650** | $0,722 | $0,80 | Muat |
| `NV-ZQB3UF` | `sonnet` | $0,196 | $0,135 / $0,232 | $0,020 | **$0,330** | $0,361 | $0,40 | Muat |

Semua 6 kombinasi klinik × varian lulus gladi kering — baik puncak hangat maupun perkiraan puncak dingin muat di bawah plafon USD 0,80 (`opus`) dan USD 0,40 (`sonnet`).

---

### 6. Hal yang belum beres / catatan kecil

- Tidak ada penghalang teknis untuk masuk **Titik Berhenti 1** (izin pengeluaran ≤USD 1,20 untuk Gerbang A: Nirmala `opus` + `sonnet`).
- Catatan ringan: `cek-kasus.json` berukuran ~7,4–8,0 MB per klinik di R2/cache karena menyimpan `SearchIndex` utuh untuk `cekFakta` (tidak pernah dikirim ke model; model hanya membaca `case-pack.json` 78–89 KB). Selain itu, berkas kode baru masih belum di-commit sesuai aturan (menunggu Opus melakukan commit).

STATUS TAHAP 1-2: SELESAI — seluruh kode PoC, 9 tes kegagalan offline, `npm run check`, `prepare`, `case-pack` (≤89 KB), `laporan-dasar.md`, dan gladi `--kering` ketiga klinik lulus 100% dengan biaya AI USD 0, siap meminta izin Yasir pada Titik Berhenti 1 (Gerbang A: Nirmala ≤USD 1,20).
