# Spec 031 M3: uji penjaga wilayah (4 Desember 2026)

`penjaga_wilayah.py` menahan pesanan hanya kalau situs punya daftar cabang yang
terbaca (paling sedikit dua halaman di bawah /lokasi, /cabang, /location,
/clinics, /branch), dan tidak ada apa pun di situs yang menunjuk cabang di
wilayah pesanan: tidak ada alamat halaman di peta situs dan tidak ada teks
halaman cabang yang memuat nama wilayah atau kecamatannya.

| Klinik | Wilayah pesanan | Daftar cabang terbaca | Tanda wilayah | Hasil | Seharusnya |
|---|---|---|---|---|---|
| Damessa | Jakarta Pusat | ya, 27 halaman | tidak ada | **tahan** | tahan |
| Orange Dental House | Depok | ya, 4 halaman | /grand-opening-promo-orange-dental-sawangan, …-pekapuran; teks | lolos | lolos |
| Nirmala Dental | Depok | tidak ada daftar | — | lolos | lolos |

**Lulus.** Untuk engine, daftar kecamatan perlu diisi untuk kesepuluh wilayah
di `areas.ts` (di uji ini baru Depok dan Jakarta Pusat). Biaya: USD 0.
