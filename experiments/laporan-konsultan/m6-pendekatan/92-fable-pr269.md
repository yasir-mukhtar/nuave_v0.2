# PASS — PR #269, E5b: jalur fakta disambung ke mesin

Peninjau: Fable. Head `5fdd78e`, dasar `02958b1`. Kode PR tidak saya ubah.

**Putusan: PASS untuk digabung.** Pesanan fakta tidak punya jalan ke langkah laporan E5 lama, ke pemeriksa Qwen L2/L4/L6, atau ke panggilan data. Tidak ada panggilan berbayar tanpa reservasi. Enam syarat dari tinjauan E5a (`90-fable-pr268.md:135-144`) sudah dikerjakan. Semua pemeriksaan lulus.

Ada lima catatan di bagian 7. Tidak ada yang menahan penggabungan. Catatan 1 dan 2 sebaiknya beres sebelum izin AC-07 diminta.

## Hasil pemeriksaan yang saya jalankan

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run check` (typecheck, lint, format:check, tipografi) | lulus; 24 peringatan lint lama, 0 galat; Prettier bersih |
| `npx vitest run` penuh | 213 berkas, 3.801 tes, semua lulus |
| Gerbang lokal (`CLINIC_REPLAY=1`, `vitest.live-provider.config.ts`, `scripts/clinic-replay`) | 16 berkas lulus, 2 dilewati, 1 gagal lama (`rules-view-new.spec.ts`, `rules-rewrite.json` tidak ada) |
| `npm run clinic:replay -- NV-P93ZQN` | lulus, 4 berkas, 24 tes, 1 dilewati |
| Putar ulang PR dibanding putar ulang `main` (`02958b1`), keduanya saya jalankan | 11 berkas sama per bita: `lembar.md`, `lembar-penulis.md`, `masukan-l3.md`, `masukan-l5.md`, `laporan.html`, `kunci.json`, `ringkasan.md`, `tanda-mutlak.md`, `negatif.md`, `naskah-negatif.md`, `pembaca-kasus.md`. Yang beda hanya isi yang memuat waktu atau nomor: `ms`, `printedAt`, `since`, `version`, nomor pesanan, tautan email, dan satu kolom baru `percobaanGagal: []` di `kartu.json`. `mesin.md` baru. |
| Dua tes sementara milik saya (sudah dihapus, lihat bagian 3 dan 4) | lulus / memberi bukti |

Semua dijalankan dengan kunci penyedia dihapus dari lingkungan. Build tidak saya jalankan.

`mesin.md` dari data Nirmala: DataForSEO dan Firecrawl 0, pemeriksa Qwen L2/L4/L6 0, langkah laporan E5 lama 0, penggolong nama R-03 1, langkah model fakta 11.

## 1. Jalan pesanan fakta

**Tidak ada jalan ke E5 lama atau ke pemeriksa Qwen.**

- `clinicReportStep` mengirim setiap pesanan fakta ke `faktaReportStep` sebelum pemeriksaan "laporan sudah ada" dan sebelum cabang E5. Cabang itu selalu `return`, jadi kode di bawahnya tidak pernah dicapai (`report-steps.ts:692-700`).
- Tanpa adaptor, pesanan menunggu Yasir dengan `fakta_models_unavailable`. Runner memberi `null`, bukan `undefined`, untuk pesanan fakta (`runner.ts:996-998`), lalu `holdForFounder` (`runner.ts:1041`).
- Pemanggil `faktaReportStep` di kode produksi hanya dua: `report-steps.ts:695` dan `setujuiCalon` (`fakta-report.ts:1437`), yang memakai model "tidak pernah" dan melempar bila dipanggil.
- Laporan lama buatan E5 untuk pesanan fakta (tanpa hasil R-08) kini `report_held` tanpa panggilan model (`fakta-report.ts:1485-1488`).
- Tes mesin mencatat setiap panggilan dari formulir sungguhan: nol data, nol pemeriksa, nol E5 lama (`fakta-engine.test.ts:402-466`), juga pada data Nirmala (`scripts/clinic-replay/fakta-engine.spec.ts`).

**Tidak ada panggilan berbayar tanpa reservasi.**

- Di mode live, adaptor hanya dibuat `faktaModelsFromEnv()` tanpa argumen (`cron.ts:88`). Fungsi itu memberi `null` bila `auditMode()` bukan `live` (`fakta-models.ts:226`), di bawah tes, atau tanpa kedua kunci. Ini menutup catatan 2b saya di E5a.
- Di mode sintetis, adaptor dibuat di atas klien sintetis (`cron.ts:66-70`): tanpa model, tanpa biaya.
- Klien sungguhan mereservasi sebelum kirim (`providers.ts:417`, `:542`). Di mode live tanpa pesanan, reservasi ditolak `order_refused` (`provider-spend.ts:113`), dan kini pesanan menunggu Yasir (`fakta-report.ts:1019`).
- Jatah yang tidak muat 192 detik ditolak dua kali sebelum apa pun direservasi: di `savedCall` (`fakta-report.ts:942`) dan di adaptor (`fakta-models.ts:87-98`).

**`NUAVE_FAKTA_AC07` tidak bisa dinyalakan lewat permintaan.**

- Nilainya hanya dibaca dari pengaturan Worker (`config.ts:13-29`, `:39-43`), harus persis `on`.
- Di mode live, pesanan fakta ditolak kecuali saklar menyala **dan** ada nomor pesanan tersimpan (`route.ts:153-158`). Sesudah itu masih perlu kode uji, email di daftar izin, dan pesanan asal yang berjenis uji, bermode sama, beremail sama, dan datanya lengkap (`resume.ts:103-146`).
- Tesnya memeriksa lima penolakan dan nol `fetch` (`fakta-case.test.ts:783-836`). Saklar tidak ada di `wrangler`, jadi bawaannya mati; e2e mematikannya (`tests/e2e/shared-config.ts:97`).

## 2. Pesanan pelanggan biasa dan resep E5

Tidak berubah.

- `report-steps.ts`: yang hilang hanya pemeriksaan kasus beku untuk fakta, yang pindah ke `faktaReportStep`. Pesanan lain melewati baris yang sama seperti sebelumnya.
- `runner.ts`: `faktaModels` hanya diisi untuk pesanan fakta; pesanan lain mendapat `undefined`.
- `providers.ts`: jawaban GLM kosong tetap melempar galat dengan pesan yang sama. Bedanya hanya bila berhenti di batas token: galatnya kini `EmptyCutAnswerError`, turunan `Error` (`providers.ts:505-515`). Pemanggil lama memperlakukannya sama. Hanya nama galat di catatan `step-error` yang berubah.
- `providers-synthetic.ts`: jawaban baru hanya untuk tujuan `f-l1-…`, `f-l3-…`, `f-l5-…`; tujuan lain jatuh ke kode lama.
- Putar ulang sama per bita, dan 3.801 tes lulus.

## 3. Pemulihan

Tes `fakta-engine.test.ts:505-607` memakai rute sungguhan, runner sungguhan, dan basis data yang "mati" sesudah satu tulisan tertentu.

| Titik putus | Yang dibuktikan tes | Cukup? |
| --- | --- | --- |
| Draf L3 tersimpan | Proses kedua hanya memanggil `f-l5-pembaca` (`:529`); nol panggilan data | Ya |
| Bukti PDF tersimpan | Tidak dicetak ulang (`:542`); versi kartu sama dengan versi laporan; isi yang dicetak sama dengan laporan versi itu (`:544-546`) | Ya |
| Email diterima, belum tercatat | Satu email di kotak masuk, dua panggilan ke layanan dengan satu kunci idempotensi (`:590-592`); Kirim kedua bukan `sent`; tautan membuka versi yang ditinjau (`:596-603`) | Ya |
| L5 terputus di tengah | Catatan `terputus` + `taksiran` ditulis; L5 dipanggil sekali lagi sesudah hidup kembali (`:609-639`) | Ya. L5 memang dipanggil dua kali di sini, dan itu benar: jawaban pertama tidak pernah tersimpan. |

Kunci idempotensi dibuat dari nomor pesanan, versi, dan sidik tautan (`runner.ts:1249`), jadi sama selama versinya sama.

**Satu celah di tes, sudah saya tutup sendiri.** Astra meminta runner dihidupkan lagi sesudah tiap putus. Tes hanya menghidupkannya sesudah putus pertama. Saya menambah dua kali `runOrders` sesudah putus PDF dan sesudah putus email (dengan layanan email yang sama) di salinan tes, lalu menghapusnya. Hasil: nol panggilan model, nol panggilan data, nol email tambahan, pesanan tetap `reporting`. Sebabnya: runner tidak menyentuh pesanan yang sedang menunggu. Usul: masukkan dua baris itu ke tes.

## 4. Pecahan bagian L1

Penggabungan benar.

- Daftar bukti dibagi dua berurutan, nomor bukti tidak diubah (`fakta-report.ts:1091-1094`, `:1217`). Fokus tetap; hanya teks bukti paruh itu yang dikirim (`fakta-lembar.ts:2530-2552`).
- Paruh kedua menomori temuan dan saran sesudah paruh pertama (`fakta-report.ts:1233-1244`).
- Dua hasil digabung menjadi satu bagian sebelum pemeriksaan, koreksi, dan sintesis (`:1252-1256`). Koreksi menerima teks gabungan (`:1276`).
- Biaya: percobaan yang terpotong dicatat dengan biaya tagihannya; kedua paruh tersimpan sebagai panggilan sendiri (`fakta-report.test.ts:985-1001`).
- Paruh yang terpotong lagi, atau bagian dengan kurang dari dua bukti, menunggu Yasir (`:1216`, tes `:1006-1036`).

**Hitungan anggaran.** Dihitung dua cara: taksiran gerbang (3 karakter per token, `call-table.ts:165-171`) dan batas reservasi (2 karakter per token, yang benar-benar ditahan di buku biaya). Satu panggilan bagian: USD 0,416 (taksiran) atau 0,464 (reservasi).

| Kasus | Taksiran | Batas reservasi | Terhadap gerbang 7,016 | Terhadap batas 10 |
| --- | --- | --- | --- | --- |
| Semua sekali, tanpa pecah | 3,51 | 3,25 | muat | muat |
| **Keempat bagian terpecah** (4 × 3 panggilan), sisanya sekali | **6,84** | **6,96** | muat, sisa 0,06–0,18 | muat, sisa ±3,0 |
| Keempat bagian terpecah, semua panggilan lain dua kali | 8,68 | 8,35 | **tidak muat** | muat, sisa 1,3–1,6 |
| Terburuk menurut kode: tiap bagian 9 panggilan (3 percobaan asli + 3 per paruh), yang lain 3 kali | 20,4 | 20,8 | tidak muat | **tidak muat** |

Jadi: gerbang `faktaReportNeedUsd` (USD 7,016, `call-table.ts:265-268`) masih cukup bila **setiap** bagian terpecah, tetapi nyaris. Ia tidak cukup bila pecahan ditambah pengulangan lain. Batas pesanan USD 10 (`resume.ts:18`) cukup untuk kasus wajar itu. Kasus terburuk tidak muat di mana pun, tetapi uang tetap aman: setiap panggilan mereservasi dulu, dan batas pesanan menolak sebelum kirim (`order_limit`, pesanan menunggu Yasir; `runner.ts:1006-1008`). Pembangun sudah menulis bahwa tabel biaya dengan pecahan menyusul (`call-table.ts:158-163`). Itu harus ada sebelum izin AC-07, karena arahan Astra butir 4 meminta perkiraan yang memuat pecahan.

## 5. Batas harian dan putus waktu

Tidak ada perulangan tanpa batas dan tidak ada rekaman tanpa batas, dalam satu kali Lanjutkan.

| Kejadian | Batas | Rekaman paling banyak |
| --- | --- | --- |
| Batas harian atau buku biaya tak terbaca | 3 tunggu, lalu `daily_limit` (`fakta-report.ts:635`, `:939`) | 6 (tes `:1883-1903`) |
| Putus waktu | 1 kali, lalu `model_timeout`; langkah berikutnya tidak mengirim (`:930`) | 2 |
| Galat teknis atau jawaban tak terbaca | 3 percobaan (`:938`) | 6 |
| Terpotong | 1 (L3, L5, paruh), atau 2 (panggilan kecil), atau pecah sekali (bagian) | 2–4 |
| `order_refused` | langsung ke Yasir (`:1019`) | 2 |
| `order_limit` | dilempar ke runner, yang menahan pesanan (`:1018`) | 2 |
| Proses mati di tengah panggilan | dihitung satu percobaan; catatan `terputus` ditulis sekali per percobaan (`:728-773`) | 2 |

Putus waktu mencatat batas reservasi sebagai taksiran biaya, bukan USD 0 (`:1022-1030`; tes `fakta-report.test.ts:1689-1720`). Adaptor tidak punya pengulangan sendiri, dan `timed` mengubah galat batas waktu menjadi `ModelTimeoutError` (`fakta-models.ts:112-126`).

Semua hitungan dimulai lagi sesudah Lanjutkan (`:671-672`). Itu sengaja, dan dibatasi oleh tangan Yasir. Lihat catatan 1.

## 6. Syarat E5a

| Syarat (`90-fable-pr268.md:137-142`) | Status |
| --- | --- |
| 1. Bacaan "80% batas waktu" tertulis | Selesai: 192 detik, di spec (`SPEC.md:438-441`) dan `call-table.ts:297-298` |
| 2. Ganti "gandakan jatah" | Selesai: bagian dipecah, L3/L5 menunggu, jatah dijaga `faktaMaxTokens` (`call-table.ts:316-319`) |
| 3. Taksiran biaya pada putus waktu | Selesai |
| 4. `order_refused` ke Yasir; tunggu harian berbatas | Selesai |
| 5. GLM kosong di batas token = terpotong | Selesai (`providers.ts:505-515`, `fakta-models.ts:176-185`) |
| 6. Tes "kartu tanpa `mentah`" | Selesai (`fakta-report.test.ts:1905`) |

## 7. Catatan

Tidak menahan penggabungan.

**1. Sesudah Lanjutkan, bagian yang sudah diketahui terpotong dikirim utuh lagi.** Keputusan "pecah" hanya hidup di hitungan `cuts`, dan hitungan itu mulai dari nol sesudah Lanjutkan. Saya buktikan dengan tes sementara: bagian 1 terpotong, paruh b terpotong, pesanan menunggu, Lanjutkan. Urutan panggilan sesudahnya: `bagian-1` (utuh, dibayar lagi), `bagian-1b`, `koreksi-bagian-1`, dan seterusnya. Paruh a dibaca dari simpanan, jadi hasilnya benar. Ruginya satu panggilan bagian (±USD 0,42–0,46 dan sampai 192 detik) tiap Lanjutkan. Hal yang sama berlaku untuk putus waktu dan L3/L5 terpotong: Lanjutkan mengirim permintaan yang sama sekali lagi. Untuk putus waktu ini sengaja dan ada tesnya (`fakta-report.test.ts:1721-1728`). Usul sebelum AC-07:

- untuk kebijakan `split`, hitung `cuts` tanpa batas Lanjutkan, agar bagian yang pernah terpotong langsung dipecah;
- ubah teks kartu `model_cut` dan `model_timeout` (`ReviewCardView.tsx:1141-1144`). Sekarang tertulis "tidak dikirim ulang", padahal Lanjutkan mengirimnya lagi. Tulis terang: "Lanjutkan akan mengirim permintaan yang sama sekali lagi."

**2. Tabel biaya belum memuat pecahan** (bagian 4). Gerbang 7,016 hanya menyisakan USD 0,06–0,18 bila keempat bagian terpecah. Perbarui sebelum izin AC-07.

**3. Dua celah kecil di tes.**

- Tes pemulihan tidak menghidupkan runner sesudah putus PDF dan putus email (bagian 3). Sudah saya uji sendiri dan aman; tinggal dimasukkan.
- Tes pecahan memakai paruh kedua yang kosong (`fakta-report.test.ts:950-951`). Belum ada tes untuk gabungan dua paruh yang sama-sama berisi temuan dan saran, dan isi yang diterima koreksi tidak diperiksa.

**4. Catatan `terputus` bisa salah label.** Bila jawaban datang tetapi pembacanya melempar galat selain "tak terbaca", tidak ada catatan gagal yang ditulis, dan langkah berikutnya menandainya "proses berhenti" dengan taksiran biaya, padahal biayanya sudah pasti di buku biaya (`fakta-report.ts:1050-1056`, `:728-773`). Juga, pesanan sintetis yang terputus mendapat taksiran dolar karena adaptor sintetis tetap menyebut nama model (`fakta-models.ts:155`). Keduanya hanya soal tampilan di kartu.

**5. Hal lama yang tetap berlaku untuk AC-07.**

- Penjaga jatah memakai kecepatan Opus (100 token per detik) juga untuk GLM di L3. Kecepatan GLM belum pernah diukur di mesin; AC-07 yang mengukurnya.
- Pesanan dari data tersimpan tetap membuat satu panggilan model di paruh data (`analyst brands`, tampak di `mesin.md`), dengan reservasi dan gerbangnya sendiri (`pipeline.ts:621-631`). Ini bukan DataForSEO atau Firecrawl, jadi AC-07 tetap terpenuhi, tetapi masukkan ke tabel biaya.
- Bila ada pesanan fakta live lama yang masih menunggu, Lanjutkan kini menjalankannya di jalur baru dengan model berbayar (dengan reservasi dan batas pesanan). Periksa antrean sebelum menyalakan apa pun.
