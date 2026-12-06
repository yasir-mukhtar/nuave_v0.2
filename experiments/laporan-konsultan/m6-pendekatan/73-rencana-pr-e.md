# Rencana PR E (gabungan usulan Fable 71 dan Astra 72)

6 Desember 2026. Fable dan Astra mengusulkan terpisah. Keduanya sepakat lima PR kecil,
tanpa panggilan berbayar, dan tanpa pemeriksa model tambahan. Bedanya urutan: Astra
maju (bukti → L1 → L3/L5 → rakit → latihan), Fable mundur (bukti → rakit dan putar ulang
dengan jawaban contoh → L1 → L3/L5 → pindah jalur). **Dipilih urutan Fable**: sejak PR
kedua ada laporan dan PDF yang bisa dibaca dari jalur baru. Ini langsung menjawab
pertanyaan tetap Astra ("hasil mana yang sudah Anda lihat sendiri?").

## Temuan yang mengubah rencana (sudah dicek di kode)

1. **Bukti punya dua teks.** Paket E5 memotong 12.000 karakter dan memuat hitungan lama;
   cek kutipan memakai teks utuh (`recipe-evidence.ts:277,290,301,281`). Jalur fakta
   memakai satu tabel bukti, tidak memakai paket E5.
2. **Halaman situs dan profil belum bisa dikutip**, dan `source()` melabeli semua yang
   bukan `C` sebagai "Ringkasan AI Google" (`fact-refs.ts:39-42`).
3. **Waktu panggilan sudah 97% dari batas** pada lembar Nirmala bagian 8–12 (263 dari
   270 detik). AC-07 meminta ≤80%. L1 dipecah menjadi empat bagian atau lebih.
4. **Laporan tertahan tidak punya catatan `report`** (`release.ts:274-281`), jadi Yasir
   tidak bisa membaca teksnya. Catatan laporan selalu disimpan bersama masalahnya.

## Urutan

| PR | Isi | Lulus bila |
|---|---|---|
| E1 | Satu tabel bukti (teks utuh, jenis sumber, status ambil) untuk `C-`, `G-`, `H-`, profil; label sumber benar; fakta `frasa` dan pencarian; "disebut pertama" Google tetap "belum dihitung" (penyimpangan R-04 dicatat); `frozenCaseHolds` dipanggil saat mulai dan lanjut; merek masuk sidik; batas 400 cuplikan diuji (401) | ubah merek/tanggal menghentikan sebelum model; hapus satu jawaban sebelum beku menurunkan penyebut; tukar sumber kutipan ditolak; kutipan `H-2` diterima dengan label situs |
| E2 | Rakit dan cek R-08 (satu fungsi `periksa` untuk semua tahap); catatan `report` selalu disimpan; hasil cek terikat pada versi, di kartu dan di tindakan Kirim server; PDF versi itu dicetak dan dibuka sebelum Kirim tersedia; `npm run clinic:replay -- <id>` dengan semua jawaban model dari berkas contoh; kartu di lebar ponsel | AC-02 lengkap; PDF rusak atau lampiran hilang menahan Kirim; laporan tertahan terbaca di kartu |
| E3 | L1 Opus berujukan: kalimat bernomor, pengembalian dialamatkan ke nomor, satu kali kembali lalu buang dan catat; dipecah ≥4 bagian; ukur rujukan dikenal pada jawaban pertama | contoh harga, Espos, rujukan asing di AC-02 hasilnya sesuai; data gagal diambil hanya jadi kalimat batasan |
| E4 | L3 GLM (rujukan "dikenal" = ada di lembar; satu tulis ulang lalu antrean); L5 Opus sekali, pasangan dipasang satu per satu, yang menambah masalah dibatalkan dan dicatat | suntingan buruk dibatalkan, suntingan baik tetap, pembaca tidak dipanggil lagi; tukar ke kunci sah tetapi lain ditahan |
| E5 | Pindah jalur engine `fakta` ke fungsi baru (cabang sebelum E5); hapus Qwen L2/L4/L6 dan putaran perbaikan dari jalur fakta (berkas E5 tetap untuk `e5`); latihan penuh Nirmala sampai PDF Chromium dan email tiruan dengan pemutusan proses; tabel ukuran dan biaya per panggilan termasuk satu pengulangan | catatan panggilan: nol ambil data, nol Qwen pemeriksa, nol jalan ke E5; Kirim ganda = satu email ke versi yang sama; kedua lampiran terbuka; `npm run verify` lulus |

