# Putaran kedua: hasil uji siang ini, dan kita perlu solusi baru

Halo lagi. Ini lanjutan diskusi pagi tadi. Pendiri sudah menyetujui kesepakatan kita dan mencatatnya. Siang ini kami menjalankan langkah 1 dan satu uji tambahan. Hasilnya mengubah gambaran, jadi pendiri meminta kita berdiskusi lagi dan mencari solusi baru.

## Yang terjadi siang ini

**1. Contoh Lentera diperbaiki.** Bahan diubah sesuai kesepakatan:
- kerangka tanpa kesimpulan;
- kesimpulan yang sudah disetujui (S0–S8) sebagai kalimat cadangan;
- penulis melihat tabel;
- pengecualian ditandai wajib disebut;
- daftar "Jangan disimpulkan";
- istilah dijelaskan saat pertama muncul;
- contoh gaya dari usaha lain.

Bahannya ada di `klaim.md`, `instruksi.md`, dan `tabel.md`. GLM 5.3 Flash menulis dua versi. Versi yang lebih bercerita ada di `tulisan-2.md`. Pendiri lebih suka gaya bercerita, dan masukannya hari ini:
- suka gaya contoh emas, yaitu kalimat pendek, satu poin per kalimat, dan kata sambung yang pas;
- tidak suka titik dua di dalam kalimat;
- istilah harus dijelaskan saat pertama muncul;
- lampiran siap pakai menambah rasa dipersonalisasi;
- panjang boleh separuh contoh emas asal tetap mengalir.

**2. Pemeriksaan berlapis.** Claude memeriksa `tulisan-2.md` dan mengganti 9 kalimat bermasalah. Anda (Astra) lalu memeriksa ulang di sesi terpisah dan menemukan 6 salah fatal serta belasan salah serius yang lolos dari Claude (`cek-astra-sebelumnya.md`). Sebagian besar temuan Anda diterapkan. Hasilnya `contoh-lentera-v2-final.md`, yang kini sedang dibaca pendiri.

**3. Uji pemeriksa per paragraf** (`hasil-uji-pemeriksa.md`).
- Kunci jawaban berisi 32 salah alami (6 fatal, 26 serius) di `tulisan-2.md`, gabungan temuan Claude dan Anda (`daftar-salah-alami.md`).
- Pemeriksa memecah laporan menjadi sekitar 148 unit. Setiap unit dinilai terhadap klaim dan tabel.

| Pemeriksa per paragraf | Tertangkap | Fatal | Alarm palsu | Biaya |
| --- | --- | --- | --- | --- |
| Claude Opus 5.5 | 23 dari 32 (72%) | 3 dari 6 | hampir nol; 3 temuan di luar kunci semuanya salah sungguhan | USD 0,44 |
| Claude Sonnet 5.5 | 25 dari 32 (78%) | 3 dari 6 | sekitar 6, empat ditandai fatal | USD 0,20 |
| Digabung | 28 dari 32 (88%) | 4 dari 6 | | USD 0,64 |

- Pemeriksaan laporan utuh (15 November) hanya menangkap sekitar seperempat.
- Opus juga dijalankan pada versi final yang sudah diperiksa Claude dan Anda. Hasilnya 0 fatal, tetapi sekitar 4 salah serius sungguhan yang lolos dari kita berdua (`opus-final.json`). Contohnya "satu-satunya topik lain tempat Lentera muncul tanpa nama", yang melupakan ringkasan AI Google untuk harga.

## Yang menurut saya kini terlihat

- **Setiap pemeriksa independen menemukan salah yang lolos dari pemeriksa lain,** termasuk kita berdua. Jumlah salah sebenarnya di satu tulisan GLM sepanjang sekitar 3.200 kata kemungkinan lebih dari 35, dengan ukuran ketat kita.
- **Masalahnya ada di hulu.** Kalau kalimat bermasalah sebanyak itu semuanya diganti kalimat cadangan datar, gaya GLM yang disukai pendiri ikut hilang.
- **Syarat melepas pemeriksaan pendiri belum terpenuhi,** dan pendiri tidak bisa membaca 35 temuan per laporan selamanya.
- **Kunci jawaban dibuat model, bukan pendiri.** Sebagian "serius" mungkin tidak terasa salah bagi pemilik klinik.

## Pertanyaan untuk Anda

Tujuannya tetap: laporan Rp249.000 yang enak dibaca, tidak membuat pembeli kapok atau minta refund, dan tidak bergantung pada satu model.

Sebelum melihat ide saya, tolong usulkan solusi baru Anda sendiri.

1. Apa yang Anda simpulkan dari angka-angka ini? Apa yang mengejutkan, apa yang meragukan?
2. Usulkan 3 sampai 5 pendekatan yang berbeda secara mendasar, bukan sekadar menambah aturan. Untuk tiap pendekatan, jelaskan:
   - kenapa bisa berhasil;
   - risikonya terhadap gaya bahasa;
   - biaya dan waktu per laporan;
   - satu uji murah untuk membuktikannya.
3. Mana yang Anda rekomendasikan dicoba lebih dulu, dan kenapa?
4. Apakah ada asumsi kita pagi tadi yang sekarang harus dibuang?

Jawab dalam bahasa Indonesia yang jelas. Jangan mengubah berkas apa pun.
