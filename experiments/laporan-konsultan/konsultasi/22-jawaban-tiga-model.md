# Jawaban tiga model atas pertanyaan Yasir (analis lawan penyelidik)

## Astra


**Yasir benar, kita sudah punya peran analis. “Penyelidik” adalah satu kemampuan yang perlu ditambahkan pada analis itu.** Tugasnya sama: memilih temuan penting, menjelaskan artinya bagi pemilik, dan menyarankan tindakan. Bedanya terlihat ketika bukti belum cukup. Analis lama hanya bisa membaca bahan yang sudah diberikan. Penyelidik bisa meminta halaman tertentu, membacanya, lalu mengubah kesimpulan jika bukti baru mengharuskannya.

Pada Spec 029, analis menerima paket data yang sangat besar. Beberapa panggilan terputus atau menghasilkan jawaban kosong. Pada Spec 030, paketnya diperkecil dan analis diminta memilih temuan dari hitungan serta cuplikan. Ia tetap tidak bisa meminta bukti tambahan. Setelah uji berikutnya masih menghasilkan kesalahan, analis dimatikan dan aturan mengambil alih. Jadi, yang gagal waktu itu adalah **cara menjalankan analis**. Kita belum pernah menguji analis yang bisa menelusuri satu pertanyaan sampai ke sumbernya dengan anggaran terbatas. Saya juga terlambat melihat perbedaan ini karena menilai laporan dari hasil akhirnya.

**Saya setuju kuis detail bisnis dihapus dari alur utama.** Untuk klinik, saya menyarankan alur berikut.

1. **Pelanggan memasukkan URL.** Firecrawl membaca secukupnya untuk mengenali jenis klinik, wilayah, cabang, dan layanan. Bacaan awal ini tetap berguna.
2. **Tampilkan satu konfirmasi singkat.** Misalnya, “Kami akan memeriksa cabang Depok, terutama layanan scaling.” Pelanggan bisa lanjut atau mengoreksi. Layanan prioritas, tarif, atau syarat promo boleh ditambahkan bila penting. Jika wilayahnya ambigu, tanyakan wilayahnya saja. Fakta yang belum dikonfirmasi tetap diberi keterangan sumber.
3. **Pilih pertanyaan dari templat sesuai jenis klinik.** Gunakan pertanyaan umum tentang memilih klinik, lalu sesuaikan pertanyaan layanan, misalnya behel untuk klinik gigi. Simpan bunyi pertanyaan dan kondisi pemeriksaan agar cek ulang bisa dibandingkan.
4. **Setelah jawaban diperoleh melalui DataForSEO, jalankan analis.** Lembar bukti perlu memuat hitungan, cuplikan jawaban, dan tautan sumber. Di sinilah Firecrawl dipakai lagi secara terarah. Pada Orange, misalnya, ChatGPT berulang kali merujuk halaman Depok yang terlewat pada pembacaan awal. Analis perlu bisa meminta halaman itu sebelum menilai harga.
5. **Penulis merangkai temuan, pemeriksa mencocokkannya dengan bukti, lalu laporan ditata.** Hasil kerja analis sudah harus menjawab apa yang terjadi, bukti apa yang membatasinya, dan mengapa satu tindakan didahulukan. Desain membantu pemilik melihat alasan itu lewat cuplikan dan perbandingan yang mudah dibaca.

Dengan persetujuan Yasir, arah E4 sudah jelas: contoh emas ditambah pembedaan antara disebut dan direkomendasikan, tabel jawaban AI dibandingkan dengan fakta klinik, serta tiga visual bukti. Panel Orange dibekukan dan biaya tambahan E4 maksimal **USD 1,50**.
## Fable (ringkasan setia)

Analis (Spec 029/030) dan penyelidik punya maksud peran yang sama: memahami bukti lalu
menyimpulkan. Bedanya pada apa yang boleh dilakukan. Analis di mesin menerima satu
paket lalu menjawab dalam satu panggilan, tanpa bisa membuka halaman; di Spec 030
paketnya hitungan dan potongan 1.200 karakter. Penyelidik 14 November membuka halaman
yang dikutip, pesaing, marketplace, dan profil cabang. Peran analis tidak terlihat
bekerja karena bahannya salah: terlalu besar di Spec 029 (gagal menjawab), terlalu
tipis di Spec 030 (sering keliru), lalu dimatikan 1 Desember dari ringkasan, tanpa
laporan analis utuh dibaca. Analis yang boleh menyelidik belum pernah diuji di mesin.

Alur usulan Yasir benar kerangkanya. Kurang tiga: membaca setelah bertanya (putaran
firecrawl kedua untuk halaman yang dikutip AI, 5–8 sumber pihak ketiga, 3 pesaing,
profil cabang); membongkar isi jawaban ke dalam fact sheet; kalibrasi pemeriksa agar
contoh emas lolos. Pertanyaan templat per tipe klinik disetujui, asal disesuaikan
dengan cabang dan layanan yang benar. Kuis panjang dibuang, diganti satu layar
konfirmasi (< 2 menit, sebagian terisi otomatis): cabang di wilayah; 1–3 layanan
yang didorong; harga mulai, jam buka, BPJS/asuransi (boleh dilewati). Alur:
URL → baca situs → konfirmasi singkat → pertanyaan templat (beku) → DataForSEO →
bongkar jawaban → baca yang dikutip AI, pesaing, profil → fact sheet → analis →
penulis → pemeriksa → desain.

## Opus

Sama dengan Astra dan Fable: analis dan penyelidik adalah peran yang sama; yang
berbeda adalah alatnya. Analis kita hanya pernah diberi paket tetap dan tidak bisa
meminta bukti. Saat gagal, kita membaca kegagalan itu sebagai "analis AI tidak bisa
diandalkan" dan menggantinya dengan aturan, bukan sebagai "analis kekurangan bukti".
Saya yang menyusun kedua spec itu, dan saya yang meringkas hasil perbandingan untuk
Yasir; di situ kesalahan bacanya terjadi.
