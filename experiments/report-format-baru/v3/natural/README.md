# Versi natural dari GLM 5.3 Flash dan FlashX (27 November 2026)

Diminta pendiri setelah membaca bacaan buta. Pendiri menilai Versi A (penerjemah gaya) lebih enak, tetapi belum memenuhi standarnya.

- `prompt-pustaka.md`: perintah menulis ulang pustaka paragraf. Model diminta memahami maksudnya, tidak menerjemahkan kata per kata, dan menjaga substansi serta isian. Hasilnya `pustaka-glm-5.3-flash*.md` dan `pustaka-glm-5.3-flashx*.md`. Versi `-bersih` sudah membuang satu kalimat yang terbawa dari spesifikasi lama.
- `prompt-versiA.md`: perintah mereview dan menulis ulang Versi A. Hasilnya `versiA-*.md`, berisi catatan review dan versi baru.
- `A-*` dan `B-*`: keempat versi utuh untuk Lentera sesudah perbaikan.
- `cek-*.json`: pemeriksaan Opus per paragraf.
  - Pustaka Flash: 0 temuan.
  - Pustaka FlashX: 1 serius ("Sayangnya, ini belum sampai ke ChatGPT", sebab yang ditambah).
  - Kedua tulisan ulang Versi A: masing-masing 1 serius (judul tanpa batas "tanpa nama klinik", warisan Versi A).
  - Semuanya sudah diganti kalimat aman sebelum dikirim ke pendiri.
- `review-natural.md`: dokumen review pendiri, juga ada di Google Docs.

Biaya model: GLM sekitar USD 0,006 untuk keempat panggilan, dan pemeriksaan Opus USD 0,21.
