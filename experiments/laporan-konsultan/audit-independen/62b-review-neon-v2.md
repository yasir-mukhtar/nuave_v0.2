VONIS: PASS

Plan versi 2 ([62a-plan-poc-v2.md](experiments/laporan-konsultan/audit-independen/62a-plan-poc-v2.md)) aman dikerjakan oleh agen pembangun. Seluruh penghalang besar dari review sebelumnya sudah diselesaikan dengan bukti dan hitungan yang masuk akal, penyimpanan privat di Cloudflare R2 melindungi data klinik dari risiko container terhapus maupun kebocoran ke repo publik, dan keempat titik berhenti izin Yasir (Titik Berhenti 0 sampai 3) sudah memadai.

### Masalah yang masih menghalangi

Tidak ada penghalang tersisa.

### Catatan kecil untuk agen pembangun (tidak menghalangi PASS)

1. **Naikkan `max_tokens` Langkah 1 dari `3_000` ke `5_000–6_000` (atau pakai `effort: "low"`).** Di [biaya.ts](src/lib/clinic-report/emas/biaya.ts#L82) dan [biaya.ts](src/lib/clinic-report/emas/biaya.ts#L273), *adaptive thinking* ikut memakan `max_tokens` dengan porsi berpikir awal sekitar 3.000 token (di [m3-nirmala/hasil/log.json](experiments/laporan-konsultan/m3-nirmala/hasil/log.json), `L1 A rencana` berjalan 23 detik dan mengeluarkan ~2 KB teks). Pada `3_000`, JSON Langkah 1 rawan terpotong. Menaikkan ke `6_000` hanya menambah cadangan Opus +USD 0,06 (puncak hangat tetap USD 0,74 ≤ USD 0,80).
2. **Beri ruang kecil bila Langkah 2 dijalankan ulang dalam kondisi *cache* dingin (>5 menit).** Dengan rasio terukur repo `1,85 karakter/token` ([biaya.ts](src/lib/clinic-report/emas/biaya.ts#L114)), biaya nyata Langkah 1 Opus (±USD 0,31) ditambah cadangan dingin Langkah 2 (±USD 0,52–0,54) bisa mencapai **USD 0,83–0,85** (sedikit di atas USD 0,80; Sonnet ±USD 0,42 vs USD 0,40). Untuk jalan normal beruntun (<5 menit), *cache* selalu hangat sehingga puncak aman (Opus ≤USD 0,68, Sonnet ≤USD 0,35). Pembangun cukup memverifikasi angka riil pada gladi `--kering` Tahap 2 dan mengizinkan `--batas-usd` 0,90/0,45 khusus saat lanjut ulang dingin.
3. **Pastikan keluaran `blind.ts` (`tinjau-buta/`) juga berada di dalam `.clinic-fixtures/poc-cache/`.** Karena repo bersifat publik, jangan pernah menulis salinan naskah uji di luar folder yang dicek `git check-ignore -q`.
4. **Ulang baca `ETag` saat menulis `status: "settled"` ke R2.** Jika `PUT checkpoint` sudah berhasil lalu `PUT settled` gagal sementara (atau `412`), `runner.ts` sebaiknya membaca ulang `ETag` ledger dan melunasi baris tersebut (1–2 kali coba) agar cadangan tidak menggantung sebagai `reserved`.
5. **Koreksi kecil angka input Langkah 3.** Di repo, [`aturan-tulis.md`](.agents/skills/laporan-klinik/aturan-tulis.md) (19,9 KB) + [`contoh-emas.md`](docs/content/report/acuan-bahasa/contoh-emas.md) (37,7 KB) + `02-temuan.md` (~10 KB) berjumlah ±68 KB, bukan `≤54 KB`. Dampaknya pada biaya GLM sangat kecil (cadangan USD 0,019 vs USD 0,017), cukup disesuaikan di kode agar tidak memicu batas palsu.

### Yang sudah beres dari review sebelumnya

- **Matematika rem biaya & plafon (§2.1):** Sudah diverifikasi ulang. Dengan `case-pack.json` ≤100 KB, bukti Langkah 2 ≤6×5.000 karakter, dan penghapusan plafon per panggilan USD 0,45, cadangan Langkah 1 (Opus USD 0,410; Sonnet USD 0,205) dan puncak jalan hangat (Opus ≤USD 0,68; Sonnet ≤USD 0,35) muat longgar di plafon jalan USD 0,80 / USD 0,40 dan plafon global USD 3,00.
- **Ketahanan data & keamanan repo publik (§2.2):** Bucket privat Cloudflare R2 (`nuave-poc-klinik-privat`) dengan token S3 terbatas, cek wajib `GET 200` dan `ETag`/`If-Match` pada `ledger-global.json`, serta guard `git check-ignore` menutup risiko hilangnya checkpoint/ledger maupun kebocoran data klinik.
- **Kontrak `cekFakta` (§2.3):** Beres lewat berkas terpisah `cek-kasus.json` berisi `KasusCek` lengkap tanpa pemotongan dan tanpa HTML mentah, cocok dengan [cek-fakta.ts](src/lib/clinic-report/cek-fakta.ts#L55-L72).
- **Pembacaan `page.json` & pembagian modul (§2.4 & §4):** Konversi satu kali `prepare.ts` ke `pages-clean.ndjson` + `node:readline` menghilangkan risiko parser streaming JSON manual; pemisahan `assemble.ts` dan `blind.ts`, penghapusan sinyal celah ganda, dan pembuktian pola `esbuild` di [support.mjs](scripts/support.mjs#L53-L65) dan [hemat-memori.test.ts](src/lib/clinic-report/emas/hemat-memori.test.ts#L135-L159) sudah tepat.
- **Uji kegagalan, gladi kering, dan titik berhenti (§2.5 & §3):** Blokir `globalThis.fetch`, uji `length` kosong, putus tanpa `usage`, `{"cut":true}`, pemulihan lintas-container R2, cadangan hitung biaya GLM dari `usage` token, gladi `--kering` sebelum Titik Berhenti 1, serta pemisahan Gerbang A (Nirmala saja) sebelum Gerbang B (Orange) dan C (`NV-ZQB3UF`) semuanya sudah lengkap.
