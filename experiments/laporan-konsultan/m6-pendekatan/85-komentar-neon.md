# Komentar peninjau luar (gemini-4-neon via CheaperInference) atas pekerjaan terbaru

6 Desember 2026. Dipanggil atas permintaan Yasir. Bahan: SPEC 032, rencana 73, tinjauan Fable 81, arahan Astra 80 dan E4, komentar 82, README contoh, dan kode utama jalur fakta di main 0b5432b (tanpa data mentah klinik). Biaya panggilan USD 0,38.

Catatan Opus: temuan bug label `sintesisPrompt` (fakta-lembar.ts:1982) sudah dicek dan benar; diteruskan ke E4 bersama butir ketahanan L3/L5.

### 1. Apakah laporan akan benar dan berguna?

Desain ini sangat kuat untuk **kebenaran fakta**, tetapi **kegunaannya** bagi pemilik klinik belum terjamin karena belum pernah melihat keluaran model sungguhan dan masih ada aturan yang terlalu kaku atau keliru.

**3 Kekuatan:**
1. **Angka dan tabel milik kode.** `periksa` (`periksa.ts`), `renderRefs` (`fact-refs.ts`), `readNumbers` (`numbers.ts`), dan `rakit` (`fakta-rakit.ts`) menutup habis salah hitung, salah kutip, dan kata mutlak tanpa dasar.
2. **Pencegah saran "sudah dikerjakan".** `buildSearchIndex` (`evidence-table.ts`) mengindeks situs dan teks alt gambar; `cariKlaim`, `firstFinds`, `finalBagian`, dan `terdekat` (`fakta-lembar.ts`) mencegah koreksi menghapus temuan lama serta menampilkan potongan halaman terdekat di kartu.
3. **Pelepasan dan pemulihan aman.** `releaseVersion` dan `resumeFromQueue` (`release.ts`) mengikat kiriman ke satu versi lolos R-08 dan bukti PDF tanpa kirim ganda; `lembarStep` (`fakta-report.ts`) menyimpan tiap langkah L1 agar aman diulang.

**3 Kelemahan:**
1. **Bug label di `sintesisPrompt` (`fakta-lembar.ts`).** `finalBagian` memberi status `"tidak-ditemukan"` (tidak pernah `"lolos"`) pada saran bersih, tetapi `sintesisPrompt` mengecek `s.status === "lolos"`. Akibatnya, semua saran bersih dilabeli "belum dapat dipastikan" saat masuk sintesis dan rawan diturunkan dari prioritas.
2. **Jendela baca L1 sempit.** `evidenceTexts` (`fakta-lembar.ts`) membatasi 40.000 karakter per bagian (maksimal 160.000 dari ~448.000 karakter bukti Nirmala) berdasarkan daftar judul saja (`evidenceList`), berisiko membuat analisis dangkal.
3. **L3/L5 belum tangguh dan terputus dari L1.** Di `step` (`fakta-report.ts`), panggilan `naskah` dan `pembaca` belum punya tulis ulang R-06, penanganan `cut`, atau `SpendCapError`. `suggestionsOf` juga mencocokkan `### Hal N.` secara terpisah dari `SaranHasil` L1.

### 2. Risiko "terlalu aman sampai tidak berguna"

Risiko ini **nyata**, lewat tiga aturan di `fakta-lembar.ts`:
- **`tidakDiManaPun` (`cariKlaim`):** frasa saran "tambah" yang tidak muncul di mana pun di berkas kasus (wajar untuk topik yang memang belum dibahas klinik maupun AI) menjadi `belum-pasti`, lalu disingkirkan dari prioritas oleh `usable` (`rakitLembar`).
- **Saran `ubah` tanpa pencarian (`checkSaran`):** otomatis `belum-pasti`. Bila E4 juga membatasi prioritas `ubah`, saran penting seperti menyamakan jam buka bisa tergusur jika pengecualiannya terlalu sempit.
- **Regex `ABSENCE` (`absenceIn`):** kata wajar ("belum jelas", "kurang lengkap") bisa membuang kalimat analisis berguna. `periksa` hanya mengecek judul bagian lewat `missingSections` (`recipe-report.ts` tidak disertakan, sehingga cek isi minimal tidak bisa saya pastikan).

**Cara mengukur sebelum uji berbayar:** jalankan putar ulang memakai variasi contoh dan parafrase (termasuk topik jarang dan saran `ubah`), lalu ukur rasio kalimat dibuang, jumlah tanda palsu `absenceIn`, dan apakah 2–3 prioritas konkret tetap bertahan; siapkan juga skrip sampel 20 fakta acak agar evaluasi AC-07 objektif.

### 3. Ketahanan saat model sungguhan dipakai

- **Format JSON:** `json` (`fakta-lembar.ts`) dan `lembarStep` sudah mengulang hingga 3 kali. *Celah:* `lastIndexOf("}")` rusak jika teks penutup memuat `}`; `asKalimat`/`asSaran` diam-diam mengisi string kosong/0 saat kolom hilang; L3/L5 belum punya ulang otomatis.
- **Panjang (`cut`):** `lembarStep` sudah menaikkan batas token 2× sekali (16.000 → 32.000) lalu menunggu Yasir. *Celah:* `faktaReportNeedUsd` (`call-table.ts`) hanya menganggarkan 2×16.000, dan L3/L5 belum menangani `cut`.
- **Waktu:** memecah L1 menjadi hingga 11 panggilan berurutan menekan risiko *timeout* per panggilan, tetapi memperpanjang waktu total. Batas *timeout* nyata tidak bisa saya pastikan karena `providers.ts` dan `runner.ts` tidak disertakan.
- **Biaya:** gerbang USD 6,94 (`call-table.ts`) dan rem USD 10 (`release.ts`) membatasi kebocoran, tetapi 11–12 panggilan Opus dengan *thinking tokens* rawan menyentuh batas bila banyak koreksi atau pemotongan. Reservasi biaya di `provider-spend.ts` dan kabel jalur di `pipeline.ts` tidak disertakan, jadi tidak bisa saya verifikasi.

### 4. Tiga tindakan paling bernilai berikutnya

1. Perbaiki bug label di `sintesisPrompt` serta aturan `tidakDiManaPun` dan pengecualian saran `ubah` di `fakta-lembar.ts` agar saran berguna tidak gugur dari prioritas.
2. Lengkapi ketahanan L3/L5 di `fakta-report.ts` (tulis ulang R-06, `cut`, `SpendCapError`), tambahkan cek isi minimal, dan buat skrip sampel 20 fakta sebelum E4/E5 digabung.
3. Jalankan satu uji berbayar AC-07 segera setelah E5 tersambung untuk mengukur langsung gagal JSON, pemotongan token, waktu, biaya nyata, dan kegunaan saran bagi pemilik klinik.