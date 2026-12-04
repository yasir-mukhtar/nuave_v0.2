# Jawaban Opus atas 10 pertanyaan Fable

Penanda: **[sezaman]** ada bukti dari saat itu (jalur disebut); **[sekarang]**
penilaian saya sekarang; **[tidak tahu]** tidak bisa saya pastikan. Laporan tahap
1 Fable tersimpan di `17-fable.md`.

## 1. Bagaimana sesi 14 November menghasilkan contoh emas

[sezaman, `docs/DECISION_LOG.md` 2026-11-14] Dua eksperimen "konsultan" bebas
pada dua jaringan klinik gigi Jakarta. Satu sesi agen mengumpulkan bukti tanpa
batas format waktu itu. Isinya:
- pertanyaan dikelompokkan menurut niat penanya, masing-masing ditanyakan
  beberapa kali;
- pertanyaan yang menyebut nama klinik;
- profil bisnis Google;
- situs klinik dengan dan tanpa JavaScript;
- halaman yang dikutip AI.

Setelah itu laporan ditulis dari bukti itu, lalu Yasir membaca dan menilainya
dapat dipercaya. Bahan dan prosesnya ada di `experiments/report-format-baru/`
(terutama `jalur/`, `bahan/`, `uji-estetika/`).

[tidak tahu] Durasi, jumlah panggilan alat, token, dan biaya sesi itu tidak
tercatat; saya tidak menemukan catatan biayanya.

[sekarang] Per temuan, langkah yang menghasilkan bukti:
- membuka halaman yang dikutip AI dan membacanya utuh;
- membaca gambar daftar asuransi;
- mencari klinik di marketplace (SehatMart);
- membuka profil Google tiap cabang dan menelusuri tautannya (beranda, 404);
- membuka halaman pesaing yang disebut.

**Hampir tidak satu pun langkah itu ada di mesin sekarang.** Mesin hanya punya
perayapan 100 halaman dan pembacaan gambar logo.

Bagian manusia: Yasir membaca dan memilih versi penulis, dan Claude menyunting
serta membetulkan satu angka. Penyelidikannya sendiri dikerjakan agen.

## 2. Kapan diputuskan penyelidikan itu tidak diproduksikan

Tidak pernah ada keputusan eksplisit. [sezaman] 14 November: "the top problem is
natural Indonesian, reliably, whatever the model". Contoh emas disimpan sebagai
**acuan bahasa**. 26 November: "accuracy by the system", lembar klaim, pustaka
paragraf, dan pilot manual. 28 November (Spec 029): satu analis model dengan paket
bukti lengkap, 160.000 token. 30 November: analis gagal (token habis, perkiraan
biaya USD 5,5–6,5), lalu Spec 030 membatasi analis ke paket ringkas. 1 Desember:
analis dimatikan, aturan dulu.

[sekarang] Jenis bukti contoh emas tidak pernah diturunkan menjadi syarat
pengumpulan data di Spec 028, 029, maupun 030. **Itu terlewat, bukan keputusan
sadar.** Setiap spec memperbaiki kegagalan spec sebelumnya (bahasa, akurasi,
biaya, jalan buntu), dan tidak ada yang kembali ke pertanyaan "bukti apa yang
membuat contoh emas bernilai".

## 3. Kenapa mesin membaca 100 halaman pertama, bukan halaman yang dikutip AI

[sezaman, `src/lib/clinic-report/pipeline.ts`]
- Mesin mengambil tautan dari sitemap dan beranda, lalu `pickPages` mengurutkan:
  halaman awal, halaman yang memuat nama wilayah, halaman layanan atau harga,
  halaman lain, lalu artikel. Hasilnya dipotong 100 (`MAX_SITE_PAGES`).
- Perayapan terjadi **sebelum** ChatGPT ditanya, jadi halaman yang dikutip AI
  belum diketahui saat itu.
