## 1. Diagnosis akar masalah

Nuave sudah membuktikan bahwa website bisa mengirim laporan. Pada 13 Oktober, satu pesanan sampai lewat email dalam sekitar 10,5 menit dengan biaya USD 0,14. Yang belum terbukti adalah resep baru bisa menghasilkan **laporan yang layak dibayar untuk klinik berbeda**, lalu mengirimnya dengan andal. Ada dua akar masalah. [Catatan pesanan pertama](docs/NOW.md:14)

**Pertama, pemeriksaan teknis mengukur hal yang berbeda dari kebutuhan pemilik klinik.** Pada uji 7 Desember, program mengenali 137 dari 137 rujukan dan PDF bisa dibuka. Namun, laporan tidak memberi satu pun saran utama. Frasa “9 dari 140” bahkan dipakai sebagai harga behel. Angkanya ada di data, tetapi maknanya salah. Pemeriksaan yang menentukan justru sederhana. Setelah membaca laporan, bisakah pemilik memilih pekerjaan pertama dan menjelaskan alasannya? [Hasil AC-07](specs/032-clinic-report-code-owned-facts/SPEC.md:58)

**Kedua, setelah bukti dibeli, hasil yang bisa dibaca masih bergantung pada rangkaian panggilan model.** Spec 031 menempatkan beberapa pemeriksa di jalur pengiriman. Resep sekarang sudah menyimpan hasil tiap panggilan dan bisa melewati sebagian penyuntingan. Namun, satu langkah wajib yang gagal dengan tagihan belum pasti masih bisa menghabiskan sisa anggaran tanpa menghasilkan naskah. Brief mencatat sekitar USD 70 untuk pesanan uji website yang tidak menghasilkan laporan. [Spec 031](specs/031-clinic-report-e5-recipe/SPEC.md:139) · [Keputusan 12 Desember](docs/DECISION_LOG.md:50) · [Catatan biaya](experiments/laporan-konsultan/audit-independen/00-brief.md:91)

