# Spec 020 copy: every word on the clinic landing page

> Status: **Approved** with [`SPEC.md`](./SPEC.md) on 2026-10-25
> Language: Indonesian
> Updated: 2026-10-28 (the delivery promise is 30 minutes since
> 2026-10-28: founder, go-live of Spec 021 PR 6b)
> Updated: 2026-11-07 and 2026-11-08 (passes with the
> `bahasa-indonesia-luwes` skill and the founder's own words, marked
> **Luwes**; they also rewrite the FAQ. Yasir approved them on 2026-11-08,
> see `docs/DECISION_LOG.md`. Each change and its reason is in
> [`LANDING_COPY_LUWES_2026-11-07.md`](../../docs/drafts/LANDING_COPY_LUWES_2026-11-07.md).)

Where the words come from:

- **Figma.** The founder's design, page "Landing · Full page v2" (`244:2`),
  read on 2026-10-25 after the founder's own edits. Most of the page.
- **FAQ.md.** The approved answers in `docs/content/website/FAQ.md`
  (S5 wording, approved 2026-10-25).
- **Today.** Kept from today's landing (`src/components/landing/Landing.tsx`).
- **Proposal.** New words for things the design does not draw yet. The
  founder approved them with the spec.
- **Fix.** A small change to the design's words, listed with its reason in
  [Small fixes](#small-fixes).
- **D-n.** Settled by that decision in SPEC.md.
- **Luwes.** Reworded on 2026-11-07 and 2026-11-08 so the Indonesian reads
  plainer and claims stay within their sources. Labels, sourced figures,
  prices and service promises did not change. What did change: the first
  hero tick and the line under the form supersede D-2 and D-3; the Google AI
  Overview example shows Google's real wordmark; the first FAQ answer adds
  four steps from the report playbook; and the S6 card "Siap dikerjakan" says
  only what the report shows (approved 2026-11-08).

A `/` inside a heading marks the line break drawn in the design on a laptop.
On a phone, text wraps where it fits unless a break is noted.

## Page

| Item | Words | From |
| --- | --- | --- |
| Browser tab title | Nuave · Cek klinik Anda di ChatGPT dan Google AI Overview | Proposal |
| Description | Cari tahu apakah ChatGPT dan Google AI Overview menyebut klinik Anda, dan apa yang perlu dibenahi. | Luwes (the hero lede) |

## Menu

- Logo: "Nuave". Its link name for screen readers: "Nuave, ke beranda"
  (Today).
- Links (laptop): "Cara kerja" → S4, "Laporan" → S5, "Harga" → S7,
  "FAQ" → S8.
- Button: "Cek klinik saya". It brings the reader to the hero form.
- Phone (Proposal; not drawn):
  - Menu button: "Buka menu". Close button in the sheet: "Tutup menu".
  - The sheet shows the four links and the "Cek klinik saya" button.

## Resume banner (Today)

Shown above the headline only when this browser has a saved journey:

- "Audit Anda sedang berjalan" (an order is in progress), or
- "Lanjutkan audit {nama bisnis}", or "Lanjutkan audit Anda" without a name.

## S1 · Hero

- **H1:** "Pasien sekarang / tanya AI dulu / sebelum pilih klinik". The three
  line breaks hold on a phone too. No full stop.
- **Lede:** "Cari tahu apakah ChatGPT dan Google AI Overview menyebut
  klinik Anda, dan apa yang perlu dibenahi." (Luwes)
- **Form** (the same in S1, S7 and S9):
  - Field: "Website atau Instagram klinik" (placeholder, and the field's name
    for screen readers).
  - Button: "Cek klinik saya di AI".
  - Error: "Tulis alamat website atau akun Instagram, misalnya
    namaklinik.com atau @namaklinik." (Luwes; `/audit` shows the same words)
- **Line under the form:** "Nuave mencari klinik Anda dulu, gratis. / Audit
  lengkap Rp249.000." (Luwes, founder's words of 2026-11-08: the free step
  only finds the clinic, so the line says what is free and what costs
  Rp249.000.)
- **Ticks:**
  1. "10 pertanyaan dari topik yang banyak dicari di Google" (Luwes;
     supersedes D-2, approved 2026-11-08)
  2. "ChatGPT dan Google AI Overview"
  3. "Laporan siap dalam 30 menit"
