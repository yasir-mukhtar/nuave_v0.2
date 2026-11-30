# Cek website untuk AI: benchmark, konsep, dan prototipe

> Status: draf untuk dibahas founder. Belum ada keputusan, belum masuk produk.
> Dibuat: 30 November 2026
> Isi folder:
> - `README.md` ini (benchmark, konsep, hasil uji)
> - `PULL.md` (konsep ini dibaca ulang dengan framework PULL dari Rob Snyder)
> - `prototipe.html` (alur klik dari landing sampai tawaran audit, data contoh)
> - `periksa.mjs` (pemeriksa sungguhan, dijalankan di komputer: `node periksa.mjs alamatwebsite.com`; jika Playwright tidak menemukan browser, isi `CHROMIUM_PATH` dengan lokasi Chrome)

## Ringkasnya

Langkah gratis di landing sekarang hanya memastikan "klinik Anda yang ini,
kan?". Calon pelanggan belum mendapat apa-apa yang berguna. Usulannya: langkah
gratis berubah menjadi **cek website untuk AI** yang selesai dalam sekitar 30
detik. Hasilnya menjawab tiga hal yang mudah dipahami pemilik klinik:

1. **Pintu masuk.** Apakah ChatGPT, Claude, Perplexity, dan Google boleh
   membuka website-nya.
2. **Isi yang terbaca.** Apakah tulisan di website sudah ada saat halaman
   dibuka, atau baru muncul setelah browser menjalankan kode (banyak AI tidak
   menunggu).
3. **Fakta yang ditanyakan pasien.** Alamat, jam buka, nomor atau WhatsApp,
   layanan, harga, dan dokter: tertulis atau tidak, dalam bentuk yang bisa
   dibaca mesin.

Lalu hasilnya menjembatani ke audit berbayar dengan satu kalimat jujur:
**website terbaca belum berarti klinik Anda disebut.** Hanya audit yang bisa
menjawab apakah ChatGPT dan Google AI Overview benar-benar menyebut klinik itu.

## 1. Benchmark: tool serupa di internet

Riset 30 November 2026. Sebagian harga diambil dari ulasan pihak ketiga dan
cepat berubah. Sumber lengkap ada di bagian akhir.

Tool di bidang ini terbagi dua kubu:

- **Pemindai teknis.** Masukkan URL, keluar skor atau level beserta cara
  memperbaiki. Contoh: isitagentready.com, Frase, Lighthouse.
- **Uji sebutan.** Masukkan nama brand, tool bertanya ke ChatGPT, Gemini, dan
  lainnya, lalu menghitung seberapa sering brand disebut. Contoh: HubSpot,
  Semrush, Mangools, Ahrefs, Peec, Profound.

| Tool | Kubu | Masukan | Harga | Yang diperiksa | Bentuk hasil | Jualan berikutnya |
|---|---|---|---|---|---|---|
| isitagentready.com (Cloudflare) | Teknis | URL | Gratis | 24 cek: robots.txt, sitemap, aturan bot AI, markdown, MCP, A2A, OAuth, protokol pembayaran agen | Level 0–5 plus persen | Ekosistem Cloudflare |
| Frase Agent Readiness | Teknis | URL | Gratis; laporan penuh lewat trial, dari $39/bulan | Isi tanpa JavaScript, blokir firewall, robots.txt, sitemap, llms.txt, data terstruktur | Skor 0–100 | Trial, agen yang memperbaiki |
| Lighthouse "Agentic Browsing" (Chrome) | Teknis | URL | Gratis | WebMCP, aksesibilitas untuk agen, llms.txt (tidak dihitung ke skor) | Jumlah lulus dari total | Tidak ada |
| Semrush Site Audit "AI Search Health" | Teknis | Proyek | Berbayar | Crawl, data terstruktur, llms.txt, bot AI yang diblokir | Skor kesehatan | Langganan Semrush |
| Semrush AI Search Visibility Checker | Uji sebutan | Domain | Gratis | Sebutan di ChatGPT, Gemini, Google AI | Skor 0–100 dibanding industri | Semrush AI Toolkit |
| HubSpot AI Search Grader | Uji sebutan | Nama, lokasi, produk, industri, lalu formulir | Gratis sekali | Sentimen, kehadiran, pengenalan brand, share of voice | Skor 0–100 | Formulir ke produk AEO HubSpot ($50/bulan) |
| Mangools AI Search Grader | Uji sebutan | Brand dan niche | Gratis | Persentase prompt yang menyebut brand, peringkat rata-rata | Skor 0–100 | Akun gratis, tool lain |
| Ahrefs Brand Radar | Uji sebutan | Brand | Dari $199/bulan | Sebutan, kutipan, share of voice, sumber luar | Angka, tanpa skor tunggal | Paket Ahrefs |
| Profound | Uji sebutan dan trafik bot | Demo | Enterprise saja | Pelacakan prompt di 10 mesin, trafik bot AI | Visibility, share of voice | Demo penjualan |
| Peec AI | Uji sebutan | Prompt, brand, negara | $95–495/bulan | Visibility, posisi, sentimen, sumber | Angka dari waktu ke waktu | Trial |
| AthenaHQ, Otterly, Writesonic, Scrunch | Uji sebutan (sebagian plus cek teknis) | Akun | Sekitar $29–300/bulan | Share of voice, kutipan, kesiapan halaman | Bervariasi | Paket bulanan |
| SEOptimer GEO Audit | Teknis | URL | Gratis sekali | Detail tidak bisa diverifikasi | Nilai | Paket agensi |
| Bing Webmaster "AI Performance", Google Search Console | Data pemilik | Website terverifikasi | Gratis | Kutipan di Copilot dan AI Google | Angka | Tidak ada |

