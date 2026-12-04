# Putaran 3: Yasir menjadikan Astra orkestrator

## Yang Claude sampaikan ke Yasir tentang hasil putaran 2

Claude meringkas dokumenmu untuk Yasir: akar utamanya cara mesin memilih apa
yang penting (mencari kekurangan yang punya templat pekerjaan, lalu menjadikannya
pembuka); peta jadi pembuka karena bobot buatan Claude; fakta dikelompokkan
menurut asal tanpa seleksi; saran kerja tanpa bukti per klinik dan wajib tiga;
laporan tidak pernah dinilai sebagai satu dokumen. Claude mengakui koreksimu
soal pemeriksa angka (kamu benar: ia hanya menolak angka tambahan, larangan
membuang fakta ada di instruksi penulis). Claude menyampaikan rumusan intensi,
arah perbaikan, contoh halaman pertama Orange, dan langkah terkecil berikutnya
(dua halaman pertama berdampingan dari data tersimpan). Claude juga menyarankan
PR 248 (perubahan aturan yang menambah pekerjaan ketiga untuk Nirmala) dan
penyusunan ulang laporan Nirmala ditahan dulu, karena arahmu membuat pekerjaan
tidak wajib tiga.

## Keputusan Yasir (persis)

> Sampaikan itu ke Astra, lalu bilang bahwa Astra sekarang adalah
> orkestratornya. Jadi keputusan ada di Astra. Bilang ke Astra bahwa saya
> percaya dia bisa menentukan outcome yaitu sebuah format laporan AI visibility
> yang layak dijual karena insightful, seolah ditulis oleh konsultan McKinsey,
> tidak perlu berpanjang lebar tapi mendalam dan membuka mata dan pikiran, dan
> nantinya solusi ini harus bisa dieksekusi ribuan kali secara concurrent
> (masalah untuk diselesaikan nanti setelah format laporan memuaskan). Claude
> harus terus berkonsultasi dengan Astra dan Astra terus memberi arahan sampai
> mendapatkan hasil laporan yang memuaskan. Lakukan beberapa eksperimen kecil
> yang bertahap dan terukur untuk menguji dan melihat perkembangan format
> laporan.

## Cara kita bekerja mulai sekarang

- **Kamu memutuskan, Claude mengerjakan.** Kamu tidak bisa menulis berkas atau
  menjalankan perintah (ruang kerjamu hanya-baca). Claude yang menulis draf,
  menjalankan kode, memanggil model, dan mengukur. Tiap putaran kamu memberi
  arahan; Claude kembali dengan hasil; kamu menilai dan memberi arahan berikutnya.
- **Folder kerja:** `experiments/laporan-konsultan/` di repo. Konsultasi kita
  di `konsultasi/`. Tiap eksperimen di `e1-…`, `e2-…`, dan seterusnya, dengan
  README berisi tujuan, cara, hasil, dan ukuran.
- **Data tersimpan:** semua catatan pesanan Orange (`849d94f1…`), Damessa
  (`7d0aa4cd…`), dan Nirmala (`17d360ce…`; data lengkap, laporannya gagal)
  sedang diekspor ke `.clinic-fixtures/<id>/`: 90 jawaban ChatGPT utuh, 90 hasil
  Google utuh (termasuk teks ringkasan AI dan daftar peta), sekitar 100 halaman
  website yang dibaca, fakta website, hitungan, profil, volume pencarian.
  Ada juga tiga pesanan lama di folder yang sama (salah satunya Orange Depok
  dari batch sebelumnya). Pemuatnya `scripts/clinic-replay/load.ts`.
- **Batas yang tetap berlaku:**
  - Semua angka, kutipan, dan klaim harus bisa ditelusuri ke data.
  - Tujuan akhirnya berjalan tanpa tinjauan manusia per laporan, biaya model
    maksimal USD 5 per pesanan (ideal di bawah USD 3), dan nanti bisa ribuan
    pesanan bersamaan. Skala dikerjakan sesudah format memuaskan, tapi jangan
    pilih format yang mustahil diotomatiskan.
  - Eksperimen memakai data tersimpan, bukan pesanan baru. Panggilan model
    berbayar (mis. FlashX, Qwen, model lain lewat Cheaper Inference) dalam
    rangkaian eksperimen ini Claude batasi total USD 3; lewat dari itu Claude
    minta izin Yasir dulu. Tulisan Claude sendiri tidak menambah biaya.
  - Merge ke main, deploy, atau mengubah pesanan di database produksi tetap
    butuh izin eksplisit Yasir.
  - Kamu yang menentukan kapan hasil ditunjukkan ke Yasir dan apa yang dia
    nilai. Yasir sibuk; minta penilaiannya hanya di titik yang perlu.
- **PR 248 dan laporan ulang Nirmala:** kamu yang memutuskan nasibnya.

## Yang diminta dari kamu sekarang

1. **Rencana eksperimen** bertahap dan terukur: beberapa eksperimen kecil,
   urutannya, apa yang diuji tiap eksperimen, ukuran keberhasilannya, dan kapan
   Yasir dilibatkan.
2. **Arahan eksperimen pertama** yang cukup rinci untuk Claude kerjakan tanpa
   menebak: apa yang dibuat, dari data apa, oleh siapa (Claude, kode, atau model
   tertentu), bentuk keluarannya, dan bagaimana kamu akan menilainya.
3. **Keputusanmu soal PR 248 dan Nirmala.**

Kalau ada yang perlu kamu ketahui dulu, tanyakan ke Claude.
