# Kesimpulan: risiko laporan klinik E5 dan langkah berikutnya (5 Desember 2026)

Untuk: Yasir. Dari agen pemeta (Opus), sesudah membaca kode dan tinjauan Astra.
Rincian: `40-peta-risiko.md` (peta dan 26 risiko), `40-astra.md` (tinjauan
Astra). **Fable belum meninjau**: sesi saya tidak punya alat untuk
memanggilnya. Permintaannya sudah siap di `40-fable-prompt.md`; sesi utama
perlu menjalankannya dan menambahkan pendapat Fable ke tabel di bawah.

## Jawaban langsung

**Apakah cara sekarang bisa diandalkan untuk laporan standar emas, konsisten,
≤ USD 5? Belum, dan tambalan satu per satu tidak akan membuatnya andal.**
Astra sampai pada kesimpulan yang sama.

Masalah yang terus muncul bukan acak. Hampir semuanya masuk tiga kelas, dan
dua di antaranya sudah muncul juga di Spec 030 seminggu lalu:

1. **Model menulis fakta.** Opus menulis angka "x dari y" dan memilih kutipan
   sendiri, lalu kita membayar Qwen dan Opus lagi untuk menangkap dan
   membetulkan kesalahannya. Keempat tanda di NV-924VFT adalah kesalahan
   hitungan atau sumber. Di Spec 030 terjadi hal yang sama ("15 artikel ditulis
   15 halaman dibaca").
2. **Pemeriksa model memegang veto tanpa jalan perbaikan.** Satu tanda di
   pemeriksaan akhir menahan laporan, dan laporan yang ditahan sampai ke
   pelanggan sebagai "audit belum bisa diselesaikan". Di Spec 030 setiap
   laporan akan berhenti, ada yang hanya karena satu kalimat. Sebaliknya,
   di M3 dua putaran bersih tetap meloloskan tiga kesalahan isi. Jadi veto
   model itu **mahal sekaligus tidak menjamin**.
3. **Biaya dan waktu berada di tepi batas.** Resep ini butuh sekitar USD
   4,5–5 pada jalan mulus, dan sekitar 90–110 menit karena penjadwal hanya
   mengerjakan satu langkah klinik per menit. Plafon USD 5 dan tenggat 120
   menit tidak menyisakan ruang untuk satu pengulangan saja.

Kelas keempat ada di cara kerja kita: **uji utuh pertama selalu terjadi di
produksi dengan uang sungguhan**, lalu diperbaiki per kejadian. Padahal
semua kejutan uji engine sejauh ini (perkiraan biaya, 524, varian nama) bisa
dimunculkan tanpa biaya dengan memutar ulang data pesanan yang sudah
tersimpan. Bagian ini yang paling cepat menghentikan rasa "tidak terduga".

Tafsiran brief perlu satu koreksi: pemeriksa Qwen **bukan** sumber utama
masalah. Di uji engine, tanda Qwen justru benar. Yang perlu dibenahi adalah
**pembuat** kesalahannya (fakta ditulis model) dan **aturan tahannya** (veto
tanpa perbaikan, tahan berarti gagal).

## Perjalanan singkat

Formulir uji (`/uji/klinik`) → baca situs (±17 langkah) → penjaga wilayah →
18 pertanyaan beku → 90 jawaban ChatGPT + 90 Google (±18 langkah) → Opus
membuat pola nama → kode menghitung → profil, volume, logo → GLM mengurai
±140 jawaban (±10 langkah) → baca halaman pilihan → paket bukti (±156 ribu
karakter) → **L1** Opus rencana + lembar dua bagian → **L2** kode + Qwen
dua kali, Opus memperbaiki paling banyak dua kali → **L3** GLM menulis dua
bagian → **L4** periksa (tidak menahan) → **L5** Opus menyunting → **L6** kode
+ Qwen dua kali, **tanda apa pun = tahan** → **L7** lampiran, tiruan
Ringkasan AI Google → email tautan pribadi (tanpa PDF) → pemilik klinik
membuka halaman. Gagal atau ditahan di mana pun: pelanggan menerima email
"belum bisa diselesaikan", tautan dimatikan, tidak ada tombol lepas untuk
Yasir. Pesanan pelanggan di v2.nuave.ai belum memakai resep ini (M4.4).

## Tabel risiko

Besar = belum ada solusi andal; pendekatannya perlu diubah. Kecil = cukup
perbaikan terbatas (tetapi sebagian tetap wajib sebelum ada pelanggan).

| ID | Risiko | Pemeta | Astra | Fable | Keandalan solusi sekarang | Sepakat? |
|---|---|---|---|---|---|---|
| R1 | Hitungan "x dari y" ditulis model, tidak dicek kode | Besar | Besar | belum | Sedang (Qwen menangkap, mahal) | Ya |
| R2 | Sumber kutipan tidak dicek kode | Besar | Besar | belum | Sedang | Ya |
| R3 | Pola nama dibuat model, varian terlewat | Besar | Besar | belum | Rendah (tambalan per varian) | Ya |
| R4 | Profil Google bisa milik klinik lain | Kecil | Kecil | belum | Tidak ada | Ya |
| R5 | Urutan dan peran dari urai GLM tidak dicek | Besar | Besar | belum | Sedang | Ya |
| R6 | Veto Qwen di L6 tanpa perbaikan | Besar | Besar | belum | Aman tetapi tidak menghasilkan laporan | Ya |
| R7 | Kode L6 menahan karena kosmetik | Kecil | Kecil | belum | Rendah | Ya |
| R8 | Lembar L1 terpotong langsung ditahan | Kecil | Kecil | belum | - | Ya |
| R9 | Suntingan L5 gagal dibuang diam-diam | Kecil | Kecil | belum | Rendah | Ya |
| R10 | Plafon USD 5 vs biaya nyata | Besar | Besar | belum | Tidak ada untuk pelanggan | Ya (Astra: "hampir pasti gagal" terlalu kuat; saya terima) |
| R11 | Panggilan gagal dihitung biaya terburuk | Kecil | Kecil | belum | - | Ya |
| R12 | Batas 270 detik per panggilan | Besar, tetapi laten | Besar | belum | Sedang (streaming, pecah panggilan) | Hampir |
| R13 | 6 galat untuk seluruh umur pesanan | Kecil | Kecil | belum | - | Ya |
| R14 | Satu langkah per menit, tenggat 120 menit | Besar | Besar | belum | Rendah | Ya |
| R15 | Ditahan = gagal di mata pelanggan | Besar | Besar | belum | Tidak ada (M4.4 belum) | Ya |
| R16 | Tidak ada PDF laporan klinik | Kecil | Kecil | belum | - | Ya |
| R17 | Wilayah salah = gagal | Kecil | Kecil | belum | - | Ya |
| R18 | Lanjutan membawa paket bukti lama | Besar | Besar | belum | Tidak ada | Ya |
| R19 | Uji data nyata pertama di produksi | Besar | Besar | belum | Rendah (tes sintetis ada, data nyata tidak) | Ya (Astra mengoreksi: tes gangguan sintetis sudah ada) |
| R20 | Satu klinik uji berulang | Kecil | Kecil | belum | - | Ya |
| R21 | Spec menyebut penjaga yang belum ada | Kecil untuk dibetulkan, akibatnya besar | Besar | belum | - | Sebagian |
| R22 | Arsitektur sering berganti | Kecil | Kecil | belum | - | Ya (bahayanya: tiap versi diukur dengan ukuran berbeda) |
| R23 | Jawaban gagal dihitung "tidak disebut" | Kecil (perbaikan kode kecil) | Besar | belum | Tidak ada | **Tidak**: sepakat penting, beda soal besarnya perbaikan |
| R24 | Lanjutan lulus tanpa pemeriksaan terbaca | Kecil (jangan buang, ulang cek) | Besar | belum | Tidak ada | **Tidak**: sama seperti R23 |
| R25 | Batas uji minimal USD 1 | Kecil | Kecil | belum | - | Ya |
| R26 | Email ganda, tautan pertama mati | Kecil | Kecil | belum | Sedang | Ya |

Perbedaan dengan Astra kecil dan tidak mengubah rekomendasi, jadi saya tidak
memakai putaran tanya-jawab kedua. Tiga koreksi Astra saya terima dan sudah
masuk ke peta: biaya "hampir pasti gagal" terlalu kuat, tes gangguan sintetis
sudah ada, dan empat risiko tambahan (R23–R26).

## Rekomendasi

### (c) Dulu: tiga uji tanpa biaya penyedia sebelum uji berbayar berikutnya

Saya menaruh ini di depan karena paling langsung menjawab "berhenti
dikejutkan". Astra mengusulkan hal yang sama. **Aturan baru: tidak ada uji
berbayar sebelum ketiganya lulus.**

1. **Putar ulang pesanan sungguhan (USD 0).** Ekspor catatan NV-TG9QQZ dan
   NV-924VFT (`scripts/clinic-replay/export.sh` sudah ada). Jalankan langkah
   data turunan (pola nama, hitungan, paket) dan L1–L7 di basis data lokal,
   dengan "penyedia rekaman" yang mengembalikan jawaban model yang sudah
   tersimpan. Yang dibuktikan: kode terbaru benar-benar berjalan pada data
   asli, ukuran catatan muat, dan setiap tanda kode yang akan muncul terlihat
   sebelum membayar.
2. **Simulasi anggaran dan waktu (USD 0).** Pada putaran ulang yang sama,
   pakai biaya, token, dan lama setiap panggilan yang tercatat, plafon USD 5,
   cache dingin, satu 524, satu jawaban terpotong, satu suntingan berisi
   tanda pisah, satu angka dari contoh emas, dan dua pesanan bersamaan dengan
   jam palsu. Catat langkah pertama yang tidak muat, biaya sampai titik itu,
   dan total menit. Ini akan menangkap kejadian seperti NV-TG9QQZ tanpa uang.
3. **Uji fakta (USD 0, atau beberapa sen kalau Qwen ikut).** Pada data Orange
   dan Nirmala: hilangkan satu jawaban, tukar sumber dua kutipan, pindahkan
   "3 dari 5" ke pertanyaan lain, tambahkan varian nama baru. Penyebut harus
   turun, pertukaran harus tertangkap kode, naskah yang benar harus lolos.

Sesudah ketiganya lulus, uji berbayar dipakai untuk hal yang memang tidak bisa
direkam: mutu tulisan dan perilaku penyedia. Satu perubahan per uji berbayar,
dengan hasil yang diharapkan ditulis sebelum uji. Kalau langkah data diubah,
pakai pesanan baru, bukan lanjutan (R18). Bergantian Orange dan Nirmala.

### (a) Penguatan solusi sekarang (kecil, kerjakan bersama uji di atas)

1. **Lanjutan menghitung ulang data turunan.** Pola nama, hitungan, dan paket
   bukti dibuat ulang dari jawaban mentah (biaya Opus kecil), bukan disalin.
   Tanda "tidak terbaca" tidak dibuang; pemeriksaannya diulang (R18, R24).
2. **Kosmetik dibetulkan kode, bukan menahan.** Tanda pisah panjang diganti,
   judul Lampiran A dan B dipasang kode sebelum L6 (R7). Suntingan L5 yang
   gagal dicatat dan dikirim balik sekali, seperti di L2 (R9).
3. **Jawaban gagal tidak masuk penyebut** dan tidak ditulis "tidak muncul"
   (R23).
4. **Profil Google dicocokkan** dengan nama dan alamat atau domain; kalau ragu,
   rating tidak dipakai (R4).
5. **Hitungan biaya terburuk khusus E5** di kode, dengan tes yang gagal kalau
   jalan resep (termasuk satu perbaikan, satu ulang pemeriksa, cache dingin)
   tidak muat di plafon (R10, R21).
6. **Spec 031 diberi daftar "belum dibangun"** (cek "x dari y", sumber
   kutipan, PDF, tombol lepas, email diperiksa ulang, pilihan wilayah,
   L3 diulang) supaya tidak ada yang mengira penjaga itu sudah ada (R21).

### (b) Perubahan pendekatan (yang membuat kelas masalah hilang)

1. **Fakta lewat slot kode (paling penting).** Katalog fakta dan slot dari
   Spec 030 sudah ada di repo (`facts.ts`, `slots.ts`). Perluas katalognya
   dengan tabel per pertanyaan × klinik × sumber, situs yang dikutip, dan
   harga. Penyelidik tetap memilih cerita, temuan, dan saran dengan bebas,
   tetapi menulis angka sebagai `{F12}` dan kutipan sebagai `{E07:"..."}`.
   Kode mengisi angka beserta penyebutnya dan menolak kutipan yang tidak ada
   di bukti yang disebut. Slot dibawa sampai naskah akhir, sehingga penulis
   dan penyunting tidak bisa mengubah angka. Kelas R1, R2, sebagian R7, dan
   R23 hilang; Qwen tidak perlu lagi menghitung ulang.
   Risiko yang perlu dijaga: Spec 030 ditinggalkan karena tulisan berbasis
   aturan kurang dalam, bukan karena slot. Di sini slot hanya mengganti angka
   dan kutipan; kalimat dan cerita tetap milik Opus. Astra sepakat. Uji
   dulu di putaran ulang Orange: apakah lembar dengan slot masih menemukan
   cerita E5.
2. **Pemeriksa model menjadi penasihat, bukan hakim.** Yang tetap menahan:
   pemeriksaan kode (angka, slot, kutipan, bagian wajib) dan pemeriksaan
   yang belum lengkap. Tanda Qwen soal tafsiran (generalisasi, sebab-akibat)
   mendapat satu perbaikan terarah (kalimat itu ditulis ulang sebagai dugaan
   atau dihapus). Tanda yang tersisa dikirim ke Yasir **bersama laporannya**.
   Selama 10 laporan pertama, semua laporan lewat Yasir dulu (sudah menjadi
   aturan Spec §13), jadi veto model hanya menggandakan gerbang manusia.
   Pelanggan menerima "laporan sedang kami periksa ulang", bukan "gagal".
   Ini juga berarti tombol "Kirim ke pelanggan" (M4.4) harus ada **sebelum**
   pesanan pelanggan pertama, bukan sesudahnya.
3. **Keputusan biaya di awal, bukan di ujung.** Sebelum L1, kode menghitung
   kebutuhan sampai selesai dari biaya nyata yang terukur (dengan ruang untuk
   satu perbaikan dan satu ulang). Kalau tidak muat, pesanan tidak memulai
   L1; kalau muat, sisa jalannya dijamin. Rem per panggilan tetap ada sebagai
   pengaman terakhir. Plafon USD 5 diputuskan sesudah simulasi pada uji (c)2:
   kalau biaya p90 di atas 5, pilihannya menaikkan plafon (misalnya USD 6)
   atau mengurangi panggilan Opus. Jangan memangkas mutu sebelum angka itu
   ada.
4. **Penjadwal lebih padat untuk langkah pendek.** Langkah data yang pendek
   (baca halaman, pertanyaan, urai) boleh beberapa per putaran cron, sehingga
   data selesai sekitar 20–30 menit dan tenggat 120 menit punya ruang. Hanya
   pindahkan panggilan panjang ke pekerja yang bisa menyimpan dan melanjutkan
   kalau putaran ulang membuktikan ia masih melewati 270 detik (Astra
   sepakat: putar ulang dulu, pindah belakangan).

### Yang saya sarankan tidak dilakukan

- Menambah lapisan pemeriksa model baru atau putaran perbaikan ketiga.
- Melanjutkan Nirmala dari NV-924VFT sebelum (a)1 selesai: paketnya masih
  memuat hitungan lama, jadi hasilnya tidak menguji perbaikan.
- Membuka resep ke pelanggan v2.nuave.ai sebelum (b)2 (jalur tinjau dan
  lepas) dan (a)5 ada.

## Urutan kerja yang saya usulkan

1. (a)1–(a)4 dan alat putar ulang (c)1–(c)3. Tanpa biaya penyedia.
2. (b)1 slot fakta, diuji lewat putaran ulang Orange dan Nirmala.
3. (b)2 dan (b)3, lalu satu uji berbayar pesanan baru (bukan lanjutan).
4. Baru sesudah itu M4.4 (pesanan pelanggan), dengan (b)4 bila simulasi
   waktu menunjukkan tenggat masih sempit.

## Pertanyaan untuk basis data produksi

Sama dengan bagian E di `40-peta-risiko.md`: lama dan biaya per jenis catatan
dan per panggilan untuk NV-TG9QQZ dan NV-924VFT, selisih biaya terburuk dan
nyata, `step-error`, pola nama Nirmala, dan profil "own" Nirmala.