Yang tidak ditemukan: **tool buatan Indonesia atau Asia Tenggara**. Belum ada
pemindai yang menguji pertanyaan berbahasa Indonesia atau memeriksa fakta yang
ditanyakan pasien.

### Pelajaran dari benchmark

1. **Hanya dua cek teknis yang buktinya kuat.**
   - *AI harus boleh masuk.* Google sendiri menulis bahwa crawling harus
     diizinkan di robots.txt dan di firewall atau hosting. Sejak Juli 2025
     Cloudflare memblokir crawler AI secara bawaan untuk website baru, jadi
     banyak website kecil tertutup tanpa pemiliknya tahu.
   - *Isi harus ada tanpa JavaScript.* Studi Vercel (Desember 2024) mendapati
     GPTBot, ClaudeBot, dan PerplexityBot tidak menjalankan JavaScript; hanya
     Googlebot yang menjalankannya.
2. **Banyak tool memberi bobot besar pada hal yang buktinya lemah.**
   - Google menyatakan berkas khusus AI seperti llms.txt "tidak membantu dan
     tidak merugikan" di Google Search.
   - Studi Ahrefs (2026) mendapati sekitar 97% berkas llms.txt tidak pernah
     diminta oleh crawler.
   - Studi Ahrefs lain (Mei 2026, 1.885 halaman) tidak menemukan kenaikan
     kutipan yang berarti setelah halaman menambah data terstruktur.
3. **Pola jualannya seragam.** Cek gratis memberi skor, laporan atau perbaikan
   lengkap meminta email atau trial, lalu langganan bulanan. Cloudflare dan
   Lighthouse adalah pengecualian: gratis tanpa formulir.
4. **Hampir tidak ada tool gratis yang menggabungkan cek teknis dan uji
   sebutan.** Celah ini cocok untuk Nuave: cek teknis gratis, uji sebutan
   (audit) berbayar.

## 2. Konsep tool Nuave

### Untuk siapa dan untuk apa

Pemilik klinik yang baru melihat landing. Ia belum percaya bahwa AI penting
untuk kliniknya. Cek gratis harus memberi satu temuan nyata tentang website
**miliknya**, dalam bahasa pasien, dalam waktu kurang dari satu menit.

### Yang membedakan dari benchmark

1. **Diukur dari pertanyaan pasien, bukan dari protokol teknis.**
   isitagentready.com memeriksa MCP, OAuth, dan protokol pembayaran agen.
   Pemilik klinik tidak butuh itu. Ia butuh tahu apakah AI bisa menjawab
   "klinik ini buka Sabtu?" dari website-nya.
2. **Tanpa skor 0–100.** Nuave sudah meninggalkan skor tunggal (VOICE.md:
   "score band is retired"). Hasil ditulis sebagai hitungan yang jujur,
   misalnya "AI boleh masuk 4/4" dan "fakta terbaca 3/6", sejalan dengan gaya
   laporan ("muncul di X dari N pertanyaan").
3. **Menunjukkan apa yang dilihat AI, apa adanya.** Satu kotak berisi teks
   yang benar-benar diterima AI, dengan fakta yang ditemukan diberi warna. Ini
   gambar yang paling meyakinkan, dan tidak dimiliki tool lain.
4. **Jujur soal batas.** llms.txt ditampilkan sebagai catatan, tidak dinilai.
   Kalimat jembatan ke audit mengakui bahwa website terbaca belum berarti
   klinik disebut.
5. **Instagram ditangani.** Banyak klinik hanya punya Instagram. robots.txt
   Instagram (dicek 30 November 2026) menolak GPTBot, ClaudeBot, PerplexityBot,
   dan semua bot lain kecuali yang disebut khusus. Hasil untuk Instagram
   langsung menjelaskan hal itu dan mengarahkan ke sumber lain yang dibaca AI
   (Google Maps, ulasan, direktori), yang diperiksa di audit.

