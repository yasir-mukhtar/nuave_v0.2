# Tinjauan Fable atas Spec 032, putaran 1 (5 Desember 2026)

**Putusan: FAIL.** Arah dan isi spec sesuai keputusan Yasir (pendekatan `30-pendekatan.md`, arti "disebut", janji waktu di luar cakupan, uji berbayar lewat website, sepuluh pesanan di luar cakupan). Kedelapan kelas masalah brief ditangani atau sengaja dikeluarkan. Namun lima hal di bawah akan mengejutkan pembangun atau membuat kriteria tidak bisa diuji.

## Temuan yang menahan

1. **Email "gagal" masih bisa terkirim, dan tenggat tidak diatur.**
   - Spec menjanjikan mesin tidak pernah mengirim email gagal (`SPEC.md:92-93`, AC-05 `:284-286`). Tabel kegagalan justru menulis "aturan sekarang tetap; pesanan berhenti sebelum L1" (`:248`).
   - Aturan sekarang: setiap hasil `failed` dan setiap tenggat lewat memanggil `failOrder`, yang mengirim email gagal (`runner.ts:667-683`, `:994-996`, `:1103-1130`). Tenggat uji resep 4 jam (`resume.ts:16`) berlaku untuk status `running` dan `reporting` (`store.ts:150`). Pesanan yang menunggu Yasir "sampai besok" akan digagalkan.
   - Perbaikan: tulis status pesanan baru untuk antrean dan bengkel, nasib tenggat di paruh laporan dan di antrean, dan perilaku email untuk setiap kegagalan tahap data (`clinic_data_missing`, `order_limit`, `clinic_step_failed`, tenggat). `30-pendekatan.md:63` mengirim ">10% gagal" ke antrean Yasir; ikuti itu atau tulis alasan menyimpang.

2. **Antrean dan kartu tinjauan (R-09) belum bisa dibangun.**
   - Spec tidak menyebut alamat kartu, cara membatasinya hanya untuk Yasir (kode uji atau tautan rahasia), dan alamat email Yasir (`:195-207`). Kartu memuat laporan dan tombol Kirim, jadi ini juga soal privasi.
   - "Laporan dari bengkel dimasukkan sebagai versi baru" tidak punya cara: lewat apa, apakah cek R-08 berlaku untuk laporan tanpa rujukan, dan kapan Kirim terbuka. Tidak ada kriteria yang menguji Ke bengkel.
   - Perbaikan: tulis rute, cara masuk, dan alur bengkel beserta satu kriteria uji. Atau keluarkan "masuk ulang dari bengkel" dari cakupan dengan tegas.

3. **Anggaran R-10 bertentangan dengan AC-07 dan dengan dirinya sendiri.**
   - Batas USD 10 per rangkaian (`:211`). Rangkaian Nirmala sudah memakai USD 6,74 (`m4/41-kesimpulan-batch-nirmala.md:8-10`), jadi pesanan lanjutan mendapat sekitar USD 3,26 (`resume.ts:76-81`, `route.ts:137-141`). Gerbang R-10 meminta biaya nyata ditambah satu pengulangan per panggilan, kira-kira USD 5–6. AC-07 akan tertahan sebelum L1.
   - Batas USD 10 dan "tidak pernah dihentikan karena biaya, rem USD 15" (`:215-216`) tidak bisa sama-sama berlaku: hari ini batas pesanan melempar `order_limit` di setiap panggilan.
   - Perbaikan: tulis batas untuk pesanan R-13 (apakah belanja rangkaian lama dihitung), angka yang dipakai gerbang dan sumbernya, dan bahwa sesudah gerbang batas pesanan menjadi USD 15.

4. **AC-02 tidak bisa lulus seperti tertulis.**
   - AC-02 menuntut setiap kesalahan M5 dan M3 "menahan atau tidak bisa ditulis" (`:273-277`). Kesalahan M5 ketiga ("ChatGPT menjawab dari data peta") menurut `20-uji-gratis.md:141` tidak hilang oleh kode. M3 nomor 2 ("satu jawaban", padahal dua) dan nomor 3 (profil "tidak ditemukan") juga belum jelas ditangkap aturan R-05 atau R-08 yang mana.
   - "Empat tanda L2 NV-924VFT" tidak punya sumber yang bisa dibuka; `m4/41` mencatat satu tanda nyata untuk pesanan itu.
   - Perbaikan: buat daftar per kesalahan dengan aturan yang menangkapnya dan hasil yang diharapkan. Yang memang tugas pembaca atau Yasir ditulis sebagai dikecualikan.

5. **Kriteria gratis bergantung pada rekaman yang belum ada.**
   - R-12 dan AC-06 memakai "jawaban model yang direkam dari pesanan itu" (`:230-232`, `:287-288`). Belum ada rekaman L1 berujukan, penggolongan bentuk nama, L3, atau L5 untuk pesanan mana pun; `.clinic-fixtures/` hanya berisi panggilan resep lama. AC-06 tidak bisa diuji sebelum AC-07.
   - AC-01 butuh daftar bentuk nama, padahal R-03 membuatnya dengan panggilan model (`:118`).
   - Perbaikan: pindahkan AC-06 ke sesudah AC-07, atau sebut sumber rekamannya (misalnya `uji3/lembar-rujukan.md` sebagai berkas uji buatan tangan). Tulis bahwa AC-01 memakai daftar bentuk nama yang disimpan sebagai berkas uji.

## Catatan kecil (tidak menahan)

- "Hitungan diketik" (R-08, AC-07) perlu definisi yang bisa dicek: pola "N dari M", angka dengan kata, "9 jawaban", dan cara membedakannya dari rating.
- Kata mutlak pada kalimat tanpa rujukan sama sekali belum diatur.
- `30-pendekatan.md:70` menahan laporan bila kalimat yang dibuang menjadi dasar saran utama; spec hanya mencatatnya di kartu. Bisa diterima selama semua laporan dilepas Yasir, tetapi tulis bahwa ini disengaja.
- Aturan "data gagal diambil hanya kalimat baku di bagian batasan" (`30-pendekatan.md:99-100`) hilang dari spec.
- Tulis apakah alur baru menggantikan `recipe: "e5"` atau memakai tanda baru, dan bahwa pesanan klinik tanpa resep tidak berubah.
- R-13: `resumeSource` hanya menerima pesanan uji resep berstatus gagal dengan email yang sama (`resume.ts:47-58`). Tulis syarat yang berlaku. Ekspor Orange adalah pesanan Spec 030 berstatus terkirim, jadi hanya bisa dipakai untuk AC-01.
- R-11 menyebut "R-03 sampai R-08" sebagai paruh laporan, sedangkan buku fakta R-04 bergantung pada R-03; urutan beku, bentuk nama, lalu buku fakta sebaiknya ditulis.
