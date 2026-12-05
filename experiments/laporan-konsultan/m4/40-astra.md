# Tinjauan Astra atas peta risiko (5 Desember 2026)

Astra (Codex, effort tinggi) meninjau `40-peta-risiko.md` dengan membaca repo
sendiri. Permintaannya sama dengan `40-fable-prompt.md` (tanpa catatan khusus
Fable). Jawaban di bawah disalin apa adanya; tautan file diubah menjadi
`file:baris` supaya terbaca di luar penyunting kode. Tanggapan agen pemeta
atas koreksi Astra ada di `40-kesimpulan.md`.

---

**Putusan Astra: E5 saat ini belum layak diandalkan untuk menghasilkan laporan standar emas secara konsisten dengan biaya maksimal USD 5.** Satu pesanan mungkin berhasil di bawah plafon. Yang belum terbukti ialah kualitas, biaya, dan pengiriman bisa lulus **pada pesanan yang sama**. Perubahan terpenting ialah membangun satu sumber fakta terverifikasi dari jawaban asli. Penyelidik tetap memilih cerita dan tindakan yang paling berarti bagi pemilik klinik. Kode memasok hitungan dan kutipan yang menopang cerita itu.

### A. Perjalanan sebenarnya dan koreksi atas peta

Pada commit `572d986`, E5 masuk lewat **formulir uji**. Mesin membaca situs, memeriksa wilayah, mengajukan 18 pertanyaan masing-masing lima kali ke ChatGPT dan Google, lalu mengelompokkan nama klinik, menghitung hasil, dan membaca halaman sumber. Opus menyusun lembar temuan. Kode dan Qwen memeriksanya. GLM menulis laporan, Opus menyunting, lalu kode dan Qwen memeriksa naskah akhir. Jika lulus, mesin menambahkan lampiran dan mengirim tautan pribadi. Jika tertahan, pesanan berakhir gagal. Status `delivered` berarti penyedia email menerima pengiriman. Status itu belum membuktikan pemilik membuka laporan. Formulir uji:112 (`src/app/api/clinic-orders/route.ts:112`) · Perakitan:883 (`src/lib/clinic-report/recipe-report.ts:883`) · Pengiriman:2062 (`src/lib/orders/runner.ts:2062`)

**Biaya.** Penjumlahan skenario Opus benar: USD 4,72 sebelum pemeriksaan akhir, lalu USD 4,90 jika dua panggilan terakhir masing-masing perlu cadangan USD 0,09. Namun, itu perkiraan biaya langkah sebelumnya ditambah **cadangan**, bukan tagihan akhir. Angka USD 0,93 untuk panggilan awal masuk akal dari rumus kode. Biaya perbaikan USD 1,51 berasal dari versi lama yang menulis ulang paket ke cache. Versi sekarang memperbaiki lembar tanpa mengirim paket melalui cache itu. Untuk galat 5xx, mesin memakai biaya dari penyedia jika tersedia dan memakai batas atas jika tidak diketahui. Angka yang dibukukan saat 524 belum membuktikan jumlah tagihan penyedia. Rumus:35 (`src/lib/clinic-report/call-table.ts:35`) · Perbaikan:563 (`src/lib/clinic-report/recipe-report.ts:563`) · Pembukuan:439 (`src/lib/clinic-report/providers.ts:439`)

**Bukti uji.** M3 menghasilkan PDF lewat skrip pada perkiraan USD 4,5 per pesanan, di luar satu panggilan ulang USD 0,62. Dua pemeriksaan akhir meloloskannya, tetapi pembaca menemukan tiga kesalahan isi. Angka sekitar USD 5,7 adalah akumulasi dua percobaan mesin yang berhenti di L2. Jadi, klaim “hampir pasti gagal di ujung” terlalu kuat. Kesimpulan yang dapat dipertahankan ialah belum ada batas biaya terburuk khusus E5 dan belum ada uji mesin yang membuktikan ketiga sasaran sekaligus. Hasil M3:41 (`experiments/laporan-konsultan/m3-nirmala/README.md:41`) · Hasil lanjutan:27 (`experiments/laporan-konsultan/m4/38-lanjutan-tertahan-l2.md:27`) · Perhitungan khusus Spec 030:90 (`src/lib/clinic-report/call-table.ts:90`)

