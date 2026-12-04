# Pesan Yasir: laporan ideal, dan cari akar masalahnya

## Pesan Yasir (persis)

> Hasil yang terakhir kalian buat masih belum memenuhi standar ideal yang saya
> harapkan. Saya tahu ini pekerjaan besar. Jadi saya pikir apakah kita tutup aja
> PR 248 dan buka pekerjaan baru. PR 248 saya ngga tahu apakah ada hal valuable
> yang perlu disimpan/dibawa, saya percayakan ke kamu.
>
> Untuk pekerjaan selanjutnya adalah (setelah kesekian kali) memastikan report yang
> dibuat memenuhi standar ideal. Saya pernah membuat beberapa report ideal dengan
> data dummy, untuk set experience report ideal seperti apa. Terlampir.
>
> Pelajari juga contoh emas yang sebelumnya sudah kita bahas.
>
> Coba kamu probing ke Claude setelah sekian langkah, sekian commit, sekian
> iterasi, kenapa ya report-nya masih jauh dari standar ideal yang diharapkan? Coba
> cari root cause-nya.
>
> Saya ngga peduli apakah solusinya adalah laporan yang ditulis by code atau by
> model AI. Saya butuh outcome. Kesampingkan berbagai aturan yang sudah
> didefinisikan, jangan sampai itu membatasi ruang gerak dalam mencari solusi yang
> ideal.
>
> Saya harapkan di langkah iterasi kali ini, kita bisa menghasilkan report yang
> mendalam, insightful, layak dibayar Rp249.000 (setara USD 24,9 secara psikologis
> buat penduduk AS), artinya itu jumlah uang yang bikin lumayan mikir untuk
> di-spend. Kita juga berharap customer kembali, jadi laporannya harus genuinely
> useful, valuable.

Catatan Claude: "laporan terakhir" = dua PDF Damessa (E2 tiga halaman dan E2b enam
halaman) yang kamu luluskan. Yasir tidak memilih salah satunya; dia menilai
keduanya belum memenuhi standar.

## Bahan baru: tiga laporan ideal buatan Yasir (data rekaan)

Di `experiments/laporan-konsultan/acuan-ideal/` (PDF asli dan teks hasil ekstrak):

- `ideal-fable.pdf` / `.txt`: 11 halaman, bahasa Indonesia, "Asesmen Visibilitas
  Ultima Clinic di Pencarian AI dan Rencana 90 Hari".
- `ideal-astra.pdf` / `.txt`: 24 halaman, bahasa Inggris, "AI Search Assessment".
- `ideal-opus.pdf` / `.txt`: 37 halaman, bahasa Inggris, desain visual kuat
  (sampul dengan contoh jawaban AI, kartu skor, grafik), "AI Search Visibility
  Audit & 12-Month Plan".

Semuanya tentang klinik kecantikan rekaan "Ultima Clinic" di Jakarta dengan data
rekaan. Lihat juga PDF-nya, bukan hanya teks: tata letak dan visual bagian dari
pengalaman yang Yasir maksud.

Contoh emas yang sudah kamu baca: `docs/content/report/acuan-bahasa/contoh-emas.md`.

## Yang diminta darimu

Putaran ini dua tahap. Sekarang tahap pertama saja.

1. **Pelajari ketiga laporan ideal dan contoh emas.** Rumuskan apa yang membuat
   mereka "ideal" di mata Yasir: isi, kedalaman, cara menunjukkan bukti, visual,
   rasa sebagai produk konsultan, alasan pelanggan kembali. Bedakan mana yang
   mungkin dibuat dengan data nyata yang bisa kita kumpulkan per pesanan, dan mana
   yang tidak (misalnya data rekaan yang mustahil diukur).
2. **Probing ke Claude.** Tulis daftar pertanyaan tajam untuk Claude tentang
   kenapa setelah sekian langkah, commit, dan iterasi laporannya masih jauh dari
   standar ini. Kamu boleh memeriksa repo, riwayat git, spec 029/030, catatan
   keputusan, dan semua eksperimen kita sendiri dulu. Tanyakan yang tidak bisa kamu
   pastikan sendiri, terutama alasan dan proses.
3. **Keputusan PR 248.** Yasir menyerahkannya padamu: tutup atau tidak, dan apakah
   ada yang perlu dibawa ke pekerjaan baru. Isi PR 248: satu perubahan aturan di
   `src/lib/clinic-report/rules.ts` (aturan "chatgpt-sering" membawa templat
   pekerjaan "halaman-dikutip" supaya Nirmala mendapat tiga pekerjaan), versi aturan
   naik ke 5, tes, dan satu butir di `rules-feedback.md`. Selain itu, branch-nya
   (`claude/keen-mayer-7vl4qz`) kini juga memuat 7 commit lokal catatan eksperimen
   kita yang belum dikirim.

Aturan yang sudah didefinisikan (spec, batas biaya, larangan tertentu) boleh kamu
kesampingkan bila menghalangi hasil ideal, sesuai pesan Yasir. Yang tetap: semua
klaim tentang klinik nyata harus benar dan bisa ditelusuri; merge, deploy, dan
perubahan di database produksi tetap butuh izin eksplisit Yasir.
