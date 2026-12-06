# Jawaban contoh Nirmala (NV-P93ZQN)

Jawaban model tulisan tangan untuk `npm run clinic:replay -- NV-P93ZQN` (Spec 032 R-12, AC-06). Bukan keluaran model sungguhan.

- `bentuk-nama.json`: aturan penggolong bentuk nama (R-03).
- **L1 sejak E3** (lembar terstruktur, `src/lib/clinic-report/fakta-lembar.ts`): `l1-rencana.json`, `l1-bagian-1.json` sampai `l1-bagian-4.json`, `l1-koreksi-bagian-2.json`, `l1-sintesis.json`. Isinya diturunkan dari `lembar.md`. Setiap kalimat punya jenis klaim (hitungan, kutipan, ketiadaan, dugaan) dan dasarnya; setiap saran punya sasaran, keadaan sekarang dengan buktinya sendiri, perubahan, dan nomor temuan. Kode merakit lembar dari JSON ini. Dua kesalahan sengaja: `T2.5` di bagian 2 ("4 dari 5") dikembalikan lalu dibetulkan lewat `l1-koreksi-bagian-2.json`; `T1.5` di bagian 1 (kunci peta yang tidak ada) dikembalikan, tidak dibetulkan (tidak ada berkas koreksi), lalu dibuang dan tampil di kartu. Sesudah tinjauan Fable PR #265: setiap saran punya `sasaran_bukti`; saran "tambah" (S1 harga, S2 cicilan) dicari kode di sasarannya (`harga:*` untuk harga apa pun) dan berstatus "frasa persis tidak ditemukan" dengan potongan sasaran terdekat, tidak pernah "lolos"; S3 (jam buka) mengutip situs `H-2` dan profil Google `P-1`; karena tidak mencari isi baru, statusnya "belum dapat dipastikan" (tinjauan Fable putaran 2: label tidak menjadi gerbang, tidak ada saran yang "lolos" tanpa pencarian). Varian wajar kedua kasus tetap (frasa lain, lingkup dialihkan, kutipan, koreksi yang mengganti frasa) diuji di `lembar.spec.ts`.
- `negatif/`: bagian L1 yang harus ditolak (uji gerbang lokal `scripts/clinic-replay/lembar.spec.ts`):
  - `espos.json`: "kami tidak tahu dari mana Rp12.000.000" dan "artikel Espos terpotong". Pencarian menemukan angka itu di jawaban dan di artikel Espos (`H-11`), jadi klaim ditolak dan tempatnya dikembalikan.
  - `rujukan-asing.json`: kunci `chatgpt.P9.sendiri`, bukti `H-99`, dan dugaan di atas Temuan 42. Ketiganya dikembalikan, lalu dibuang.
  - `sumber-gagal.json`: klaim "tidak menulis" pada halaman Klinik Suhada (`H-19`) yang gagal diambil. Hasilnya "belum dapat dipastikan", dan saran "tambah" di atasnya dikeluarkan dari prioritas.
  - `saran-ortodonti.json`: saran dokter ortodonti dari `naskah-saran-sudah-ada.md`. Pencarian "Sp.Ort" di `H-2` menemukannya, jadi saran ditolak.
  - `saran-diskon.json`: saran diskon pelajar dari `naskah-saran-sudah-ada-2.md`. Dengan `S-60` disisihkan dari indeks, pencarian "berlaku untuk semua perawatan gigi" tetap menemukannya, hanya di teks alternatif gambar (`H-1` dan salinan halamannya), jadi saran ditolak. Tanpa teks alternatif di indeks, saran itu akan lolos.
- `lembar.md`: lembar berujukan L1 versi E2 (teks bebas), berangkat dari `uji3/lembar-rujukan.md`. Sejak E3 tidak dipakai putar ulang; disimpan sebagai sumber `l1-*.json`.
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


Sejak E3, teks alternatif dan `title` gambar masuk indeks pencarian (tidak masuk teks yang dihitung atau dikutip). `berlaku untuk semua perawatan gigi` kini ditemukan di teks alternatif gambar `H-1` dan salinan halaman beranda serta halaman promo yang dijelajahi.
