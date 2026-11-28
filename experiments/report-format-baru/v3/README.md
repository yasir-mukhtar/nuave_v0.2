# Versi 3: uji pustaka paragraf lawan penerjemah gaya (26 November 2026)

Mengikuti keputusan [2026-11-26 (siang)](../../../docs/DECISION_LOG.md).

1. **Kesimpulan diperbaiki dan diperiksa** (`klaim.md`, `cek-kesimpulan/`). S0–S8 ditulis ulang dengan sumber dan kelompok pertanyaan yang tepat, ditambah daftar "Didukung" dan "Dibatasi". S9 ditambahkan untuk lampiran asuransi. Pemeriksa Opus menemukan dua masalah. S5 sudah diperbaiki. S9 menunggu keputusan pendiri.
2. **Ide 1, pustaka.** `pustaka-spesifikasi.md` berisi makna, isian, dan syarat pakai, lalu GLM menulis drafnya (`pustaka-draf-glm.md`, hampir sama dengan kalimat makna Claude). Hasil yang dirapikan ada di `pustaka.md`. Isian Lentera ada di `data-lentera.json`, dan rakitannya di `ide1-final.md`. Pemeriksa menemukan satu salah di paragraf pustaka H-bernama-cocok, yang sudah dibuang dari pustaka, dan S9 yang masih menunggu.
3. **Ide 2, penerjemah gaya** (`ide2.mjs`). Draf datar Opus ada di `ide2-drafA.md`, tulisan ulang GLM di `ide2-glm-raw.md`, pemeriksaan pasangan di `ide2-cek-pasangan.json` (2 dari 25 baris dikembalikan karena GLM menambah "padahal" dan "meski"), dan hasilnya di `ide2-final.md`.
4. **Bahan review pendiri** ada di `review-pendiri.md`, juga di Google Docs. Kuncinya di `KUNCI-BACAAN-BUTA.md`.

Biaya total versi 3 sekitar USD 0,55. Belum diuji pada klinik kedua karena datanya belum ada.