### Daftar cek dan cara memeriksanya

| Bagian di layar | Cek | Cara memeriksa | Bobot bukti |
|---|---|---|---|
| Pintu masuk | Aturan robots.txt untuk GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, PerplexityBot, Googlebot, Google-Extended | Baca `/robots.txt` | Kuat |
| Pintu masuk | Firewall atau Cloudflare menolak bot AI | Buka halaman dengan identitas bot AI, bandingkan dengan browser biasa | Kuat (hasilnya perkiraan, karena bot asli juga dikenali dari alamat IP) |
| Isi yang terbaca | Jumlah kata tanpa JavaScript dibanding setelah halaman selesai dimuat | Ambil HTML mentah, lalu buka dengan browser | Kuat |
| Fakta pasien | Alamat, jam buka, nomor atau WhatsApp, layanan, harga, dokter | Pola teks di HTML mentah | Sedang (logis: AI hanya bisa mengutip yang tertulis) |
| Kelengkapan untuk mesin | Data terstruktur LocalBusiness/Dentist/MedicalClinic dan isinya | Baca JSON-LD | Lemah untuk kutipan, tetap berguna untuk Google |
| Kelengkapan untuk mesin | Judul, deskripsi, H1, bahasa halaman, sitemap | Baca HTML | Sedang |
| Catatan saja | llms.txt | Baca `/llms.txt` | Lemah, tidak dinilai |

Versi berikutnya bisa menambah satu cek yang buktinya sedang: apakah nama,
alamat, dan nomor di website sama dengan di Google Maps. Ini butuh data Google
Maps, jadi belum masuk versi pertama.

### Alur di landing

1. **Landing (v2.nuave.ai).** Kotak input di hero tetap di tempatnya. Tombol
   berubah dari "Cek klinik saya di AI" menjadi "Cek website saya". Kalimat di
   bawahnya: "Gratis, tanpa email."
2. **Menunggu (sekitar 30 detik).** Lima langkah yang dicentang satu per satu,
   misalnya "Memeriksa izin untuk ChatGPT, Claude, Perplexity, dan Google".
   Menunggu terasa sebagai kerja, bukan loading kosong.
3. **Hasil.** Satu kalimat temuan di atas, dua hitungan besar di kanan, empat
   kartu (pintu masuk, isi yang terbaca, fakta pasien, kelengkapan), dan satu
   saran perbaikan paling penting.
4. **Jembatan dan tawaran.** Blok ungu: "Website terbaca belum berarti klinik
   Anda disebut." Tombol utama "Pesan audit lengkap" (Rp249.000), tombol kedua
   "Kirim hasil cek ini ke email saya".
5. **Setelah memesan,** alur audit yang sekarang berjalan seperti biasa. Hasil
   cek website bisa ikut masuk ke laporan sebagai bagian "website Anda".

### Kenapa ini lebih bernilai daripada langkah gratis yang sekarang

- Calon pelanggan pulang dengan satu temuan tentang website-nya sendiri,
  bahkan jika tidak membeli.
- Temuannya bisa langsung dikerjakan (tulis jam buka, buka blokir bot), jadi
  Nuave terlihat berguna sebelum dibayar.
- Tombol "kirim ke email" memberi Nuave kontak calon pelanggan yang sudah
  tertarik, tanpa memaksa email di depan.
- Biayanya hampir nol: tidak ada panggilan ke model AI, hanya membuka website.

### Keputusan yang perlu founder ambil

1. **Email di depan atau tidak.** Usulan: hasil tampil tanpa email (seperti
   Cloudflare), email hanya untuk menerima hasil. Pilihan lain: hasil singkat
   gratis, rincian dan saran setelah email (pola HubSpot dan Frase).
2. **Satu pertanyaan sungguhan gratis?** Tool uji sebutan menarik karena
   memperlihatkan jawaban AI yang asli. Nuave bisa menambahkan satu pertanyaan
   tanpa nama klinik ke ChatGPT di layar hasil. Ini paling meyakinkan, tetapi
   ada biaya per cek dan perlu batas pemakaian. Usulan: belum di versi
   pertama.
3. **Pengganti atau tambahan.** Apakah cek website menggantikan langkah
   "pastikan kliniknya benar", atau berjalan sebelum langkah itu.
4. **Kalimat landing.** Hero sekarang "Pasien sekarang tanya AI dulu sebelum
   pilih klinik". Prototipe mencoba "Bisakah ChatGPT membaca website klinik
   Anda?". Keduanya bisa berdampingan.

### Catatan teknis untuk nanti (bukan untuk sekarang)