Kehabisan memori pada NV-ZQB3UF adalah gejala yang penyebabnya diketahui. Mesin membaca 100 halaman berisi 22,5 juta karakter dua kali dalam satu langkah. Commit `15aaf0a` mengubah cara membacanya. Catatan commit melaporkan bahwa seluruh 16 langkah kemudian berjalan dalam simulasi lokal. Itu alasan kuat untuk mempertahankan perbaikannya. Pengiriman pesanan tersebut setelah perbaikan belum terbukti. [Uji memori PR #297](src/lib/clinic-report/emas/hemat-memori.test.ts:3)

## 2. Vonis arah

**Sederhanakan mesin.** Pertahankan pengumpulan data, buku fakta, tabel dua sumber, lampiran bukti, pencatatan biaya, persetujuan Yasir, dan pengiriman tautan privat. Jadikan resep emas alat untuk memperdalam laporan. Hentikan dulu uji pesanan berbayar baru. Saya juga akan menunda pemindahan ke server lain. Perbaikan memori sudah punya bukti lokal, sedangkan pindah server tetap menyisakan persoalan mutu dan pemulihan. [Penyimpanan hasil dan biaya per panggilan](src/lib/clinic-report/emas/percobaan.ts:16)

## 3. Rancangan yang saya usulkan

Website menerima pesanan. Worker yang ada mengambil jawaban ChatGPT, hasil Google, dan halaman sumber, lalu menyimpannya per pesanan. Begitu bukti cukup, kode langsung membuat draf dasar berisi hasil per pertanyaan, kutipan, sumber, dan batas pengamatan. Pemeriksaan yang gagal diberi keterangan “tidak dapat diuji”. Jika bukti terlalu sedikit untuk menjawab pertanyaan pemilik, pesanan masuk antrean Yasir.

Untuk pesanan awal, Yasir bisa menyelesaikan draf dari bukti itu. Bila perlu pendalaman, jalankan resep yang sudah dicoba pada salinan privat data tersimpan. Opus 5.5 menyusun temuan, GLM 5.3 Flash menulis, lalu Opus menyunting. Jika satu langkah terputus, lanjutkan dari hasil terakhir. Jika tagihannya belum jelas, tahan panggilan ulang. Yasir tetap bisa menyelesaikan draf dasar. Setelah ia menyetujui satu versi, website mengirim tautannya.

Perkiraannya **USD 1,20 untuk data dan USD 0 tambahan untuk menyusun draf dasar**. Resep lengkap Nirmala menghabiskan USD 4,73 untuk 16 panggilan setelah data tersedia, jadi sekitar USD 6 untuk pesanan serupa. Waktu baca dan sunting Yasir belum termasuk. USD 10 adalah batas keras per pesanan uji emas. [Rincian biaya](specs/032-clinic-report-code-owned-facts/SPEC.md:289) · [Perkiraan biaya data](specs/032-clinic-report-code-owned-facts/SPEC.md:1310)

## 4. Standar emas

**Otomatisasi sudah mendekati standar emas pada satu kasus.** Nirmala 5 Desember mendapat koreksi manual. Versi program 8 Desember mendapat nilai 75–80% dari standar ideal Yasir dan persetujuannya untuk laporan itu saja. Contoh emas sendiri memuat temuan yang bergantung pada manusia membaca daftar asuransi dari gambar. [Nirmala 5 Desember](experiments/laporan-konsultan/m5-nirmala-selesai/README.md:19) · [Putusan 8 Desember](specs/032-clinic-report-code-owned-facts/SPEC.md:316) · [Batas contoh emas](docs/content/report/acuan-bahasa/contoh-emas.md:397)

Versi pendek layak diuji jual jika tetap membantu pemilik mengambil keputusan. Contohnya, pemilik Nirmala menimbang iklan atau perbaikan halaman behel. ChatGPT sudah mengutip halaman itu, tetapi harga yang disebut berasal dari luar. Dari situ pemilik mendapat pekerjaan pertama yang jelas, alasan mendahulukannya, dan cara memeriksa hasilnya. Pertahankan alur seperti itu, dengan tabel dan bukti lengkap di lampiran. [Contoh keputusan Nirmala](experiments/laporan-konsultan/m5-nirmala-selesai/hasil/laporan.md:26)

## 5. Tiga langkah berikutnya

1. **Pulihkan nilai pesanan yang sudah dibayar.** Dari salinan privat NV-ZQB3UF, buat draf dasar secara lokal dengan jaringan dimatikan. Lulus jika tabel kedua sumber dan lampiran bisa dibaca serta 20 fakta sampel cocok dengan sumber dan maknanya. Biaya API tambahan USD 0.
2. **Uji nilai versi pendek.** Susun Nirmala dan Orange dari bahan tersimpan. Minta Yasir membaca tanpa label metode, menyebut pekerjaan pertama beserta alasannya, lalu memutuskan apakah ia mau mengirim masing-masing laporan kepada klinik yang membayar. Catat waktu sunting. Biaya API USD 0.
3. **Uji pemulihan sampai pengiriman tiruan.** Pada salinan lokal, putuskan proses sesudah data dibeli, ketika tagihan model belum pasti, dan saat PDF gagal. Lulus jika draf tetap tersedia, panggilan yang mungkin tertagih tidak terulang, dan persetujuan menghasilkan satu email tiruan untuk versi yang tepat. Baru sesudah itu Yasir memutuskan apakah uji website satu klinik baru layak dilakukan dengan batas USD 10.

## 6. Pertanyaan untuk agen pekerja

- Untuk NV-ZQB3UF, apa langkah terakhir yang hasilnya tersimpan, apakah panggilan saat Worker mati tertagih, dan berapa sisa anggarannya?
- Untuk NV-AXCNEZ, catatan apa yang menjelaskan status “sedang dibuat” dan jatah USD 10 yang masih tertahan?
- Untuk Opus, adakah salinan privat naskah Nirmala 8 Desember persis seperti yang dinilai Yasir, beserta komentarnya? Itu pembanding yang tepat untuk uji versi pendek.