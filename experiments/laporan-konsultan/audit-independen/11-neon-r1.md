### 1. Diagnosis akar masalah

Kegagalan berulang (kehabisan memori 128 MB, batas waktu, `order_limit`, pemeriksa model terlalu ketat, laporan mekanis) hanyalah **gejala**. Ada empat **akar masalah**:

1. **Tempat menjalankannya salah.** Audit berat (merayapi sampai 100 halaman situs, 180 permintaan DataForSEO, 140 panggilan urai GLM, lalu 16 panggilan LLM berurutan) dipaksa berjalan di Cloudflare Workers dengan jadwal 1 langkah per menit ([wrangler.jsonc](wrangler.jsonc#L15-L17), [runner.ts](src/lib/orders/runner.ts#L198-L231)) yang dibatasi 128 MB RAM dan 240–300 detik per langkah. Demi mengakali batas ini, mesin harus memecah penyusunan laporan menjadi 16 panggilan kecil ([urutan.ts](src/lib/clinic-report/emas/urutan.ts#L362-L494)), memuat ulang seluruh kasus beku dari D1 di *setiap* langkah ([langkah.ts](src/lib/clinic-report/emas/langkah.ts#L304-L325)), dan bahkan menulis pemindai khusus untuk menyaring 22,5 juta karakter HTML di NV-ZQB3UF ([halaman.ts](src/lib/clinic-report/emas/halaman.ts#L7-L18)).
2. **Menumpuk mesin baru tanpa membuang yang lama.** Dalam 3 minggu lahir 5 jalur laporan, dan 4 mesin masih hidup berdampingan di `src/lib/clinic-report/` ([intake.ts](src/lib/clinic-report/intake.ts#L16)): total **38.147 baris kode produksi** (77.812 baris termasuk tes), termasuk 9.776 baris di `emas/` dan ~10.000+ baris jalur `fakta-*` yang sudah dimatikan. Semakin tebal kodenya, semakin sering tambalan satu masalah memicu bug baru.
3. **Pengaman berlebihan justru mematikan pesanan.** Di [langkah.ts](src/lib/clinic-report/emas/langkah.ts#L161-L183) ada 20 kode berhenti (`KodeTunggu`). Plafon cadangan dihitung super-pesimis (1 byte = 1 token, [biaya.ts](src/lib/clinic-report/emas/biaya.ts#L266-L276)) dan setiap perubahan kode/deploy membatalkan hasil langkah sebelumnya sehingga langkah berbayar harus diulang dari awal ([langkah.ts](src/lib/clinic-report/emas/langkah.ts#L527-L532), [langkah.ts](src/lib/clinic-report/emas/langkah.ts#L620)). Akibatnya: uang keluar, laporan gagal terbit.
4. **Rantai AI boros dan tidak perlu.** Di uji terbaik Nirmala (commit `05cd90a`, USD 4,73, 16 panggilan, [SPEC.md](specs/032-clinic-report-code-owned-facts/SPEC.md#L289-L328)), **63% kalimat laporan akhir sama persis dengan lembar penyelidik Opus**. Artinya kita membayar Opus USD 3,42 untuk menulis lembar yang sudah hampir jadi, membayar GLM 5 kali untuk menyalin 63%-nya, lalu membayar Opus lagi USD 1,15 untuk menyunting balik. Total biaya ~USD 6/laporan (~Rp96.000) juga terlalu berat untuk harga jual Rp249.000.

---

### 2. Vonis arah

**Tinggalkan mesin laporan yang sekarang** (`emas/`, `fakta-*`, `recipe-report.ts`, `report-steps.ts`) dan hentikan memaksa pembuatan laporan AI di dalam Cloudflare Workers.

**Yang layak dipakai ulang:**
- Website `v2.nuave.ai`: formulir, status pesanan, halaman baca laporan, antrean tinjau Yasir, email Resend, dan pencatat biaya D1.
- Pengambil data DataForSEO (`checks/chatgpt.ts`, `checks/google.ts`, terbukti 180/180 berhasil di [41-kesimpulan-batch-nirmala.md](experiments/laporan-konsultan/m4/41-kesimpulan-batch-nirmala.md#L37)) dan pembaca halaman Firecrawl.
- Penghitung fakta berbasis kode (`count.ts`, `fact-book.ts`, `answer-text.ts`) serta pembentuk tabel dan Lampiran B.
- Panduan gaya [`aturan-tulis.md`](.agents/skills/laporan-klinik/aturan-tulis.md) dan [`contoh-emas.md`](docs/content/report/acuan-bahasa/contoh-emas.md).

---

### 3. Rancangan dari first principle

**Di mana dijalankan:**
- **Cloudflare Workers** hanya untuk web, formulir, antrean tinjau, dan halaman laporan.
- **Satu layanan Node.js kecil** (VPS murah ~Rp100rb/bulan atau container 1–2 GB RAM) khusus menjalankan pekerjaan audit. Tidak ada batas 128 MB, tidak perlu cron 1-langkah-per-menit, satu pesanan selesai dalam 5–10 menit.

**Langkah kerja (2 tahap terpisah, data sekali beli):**
1. **Tahap Data (disimpan permanen, tidak pernah diulang):**
   - Ajukan **12–18 pertanyaan × 3 kali** (bukan 5 kali) ke ChatGPT dan Google via DataForSEO.
   - Baca **15–20 halaman kunci saja** (beranda, harga, lokasi, asuransi, halaman yang dikutip AI, 3–5 halaman pesaing) sebagai teks ringkas. **Hapus** crawl 100 halaman HTML mentah dan **hapus** 140 panggilan `recipe-parse` GLM ([40-data-produksi.md](experiments/laporan-konsultan/m4/40-data-produksi.md#L13-L14)).
   - Kode menghitung semua angka, daftar pesaing, kutipan penting, dan merakit **paket fakta ringkas** (<100 KB).
2. **Tahap Laporan (cukup 1–2 panggilan LLM, bukan 16):**
   - **Panggilan 1 (Sonnet 5.5 atau Opus 5.5):** membaca paket fakta ringkas + `aturan-tulis.md` + contoh format, langsung menulis laporan utuh (~1.800–2.200 kata) dalam **1 panggilan**.
   - **Panggilan 2 (opsional, GLM 5.3 Flash):** hanya merapikan gaya bahasa Indonesia agar mengalir, dilarang mengubah angka. (Jika Panggilan 1 sudah cukup enak dibaca, lewati.)
   - **Perakitan kode:** menyisipkan tabel angka, Lampiran B (berkas terpisah), dan daftar catatan fakta untuk Yasir (bukan pemblokir).

**Biaya per laporan:**
- Data (DataForSEO 3× + 15 halaman Firecrawl): **~USD 0,45–0,65**.
- Laporan (1 panggilan Sonnet ~USD 0,40 atau Opus ~USD 0,90 + opsional GLM USD 0,02): **~USD 0,45–0,95**.
- **Total: ~USD 0,90 – USD 1,60** (hemat ±75% dari USD 6).

**Jika satu langkah gagal:**
- Jika Tahap Data sudah selesai, data mentah terkunci. Gagal di Tahap Laporan **hanya mengulang 1 panggilan LLM** (~USD 0,50) — tidak pernah beli data ulang dan tidak dibatalkan oleh perubahan kode.
- Jika LLM tetap gagal, kode tetap bisa menerbitkan **laporan dasar otomatis** (tabel angka + pesaing + kutipan) agar pesanan tidak pernah kosong.

---

### 4. Standar emas

Contoh emas 5.107 kata dengan 9 temuan investigatif mendalam — termasuk membaca spanduk gambar secara manual ([contoh-emas.md](docs/content/report/acuan-bahasa/contoh-emas.md#L397)) — **tidak realistis dicapai 100% otomatis secara murah dan andal**.

**Versi realistis yang tetap layak jual Rp249.000** (sejalan dengan catatan Yasir bahwa separuh panjangnya boleh asal rasanya tetap, [acuan-bahasa/README.md](docs/content/report/acuan-bahasa/README.md#L81-L82)):
- **1.800–2.200 kata**, tetap memakai kalimat pendek, mengalir, dan ada "so what".
- **5 bagian inti:** (1) Pengantar singkat cara kerja AI + jawaban singkat; (2) Posisi klinik (tabel kode + ringkasan); (3) **3 temuan utama** paling berdampak (bukan 9); (4) Pesaing teratas & bedanya (tabel kode + 3 poin); (5) **3 langkah pertama** + 2 hal yang ditunda dulu.
- Lampiran pertanyaan-jawaban lengkap sebagai berkas terpisah buatan kode.
- Untuk 10 pelanggan pertama, Yasir tetap meninjau 5 menit sebelum klik Kirim.

---

### 5. Tiga langkah berikutnya

1. **Bekukan semua uji berbayar di website dan hentikan porting `emas/` (Biaya: USD 0).**
   - *Bukti:* Saklar `NUAVE_RESEP_EMAS` mati; data mentah Nirmala dan NV-ZQB3UF yang sudah dibeli diekspor ke komputer lokal.
2. **Buat skrip lokal ~250 baris untuk rancangan 1–2 panggilan di atas data tersimpan Nirmala & NV-ZQB3UF (Biaya: maks USD 2 total).**
   - *Bukti:* Uji baca buta oleh Yasir membandingkan hasil 1–2 panggilan (~USD 0,50–1,00) melawan laporan Nirmala 8 Desember (16 panggilan, USD 4,73). Syarat lanjut: Yasir menyatakan layak dijual Rp249.000.
3. **Jalankan skrip itu sebagai worker Node.js kecil di luar Cloudflare Workers, sambungkan ke D1 dan halaman laporan `v2.nuave.ai` (Biaya: USD 0 untuk uji sintetis, lalu maks USD 2 untuk 1 uji nyata).**
   - *Bukti:* 5 uji sintetis (termasuk situs besar 100 halaman dan simulasi gagal di Tahap 2 lalu lanjut ulang tanpa ulang Tahap 1) lulus tanpa OOM; baru setelah itu 1 pesanan nyata.

---

### 6. Pertanyaan untuk agen pekerja / Opus

1. **Untuk agen pekerja:** Mengapa di `emas/langkah.ts` seluruh kasus beku dan 100 halaman mentah dimuat ulang di tiap tick cron (dan hasil langkah hangus tiap ganti versi build), alih-alih menyimpan satu paket fakta ringkas sesudah tahap data?
2. **Untuk agen pekerja:** Apakah data mentah pesanan `NV-ZQB3UF` di D1 sudah utuh (berapa jawaban ChatGPT/Google tersimpan dan berapa biaya yang sudah keluar), sehingga bisa dipakai uji lokal tanpa biaya data lagi?
3. **Untuk Opus / Yasir:** Apakah ada kendala yang mewajibkan proses audit tetap di dalam Cloudflare Workers, atau boleh memakai satu layanan Node.js kecil terpisah? Dan apakah Yasir bersedia menguji versi ringkas **3 temuan (~2.000 kata)** secara buta sebelum menulis kode website lagi?
