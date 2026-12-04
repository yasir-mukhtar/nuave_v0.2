# Spec 031 M0: arti "disebut" dan hitungan (4 Desember 2026)

**Penyebab selisih Orange "promo scaling" (engine 3, teks 2).** Di jawaban
keempat, Orange tidak disebut di teks jawaban, tetapi muncul di daftar kartu
klinik yang ditampilkan ChatGPT di samping jawaban ("Klinik Gigi Orange Dental
Sawangan"). Engine sejak Spec 029 menghitung teks dan kartu bersama.

**Putusan.** "Disebut" di laporan berarti nama ada di teks jawaban. Kartu
klinik dihitung terpisah. `count.ts` kini menyimpan tiga angka per pertanyaan:
`chatgptTextMentions`, `chatgptCardMentions`, dan `chatgptMentions` (gabungan,
seperti sebelumnya, supaya tidak ada yang berubah diam-diam).

**Uji pada tiga klinik tersimpan** (`hitung-engine.ts` lawan `hitung-teks.py`,
penghitung terpisah di Python): hitungan teks engine sama dengan hitungan teks
terpisah untuk ke-18 pertanyaan Orange, Nirmala, dan Damessa. Lulus.

Hitungan kartu (teks, kartu, gabungan):

| Klinik | Pertanyaan dengan kartu |
|---|---|
| Orange | H1 5/2/5, H2 5/5/5, A2 5/2/5, L1 1/1/1, **L2 2/2/3**, N1 5/2/5, N2 5/5/5, N3 5/2/5 |
| Nirmala | T2 3/1/3, T3 4/3/4, P1 3/1/3, P2 4/3/4, L1 5/3/5, L2 5/5/5, N1 5/3/5, N2 5/1/5, N3 5/5/5 |
| Damessa | N2 5/1/5, N3 5/5/5 |

Hanya Orange L2 yang berbeda antara teks dan gabungan. Biaya: USD 0.