| Klaim peta | Hasil pemeriksaan kode |
|---|---|
| **R1. “x dari y” tidak diperiksa** | Benar untuk **kecocokan klaim dengan pertanyaan, klinik, dan penyebutnya**. Kode sudah menghitung tabel berdasarkan pertanyaan. Pemeriksa naskah hanya mencari angka yang tertulis di lembar. “3 dari 5” yang dipindah ke pertanyaan lain bisa lolos. Tabel:342 (`src/lib/clinic-report/recipe-evidence.ts:342`) · Pemeriksa:216 (`src/lib/clinic-report/recipe-report.ts:216`) |
| **R18. Lanjutan membawa paket lama** | Benar. `brands`, `counts`, dan `recipe-evidence` ikut disalin. Jika paket sudah ada, langkah pembuatannya dilewati. Lanjutan sah untuk menilai tahap sesudahnya, tetapi tidak menguji perbaikan pengenalan nama. Salinan:93 (`src/lib/clinic-report/resume.ts:93`) · Paket lama:124 (`src/lib/clinic-report/recipe-data.ts:124`) |
| **R16. PDF klinik belum ada** | Benar untuk unduhan resmi dari website. Laporan disimpan sebagai `clinic-v1`. Rute PDF mengembalikan 501 untuk laporan tanpa `two_source`, dan email klinik mematikan petunjuk PDF. PDF M3 merupakan keluaran skrip terpisah. Format simpan:1070 (`src/lib/orders/runner.ts:1070`) · Rute PDF:105 (`src/app/api/report/pdf/route.ts:105`) |
| **R19. Gangguan belum pernah disimulasikan** | Keliru. Sudah ada uji pengiriman sintetis, 524 sementara dan berulang, keluaran terpotong, batas biaya, serta pesanan lanjutan. Celahnya ialah memutar **rekaman nyata melalui E5**. Alat putar ulang lama menguji Spec 030. Uji E5:162 (`src/lib/clinic-report/pipeline.test.ts:162`) · Uji 524:273 (`src/lib/clinic-report/pipeline.test.ts:273`) · Putar ulang:2 (`scripts/clinic-replay/replay.spec.ts:2`) |

### B. Besar-kecilnya risiko

**BESAR** berarti pendekatan sekarang belum memberi jalan andal sampai pelanggan menerima laporan yang benar. **KECIL** berarti perbaikannya terbatas, meskipun sebagian tetap wajib selesai sebelum penjualan. Ini penilaian dampak dan kendali, bukan perkiraan frekuensi dari dua pesanan.

| Risiko | Nilai | Alasan |
|---|---|---|
| R1 Hitungan | BESAR | Angka yang benar bisa mendukung pertanyaan yang salah. |
| R2 Kutipan | BESAR | Kode mencari kutipan di seluruh kumpulan bukti, sehingga salah atribusi bisa lolos. Pemeriksa:256 (`src/lib/clinic-report/recipe-report.ts:256`) |
| R3 Nama klinik | BESAR | Satu alias yang keliru mengubah banyak hitungan sekaligus. |
| R4 Profil Google | KECIL | Cocokkan identitas dan alamat cabang. Jika meragukan, hilangkan rating. Saat ini hasil pertama dipakai. Penyedia:581 (`src/lib/clinic-report/providers.ts:581`) |
| R5 Urutan dan peran | BESAR | Nama pertama di teks belum tentu rekomendasi pertama. Pemeriksaan kutipan hanya memakai 50 karakter awal. Pengurai:75 (`src/lib/clinic-report/recipe-data.ts:75`) |
| R6 Veto Qwen | BESAR | Satu tanda menahan laporan, sementara dua putaran bersih pernah melewatkan kesalahan penting. |
| R7 Kosmetik | KECIL | Kode bisa membentuk judul lampiran dan merapikan tanda baca di luar kutipan. |
| R8 Lembar terpotong | KECIL | Simpan bagian selesai dan batasi panjang bagian berikutnya sebelum membayar panggilan ulang. |
| R9 Suntingan terlewat | KECIL | L5 mengabaikan daftar penggantian yang gagal. L2 sudah memberi contoh cara menanganinya. L2:767 (`src/lib/clinic-report/recipe-report.ts:767`) · L5:865 (`src/lib/clinic-report/recipe-report.ts:865`) |
| R10 Plafon biaya | BESAR | Belum ada bukti seluruh jalur E5, termasuk pemulihan, muat dalam USD 5. |
| R11 Biaya tak diketahui | KECIL | Pertahankan cadangan konservatif dan bedakan dari tagihan terkonfirmasi. |
| R12 Batas panggilan | BESAR | Streaming membantu saat koneksi menganggur. Batas total 270 detik tetap berlaku. Penyedia:414 (`src/lib/clinic-report/providers.ts:414`) |
| R13 Enam galat | KECIL | Hitung kegagalan berulang per langkah. Hanya galat yang sampai ke penjadwal memakai jatah ini. |
| R14 Antrean dan tenggat | BESAR | Satu langkah panjang per putaran penjadwal. Dugaan dua pesanan pasti dua kali lebih lama perlu simulasi. Penjadwal:823 (`src/lib/orders/runner.ts:823`) |
| R15 Tertahan menjadi gagal | BESAR | Pelanggan kehilangan hasil dan belum ada jalur tinjau–lepas untuk Yasir. |
| R16 PDF | KECIL | Jalur cetak sudah ada. Sambungkan format klinik dan uji PDF beserta lampirannya. |
| R17 Wilayah | KECIL | Minta koreksi wilayah dan lanjutkan dari data situs yang sudah dibaca. |
| R18 Data turunan lama | BESAR | Perbaikan bisa tampak teruji padahal kode baru tidak pernah berjalan. |
| R19 Cara uji | BESAR | Uji sintetis memeriksa alur. Mutu dan biaya pada bahan nyata masih diketahui terlambat. |
| R20 Sampel klinik | KECIL | Sudah tersedia bahan Orange, Nirmala, dan Damessa dengan karakter berbeda. |
| R21 Spec dan kode | BESAR | Pemeriksaan PDF dan pelepasan oleh Yasir masih tertulis sebagai syarat tanpa jalur pelanggan yang terbukti. |
| R22 Pergantian arsitektur | KECIL | Perubahan sendiri wajar. Bahayanya muncul bila setiap versi dinilai dengan ukuran berbeda. |
| **R23 Jawaban hilang** | **BESAR** | Hasil ChatGPT `null` tetap mendapat entri dan masuk penyebut. Kegagalan Google bisa ditulis “ringkasan tidak muncul”. Penyusunan:288 (`src/lib/clinic-report/recipe-evidence.ts:288`) · Lampiran:475 (`src/lib/clinic-report/recipe-report.ts:475`) |
| **R24 Pemeriksaan lanjutan semu** | **BESAR** | Saat menyalin hasil lama, tanda “tidak terbaca” dibuang. Jika hanya itu tandanya, hasil gabungan kosong bisa dipakai sebagai kelulusan tanpa dua pemeriksaan terbaca. Salinan:120 (`src/lib/clinic-report/resume.ts:120`) · Pemakaian:731 (`src/lib/clinic-report/recipe-report.ts:731`) |
| **R25 Batas uji bocor** | KECIL | Lanjutan mendapat minimal USD 1 meski anggaran kumulatif USD 10 telah habis. Batas:76 (`src/lib/clinic-report/resume.ts:76`) |
| **R26 Email ganda** | KECIL | Jika email diterima lalu proses mati sebelum mencatatnya, pengulangan mengganti tautan. Email pertama bisa berisi tautan mati. Pengiriman:2027 (`src/lib/orders/runner.ts:2027`) |