- **Clinic-type tabs:** "Kecantikan" (selected on load), "Gigi", "Kulit",
  "Anak", "Lainnya". Name of the tab group for screen readers: "Jenis klinik"
  (Proposal).
- **Phone:** status bar "9:41"; chat label "AI"; the patient's question;
  the answer opens with "Beberapa klinik yang bisa dipertimbangkan:"; three
  clinics; then an empty slot "Klinik Anda?".

  | Tab | Patient question | Klinik A | Klinik B | Klinik C | From |
  | --- | --- | --- | --- | --- | --- |
  | Kecantikan | Ada klinik kecantikan di Jakarta Selatan yang bisa atasi bekas jerawat dan buka Sabtu? | laser bekas jerawat oleh dokter | buka Sabtu sampai sore | harga jelas sejak konsultasi | Figma |
  | Gigi | Ada klinik gigi di Jakarta Selatan yang bisa pasang behel dan buka sampai malam? | behel oleh dokter gigi spesialis | buka sampai malam | biaya behel bisa dicicil | D-4 |
  | Kulit | Ada klinik kulit di Jakarta Selatan yang bisa atasi jerawat parah dan konsultasi online? | ditangani dokter spesialis kulit | bisa konsultasi online dulu | jadwal dokter tertera di website | D-4 |
  | Anak | Ada klinik anak di Jakarta Selatan yang melayani vaksin dan buka hari Minggu? | jadwal vaksin anak lengkap | buka hari Minggu pagi | ruang tunggu ramah anak | D-4 |
  | Lainnya | Ada klinik umum di Jakarta Selatan yang bisa medical check-up dan buka 24 jam? | paket medical check-up lengkap | buka 24 jam, ada dokter jaga | harga paket tertera jelas | D-4 |

  Each clinic shows as "Klinik A:" with its line below.

- **Report card** (the same for every tab): "AI Visibility Report";
  "ChatGPT" "muncul di 3 dari 10"; "Google AI Overview" "muncul di 1 dari 6".
- **Caption:** "Nama klinik hanya ilustrasi." (D-3)

## Sticky bar (Proposal, from the lofi notes)

- Text: "Cek gratis · Audit Rp249.000" (Luwes, founder's words of
  2026-11-08)
- Button: "Cek klinik saya"

## S2 · Pasien pilih lewat AI

- **H2:** "Makin banyak pasien / pilih dokter lewat AI"
- **Line:** "Kini banyak pasien tidak hanya mencari di Google, tetapi juga
  bertanya ke AI." (Luwes: the three sources show people asking AI, not
  trusting it more than Google.)
- **Rows**, in this order on every screen (the founder moved Indonesia last,
  so the first row matches the "AS" in the line above):

  | Figure | Text |
  | --- | --- |
  | 47% | warga AS mencari dokter lewat AI seperti ChatGPT atau Google AI Overview.¹ |
  | 40 juta | orang di dunia bertanya soal kesehatan ke ChatGPT tiap hari.² |
  | 2024 | AI Overview mulai hadir di pencarian Google di Indonesia.³ (Luwes) |

- **Sources** (Fix: punctuation):
  - "Sumber:"
  - "¹ rater8 Patient Choice Report 2026, survei 992 orang dewasa di AS, April 2026;"
  - "² OpenAI, Januari 2026;"
  - "³ Google Indonesia, 2024."

## S3 · Tidak ada halaman kedua

- **H2:** "Di jawaban AI, / tidak ada halaman kedua" (Luwes, founder's words of
  2026-11-08). "halaman kedua" never breaks, so a phone shows "Di jawaban AI, /
  tidak ada / halaman kedua".
- **Line:** "ChatGPT dan Google AI Overview biasanya hanya menyebut beberapa
  klinik. / Apakah klinik Anda salah satunya?" (Luwes)