- Bisa berjalan di Cloudflare Worker yang sudah ada: membuka website dan
  robots.txt cukup dengan `fetch`. Perbandingan "setelah JavaScript" memakai
  Browser Run yang sudah dipakai untuk PDF.
- Perlu batas per IP dan batas waktu per website, karena cek ini terbuka untuk
  siapa saja.
- Sebelum dipakai orang luar, cek ini perlu spec sendiri sesuai
  `docs/WORKFLOW.md`.

## 3. Uji dengan website klinik sungguhan

`periksa.mjs` dijalankan pada 30 November 2026 dari lingkungan cloud. Hasil ini
untuk internal. Nama klinik tidak dipakai di prototipe atau materi publik.

| Website | AI boleh masuk | Kata tanpa JavaScript | Fakta terbaca (dari 6) | Data terstruktur | Temuan yang bisa dikerjakan |
|---|---|---|---|---|---|
| nirmaladental.com | Ya, semua | 1.013 | 5 (harga tidak ada) | Dentist, lengkap kecuali koordinat | Tulis kisaran harga |
| damessa.id | Ya, semua | 1.668 | 5 (harga tidak ada) | Organization saja, tanpa alamat dan nomor | Bahasa halaman tertulis Inggris (`en-US`); data terstruktur tanpa alamat; ada llms.txt |
| holistiqueclinic.co.id | Ya, semua | 408 | 4 (jam buka dan harga tidak ada) | Organization, tanpa alamat | Isi tipis, tidak ada H1, bahasa halaman tertulis Inggris |
| v2.nuave.ai (kontrol) | Tidak, sengaja ditutup | 1.820 | Tidak relevan | Tidak ada | Pemeriksa membaca robots.txt dan `noindex` dengan benar |
| instagram.com (robots.txt) | Tidak: GPTBot, ClaudeBot, PerplexityBot, dan bot lain ditolak | Tidak relevan | Tidak relevan | Tidak relevan | Klinik yang hanya punya Instagram tidak terbaca AI |

Tiga website lain (jakartaaestheticclinic.com, erha.co.id, orangedental.co.id)
tidak bisa dibuka dari lingkungan cloud karena pembatasan jaringan di sisi
kami, bukan karena website-nya.

Yang terlihat dari uji kecil ini:

- Website klinik yang sudah bagus pun hampir selalu tidak mencantumkan harga.
  Ini temuan yang mudah dipahami pemilik dan bisa langsung dikerjakan.
- Dua dari tiga website menandai halamannya sebagai bahasa Inggris padahal
  isinya Indonesia, kesalahan bawaan template WordPress.
- Tidak ada satu pun yang diblokir. Cek "pintu masuk" kemungkinan besar lebih
  sering lulus di klinik kecil. Temuan utamanya akan datang dari isi dan fakta.
- Kelemahan pemeriksa: pola "fakta" masih sederhana. Holistique dihitung punya
  nomor telepon karena ada link WhatsApp, padahal nomornya tidak tertulis
  sebagai teks. Prototipe memakai versi yang lebih ketat.

## Sumber benchmark

- isitagentready.com: <https://isitagentready.com/llms-full.txt>, <https://blog.cloudflare.com/agent-readiness/>
- Cloudflare blokir bot AI bawaan: <https://blog.cloudflare.com/content-independence-day-ai-options/>
- Frase: <https://www.frase.io/tools/agent-readiness>
- Lighthouse: <https://developer.chrome.com/docs/lighthouse/agentic-browsing/scoring>
- Semrush: <https://www.semrush.com/kb/1601-ai-search-health-audit>, <https://www.semrush.com/free-tools/ai-search-visibility-checker/>
- HubSpot: <https://www.hubspot.com/ai-search-grader>
- Mangools: <https://mangools.com/ai-search-grader>
- Ahrefs: <https://ahrefs.com/ai-visibility-index>, <https://ahrefs.com/blog/llmstxt-study/>, <https://ahrefs.com/blog/schema-ai-citations/>
- Profound: <https://www.tryprofound.com/pricing>
- Peec AI: <https://peec.ai/pricing>
- AthenaHQ: <https://www.athenahq.ai/>
- Otterly: <https://help.otterly.ai/ai-readiness>
- Google: <https://developers.google.com/search/docs/fundamentals/ai-optimization-guide>, <https://developers.google.com/search/docs/appearance/ai-features>
- Vercel/MERJ: <https://vercel.com/blog/the-rise-of-the-ai-crawler>
- Bing: <https://blogs.bing.com/search/June-2026/New-AI-Visibility-Insights-in-Bing-Webmaster-Tools-Intents-Topics-Citation-Share-Compare>
- Instagram robots.txt: <https://www.instagram.com/robots.txt> (dicek 30 November 2026)
