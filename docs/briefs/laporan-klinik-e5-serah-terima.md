# Serah terima: laporan klinik E5 (keadaan 5 Desember 2026)

Untuk agen berikutnya yang melanjutkan laporan klinik. Baca ini dulu, lalu
[`specs/031-clinic-report-e5-recipe/SPEC.md`](../../specs/031-clinic-report-e5-recipe/SPEC.md)
dan [`experiments/laporan-konsultan/m4/40-kesimpulan.md`](../../experiments/laporan-konsultan/m4/40-kesimpulan.md).
Yasir menulis dan membaca dalam bahasa Indonesia sederhana; jawab dia dengan cara yang sama.

## 1. Tujuan dan keadaan sekarang

- **Produknya:** laporan AI visibility untuk klinik gigi (Rp249.000, sekitar USD 15).
  Sistem bertanya 18 pertanyaan ke ChatGPT dan Google, masing-masing 5 kali, membaca
  situs klinik dan pesaing, lalu menulis laporan gaya konsultan: di mana klinik
  disebut AI, kenapa, dan tiga hal yang perlu dikerjakan. Standarnya adalah
  laporan E5 Orange yang dibuat setengah manual dan disukai Yasir
  ("Saya suka hasilnya", 4 Desember).
- **Resepnya (E5, Spec 031):** kode menyusun paket bukti; Opus menulis lembar
  temuan (L1); kode dan Qwen memeriksa lembar (L2) dan Opus memperbaikinya; GLM 5.3
  Flash menulis laporan (L3); pemeriksaan (L4); Opus menyunting (L5); pemeriksaan
  akhir (L6); kode merakit lampiran dan tiruan Ringkasan AI Google (L7); email.
  Aturan menulis ada di skill `.agents/skills/laporan-klinik/`.
- **Yang sudah di `main` dan terpasang di v2.nuave.ai:**
  - PR #249: resep E5 di engine, hanya untuk pesanan uji (kotak "Laporan resep E5"
    di `/uji/klinik`). Sejak PR porting 5 (11 Desember 2026), pesanan E5 baru
    ditolak; lihat "Melanjutkan pesanan uji" di bagian 6.
  - PR #250: melanjutkan pesanan uji yang berhenti, batas uji USD 10 dan tenggat
    4 jam, perkiraan cache hangat, pemeriksa L2 dengan kiriman lebih kecil.
- **PR #251 (terbuka, ditahan Yasir sampai peta risiko selesai):** pemeriksa Qwen
  memakai streaming dan diulang saat gangguan teknis, dua kali perbaikan lembar,
  perbaikan tanpa paket cache, varian nama "Klinik Gigi <nama>", pesanan lanjutan
  menyimpan perbaikan dan tanda yang benar, batas USD 10 dihitung per rangkaian.
  Lulus tinjauan Fable, ditambah perbaikan penahan palsu di L6 (F1–F3, F6, F9);
  digabung dan dipasang 5 Desember sore.
- **Yang belum berhasil:** belum ada satu pun pesanan engine yang mengirim laporan.
  Paruh belakang rantai (L3 sampai L7, PDF, email) belum pernah jalan dengan data
  nyata di engine. Pesanan pelanggan sungguhan belum memakai resep ini (M4.4).
