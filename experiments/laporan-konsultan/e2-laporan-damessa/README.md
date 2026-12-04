# E2: laporan utuh Damessa (Jakarta Pusat)

## Tujuan

Mengembangkan halaman pertama Damessa yang lulus E1 menjadi laporan ringkas tiga
halaman A4 yang dibaca sekali duduk. Ukuran lulus (Astra, `../konsultasi/6-astra.md`):
halaman 2 memperdalam temuan halaman 1, halaman 3 memberi cara cek ulang yang
bisa langsung dipakai, dan pemilik bisa menelusuri alasan setiap tindakan tanpa
mengira status Johar Baru sudah terbukti.

## Cara

- Data: hanya pesanan `7d0aa4cd…` (Damessa, Jakarta Pusat, 2 Desember 2026) dan
  halaman website yang tersimpan bersamanya.
- Claude menulis; kode dipakai untuk mengambil hitungan dan mencocokkan kutipan.
- Biaya model: USD 0.
- PDF: `./buat-pdf.sh` (Pandoc ke HTML dengan `gaya.css`, lalu Chromium lewat
  Playwright `page.pdf()`, A4 tegak, margin 18 mm, teks 11 pt, tanpa kepala dan
  kaki halaman bawaan). Diperiksa dengan `pdfinfo` (3 halaman) dan `pdftoppm`
  (setiap halaman dirender dan dibaca; pertanyaan, cuplikan, dan keterangannya
  berada di halaman yang sama).
- Panjang: 865 kata di PDF (termasuk tabel dan baris batas).

## Rujukan klaim penting

| Klaim | Dasar |
|---|---|
| 1 dari 70 jawaban ChatGPT tanpa nama menyebut Damessa | `counts.chatgpt.unnamedMentions` |
| Ringkasan AI Google tampil 13 dari 70, menyebut Damessa 0 | `counts.google.aiShownUnnamed`, `aiMentionsUnnamed` |
| Ringkasan AI tanpa nama terutama di pertanyaan harga dan ulasan | `byQuestion`: H1 3, H3 4, A3 ("terpercaya ulasan bagus") 4, A1 1, L1 1 |
| Kutipan "24 cabang … Jabodetabek" dan daftar per wilayah tanpa Jakarta Pusat | halaman tersimpan `damessa.id/lokasi` |
| Kelima jawaban N3 menyatakan cabang Jakarta Pusat belum tercantum; kutipan | ChatGPT N3-1…5; kutipan dari N3-4 (bagian tengahnya aslinya bercetak tebal) |
| Tawaran cabang Tebet dan Pondok Bambu | ChatGPT N3-1 (juga N3-4) |
| 4 dari 5 ringkasan harga menyebut Johar Baru | Google N2-1, N2-2, N2-4, N2-5 (N2-3 tidak) |
| Kutipan "Harga scaling gigi di Damessa (termasuk cabang Jakarta Pusat …)" | Google N2-4 (penanda sorotan Google dan cetak tebal dibuang) |
| Kutipan yang berhati-hati (dua potongan persis) | Google N2-5: "Belum tercatat cabang resmi Damessa di wilayah Jakarta Pusat secara langsung" dan "sebaiknya konfirmasi langsung ke CS sebelum berkunjung"; isi tengahnya (unggahan media sosial, Johar Baru) diparafrasekan |
| Rujukan Instagram | Google N2-1, `instagram.com/p/DE7E7wNSVKh/` |
| "bagus nggak": ringkasan tampil 4 dari 5, 2 menyebut Johar Baru | Google N1-1…5 (N1-3 tanpa ringkasan); Johar Baru di N1-4 dan N1-5 |
| Asuransi: 1 dari 5 ringkasan menyebut Johar Baru | Google N4-1 |
| Alamat Johar Baru tidak ada di website yang dibaca | pencarian "percetakan" dan "johar" di 100 halaman tersimpan: 0 hasil |
| Cicilan: urutan kelima, kutipan, tautan /keuntungan (halaman itu tidak termasuk 100 halaman tersimpan, jadi isinya tidak diklaim), tanpa alamat; klinik lain diberi lokasi di Jakarta Pusat | ChatGPT A2-1 (Orange Gunung Sahari, A+ Kemayoran, NUI Cempaka Putih Barat, Tooth's Kingdom Bendungan Hilir; Damessa tanpa baris lokasi) |
| Tabel cek ulang | N3, N2, N1, A2 seperti di atas |

## Batas bukti

- Status alamat Johar Baru belum dipastikan. Website hanya dibaca 100 halaman;
  alamat itu bisa ada di halaman lain. Laporan menulisnya sebagai "tidak ada di
  halaman website Anda yang kami baca" dan menaruh batas ini di halaman 1 dan 3.
- Unggahan Instagram yang dirujuk Google tidak kami buka; isinya tidak diklaim.
- Gambir disebut di satu ringkasan (N1-5): disimpan di sini sebagai keterangan
  yang belum terkonfirmasi, tidak masuk laporan (keputusan Astra).
- Bagian "Apa artinya bagi Anda" memakai dua kemungkinan bersyarat ("kalau alamat
  itu benar / keliru"), bukan pernyataan tentang perilaku pasien.

## Hasil draf pertama

Astra: belum lulus untuk ditunjukkan ke Yasir (`../konsultasi/7-astra.md`). Susunan
tiga halaman bekerja, hitungan cocok; tiga kalimat perlu diperbaiki: (1) "ChatGPT
memberi tahu orang bahwa cabang itu tidak ada" melebihi isi jawaban ("belum
tercantum"); (2) kutipan N2-5 dipotong sehingga keraguan Google hilang; (3)
"informasi cicilan yang jelas di website Anda" tidak bisa diklaim karena halaman
/keuntungan tidak terbaca.

## Revisi 1

Ketiga kalimat diganti sesuai arahan Astra; PDF dicetak ulang.

## Hasil revisi 1

Menunggu pemeriksaan akhir Astra.