### C. Perubahan yang paling bernilai

**Pertama, gunakan kembali slot fakta Spec 030.** Model memilih fakta dan menulis alasan tindakan dengan bahasa bebas. Kode mengisi angka beserta pertanyaan, sumber, cabang, dan penyebutnya sampai naskah akhir. Kutipan harus cocok dengan bukti yang disebut. Spec 030 ditinggalkan setelah hasil berbasis aturan belum memberi kedalaman E5. Memakai kembali pengisi fakta tidak mengharuskan kita memakai paragraf bakunya. Risiko tersisa ialah model memilih fakta yang benar untuk kesimpulan yang keliru. Slot:44 (`src/lib/clinic-report/slots.ts:44`) · Keputusan:37 (`docs/DECISION_LOG.md:37`)

**Kedua, ubah fungsi pemeriksa.** Kesalahan angka, sumber, dan pemeriksaan yang belum lengkap tetap menahan pengiriman. Dugaan salah sebab atau saran yang kurang berdasar masuk tinjauan dengan kutipan dan bukti pembanding. Selama sepuluh laporan pertama, Yasir menerima draf dan tanda tersebut **sebelum** pelanggan. L6 sekarang membaca lembar dan naskah, sehingga kesalahan yang sudah ada pada lembar dapat bertahan. L6:870 (`src/lib/clinic-report/recipe-report.ts:870`) · Spec:309 (`specs/031-clinic-report-e5-recipe/SPEC.md:309`)

**Ketiga, hitung kebutuhan sampai selesai sebelum L1**, termasuk satu pemulihan, cache dingin, dan pemeriksaan akhir. Pertahankan rem per panggilan. Prioritaskan putar ulang sebelum memindahkan pekerjaan panjang. Jika satu panggilan tetap melampaui 270 detik setelah faktanya diringkas, pindahkan panggilan itu saja ke pekerja yang bisa menyimpan dan melanjutkan hasil.

### D. Tiga uji sebelum membayar lagi

1. **Uji fakta, USD 0.** Putar data Nirmala dan Orange. Hilangkan satu jawaban, tukar sumber dua kutipan, lalu pindahkan “3 dari 5” ke pertanyaan lain. Penyebut harus turun, kedua pertukaran harus tertangkap, dan naskah benar harus lolos.
2. **Uji kelanjutan dan pengiriman, USD 0 biaya penyedia.** Dengan rekaman serta pengirim email palsu, putus satu pemeriksaan, ubah aturan alias, lalu lanjutkan. Pastikan bukti turunannya dihitung ulang, dua hasil pemeriksaan terbaca, tanggal observasi tetap, dan tautan email membuka laporan serta PDF dengan kedua lampiran.
3. **Uji anggaran dan waktu, USD 0.** Mainkan ulang durasi dan ukuran panggilan M3/M4 dengan jam simulasi, plafon USD 5, cache dingin, satu 524, dan dua pesanan bersamaan. Catat langkah pertama yang tak muat dan biaya sampai titik itu. **Uji berbayar berikutnya layak dilakukan setelah tiga uji ini lulus**, untuk mengukur kualitas tulisan dan perilaku penyedia yang memang tidak dapat dibuktikan lewat rekaman.