- **Batch uji sekarang (Nirmala Dental, Depok, layanan behel, keputusan "memasang iklan"):**
  - NV-TG9QQZ: berhenti `order_limit` di perbaikan L2.
  - NV-924VFT (lanjutan): ditahan di L2.
  - NV-P93ZQN (lanjutan dengan PR #251): ditahan di L2 sesudah dua perbaikan. Dua dari
    tiga tanda terakhir keliru karena pemeriksa tidak lagi menerima daftar situs yang
    dikutip (dipotong `packHead` sejak PR #250); satu tanda wajar tetapi kecil.
  - **Batch selesai dan dihentikan.** Total USD 6,74, tanpa laporan terkirim.
    Kesimpulan lengkap: `experiments/laporan-konsultan/m4/41-kesimpulan-batch-nirmala.md`.
    Langkah berikutnya menurut Yasir: rencana terpisah untuk membenahi pembuatan laporan
    sekali untuk selamanya, di sesi baru.

## 2. Kronologi singkat (4–5 Desember 2026)

1. **E5 Orange** (manual dengan bantuan model): laporan disukai Yasir; 32 komentarnya
   dijadikan aturan di skill `laporan-klinik`
   (`.agents/skills/laporan-klinik/references/komentar-yasir.md`).
2. **Spec 031 disetujui** (4 Des): resep E5 lewat website, ≤ USD 5 per pesanan,
   v2.nuave.ai dengan pengaman (10 laporan pertama ditahan untuk Yasir).
3. **M0–M3** (skrip di `experiments/laporan-konsultan/`): M1 pemeriksa Qwen lulus
   (7 dari 7 jebakan, 0 dari 10 salah tanda); M2 penyelidik lulus pada Orange;
   M3 rantai penuh pada Nirmala sekitar USD 4,5, tetapi pembaca kedua (Fable) menilai
   BELUM karena 3 kesalahan isi (`m3-nirmala/README.md`). Yasir memilih membangun
   perbaikannya ke engine.
4. **M4.1–M4.3** di engine (bukti, langkah L1–L7, isian A, 18 pertanyaan beku,
   penjaga wilayah). Peninjau pertama: FAIL dengan 10 temuan; dibetulkan; peninjau
   kedua: PASS. PR #249 digabung setelah Fable menyatakan PASS.
5. **Uji sungguhan 1, NV-TG9QQZ** (5 Des 08.51 WIB): data lengkap dalam 68 menit, L1
   selesai menit ke-78, lalu ditolak batas USD 5 di perbaikan L2 karena perkiraan biaya
   menghitung paket cache seolah ditulis ulang (perkiraan 1,9 lawan sisa 1,29).
   Biaya nyata USD 3,71. Satu putaran Qwen putus (524).
6. **PR #250** (lanjutkan pesanan, batas uji), digabung setelah Fable PASS.
7. **Uji sungguhan 2, NV-924VFT** (lanjutan, 12.11 WIB): tidak ada panggilan data ulang.
   L2 menemukan 4 kesalahan nyata (hitungan nama "Klinik Gigi Nirmala" tidak
   tertangkap kode), Opus memperbaiki (USD 1,51 karena cache dingin), pemeriksaan ulang
   menemukan satu kalimat yang terlalu yakin ("hanya ketika ia membaca situs Anda")
   dan satu putaran 524 lagi; laporan ditahan sesuai aturan. Biaya USD 1,98.
   **Total rangkaian Nirmala USD 5,69, tanpa laporan.** Rincian di
   `experiments/laporan-konsultan/m4/40-data-produksi.md`, `37-*.md`, `38-*.md`.
8. **PR #251** dibuat (rencana 1–6 yang disetujui Yasir), lulus Fable, lalu ditahan.
9. **Peta risiko ujung ke ujung** oleh agen Opus baru, ditinjau Astra dan Fable
   (bagian 4).
10. **Diskusi "should we give up?"** (bagian 5).

## 3. Keputusan Yasir dalam periode ini

| Tanggal            | Keputusan                                                                                                                                                                |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 4 Des              | Spec 031 disetujui; USD 6,5 untuk M1–M3; pelanggan masuk lewat v2.nuave.ai dengan pengaman.                                                                              |
| 4 Des (sesudah M2) | Paket bukti tidak dipangkas; batas USD 5 per pesanan; panggilan penyelidik dan penulis dipecah; halaman berharga dibaca.                                                 |
| 4 Des (sesudah M3) | Pilihan A: nilai laporan Nirmala apa adanya, bangun perbaikannya ke engine, lanjut M4.                                                                                   |
| 5 Des              | Uji yang gagal dilanjutkan dari catatannya, tidak diulang dari awal.                                                                                                     |
| 5 Des              | Selama uji, pesanan uji resep E5 boleh sampai USD 10 (per rangkaian) dan tenggat 4 jam. Pesanan pelanggan tetap USD 5 dan 2 jam.                                         |
| 5 Des              | Target USD 5 dinilai dari biaya nyata; pembahasan biaya **ditunda sampai backlog uji selesai**.                                                                          |
| 5 Des              | Gangguan teknis pemeriksa tidak dihitung sebagai masalah mutu; lembar boleh diperbaiki dua kali sebelum ditahan (Spec 031 §5 dan §7 sudah diubah di PR #251).            |
| 5 Des              | Pola gabung: "merge kalau Fable bilang PASS" (dipakai untuk #249 dan #250).                                                                                              |
| 5 Des              | PR #251 ditahan sampai peta risiko selesai.                                                                                                                              |
| 5 Des              | **"Selesaikan batch uji terakhir sampai ada kesimpulan yang jelas. Rencana untuk membereskan pembuatan laporan sekali untuk selamanya dibuat nanti, di sesi terpisah."** |

Catatan keputusan resmi: [`docs/DECISION_LOG.md`](../DECISION_LOG.md), entri 4 dan 5 Desember.

## 4. Peta risiko (5 Desember)

Berkas di `experiments/laporan-konsultan/m4/`:

- `39-brief-peta-risiko.md`: brief untuk ketiga agen.
- `40-peta-risiko.md`: perjalanan ujung ke ujung dan 26 risiko, dengan file dan baris.
- `40-astra.md`, `40-fable.md`: tinjauan independen.
- `40-data-produksi.md`: waktu, biaya, dan buku biaya dari D1 produksi.
- `40-kesimpulan.md`: kesimpulan akhir dan tabel risiko.
- Diagram "sekarang lawan usulan" dan penilaian 1.000 pesanan:
  https://claude.ai/artifact/8HpjXAcZXejahwySEM12Sz (pribadi milik Yasir).

**Jawaban ketiga agen:** cara sekarang **tidak** bisa diandalkan untuk laporan standar
emas yang konsisten dengan biaya ≤ USD 5. Empat akar masalah:

1. **Fakta ditulis model.** Opus menulis angka "x dari y" dan memilih kutipan, lalu
   model lain dibayar untuk menangkap dan memperbaikinya.
2. **Penjaga di ujung terlalu galak sekaligus bocor.** Satu tanda di L6 menahan, dan
   laporan yang ditahan sampai ke pelanggan sebagai email "gagal". Di M3, L6 nol tanda
   padahal ada 3 kesalahan isi.
3. **Biaya dan waktu tidak muat.** Jalan normal Nirmala sekitar USD 5,1, sehingga
   penyunting L5 akan ditolak. Data saja 68 menit dari tenggat 120.
4. **Cara uji.** Satu uji berbayar sekitar 80 langkah berurutan; kegagalan pertama
   menutupi semua yang di belakangnya.

**Temuan yang pasti menahan uji berikutnya (Fable, dicek ulang di kode):**

- F1: `missingSections` tidak mengenali judul bernomor seperti "## 8. Lampiran A";
  laporan M3 yang diterima Yasir akan ditahan karena ini.
- F2: contoh emas yang ditiru penulis memuat kata dari daftar `BANNED` ("mutu", "di
  tangan Anda", "pada hari yang sama", "0 dari 3 / 0").
- F3: cek kutipan di L4/L6 menganggap teks di antara dua kutipan pendek sebagai kutipan.
- Juga: F6 jawaban Qwen terpotong dihitung "tidak terbaca"; F7 penolakan batas harian
  ditelan sehingga pesanan berputar sampai tenggat; F8 timeout Opus mengunci sekitar
  USD 1; F9 tanggal jawaban salah di pesanan lanjutan.

**Lima rekomendasi yang disepakati:**

1. Tidak ada uji berbayar sebelum tiga uji gratis lulus: putar ulang paruh belakang
   pada berkas M3; bangun ulang hitungan NV-TG9QQZ dengan kode sekarang (keempat
   kesalahan harus tertangkap kode); simulasi biaya dan waktu. Lalu satu uji
   berbayar paruh belakang saja (sekitar USD 0,9).
2. Hitungan "x dari y" menjadi milik kode (tabel hitungan di paket bukti; setiap angka
   lembar harus cocok dengan selnya).
3. Pemeriksa model memberi saran, bukan veto; kosmetik dibetulkan kode; cek fakta kode
   tetap keras; 10 laporan pertama ke Yasir dengan tombol lepas.
4. Anggaran diputuskan sebelum L1; sesudahnya pesanan tidak dibunuh karena biaya
   (kelebihan dicatat).
5. Arsitektur dibekukan sampai satu laporan terkirim ujung ke ujung.

**Beda pendapat yang masih terbuka:** cara hitungan menjadi milik kode (Astra: slot
penuh ala Spec 030 sampai teks akhir; Fable: tabel ringan, slot penuh hanya bila putar
ulang menunjukkan penulis masih mengubah angka); besar kecilnya risiko batas 270 detik
per panggilan (keduanya sepakat perbaikannya murah: pecah lembar bagian 2 lagi).

## 5. Diskusi "should we give up?" (5 Desember)

Yasir bertanya apakah sebaiknya menyerah: DataForSEO terasa tidak cocok, model tidak
andal menulis laporan personal, dan 1.000 pesanan bersamaan pun belum tercapai.
Jawaban Opus, Astra, dan Fable (independen) sepakat:

- **Produknya jangan dilepas dulu:** belum pernah diuji pada klinik yang membayar.
- **Alatnya bukan masalah:** DataForSEO mengembalikan 180 dari 180 jawaban (11 diulang);
  lembar temuan model kaya dan sebagian besar benar; tanda Qwen benar.
- **Pendekatannya yang bermasalah:** pabrik tanpa sentuhan manusia dan tanpa salah,
  dibangun sebelum penjualan pertama; tiga arsitektur dalam seminggu.
- **Dua minggu ke depan (usulan):** bekukan arsitektur dan uji penuh berbayar; kode
  memegang hitungan; satu laporan terkirim ujung ke ujung; laporan yang diperiksa
  manusia ditawarkan ke pemilik klinik dengan harga penuh.
  - Ukuran Astra untuk lanjut: dari 5 pemilik klinik, minimal 2 membayar dan 1
    benar-benar bertindak. Astra juga mengingatkan USD 5 biaya per laporan dari
    USD 15 harga jual menyisakan margin tipis.
  - Fable mengusulkan pilot manual 3–5 laporan secara paralel. (Catatan: pilot
    berbayar itu diputuskan 26 November, lalu disisihkan 28 November; lihat
    `DECISION_LOG.md`.)
- **Yasir belum memutuskan rencana ini.** Ia meminta menyelesaikan batch uji dulu,
  lalu membuat rencana perbaikan pembuatan laporan di sesi terpisah.

## 6. Cara kerja teknis yang perlu diketahui

**Berkas inti (`src/lib/clinic-report/`):**

- `pipeline.ts`: langkah data per pesanan (peta situs, halaman, penjaga wilayah,
  pertanyaan beku, tanya ChatGPT dan Google, merek, hitungan, volume, profil, logo),
  lalu `recipe-data.ts` (urai jawaban, pilih dan baca halaman) dan `recipe-evidence.ts`
  (paket bukti).
- `recipe-report.ts`: L1 sampai L7, `qwenTwice` (dua putaran pemeriksa), `hold` (tahan),
  `sheetCodeCheck`, `codeCheck`, `missingSections`, `BANNED`.
- `report-steps.ts`: memanggil `recipeReportStep` untuk pesanan resep.
- `resume.ts`: melanjutkan pesanan uji (salin catatan, buang catatan akhir, batas per
  rangkaian).
- `providers.ts`: Cheaper Inference, Anthropic, Firecrawl; batas waktu; perkiraan biaya
  sebelum panggilan; streaming. `call-table.ts`: harga.
- `records.ts`: tabel `clinic_records` (satu catatan per potongan, ditulis sekali).
- `src/app/api/clinic-orders/route.ts` dan `src/app/uji/klinik/ClinicTestForm.tsx`:
  pesanan uji. `src/lib/orders/runner.ts`: cron, satu langkah per menit, email.

**Melanjutkan pesanan uji:** sejak PR porting 5 (11 Desember 2026), `/uji/klinik`
tidak lagi menawarkan resep E5, dan API pesanan uji menolak pesanan E5 baru
(`RECIPE_CLOSED`). Pesanan E5 yang berhenti tetap bisa dilanjutkan lewat kontrol
tersendiri di formulir itu: isi kode uji dan email yang sama dengan pesanan lama,
centang "Lanjutkan pesanan E5 yang berhenti", lalu isi "Nomor pesanan E5" dengan nomor
pesanan itu (misalnya NV-924VFT). Formulir mengirim `recipe: "e5"` bersama
`resume_order`. Kolom situs, nama, dan wilayah tetap wajib diisi, tetapi isinya diambil
dari pesanan lama. Kode uji hanya dipegang Yasir.

**Memantau pesanan:** alat D1 Cloudflare, basis data produksi
`e2bd6ac9-7fd9-4d3a-890c-66fcfecd23ea`. Tabel `orders` (status, `failure_code`,
`deadline_at`), `clinic_records` (setiap langkah per `kind`, `cost_usd`, `ms`; catatan
`call` dan `call-result` berisi model, token, batas biaya, status HTTP), `provider_spend`
(cadangan dan biaya nyata; `held_units` / 1e8 = USD). Menulis ke basis data produksi
butuh izin Yasir.

**Memanggil Astra dan Fable:**

- Astra (langganan Codex Yasir, login ada di mesin sesi ini, bukan di sesi lain):
  `codex exec resume 01a239df-baa1-7090-95a7-72d1d8ec2b7c --skip-git-repo-check -m gpt-6.2-astra -c model_reasoning_effort=high -o <berkas> "<permintaan>"`.
  Jalankan di latar belakang; bisa sampai 15 menit.
- Fable: alat Agent dengan `model: "fable"`. Agen bawaan tanpa alat Agent tidak bisa
  memanggil Fable; tulis promptnya ke berkas dan minta sesi utama menjalankannya.

**GitHub dan CI:**

- Hanya `gh api` (REST). PR draf dibuat, ditandai siap lewat
  `gh api -X POST repos/yasir-mukhtar/nuave_v0.2/pulls/<n>/ccr/ready_for_review`, digabung
  dengan `gh api -X PUT .../pulls/<n>/merge -f merge_method=squash`. Penggabungan dan
  deploy hanya dengan izin Yasir; mode otomatis bisa menolak penggabungan tanpa instruksi
  eksplisit darinya.
- Setiap push membatalkan run CI sebelumnya, jadi "validate" gagal pada komit lama itu
  biasa. Deploy berjalan otomatis dari `main` (job "Deploy to Cloudflare Workers").
  Pratinjau PR tidak punya model sungguhan dan tidak punya cron.
- Cabang kerja: `claude/keen-mayer-7vl4qz`. Jangan force-push. Kalau sebuah PR dari cabang
  ini digabung secara squash, gabungkan `main` kembali ke cabang
  (`git merge -X ours origin/main`, lalu pastikan isi pohon sama) sebelum PR berikutnya.
- Hook Stop meminta setiap berkas yang belum di-commit di-commit dan di-push.
- Pesan komit diakhiri baris Co-Authored-By dan Claude-Session; jangan tulis ID model
  di komit, PR, atau kode.

## 7. Daftar terbuka

1. **Batch uji Nirmala sudah selesai** (lihat `41-kesimpulan-batch-nirmala.md`).
   Berikutnya: sesi perencanaan terpisah. Satu temuan baru untuk rencana itu: pemeriksa L2
   perlu daftar situs yang dikutip per jawaban (ada di paket bukti, dipotong `packHead`),
   atau lebih baik, cek sumber kutipan dikerjakan kode sepenuhnya. Catatan: pesanan lanjutan menyalin `brands`, `counts`,
   dan `recipe-evidence` lama, jadi varian nama belum berlaku untuk Nirmala; Fable
   menyarankan membuang ketiganya saat menyalin supaya dihitung ulang gratis.
2. **Catatan kecil Fable untuk PR #251:** pola nama sendiri perlu dibungkus `(?:…)`
   supaya sorotan di `ClinicReport.tsx` tidak memendek; varian `drg. <nama>` bisa
   menghitung dokter bernama sama di klinik lain; tanda yang diabaikan di perbaikan
   pertama belum diteruskan ke pemeriksaan ulang kedua; pesanan lanjutan bisa meloloskan
   pemeriksaan dengan satu putaran terbaca bila tanda teknisnya dibuang.
3. **Risiko lain di `40-kesimpulan.md`** (R1–R26, F4, F5, F8) belum ditangani.
4. **M4.4:** email "laporan sedang diperiksa ulang", tombol lepas untuk Yasir, sambungan
   ke pesanan pelanggan di v2.nuave.ai, alur ganti wilayah, PDF untuk laporan klinik.
5. **Keputusan biaya** (target USD 5 lawan biaya nyata) setelah backlog uji.
6. **Sesi terpisah** untuk rencana membereskan pembuatan laporan sekali untuk selamanya,
   berangkat dari bagian 4 dan 5.
7. Rencana dua minggu dari diskusi "should we give up?" menunggu keputusan Yasir.
