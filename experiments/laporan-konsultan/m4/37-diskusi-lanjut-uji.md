# Diskusi: melanjutkan uji yang gagal, batas biaya selama uji (5 Desember 2026)

## Kejadian
Pesanan uji E5 Nirmala (NV-TG9QQZ, live, payment_kind test) di v2.nuave.ai berhenti dengan
failure_code `order_limit` pada langkah L2 fix (Opus), sesudah: data lengkap (74 halaman, 90+90
jawaban, 140 urai, 19 halaman D3, paket bukti 156 ribu karakter markdown), L1 plan/B1/B2 selesai
tanpa terpotong, L2 Qwen menandai 3 masalah (satu karena satu run Qwen 524 timeout).
Biaya nyata USD 3,71 (Opus 2,12; DataForSEO 0,74; urai 0,41; Qwen 0,39 termasuk 0,24 yang
ditagih sebesar batas karena 524). Sisa batas 1,29; perkiraan batas atas panggilan fix 1,9
(paket cache dihitung 2× harga tulis padahal sudah tersimpan; biaya nyata fix ~0,45). Tanpa
penolakan, total pesanan ini diperkirakan ~5,2.
Catatan teknis: tenggat pesanan klinik 120 menit (deadline_at 03:51, pesanan mulai 01:51);
batas per pesanan berupa hold USD 5 di provider_spend (baris order_hold); semua langkah resep
tersimpan per catatan di clinic_records sehingga bisa dilanjutkan dari langkah yang gagal.

## Usul Opus sebelumnya
1. Perkiraan batas atas menghitung paket yang sudah ditulis ke cache sebagai baca cache.
2. Pemeriksa Qwen L2 hanya menerima lembar + teks utuh yang dirujuk, tanpa seluruh paket.
Lalu ulang pesanan uji dari awal (A) atau dengan batas USD 6 (B).

## Tantangan Yasir (bukan instruksi, untuk didiskusikan)
1. Dua usulan perbaikan dikerjakan.
2. Uji sebelumnya dilanjutkan dari bagian yang gagal sampai laporan jadi; tujuan uji adalah
   konsistensi kualitas, bukan harga. Tidak mengerti kenapa harus ulang dari awal. Uji baru dari
   awal cukup setelah batch uji selesai, sebelum rilis.
3. Selama uji, longgarkan batas supaya tidak boros mengulang karena salah perkiraan harga:
   batas atas USD 10.
"Saya merasa rugi pengujian sering gagal, keluar biaya, dan harus ngulang dari awal tanpa
dapat hasil dari pengujian sama sekali."

## Pendapat Opus
Setuju dengan ketiganya, dengan catatan:
- (2) Benar. Mesin memang dibuat bisa dilanjutkan; mengulang dari awal membuang USD 3,7 dan
  1,2 jam tanpa menambah informasi soal kualitas. Tetapi jangan lewat SQL tangan setiap kali:
  buat satu perintah pendiri "lanjutkan pesanan uji" (hanya pesanan uji, hanya yang gagal karena
  sebab yang bisa dilanjutkan: order_limit, tenggat, galat langkah, report_held setelah perbaikan
  kode), yang membuka ulang pesanan dari catatan terakhir dengan tenggat baru dan hold baru.
  Untuk pesanan ini, perintah itu dipakai sekali sesudah dua perbaikan dipasang.
- (3) Setuju untuk pesanan uji saja (payment_kind test), lewat pengaturan terpisah, misalnya
  batas USD 10 dan tenggat uji 4 jam. Biaya nyata tetap dicatat dan dilaporkan; USD 5 tetap
  menjadi kriteria lulus yang diukur dari biaya nyata, bukan rem keras selama uji. Pesanan
  pelanggan tetap USD 5.
- Tambahan: kalau sebuah uji gagal di tengah, laporkan apa yang sudah didapat (lembar temuan
  yang sudah jadi bisa dibaca dan dinilai), supaya biaya tidak hilang tanpa hasil.
