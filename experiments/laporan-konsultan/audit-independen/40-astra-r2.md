## 1. Di mana saya berubah pikiran

Saya menarik dugaan bahwa NV-AXCNEZ macet. Laporan dan PDF sudah jadi pada 7 Desember. Pesanan menunggu tinjauan Yasir. USD 10 masih dicadangkan, sedangkan biaya panggilannya USD 2,13. [Jawaban agen pekerja](experiments/laporan-konsultan/audit-independen/20-jawaban-agen-pekerja.md:10)

Untuk NV-ZQB3UF, saya kini memilih **menyelesaikan laporan dari data yang sudah ada**. Menurut catatan agen, 100 halaman, 90 jawaban ChatGPT, dan 90 hasil Google tersimpan utuh. Data itu berbiaya USD 1,07. Tagihan panggilan penulisan pertama belum diketahui. Cadangan USD 2,58 menyisakan USD 6,35, sedangkan mesin mensyaratkan USD 7,29 untuk melanjutkan. Perbaikan memori saja belum menyelesaikan pesanan ini. [Rincian biaya dan data](experiments/laporan-konsultan/audit-independen/20-jawaban-agen-pekerja.md:5)

## 2. Di mana saya tetap tidak setuju

**Neon dan Carbon terlalu cepat menyimpulkan bahwa satu atau dua panggilan cukup.** Menjawab Carbon, batas 240 detik memang mendorong pemecahan pekerjaan. Namun, alat lokal sudah memakai batas itu sebelum resep dipindahkan ke website. Pada Nirmala, sembilan panggilan dipakai untuk menyelidiki dan mengoreksi temuan, lima untuk menulis, dan dua untuk menyunting. Mengurangi panjang naskah bisa menghemat pekerjaan menulis. Penghematannya belum tentu besar karena lima panggilan penulis hanya berbiaya USD 0,16 dari USD 4,73. Saya belum menemukan uji dua panggilan untuk laporan sekitar 2.200 kata yang dinilai layak kirim oleh Yasir. [Urutan resep lokal](specs/032-clinic-report-code-owned-facts/SPEC.md:227) · [Biaya tiap peran](specs/032-clinic-report-code-owned-facts/SPEC.md:289)

## 3. Keputusan Cloudflare atau server terpisah

**Saya memilih Cloudflare untuk pesanan awal.** Commit `15aaf0a` mencatat bahwa setelah perbaikan, 16 langkah NV-ZQB3UF selesai dalam uji lokal dengan batas memori 88 MB dan jawaban model tiruan. Pengiriman di produksi masih perlu dibuktikan. Server terpisah memberi lebih banyak memori dan waktu, sekaligus menambah biaya tetap dan satu layanan yang harus dirawat. Untuk membuat draf dasar, Worker cukup membaca paket fakta yang disimpan sekali. Jika proses berhenti, ia bisa melanjutkan dari paket itu. Saat ini mesin hanya menyimpan sidik digital dan panjang bahan, sehingga isinya harus disusun ulang. [Uji memori](src/lib/clinic-report/emas/hemat-memori.test.ts:3) · [Kode penyimpanan bahan](src/lib/clinic-report/emas/langkah.ts:346)

## 4. Rekomendasi akhir dan tiga langkah pertama

Website mengumpulkan data seperti sekarang. Kode menyimpan paket fakta, membuat tabel kedua sumber, lalu menyiapkan draf dan lampiran. Untuk pesanan awal, Yasir menulis penjelasan dan memilih tindakan pertama berdasarkan bukti. Website mengirim versi yang ia setujui. Perkiraan biaya API sekitar **USD 1,20 per laporan**, termasuk USD 0 untuk penulisan. Waktu kerja Yasir dihitung terpisah. [Dasar perkiraan](specs/032-clinic-report-code-owned-facts/SPEC.md:1310)

1. **Buat draf NV-ZQB3UF tanpa jaringan** dari ekspor privat yang sudah ada. Cocokkan 20 fakta dengan sumbernya, termasuk klinik, pertanyaan, dan arti angkanya.
2. **Uji kegunaannya pada dua klinik.** Gunakan naskah Nirmala 8 Desember sebagai pembanding dan NV-ZQB3UF sebagai kasus kedua. Catat waktu sunting. Minta Yasir menilai apakah masing-masing laporan menjawab keputusan pemilik dan layak dikirim kepada pembeli.
3. **Uji pemulihan secara lokal dengan batas 128 MB.** Putuskan proses setelah fakta tersimpan, simulasikan tagihan yang belum pasti dan PDF yang gagal. Lulus jika draf tetap tersedia, tidak ada panggilan berbayar ulang, dan persetujuan menghasilkan tepat satu email tiruan untuk versi yang benar.

## 5. Risiko terbesar

**Pekerjaan mahal bisa berpindah ke meja Yasir.** Jika ia harus membaca ulang puluhan jawaban untuk menemukan satu saran yang berguna, biaya API rendah menyembunyikan biaya tenaga yang tinggi. Karena itu, ukuran keberhasilan pertama adalah laporan yang Yasir bersedia kirim **dan** waktu yang ia perlukan untuk menyelesaikannya.