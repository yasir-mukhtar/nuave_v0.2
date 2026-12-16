Tes `poc.spec.ts` (9/9) dan gladi `--kering` Nirmala (`opus` puncak hangat $0,679 ≤ $0,80; `sonnet` puncak hangat $0,345 ≤ $0,40) sudah lulus. Menunggu `npm run check` selesai sebelum mulai Gerbang A.
`npm run check` lulus hijau. Memulai Gerbang A Nirmala: menjalankan varian pertama dalam mode `--bayar` (menunggu selesai).
Perbaikan kecil ETag lemah (`W/"..."` → ETag kuat untuk `If-Match` R2) sudah diterapkan dan lulus `poc.spec.ts` (9/9). Melanjutkan varian pertama Nirmala dari checkpoint Langkah 1 yang sudah tersimpan di R2 (tanpa memanggil ulang Langkah 1). Menunggu selesai.
Gerbang A dihentikan segera sesuai syarat berhenti keras karena Langkah 2 (`02-temuan`) pada varian pertama jatuh ke `fallback_dasar` (`stop: max_tokens` pada dua percobaan). Varian kedua tidak dijalankan dan tidak ada `--ulang-langkah`. Menunggu `npm run check` terakhir selesai sebelum laporan penutup.
### 1. Berkas yang diubah dan jumlah baris (sebelum → sesudah)

| Berkas | Sebelum | Sesudah | Ringkasan perubahan |
|---|---:|---:|---|
| [prompts.ts](scripts/poc-klinik/prompts.ts) | 234 | 361 | Pembersih contoh emas lengkap (`goldForWriter` + `emasDasar` + 35 pasangan `EMAS_SESUAI_ATURAN` + `EMAS_MENANG`) dan butir cara kerja penyelidik dari `src/lib/clinic-report/emas/prompt.ts` (bukti pelemah dugaan + cocokkan harga jawaban AI dengan teks halaman situs) |
| [assemble.ts](scripts/poc-klinik/assemble.ts) | 261 | 259 | Hapus kolom `ID` (`P-1`) dan baris profil `gagal` pada `renderTabelProfil` |
| [blind.ts](scripts/poc-klinik/blind.ts) | 84 | 97 | Pangkas judul/isi `Lampiran` di akhir berkas pada `normalizeForBlindRead` agar ketiga naskah seragam badan laporan utama saja |
| [cli-entry.ts](scripts/poc-klinik/cli-entry.ts) | 167 | 178 | Jangan cetak peta sumber `blind-map` ke stdout saat menjalankan `blind` |
| [runner.ts](scripts/poc-klinik/runner.ts) | 649 | 715 | Unggah `ringkasan-run.json` per varian ke R2 + rekonsiliasi baris `reserved` Langkah 1 bila checkpoint sudah di R2 |
| [r2.ts](scripts/poc-klinik/r2.ts) | 398 | 408 | Normalisasi ETag lemah (`W/"..."` → `"..."`) dan `accept-encoding: identity` (perbaikan bug nyata saat `PUT If-Match` terkena `HTTP 412` pada R2 melalui proxy) |
| [poc.spec.ts](scripts/poc-klinik/poc.spec.ts) | 912 | 955 | Tambah verifikasi pembersih contoh emas, tabel profil tanpa `ID`/`gagal`, pangkas lampiran buta, dan normalisasi ETag lemah `W/` |

### 2. Hasil `npm run check`, `poc.spec.ts`, dan gladi `--kering`

- **`npm run check`:** **LULUS** (`typecheck`, `eslint .`, `format:check`, `check:typography`; 0 error, 0 warning di `scripts/poc-klinik/`).
- **`poc.spec.ts`:** **9/9 LULUS, 0 gagal** (offline, `fetch` diblokir).
- **Gladi `--kering` Nirmala (`<id-pesanan-nirmala>`):** **LULUS** sebelum panggilan berbayar — puncak cadangan hangat **USD 0,679 ≤ USD 0,80** (`opus`) dan **USD 0,345 ≤ USD 0,40** (`sonnet`).

### 3. Status pelaksanaan Gerbang A dan alasan berhenti

**Berhenti seketika sesuai syarat berhenti keras.**

- Pada jalur pertama Nirmala:
  - **Langkah 1 (`01-rencana.json`) tuntas normal** dan tersimpan permanen di R2 (`runs/<id-pesanan-nirmala>/sonnet/01-rencana.json`) serta lunas (`settled`) di `ledger/ledger-global.json`. (Pada percobaan awal, R2 sempat menolak `PUT settled` dengan `HTTP 412` karena proxy mengubah ETag menjadi lemah `W/"..."`; setelah diperbaiki di `r2.ts`, Langkah 1 dipulihkan langsung dari R2 tanpa panggilan AI ulang dan langsung lunas.)
  - **Langkah 2 (`02-temuan`) jatuh ke `fallback_dasar`** karena dua percobaan berturut-turut terpotong pada batas token (`stop: max_tokens`, panjang 11.107 karakter pada percobaan 1 dan 10.338 karakter pada percobaan 2). Penyebabnya: `STEP2_MAX_TOKENS = 8_000` terlalu sempit untuk gabungan *adaptive thinking* (`effort: "medium"`) + lembar temuan ~11.000 karakter.
- Sesuai aturan berhenti keras: **tidak memakai `--ulang-langkah`**, **varian kedua (`opus`) tidak dijalankan**, **Orange dan `NV-ZQB3UF` tidak disentuh**, dan `laporan-dasar.md` tetap utuh.

### 4. Total biaya gabungan Gerbang A

- **TOTAL biaya gabungan Gerbang A (tercatat lunas di R2 `ledger/ledger-global.json`, 3 baris `settled`):** **USD 0,3581** (dari izin maksimal USD 1,20; sisa plafon global USD 2,6419).

### 5. Jalur lokal ketiga naskah buta

- **Belum dibuat** (`.clinic-fixtures/poc-cache/tinjau-buta/gerbang-a/` tidak dibuat karena Gerbang A berhenti sebelum kedua jalur tuntas; `blind-map.json` tidak dibuat).
- Laporan dasar USD 0 tetap utuh di `.clinic-fixtures/poc-cache/cases/<id-pesanan-nirmala>/laporan-dasar.md`.

### 6. Hasil `git status --short`

```text
 M scripts/poc-klinik/poc.spec.ts
 M scripts/poc-klinik/r2.ts
 M scripts/poc-klinik/runner.ts
```

Nol data klinik, nol email, nol `blind-map`, nol ledger di repo; tidak ada berkas terlarang yang disentuh.

*(Saran perbaikan kecil sebelum meminta izin lanjut: naikkan `STEP2_MAX_TOKENS` dari `8_000` ke `14_000` atau turunkan `effort` Langkah 2 ke `"low"`, lalu gladi `--kering` ulang; checkpoint `01-rencana.json` yang sudah dibayar di R2 akan otomatis dipakai ulang tanpa bayar Langkah 1 lagi.)*

STATUS GERBANG A: BERHENTI — jalur pertama Nirmala jatuh ke `fallback_dasar` karena Langkah 2 (`02-temuan`) terpotong `stop: max_tokens` dua kali pada batas 8.000 token (total belanja tercatat di R2 USD 0,3581; varian kedua belum dijalankan dan tidak ada pengulangan manual).