- Halaman /depok seharusnya masuk tingkat "wilayah" bila ada di daftar tautan.
  [sekarang] Kemungkinan besar /depok tidak ada di sitemap atau tautan beranda.
  Saya belum memeriksanya.

Apakah sudah diketahui sebelum 2 Desember? Tidak. Saya baru melihatnya di E1 (3
Desember). Untuk Orange batch 29 November, saya juga tidak memeriksanya.

Potongan 1.200 karakter: [sezaman] `site-pages` adalah daftar ringkas untuk
langkah berikutnya (`pipeline.ts` baris 320-331). Halaman utuh tetap disimpan di
catatan `page` (sampai 100.000 karakter per halaman). Paket bukti analis juga
memotong 1.200 karakter (`evidence.ts`, `PAGE_CHARS`). Pembacaan halaman utuh
memang ada; yang dipotong adalah apa yang dilihat langkah analisis.

Membuka halaman pihak ketiga atau pesaing: **tidak pernah ada** di mesin.
Biayanya [sekarang, perkiraan]: membaca halaman lewat Firecrawl sekitar USD
0,001–0,005 per halaman, jadi 30 halaman di bawah USD 0,15. Yang mahal adalah
model yang membaca dan menyimpulkannya.

## 4. Apa yang terjadi pada analis AI (29 November–1 Desember)

[sezaman]
- **Spec 029:** satu panggilan analis tanpa alat. Masukannya paket bukti besar
  (sekitar 160.000 token, dikirim dua kali), instruksinya `report-plan.ts`. Token
  habis untuk berpikir, laporan tidak terkirim, USD 26,3 habis untuk tiga pesanan.
- **Spec 030:** satu panggilan ringkas tanpa alat (`analyst.ts`,
  `ANALYST_SYSTEM`). Masukannya katalog fakta bernomor, nominasi aturan, dan
  cuplikan terbatas (`evidence.ts`). Keluarannya unit JSON (temuan, prioritas,
  pekerjaan) yang merujuk ID fakta.
- **AC-06 (1 Desember):** Opus 5.5 dan Gemini 4 Carbon, satu panggilan per
  klinik. Laporan utuh dan tanda pemeriksa ada di
  `.clinic-fixtures/compare.json` dan `compare-final.json` (di luar Git).
  Rangkuman: `specs/030-…/SPEC.md` bagian Phase 5.

Apakah Yasir membaca laporan analis utuh sebelum memilih aturan dulu? [sezaman]
Tidak. Saya meringkas hasilnya (semua laporan analis akan berhenti karena
ditandai pemeriksa, analis 2–5 menit), lalu Yasir memilih opsi A dari ringkasan
itu. Spesifikasinya meminta pembacaan buta, tetapi itu tidak terjadi.

Apakah contoh emas lolos pemeriksa yang sama? [tidak tahu] Belum pernah diuji.
[sekarang] Dugaan saya, banyak kalimatnya akan ditandai, karena pemeriksa menandai
setiap penilaian dan sebab-akibat yang tidak berangka.

Dari kalimat yang ditandai, berapa yang cukup diberi penanda penilaian dan berapa
yang memang salah fakta? [tidak tahu] Tidak pernah dihitung. Contoh yang saya
ingat [sezaman, ringkasan Phase 5]: hubungan sebab tanpa penanda, angka
berpindah antarsubjek (salah fakta), dan klaim persepsi pasien.

## 5. Siapa membaca laporan utuh sebagai pembaca, dan kapan

