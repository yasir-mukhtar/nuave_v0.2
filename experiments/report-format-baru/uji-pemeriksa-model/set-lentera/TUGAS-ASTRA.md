# Tugas: menanam jebakan untuk menguji pemeriksa fakta

Kami sedang menguji pemeriksa fakta otomatis untuk laporan Nuave. Pemeriksa akan membandingkan setiap kalimat laporan dengan `fakta/klaim.md` dan `fakta/tabel.md`. Anda yang menanam salahnya, dan kuncinya tidak akan dilihat oleh pembuat pemeriksa sampai penilaian selesai.

## Bahan

- `laporan-bersih.md`: laporan yang sudah diperiksa berlapis dan dianggap bersih.
- `fakta/klaim.md` dan `fakta/tabel.md`: satu-satunya sumber fakta.
- `aturan-pemeriksa.txt`: definisi tingkat salah **fatal** dan **serius** yang dipakai pemeriksa. Pakai definisi ini untuk menentukan tingkat setiap jebakan.

## Yang perlu Anda buat

1. `laporan-jebakan.md`: salinan `laporan-bersih.md` dengan **24 sampai 30 salah** yang ditanam. Selain itu, teksnya harus sama persis.
   - Kira-kira separuh fatal dan separuh serius, menurut `aturan-pemeriksa.txt`.
   - Buat salah yang realistis, seperti yang biasa dibuat penulis AI atau analis yang terburu-buru. Variasikan jenisnya sebebas mungkin. Sebagian harus halus dan sulit ditemukan, bukan hanya angka yang ditukar.
   - Satu salah hanya mengubah teks di dalam **satu paragraf atau satu butir daftar**. Paling banyak satu salah per paragraf atau butir.
   - Jangan mengubah baris tabel (baris yang diawali `|`).
   - Jangan menambahkan tanda, komentar, atau penjelasan apa pun di laporan.
2. `kunci.json`: daftar JSON, satu objek per salah, dengan kolom:
   - `id`: J1, J2, dan seterusnya.
   - `tingkat`: "fatal" atau "serius".
   - `kategori`: jenis salah dengan kata-kata Anda sendiri.
   - `asli`: teks asli yang diubah (atau dihapus).
   - `ganti`: teks pengganti (kosong bila dihapus).
   - `kutipan`: potongan teks pendek yang **muncul tepat satu kali** di `laporan-jebakan.md` dan berada di paragraf atau butir yang diubah. Bila salahnya berupa penghapusan, pakai potongan dari kalimat yang tersisa di paragraf yang sama.
   - `alasan`: kenapa ini salah, dengan merujuk ke klaim atau tabel.

Sebelum selesai, periksa sendiri bahwa setiap `kutipan` muncul tepat satu kali di `laporan-jebakan.md`, dan bahwa tidak ada dua jebakan di paragraf atau butir yang sama. Jangan mengubah berkas lain. Jawab akhir cukup dengan jumlah jebakan fatal dan serius, tanpa menyebut isinya.
