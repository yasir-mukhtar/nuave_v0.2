### 1. Apakah aturan dua-jenis terlalu sempit?

Ya, terlalu sempit. `kelayakanPrioritas` (`fakta-lembar.ts`) yang hanya meloloskan pencarian `harga:*` kosong atau `selisihJam` (`jam-buka.ts`) memangkas nilai laporan Rp249.000 secara besar. Pemilik klinik membayar untuk tahu langkah konkret agar muncul di AI, bukan sekadar audit tarif dan jam buka.

Bila situs klinik sudah menulis harga dan jam bukanya cocok dengan profil Google (`P-1`), laporan berakhir tanpa prioritas (`naskahInput` di `fakta-naskah.ts` mencetak `(tidak ada)`). Saran bernilai tinggi seperti cicilan (S2 Nirmala), asuransi, atau layanan baru otomatis gugur. Laporan berisiko turun nilai menjadi diagnostik tanpa arah tindakan.

### 2. Evaluasi usulan dan aturan prioritas umum

**Kelemahan usulan (i)–(iv):**
- **Saran `ubah` yang sah ikut gugur.** Di (ii) dan (iii), saran jam buka (S3) merujuk hal yang sudah tertulis, sehingga pasti ada temuan kata dan kemiripan tinggi.
- **Kata objek halaman mengacaukan (ii).** `perubahan` cicilan behel tetap memuat `"behel"` yang ada di `H-2`. Bila satu kecocokan langsung menolak, S2 gugur; bila menuntut semua kata cocok, saran keliru lolos.
- **Batas leksikal.** Pencocokan kata dekat gagal menangkap hipernim (`"semua perawatan gigi"` mencakup `"behel"`) atau singkatan (`"Sp.Ort"` vs `"ortodonti"` bila `"orthodontist"` tak tertulis).
- **Syarat (iv) tidak menahan L5 asal setuju.** Di `terapkanPutusan` (`fakta-naskah.ts`), L5 cukup menyalin sembarang kalimat sasaran agar diterima; petikan hanya membuktikan keberadaan, bukan ketiadaan.

**Uji pada dua kasus keliru:**
- *"dokter ortodonti"* vs *"Spesialis Orthodontist"* (`H-2`): **tertangkap**. `keyOf` (`fakta-lembar.ts`) menyamakan `th`→`t` lalu memotong 6 huruf (`"ortodo"`), sehingga (ii) dan (iii) menangkapnya.
- *"diskon pelajar berlaku untuk behel"* vs alt *"berlaku untuk semua perawatan gigi"* (`H-1`): **rawan lolos** bila ambang menuntut kecocokan banyak kata (teks alt tidak memuat `"behel"`/`"pelajar"`), tetapi **tertangkap** bila kecocokan kata topik induk (`"diskon"`, `"pelajar"`, `"berlaku"`) di `H-1` dan alt sudah menolak klaim ketiadaan.

**Menetapkan ambang tanpa menyetel ke Nirmala:** pakai set uji lintas klinik (ekspor Orange dari Spec 032 ditambah 3–5 klinik lain dengan pasangan nyata dan sintetis berlabel "sudah ada lewat parafrasa/hipernim" vs "belum ada"). Pilih ambang lewat validasi silang antar-klinik dengan batas salah lolos ketat (mis. ≤5% pada kelas "sudah ada"), lalu kunci di tes CI sebelum uji berbayar.

**Aturan prioritas umum yang diusulkan** (berjalan sebelum L3; L5 hanya veto satu arah di `terapkanPutusan`):
1. **Kontradiksi terukur antar-sumber klinik (`ubah`):** dua kutipan milik klinik berbeda nilai untuk atribut sama (kini `selisihJam`, dapat diperluas ke nilai terstruktur lain lewat `numbers.ts`). Ini mempertahankan S3.
2. **Ketiadaan topik baru utuh (`tambah`):** sasaran terbaca utuh (bukan `gagal`/`imageOnly`), lalu kode mengambil kata topik baru dari `keysOf(perubahan)` dikurangi `keysOf(sasaran)`. Untuk harga, tetap pakai `harga:*` di sasaran; untuk topik lain, cari kata topik baru di sasaran, situs, dan `P-1` (termasuk teks alt) memakai `keyOf` plus sinonim/singkatan sempit, dengan skor `terdekat` di bawah ambang. Bila topik induknya sudah muncul di sasaran atau alt (dokter/ortodonti di `H-2`, diskon/pelajar di `H-1`), saran dianggap klarifikasi rincian dan keluar dari prioritas walau L5 asal setuju—sedangkan topik nihil (harga, cicilan) tetap lolos.

### 3. Jika tidak ada saran yang memenuhi

Jangan memaksakan `### Hal N.` atau membiarkan bagian 6 kosong. Tampilkan tiga hal yang jujur dan berguna:
1. **Pernyataan jujur:** jelaskan bahwa di halaman terbaca tidak ditemukan kekosongan informasi dasar atau kontradiksi terukur antar-sumber.
2. **Daftar "Perlu diperiksa pemilik":** muat saran `belum-pasti`/`tidak-ditemukan` sebagai cek singkat bersama potongan terdekat (`dekat` di `fakta-lembar.ts`) dan alasannya (mis. teks di dalam gambar, R-16).
3. **Kesenjangan posisi berbasis buku fakta:** sorot pertanyaan tanpa nama yang dikuasai pesaing dan situs pihak ketiga yang dikutip AI sebagai bahan keputusan pemilik.