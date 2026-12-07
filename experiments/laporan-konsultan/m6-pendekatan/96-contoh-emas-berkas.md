# Contoh emas: saran utama dari berkas kode (AC-07, Nirmala)

7 Desember 2026. Ditulis tangan sebelum kode berkas dipakai penulis (L3), sebagai
acuan bentuk dan sebagai uji pagar: kalimat yang baik tidak boleh ditahan kode.
Sumbernya berkas saran S5 (harga di halaman pasang behel) dan S6 (jam buka) yang
dibangun kode dari kasus beku pesanan AC-07 (70bd8f53…). Ekspor pesanan itu
sendiri tidak masuk Git.

Aturan yang diikuti:

- `docs/VOICE.md` dan bentuk `docs/content/report/acuan-bahasa/contoh-emas.md`:
  judul berupa pekerjaan dan tempatnya, siapa yang mengerjakan, mengapa
  didahulukan, "Yang dikerjakan", "Cara memeriksa".
- Mulai dari pasien. Pertanyaan ditulis utuh dalam tanda petik, tanpa kode
  pertanyaan.
- Tidak ada angka yang diketik. Hitungan lewat rujukan `{{…}}` dari berkas;
  harga dan jam hanya lewat kutipan `{{kutip:…}}` dari berkas.
- Setiap paragraf faktual menyebut nomor berkasnya (`[[klaim:S5]]`), jadi hanya
  boleh memakai rujukan dan kutipan dari berkas itu.
- Yang hanya diketahui klinik (harga sebenarnya, jam yang benar) dikatakan
  terus terang.

Uji: `scripts/clinic-replay/contoh-emas-berkas.spec.ts` (dilewati bila ekspor
tidak ada) menjalankan naskah di bawah melewati pemeriksa naskah (L3), `periksa`
di tahap L5 dan rakit, dan pembaca sintetis (L5) yang mempertahankan kedua saran
dengan petikan dari sasarannya. Tidak ada kalimat yang boleh ditahan.

<!-- naskah -->

## 1. Jawaban singkat

Ada dua pekerjaan yang kami dahulukan. Pertama, tulis harga behel di halaman pasang behel. Kedua, samakan jam buka di situs dan di profil Google. [[klaim:S5,S6]]

## 6. Bagaimana meningkatkan posisi klinik Anda di mata AI

### Hal 1. Tulis harga "mulai dari" tiap jenis behel di halaman pasang behel

_Dikerjakan admin situs, dengan daftar harga dari klinik._

Ini kami dahulukan karena satu perubahan menyentuh beberapa pertanyaan pasien sekaligus, dan sekarang semuanya dijawab dengan angka dari pihak lain.

Saat pasien bertanya “harga behel di Nirmala Dental Depok”, ChatGPT merujuk situs Anda di {{chatgpt.N2.situs:nirmaladental.com}} jawaban. Dari halaman behel, yang bisa diambilnya hanya daftar jenis behel, karena halaman itu menulis {{kutip:H-2:"Cek Harga Pasang Behel"}} tanpa angka. Ringkasan AI Google lalu mengisi kekosongan itu sendiri: {{kutip:G-N2-2:"Biaya pemasangan kawat gigi (behel) di Nirmala Dental Clinic Depok mulai dari Rp12.000.000 ."}} Angka yang sama muncul di {{google.N2.harga:12000000}} ringkasan untuk pertanyaan itu. [[klaim:S5]]

Untuk pertanyaan yang tidak menyebut nama klinik, tempat itu diisi pesaing. Pada “klinik gigi behel bisa dicicil di Depok”, ChatGPT menyebut ODAC Family di {{chatgpt.A2.merek:ODAC Family}} jawaban, sedangkan klinik Anda di {{chatgpt.A2.sendiri}} jawaban. Pada “klinik gigi Depok yang ada promo behel”, Natura Dental Center disebut di {{chatgpt.L1.merek:Natura Dental Center}} jawaban. ChatGPT sendiri menyebut alasannya: {{kutip:C-L1-3:"Rekomendasi awalku: bandingkan Natura dan Klinik Suhada terlebih dahulu karena keduanya mencantumkan harga promo pemasangan behel secara terbuka."}} [[klaim:S5]]

**Yang dikerjakan.** Di bawah daftar jenis behel yang sudah ada, seperti {{kutip:H-2:"Behel Metal (Conventional)"}} dan {{kutip:H-2:"Behel Keramik / Transparan"}}, tulis satu baris harga untuk tiap jenis, sebagai teks, bukan gambar. Kisaran sudah cukup. ODAC pun hanya menulis kisaran: {{kutip:H-12:"Rp 5.000.000 – Rp 13.000.000"}}. Harga sebenarnya hanya diketahui klinik, jadi angkanya kami serahkan kepada Anda. [[klaim:S5]]

**Cara memeriksa.** Beberapa minggu sesudah halaman diperbarui, ajukan lagi “harga behel di Nirmala Dental Depok” ke ChatGPT dan Google. Angka di jawaban seharusnya sama dengan angka di halaman Anda.

### Hal 2. Samakan jam buka di situs dan di profil Google

_Dikerjakan pemilik atau admin. Pekerjaannya singkat._

Situs Anda menulis {{kutip:H-3:"Senin - Jumat 08:00 - 21:00"}}, sedangkan profil Google menulis {{kutip:P-1:"Senin 09.00–20.00"}}. Ringkasan AI Google memakai keduanya sekaligus: {{kutip:G-N3-1:"Nirmala Dental Clinic di Depok buka hari Sabtu pukul 08.00–18.00 WIB (dan Senin–Jumat pukul 09.00–20.00 WIB menurut profil jam buka, atau 08.00–21.00 WIB menurut postingan terbaru klinik per 4 Desember 2026) ."}} [[klaim:S6]]

Saat pasien bertanya “jam buka Nirmala Dental Depok”, ChatGPT menulis jam tutup versi situs di {{chatgpt.N3.frasa:21.00}} jawaban dan versi profil di {{chatgpt.N3.frasa:20.00}} jawaban. Pasien bisa menerima dua jam berbeda untuk klinik yang sama. [[klaim:S6]]

Untuk “klinik gigi buka malam di Depok”, ChatGPT menyebut FDC Dental Clinic di {{chatgpt.T3.merek:FDC Dental Clinic}} jawaban, sedangkan klinik Anda di {{chatgpt.T3.sendiri}} jawaban. [[klaim:S6]]

**Yang dikerjakan.** Putuskan dulu jam yang benar. Kami tidak tahu mana yang berlaku; itu hanya Anda yang tahu. Lalu tulis jam yang sama di profil Google dan di halaman situs.

**Cara memeriksa.** Sesudah keduanya sama, ajukan lagi “jam buka Nirmala Dental Depok”. Jawaban seharusnya hanya memuat satu versi jam.

<!-- /naskah -->
