# Percobaan bentuk laporan baru (26 November 2026)

Keputusan yang lahir dari percobaan ini ada di
[`docs/DECISION_LOG.md`](../../docs/DECISION_LOG.md#2026-11-26--report-direction-accuracy-by-the-system-a-shorter-report-and-a-manual-pilot).

> **Aturan yang berlaku sekarang (28 November 2026)** ada di
> [keputusan gabungan](../../docs/DECISION_LOG.md#2026-11-28-evening--report-rules-consolidated-older-rules-that-no-longer-apply).
> Beberapa aturan di halaman ini sudah diganti, misalnya "pendiri membaca
> setiap laporan selama pilot". Sekarang laporan langsung dikirim ke email
> klinik, dan pendiri mendapat salinannya. Lanjutan percobaan ini:
>
> - `v3/` dan `v5/`: pustaka paragraf dan laporan Lentera lengkap.
> - [`uji-estetika/`](./uji-estetika/README.md): uji pada klinik nyata
>   (Estetika Dental Clinic).
> - [`uji-pemeriksa-model/`](./uji-pemeriksa-model/README.md): memilih
>   pemeriksa dengan salah yang sengaja ditanam (terpilih Qwen 4 Max).
> - [`jalur/`](./jalur/README.md): jalur produksi tahap 1 yang sedang
>   dibangun.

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

## Versi 2: contoh Lentera yang diperbaiki (26 November 2026, sore)

Langkah 1 dari urutan yang disepakati. Isinya di `v2/`.

**Yang berubah di bahan**
- Kerangka tanpa kesimpulan. Judul diisi dari bagian "Kesimpulan yang sudah disetujui" di `v2/bahan/klaim.md`, yang sekaligus menjadi kalimat cadangan.
- Penulis melihat tabel.
- Satuan "1 dari 36" dibuang karena bukti asalnya tidak bisa dicek.
- Perbandingan pencarian dilengkapi dengan Arunika.
- Pengecualian hari Minggu ditandai wajib disebut.
- Ada daftar "Jangan disimpulkan" berisi salah yang muncul di versi 1.
- Aturan baru juga dimasukkan: istilah dijelaskan saat pertama muncul, titik dua hanya untuk mengantar daftar butir, dan contoh gaya dari usaha lain (bukan contoh emas, supaya tidak ada fakta yang bisa disalin).

**Hasil**
- Dua tulisan GLM 5.3 Flash, keduanya tanpa salah fatal. Pengecualian hari Minggu dan perbandingan dengan Arunika ditulis benar.
- Salah serius sekitar 4 (tulisan 1) dan 9 (tulisan 2, yang dikerjakan tanpa berpikir, 0 token berpikir).
- Tulisan 2 dipilih karena gayanya paling bercerita, lalu kalimat yang salah diganti dengan makna dari kalimat cadangan (`hasil/final-sebelum-cek-astra.md`).

**Pemeriksaan kedua oleh Astra 6.2**
- Diperiksa dalam sesi baru tanpa penilaian Claude (`cek-astra/`).
- Astra menemukan 6 salah fatal yang lolos dari Claude:
  - "jumlah orang" untuk jumlah pencarian;
  - contoh pertanyaan yang tidak persis;
  - "belum terdaftar" di SehatMart;
  - pengantar tabel yang menyebut ChatGPT untuk baris Google;
  - judul harga tanpa batas "tanpa nama";
  - titik di akhir kutipan.
- Astra juga menemukan belasan salah serius.
- Sebagian besar diterima. Yang tidak diterima adalah yang bertentangan dengan aturan pendiri, misalnya mengganti kata lazim seperti scaling, cashless, dan rating, atau menghapus gaya bertanya "Jadi bagaimana posisi Anda saat ini?".
- Hasil akhirnya `hasil/contoh-lentera-v2.md` dan `.html`.

**Pelajaran**
- Pemeriksa kedua yang independen menangkap salah yang lolos dari pemeriksa pertama, termasuk yang fatal.
- Ini mendukung keputusan bahwa pemeriksa otomatis harus dibuktikan dulu, dan bahwa pendiri tetap membaca setiap laporan selama pilot.
