# Laporan Lentera utuh, versi 5 (27 November 2026)

Seluruh laporan disusun dari pustaka paragraf, sesudah pendiri menyetujui keputusan versi 4 dan memutuskan bahwa hanya GLM 5.3 FlashX yang menulis. Pendiri membaca sekilas saja dan hanya berkomentar bila ada yang gawat.

## Alur

1. `spesifikasi-lengkap.md` berisi pesan, isian, dan selera pendiri untuk semua bagian di luar harga dan asuransi. Pesan bagian harga dan asuransi ada di `pustaka-harga-asuransi.md`, yaitu pustaka v4 ditambah keputusan pendiri.
2. FlashX menulis pustaka (`pustaka-lengkap-flashx.md`). Claude membetulkan dua salah dan mengurangi pembuka yang berulang (`pustaka-lengkap.md`). Kedua salah itu adalah judul yang kehilangan batas "tanpa nama", dan "ringkasan AI Google lebih jarang lagi" yang terbalik dari data.
3. Kode merakit laporan dengan data Lentera dan tabel (`lentera-v5-rakitan.md`). FlashX menulis lima paragraf "Artinya" (`artinya-flashx.md`).
4. Pemeriksaan berlapis:
   - Opus per paragraf, 6 putaran (`cek-v5*.json`). Temuan serius turun dari 15 ke 1, dan yang tersisa itu adalah keputusan pendiri.
   - Claude membaca utuh dan menemukan pengulangan serta urutan paragraf yang menyesatkan.
   - Astra 6.2 sebagai pemeriksa independen (`cek-astra/`): 0 fatal, 4 serius. Dua diterapkan, dua dipertahankan dengan alasan.
5. Hasil akhir ada di `lentera-v5.md`, juga di Google Docs.

## Pelajaran

- Sebagian besar salah ada di paragraf "Artinya" tulisan FlashX, yaitu klaim tentang apa yang dialami calon pasien.
- Sebagian salah hanya terlihat saat laporan dibaca utuh. Contohnya urutan paragraf yang membuat harga Lentera terkesan berasal dari SehatMart, istilah yang dijelaskan terlambat, dan penjelasan yang diulang.
- Perbaikan Claude sendiri beberapa kali memunculkan salah baru, kebanyakan kalimat yang lupa menyebut sumber.
- Pemeriksa Opus tidak stabil. Kalimat yang tidak berubah bisa ditandai di satu putaran dan tidak di putaran lain. Karena itu putaran tidak diulang tanpa akhir, dan keputusan akhir ada pada Claude sebagai juri akurasi.

Biaya model versi 5 sekitar USD 2,40. Hampir semuanya untuk pemeriksaan Opus; FlashX hanya sekitar USD 0,01.
