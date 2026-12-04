# Pembaca kedua (Fable): laporan Nirmala, M3 Spec 031

**Putusan: BELUM.** Ada tiga kesalahan isi. Ketiganya kecil dan bisa dibetulkan
tanpa mengubah cerita laporan.

Secara umum laporan ini kuat. Ceritanya khas Nirmala (kuat di spesialis, hilang
di harga dan cicilan). Tiap temuan punya bukti yang melemahkan. Keputusan
pemilik soal iklan dijawab di depan, dengan batasnya. Sarannya masuk akal.

## Kesalahan isi

1. **"Kami tidak tahu dari mana angka itu diambil" (estimasi behel
   Rp12.000.000). Jenis 2.**
   - Kalimat ini ada di bagian 5, sekali di paragraf dan sekali di tabel.
   - Bukti kita sendiri memuatnya. H-2, halaman Nirmala di Alodokter, menulis
     "Pemasangan Kawat Gigi / Biaya mulai dari Rp12.000.000" dan "Bahan Metal Rp
     12.000.000".
   - H-2 juga memuat "Rp16.000.000", yang cocok dengan "Klinik Gigi Nirmala |
     Rp16 juta" untuk implan.
   - Jadi laporan menyatakan tidak tahu, padahal sumber yang paling mungkin
     sudah dibaca.
   - Akibatnya ke saran: Hal 3 hanya meminta Alodokter memeriksa harga scaling.
     Seharusnya behel dan implan juga, apalagi behel adalah layanan prioritas
     pemilik.

2. **"Satu jawaban ChatGPT memakai angka lain, yaitu Rp269.000 sampai
   Rp538.000" (Temuan 3). Salah hitung.**
   - Angka itu ada di dua jawaban, C-N2-3 dan C-N2-4.
   - C-N2-4 bahkan menulis "Sumber: caribisnis.id".
   - Laporan hanya menyebut angkanya "sama dengan" CariBisnis, padahal
     sumbernya disebut langsung oleh ChatGPT.

3. **"Temukan dan klaim profil Google cabang Margonda, karena kami tidak
   menemukan profil itu" (Hal 3, dan baris terakhir tabel cek ulang). Jenis 2,
   dan sarannya tidak masuk akal.**
   - Laporan sendiri mengutip Ringkasan AI Google, "rating 4,8 dari 5
     (berdasarkan 191 ulasan)".
   - G-N1-1 menulis "191 ulasan di Google".
   - ChatGPT menampilkan kartu klinik Nirmala.
   - Jadi profil itu ada. Yang gagal adalah pencarian kami.
   - Kegagalan pengambilan data kami tidak boleh menjadi pekerjaan pelanggan.
   - Cukup tulis: "Periksa jam buka dan tautan situs di profil Google Anda. Kami
     tidak berhasil membukanya."

## Catatan kata (bukan kesalahan isi)

- Judul Temuan 2, "ketika ia menjawab hanya dari rating dan jumlah ulasan",
  menulis dugaan sebagai fakta. Isi temuannya sudah benar memakai "dugaan kami".
- Temuan 5, "Jam buka sampai 21.00 adalah alasan ChatGPT menyebut Nirmala":
  ganti dengan "tampaknya alasan".
- Temuan 4, "Behel adalah perawatan yang sering dibayar dengan cicilan": tidak
  ada di bukti. Hapus, atau tandai sebagai penilaian.

## Yang saya cek dan cocok

- Tabel 18 pertanyaan: semua angka ChatGPT, dan angka Ringkasan AI Google yang
  saya hitung.
- Rp700.000 di 5 dari 5 jawaban, untuk ChatGPT dan Ringkasan AI Google.
- Jam 09.00–20.00 di 3 dari 5 Ringkasan AI.
- BCA Life di 4 jawaban Ringkasan AI.
- Nirmala urutan pertama di kelima jawaban gigi bungsu, dan di kelima jawaban
  behel dan clear aligner.
- Orange pertama di 5 dari 5 biaya scaling (laporan menulis "rekomendasi utama
  di 3 dari 5", ukuran yang lebih ketat).
- FDC Margonda pertama di 5 dari 5 buka malam.
- Global Aesthetic pertama di 5 dari 5 veneer.

Yang tidak bisa saya cek dari `lengkap.json`: "11 jawaban tanpa kutipan" dan
hitungan situs yang dikutip.

## Untuk engine

- Kesalahan 1 lolos karena tidak ada langkah yang mencocokkan angka di jawaban
  AI dengan angka di halaman pihak ketiga yang sudah dibaca. Itu bisa dikerjakan
  kode.
- Kesalahan 3 lolos karena aturan "profil tidak ditemukan" hanya melarang klaim
  rating. Aturan itu belum melarang saran yang bertumpu pada ketiadaan profil.
