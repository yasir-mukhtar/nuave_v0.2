---
name: laporan-klinik
description: Menyusun, menulis, menyunting, atau memeriksa laporan AI visibility Nuave untuk klinik (laporan berbayar Rp249.000 berbahasa Indonesia), termasuk lembar temuan untuk penulis, laporan utuh, dan pemindaian akhir sebelum dikirim. Pakai setiap kali mengerjakan laporan klinik atau instruksi penulis laporan. Bukan untuk teks antarmuka (pakai bahasa-indonesia-luwes).
---

# Laporan klinik Nuave

Skill ini menjaga supaya setiap laporan klinik terasa seperti laporan konsultan
yang layak dibayar: mengalir, berkonteks, yakin tanpa menjamin, dan tersusun
seperti piramida. Standarnya adalah
[`contoh-emas.md`](../../../docs/content/report/acuan-bahasa/contoh-emas.md),
ditambah aturan dari komentar pendiri.

## Berkas

- [`aturan-tulis.md`](./aturan-tulis.md). Semua aturan menulis. Berkas ini
  dikirim apa adanya kepada model penulis, jadi aturan baru ditulis di sini,
  bukan di tempat lain.
- [`references/komentar-yasir.md`](./references/komentar-yasir.md). Komentar
  pendiri apa adanya, teks yang dikomentari, dan aturan yang lahir darinya.
  Baca saat ragu bagaimana sebuah aturan diterapkan.

## Cara memakai

**Sebagai penyelidik (menyusun lembar temuan).** Tulis lembar temuan dengan
aturan yang sama: kata dari tabel kata, format "x dari y", konteks di setiap
kalimat. Penulis cenderung menyalin kalimat lembar temuan, jadi kalimat yang
buruk di lembar akan muncul di laporan.

**Sebagai penulis atau penyunting.** Ikuti `aturan-tulis.md` dari atas sampai
bawah, lalu jalankan pemindaian akhir di bagian 12 pada seluruh laporan.

**Saat menerima komentar baru dari pendiri.**

1. Catat komentar apa adanya di `references/komentar-yasir.md`, bersama teks
   yang dikomentari.
2. Tarik pelajaran umumnya. Tanyakan kebiasaan menulis apa yang melahirkan
   kalimat itu, lalu tulis aturan untuk kebiasaan itu, bukan hanya untuk
   kalimatnya.
3. Tambahkan atau ubah aturan di `aturan-tulis.md`, dengan contoh sebelum dan
   sesudah bila membantu.
4. Pindai ulang seluruh laporan untuk kasus serupa yang tidak dikomentari.

## Pemeriksaan yang dikerjakan kode

Model penulis tidak dipercaya untuk angka. Sesudah laporan ditulis:

- setiap angka di laporan harus ada di lembar temuan;
- setiap kutipan bertanda petik harus ada di lembar temuan;
- kata dari kolom "Jangan" di tabel kata tidak boleh muncul.

Pemeriksaan isi (apakah bukti mendukung kesimpulan, apakah pola ditulis
sebagai sebab) tetap dibaca oleh penyunting.