- **ChatGPT card:**
  - Label "ChatGPT". ChatGPT's real mark (OpenAI's blossom, inline SVG) sits
    at the top left, where the design drew a menu icon (founder,
    2026-11-08).
  - Question: "rekomendasi klinik kecantikan bekas jerawat jakarta selatan".
  - Answer: "Beberapa klinik kecantikan di Jakarta Selatan yang bisa
    dipertimbangkan:"
    - "Klinik A: laser bekas jerawat oleh dokter"
    - "Klinik B: buka Sabtu sampai sore"
    - "Klinik C: ada dokter spesialis kulit"
    - "Klinik Anda?"
  - No sources (as in the design).
  - Input: "Tanyakan apa saja".
- **Google card:**
  - Label "Google AI Overview"; Google's real wordmark (the 2015 logo, as an
    inline SVG) where the design drew the word "Google" (founder,
    2026-11-08).
  - Query: "rekomendasi klinik kecantikan bekas jerawat jakarta selatan".
  - Tabs: "Semua", "Maps", "Gambar", "Berita"; block label "AI Overview".
  - Answer: "Ada beberapa klinik kecantikan di Jakarta Selatan untuk bekas
    jerawat:"
    - "Klinik A: paket laser bisa dicicil"
    - "Klinik D: ada konsultasi dokter"
    - "Klinik E: dekat stasiun, parkir luas"
    - "Klinik Anda?"
  - Sources: "klinik-a.contoh", "direktori.contoh".
- **Caption:** "Nama klinik hanya ilustrasi. Google tidak selalu menampilkan AI
  Overview." (D-3)

## S4 · Cara kerja (`#cara-kerja`)

- **H2:** "Nuave bertanya ke AI / seperti pasien Anda" (Luwes)
- **Step 1:**
  - "Masukkan website", tag "Gratis".
  - "Atau akun Instagram klinik Anda. Nuave mencarinya. Anda cukup memastikan
    kliniknya benar." (Luwes)
  - Picture: a field with "klinikcantikfiksi.com", then a found card
    "Klinik Cantik Fiksi" / "Jakarta Selatan".
- **Step 2:**
  - "Bayar dan periksa", tag "Rp249.000". (Luwes)
  - "Nuave menyusun 10 pertanyaan dari data pencarian Google. Anda boleh
    mengubahnya sebelum audit dimulai." (Luwes)
  - Picture, a question card:
    - "Pertanyaan 3", tag "Contoh";
    - "Dicari di Google";
    - "v shape jakarta selatan harga";
    - "Topik: v shape · ±1.600 pencarian/bulan di Google, seluruh Indonesia
      (data September 2026)".
- **Step 3:**
  - "Terima laporan".
  - "Nuave mengajukannya ke ChatGPT dan Google AI Overview. Laporan lengkap
    siap dalam 30 menit." (Luwes; laptop breaks after "ke")
  - Picture, an email: "Tim Nuave"; "AI Visibility Report untuk / Klinik
    Cantik Fiksi sudah siap"; button "Buka laporan".
- **Caption:** "Nama klinik hanya ilustrasi."

## S5 · Laporan (`#laporan`)

