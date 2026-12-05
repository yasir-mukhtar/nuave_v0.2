# Kesimpulan batch uji Nirmala (5 Desember 2026)

Tiga pesanan uji engine berturut-turut untuk Nirmala Dental Depok, resep E5. Tidak ada laporan
yang terkirim. Total biaya rangkaian USD 6,74.

| Pesanan                       | Berakhir di                              | Penyebab langsung                                                               | Biaya |
| ----------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------- | ----- |
| NV-TG9QQZ                     | L2 perbaikan, `order_limit`              | perkiraan biaya menganggap paket cache ditulis ulang; batas USD 5               | 3,71  |
| NV-924VFT (lanjutan)          | L2 sesudah satu perbaikan, `report_held` | satu putaran Qwen 524 + satu tanda nyata ("hanya ketika ia membaca situs Anda") | 1,98  |
| NV-P93ZQN (lanjutan, PR #251) | L2 sesudah dua perbaikan, `report_held`  | lihat di bawah                                                                  | 1,05  |

## Mengapa NV-P93ZQN ditahan

Perbaikan kedua (Opus, tanpa paket cache, USD 0,71) membetulkan kalimat "hanya ketika ia membaca
situs Anda". Pemeriksaan ulang kedua (Qwen, dua putaran streaming, keduanya selesai dan terbaca,
tanpa 524) memberi tiga tanda:

1. "ChatGPT mengutip halaman Nirmala di direktori CariBisnis di 5 dari 5 jawaban" — Qwen: C-N1-5
   tidak mengutip caribisnis.id. **Tanda ini keliru.** Paket bukti (dihitung kode) mencatat
   `situs dikutip: caribisnis.id/...` untuk C-N1-5. Opus sudah menolak tanda yang sama di
   perbaikan pertama dengan alasan yang benar.
2. "ChatGPT mengutip artikel ini di 5 dari 5 jawaban untuk 'dokter gigi spesialis ortodonti'"
   (artikel Damessa) — Qwen: C-P2-4 tidak memuat damessa.id. Kemungkinan besar keliru dengan
   sebab yang sama: teks jawaban tidak memuat daftar kutipan; daftar itu ada di paket.
3. "AI sudah membaca nama dokter ortodonti Anda, tetapi belum memakai Nirmala sebagai jawaban
   untuk orang yang mencari behel." — Qwen: Nirmala tetap muncul 1 dari 5 di dua pertanyaan
   behel. **Tanda ini wajar** (kalimat terlalu mutlak), tetapi kecil.

Akar langsung tanda 1 dan 2: sejak PR #250, pemeriksa L2 hanya menerima kepala paket bukti dan
teks utuh jawaban (`packHead` di `recipe-report.ts`). Daftar situs yang dikutip setiap jawaban
ada di bagian "Bukti per pertanyaan" paket, yang dipotong, dan tidak ada di teks utuh jawaban.
Jadi pemeriksa menilai kutipan tanpa melihat data kutipannya. Perubahan penghemat biaya itu
menciptakan tanda palsu.

## Kesimpulan batch

1. **Bagian data dan L1 andal.** 180 dari 180 jawaban terkumpul; lembar temuan kaya dan sebagian
   besar benar.
2. **Lingkaran periksa-perbaiki tidak menyatu.** Setiap putaran perbaikan membetulkan sebagian
   tanda, dan pemeriksa menemukan tanda lain, sebagian benar (salah hitung yang ditulis model)
   dan sebagian palsu (pemeriksa kurang data). Dua putaran perbaikan tidak cukup, dan tidak ada
   jaminan tiga putaran cukup.
3. **Ini membuktikan akar masalah di peta risiko (`40-kesimpulan.md`):**
   - Hitungan dan sumber kutipan yang ditulis model terus menjadi sumber tanda (R1, R2).
   - Pemeriksa model sebagai veto tidak andal: ia menahan karena tanda nyata maupun karena tanda
     palsu, dan pembetulan satu celah (biaya) membuka celah lain (data pemeriksa).
   - Paruh belakang rantai (L3–L7, PDF, email) masih belum pernah berjalan di engine.
4. **Batch dihentikan di sini.** Meneruskan dengan tambalan berikutnya (memberi pemeriksa daftar
   kutipan, putaran ketiga) bertentangan dengan rekomendasi peta risiko: berhenti menambal per
   kejadian, lalu memindahkan hitungan dan sumber ke kode. Kalau diputuskan lain, satu pesanan
   lanjutan dengan pemeriksa yang diberi daftar kutipan kira-kira USD 0,5–1.

## Bahan untuk sesi perencanaan berikutnya

- Lembar temuan terakhir (dua kali diperbaiki) tersimpan di catatan `r-held` pesanan
  NV-P93ZQN (D1 `nuave-v2-spend`, id pesanan `b59e09014e51537f7f2fdc930838d247`).
- Sumber kutipan per jawaban sudah dihitung kode di paket bukti; cek kutipan bisa dibuat kode
  sepenuhnya, tanpa model.