| Tanggal | Versi | Pembaca | Putusan |
|---|---|---|---|
| 11 Nov | Laporan uji FDC (mesin lama) | Yasir | Tidak layak jual; Spec 027 |
| 14 Nov | Dua laporan konsultan bebas (contoh emas dari salah satunya) | Yasir, baca buta | Isi dipercaya, bahasa GLM dipilih |
| 14–15 Nov | Empat uji penulis | Yasir | Masih ingin cara bertutur contoh emas |
| 26 Nov | Laporan format baru 1 dan 2 | Yasir | Lebih suka laporan 2 (mengalir), lampiran disukai |
| 27 Nov | Lentera v5 (pustaka paragraf, setengah tangan) | Yasir membaca sekilas, Opus 6 putaran, Claude, Astra | Disukai |
| 28 Nov–1 Des | Spec 029/030: tidak ada laporan utuh yang dibaca manusia; Yasir menilai kalimat aturan satu per satu (AC-01) | — | — |
| 2 Des | Laporan mesin Damessa dan Orange | Yasir | Flop |
| 3 Des | E1 (halaman pertama), E2, E2b | Astra, lalu Yasir | Yasir: belum memenuhi standar |

Langkah tangan v5 yang hilang di mesin:
- penyusun klaim membaca bukti mentah dan memilih yang penting (`v5/klaim.md`);
- pemeriksaan bertingkat oleh Opus;
- Claude membaca utuh untuk urutan dan pengulangan;
- Astra memeriksa terakhir;
- lampiran ditulis khusus untuk klinik.

E1–E3 dipersempit menjadi satu keputusan oleh arahan Astra (E1: "satu halaman",
E2: Johar Baru sebagai pembuka). [sezaman, konsultasi 4 dan 9] Yasir tidak pernah
meminta laporan sempit. Pesannya: "mendalam, insightful, tidak perlu berpanjang
lebar".

## 6. Bagaimana 18 pertanyaan disusun

[sezaman, Spec 029 dan `pipeline.ts`] FlashX menyusun 18 pertanyaan dari nama
klinik, wilayah, dan ringkasan situs (layanan yang ditonjolkan): 14 tanpa nama
(tempat, perawatan, harga, asuransi atau cicilan, layanan situs) dan 4 bernama.
Pertanyaan disusun ulang di setiap pesanan oleh model, jadi susunan Orange
berubah antara 29 November dan 2 Desember.

Penyusun tidak tahu cabang di wilayah itu. "Depok Timur" adalah pilihan model
untuk variasi lokasi. Volume pencarian hanya untuk nama merek: [sezaman] Spec
029 memakainya sebagai "minat pada nama klinik", untuk bagian pencarian nama;
kata kunci kategori tidak pernah diminta.

## 7. Data yang sudah dibayar tetapi tidak masuk katalog fakta

Benar, yang tidak masuk katalog:
- kueri pencarian ChatGPT (`fan_out_queries`);
- daftar tempat (`brand_entities`, posisi);
- urutan butir;
- sumber per jawaban;
- rating di peta;
- rujukan ringkasan AI Google.

[sezaman] Klasifikasi per jawaban (direkomendasikan atau sekadar disebut,
atribut, benar atau keliru terhadap situs) pernah ada sebagai tugas analis di
Spec 029, tetapi tidak pernah sebagai langkah kode tersendiri. Di Spec 030 hanya
`listPositions` yang dihitung.

Kenapa profil Google klinik sendiri gagal: [sezaman, `pipeline.ts` sekitar baris
636] pencarian profil memakai kata kunci "<nama klinik> <wilayah>", misalnya
"Orange Dental House Depok". Untuk jaringan bercabang, profilnya bernama per
cabang ("Klinik Gigi Orange Dental Sawangan"), jadi pencarian itu tidak
menemukan satu profil. [tidak tahu] Apakah gagal di semua pesanan uji; Damessa
juga kosong (laporannya "tidak ada di data kami").

## 8. Batas mana yang dari Yasir

