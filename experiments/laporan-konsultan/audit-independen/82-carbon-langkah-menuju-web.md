**Langkah selanjutnya adalah mengubah perakit PoC lokal agar menghasilkan komponen HTML standar baru dari JSON terstruktur (sambil memperbaiki pemotongan bahan bukti), mengujinya dengan Opus pada klinik acuan lalu menutup siklus di klinik uji kedua dan ketiga di dalam sisa anggaran USD 1,87, dan baru menggantikan paruh penulisan laporan di website setelah ketiga klinik lulus tanpa Anda ubah satu huruf pun.**

### 1. Seberapa jauh jarak PoC sekarang dari standar baru?

Jaraknya tidak lagi pada kualitas gagasan, melainkan pada kelengkapan bahan bukti dan cara merakit tampilan. Standar baru yang Anda tetapkan bukan sekadar teks ringkas, melainkan delapan kartu visual dengan komponen yang berbeda di tiap kartu, mulai dari grafik batang perbandingan, kotak duel dua data, jejak waktu sumber luar, sampai kotak kalimat siap pasang. Agar jalan otomatis tanpa campur tangan Anda, pembagian tugas antara kode dan model AI perlu dipisah tegas:

- **Bagian yang wajib dibuat murni oleh kode tanpa AI.** Seluruh kerangka HTML dan CSS responsif (termasuk tampilan ponsel dan cetak PDF), pita ringkasan cakupan uji di sampul, angka kemunculan utama dari buku fakta, perhitungan panjang grafik batang (`%`) dari angka asli agar proporsinya tidak pernah meleset, penentuan tanggal pengecekan ulang enam minggu ke depan, daftar pertanyaan asli di tabel cek ulang, catatan metode di kaki halaman, serta halaman lampiran jawaban mentah.
- **Bagian yang membutuhkan model AI (lewat skema JSON terkunci, bukan karangan HTML bebas).** Judul simpulan di tiap kartu, jawaban langsung atas pertanyaan pemilik klinik di sampul, pemilihan tiga atau empat komponen kartu temuan yang paling sesuai dengan masalah klinik tersebut, analisis penyebab keunggulan pesaing, tabel akurasi informasi, serta rumusan tiga langkah perbaikan utama dan empat hal yang sebaiknya ditunda dengan mengikuti [80-pedoman-gaya-yasir.md](experiments/laporan-konsultan/audit-independen/80-pedoman-gaya-yasir.md).
- **Tiga titik paling berisiko bila tanpa editor manusia.**
  1. **Angka contoh berwarna kuning (`<mark>`) di kotak kalimat siap pasang.** Jika model lupa membungkus angka ilustrasi dengan tag `<mark>`, angka karangan itu akan terbaca oleh pemilik klinik sebagai fakta audit. Sebaliknya, pemeriksa [cek-fakta.ts](src/lib/clinic-report/cek-fakta.ts) akan menolaknya sebagai angka palsu bila tag `<mark>` tidak dikecualikan. Solusinya, kode mewajibkan setiap angka di kotak contoh berada di dalam `<mark>`, kode otomatis memasang catatan peringatan di bawah kotak tersebut, dan `cekFakta` menolak keras semua angka tak bersumber di luar `<mark>`.
  2. **Fakta kecil yang tersembunyi di tengah teks atau hitungan turunan.** Detail seperti tanggal postingan terbaru di Google ternyata berasal dari kalimat di dalam rangkuman AI Google, bukan dari data profil Google Maps langsung. Begitu pula hitungan berapa kali klinik muncul sekadar sebagai baris tabel tarif belum dihitung otomatis oleh buku fakta saat ini. Kode di [case-pack.ts](scripts/poc-klinik/case-pack.ts) harus menandai kemunculan dalam tabel secara mekanis agar model tidak berhitung sendiri di luar kepala.
  3. **Kaku pada satu bentuk masalah klinik.** Bila kartu ketiga dikunci mati harus menampilkan duel perbedaan jam buka, laporan akan gagal pada klinik pembeli yang jam bukanya sudah seragam. Kode perlu menyediakan lima atau enam cetakan blok visual siap pakai, lalu model memilih blok yang memang terbukti di data klinik tersebut.

