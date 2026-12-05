# Brief: peta perjalanan dan risiko laporan klinik E5 (5 Desember 2026)

Untuk: agen pemeta (Opus, effort tinggi), lalu Astra (Codex) dan Fable sebagai peninjau.
Dari: sesi Opus yang membangun Spec 031 di engine (atas nama Yasir, pendiri Nuave).

## Kata-kata Yasir (apa adanya)

> Saya jengah karena berkali-kali percobaan memunculkan masalah yang unpredictable.
> Saya ingin kita bisa mengantisipasi di mana potensi masalah terjadi, lalu menyiapkan solusi
> yang paling efektif dan durable. Saya juga terbuka jika kita harus reframe solusi agar
> masalah tsb tidak muncul in the first place.
> [...] Outcome yang saya harapkan adalah kita punya pemetaan yang jelas dan akurat gimana
> proses audit dimulai dan berjalan hingga diterima pengguna, lalu di mana saja ada risiko,
> seberapa besar risikonya, seberapa reliable dan durable solusi saat ini, apa langkah lanjutan
> untuk menguatkan solusi saat ini atau membuat pendekatan yang solusinya lebih reliable dan
> durable. Sampaikan ke ketiga agen untuk tangkap intensi saya, jangan hanya terjebak pada
> framing saya.

## Intensi yang perlu ditangkap (tafsiran saya; boleh dibantah)

Yasir tidak sedang meminta daftar bug. Ia ingin berhenti "dikejutkan": setiap uji sungguhan
memakan uang dan waktu lalu gagal di tempat yang tidak diduga, dan setiap perbaikan menambah
mekanisme baru (yang bisa gagal lagi). Pertanyaan sebenarnya:

1. Apakah pendekatan sekarang (rantai panjang langkah model berbayar, satu langkah per menit,
   penjaga berlapis yang menahan laporan) pada dasarnya bisa diandalkan untuk menghasilkan
   laporan standar emas secara konsisten, terukur, dan dengan biaya ≤ USD 5 per pesanan?
2. Kalau tidak, bagian mana yang perlu dirancang ulang supaya kelas masalahnya hilang, bukan
   ditambal satu per satu? (Contoh pola yang sudah terlihat: perkiraan biaya yang meleset,
   batas waktu jaringan, pemeriksa model yang tidak stabil, hitungan yang dikerjakan model
   padahal bisa dikerjakan kode, aturan yang menahan laporan karena satu kalimat.)
3. Uji apa yang bisa dijalankan murah (sintetis, rekaman data asli, atau pemutaran ulang
   catatan pesanan) supaya masalah muncul sebelum uji berbayar, bukan sesudahnya?

Jangan hanya memetakan; nilai juga apakah cara kerja kita sendiri (uji langsung di produksi,
perbaikan per insiden) adalah bagian dari masalah.

## Keadaan terbaru (yang mungkin belum terlihat dari dokumen lama)

Mulai dari `README.md`, `docs/NOW.md`, `AGENTS.md`, lalu `specs/031-clinic-report-e5-recipe/SPEC.md`
dan `ISIAN.md`, `docs/DECISION_LOG.md` (entri 4–5 Desember 2026).

- Laporan klinik berbayar (Rp249.000) dibuat dengan resep E5 (Spec 031). Resep ini masuk
  engine lewat PR #249 (digabung 4–5 Des), lalu PR #250 dan #251 (lanjutkan pesanan uji,
  batas uji, pemeriksa streaming, dua kali perbaikan lembar, varian nama). PR #251 lulus
  tinjauan Fable dan menunggu CI saat brief ini ditulis.
- Resep hanya berjalan untuk pesanan uji dari `/uji/klinik` (kotak "Laporan resep E5"). Pesanan
  pelanggan di v2.nuave.ai belum memakai resep ini; penyambungannya (M4.4) belum dibangun,
  termasuk email "laporan sedang diperiksa ulang" dan tombol lepas laporan untuk Yasir.
- Alur engine (baca kodenya, jangan percaya ringkasan ini):
  - `src/app/api/clinic-orders/route.ts` (pesanan uji), `src/lib/orders/runner.ts` (cron, satu
    langkah per menit, `CLINIC_STEP_MS`, `MAX_CLINIC_STEP_ERRORS`, `failClinicOrder`),
    `src/lib/orders/store.ts` (tenggat, hold biaya), `src/lib/spending/*` (buku biaya, batas
    per pesanan dan harian).
  - `src/lib/clinic-report/pipeline.ts`: peta situs, halaman, penjaga wilayah (`region.ts`),
    18 pertanyaan beku (`questions.ts`), 90 jawaban ChatGPT + 90 Google (DataForSEO lewat
    `src/lib/checks/*`), merek (Opus), hitungan (`count.ts`), volume, profil, logo, lalu
    `recipe-data.ts` (urai jawaban dengan GLM, pilih dan baca halaman dengan Firecrawl,
    `recipe-evidence.ts` menyusun paket bukti).
  - `src/lib/clinic-report/recipe-report.ts` (lewat `report-steps.ts`): L1 Opus (rencana,
    lembar 1–7, 8–12, paket bukti di cache 1 jam), L2 pemeriksa kode + Qwen dua putaran,
    perbaikan Opus maksimal dua kali, L3 penulis GLM 5.3 Flash (dua panggilan streaming),
    L4 periksa, L5 penyunting Opus, L6 periksa akhir (tanda apa pun menahan), L7 rakit
    (Lampiran B, tiruan Ringkasan AI Google), lalu PDF dan email (`runner.ts`,
    `src/lib/orders/report-pdf.ts`, `mail.ts`, `src/app/r/*`).
  - `providers.ts` (Cheaper Inference, Anthropic, Firecrawl, batas waktu, perkiraan biaya
    sebelum panggilan, streaming), `call-table.ts` (harga), `records.ts` (`clinic_records`,
    satu catatan per potongan, ditulis sekali, batas 1,5 juta karakter), `resume.ts`.
