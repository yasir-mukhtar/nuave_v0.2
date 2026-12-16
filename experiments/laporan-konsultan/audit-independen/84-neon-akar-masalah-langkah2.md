### Akar masalah

Terpotongnya Langkah 2 dua kali berturut-turut bukan sekadar salah tebak angka. Ada tiga cacat struktural, termasuk kesalahan saya sendiri di Tahap 1:

1. **Desain satu panggilan raksasa yang serba hangus.** Di `opus-v2`, satu panggilan Opus dipaksa sekaligus berpikir (mode *adaptive thinking*, yang memakan jatah token yang sama dengan teks jawaban) dan menulis seluruh 8 kartu JSON utuh sepanjang ~19.000 karakter. Jika terpotong bahkan 1% sebelum kurung penutup, JSON rusak, 100% hasil dibuang, dan USD 0,35 langsung hangus.
2. **Konflik insentif antara angka biaya dan batas token.** Di [76-neon-perbaikan-token.md](experiments/laporan-konsultan/audit-independen/76-neon-perbaikan-token.md), saya sudah tahu rumus terukur repo di [biaya.ts](src/lib/clinic-report/emas/biaya.ts#L80-L82) (`3.000 + karakter × 1,07`) membutuhkan **~21.500 token** untuk JSON sepanjang contoh buatan tangan kita sendiri (17.357 karakter rapat; 19.374 karakter berformat). Namun di Tahap 1, saya justru menurunkan `STEP2_MAX_TOKENS` ke **12.000** agar angka cadangan di gladi `--kering` tampak masuk target USD 0,50–0,60. Mengecilkan batas tidak menghemat biaya; ia hanya memotong jawaban dan membakar uang.
3. **Pemeriksaan gratis kita buta terhadap ukuran dan biaya nyata.** `gladi-rakit` hanya memvalidasi JSON buatan tangan tanpa mengecek apakah panjang JSON itu + ruang berpikir muat di `STEP2_MAX_TOKENS`. Sementara `--kering` memakai asumsi terlalu optimistis: `1,85` karakter/token (padahal JSON padat bertokenisasi sekitar `1,55–1,65`), output Langkah 1 hanya `1.100` token (nyata ~`2.000`, USD 0,268 bukan 0,222), dan output Langkah 2 hanya `9.500` token. Akibatnya perkiraan USD 0,49 meleset 25–30%.

---

### Pilihan solusi dan rekomendasi

| Pilihan | Biaya nyata/laporan baru | Risiko gagal | Tambahan kode | Sesuai "sekecil mungkin"? |
|---|---:|---|---|---|
| **(a) Naikkan batas saja** (`STEP2_MAX_TOKENS` ke 24.000) | $0,65–$0,72 | Masih tinggi: tetap satu panggilan raksasa serba hangus bila putus/rusak; cadangan rem membengkak (~$0,95) | ~5 baris | Terlalu kecil sampai membiarkan akar masalah hidup |
| **(b) Pecah Langkah 2 jadi 2 panggilan ber-checkpoint** (2A: Sampul + 4 temuan; 2B: Akurasi + 3 Prioritas + Ditunda + Cek Ulang, keduanya pakai cache S1 hangat; 2B pakai `effort: low`) + pagar ukuran gratis | **$0,62–$0,70** | **Rendah:** tiap panggilan hanya ~8–10 ribu karakter JSON (~40% jatah token); gagal di 2B tidak membuang 2A | ~100 baris | **Ya** (hanya 3 panggilan total, jauh di bawah mesin lama 16 panggilan) |
| **(c) Lanjutkan dari potongan** | $0,75–$0,90 bila terpotong | Tinggi: menyambung JSON terpotong rawan rusak dan bentrok dengan *adaptive thinking* | ~150 baris | Tidak (rapuh) |
| **(d) Batas 32k+ dan *Structured Outputs* API** | $0,67–$0,74 | Sedang: JSON tetap bisa terpotong bila jatah kurang; cadangan rem meledak ($0,64 output saja) | ~160 baris | Kurang (skema ganda) |
| **(e) Hentikan otomatis penuh, balik ke draf + suntingan 15–30 menit** | $0,50–$0,65 | Rendah secara teknis | 0 baris baru | Paling kecil, tetapi melepas target tanpa editor |

**Pilihan terbaik: (b)** — pecah Langkah 2 menjadi **2 panggilan ber-checkpoint (2A dan 2B)** ditambah **pagar ukuran otomatis di gladi gratis** (gladi wajib merah bila perkiraan token contoh JSON melebihi 65% jatah token, dan rasio input JSON dikalibrasi ke `1,6` kar/tok).

---

### Kriteria berhenti (anti roda hamster)

Tetapkan aturan ini **sekarang**, sebelum satu sen lagi keluar:

1. **Batas percobaan & uang untuk PoC:**
   - **Nirmala:** maksimal **1 percobaan lanjutan** memakai checkpoint Langkah 1 yang sudah lunas (batas keras **USD 0,65**). Tidak ada tambalan ronde berikutnya.
   - **Dua klinik lain:** baru dijalankan bila Nirmala lulus, maksimal **1 jalan per klinik** (batas **USD 0,75/klinik**).
2. **Definisi "BERHASIL" (wajib terpenuhi semua pada 3 dari 3 klinik):**
   - Nol kali `max_tokens`, nol `--ulang-langkah`, nol suntingan manual.
   - Lulus 100% pengaman kode (nol salah angka di luar `<mark>`, nol kutipan palsu, nol pelanggaran gaya; paling banyak 1 kartu temuan terbuang otomatis).
   - Biaya nyata tahap laporan **≤ USD 0,75 per klinik**.
   - Yasir berani mengirim ketiga HTML itu langsung ke pembeli (atau untuk 10 pembeli pertama, cukup periksa ≤ 10 menit).
3. **Bila percobaan Nirmala berikutnya gagal lagi → GANTI ARAH, BUKAN TAMBAL:** hentikan kejaran otomatis penuh sekarang juga, luncurkan dengan kartu fakta buatan kode + suntingan cepat Yasir 15–30 menit untuk mengejar 5–10 pembeli berbayar pertama.

---

### Kegagalan berikutnya yang mungkin dan cara menangkapnya gratis

1. **Pagar `guard.ts`/`cekFakta` terlalu ketat pada kalimat asli Opus** (misalnya jam memakai `:`, perbandingan dua sumber dalam satu kalimat, atau frasa perbaikan memicu pembuangan kartu bagus). *Tangkap gratis:* uji `guard.ts` terhadap variasi kalimat sulit dan seluruh contoh emas v2 di `poc.spec.ts`.
2. **Skema JSON meleset** (kurang `buktiId`, jumlah langkah prioritas ≠ 3, angka grafik berupa teks). *Tangkap gratis:* tes skema rusak dan jalur perbaikan 1x untuk kartu inti (`sampul`/`prioritas`) di `poc.spec.ts`.
3. **Kasus klinik dengan 0 kemunculan tanpa nama atau tanpa `recipe-pages`** (klinik uji kedua dan ketiga) memicu pembagian nol di grafik/ubin atau pilihan bukti S1 yang meleset. *Tangkap gratis:* jalankan `gladi-rakit` dan cek bahan otomatis pada paket lokal kedua klinik lain sebelum bayar.
4. **Salah hitung ukuran/biaya terulang.** *Tangkap gratis:* kunci pagar `biaya.ts` (≤ 65% `max_tokens`) dan rasio JSON `1,6` kar/tok ke dalam `gladi --kering` dan `poc.spec.ts`.

---

### Biaya

- **Perkiraan jujur solusi (b) per laporan baru:** **USD 0,62–0,70** (S1 `$0,27` + 2A hangat `$0,23` + 2B hangat `effort: low` `$0,14–$0,18`; plus `$0–$0,06` bila perlu 1 perbaikan kartu).
- **Menyelesaikan Nirmala dari checkpoint S1 (cache dingin):** **USD 0,48–0,60** (masih muat nyaman di sisa saldo global **USD 1,25**).
- **Apakah sisa USD 1,25 cukup untuk Nirmala + 2 klinik lain?** **Tidak.** Total ketiganya butuh sekitar **USD 1,75–2,05** (kurang ~USD 0,55–0,80). Namun jangan menambah plafon dulu: uji 1 kali Nirmala di dalam sisa USD 1,25; baru minta tambahan plafon global +USD 0,85 jika Nirmala benar-benar lulus.

REKOMENDASI: Terapkan solusi (b) — pecah Langkah 2 menjadi 2 panggilan ber-checkpoint dengan pagar ukuran/biaya gratis yang dikalibrasi — lalu jalankan tepat SATU percobaan lanjutan Nirmala (maksimal USD 0,65 dari sisa saldo USD 1,25); jika gagal lagi, hentikan pengejaran otomatis penuh dan beralih ke peluncuran dibantu suntingan cepat.
