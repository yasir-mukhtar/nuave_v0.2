# Tinjauan Fable, PR #254 (Spec 032 R-01, R-02, R-04, sebagian R-08)

**Putusan: FAIL.** Hitungan benar; tiga cek penahan masih bisa dilewati.
Dijalankan: tes unit 7/7 lulus, gerbang putar ulang 5/5 lulus (angka AC-01 dan AC-03 cocok), `npm run check` lulus. Semua contoh di bawah saya jalankan pada buku fakta Nirmala.

## Menahan (harus dibetulkan)

1. **Rujukan atau kutipan yang salah bentuk lolos tanpa tanda** (`fact-refs.ts:15-16`, `86-105`). Yang tidak cocok dengan pola `REF`/`QUOTE` dibiarkan apa adanya, `problems` kosong:
   `{{kutip:C-P12-3:"apa saja"}}`, `{{kutip:H-01:"teks halaman"}}`, `{{kutip:C-P2-1:"dia bilang "halo" selalu 3 dari 5"}}`, `{{chatgpt.P2.sendiri | x}}`, `{{chatgpt.P2.sendiri|X}}`. Kutipan tidak pernah dicek dan kurung kurawal tercetak di laporan.
   Betulkan: sesudah kedua penggantian, setiap `{{` atau `}}` yang tersisa menjadi masalah `unknown`; longgarkan `\s*` di sekitar `|`.
2. **Hitungan diketik masih lolos** (`fact-refs.ts:17-22`, `106-112`). Tidak tertangkap: "tujuh puluh jawaban", "empat belas pertanyaan", "sebelas kali", "lima belas dari 70", "3 dari\n5", "3  dari 5" (dua spasi), "**3** dari 5". Penyebut nyata di sini 14, 20, 30, 70, jadi kata di atas sepuluh justru yang paling mungkin ditulis.
   Betulkan: pakai `\s+` antarkata, buang `*` dan `_` sebelum cek, tambah belasan, puluhan, "sebelas", "seratus".
3. **Tanda kutip biasa membebaskan isinya dari cek** (`fact-refs.ts:44`, `109`). Spec hanya membebaskan kutipan yang lolos cek. `Klinik "selalu disebut di 4 dari 5 jawaban" menurut kami.` dan `Ia menulis "tidak pernah tutup dan 3 dari 5 pasien puas".` menghasilkan nol masalah.
   Betulkan: hanya `{{kutip:…}}` yang lolos yang dikecualikan; teks dalam tanda kutip biasa tetap dicek (atau kutipan tanpa nomor bukti ditahan). Tes baris 189 perlu memakai `{{kutip:…}}`.

## Perlu dibetulkan sebelum disambung ke langkah laporan (tidak menahan PR ini)

- **Fakta bernilai nol untuk merek dan situs tidak ada** (`fact-book.ts:203-206`). `{{chatgpt.T1.situs:nirmaladental.com}}` dan `{{chatgpt.N1.merek:FDC Dental Clinic}}` berstatus `unknown`, padahal "tidak pernah dikutip/disebut" butuh rujukan bernilai 0. Kalimat negatif yang benar akan dibuang. Usul: isi 0 dari y untuk setiap merek dan situs yang dikenal di tiap sel.
- **Daftar bentuk nama kosong mencocokkan semua jawaban** (`fact-book.ts:49-51`): `forms: []` memberi 70 dari 70. Tolak daftar kosong atau untaian kosong.
- **Kosakata R-04 belum lengkap**: peta Google, frasa, kartu dan label tautan per kelompok, "disebut pertama" per kelompok dan untuk Google, jumlah "tidak terambil". Pertanyaan yang semua jawabannya gagal tidak punya kunci sama sekali. `muncul` dan `pertanyaan_sendiri` tanpa nomor bukti.
- Kutipan kosong `{{kutip:C-P2-1:""}}` lolos; kutipan satu huruf juga. Beri panjang minimum.
- `{{chatgpt.P2.sendiri|x}} dari 70` lolos: penyebut diketik di belakang rujukan.
- Kutipan hanya mengenal bukti `C-`/`G-` berkode satu huruf satu angka; bukti halaman belum ada.