- Aturan menulis: skill `.agents/skills/laporan-klinik/` (`aturan-tulis.md`), contoh emas
  `docs/content/report/acuan-bahasa/contoh-emas.md`.

## Riwayat uji sungguhan (bukti utama; baca catatannya)

Semua di `experiments/laporan-konsultan/` (E5 manual, M1–M3 sebagai skrip Python, lalu engine):

1. M3 (skrip, Nirmala): rantai penuh jalan, sekitar USD 4,5; pembaca kedua menilai BELUM
   karena 3 kesalahan isi. `m3-nirmala/README.md`.
2. Pesanan engine pertama NV-TG9QQZ (5 Des): data lengkap, lembar L1 jadi, berhenti
   `order_limit` di perbaikan L2 karena perkiraan biaya menganggap paket cache ditulis ulang
   (USD 1,9 vs sisa 1,29); satu putaran Qwen 524. Biaya nyata 3,71; total kalau lanjut ~5,2.
   `m4/37-diskusi-lanjut-uji.md`.
3. Pesanan lanjutan NV-924VFT: L2 menemukan 4 kesalahan nyata (hitungan nama "Klinik Gigi
   Nirmala" tidak terhitung kode), Opus memperbaiki (USD 1,51 karena cache dingin),
   pemeriksaan ulang: satu putaran 524 lagi + satu tanda nyata ("hanya ketika ia membaca
   situs Anda"); ditahan sesuai aturan. `m4/38-lanjutan-tertahan-l2.md`.
4. Kedua pesanan mengirim email "gagal" umum ke Yasir; laporan belum pernah sampai.
5. Uji streaming Qwen langsung: aman (byte pertama 3 dtk, jeda terlama 1,8 dtk, 118 dtk).
   `m4/uji-stream-qwen.py`.

Basis data produksi (D1 `nuave-v2-spend`) bisa dibaca lewat alat D1 di sesi utama, tidak di
sesi kalian. Kalau perlu angka dari sana, tulis pertanyaannya di laporan; sesi utama akan
menjawab.

## Tugas

### Bagian 1 (agen pemeta)
Baca repo dengan teliti dan petakan perjalanan ujung ke ujung: dari formulir (uji dan, untuk
masa depan, pesanan pelanggan berbayar) sampai pemilik klinik membuka laporan dan PDF. Untuk
setiap langkah: apa yang terjadi, siapa yang menjalankan (kode, model, layanan luar), apa
yang disimpan, batas waktu dan biaya, dan apa yang terjadi kalau gagal. Lalu daftar setiap
titik risiko: penyebabnya, seberapa mungkin, akibatnya bagi pelanggan dan biaya, bukti dari
riwayat uji, penjaga yang ada sekarang, dan seberapa andal penjaga itu. Sebut file dan baris.
Bedakan yang Anda verifikasi di kode dari dugaan.

Tulis hasilnya ke `experiments/laporan-konsultan/m4/40-peta-risiko.md` (bahasa Indonesia
sederhana, untuk dibaca Yasir; istilah teknis dijelaskan).

### Bagian 2 (peninjau)
Minta Astra dan Fable meninjau peta itu secara independen, dengan membaca repo sendiri, bukan
hanya peta:
- apakah peta akurat dan lengkap (risiko yang terlewat, yang dibesar-besarkan);
- untuk setiap risiko: kecil dan bisa diatasi dengan penjaga yang ada atau perbaikan kecil,
  atau besar dan belum punya solusi yang andal sehingga pendekatannya perlu dipikir ulang;
- pendekatan alternatif yang membuat kelas masalah tertentu tidak muncul sama sekali.

Cara memanggil:
- Astra (langganan Codex Yasir), dari shell sesi ini:
  `codex exec resume 01a239df-baa1-7090-95a7-72d1d8ec2b7c --skip-git-repo-check -m gpt-6.2-astra -c model_reasoning_effort=high -o <berkas-keluaran> "<permintaan>"`
  (sesi Astra itu sudah mengenal proyek ini). Beri waktu sampai 15 menit.
- Fable (langganan Anthropic akun ini): alat Agent dengan `model: "fable"`.
Simpan jawaban mereka ke `40-astra.md` dan `40-fable.md`. Kalau ada perbedaan pendapat yang
penting, boleh satu putaran tanya-jawab lagi.

### Bagian 3 (agen pemeta)
Tulis `40-kesimpulan.md`: perjalanan singkat, tabel risiko (besar/kecil, keandalan solusi
sekarang, sepakat/tidak di antara ketiga agen), dan langkah lanjutan yang disarankan, dibagi:
(a) penguatan solusi sekarang, (b) perubahan pendekatan bila perlu, (c) cara uji murah
sebelum uji berbayar berikutnya. Beri rekomendasi tegas, bukan survei.

## Batasan
- Jangan mengubah kode di `src/`, jangan push ke cabang selain `claude/keen-mayer-7vl4qz`,
  jangan membuat PR, jangan menyentuh basis data atau layanan berbayar selain memanggil
  Astra dan Fable. Hanya tulis berkas di `experiments/laporan-konsultan/m4/`.
- Jangan menulis ID model Claude (misalnya `claude-...`) di berkas yang akan di-commit; nama seperti Opus, Fable, Qwen boleh.
- Bahasa Indonesia sederhana di semua berkas untuk Yasir.
