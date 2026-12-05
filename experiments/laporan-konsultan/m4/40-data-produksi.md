# Jawaban dari basis data produksi (5 Desember 2026)

Untuk pertanyaan bagian E di `40-peta-risiko.md`. Dibaca dari D1 produksi oleh sesi utama.

## Waktu per tahap, NV-TG9QQZ (UTC)

| Tahap | Mulai | Selesai | Lama |
|---|---|---|---|
| Peta situs dan 74 halaman | 01:52 | 02:08 | 16 menit |
| Pertanyaan beku | 02:09 | 02:09 | 1 menit |
| 90 jawaban ChatGPT + 90 Google (11 percobaan gagal, diulang) | 02:11 | 02:41 | 30 menit |
| Merek, hitungan, volume, profil, logo | 02:42 | 02:44 | 3 menit |
| Urai 140 jawaban | 02:45 | 02:54 | 9 menit |
| Pilih dan baca 19 halaman (4 percobaan ulang) | 02:55 | 02:59 | 5 menit |
| Paket bukti | 03:00 | 03:00 | 1 menit |
| L1 rencana, lembar 1–7, lembar 8–12 | 03:02 | 03:10 | 8 menit |
| L2 periksa | 03:13 | 03:13 | |
| Berhenti (`order_limit`) | 03:14 | | total 82 menit |

Sisa rantai (L2 perbaikan sampai L7) belum pernah berjalan di engine, jadi waktu ujung ke ujung
belum terukur. Tenggat lama 120 menit; L1 selesai di menit ke-78.

## Biaya per panggilan

| Pesanan | Langkah | Panggilan | Biaya nyata | Perkiraan batas atas | Terlama | 524 |
|---|---|---|---|---|---|---|
| TG9QQZ | r-l1-plan (tulis cache) | 1 | 0,929 | 0,931 | 15 dtk | |
| TG9QQZ | r-l1-sheet-1 | 1 | 0,458 | 1,423 | 151 dtk | |
| TG9QQZ | r-l1-sheet-2 | 1 | 0,728 | 1,618 | 262 dtk | |
| TG9QQZ | r-l2-check (Qwen) | 2 | 0,387 | 0,487 | 125 dtk | 1 (ditagih sebesar batas 0,24) |
| TG9QQZ | recipe-parse (GLM) | 140 | 0,386 | 0,845 | 31 dtk | 0 |
| TG9QQZ | brands (Opus) | 1 | 0,064 | 0,338 | 16 dtk | |
| TG9QQZ | logos (Qwen) | 1 | 0,020 | 0,097 | 31 dtk | |
| 924VFT | r-l2-fix (Opus, cache dingin) | 1 | 1,513 | 1,546 | 32 dtk | |
| 924VFT | r-l2-check | 2 | 0,198 | 0,338 | 101 dtk | 0 |
| 924VFT | r-l2-recheck | 2 | 0,267 | 0,339 | 125 dtk | 1 (ditagih sebesar batas 0,17) |

Catatan: r-l1-sheet-2 berlangsung 262 detik, dekat batas panggilan analis 270 detik.

## Buku biaya (provider_spend)

| Pesanan | Penyedia | Dicadangkan | Tercatat |
|---|---|---|---|
| TG9QQZ | Anthropic | 4,31 | 2,18 |
| TG9QQZ | Cheaper Inference | 1,43 | 0,79 |
| TG9QQZ | DataForSEO | 1,41 | 0,74 |
| TG9QQZ | hold pesanan | 5,00 | 3,71 |
| 924VFT | Anthropic | 1,55 | 1,51 |
| 924VFT | Cheaper Inference | 0,68 | 0,47 |
| 924VFT | hold pesanan | 6,29 | 1,98 |

Semua baris sudah `settled`; tidak ada cadangan yang masih tertahan. Total rangkaian Nirmala
USD 5,69. Dua panggilan 524 tercatat sebesar batas atasnya (0,41), bukan tagihan nyata yang
tidak diketahui.

## Lain-lain

- Tidak ada catatan `step-error` di kedua pesanan.
- Profil Google "milik sendiri" memang Nirmala Dental Clinic Depok (judul "Nirmala Dental Clinic
  | Dokter Gigi Depok", berdiri 2004).
- Pola nama sendiri: `nirmala\s*dental` (varian nama dari PR #251 belum terpasang, dan pesanan
  lanjutan memakai salinan catatan lama, jadi belum berlaku untuk Nirmala).
- Panjang: paket bukti 156 ribu karakter Markdown (seluruh catatan 596 ribu), rencana L1
  1,8 ribu, lembar 1–7 17 ribu, lembar 8–12 29 ribu. Draf L3 belum pernah dibuat di engine.