## Catatan kecil

- Tanda palsu yang akan muncul di AC-06: "tidak selalu disebut ({{…}} 3 dari 5)", "A selalu … dan B tidak pernah …" (disambung "dan"), "sikat gigi 2 kali sehari", "diajukan 5 kali", "dua kali lipat", "4,8 dari 10", "skor 5 dari 5".
- `hostOf('https://x.com "judul"')` memberi `x.com "judul"`: kunci berisi spasi dan tanda kutip, tidak bisa dirujuk. Tidak terjadi di kedua ekspor.
- Nama merek berisi `|`, `}`, `"`, atau ". " akan merusak rujukan atau pemecahan klausa. Tidak ada di data sekarang (536 kunci Nirmala semuanya bisa dirujuk).
- Tidak ada masalah regex global berstatus: panggilan berulang memberi hasil sama. Jawaban ganda dan `x > y` tidak ditemukan. Kata `\b…\.id` tanpa batas akhir tidak memakan teks biasa di kedua ekspor.
- Komentar `Fact.y` ("0 berarti tidak muncul") berlaku juga untuk total antara `jawaban`, yang sengaja tidak diterbitkan; baik ditulis di komentar.

## Putaran 2 (commit 06601f1)

**Putusan: PASS.** Tidak ada temuan menahan yang tersisa.
Dijalankan ulang: tes unit 11/11 lulus, gerbang putar ulang 5/5 lulus (angka AC-01 dan AC-03 tetap), ketiga skrip uji saya pada buku fakta Nirmala.

- Temuan 1 beres: `{{kutip:C-P12-3:…}}`, `{{kutip:H-01:…}}`, kutipan berisi tanda kutip di dalam, `{{kunci|X}}`, dan `{{` yang tersisa semuanya ditahan; `{{kunci | x}}` dan `{{ kunci }}` terisi benar.
- Temuan 2 beres: "lima belas dari 70", "dua puluh lima dari tujuh puluh", "tiga puluh jawaban", "sebelas kali", "3 dari\n5", dua spasi, `**3** dari 5`, dan `{{…|x}} dari 70` ditahan. `{{a|x}} dari {{a|y}}` dan "4,8 dari 5" tidak ditahan.
- Temuan 3 beres: tanda kutip biasa tidak lagi membebaskan apa pun; kutipan `{{kutip:…}}` yang lolos tetap dikecualikan, dan kata mutlak di luar kutipan itu tetap dicek.
- Fakta nol ada: `chatgpt.T1.situs:nirmaladental.com` dan `chatgpt.N1.merek:FDC Dental Clinic` bernilai 0 dari 5. Daftar bentuk nama kosong sekarang melempar galat. Kutipan di bawah 8 huruf ditahan.

Catatan kecil untuk PR penyambungan (tidak menahan):

- Kamus Nirmala naik dari 536 menjadi 2.336 kunci karena setiap situs mendapat kunci di setiap sel. Kamus ini dikirim ke penyelidik (R-05), jadi ukur biayanya atau kirim hanya kunci bernilai bukan nol ditambah aturan "merek/situs yang dikenal bernilai 0".
- Kurung tunggal `{chatgpt.P2.sendiri}` masih lolos tanpa tanda dan tercetak apa adanya.
- Keterangan sumber untuk nomor bukti selain `C-` selalu "Ringkasan AI Google" (contoh `H-01`); sekarang tertahan sebagai kutipan gagal, tetapi perlu dibetulkan saat bukti halaman masuk.
- Tanda palsu yang sudah dicatat di putaran 1 ("tidak selalu", "2 kali sehari", "diajukan 5 kali", "4,8 dari 10") masih ada; dibaca satu per satu di AC-06.
