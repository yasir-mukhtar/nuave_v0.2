# Brief sesi: pendekatan baru untuk alur audit dan pembuatan laporan klinik

Dari: sesi Opus 4–5 Desember 2026 (Spec 031, resep E5), atas permintaan Yasir, pendiri Nuave.
Bahasa untuk Yasir: Indonesia sederhana, tanpa istilah teknis yang tidak dijelaskan.

## Permintaan Yasir (kata-katanya)

> "Buatkan sesi baru untuk secara khusus membahas bagaimana mengubah pendekatan agar alur audit dan report generation di website bisa reliable durable scalable [...] tujuan sesi tersebut adalah benar-benar mencari, mendetailkan, mendefinisikan, menguji solusi pendekatan yang lebih durable, efektif, efisien."

Sebelumnya ia berkata: "Saya jengah karena berkali-kali percobaan memunculkan masalah yang unpredictable. [...] Saya juga terbuka jika kita harus reframe solusi agar masalah tsb tidak muncul in the first place. [...] Tangkap intensi saya, jangan hanya terjebak pada framing saya."

Ia sudah letih mengikuti hal teknis yang tidak berbuah. Ia menilai dari hasil: laporan yang benar sampai ke pemilik klinik, berulang kali, tanpa kejutan.

## Fakta

- **Produk:** laporan AI visibility untuk klinik gigi, Rp249.000 (sekitar USD 15). Dibuat dari 18 pertanyaan × 5 kali ke ChatGPT dan Google (DataForSEO), situs klinik (Firecrawl), dan model AI (Opus menyelidik, GLM menulis, Qwen memeriksa). Standar mutunya "contoh emas" (`docs/content/report/acuan-bahasa/contoh-emas.md`) dan skill `.agents/skills/laporan-klinik/`.
- **Satu-satunya laporan yang disukai Yasir** dibuat semi-manual (E5 Orange, `experiments/laporan-konsultan/e5-orange/`).
- **Engine (Spec 031, resep E5)** sudah di produksi lewat PR #249, #250, #251, hanya untuk pesanan uji di `/uji/klinik`. Pesanan pelanggan di v2.nuave.ai belum memakainya.
- **Batch uji Nirmala, 5 Desember:** tiga pesanan engine (NV-TG9QQZ, NV-924VFT, NV-P93ZQN), total USD 6,74, **tidak ada laporan terkirim lewat engine**. Ketiganya berhenti di L2 (pemeriksaan lembar temuan). Rinciannya di `experiments/laporan-konsultan/m4/41-kesimpulan-batch-nirmala.md`.
- **Laporan Nirmala akhirnya selesai** di luar engine: lembar temuan tersimpan, jalur skrip M3 dari L3, lalu pembaca kedua (Fable) mencocokkan semua angka dan lebih dari 150 kutipan dengan data mentah lewat skrip. Ia menemukan 3 kesalahan isi yang lolos semua penjaga otomatis. Biaya tambahan USD 0,69. Lihat `experiments/laporan-konsultan/m5-nirmala-selesai/README.md`.
- **Angka produksi** (`m4/40-data-produksi.md`): tahap data 68 menit, L1 selesai di menit ke-78 dari tenggat 120; satu panggilan Opus 262 dari batas 270 detik; biaya nyata jalan normal sekitar USD 5,1–5,7 terhadap batas USD 5; perkiraan biaya sebelum panggilan sekitar dua kali tagihan nyata.

## Masalah yang diketahui, dengan bukti