- **H2:** "Lihat apa kata AI tentang klinik Anda" (no full stop)
- **Line:** "Lengkap dengan saran perbaikannya." (Luwes)
- **Tabs and their descriptions** (laptop: a list beside the card; phone:
  a segmented control with the selected tab's description below):

  | Tab | Description |
  | --- | --- |
  | Skor | Seberapa sering klinik Anda muncul di jawaban ChatGPT dan Google AI Overview. (Luwes) |
  | Jawaban AI | Jawaban utuh ChatGPT dan Google AI Overview beserta sumbernya. |
  | Klinik lain | Klinik lain yang disebut AI, dan berapa kali. (Luwes; the report shows counts per source) |
  | Perbaikan | Saran perbaikan dan topik yang jawabannya belum menyebut klinik Anda. (Luwes) |

- **Under the tabs:** "Download PDF, siap dibawa ke rapat." and the caption
  "Nama klinik hanya ilustrasi."
- **Report card header** (every tab):
  - "AI Visibility Report", with "Download PDF" drawn as a button. It is part
    of the picture, so it does nothing.
  - "Klinik Cantik Fiksi · Jakarta Selatan" (may wrap on a phone).
  - "Diperiksa di ChatGPT dan Google AI Overview · 20 Oktober 2026"
  - "Google: Jakarta Selatan · ChatGPT: Indonesia"

### Tab Skor

- **ChatGPT**
  - "Klinik Anda muncul di 3 dari 10 pertanyaan"
  - "Klinik Anda direkomendasikan di 1 dari 10 pertanyaan"
- **Google AI Overview**
  - "Google menampilkan AI Overview di 6 dari 10 pertanyaan"
  - "Klinik Anda muncul di 1 dari 6 pertanyaan"

### Tab Jawaban AI

The design's beauty version (Figma `294:3`), with one Fix to the question's
label and topic line.

- Title: "Jawaban ChatGPT dan Google AI Overview"
- "Pertanyaan 2"
- Question: "klinik kecantikan terdekat jakarta selatan" (Fix)
- Label: "Disusun dari topik yang dicari" (Fix)
- "Topik: klinik kecantikan terdekat · ±49.500 pencarian/bulan di Google,
  seluruh Indonesia" (Fix)
- **ChatGPT**, asked from "Indonesia":
  - "“...Klinik A di Kebayoran Baru dikenal untuk perawatan jerawat dan
    laser, dengan pilihan cicilan. Klinik Cantik Fiksi juga melayani facial
    dan laser, tetapi informasi biaya dan jadwal dokternya belum banyak
    ditemukan...”"
  - Sources: "klinik-a.contoh", "Google Maps", "direktori.contoh".
- **Google AI Overview**, searched from "Jakarta Selatan":
  - "“...Beberapa klinik kecantikan di Jakarta Selatan antara lain Klinik A,
    Klinik D, dan Klinik E. Sebaiknya bandingkan biaya dan jadwal konsultasi
    sebelum memilih...”"
  - Sources: "direktori.contoh", "klinik-d.contoh", "klinikcantikfiksi.com"
    (Fix) with the tag "Dipakai sebagai sumber".

### Tab Klinik lain

- Title: "Klinik lain yang disebut"
- **ChatGPT:** "Klinik A" "Pertanyaan 2, 5"; "Klinik B" "Pertanyaan 3, 4, 7, 8"
- **Google AI Overview:** "Klinik A" "Pertanyaan 2, 4"; "Klinik D"
  "Pertanyaan 2"; "Klinik E" "Pertanyaan 2, 6" (Fix)
- Note: "Google tidak menampilkan AI Overview untuk 4 dari 10 pertanyaan ini."

### Tab Perbaikan

- Title: "Yang dapat dilakukan"
- Tag: "Kerjakan dulu"
- "Samakan jam praktik di website, Google Maps, dan Instagram."
- "Mengapa: Jam buka berbeda di tiga tempat. Di Pertanyaan 4, ChatGPT
  menyebut klinik lain yang mencantumkan jam buka Sabtu."
- "Berdasarkan: Pertanyaan 4 dan 7 · Google Maps · Instagram"
- "Penanggung jawab yang disarankan: Admin"
- "Selesai ketika: Jam praktik sama persis di ketiga tempat."
- **"Topik yang belum menyebut Anda"** (search numbers are real, from the
  Spec 018 probe; Fix: lines worded like the real report):

  | Topic | Search line | Cited |
  | --- | --- | --- |
  | v shape | ±1.600 pencarian/bulan di Google, seluruh Indonesia · Pertanyaan 3 | Dikutip: klinik-a.contoh, direktori.contoh |
  | skin rejuvenation | ±320 pencarian/bulan di Google, seluruh Indonesia · Pertanyaan 5 | Dikutip: klinik-d.contoh |
  | biaya laser wajah di klinik kecantikan | ±260 pencarian/bulan di Google, seluruh Indonesia · Pertanyaan 9 | Dikutip: direktori.contoh |

## S6 · Bisa dipercaya, bisa langsung dipakai

- **H2:** "Bisa dipercaya, bisa langsung dipakai" (Luwes)

| Card | Text |
| --- | --- |
| Apa adanya | Jawaban AI ditampilkan utuh dengan sumbernya. |
| Bahasa pasien | 10 pertanyaan dalam bahasa sehari-hari pasien. (Luwes) |
| Tanpa repot | Cukup alamat website atau Instagram. Tanpa akun, tanpa kata sandi. (Luwes) |
| Siap dikerjakan | Setiap saran perbaikan disertai alasannya. (Luwes; the report shows each suggestion with its reason) |

## S7 · Yang Anda dapat + harga (`#harga`)

- **H2:** "Yang Anda dapat dari satu audit"
- **Line:** "Rp249.000 sekali bayar."
- **Receipt:** "AI Visibility Report" / "Diperiksa di ChatGPT dan Google AI
  Overview"

  | No. | Item | Text |
  | --- | --- | --- |
  | 01 | 10 pertanyaan pasien | Disusun dari data pencarian Google untuk jenis klinik dan kota Anda. |
  | 02 | Jumlah pencarian | Berapa kali tiap topik dicari di Google setiap bulan. |
  | 03 | Jawaban ChatGPT | Ditanyakan langsung ke ChatGPT, dicatat beserta sumbernya jika ada. |
  | 04 | Google AI Overview | Dicari dari kota Anda. Tercatat juga seberapa sering AI Overview tampil. |
  | 05 | Skor | Seberapa sering klinik Anda muncul di jawaban ChatGPT dan Google AI Overview. |
  | 06 | Klinik lain | Klinik lain yang disebut AI, dan berapa kali. |
  | 07 | Sumber AI | Situs yang dikutip ChatGPT dan Google AI Overview dalam jawabannya. |
  | 08 | Topik terlewat | Topik yang dicari orang, tetapi jawabannya belum menyebut klinik Anda. |
  | 09 | Perbaikan dan PDF | Saran perbaikan, dalam PDF yang siap dibawa ke rapat. |

  All nine texts are Luwes.

- **Price block:**
  - "Rp249.000"
  - "Sekali bayar. / Tanpa langganan. / Tanpa biaya tambahan."
  - "Bayar setelah Nuave menemukan klinik Anda." (Luwes)
  - "QRIS · Transfer bank · GoPay · DANA"
  - The form (see S1).
  - "Laporan siap dalam 30 menit setelah audit dimulai."

## S8 · FAQ (`#faq`)

- **H2:** "Yang sering ditanyakan"
- Eleven questions with the FAQ.md words and order. FAQ.md puts the
  question on report time before the one on changing AI answers. The two
  questions only on `/faq` ("Apa saja yang saya dapat?" and "Data apa saja yang perlu saya isi?") are left out, as in the design. Links inside answers
  go to `/terms`.
- Luwes, second pass: every question is now worded the way a clinic owner
  would ask it, and every answer opens with the direct answer. The facts and
  promises of the S5-approved answers are unchanged.

1. **Bagaimana caranya agar klinik saya muncul di jawaban AI?** (open on load)

   Tidak ada yang bisa menjaminnya karena ChatGPT dan Google memilih sendiri
   sumber jawabannya. Namun, peluangnya bisa diperbesar dengan beberapa
   langkah berikut:

   - menjelaskan setiap layanan di website dalam bentuk teks, lengkap dengan
     harga, dokter, dan jadwalnya
   - melengkapi profil Google Maps klinik dan membalas ulasan pasien
   - mengajak pasien sungguhan memberi ulasan yang jujur
   - memastikan nama, alamat, dan jam praktik sama di semua tempat, termasuk
     di direktori kesehatan yang dikutip AI

   Nuave memeriksa jawaban ChatGPT dan Google AI Overview untuk klinik Anda,
   lalu memberi saran tindakan yang paling relevan. Setiap saran disertai
   alasannya dan diurutkan dari yang paling penting. Dengan begitu, Anda tahu
   mana yang perlu dikerjakan lebih dulu untuk memperbesar peluang klinik Anda
   disebut AI.

2. **Apa bedanya dengan SEO?**

   Tujuannya mirip, yaitu agar klinik Anda mudah ditemukan, tetapi tempatnya
   berbeda. SEO mengurus posisi website di hasil pencarian Google. Nuave
   melihat apakah ChatGPT dan Google AI Overview menyebut klinik Anda, dan
   dari sumber mana jawabannya diambil. Keduanya tidak saling menggantikan.

3. **Bisakah saya bertanya sendiri saja ke ChatGPT?**

   Bisa, dan itu awal yang baik. Bedanya, Anda hanya melihat satu jawaban dari
   akun Anda sendiri. Nuave menyusun sepuluh pertanyaan dari data pencarian
   Google, lalu mengajukannya ke ChatGPT dan Google AI Overview. Pertanyaan
   tentang memilih klinik menyebut kota Anda. Semua jawaban dicatat bersama
   sumbernya dan klinik lain yang disebut, lalu disusun menjadi saran
   perbaikan.

4. **AI apa saja yang diperiksa?**

   ChatGPT dan Google AI Overview, dengan sepuluh pertanyaan yang sama persis.
   Google sering tidak menampilkan AI Overview untuk pencarian lokal. Laporan
   mencatat seberapa sering AI Overview tidak muncul, dan itu dihitung sebagai
   temuan, bukan pemeriksaan yang gagal.

5. **Dari mana Nuave mendapat pertanyaannya?**

   Dari data pencarian Google untuk jenis klinik dan kota Anda. Setiap
   pertanyaan diberi label asalnya. Jika datanya tidak cukup, pertanyaan
   disusun dari profil klinik Anda dan diberi label Disusun dari profil
   bisnis.

   Sebelum audit dimulai, Anda bisa membaca dan mengubah kesepuluh pertanyaan
   itu. Setelah Anda setuju, pertanyaannya dikunci.

6. **Bagian mana yang gratis?**

   Yang gratis hanya langkah pertama. Nuave mencari klinik Anda, lalu Anda
   memastikan bahwa yang ditemukan memang klinik Anda. Di langkah ini belum
   ada hasil AI.

   Audit lengkapnya Rp249.000, sekali bayar. Tidak ada langganan dan tidak ada
   biaya tambahan saat checkout. Pembayaran bisa lewat QRIS, transfer bank,
   GoPay, atau DANA.

7. **Berapa lama sampai laporannya jadi?**

   Laporan siap dalam 30 menit setelah audit dimulai. Jika ada bagian yang
   gagal diperiksa, tim kami membantu menyelesaikannya. Jika tetap tidak bisa,
   Anda mendapat pengembalian dana sebagian, sesuai jumlah pemeriksaan yang
   gagal.

   Audit dimulai saat Anda menyetujui sepuluh pertanyaan, dan setelah itu Anda
   boleh menutup halaman. Link laporan dikirim ke email pesanan dan berlaku 12
   bulan.

   Langkah gratisnya, yaitu mencari klinik Anda, biasanya selesai dalam
   beberapa detik. Setelah membayar, lanjutkan di browser yang sama. Jika
   pertanyaan belum Anda setujui dalam 7 hari, pesanan berakhir dan uang Anda
   kembali penuh.

8. **Jawaban AI bisa berubah-ubah. Apa laporannya tetap berguna?**

   Tetap berguna, asal dibaca sebagai potret pada satu waktu. Jawaban AI
   memang bisa berbeda menurut waktu, akun, dan lokasi. Karena itu, laporan
   mencatat jawaban, lengkap dengan tanggal dan sumbernya. Untuk melihat
   perubahannya, kami sarankan cek ulang sebagai pesanan baru setelah 6 sampai
   8 minggu.

   Laporan juga bukan peringkat atau jaminan. Nuave tidak menjamin klinik Anda
   akan disebut, atau pasien dan penjualan akan naik.

9. **Klinik saya punya beberapa cabang. Bagaimana auditnya?**

   Satu audit untuk satu kota. Anda bisa memilih kota utama klinik, kota salah
   satu cabang, atau seluruh Indonesia. Pilihan itu Anda tentukan setelah
   membayar. Untuk kota lain, pesan audit terpisah.

10. **Bagaimana dengan aturan iklan kesehatan?**

    Laporan Nuave dibuat untuk keperluan internal klinik, bukan untuk iklan.
    Sarannya biasanya menyangkut informasi dasar, seperti jadwal, layanan, dan
    lokasi. Jika ingin memakainya untuk promosi, pastikan dulu isinya sesuai
    dengan aturan iklan kesehatan yang berlaku.

11. **Kalau ada masalah, bagaimana?**

    Pemeriksaan yang gagal ditandai Tidak dapat diuji, dengan tautan Minta
    bantuan. Itu bukan berarti hasilnya buruk. Tim kami akan membantu
    memeriksa ulang. Jika tetap tidak bisa, Anda mendapat pengembalian dana
    sebagian sebesar Rp12.450 untuk setiap pemeriksaan yang gagal. Jika audit
    tidak bisa selesai, atau laporan belum siap 24 jam setelah audit dimulai,
    uang Anda kembali penuh.

    Salah ketik email saat memesan? Kirim bukti pembayaran atau nomor
    transaksi Midtrans ke support@nuave.ai, dan kami akan membantu.

    Untuk hal lain, balas email laporan Anda atau tulis ke support@nuave.ai.
    Kami membalas dalam 1 hari kerja. Rinciannya ada di [Syarat dan
    ketentuan](/terms).

## S9 · Penutup

- **H2:** "Cek klinik Anda sebelum / pasien berikutnya bertanya". The phone
  design breaks it as "Cek klinik Anda / sebelum pasien / berikutnya
  bertanya".
- **Line:** "Mulai dari website atau Instagram klinik Anda."
- **Form:** see S1.
- **Line under the form:** "Nuave mencari klinik Anda dulu, gratis. / Audit
  lengkap Rp249.000." (the hero's line; these words supersede D-3's)
- **Street picture:** the empty shop sign "Klinik Anda?" with "?".
- **Contact:** "Masih ada pertanyaan? Kirim email ke support@nuave.ai."
  (Luwes)
  The address is a `mailto:` link.

## Footer

- "Nuave"
- Links: "FAQ" → `/faq`; "Syarat dan Ketentuan" → `/terms` (Fix);
  "Kebijakan Privasi" → `/privacy`; "Kontak" → `/support`.
- "Pengaturan cookie", only while the Meta Pixel is set up: it reopens the
  cookie notice (Spec 019, cookie notice and Meta Pixel).
- "© {tahun ini} Nuave", which shows "© 2026 Nuave" now.

## Names for screen readers (Proposal)

Not visible; read aloud by screen readers.

- Menu links (laptop and phone sheet): "Bagian halaman". Phone sheet: "Menu".
- Footer links: "Tautan situs".
- Hero clinic tabs: "Jenis klinik". S5 tabs: "Isi laporan".
- S5 report card: "Contoh laporan: Klinik Cantik Fiksi".
- The pictures, the icons and the phone's status bar are hidden from screen
  readers; the words beside them say the same.

## Small fixes

Each one keeps the design's meaning. The founder can reverse any of them in
review.

1. **S2 sources.** The three lines end ";" ";" "." instead of ";" "." ";".
2. **S5 Jawaban AI.** In the design, "klinik kecantikan terdekat" carries the
   label "Dicari di Google". A real report never shows that: a question
   about choosing a clinic must name the city, and a reworded one is labelled
   "Disusun dari topik yang dicari" (Spec 018 R-10a). The example now
   follows that rule and words the topic line like the real report.
3. **S5 Klinik lain.** Google's answer to Pertanyaan 2 names Klinik E, so
   Klinik E's row now says "Pertanyaan 2, 6" instead of "Pertanyaan 6".
4. **S5 Perbaikan.** The topic lines take the real report's wording
   ("di Google", "· Pertanyaan n", "Dikutip:"). The question numbers point
   only at questions that don't name the clinic: 3, 5 and 9 (the Skor tab
   names it in 2, 6 and 8; 5 and 9 replace 6 and 8 after the review of
   2026-10-25).
5. **S5 source.** "klinikcantikfiksi.contoh" becomes "klinikcantikfiksi.com",
   the website the reader types in S4.
6. **S5 tabs Jawaban AI, Klinik lain and Perbaikan.** They take the
   founder's newer heading, line, tab descriptions and caption from the Skor
   tab. The Figma frames for these three tabs still show the older words.
7. **Footer.** "Syarat Penggunaan" becomes "Syarat dan Ketentuan", the
   title of the `/terms` page and the footer today.
8. **Footer social icons.** Today's footer has Instagram and LinkedIn icons.
   The design has none, so they go.
9. **FAQ.** The answers and their order follow the approved FAQ.md. The
   Figma FAQ still shows an older draft of answer 1.
