# E2b: Damessa dalam format gabungan

## Tujuan

Menguji format gabungan yang diputuskan Astra (`../konsultasi/9-astra.md`): cara
contoh emas menjelaskan, cara E1/E2 membuktikan. Pembanding: PDF E2
(`../e2-laporan-damessa/damessa.pdf`), pesanan dan tanggal yang sama.

## Cara

- Data: hanya pesanan `7d0aa4cd…` (Damessa, Jakarta Pusat, 2 Desember 2026) dan
  halaman website yang tersimpan bersamanya. Biaya model USD 0.
- PDF: `./buat-pdf.sh` (sama dengan E2; `gaya.css` ditambah gaya lampiran, tabel
  kecil, dan judul yang tidak terpisah dari isinya). Diperiksa dengan `pdfinfo`
  dan render `pdftoppm` per halaman.
- Panjang: 6 halaman A4, 1687 kata di PDF (termasuk lampiran dan tabel). Isi utama
  (halaman 1–4) sekitar 1.300 kata.

## Yang ditambahkan dibanding E2, dan keputusan pemilik yang dibantunya

| Tambahan | Keputusan yang dibantu |
|---|---|
| Penjelasan ringkasan AI Google saat pertama disebut | Pemilik paham apa yang sedang dibandingkan |
| "Klinik dan wilayah yang kami periksa" | Pemilik tahu apa yang diukur dan kenapa pertanyaan diulang |
| Kontras jawaban cicilan: klinik dengan halaman cabang Jakarta Pusat disebut beserta lokasi, Damessa tanpa alamat | Menunjukkan akibat nyata dari tidak adanya keterangan cabang, tanpa menyimpulkan sebab |
| Pesaing yang paling sering disebut (Orange, Djani, FDC) | Memberi ukuran tanpa daftar panjang |
| Ringkasan AI tidak tampil (9 pertanyaan) dibedakan dari tampil tetapi tidak menyebut (13 ringkasan, 0) | Arahan Astra soal dua jenis nol |
| Harga scaling cocok dengan halaman layanan; promo belum bisa dicocokkan | Pemilik tahu bagian mana yang sudah benar dan tidak perlu disentuh |
| Siapa yang mengerjakan, langkah, tanda selesai | Pekerjaan bisa langsung dibagikan |
| Yang ditunda (halaman/iklan Jakarta Pusat; pekerjaan teknis website) | Mencegah pekerjaan yang bisa memperkeruh keterangan lokasi |
| Lampiran A: pesan untuk pengelola cabang | Bisa langsung diteruskan |
| Lampiran B: 18 pertanyaan | Rincian bukti dan pembanding cek ulang |

## Rujukan klaim baru (klaim lama sama dengan README E2)

| Klaim | Dasar |
|---|---|
| A2-1: lima klinik; Orange Gunung Sahari urutan 1 dengan lokasi Gunung Sahari, Sawah Besar, tautan /jakarta-pusat; A+ Kemayoran, NUI Cempaka Putih Barat, Tooth's Kingdom Bendungan Hilir diberi lokasi; Damessa urutan 5 tanpa baris lokasi | ChatGPT A2-1 |
| Pesaing teratas tanpa nama: Orange Dental 36, Djani 34, FDC 24 dari 70 | `counts.chatgpt.brandsUnnamed` |
| Ringkasan AI tampil di 5 dari 14 pertanyaan tanpa nama (H1, H3, A1, A3, L1); 9 tanpa ringkasan | `byQuestion` |
| Pertanyaan bernama: 20 dari 20 jawaban ChatGPT menyebut Damessa | `counts.chatgpt.namedMentions` / `byQuestion` N1–N4 |
| Harga normal Rp550.000–770.000 di kelima jawaban N2; halaman layanan "Harga mulai dari Rp 550,000 sampai Rp 770,000" | ChatGPT N2-1…5; halaman tersimpan `damessa.id/layanan/dental-treatment/scaling-gigi` |
| Promo Rp249.000 pasien baru di 4 dari 5 jawaban; halaman promo tidak terbaca | ChatGPT N2-1, 2, 3, 5 (N2-4 tidak) |
| Kelima jawaban N1 menilai positif; kutipan "cukup layak dipertimbangkan, terutama untuk perawatan gigi keluarga" | ChatGPT N1-1…5; kutipan dari N1-2 dan N1-5 |
| Lampiran A: tiga kemungkinan status (aktif, bekas cabang, bukan alamat Damessa) | arahan Astra, `../konsultasi/10-astra.md` |
| Lampiran B | `counts.byQuestion`, kolom chatgptMentions, aiShown, aiMentions |

## Batas bukti

Sama dengan E2, ditambah:
- Halaman /keuntungan, halaman promo, dan halaman partner asuransi tidak termasuk
  100 halaman tersimpan; isinya tidak diklaim.
- Daftar asuransi yang disebut ChatGPT (N4) tidak dimasukkan karena halaman
  partner asuransi tidak terbaca.

## Hasil draf pertama

Astra: belum lulus (`../konsultasi/10-astra.md`). Halaman pertama, harga, cicilan,
dan Lampiran B lulus. Diperbaiki: rincian ulasan pengalaman medis seseorang
dihapus (tidak perlu untuk keputusan harga atau lokasi); simpulan harga dipersempit
ke yang benar-benar dicocokkan; dugaan penyebab di bagian cicilan dan penilaian
"persoalan di luar website" dihapus; Lampiran A bisa dijawab sekali kirim.

## Hasil revisi 1

Menunggu pemeriksaan akhir Astra.
