# Permintaan untuk Fable (belum dijalankan)

Agen pemeta tidak punya alat Agent di sesinya, jadi Fable belum dipanggil. Sesi
utama: jalankan alat Agent dengan `model: "fable"` dan isi prompt di bawah apa
adanya, lalu simpan jawabannya ke
`experiments/laporan-konsultan/m4/40-fable.md`. Kalau jawaban Fable berbeda
penting dari `40-astra.md` atau `40-kesimpulan.md`, satu putaran tanya-jawab
lagi boleh, lalu perbarui `40-kesimpulan.md` bagian "Sepakat dan tidak".

Prompt yang sama dikirim ke Astra (jawabannya di `40-astra.md`); Fable diminta
TIDAK membaca `40-astra.md` dan `40-kesimpulan.md` dulu, supaya tinjauannya
independen.

---

Permintaan tinjauan independen: peta perjalanan dan risiko laporan klinik E5 Nuave (5 Desember 2026).

Repo ada di /home/user/nuave_v0.2 (cabang saat ini, commit 572d986 ditambah satu berkas baru yang belum di-commit). JANGAN mengubah berkas apa pun, jangan commit, jangan memanggil layanan berbayar, jangan menyentuh basis data. Hanya baca.

## Intensi Yasir (pendiri Nuave), kata-katanya sendiri
"Saya jengah karena berkali-kali percobaan memunculkan masalah yang unpredictable. Saya ingin kita bisa mengantisipasi di mana potensi masalah terjadi, lalu menyiapkan solusi yang paling efektif dan durable. Saya juga terbuka jika kita harus reframe solusi agar masalah tsb tidak muncul in the first place. [...] Outcome yang saya harapkan adalah kita punya pemetaan yang jelas dan akurat gimana proses audit dimulai dan berjalan hingga diterima pengguna, lalu di mana saja ada risiko, seberapa besar risikonya, seberapa reliable dan durable solusi saat ini, apa langkah lanjutan untuk menguatkan solusi saat ini atau membuat pendekatan yang solusinya lebih reliable dan durable. Tangkap intensi saya, jangan hanya terjebak pada framing saya."

Tafsiran kami: Yasir ingin berhenti dikejutkan. Setiap uji berbayar gagal di tempat tak terduga, dan setiap perbaikan menambah mekanisme baru yang bisa gagal lagi. Pertanyaan sebenarnya: (1) apakah pendekatan sekarang (rantai panjang langkah model berbayar, satu langkah per menit, penjaga berlapis yang menahan laporan) bisa diandalkan menghasilkan laporan standar emas secara konsisten dengan biaya <= USD 5 per pesanan; (2) kalau tidak, bagian mana yang perlu dirancang ulang supaya kelas masalahnya hilang; (3) uji murah apa yang memunculkan masalah sebelum uji berbayar. Juga: apakah cara kerja tim (uji langsung di produksi, perbaikan per insiden) bagian dari masalah. Tafsiran ini boleh dibantah.

## Yang perlu dibaca
1. Peta yang akan ditinjau: experiments/laporan-konsultan/m4/40-peta-risiko.md (ditulis agen Opus; bahasa Indonesia).
2. Brief: experiments/laporan-konsultan/m4/39-brief-peta-risiko.md.
3. Riwayat uji: experiments/laporan-konsultan/m3-nirmala/README.md, m4/37-diskusi-lanjut-uji.md, m4/38-lanjutan-tertahan-l2.md; docs/DECISION_LOG.md (entri 28 Nov sampai 5 Des).
4. Spec: specs/031-clinic-report-e5-recipe/SPEC.md.
5. Kode (baca sendiri, jangan percaya peta): src/app/api/clinic-orders/route.ts, src/lib/orders/runner.ts (clinicStep, failOrder, stepPlan, readyEmailStep), src/lib/clinic-report/pipeline.ts, recipe-data.ts, recipe-evidence.ts, recipe-report.ts, providers.ts, call-table.ts, resume.ts, brands.ts, records.ts, facts.ts, slots.ts (Spec 030), src/lib/orders/mail.ts, src/app/r/ClinicReport.tsx, scripts/clinic-replay/.

## Yang kami minta
A. Akurasi dan kelengkapan peta: klaim mana yang salah atau dibesar-besarkan (sebut file:baris), risiko apa yang terlewat. Cek khususnya: hitungan biaya di Bagian B, klaim bahwa kode tidak memeriksa "x dari y" (R1), klaim R18 (pesanan lanjutan membawa paket bukti lama), dan klaim tidak ada PDF klinik (R16).
B. Untuk setiap risiko R1–R22 (dan yang Anda tambahkan): nilai KECIL (bisa diatasi dengan penjaga yang ada atau perbaikan kecil) atau BESAR (belum punya solusi yang andal; pendekatannya perlu dipikir ulang). Satu baris alasan per risiko. Tabel boleh.
C. Pendekatan alternatif yang membuat KELAS masalah hilang, bukan menambal satu per satu. Contoh arah yang bisa Anda setujui, bantah, atau ganti: (1) fakta lewat slot kode (katalog fakta Spec 030: model menulis {F12}/{E07:"..."}, kode mengisi angka dan kutipan) di lembar penyelidik; (2) pemeriksa model jadi penasihat/triase, bukan veto, dan selama 10 laporan pertama tanda dikirim ke Yasir bersama laporan, bukan menahan; (3) anggaran biaya per tahap yang diputuskan di awal tahap laporan, bukan penolakan per panggilan di ujung rantai; (4) memindahkan panggilan panjang ke mekanisme yang tidak dibatasi 270 detik; (5) memutar ulang pesanan tersimpan (rekaman jawaban model + simulasi gangguan) sebagai gerbang sebelum uji berbayar. Nilai mana yang paling bernilai per usaha, dan apa risikonya (misalnya: apakah slot membuat tulisan kaku, mengapa Spec 030 ditinggalkan).
D. Jawab langsung: apakah pendekatan sekarang bisa mencapai "standar emas, konsisten, <= USD 5" tanpa dirancang ulang? Kalau tidak, apa satu perubahan paling penting?
E. Tiga uji murah paling bernilai sebelum uji berbayar berikutnya, sekonkret mungkin (apa yang dijalankan, apa yang dibuktikan, biaya).

Tulis jawaban dalam bahasa Indonesia sederhana (pembacanya pendiri non-teknis, tetapi sebut file:baris untuk klaim teknis). Tegas, bukan survei. Pisahkan yang Anda verifikasi di kode dari dugaan. Maksimal sekitar 1.500 kata.

Catatan tambahan untuk Fable: jangan baca 40-astra.md, 40-kesimpulan.md, atau 40-fable-prompt.md sebelum jawaban Anda selesai, supaya tinjauan Anda independen. Kembalikan jawaban sebagai teks; sesi utama yang menyimpannya.
