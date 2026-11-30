# Framework PULL untuk cek website Nuave

> Status: draf untuk dibahas founder. Isinya hipotesis, belum dibuktikan dengan
> pemilik klinik.
> Dibuat: 30 November 2026
> Melengkapi [`README.md`](./README.md) di folder ini.

## Ringkasnya

Menurut PULL, orang tidak membeli karena masalah umum ("pasien sekarang tanya
AI"). Mereka membeli ketika **sedang mengerjakan sebuah proyek yang tidak bisa
ditunda**, lalu mendapati **pilihan yang ada tidak bisa menyelesaikannya**.

"Website yang ramah AI" bukan proyek pemilik klinik. Itu alat. Cek website
baru terasa relevan jika menempel pada proyek yang memang sedang ia kerjakan,
misalnya membuat website baru atau membuka cabang. Karena itu prototipe kini
menanyakan satu hal sebelum hasil keluar: **"Apa yang sedang Anda kerjakan
bulan ini?"** Isi hasil dan tawaran audit menyesuaikan jawabannya.

## 1. Apa itu PULL

Framework ini dibuat Rob Snyder (Harvard Innovation Labs, buku *The Power of
Pull*). Empat hurufnya, dalam versi terbarunya (November 2025):

| Huruf | Artinya | Ujiannya |
|---|---|---|
| **P**roject | Proyek yang sudah ada di daftar kerja calon pelanggan | Harus konkret dan bisa dikerjakan. "Ingin klinik lebih dikenal" adalah tujuan, bukan proyek. "Website baru tayang Januari" adalah proyek |
| **U**navoidable | Proyek itu tidak bisa ditunda sekarang | Keadaannya memaksa proyek itu didahulukan dari pekerjaan lain |
| **L**ist of options | Pilihan yang sedang ia pertimbangkan | Bukan hanya pesaing. Bisa juga agensi, karyawan, iklan, atau dikerjakan sendiri |
| **L**imitations | Kekurangan pilihan-pilihan itu | Kekurangannya cukup berat sehingga ia tidak bisa menyelesaikan proyeknya dengan pilihan itu |

Versi awal (Mei 2025) memakai "Look into options" dan "Lacking". Maknanya
sama.

Beberapa pegangan dari tulisannya:

- **Bawaan orang adalah tidak peduli.** PULL terjadi ketika "aneh jika ia
  tidak membeli".
- **Kebutuhan tidak bergantung pada produk.** Proyek pemilik klinik tetap ada
  walau Nuave tidak ada. Nuave hanya salah satu pilihan untuk menyelesaikannya.
- **Penjualan adalah mengisi PULL calon pelanggan.** Isi dulu PULL-nya, lalu
  tawarkan yang pas dengan PULL itu, "tidak lebih, tidak kurang". Hindari demo
  besar atau cerita visi.
- **Tanda PULL sungguhan.** Ia mau membeli walau produknya masih kasar,
  penjualannya cepat, dan ia memakai hasilnya. Tanpa PULL, ia perlu dibujuk,
  minta fitur acak, dan "tidak melihat nilainya".
- **Pelanggan ideal adalah orang yang punya PULL**, bukan kategori industri.
  Setiap cara merumuskan proyek menghasilkan kelompok pelanggan yang berbeda.

## 2. Yang berubah untuk cek website

Konsep pertama (README) masih bertumpu pada masalah umum, yaitu "pasien tanya
AI, apakah website Anda terbaca?". Menurut PULL itu lemah, karena sebagian
besar pemilik klinik tidak sedang mengerjakan "website untuk AI". Mereka
mungkin setuju, lalu menutup halaman.

Perubahannya:

1. **Satu pertanyaan proyek di landing**, tepat di bawah kotak website. Pilihan
   jawaban berupa proyek yang konkret, ditambah "Sekadar ingin tahu".
2. **Hasil dibuka dengan proyeknya.** Satu kartu "Untuk proyek Anda" mengulang
   proyek itu dengan kata-kata pemilik, lalu memberi daftar perbaikan yang
   relevan untuk proyek itu, maksimal lima. Ini cara Rob "mengulang PULL
   pelanggan kepadanya".
3. **Tawaran audit ikut bentuk proyek.** Harganya sama (Rp249.000), tetapi
   judul, isi, dan tombolnya berbicara tentang proyek itu. Misalnya, untuk
   cabang baru, "Pesan audit untuk area cabang baru".
4. **Yang memilih "Sekadar ingin tahu" tidak didorong membeli.** Tombol
   utamanya "Kirim hasil cek ke email saya". Audit hanya tombol kedua. Menurut
   PULL, membujuk orang tanpa proyek hanya membuang tenaga.
5. **Jawaban proyek dicatat (tanpa data pribadi)** agar Nuave tahu proyek mana
   yang paling sering dipilih dan paling sering berujung pesanan. Itulah bukti
   PULL yang sesungguhnya.

## 3. Hipotesis proyek pemilik klinik

Semua baris di bawah ini dugaan, bukan temuan. Belum ada satu pun yang
dikonfirmasi lewat percakapan dengan pemilik klinik.

| Proyek (P) | Kenapa tidak bisa ditunda (U) | Pilihan yang ada (L) | Kekurangan pilihan itu (L) | Bentuk tawaran Nuave | Tanda yang bisa dilihat dari luar |
|---|---|---|---|---|---|
| Membuat atau mengganti website | Agensi sudah dibayar, ada tanggal tayang | Agensi web, freelancer SEO, mengerjakan sendiri | Agensi jarang memeriksa apakah AI bisa membaca hasilnya, dan tidak ada cara mengujinya | Daftar perbaikan untuk agensi, audit sebelum tayang, cek ulang setelah tayang | Website sedang "coming soon", desain baru, pengumuman di Instagram |
| Membuka cabang baru | Sewa tempat sudah berjalan, perlu pasien sejak hari pertama | Iklan Meta dan Google, influencer lokal, Google Maps | Iklan berhenti saat dana berhenti. Tidak ada yang memberi tahu apakah AI menyebut cabang itu | Audit untuk area cabang baru | Pengumuman pembukaan, lowongan kerja di kota baru, profil Google Maps baru |
| Meluncurkan layanan baru (misalnya aligner) | Alat sudah dibeli, dokter sudah dilatih | Promo Instagram, iklan, endorsement | Pasien yang bertanya ke AI tidak melihat promo Instagram | Audit dengan pertanyaan tentang layanan itu | Unggahan promo layanan baru |
| Mencari pasien tanpa menambah biaya iklan | Biaya iklan naik, kursi kosong | Iklan, diskon, konten | Biaya per pasien terus naik, dan tidak ada data jawaban AI | Audit lengkap seperti sekarang | Sulit dilihat dari luar, perlu ditanyakan |
| Pesaing baru buka di dekat klinik | Pasien lama mulai pindah | Diskon, iklan lokal | Tidak tahu bagaimana pesaing muncul di jawaban AI | Audit yang menyebut klinik lain di area itu | Klinik baru di Google Maps sekitar |

Catatan untuk tabel:

- Proyek nomor 1 paling cocok dengan cek website, karena perbaikan website
  memang sedang dikerjakan dan biayanya paling kecil saat itu.
- Proyek nomor 2 dan 3 paling cocok dengan audit yang sekarang, karena audit
  sudah menanyakan area dan topik pertanyaan.
- "Pasien sekarang tanya AI" (kalimat landing saat ini) bukan proyek. Kalimat
  itu bisa tetap dipakai sebagai alasan, tetapi tidak bisa menjadi pemicu
  pembelian.

## 4. Cara membuktikannya

Langkah paling kecil yang memberi bukti nyata: **10 percakapan dengan pemilik
atau pengelola klinik**, sebelum cek website dibangun. Tujuannya mengisi PULL
mereka, bukan menjual. Contoh pertanyaan (urutannya mengikuti PULL):

1. **P:** "Apa tiga hal yang sedang Anda kerjakan untuk klinik bulan ini?"
2. **P:** "Untuk mendapatkan pasien baru, apa yang sedang Anda kerjakan
   sekarang?"
3. **U:** "Kenapa itu harus selesai sekarang? Apa yang terjadi jika ditunda
   tiga bulan?"
4. **L:** "Apa saja yang sudah Anda coba atau pertimbangkan untuk itu?"
5. **L:** "Apa yang kurang dari pilihan-pilihan itu?"
6. Penutup: "Kalau saya rangkum, Anda sedang [proyek], harus selesai [kapan]
   karena [alasan], dan [pilihan] belum cukup karena [kekurangan]. Benar?"

Pertanyaan ini tidak menyebut AI sama sekali. Jika AI tidak muncul dengan
sendirinya, itu juga temuan.

Yang dicatat dari setiap percakapan: proyeknya, alasan tidak bisa ditunda,
pilihan dan kekurangannya, dan apakah ia mau membayar Rp249.000 hari itu.
Kesimpulan diambil hanya dari catatan ini. Jangan dari kesan.

Jika cek website dibangun, buktinya datang dari angka berikut:

- Proyek mana yang paling sering dipilih di landing.
- Dari setiap proyek, berapa persen yang memesan audit.
- Berapa persen yang memilih "Sekadar ingin tahu". Jika mayoritas, berarti
  landing menarik orang tanpa proyek.

## 5. Dampak ke penjangkauan (outreach)

Alur Nuave sekarang dimulai dengan menjalankan beberapa pertanyaan pada calon
pelanggan sebelum menghubunginya. PULL menyarankan memilih calon pelanggan dari
**tanda proyek yang terlihat dari luar** (kolom terakhir tabel di bagian 3),
bukan dari daftar klinik secara umum. Contohnya klinik yang baru mengumumkan
cabang, sedang mengganti website, atau baru mempromosikan layanan baru. Pesan
pertamanya menyebut proyek itu, lalu temuan yang relevan untuk proyek itu.

Ini belum boleh dijalankan. Menghubungi calon pelanggan perlu persetujuan
founder (AGENTS.md).

## 6. Keputusan yang perlu founder ambil

1. **Proyek mana yang diuji lebih dulu.** Usulan: "membuat atau mengganti
   website" dan "membuka cabang baru", karena keduanya paling mudah dikenali
   dari luar dan paling dekat dengan alat yang sudah ada.
2. **Apakah 10 percakapan dilakukan sebelum cek website dibangun.** Usulan: ya.
   Biayanya waktu, bukan uang, dan hasilnya menentukan isi pilihan proyek di
   landing.
3. **Apakah tawaran berbeda per proyek boleh diuji**, misalnya audit plus cek
   ulang untuk proyek website baru. Usulan: belum. Harga dan isi audit tetap,
   hanya kata-katanya yang menyesuaikan.

## Sumber

- Rob Snyder, "The PULL framework" (Mei 2025): <https://thephysicsofstartups.substack.com/p/the-pull-framework>
- Rob Snyder, "The PULL Framework, In Detail" (November 2025): <https://thephysicsofstartups.substack.com/p/the-pull-framework-in-detail>
- Wawancara Lenny's Podcast: <https://www.lennysnewsletter.com/p/an-86-minute-guide-to-finding-pmf>
- McKinsey Author Talks (belum terbaca, situsnya menolak saat diakses): <https://www.mckinsey.com/featured-insights/mckinsey-on-books/author-talks-why-founders-misunderstand-customer-demand>
