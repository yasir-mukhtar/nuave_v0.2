Saya sudah membaca standar emas ([contoh-emas.md](docs/content/report/acuan-bahasa/contoh-emas.md)), aturan bahasa laporan, serta laporan Nirmala ([laporan.md](experiments/laporan-konsultan/m5-nirmala-selesai/hasil/laporan.md)). Selanjutnya saya akan menelaah spesifikasi 031–032 dan catatan konsultasi sebelumnya.
Saya sudah menelaah [Spec 031](specs/031-clinic-report-e5-recipe/SPEC.md), [Spec 032](specs/032-clinic-report-code-owned-facts/SPEC.md) beserta amandemen 10–11 Desember, dan rekaman konsultasi sebelumnya. Berikutnya saya akan membedah kode mesin laporan klinik, konfigurasi Cloudflare Worker, serta riwayat perubahan di Git.
Saya telah membedah kode mesin laporan di `src/lib/clinic-report/`, penjadwal Worker, serta catatan keputusan sampai 14 Desember. Sekarang saya memeriksa kartu tinjauan terakhir sebelum menulis laporan audit independen.
Semua langkah pemeriksaan dokumen, kode, dan riwayat keputusan sudah selesai. Berikut hasil audit independen saya.
## 1. Diagnosis akar masalah

Analis kehabisan waktu, pemeriksa Qwen menolak laporan benar, biaya menembus plafon, prosa kaku, hingga memori Worker habis hanyalah **gejala**. Di baliknya ada tiga **akar masalah**:

- **Memaksa pekerjaan batch 80 menit hidup di dalam Cloudflare Worker 128 MB per menit.** Cron di [wrangler.jsonc](wrangler.jsonc#L15-L17) dan [worker.mjs](worker.mjs#L21-L36) memanggil bundel penuh Next.js setiap menit untuk satu langkah ([runner.ts](src/lib/orders/runner.ts#L198-L203)). Karena status tidak bertahan antarlangkah, [kasus.ts](src/lib/clinic-report/emas/kasus.ts#L395-L455) membaca ulang dan menghitung sidik SHA-256 seluruh data mentah di setiap satu dari ~18 langkah laporan. Pada pesanan `NV-ZQB3UF`, 100 halaman HTML (22,5 juta karakter) dibaca berulang kali sampai memori 128 MB jebol ([hemat-memori.test.ts](src/lib/clinic-report/emas/hemat-memori.test.ts#L2-L16)). Bukannya menyimpan ringkasan bersih sekali saja, agen menulis pengurai JSON manual sepanjang 256 baris ([halaman.ts](src/lib/clinic-report/emas/halaman.ts#L136-L256)). Selain itu, selama pesanan berjalan, satu deploy baru saja memicu `emas_build_beda` yang menghentikan pesanan dan memaksa semua langkah berbayar diulang dari nol bila pindah versi ([langkah.ts](src/lib/clinic-report/emas/langkah.ts#L503-L533), [langkah.ts](src/lib/clinic-report/emas/langkah.ts#L618-L622)).
- **Rantai "telepon berantai" 16 panggilan model dengan aturan gagal yang menghanguskan data.** Pada `resep-emas` (commit `05cd90a`, [SPEC.md](specs/032-clinic-report-code-owned-facts/SPEC.md#L289-L330)), paruh laporan saja memanggil model 16 kali berurutan (9 Opus penyelidik USD 3,42, 5 GLM penulis USD 0,16, dan 2 Opus penyunting USD 1,15). Padahal 63% kalimat laporan akhir sama persis dengan lembar Opus. Anda membayar Opus menulis laporan lengkap dalam wujud lembar, menyuruh GLM menyalinnya, lalu membayar Opus lagi menyunting GLM. Sebelum keputusan 14 Desember, rantai sepanjang ini dijaga aturan veto yang mematikan pesanan karena judul lampiran bernomor ([40-kesimpulan.md](experiments/laporan-konsultan/m4/40-kesimpulan.md#L33-L39)), tanda palsu Qwen akibat pemotongan konteks PR #250 ([41-kesimpulan-batch-nirmala.md](experiments/laporan-konsultan/m4/41-kesimpulan-batch-nirmala.md#L18-L33)), atau cadangan biaya pesimistis ([biaya.ts](src/lib/clinic-report/emas/biaya.ts#L23-L42)).
- **Menjawab setiap masalah dengan lapisan baru tanpa membuang yang lama.** Folder `src/lib/clinic-report/` membengkak menjadi 38.147 baris non-tes dari lima generasi sekaligus, termasuk >10.000 baris jalur `fakta-*` yang mati sejak 7 Desember dan ribuan baris upacara internal ([percobaan.ts](src/lib/clinic-report/emas/percobaan.ts), [versi.ts](src/lib/clinic-report/emas/versi.ts), [bukti-pdf.ts](src/lib/clinic-report/emas/bukti-pdf.ts)). Bahkan selisih antara aturan tulis baru dan contoh emas ditambal lewat puluhan `string.replace` di [prompt.ts](src/lib/clinic-report/emas/prompt.ts#L73-L200).

## 2. Vonis arah

**Sederhanakan secara drastis. Pertahankan fondasi pengumpulan data dan buku fakta, tetapi tinggalkan orkestrasi 16 panggilan di Worker serta hapus empat jalur laporan lama.**

Yang layak dipakai ulang:
- Pengambilan data ([pipeline.ts](src/lib/clinic-report/pipeline.ts)), pertanyaan beku ([questions.ts](src/lib/clinic-report/questions.ts)), buku belanja `SPEND_DB`, antrean tinjauan ([release.ts](src/lib/clinic-report/release.ts)), cetak PDF Browser Run, dan email Resend.
- Mesin fakta milik kode, yaitu pembersih jawaban ([answer-text.ts](src/lib/clinic-report/answer-text.ts)), bentuk nama ([name-forms.ts](src/lib/clinic-report/name-forms.ts)), buku fakta ([fact-book.ts](src/lib/clinic-report/fact-book.ts)), tabel fakta ([bahan.ts](src/lib/clinic-report/emas/bahan.ts)), berkas saran ([fakta-berkas.ts](src/lib/clinic-report/fakta-berkas.ts)), perakit tabel serta lampiran, dan penanda fakta ([cek-fakta.ts](src/lib/clinic-report/cek-fakta.ts)) yang hanya memberi catatan.
- Panduan [aturan-tulis.md](.agents/skills/laporan-klinik/aturan-tulis.md) dan [contoh-emas.md](docs/content/report/acuan-bahasa/contoh-emas.md) sesudah diselaraskan langsung di berkasnya.

Yang harus ditinggalkan:
- Empat mesin lama (`analyst.ts`, `checker.ts`, `rules.ts`, `units*.ts`, `report-steps.ts`, `recipe-report.ts`, `fakta-lembar.ts`, `fakta-naskah.ts`, `fakta-report.ts`, `ac07.ts`).
- Pembacaan ulang HTML mentah setiap menit, pengurai JSON manual ([halaman.ts](src/lib/clinic-report/emas/halaman.ts)), penguncian `buildId` commit ([langkah.ts](src/lib/clinic-report/emas/langkah.ts)), dan rantai 16 panggilan.

## 3. Rancangan dari first principle

Pisahkan mutlak **pembelian data** dari **penulisan prosa**. Setelah data dibeli, laporan dasar harus langsung tersedia tanpa satu pun panggilan model tambahan.

1. **Ambil data secukupnya dan simpan satu `case-pack` kecil.** Baca maksimal 30 halaman utama situs klinik dan simpan teks bersih beserta teks `alt` gambar saja, bukan 400 KB HTML mentah per halaman. Ajukan 18 pertanyaan masing-masing 3 kali ke ChatGPT dan Google seperti pada contoh emas asli ([contoh-emas.md](docs/content/report/acuan-bahasa/contoh-emas.md#L15)), ambil profil Google, dan baca maksimal 5 halaman pesaing yang paling sering dikutip. Kode lalu menyimpan satu baris `case-pack` (±200 KB) berisi buku fakta, tabel siap cetak, berkas saran, dan cuplikan bukti, sekaligus merakit **Laporan Fakta Dasar** buatan kode.
2. **Tulis prosa dalam 2 panggilan model saja (target ±2.200 kata).**
   - **Panggilan 1, Analis (Claude Opus 5.5 atau Sonnet 5.5).** Membaca `case-pack` dan menyusun kerangka ~1.000 kata berisi cerita utama, 4 sampai 5 temuan terkuat dengan rujukan bukti, jawaban bagi pemilik, serta 3 prioritas kerja.
   - **Panggilan 2, Penulis (GLM 5.3 Flash, `effort: low`).** Menulis prosa mengalir dari kerangka analis, `aturan-tulis.md`, dan contoh emas. Kode memasang semua tabel dan lampiran, tanpa penyunting Opus dan tanpa pemeriksa model.
3. **Tempat jalan dan biaya.** Tetap berjalan di Cloudflare Worker dan D1 yang sudah ada. Membaca satu baris `case-pack` 200 KB hanya memakan <20 MB memori dan selesai total dalam 15 sampai 20 menit. Biaya per laporan turun ke **USD 1,10 sampai 1,70** (data ±USD 0,65, analis USD 0,40 sampai 0,95, penulis USD 0,03).
4. **Jika satu langkah gagal.** Halaman atau jawaban yang gagal diambil hanya menurunkan penyebut secara jujur. Bila Penulis gagal sesudah 1 ulangan, kode merakit laporan dari teks Analis dan tabel kode. Bila Analis gagal, kartu tinjauan Yasir tetap menerima Laporan Fakta Dasar dan tombol ulang langkah laporan saja dari `case-pack` tanpa membeli data lagi.

## 4. Standar emas

**Standar emas 100% (5.100 kata seperti Lentera) tidak realistis dicapai otomatis penuh secara konsisten.** Naskah [contoh-emas.md](docs/content/report/acuan-bahasa/contoh-emas.md#L1-L7) sendiri adalah gabungan manual draf GLM, potongan Sonnet, koreksi angka, dan pembacaan gambar spanduk oleh manusia ([contoh-emas.md](docs/content/report/acuan-bahasa/contoh-emas.md#L397)). Memaksakan mesin mengejar sisa 20% terakhir itulah yang melahirkan 16 panggilan dan ribuan baris penambal.

Versi sederhana yang realistis dan sangat layak jual Rp249.000:
- **Panjang separuh contoh emas (±2.000 sampai 2.500 kata)** sesuai izin di [README.md](docs/content/report/acuan-bahasa/README.md#L81), ditambah berkas lampiran terpisah.
- **Cukup 3 sampai 5 temuan terkuat** yang buktinya terang, bukan memaksakan 8 sampai 9 temuan yang membuat model menggeneralisasi.
- **Kotak sunting teks langsung di kartu tinjauan** untuk 10 sampai 20 pesanan pertama, sehingga Yasir cukup merapikan 1 sampai 2 kalimat dalam dua menit sebelum menekan Kirim.

## 5. Tiga langkah berikutnya

1. **Hentikan uji berbayar di website dan buktikan `case-pack` ringkas di lokal (USD 0).** Matikan saklar `resep-emas`, periksa pesanan menggantung `NV-AXCNEZ`, dan ekspor data `NV-ZQB3UF`. Buat pembangun `case-pack` (<300 KB, tanpa HTML mentah) dan perakit Laporan Fakta Dasar murni kode. Pembuktian gratis dengan menjalankannya pada data `NV-ZQB3UF` di Node `--max-old-space-size=48` sampai PDF laporan dasar terbuka.
2. **Uji resep "2 Panggilan" di komputer pada data tersimpan (batas keras USD 1,50).** Selaraskan langsung teks `contoh-emas.md` dengan `aturan-tulis.md`, lalu jalankan 1 panggilan Analis dan 1 panggilan Penulis GLM pada `case-pack` Nirmala dan `NV-ZQB3UF`. Pembuktian lulus bila Yasir membaca berdampingan dengan Nirmala 8 Desember dan menilainya layak jual, biaya laporan <USD 0,95, serta waktu model <120 detik.
3. **Sambungkan ke website dan bersihkan jalur mati (USD 0 dulu, lalu maks USD 2,50).** Pasang jalur `case-pack` dan 2 panggilan di runner tanpa pengunci commit `emas_build_beda`, tambahkan kotak sunting cepat di kartu tinjauan, dan hapus empat jalur laporan lama. Buktikan gratis lewat `npm run verify` dan putar ulang lokal sampai PDF tiruan, baru jalankan satu pesanan uji klinik baru dengan plafon keras USD 2,50.

## 6. Pertanyaan untuk agen pekerja

1. Apakah data tahap pengumpulan (`ask-chatgpt`, `ask-google`, `page`, `profiles`) pada pesanan `NV-ZQB3UF` sudah tersimpan lengkap di D1 produksi sehingga dapat diekspor gratis sekarang tanpa memanggil DataForSEO atau Firecrawl lagi?
2. Apa status `NV-AXCNEZ` saat ini di tabel `orders` dan `provider_spend`, dan mengapa jatah USD 10-nya belum dilepas?
3. Apakah pernah diuji laporan separuh panjang (±2.200 kata, 4 temuan) dalam 2 panggilan model, atau pemecahan 16 panggilan semata-mata demi memuat panjang ±5.000 kata di bawah batas 240 detik?
