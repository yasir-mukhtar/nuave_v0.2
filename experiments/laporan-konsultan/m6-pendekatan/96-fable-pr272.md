# Tinjauan PR #272: batas waktu 20 detik per berkas

**Putusan: PASS.** Tidak ada temuan yang menahan merge.

Diperiksa pada commit `6cd0013` (branch `claude/tes-alur-penuh-batas-waktu`),
dibandingkan dengan main `7f12b82`. Vitest 4.1.11.

## 1. Isi tes tidak berubah

- Diff menyentuh tujuh berkas: enam berkas tes dan `95-fable-pr271.md`.
- Dengan `git diff -w`, perubahan di enam berkas tes hanya:
  - satu baris `vi.setConfig({ testTimeout: 20_000 })` beserta komentarnya di
    tiap berkas;
  - `vi` ditambahkan ke impor vitest di `pipeline`, `release`, `release-send`,
    dan `offline-env.guard` (`fakta-case` dan `fakta-engine` sudah
    mengimpornya);
  - konstanta `FULL_RUN_TIMEOUT_MS` dihapus dari `pipeline` dan `release`, dan
    dua tes yang memakainya kembali ke bentuk `it("...", async () => {...})`.
    Isi kedua tes itu sama, hanya indentasinya bergeser.
- Tidak ada `it`/`describe` yang dihapus. Tidak ada `.skip`, `.only`, atau
  `.todo` di `src` dan `tests`. `FULL_RUN_TIMEOUT_MS` tidak tersisa di mana pun.

## 2. `vi.setConfig` tidak bocor ke berkas lain

- `vitest.config.ts` tidak mengatur `pool`, `isolate`, atau
  `fileParallelism`, jadi yang berlaku bawaan vitest 4: tiap berkas tes
  berjalan terisolasi. Tidak ada `setConfig` lain di repo.
- Uji langsung dengan tiga berkas sementara (satu memanggil `setConfig` 20
  detik, dua tidak): berkas pertama melihat `task.timeout` 20.000, dua lainnya
  tetap 5.000. Hasilnya sama dengan `--no-file-parallelism` (satu pekerja,
  berurutan). Berkas sementara sudah dihapus.
- Belum teruji: mode `--no-isolate`. Pada percobaan itu berkas ber-`setConfig`
  kebetulan berjalan terakhir, jadi tidak membuktikan apa pun. Tidak relevan
  selama konfigurasi repo tetap memakai isolasi bawaan; kalau kelak
  `isolate: false` dipasang, periksa ulang.

## 3. Pemeriksaan

Dijalankan dengan kunci penyedia dihapus dari lingkungan (DataForSEO,
Firecrawl, Anthropic, DeepSeek, Cloudflare, dan lainnya). Build tidak
dijalankan.

- `npm run check`: lulus (typecheck, lint, format:check, check:typography).
- `npx vitest run` penuh: 214 berkas, 3.820 tes, semua lulus, 206,6 detik.

## Catatan, tidak menahan

- `format:check` hanya mencakup `src/**`, bukan `tests/**`.
  `tests/offline-env.guard.test.ts` tidak lolos `prettier --check` kalau
  dicek langsung, tetapi itu sudah begitu di main dan baris yang menyimpang
  bukan baris yang diubah PR ini.