### 2. Urutan langkah terkecil dari PoC lokal sampai otomatis di website

Kita kembali ke jalur [62a-plan-poc-v2.md](experiments/laporan-konsultan/audit-independen/62a-plan-poc-v2.md) dengan urutan paling hemat berikut:

1. **Tahap 1, perbaikan paket bahan dan perakit HTML kartu di lokal (Gratis, USD 0).** Bereskan keempat pemotongan bukti di [case-pack.ts](scripts/poc-klinik/case-pack.ts) sesuai diagnosis [78-carbon-langkah-lanjut.md](experiments/laporan-konsultan/audit-independen/78-carbon-langkah-lanjut.md#L23-L27) (cuplikan baris kemunculan dan tarif, jam buka serta deskripsi lengkap profil Google Maps, peta alamat halaman website, batas baca halaman panjang, dan sambungan halaman ramban untuk klinik uji kedua). Ganti [assemble.ts](scripts/poc-klinik/assemble.ts) menjadi perakit HTML standar baru, tambahkan saringan otomatis aturan [80-pedoman-gaya-yasir.md](experiments/laporan-konsultan/audit-independen/80-pedoman-gaya-yasir.md), dan pastikan lulus tes tiruan [poc.spec.ts](scripts/poc-klinik/poc.spec.ts).
2. **Titik Berhenti 1 (Izin sekitar USD 0,55).** Minta izin Anda untuk menjalankan satu uji berbayar pada klinik acuan.
3. **Tahap 2, satu uji berbayar pada klinik acuan (sekitar USD 0,50 sampai USD 0,55).** Hasilkan berkas HTML utuh dan bandingkan langsung dengan standar baru Anda.
4. **Titik Berhenti 2 (Izin sekitar USD 1,10).** Bila klinik acuan lulus tanpa suntingan, minta satu izin untuk menutup siklus pada klinik uji kedua dan ketiga sekaligus.
5. **Tahap 3, uji klinik kedua dan ketiga (sekitar USD 1,00 sampai USD 1,10, masih muat di dalam sisa saldo PoC USD 1,87).** Tahap ini menguji apakah cetakan kartu tetap tajam dan luwes pada dua klinik dengan profil masalah yang berbeda.
6. **Titik Berhenti 3 (Izin masuk website).** Anda menilai hasil HTML klinik kedua dan ketiga.
7. **Tahap 4, integrasi ramping ke website (Gratis di mode tiruan, lalu satu pesanan uji nyata).** Pertahankan tahap pengumpulan data yang sudah berjalan di [runner.ts](src/lib/orders/runner.ts#L1075-L1143), tetapi **gantikan** jalur penulisan enam belas panggilan beserta antrean tahan manual dengan perakit kartu baru yang sudah dirampingkan. Email laporan langsung terkirim otomatis setiap kali semua pemeriksaan kode hijau, dan hanya menahan pesanan ke Anda apabila pemeriksaan kode gagal sesudah coba ulang otomatis.

### 3. Perkiraan biaya efisien dan pembagian model

Untuk tahap penyusunan laporan sekitar 2.300 kata, pendekatan paling efisien memakan **sekitar USD 0,48 sampai USD 0,58 per laporan**:

- **Langkah 1 memakai Opus (sekitar USD 0,20).** Membaca `case-pack.json` (disimpan di *cache* lima menit), memetakan argumen bisnis, memilih cetakan blok visual yang relevan, dan menunjuk maksimal dua belas ID bukti lengkap. Sonnet tidak dipakai lagi karena pada Gerbang A terbukti melewatkan jebakan bisnis dan justru lebih boros saat terpotong.
- **Langkah 2 memakai Opus dengan membaca *cache* Langkah 1 (sekitar USD 0,28 sampai USD 0,33).** Membaca dua belas bukti utuh lalu mengisi seluruh JSON delapan kartu sesuai kamus istilah dan larangan tanda baca di [80-pedoman-gaya-yasir.md](experiments/laporan-konsultan/audit-independen/80-pedoman-gaya-yasir.md). Kita tidak lagi membutuhkan penulis GLM penuh di Langkah 3 karena kerangka HTML sudah dipegang kode.
- **Langkah 3 berupa pemeriksaan kode gratis ditambah panggilan koreksi kecil bila perlu (USD 0 sampai USD 0,05).** Hanya jika saringan kode menemukan kalimat yang melanggar aturan gaya atau kutipan meleset, satu panggilan kecil memperbaiki kartu yang bermasalah saja. *(Sebagai catatan unit ekonomi utuh di website, pengumpulan 90 jawaban ChatGPT dan 90 pencarian Google sebelum tahap laporan tetap memakan biaya API data sekitar USD 1,50 sampai USD 2,50 per pesanan, sehingga total biaya langsung per pesanan berada di kisaran USD 2,00 sampai USD 3,00).*

### 4. Kriteria lulus terukur dan batas berhenti keras

Sebelum satu baris pun dibawa ke website, kode PoC wajib memenuhi tiga ukuran ini pada **ketiga klinik uji**:

- **Lulus pemeriksaan mesin seratus persen.** Nol tanda salah angka di `cekFakta` (di luar `<mark>`), seluruh kutipan cocok harfiah dengan bukti, dan nol pelanggaran pantangan tanda baca maupun kamus istilah di [80-pedoman-gaya-yasir.md](experiments/laporan-konsultan/audit-independen/80-pedoman-gaya-yasir.md) Bagian 3 dan 4.
- **Substansi tepat sasaran di tiga kasus berbeda.** Menangkap keempat temuan kunci pada klinik acuan serta menghasilkan analisis dan kartu yang relevan pada klinik kedua dan ketiga tanpa memaksakan pola klinik pertama.
- **Lulus uji lepas tangan Anda.** Untuk ketiga berkas HTML tersebut, Anda menjawab berani mengirimkannya ke pemilik klinik tanpa mengubah satu huruf pun, dengan biaya tahap laporan maksimal USD 0,65 per klinik.

**Batas berhenti keras:** batasi maksimal dua putaran uji berbayar pada klinik acuan dan satu putaran pada klinik kedua serta ketiga. Apabila sesudah batas itu Anda masih merasa harus menyunting kalimatnya secara manual, hentikan pengejaran "nol intervensi penuh" hari itu juga, dan luncurkan dulu dengan satu tombol tinjauan cepat lima menit oleh Anda untuk sepuluh pembeli pertama agar bisnis segera bergerak.

### 5. Risiko terbesar kembali ke roda hamster dan pencegahnya

Risiko terbesarnya adalah **menjahit kode dan instruksi yang diam-diam menghafal kasus klinik acuan (*overfitting*)**, lalu ketika gagal di klinik kedua dan ketiga kita menambal aturan khusus demi aturan khusus di atas mesin lama 41.000 baris. Dua pagar pencegahnya harus dikunci sejak awal:

- **Jangan menempelkan naskah contoh emas v2 milik klinik acuan secara mentah ke dalam instruksi model**, supaya nama, masalah jam buka, dan pola artikel tahun lama tidak menular ke klinik lain. Kirimkan pedoman [80-pedoman-gaya-yasir.md](experiments/laporan-konsultan/audit-independen/80-pedoman-gaya-yasir.md), skema cetakan blok kartu yang modular, dan tiga pasang kalimat kalibrasi pendek saja.
- **Larang keras menambah jalur baru berdampingan dengan mesin laporan lama di website.** Saat masuk Tahap 4 nanti, paruh penulisan laporan lama yang berlapis-lapis wajib dipensiunkan dan diganti bersih oleh satu jalur perakit kartu yang ramping.
