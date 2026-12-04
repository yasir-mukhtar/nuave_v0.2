# Isian pelanggan untuk laporan klinik (usul Opus, putaran 1)

Permintaan Yasir (4 Desember 2026): "Oke bisa, tapi coba brainstorm dulu bertiga
field isiannya seperti apa yang memberikan clarity maksimal dan mengurangi
friksi customer dalam memberi insightnya? Misalnya paling tidak dengan
pertanyaan yang jelas atau memberi contoh jika harus free text."

## Untuk apa isian ini

Isian dipakai untuk tiga hal, dan hanya untuk itu.

1. **Memilih pertanyaan yang diajukan ke AI.** Kalau klinik ingin mendorong
   behel, pertanyaan perawatan harus memuat behel. Hari ini pertanyaan dipilih
   dari situs saja.
2. **Menjawab keputusan yang sedang ditimbang.** Ini yang membuat laporan E5
   terasa personal ("promo scaling khusus Depok belum perlu").
3. **Mencocokkan kata AI dengan fakta klinik.** Harga, jam buka, rekanan
   asuransi. Tanpa ini, laporan hanya bisa membandingkan AI dengan situs.

Isian bukan bukti. Di laporan selalu ditulis "menurut pengelola klinik".

## Prinsip

- **Pilih, jangan ketik.** Setiap isian punya pilihan siap klik. Teks bebas
  hanya sebagai tambahan, dengan contoh di dalam kolom.
- **Konfirmasi, jangan minta ulang.** Fakta yang sudah terbaca dari situs
  ditampilkan untuk dibenarkan, bukan diketik dari nol.
- **Boleh dilewati.** Setiap layar punya "Lewati". Laporan tetap jadi, hanya
  bagian terkait yang lebih umum.
- **Maksimal empat layar, sekitar dua menit.**
- **Satu pertanyaan, satu layar**, dengan satu kalimat alasan "Kami pakai ini
  untuk ...".

## Layar yang diusulkan

Isian ini muncul sesudah situs klinik dibaca, supaya layar 3 bisa diisi
otomatis.

### Layar 1. Layanan yang ingin ditambah pasiennya

- Pertanyaan: "Layanan apa yang paling ingin Anda tambah pasiennya dalam tiga
  bulan ke depan?"
- Bantuan: "Pilih paling banyak dua. Kami akan bertanya ke ChatGPT dan Google
  tentang layanan ini."
- Pilihan (diambil dari layanan di situs klinik, diurutkan): Scaling, Behel,
  Implan, Veneer, Bleaching, Gigi anak, Cabut gigi bungsu, Lainnya (teks
  pendek).

### Layar 2. Keputusan yang sedang ditimbang

- Pertanyaan: "Keputusan pemasaran apa yang sedang Anda pertimbangkan?"
- Bantuan: "Kami akan menjawabnya di laporan berdasarkan apa yang kami temukan."
- Pilihan (satu):
  - Membuat promo atau diskon
  - Memasang iklan Google atau media sosial
  - Mendaftar di marketplace kesehatan, misalnya HDmall
  - Memperbarui situs atau menambah halaman
  - Mengumpulkan lebih banyak ulasan Google
  - Belum ada keputusan khusus
- Kolom tambahan, tidak wajib: "Ceritakan sedikit, kalau mau." Contoh di dalam
  kolom: "Misalnya: perlu tidak promo scaling khusus Depok, atau cukup
  menonjolkan harga jujur yang sudah ada?"

### Layar 3. Benarkan yang kami baca dari situs Anda

- Pertanyaan: "Apakah informasi ini masih berlaku?"
- Bantuan: "AI sering mengutip informasi dari situs Anda. Kami akan memeriksa
  apakah AI menyebutnya dengan benar."
- Isi otomatis dari pembacaan situs, masing-masing dengan "Benar" atau "Ubah":
  - harga "mulai dari" untuk layanan yang dipilih di layar 1;
  - jam buka;
  - cabang di wilayah ini.
- Kalau situs tidak menulis harga layanan itu: kolom harga kosong, dengan
  contoh "Misalnya: Rp249.000, atau kisaran Rp5–13 juta". Boleh dikosongkan.

### Layar 4. Asuransi dan cicilan

- Pertanyaan: "Rekanan asuransi apa yang berlaku di cabang ini?"
- Bantuan: "AI sering ditanya soal ini. Kami akan mencocokkan jawabannya."
- Pilihan banyak: daftar penyelenggara yang sering disebut AI di wilayah itu
  (misalnya Admedika, Owlexa, Fullerton) dan BPJS Kesehatan, ditambah
  "Lainnya" (teks pendek) dan "Tidak menerima asuransi".
- Satu pilihan tambahan: "Bisa cicilan?" Ya, lewat ... (teks pendek, contoh
  "Misalnya: CARE NOW, kartu kredit") / Tidak.

## Yang sengaja tidak ditanyakan

- Jumlah pasien, omzet, anggaran iklan. Tidak dipakai laporan dan terasa
  mengorek.
- Pesaing yang ditakuti. AI yang menunjukkan pesaingnya. Bisa ditambahkan
  nanti kalau terbukti berguna.
- Promo yang sudah berakhir. Tercakup di layar 3 ("Ubah" pada harga).

## Pertanyaan untuk Astra dan Fable

1. Apakah layar 1 sebaiknya mengubah pertanyaan yang diajukan ke AI, atau cukup
   menentukan fokus laporan? Mengubah pertanyaan membuat laporan lebih relevan,
   tetapi dua klinik jadi tidak bisa dibandingkan dengan pertanyaan yang sama.
2. Layar 3 butuh pembacaan situs selesai sebelum isian. Di alur website,
   pembacaan situs sudah terjadi sebelum isian. Apakah ini cukup, atau ada
   risiko pelanggan menunggu?
3. Apakah empat layar terlalu banyak untuk laporan Rp249.000?
