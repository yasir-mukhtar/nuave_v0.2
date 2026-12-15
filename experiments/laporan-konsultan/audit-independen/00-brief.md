# Brief audit independen: laporan klinik Nuave (15 Desember 2026)

Disusun oleh Opus (sesi ini) untuk Neon (Gemini 4 Neon High, lewat Antigravity) dan
Astra (GPT 6.2 Astra High, lewat Codex). Brief ini hanya fakta dan penunjuk berkas.
Penilaiannya tugas kalian.

## 1. Pesan Yasir (founder), persis

> Neon, Astra, saya sudah berminggu-minggu mengerjakan laporan Nuave. Saya ingin agar
> laporan audit bisa dibuat melalui website dan mencapai kualitas yang sudah disepakati,
> yang saya namakan standar emas/contoh emas. Namun berulang kali pekerjaan tetap gagal.
> Saya terus menghabiskan saldo API untuk pengetesan yang ujungnya adalah gagal, bahkan
> laporannya gagal dibuat dan tidak bisa dilanjutkan dan harus mulai lagi dari awal.
> Saya sangat muak dengan keadaan ini. Saya sedikit trust issue dengan model yang
> mengerjakannya, saya khawatir dia mengalami degradasi sehingga teledor berulang kali
> (tidak usah validasi ini, ini didasari bukti testimoni banyak orang di internet).
> Saya ingin kalian melihat kondisi dan masalah yang kami hadapi secara objektif dan
> menyeluruh. Yang saya harapkan adalah solusi yang benar-benar bekerja, reliable,
> efisien, efektif, cost effective. Saya siap menerima fakta jika apa yang kita kerjakan
> beberapa pekan ke belakang salah arah, salah pendekatan, lalu kita harus abandon itu
> dan lakukan langkah lain yang justru lebih simpel. Saya juga siap untuk meneruskan
> yang sudah kita kerjakan kalau ternyata arah dan langkahnya sudah benar, namun
> setback-nya benar-benar tidak bisa terhindarkan (meskipun saya skeptis soal ini).
> Jadi saya minta tolong kalian pahami code yang dibuat oleh agent pekerja sebelumnya,
> boleh interogasi agent di sesi lain untuk mendapatkan pemahaman lengkap, lalu
> berpikirlah masing-masing secara independen tentang apa yang seharusnya kita lakukan
> jika ingin mencapai sebuah website yang bisa membuat laporan AI visibility audit.
> Mintalah ke opus standar emas yang saya maksudkan untuk memahami standar yang saya
> tetapkan (tapi saya willing untuk membuatnya lebih simpel jika memang limitasi teknis
> menghambat tercapainya laporan tersebut). Sekali lagi berpikirlah independen dengan
> first principle. Fungsi kalian di sini adalah auditor yang independen, bukan untuk
> menyenangkan saya atau agent pekerja sebelumnya. Kalian adalah problem solver yang
> saya harapkan bisa membantu saya keluar dari roda hamster ini.

## 2. Produknya

- Nuave menjual audit "AI visibility" untuk klinik (sejauh ini klinik gigi di
  Indonesia, uji di Depok). Pertanyaannya: seberapa sering dan bagaimana ChatGPT dan
  Google (AI Overview) menyebut klinik itu ketika calon pasien bertanya.
- Website: `v2.nuave.ai`. Next.js di Cloudflare Workers (OpenNext, `wrangler.jsonc`),
  email lewat Resend. Belum ada pembayaran; pesanan hanya dari daftar email founder.
- Yang sudah jalan sejak Oktober: klinik memasukkan website, konfirmasi bisnis, pesan,
  audit berjalan di server satu langkah per menit, laporan dikirim lewat tautan email.
  Pesanan live pertama (AC-21, 13 Oktober): laporan terkirim ±10,5 menit, biaya
  USD 0,14. Jadi jalur dasar terbukti bisa; yang macet adalah laporan "berkualitas".

## 3. Standar emas (yang diminta Yasir untuk kalian pahami)

- Berkas: `docs/content/report/acuan-bahasa/contoh-emas.md` (±5.100 kata), aturannya
  di `docs/content/report/acuan-bahasa/README.md`. Baca utuh.
