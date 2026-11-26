# Percobaan bentuk laporan baru (26 November 2026)

Keputusan yang lahir dari percobaan ini ada di
[`docs/DECISION_LOG.md`](../../docs/DECISION_LOG.md#2026-11-26--report-direction-accuracy-by-the-system-a-shorter-report-and-a-manual-pilot).

## Pertanyaannya

1. Apakah laporan yang lebih pendek, dengan judul berupa kesimpulan, tabel bukti, "Artinya buat Anda", dan lampiran siap pakai, terasa layak Rp249.000?
2. Kalau GLM 5.3 Flash diberi daftar klaim berupa catatan, bukan kalimat jadi, apakah ia berhenti menyalin dan tetap akurat?

## Bahan

- `bahan/klaim.md`: daftar klaim untuk klinik contoh "Lentera" (nama samaran), disusun tangan dari [`contoh-emas.md`](../../docs/content/report/acuan-bahasa/contoh-emas.md). Setiap klaim punya sumber dan kekuatan (PASTI, PENILAIAN, DUGAAN).
- `bahan/tabel.md`: tabel yang di produk akan dibuat kode. Penulis tidak melihat isinya, hanya menaruh penanda.
- `bahan/instruksi.md`: instruksi dan kerangka untuk penulis. Contoh emas tidak diberikan.

## Hasil

Dua tulisan GLM 5.3 Flash (reasoning medium) dari bahan yang sama, di `hasil/`. Biaya menulis masing-masing di bawah USD 0,001.

| | Laporan 1 | Laporan 2 |
| --- | --- | --- |
| Panjang tanpa tabel | 2.764 kata | 2.500 kata |
| Fatal | 0 | 1 |
| Serius | 4 (3 setelah diskusi) | 6 |

- Rincian setiap salah ada di `hasil/penilaian.md` (satu penilai, Claude).
- Hampir semua salah ada di judul kesimpulan, "Artinya buat Anda", dan ringkasan.
- Dua salah berasal dari daftar klaim yang kurang lengkap, dan satu dari kerangka yang memuat kesimpulan.
- Pendiri lebih suka laporan 2 karena lebih mengalir dan natural, padahal salahnya lebih banyak. Lampiran siap pakai menambah rasa dipersonalisasi.

## Diskusi dengan Astra 6.2

`diskusi-astra/` berisi pengantar (`KONTEKS.md`), dua putaran tanya-jawab Claude dan Astra 6.2 (`gpt-6.2-astra`, medium, lewat Codex), serta ringkasan kesepakatan (`HASIL-DISKUSI.md`).

## Menjalankan ulang

`alat/tulis.sh <folder> <nama>` mengirim `instruksi.md` dan `klaim.md` ke GLM lewat Cheaper Inference (butuh `CHEAPERINFERENCE_API_KEY`). `alat/rakit.mjs <folder> <n>` memasukkan tabel dan membuat versi HTML (butuh paket `marked`).
