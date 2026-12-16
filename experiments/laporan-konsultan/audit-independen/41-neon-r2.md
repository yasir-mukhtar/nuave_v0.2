### 1. Di mana saya berubah pikiran

Saya berubah pikiran soal **pindah ke server Node.js terpisah sekarang**. Setelah membaca rancangan `case-pack` Carbon dan pengakuan agen pekerja ([20-jawaban-agen-pekerja.md](experiments/laporan-konsultan/audit-independen/20-jawaban-agen-pekerja.md#L18-L20)), penyebab Worker kehabisan memori bukan Cloudflare itu sendiri, melainkan `e-bahan` hanya menyimpan hash sehingga 100 HTML mentah (22,5 juta karakter) dimuat ulang di tiap langkah. Jika data dipadatkan sekali menjadi satu `case-pack` (<300 KB) dan narasi dipangkas menjadi 1–2 panggilan (~2.000 kata), Cloudflare Workers tetap mampu menjalankannya tanpa menambah infrastruktur baru sebelum ada pelanggan bayar pertama.

Saya juga sepakat dengan Astra, Carbon, dan agen pekerja bahwa **Laporan Dasar buatan kode (USD 0)** harus langsung terbit begitu data selesai, bukan hanya cadangan darurat. Selain itu, catatan `NV-AXCNEZ` ternyata sudah jadi sejak 7 Desember.

**Jawaban atas pertanyaan Carbon dari repo:** Ya, 16 panggilan hampir seluruhnya akibat memaksa laporan ~5.000 kata tunduk pada batas 240 detik Worker (dan aturan gladi ≤150–192 detik serta ≤55% jatah token, [biaya.ts](src/lib/clinic-report/emas/biaya.ts#L92-L98), [SPEC.md](specs/032-clinic-report-code-owned-facts/SPEC.md#L249-L261)). Di M3 sebelumnya, proses yang sama hanya memakai 6 panggilan ([m3-nirmala/README.md](experiments/laporan-konsultan/m3-nirmala/README.md#L23-L32)).

---

### 2. Di mana saya tetap tidak setuju

- **Dengan Astra soal mempertahankan resep 16 panggilan (~USD 6) dan perbaikan PR #297.** Di [10-astra-r1.md](experiments/laporan-konsultan/audit-independen/10-astra-r1.md#L9-L21), Astra masih mempertahankan `hemat-memori.test.ts` dan resep 16 panggilan untuk pendalaman. Buktinya jelas menolak ini: baru panggilan pertama `rencana#1` gagal di `NV-ZQB3UF` sudah menahan USD 2,58, menyisakan USD 6,35 padahal rantai butuh USD 7,29 — pesanan langsung mati ([20-jawaban-agen-pekerja.md](experiments/laporan-konsultan/audit-independen/20-jawaban-agen-pekerja.md#L6-L8)). Tambalan pemindai JSON manual di `halaman.ts` hanya memelihara arsitektur salah. Saya juga menolak langkah 2 Astra (menyusun versi pendek tanpa panggilan model): itu tidak menguji otomatisasi.
- **Dengan Carbon soal menyuruh GLM menulis seluruh prosa 2.200 kata dari kerangka 1.000 kata** ([12-carbon-r1.md](experiments/laporan-konsultan/audit-independen/12-carbon-r1.md#L31-L33)). Bukti [acuan-bahasa/README.md](docs/content/report/acuan-bahasa/README.md#L138-L139) menunjukkan GLM mudah meleset angka/kutipan saat mengarang panjang dan sempat kosong total saat berpikir ([SPEC.md](specs/032-clinic-report-code-owned-facts/SPEC.md#L276-L279)), sementara Sonnet 5.5 nol salah angka (USD 0,32, 85 detik) dan di Nirmala 8 Desember 63% kalimat Opus langsung terpakai. Lebih aman **model kuat menulis draf penuh ~2.000 kata**, lalu GLM (opsional) hanya memoles kalimat tanpa mengarang struktur baru.

---

### 3. Keputusan Cloudflare vs server terpisah

**Pilihan: tetap di Cloudflare Workers untuk sekarang** (syarat: pakai `case-pack` <300 KB dan 1–2 panggilan).

- **Memori:** Membaca 1 baris `case-pack` butuh <20 MB (jauh di bawah batas 128 MB).
- **Waktu:** 18×3 pertanyaan + 1–2 panggilan (<120 detik/panggilan) selesai ~15–20 menit, aman di bawah batas 240 detik.
- **Pemulihan:** Data + Laporan Dasar terkunci di D1; gagal di narasi hanya mengulang 1 panggilan tanpa beli data ulang atau membatalkan hasil karena deploy.
- **Biaya:** USD 0 infrastruktur tambahan.
- **Kerumitan:** Tidak perlu membangun server kedua, autentikasi antarladenan, atau jembatan API ke D1 sebelum ada penjualan. Pindah server baru dilakukan jika kelak skala tinggi atau butuh panggilan >240 detik.

---

### 4. Rekomendasi akhir

**Rancangan:**
1. *Tahap Data:* 18 pertanyaan × 3 kali DataForSEO + maks 20 halaman kunci (simpan teks bersih + `alt` gambar, buang HTML mentah dan buang 140 panggilan `recipe-parse`) → kode langsung menyimpan `case-pack` (<300 KB) dan **Laporan Dasar** siap kirim.
2. *Tahap Narasi (1–2 panggilan, tanpa kunci commit, tanpa veto model):* Panggilan 1 (Sonnet 5.5 atau Opus 5.5) menulis narasi penuh ~2.000 kata (3–5 temuan terkuat + 3 langkah prioritas) dari `case-pack` + `aturan-tulis.md`; Panggilan 2 opsional (GLM 5.3 Flash `low`) memoles bahasa tanpa mengubah angka. Kode memasang tabel, Lampiran B terpisah, catatan fakta ringan, dan kotak sunting cepat di kartu tinjauan Yasir.

**Biaya per laporan:** **USD 1,00 – USD 1,60** (data ~USD 0,60; narasi Sonnet ~USD 0,40 atau Opus ~USD 0,95 + opsional GLM USD 0,03).

**Tiga langkah pertama (bukti tanpa uji berbayar, USD 0):**
1. **Matikan `NUAVE_RESEP_EMAS`, tutup `NV-AXCNEZ`, dan bangun pembentuk `case-pack` + perakit Laporan Dasar.** *Bukti:* Jalankan pada ekspor asli `NV-ZQB3UF` di Node `--max-old-space-size=48`; lulus jika `case-pack` <300 KB, PDF Laporan Dasar terbuka, dan 20 fakta sampel cocok.
2. **Bangun jalur 1–2 panggilan bersih + kotak sunting di kartu tinjauan, selaraskan `contoh-emas.md`, dan hapus 4 jalur lama.** *Bukti:* `npm run verify` hijau + uji sintetis simulasi gagal di Panggilan 1 dan ganti versi build lulus tanpa ulang tahap data.
3. **Gladi kering ukuran, waktu, dan biaya pada `case-pack` asli `NV-ZQB3UF` dan Nirmala.** *Bukti:* Prompt, estimasi durasi (<120 detik/panggilan), dan plafon biaya (<USD 2) terukur dan lulus. Baru sesudahnya minta izin Yasir untuk 1 uji baca buta berbayar lokal (maks USD 1,50).

---

### 5. Satu risiko terbesar

**Gaya bahasa atau kedalaman laporan ringkas ~2.000 kata (1–2 panggilan) ternyata masih dinilai Yasir kurang layak jual ("terasa kaku seperti ditulis Claude").** Masalah teknis selesai oleh `case-pack` dan Laporan Dasar, tetapi gerbang selera baca tetap subjektif — karena itu kotak sunting cepat di kartu tinjauan wajib ada agar Yasir bisa menjual 10 pesanan pertama tanpa terjebak lagi mengejar otomatisasi 100%.