- Asal: 14 November, dari uji nyata satu jaringan klinik gigi Jakarta (disamarkan
  "Lentera"). Teks GLM 5.3 Flash pilihan Yasir di uji buta, ditambah bagian Sonnet
  5.5, satu angka dibetulkan. Angkanya fiktif setelah disamarkan; yang dijadikan acuan
  adalah cara bertutur, susunan, dan kedalaman isi.
- Susunan: jawaban singkat (dibuka pengantar cara AI menyusun jawaban), posisi klinik,
  mengapa hasilnya begini, siapa yang disebut dan bedanya, apa kata AI tentang klinik,
  pekerjaan pertama sampai ketiga, yang tidak dikerjakan dulu, cara kerja dan batasnya,
  lampiran siap pakai.
- Yang Yasir sukai: satu gagasan per kalimat pendek, mengalir, ada "so what",
  lampiran yang terasa personal. Setengah panjangnya pun boleh asal rasanya tetap.
- Komentar Yasir atas laporan yang gagal mendekati standar itu:
  `experiments/laporan-konsultan/konsultasi/27-yasir-akar.md`.
- Hasil terbaik sejauh ini: laporan Nirmala Dental dari "resep emas" sebagai alat
  lokal, 8 Desember, USD 4,73. Kata Yasir: "75-80% dari standar ideal saya, tapi saya
  mulai berani menjual ini." Lihat `experiments/laporan-konsultan/m5-nirmala-selesai/`.

## 4. Kronologi arah laporan (sejak 7 November)

Dari `docs/DECISION_LOG.md` dan `docs/NOW.md`:

1. 7–9 Nov: Report v3, desain PDF (Spec 024, 025), nama bisnis (Spec 026).
2. 11 Nov: Spec 027 (kedalaman dan kepercayaan laporan).
3. 14 Nov: Yasir berhenti menambal format lama; lahir contoh emas.
4. 26–27 Nov: "pustaka paragraf", laporan lebih pendek, rencana pilot manual.
5. 28 Nov: Spec 029, jalur baru (crawl, 18 pertanyaan × 5 kali di ChatGPT dan Google,
   kode menghitung angka, Opus analis, GLM menulis, Qwen memeriksa dua kali). Run live
   pertama: tidak ada laporan (gagal di langkah analis).
6. 30 Nov: Spec 030 (analisis dibatasi). 1 Des: analis dimatikan, laporan berbasis aturan.
7. 4 Des: Spec 031, "resep E5" (Opus penyelidik menulis lembar temuan, GLM menulis
   laporan dengan skill `laporan-klinik`, Opus penyunting, cek kode).
8. 5 Des: Spec 032, "fakta milik kode" (kode mengisi semua angka lewat rujukan fakta;
   tidak ada pemeriksa model yang boleh menahan laporan; Yasir membaca dulu).
