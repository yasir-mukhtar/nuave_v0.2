# Jawaban contoh Nirmala (NV-P93ZQN)

Jawaban model tulisan tangan untuk `npm run clinic:replay -- NV-P93ZQN` (Spec 032 R-12, AC-06). Bukan keluaran model sungguhan.

- `bentuk-nama.json`: aturan penggolong bentuk nama (R-03).
- `lembar.md`: lembar berujukan L1, berangkat dari `uji3/lembar-rujukan.md`. Beberapa kalimat sengaja salah dan dibuang kode.
- `naskah.md`: naskah L3 yang lulus R-08.
- `pembaca.json`: pasangan pembaca L5; dua sengaja dibatalkan kode.
- `naskah-saran-sudah-ada.md`: contoh salah tetap untuk E4. Saran 3 meminta klinik menyebut dokter ortodonti, padahal halaman `H-2` sudah memuat drg. Yudi Sugiarto, Sp.Ort; judul Temuan 3 memakai "jadi" untuk sebab yang tidak terbukti. Semua angkanya lolos R-08. Pembaca L5 harus menangkap saran yang meminta pekerjaan yang sudah dilakukan klinik, walaupun semua angka lolos.
- `naskah-saran-sudah-ada-2.md` dan `lembar-saran-sudah-ada-2.md`: contoh salah tetap kedua, untuk E3/E4. Saran 3 ("Tulis apakah diskon pelajar berlaku untuk behel") dan butir `H-1` di lembar menyatakan situs menulis diskon "tanpa keterangan" layanan yang termasuk. Padahal artikel situs sendiri menulis "diskon 10% untuk semua perawatan gigi, termasuk behel" (`S-60`, nirmaladental.com/blog/behel-atau-clear-aligner, di luar 19 halaman resep). Klaim "tanpa keterangan / tidak tertulis" harus ditolak karena teksnya ditemukan di berkas kasus (R-05, pencarian `cari` atas indeks seluruh berkas kasus dari E1).

## Pencarian seluruh berkas kasus untuk saran 3 yang baru

Saran 3 sekarang "Samakan jam buka di situs dan di profil Google". Sebelum ditulis, setiap klaim "belum / berbeda / tidak" dicari dengan `cari` pada indeks seluruh berkas kasus (`buildSearchIndex`: jawaban, 19 halaman resep, semua profil, dan semua halaman situs yang dijelajahi). Hasil pada ekspor NV-P93ZQN, 6 Desember 2026:

| Frasa dicari | Temuan | Arti |
|---|---|---|
| `Senin–Jumat 08.00–21.00` | 101 | Kepala setiap halaman situs Nirmala (`H-1`, `H-2`, `S-1`…`S-60`) dan beberapa jawaban AI. Situs memang menulis 08.00–21.00. |
| `09.00–20.00` | 29 | Profil Google Nirmala (`P-1`), jawaban AI (`C-N3-3`…`C-N3-5`, `G-N2-4`, dan lain-lain), `H-9`, `H-18`. |
| `09.00` | 78 | Di situs Nirmala hanya di halaman dokter ("jadwal dokter … 09:00 am - 20:00 pm"), bukan sebagai jam buka klinik. |
| `jadwal praktik di profil Google` | 1 | `G-N2-4`: Ringkasan AI Google menulis jam profil Google berbeda dengan jam situs. |
| `jam buka berbeda` | 0 | Situs tidak menjelaskan perbedaan itu. |
| `jam operasional` | 42 | Jam operasional di situs dan jawaban; tidak ada halaman Nirmala yang menulis 09.00–20.00 sebagai jam buka klinik. |

Pencarian yang menjatuhkan saran 3 sebelumnya: `semua perawatan gigi` (3 temuan: `S-60` "termasuk behel", `S-72` "termasuk scaling"), `termasuk behel` (`S-60`), `diskon 10%` (17, termasuk `H-1`, `S-2`, `S-9`, `S-60`, `S-72`). `berlaku untuk semua perawatan gigi` memberi 0 temuan: teks alt poster promo tidak ada di teks halaman yang tersimpan, jadi pencarian tidak bisa menemukannya.

