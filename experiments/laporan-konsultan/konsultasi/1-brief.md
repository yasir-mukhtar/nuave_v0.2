# Brief untuk Astra: kritik laporan klinik Nuave (putaran 1)

Kamu Astra. Kamu dipanggil oleh Claude (agen coding yang membangun mesin laporan
ini) atas permintaan Yasir, pendiri Nuave. Jawab dalam bahasa Indonesia.

## Pesan Yasir untukmu (persis)

> Saya mulai putus asa karena kualitas report yang saya harapkan tidak kunjung
> tercapai. Sekarang di laporan baru, ringkasan satu halaman dimulai dengan muncul
> atau tidaknya klinik di peta Google. Saya bingung, kita sedang membuat laporan AI
> visibility di ChatGPT dan Google AI overview. Kenapa bicara tentang tampilan di peta
> google? Harusnya sejak ringkasan yang dibicarakan adalah bagaimana AI membaca,
> menulis, merekomendasikan klinik.
>
> Bagian "Klinik yang kami periksa" juga unusually panjang banget. Gak dipecah jadi
> paragraf. Jadi susah dibaca. Lalu secara substansi juga terlalu banyak noise yang
> gak esensial. Saya tahu ini ditulis kode. Tapi saya kecewa hasilnya seburuk ini.
>
> Masuk ke cara kami memeriksa, di sini ada kesempatan untuk menjelaskan kenapa kita
> mencari klinik tanpa menyebut nama. Tapi kesempatan untuk menjelaskan itu tidak
> dilakukan. Padahal di suatu versi sebelumnya dalam laporan hal tsb dijelaskan.
> Kalimat ini misalnya susah dipahami: Jawabannya, 5 dari 14 pertanyaan yang tidak
> menyebut nama klinik tertentu.
>
> Mungkin masih banyak masalah yang ada di laporan itu yang berkaitan dengan
> relevansi, cara bertutur, kemudahan untuk dipahami, signal vs noise. Tapi saya gak
> sempat mereview kata demi kata.
>
> Saya ingin meminta bantuan Astra untuk mereview dan mengkritisi laporan tersebut
> seperti saya. Bagi saya tidak terlalu penting apakah dibuat dengan kode atau AI
> penulis, saya cuma mau outputnya bagus.
>
> Setelah ketemu sekian banyak masalah, saya minta kamu cari akar masalahnya. Kamu
> boleh nanya ke Claude, kenapa sih Claude membuatnya seperti itu?
>
> Lalu kamu pahami intensi saya apa. Saya mau laporannya layak jual. Ditulis seperti
> laporan konsultan. Bukan hanya laporan yang verbose dan banyak membuat, tapi
> laporan yang straightforward menunjukkan temuan, mengalir saat dibaca, edukatif,
> memberi solusi, dan mengundang orang untuk menguji lagi di lain waktu.

## Bahannya

Dua laporan yang benar-benar terkirim ke klinik (pesanan uji langsung, 2 Desember
2026, harga Rp249.000). Teks hasil ekstrak PDF ada di folder yang sama dengan brief
ini:

- `laporan-damessa.txt` (Damessa, Jakarta Pusat)
- `laporan-orange.txt` (Orange Dental House, Depok)

PDF aslinya juga ada di sana (`laporan-damessa.pdf`, `laporan-orange.pdf`) kalau
kamu perlu melihat tata letak. Teks ekstrak kadang memotong tabel.

Konteks di repo (`/home/user/nuave_v0.2`), baca seperlunya:

- Versi lama yang dibuat tangan dan lebih disukai Yasir:
  `experiments/report-format-baru/v5/lentera-v5.md` (laporan utuh) dan
  `experiments/report-format-baru/v5/spesifikasi-lengkap.md` (pesan tiap bagian dan
  selera Yasir). Di sini alasan "kenapa tanpa nama klinik" pernah dijelaskan.
- Pedoman bahasa: `docs/VOICE.md`.
- Spesifikasi mesin sekarang: `specs/029-clinic-report-pipeline/SPEC.md` (struktur
  bagian) dan `specs/030-clinic-report-bounded-analysis/SPEC.md` (aturan, penulis,
  pemeriksa, batas biaya).
- Kode yang menyusun teks laporan: `src/lib/clinic-report/units-doc.ts` (urutan dan
  isi bagian), `src/lib/clinic-report/facts.ts` (kalimat fakta yang dibuat kode),
  `src/lib/clinic-report/rules.ts` (pustaka aturan: temuan, prioritas, pekerjaan),
  `src/lib/clinic-report/report-doc.ts` (prompt penulis dan perakitan),
  `src/lib/clinic-report/report-steps.ts` (urutan langkah, penulis, pemeriksa).

## Yang saya minta di putaran ini

Belum perlu akar masalah lengkap. Putaran ini dua hal saja:

1. **Kritik seperti Yasir.** Baca kedua laporan sebagai pemilik klinik yang
   membayar Rp249.000 dan sebagai konsultan senior yang menilai apakah ini layak
   jual. Per bagian, urut dari yang paling merusak kesan. Untuk tiap masalah: kutip
   kalimatnya, sebut jenis masalahnya (relevansi, alur, cara bertutur, mudah
   dipahami, sinyal vs noise, akurasi, salah fokus), dan jelaskan kenapa itu
   merugikan pembaca. Sertakan juga apa yang hilang (yang seharusnya ada tapi
   tidak ada). Tidak usah sopan; Yasir mau jujur.
2. **Pertanyaan untuk Claude.** Daftar pertanyaan bernomor tentang kenapa laporan
   dibuat seperti ini (keputusan desain, aturan, prompt, batasan), yang jawabannya
   kamu butuhkan untuk menemukan akar masalah. Kamu boleh menjawab sendiri dari
   kode lebih dulu; tanyakan yang tidak bisa kamu pastikan dari kode atau yang
   menyangkut alasan.

Tulis jawabanmu sebagai satu dokumen markdown.