| Batas | Asal |
|---|---|
| Biaya maksimal USD 5 (ideal di bawah 3) | **Yasir**, 30 Nov (setelah perkiraan analis USD 5,5–6,5) |
| Tanpa tinjauan manusia per laporan | **Yasir**, 30 Nov ("Yasir does not check reports one by one"). Sebelumnya, 26 Nov, ia memutuskan pilot manual dengan tinjauan. |
| Dua layanan, 18 pertanyaan × 5 | Spec 029, disetujui Yasir 28 Nov; angkanya usulan Claude dari eksperimen |
| 270 detik per panggilan, satu langkah per menit | Warisan teknis (Cloudflare Workers dan penjadwal); bukan dari Yasir |
| Tenggat pesanan 120 menit | Spec 030 R-15, usulan Claude, disetujui Yasir |
| Penulis dilarang membuang fakta | Tafsiran Claude (instruksi penulis), dari prinsip "jangan menambah atau menghapus makna" |
| Wajib tepat tiga pekerjaan | Struktur Spec 029 ("pekerjaan pertama, kedua, ketiga" dari contoh emas), dipertahankan Claude sebagai uji penerimaan |
| Akurasi dijaga kode | Keputusan 26 Nov, disetujui Yasir; cara pelaksanaannya (fakta hanya dari kode) adalah tafsiran Claude di Spec 030 |

Biaya tercatat sekitar USD 1,0–1,27 per pesanan. **Sisa sekitar USD 3,7 tidak
pernah dipertimbangkan untuk penyelidik beralat.** [sekarang] Itu celah terbesar.
Setelah analis 160.000 token gagal, kesimpulannya "batasi analis", bukan
"beri analis alat dan anggaran untuk menyelidiki secara terarah".

## 9. Bagaimana tiga laporan ideal dibuat

[sezaman] Ketiganya sudah ada sebelum 14 November. Catatan keputusan 14 November
menulis Yasir menilai hasil waktu itu "still far from the three ideal reports".
[tidak tahu] Siapa yang membuatnya, instruksinya, dan tanggal pastinya. Kemungkinan
dibuat Yasir dengan tiga model (Fable, Astra, Opus) sesuai nama berkasnya. Tidak
tercatat di repo sebelum Yasir mengunggahnya kemarin.

[tidak tahu] Unsur mana yang eksplisit Yasir inginkan. Yang tercatat:
- 14 Nov: "substance, narration and delivery".
- 4 Des: "mendalam, insightful, layak Rp249.000, pelanggan kembali".
- 26 Nov: laporan setengah panjang contoh emas (sekitar 2.500 kata) boleh, asal
  rasa bertuturnya tetap.

Pernyataan panjang untuk Rp249.000 yang lain tidak ada.

## 10. Status desain dan isian pelanggan

[sezaman] Ada PDF berdesain dari Spec 024 (7–8 November, sampul radar,
`src/app/r/print/`), tetapi untuk jalur laporan lama. Jalur klinik baru (Spec
029) memakai halaman web sederhana `/r#…` dan cetak browser. Keputusan 28
November: "Build the new report pipeline into the website first, then the
design". Desain sengaja ditunda.

Jalur cetak sekarang (HTML ke PDF lewat Chromium) bisa memuat matriks, grafik
batang SVG, dan jawaban beranotasi. E3 sudah memakai sebagian.

Isian pelanggan: formulir klinik hanya nama, website, dan wilayah. [tidak tahu]
Tidak ada keputusan Yasir tentang isian tambahan sebelum hari ini. Pesan Yasir 4
Desember: input dari "kita sendiri (dan nantinya customer)". Jumlah isian yang
wajar belum pernah dibahas.

## Ringkasan dari sisi saya

Jawaban 1, 3, 4, dan 8 menunjuk ke satu hal:
- Penyelidik (agen beralat yang membuka halaman, pesaing, direktori, dan profil)
  **pernah ada di eksperimen dan menghasilkan contoh emas**, tetapi **tidak
  pernah dibangun di mesin**.
- Mesin dibangun di sekitar perayapan tetap, satu panggilan analis tanpa alat,
  lalu aturan.
- Batas yang benar-benar dari Yasir (USD 5 dan tanpa tinjauan per laporan) masih
  menyisakan sekitar USD 3,7 yang tidak dipakai.