1. **Fakta ditulis model, lalu model lain dibayar untuk menangkap kesalahannya.** Semua tanda L2 yang benar adalah salah hitung atau salah sumber ("x dari y", siapa mengutip apa). Bukti: `m4/38-*.md`, `m4/41-*.md`, laporan pembaca kedua di `m5-nirmala-selesai/README.md`.
2. **Hitungan kode sendiri bisa salah.** Pola nama `nirmala\s*dental` ikut menangkap alamat situs "nirmaladental.com" di daftar sumber, sehingga 9 dari 70 seharusnya 7 dari 70. Varian "Klinik Gigi Nirmala" tidak terhitung (sebagian ditambal di PR #251, untuk pesanan baru).
3. **Penjaga model menahan laporan tanpa jalan keluar, dan tetap bocor.** Pemeriksa Qwen menahan karena tanda benar maupun tanda palsu. Di NV-P93ZQN dua dari tiga tanda palsu, karena pemeriksa tidak lagi menerima daftar situs yang dikutip (dipotong demi biaya di PR #250). Sebaliknya, laporan M3 lolos pemeriksa dengan 3 kesalahan isi. Laporan yang ditahan sampai ke pelanggan sebagai email "gagal"; belum ada tombol lepas untuk Yasir (M4.4).
4. **Lingkaran periksa-perbaiki tidak menyatu.** Dua putaran perbaikan Opus tidak membuat lembar lolos; setiap putaran membuka tanda baru.
5. **Biaya dan waktu di batas.** Batas USD 5 menghentikan pesanan di tengah (`order_limit`), setelah uang terpakai. Penjadwal satu langkah per menit membuat satu pesanan sekitar 95–110 menit.
6. **Paruh belakang rantai (L3–L7, PDF, email) belum pernah jalan di engine** dengan data nyata.
7. **Cara kerja:** uji berbayar di produksi, perbaikan per kejadian, tiga arsitektur dalam seminggu. Satu uji adalah sekitar 80 langkah berurutan; kegagalan pertama menutupi semua yang di belakangnya. Masalah yang bisa ditemukan gratis dalam lima menit baru ketahuan setelah USD 5 keluar.
8. **Skala:** pertanyaan Yasir "apakah sanggup 1.000 pesanan bersamaan" belum terjawab baik. Contoh batas alat: Firecrawl di paket sekarang hanya 2 halaman sekaligus.

Peta lengkap 26 risiko dan tinjauannya: `experiments/laporan-konsultan/m4/40-peta-risiko.md`, `40-astra.md`, `40-fable.md`, `40-kesimpulan.md`. Diagram sekarang vs usulan: https://claude.ai/artifact/8HpjXAcZXejahwySEM12Sz

## Diskusi yang sudah terjadi

- **Ketiga agen sepakat:** pendekatan sekarang tidak bisa diandalkan menghasilkan laporan standar emas secara konsisten dengan biaya ≤ USD 5 kalau tidak diubah. Stack (DataForSEO, model) bukan masalahnya; DataForSEO mengembalikan 180 dari 180 jawaban. Yang bermasalah adalah pendekatannya.
- **Lima rekomendasi yang disepakati:**
  1. Tidak ada uji berbayar sebelum uji gratis (putar ulang data tersimpan, simulasi biaya dan waktu) lulus.
  2. Hitungan dan sumber kutipan milik kode. Model menulis cerita; setiap "x dari y" harus cocok dengan tabel yang dihitung kode.
  3. Pemeriksa model memberi saran, bukan menahan. Hal kosmetik dibetulkan kode, cek fakta oleh kode tetap keras, keraguan masuk antrean Yasir dengan tombol lepas.
  4. Anggaran diputuskan sebelum L1. Sesudah itu pesanan tidak dibunuh karena biaya.
  5. Arsitektur dibekukan sampai satu laporan terkirim ujung ke ujung.
- **Beda pendapat:** Astra ingin slot fakta penuh (gaya Spec 030) sampai teks akhir; Fable ingin tabel kode yang lebih ringan. Batas 270 detik: Astra menilai besar, Fable kecil.
- **"Should we give up?"** Ketiganya: jangan menyerah pada produk (belum diuji dengan klinik yang membayar), hentikan pendekatan pabrik tanpa sentuhan manusia sebelum ada penjualan. Astra memberi ukuran lanjut: dari lima pemilik klinik, minimal dua membayar dan satu bertindak. Yasir belum memutuskan soal ini.
- **Keputusan Yasir yang berlaku:** target USD 5 dinilai dari biaya nyata, dan pembahasannya ditunda. Pesanan uji resep E5 boleh sampai USD 10 dan 4 jam. Pesanan uji yang gagal dilanjutkan, tidak diulang. Gabung PR bila Fable menyatakan lulus. Alur pelanggan berbayar (M4.4) belum dibangun.

## Arah solusi (awal, untuk diuji, bukan untuk diterima begitu saja)

- **Fakta milik kode:** tabel klinik × pertanyaan, situs × jawaban, kartu, varian nama, dan sumber kutipan dihitung kode dari data mentah, dengan aturan yang mengabaikan tautan sumber.
- **Model hanya menafsir dan menulis**, dengan setiap angka dirujuk ke sel tabel.
- **Penjaga yang membetulkan, bukan membunuh.** Cek fakta kode keras, saran model ke antrean manusia, 10 laporan pertama dibaca Yasir atau pembaca kedua.
- **Uji murah sebagai gerbang:** putar ulang pesanan tersimpan (NV-TG9QQZ dan pesanan Nirmala, Orange, Damessa), simulasi biaya dan waktu dengan ukuran nyata, uji paruh belakang terpisah.
- **Jalur pembaca kedua yang terbukti di Nirmala** (pencocokan skrip terhadap data mentah) bisa jadi bagian produk, bukan hanya alat darurat.
- **Pertanyaan terbuka:** penjadwal dan antrean per penyedia untuk skala; janji waktu ke pelanggan; biaya per pesanan yang layak untuk harga Rp249.000.

## Tujuan sesi ini

Cari, rinci, definisikan, dan uji pendekatan yang lebih andal, tahan lama, efektif, dan efisien untuk alur audit dan pembuatan laporan di website, dari pesanan sampai laporan diterima. Hasil yang diharapkan:

1. **Pendekatan yang dipilih**, dengan alasan dan alternatif yang ditolak. Setiap kelas masalah di atas harus hilang karena rancangannya, bukan sekadar ditangkap penjaga.
2. **Definisi yang bisa dibangun:** alur langkah, siapa mengerjakan apa (kode, model, manusia), data yang disimpan, aturan lulus dan tahan, anggaran dan waktu per tahap, serta janji ke pelanggan.
3. **Bukti dari uji gratis atau sangat murah sebelum ada pembangunan besar.** Contohnya: putar ulang data Nirmala dan Orange dengan tabel kode, ukur berapa kesalahan lembar yang hilang, dan bandingkan dengan laporan Nirmala yang sudah diperiksa pembaca kedua (`m5-nirmala-selesai/hasil/laporan.md`).
4. **Rencana bertahap** sampai satu laporan terkirim ujung ke ujung lewat website, lalu sepuluh, dengan cara menilai mutu dari sampel.
5. **Jawaban jujur soal skala:** apa yang dibutuhkan agar 1.000 pesanan bisa jalan tanpa kejutan.

Ringkasan untuk Yasir dibuat sependek mungkin, dalam bahasa sederhana, dengan rekomendasi tegas.

## Cara kerja

- Mulai dengan membaca `README.md`, `AGENTS.md`, `docs/NOW.md`, `docs/briefs/laporan-klinik-e5-serah-terima.md`, berkas `experiments/laporan-konsultan/m4/39-*` sampai `41-*`, `m5-nirmala-selesai/README.md`, dan `specs/031-clinic-report-e5-recipe/SPEC.md`.
- Kode yang relevan ada di `src/lib/clinic-report/`: `recipe-report.ts`, `recipe-data.ts`, `recipe-evidence.ts`, `count.ts`, `pipeline.ts`, `providers.ts`, `resume.ts`, `call-table.ts`, serta `src/lib/orders/runner.ts`.
- Data produksi bisa diekspor hanya-baca dengan `scripts/clinic-replay/export.sh <id-pesanan>`. Butuh `CLOUDFLARE_API_TOKEN`; id pesanan Nirmala terakhir `b59e09014e51537f7f2fdc930838d247`. Data mentah tidak boleh masuk Git.
- **Libatkan Fable dan Astra** sebagai peninjau independen dan lawan diskusi di setiap keputusan besar. Beri mereka berkas, bukan kesimpulan Anda, kalau yang Anda cari pendapat yang tidak terpengaruh.
  - Fable: alat Agent dengan `model: "fable"`.
  - Astra (GPT-6.2 Astra lewat langganan Codex Yasir): CLI `codex`. Cek dulu `codex --version`; kalau belum ada, pasang `npm install -g @openai/codex@0.172.0`.
  - **Login Codex perlu Yasir.** Jalankan `codex login --device-auth` di latar belakang dengan keluaran ke berkas, lalu kirim tautan dan kode satu kali pakainya ke Yasir dan tunggu sampai tertulis "Successfully logged in".
  - Panggil Astra dengan `codex exec --skip-git-repo-check -m gpt-6.2-astra -c model_reasoning_effort=high -o <berkas> "<permintaan>"`. Simpan id sesi dari keluaran pertama, lalu pakai `codex exec resume <id> ...` supaya Astra mengingat konteks.
- **Uji berbayar hanya dengan persetujuan Yasir dan setelah uji gratis lulus.** Penggabungan PR, deploy, dan perubahan basis data produksi juga perlu persetujuannya.
- Jangan menambal engine sekarang hanya untuk satu pesanan. Sesi ini tentang pendekatan.
- Simpan semua berkas sesi di `experiments/laporan-konsultan/m6-pendekatan/`. Langkah pertama: simpan brief ini di sana sebagai `00-brief.md`.
