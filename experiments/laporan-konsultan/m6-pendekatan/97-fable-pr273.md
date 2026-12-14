# 97 — Tinjauan Fable atas PR #273 (Next.js 16.4.3 → 16.4.6)

**Putusan: PASS.** Aman digabung.

Diperiksa pada head `6559991`, base main `37b4fad` (merge-base sama dengan main).

## 1. Isi diff

Hanya `package.json` (1 baris) dan `package-lock.json` (41 baris). Di lockfile
yang berubah persis 10 paket: `next`, `@next/env`, dan 8 `@next/swc-*`; tiap
paket hanya `version`, `resolved`, `integrity`. Tidak ada paket lain yang ikut
bergeser. `next` dipin persis `16.4.6`; `eslint-config-next` tetap `16.2.11`.
Integrity `next` di lockfile sama dengan yang dicatat registri npm.

## 2. Advisori

Ketujuh advisori (GHSA-mfr8-8qww-v76h, vc7v-qv4w-wrv8, 7qx7-33qx-rqx2,
f3mh-rxg3-f5g2, pc58-hwjq-p385, rhh4-g77r-r9qj, vvgp-ww4w-46vf) berentang
`<=16.4.4` dan diperbaiki di 16.4.5. `npm audit` sesudah `npm ci` di worktree
ini: tidak ada lagi advisori langsung atas `next`.

Catatan agar tidak salah baca: `npm audit` masih menampilkan baris `next`
(high) karena `sharp <0.35.5` yang dibawanya, dan total tetap 38 (23 sedang,
14 tinggi, 1 kritis), sama seperti sebelum PR. Itu sudah ada di main dan di
luar lingkup PR ini. Jadi "7 → 0" benar untuk advisori Next.js sendiri, bukan
untuk baris `next` secara keseluruhan.

## 3. Catatan rilis 16.4.4–16.4.6

- 16.4.4: perbaikan Turbopack (CSS saat startup, revert optimasi chunk, nonce
  CSP untuk PPR), analyzer, `fast-jwt` menggantikan `jsonwebtoken`. Tidak ada
  yang menyentuh repo ini.
- 16.4.5: hanya tujuh perbaikan keamanan di atas.
- 16.4.6: pin Tailwind di create-next-app, perbaikan GC Turbopack untuk dev,
  dan **satu perubahan perilaku: respons route handler kini dikompresi
  otomatis bila belum dikompresi.**

Perubahan kompresi itu berada di `server/lib/router-server.js`, yaitu server
Node milik `next start`/`next dev`. Bundel Worker OpenNext tidak memuat kode
itu (dicek di `.open-next/server-functions/default/handler.mjs`), jadi di
produksi Cloudflare perilaku `/api/report`, `/api/report/pdf`, dan `/r/print`
tidak berubah; kompresi tetap urusan tepi Cloudflare. Efeknya hanya di lokal
dan e2e, dan e2e pembangun lulus dengan versi ini. Repo ini tidak punya
`middleware.ts`/`proxy.ts`, dan `next.config.ts` tidak mengatur `compress`.

## 4. Yang kujalankan sendiri (kunci penyedia dihapus dari lingkungan)

| Langkah | Hasil |
| --- | --- |
| `npm ci` | lulus, `next` terpasang 16.4.6 |
| `npm run check` | lulus |
| `npx vitest run` | 214 berkas, 3820 tes lulus |
| `npm run build` | lulus, Next.js 16.4.6 (Turbopack), tanpa peringatan |
| `npm run build:cf` | lulus, `.open-next/worker.js` terbentuk; satu-satunya peringatan soal variabel proxy mesin ini |

Tidak kujalankan: e2e/`npm run verify` (Chromium tidak kupasang, sesuai
arahan). Untuk itu aku bersandar pada log pembangun `verify4.log`: 124 e2e
lulus, lalu 3 dan 15 lulus, ditutup "Offline verification passed." Uji di
Worker sungguhan (preview/deploy) juga tidak dilakukan.

Tidak ada kode yang kuubah.
