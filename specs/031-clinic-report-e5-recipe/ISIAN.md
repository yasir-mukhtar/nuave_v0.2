# Spec 031: isian pelanggan

> Disetujui Yasir 4 Desember 2026. Disusun Opus, disepakati Astra dan Fable.

Permintaan Yasir (4 Desember 2026): "Oke bisa, tapi coba brainstorm dulu bertiga
field isiannya seperti apa yang memberikan clarity maksimal dan mengurangi
friksi customer dalam memberi insightnya? Misalnya paling tidak dengan
pertanyaan yang jelas atau memberi contoh jika harus free text."

Draf 1 (empat layar) ditinjau Astra (`35-astra.md`) dan Fable (`35-fable.md`).
Keduanya menilai empat layar terlalu banyak, dan isian tidak boleh membuat
pesanan menunggu. Draf ini menggabungkan keduanya.

## Untuk apa isian ini

1. **Memilih dua pertanyaan layanan** yang diajukan ke AI.
2. **Menjawab keputusan yang sedang ditimbang** pemilik klinik.
3. **Mencocokkan kata AI dengan fakta klinik**: cabang, harga, jam buka,
   asuransi.

Isian bukan bukti. Di laporan selalu ditulis "menurut pengelola klinik".

## Prinsip

- Pilih, jangan ketik. Teks bebas hanya tambahan, dengan contoh di kolomnya.
- Konfirmasi, jangan minta ulang. Fakta dari situs ditampilkan untuk
  dibenarkan.
- Pesanan tidak pernah menunggu isian. Yang tidak diisi dilewati.
- Jangan mengisi pilihan dari jawaban AI. Misalnya, daftar rekanan asuransi
  tidak diisi dari apa yang dikatakan ChatGPT.
- Teks bebas disaring (data pribadi, nomor, tautan) sebelum dikirim ke model.

## Bagian A. Di formulir pesanan (sebelum pesanan berjalan)

Satu blok di bawah situs, nama, wilayah, dan email. Sekitar 30 detik.

**A1. Layanan**

- Pertanyaan: "Layanan apa yang ingin lebih sering ditemukan calon pasien di
  [wilayah]?"
- Bantuan: "Pilih paling banyak dua. Kami akan bertanya ke ChatGPT dan Google
  tentang layanan ini."
- Pilihan cepat: Scaling, Behel, Implan, Veneer, Bleaching, Gigi anak, Cabut
  gigi bungsu, Lainnya (teks pendek), Belum ada prioritas.
- Kalau dilewati atau "Belum ada prioritas": dipakai layanan yang paling
  ditonjolkan situs, seperti sekarang.

**A2. Keputusan (tidak wajib)**

- Pertanyaan: "Apa yang sedang Anda pertimbangkan untuk layanan ini?"
- Pilihan: Membuat promo atau diskon · Memasang iklan · Memperbarui halaman
  layanan di situs · Mendaftar di marketplace kesehatan · Mengumpulkan ulasan
  Google · Belum ada keputusan.
- Kolom tambahan dengan contoh yang menyesuaikan pilihan. Misalnya, kalau
  memilih promo: "Misalnya: perlu tidak promo scaling khusus Depok, atau cukup
  menonjolkan harga yang sudah ada?"
- Kalau kosong: laporan tidak menulis bagian "jawaban atas keputusan Anda".

## Bagian B. Konfirmasi fakta (sesudah situs terbaca, tidak menahan pesanan)

Muncul di halaman kemajuan pesanan, dan sebagai tautan di email "pesanan
diterima", begitu situs selesai dibaca (beberapa menit). Pengumpulan jawaban AI
berjalan sekitar 20–30 menit, jadi ada waktu. Jawaban yang masuk sebelum
penyelidik mulai dipakai. Yang tidak masuk dilewati.

Satu layar, tiga blok, masing-masing dengan "Masih berlaku", "Perlu diubah",
"Belum tahu":

1. **Cabang di [wilayah]**, terisi dari situs.
2. **Harga mulai** untuk layanan pilihan A1, terisi dari situs bila ada,
   dengan syarat harganya bila tertulis. Kalau tidak tertulis: kolom kosong
   dengan contoh "Misalnya: Rp249.000, atau kisaran Rp5–13 juta".
3. **Jam buka**, terisi dari situs. Ditambah satu pertanyaan: "Menerima
   asuransi?" Ya · Tidak · BPJS Kesehatan · Belum tahu.

Daftar nama rekanan asuransi dan cicilan tidak ditanyakan. Kalau AI menyebut
rekanan, laporan menulis "perlu dipastikan".

## Penjaga wilayah

Kalau situs memuat daftar cabang yang terbaca, dan tidak satu pun ada di
wilayah yang dipilih (kasus Damessa di Jakarta Pusat), pesanan ditahan sebelum pertanyaan diajukan, dan
pelanggan diminta memilih wilayah lain. Ini satu-satunya keadaan pesanan
menunggu pelanggan. Kalau daftar cabang tidak terbaca, pesanan tetap jalan.
Uji: Damessa harus tertahan, Orange harus lolos.

## Pertanyaan yang diajukan ke AI

- 16 pertanyaan inti dari templat tetap untuk semua klinik gigi, diisi nama
  wilayah dan, untuk empat pertanyaan bernama, nama klinik.
- 2 pertanyaan layanan diisi dari A1 (atau dari situs bila A1 dilewati).
- Seluruh 18 pertanyaan disimpan per klinik dan dipakai lagi persis saat cek
  ulang.