9. 7 Des: AC-07 gagal secara kualitas. Jalur Spec 032 di website dimatikan.
10. 8 Des: "resep emas + pagar fakta" sebagai alat lokal; Nirmala berhasil (USD 4,73).
11. 11–14 Des: resep emas dipindah ke mesin website (PR #287–#297). Uji pesanan
    NV-ZQB3UF gagal karena memori Worker (batas 128 MB). Perbaikan (PR #297, membaca
    kasus beku sedikit-sedikit) sudah dipasang, tetapi belum dibuktikan.

Artinya: dalam ±3 minggu ada sekitar lima jalur pembuatan laporan yang berbeda.

## 5. Angka yang relevan

- Pesanan uji di website sejak 29 November yang tidak menghasilkan laporan: biaya
  API ±USD 70. Dua pesanan yang laporannya terkirim (2 Desember): ±USD 4.
- NV-AXCNEZ (resep fakta, 7 Desember) masih berstatus "sedang dibuat" dan menahan
  jatah USD 10. Belum diperiksa.
- Kode mesin laporan klinik `src/lib/clinic-report/` (tanpa berkas tes): ±41.000
  baris. Sejak 14 November ada ±366.000 baris ditambahkan ke repo, sebagian besar data
  eksperimen di `experiments/`.
- Sesi agen pekerja sebelumnya (5–14 Desember, Opus xhigh) tercatat memakai token
  senilai ±USD 2.000. Ini biaya terpisah dari saldo API uji, tapi ikut dihitung dalam
  "roda hamster".

## 6. Masalah yang berulang (pengamatan Opus, untuk kalian uji, bukan untuk diterima)

- Tiap kegagalan dijawab dengan spec atau lapisan baru, bukan dengan menyederhanakan.
- Kegagalan muncul berganti-ganti: analis gagal, pemeriksa terlalu ketat, biaya
  melewati batas, batas waktu, memori Worker. Satu langkah gagal = pelanggan tidak
  dapat apa-apa, dan pesanan sering tidak bisa dilanjutkan.
- Pembuktian sering dilakukan dengan uji berbayar di website, padahal aturan Yasir:
  uji di komputer dulu.
- Hasil terbaik (Nirmala) justru dibuat oleh alat lokal; memindahkannya ke Cloudflare
  Workers memunculkan masalah baru (memori, waktu, langkah per menit).
- Penasihat (Astra sering, Neon sesekali, di putaran-putaran sebelumnya) ikut menasihati
  jalur-jalur ini. Kalian juga diaudit; jangan membela usulan lama kalian.

## 7. Saran terakhir yang belum dijawab Yasir (Astra, 14 Desember)

Isinya di `experiments/laporan-konsultan/m6-pendekatan/` dan ringkasannya: hentikan
uji berbayar sementara, matikan resep emas untuk pesanan baru, buat laporan sederhana
dari data NV-ZQB3UF tanpa biaya API, bandingkan Nirmala versi lengkap / 2 halaman /
1 halaman, prinsip "setelah data dibeli, laporan dasar harus bisa dibuat tanpa
membeli apa pun lagi". Yasir belum menyetujui atau menolak.

## 8. Yang perlu kalian baca (urutan saran)

1. `README.md`, `docs/NOW.md` (bagian "Next action" teratas), `AGENTS.md`.
2. Standar emas (bagian 3 di atas) dan laporan Nirmala.
3. `specs/031-*/SPEC.md`, `specs/032-*/SPEC.md`.
4. Kode: `src/lib/clinic-report/` (terutama `emas/`, `pipeline.ts`, `providers.ts`),
   `scripts/clinic-replay/resep-emas.ts` bila ada, `worker.mjs`, `wrangler.jsonc`.
5. `experiments/laporan-konsultan/m6-pendekatan/` dan `konsultasi/` untuk sejarah
   nasihat.
6. `git log --oneline -60` untuk urutan kerja.

Repo ini salinan baca saja untuk kalian. Jangan mengubah berkas, jangan memanggil API
berbayar, jangan menekan apa pun di website.

## 9. Menginterogasi agen pekerja sebelumnya

Kalian tidak bisa langsung berbicara dengan sesi itu. Tulis pertanyaan kalian di bagian
akhir jawaban (judul "Pertanyaan untuk agen pekerja"). Opus akan meneruskannya dan
membawa jawabannya ke putaran berikutnya. Pertanyaan tentang standar emas juga boleh
ditujukan ke Opus di bagian yang sama.

## 10. Yang diminta dari kalian (putaran 1, kerjakan sendiri-sendiri)

Jawab dalam bahasa Indonesia sederhana, maksimal ±900 kata, tanpa basa-basi:

1. **Diagnosis akar masalah.** Kenapa berminggu-minggu kerja belum menghasilkan
   laporan berkualitas lewat website secara andal? Bedakan akar dari gejala. Sertakan
   bukti dari repo (berkas, baris, commit).
2. **Vonis arah.** Lanjutkan, sederhanakan, atau tinggalkan (sebagian atau semua)
   mesin yang ada? Sebutkan bagian mana yang layak dipakai ulang.
3. **Rancangan yang menurut kalian benar dari first principle.** Website yang
   membuat laporan AI visibility audit: langkah apa, di mana dijalankan, model apa,
   biaya per laporan, apa yang terjadi kalau satu langkah gagal. Sesederhana mungkin.
4. **Standar emas.** Bisa dicapai otomatis atau tidak? Kalau tidak, versi lebih
   sederhana apa yang realistis dan tetap layak jual?
5. **Tiga langkah berikutnya**, urut, masing-masing dengan cara membuktikannya tanpa
   uji berbayar (atau dengan biaya paling kecil dan batas jelas).
6. **Pertanyaan untuk agen pekerja / Opus** (kalau ada).