Langkah model (L1, L3, L5) memakai satu pembantu berpola `opus()` (`recipe-report.ts:578-607`):
disimpan per pesanan, versi masukan, langkah, percobaan; hasil olahan kode dihitung ulang
dari catatan panggilan; paling banyak tiga kegagalan teknis lalu menunggu Yasir; panggilan
yang mulai tapi belum diketahui hasilnya dihitung di anggaran.

## Risiko utama dan pencegahnya

Angka benar menopang kesimpulan salah (Astra). Pencegah: hubungan saran → temuan → bukti
disimpan sebagai data sampai kartu; bila dasar saran dibuang, kartu menunjukkan dampaknya.

## Tidak masuk PR E

Panggilan berbayar; menyetel kalimat perintah sebelum ada keluaran model sungguhan; jalan
mundur "tulis bebas"; merapikan E5; cek Qwen "kecil" atau putaran tambahan; lepas otomatis;
rancang ulang kartu. `maxTokens` dan mutu tulisan pertama baru terbukti di AC-07.

## Tambahan sesudah tinjauan E1, E1b, E2 (6 Desember, siang)

- **E1b disisipkan** (PR #263): angka dibaca sekali per bukti menjadi data (harga, rating,
  rentang), dihitung lewat `harga:`/`rating:`; `frasa` tidak boleh memuat angka. Arahan Astra
  `75-astra-angka.md`; acuan Fable `76-fable-acuan-angka.md`; uji pada teks yang belum dilihat
  pembangun (`77-fable-pr263.md`).
- **Wajib di E3 (dari `78-fable-pr264.md` putaran 3):** teks alt dan `title` gambar masuk
  indeks pencarian saja (tidak ke teks yang dihitung atau dikutip), dengan tes yang menolak
  klaim diskon pelajar lewat teks alt tanpa bantuan `S-60`. Klaim "tidak tertulis" berbunyi
  "tidak tertulis sebagai teks di halaman yang kami baca"; tulisan di dalam gambar dicatat di
  Lampiran A sebagai batas.
- **Uji tetap E3/E4:** `scripts/clinic-replay/contoh/nirmala/naskah-saran-sudah-ada.md`
  (dokter ortodonti) dan `naskah-saran-sudah-ada-2.md` (diskon pelajar): saran yang meminta
  hal yang sudah dikerjakan klinik harus tertangkap walaupun semua angka lolos.
- **Sebelum AC-07:** cetak bukti PDF (`tagged`/`outline`) diuji di Browser Run sungguhan lewat
  pratinjau PR.
- **Sisa E1b untuk E3 (`77-fable-pr263.md` putaran 4):** (1) bentuk jam menjadi rating pasti
  hanya bila kata rating tepat di depannya atau "/5" / "dari 5" tepat sesudahnya; bentuk
  berawalan nol atau didahului "buka", "tutup", "sampai", "pukul", "jam" tidak pernah rating;
  selain itu ambigu; (2) pencarian telepon belum ada, klaim nomor telepon hanya lewat kutipan
  (bila dibuat: awalan +62, 62, 0 disamakan dan diuji terhadap acuan); (3) `frasa:24 jam`
  masih ditolak; (4) alamat berlabel angka semua ("24.co.id") terpotong di pembersih;
  (5) profil Google (`P-n`) belum masuk gerbang acuan.
- **Sisa E2 untuk E3 (`78-fable-pr264.md` putaran 4):** di rakit, rujukan `uncertain` muncul dua
  kali di daftar masalah (sekali sebagai "Rujukan tidak dikenal: [[belum-pasti:…]]") karena pola
  penanda di `fakta-rakit.ts:389` belum mengecualikan `belum-pasti:`. Laporan tetap ditahan.
