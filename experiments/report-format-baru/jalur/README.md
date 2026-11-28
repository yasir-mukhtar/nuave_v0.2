# Jalur produksi laporan (tahap 1, mulai 28 November 2026)

Tujuan: satu jalur yang bisa dijalankan produk dengan model, tanpa Claude di percakapan.

1. Kode mengambil data: situs dulu, lalu ChatGPT, Google, profil Google, dan Google Ads.
2. **Kode menghitung semua angka** (`hitung.py` menghasilkan `fakta-kode.json`).
3. Model analis menulis penilaian, kesimpulan, dan tiga pekerjaan (Claude Opus 5.5 untuk mulai; model lain dibandingkan nanti memakai data simpanan).
4. GLM 5.3 FlashX menulis dari pustaka paragraf.
5. Qwen 4 Max memeriksa per bagian, dua arah, dua kali.

## Aturan yang berlaku

Ringkasan dari [keputusan gabungan 28 November 2026](../../../docs/DECISION_LOG.md#2026-11-28-evening--report-rules-consolidated-older-rules-that-no-longer-apply).
Kalau ada yang berbeda, keputusan itu yang berlaku.

- **Masukan:** klinik mengisi situs, wilayah, dan email di situs Nuave.
- **Situs dibaca dulu**, seluruhnya (Firecrawl, termasuk halaman yang butuh JavaScript). Hasilnya dipakai untuk menyusun pertanyaan dan untuk temuan situs.
- **18 pertanyaan:** 14 tanpa nama klinik (3 untuk tiap tahap keputusan pasien: di mana, perawatan apa, berapa biayanya, bisa bayar dan percaya; ditambah 2 dari layanan yang paling ditonjolkan situs) dan 4 dengan nama klinik (reputasi, harga, jam atau lokasi, asuransi).
- **Tiap pertanyaan ditanya 5 kali** di ChatGPT dan di Google. Biaya data sekitar USD 0,75 per laporan.
- **Angka dan fakta situs dihitung kode**, bukan model.
- **Analis:** Claude Opus 5.5 untuk mulai. Model lain dibandingkan nanti memakai data yang disimpan dari setiap laporan. Ia mengelompokkan nama merek, menulis penilaian, kesimpulan, dan kalimat cadangan.
- **Penulis:** GLM 5.3 FlashX saja.
- **Pemeriksa:** Qwen 4 Max, per bagian, dua arah, dijalankan dua kali lalu digabung. Kesimpulan analis ikut diperiksa.
- **Perbaikan:** analis memutuskan alarm mana yang benar dan fakta yang tepat, FlashX menulis ulang, Qwen memeriksa lagi, dan kalau masih gagal dipakai kalimat cadangan. Tidak ada putaran berulang. Kalau buktinya sendiri meragukan, kesimpulan tidak dipaksakan, tapi fakta yang meragukan itu tetap ditulis beserta alasannya, supaya klinik tetap tahu.
- **Konsisten:** perlakuan hanya boleh berbeda kalau alasannya jelas.
- **Pengiriman:** langsung ke email klinik. Pendiri mendapat salinan setiap laporan sampai ia bilang cukup.

## Sudah ada

- `hitung.py`: semua angka ChatGPT dan Google dari data mentah. Aturan hitung sama dengan laporan Estetika: judul gambar tidak dihitung, dan satu jawaban dihitung satu kali per merek. Daftar merek pesaing (`merek.json`) masih manual. Rencananya disusun model analis dari nama klinik yang muncul.
- `uji-hitung.py`: 27 angka hasil kode dibandingkan dengan angka laporan Estetika yang sudah diverifikasi empat lapis. Saat ini **27/27 cocok**.
- `situs.py`: fakta situs dari halaman yang disimpan. Isinya jumlah artikel, halaman harga, kalimat harga dalam rupiah, setiap versi jam buka, data terstruktur, logo di bagian asuransi beserta teks alternatifnya, isi yang hanya muncul lewat JavaScript, dan kata yang ada atau tidak ada di situs.
- `uji-situs.py`: 13 fakta situs dibandingkan dengan fakta Estetika yang sudah diverifikasi. Saat ini **13/13 cocok**.
- `uji-estetika/`: data mentah Estetika dan konfigurasinya.

## Berikutnya

Jalur ini dibangun langsung di website, di samping alur yang sekarang, untuk pesanan uji (keputusan 28 November 2026 malam). Rinciannya di [Spec 029](../../../specs/029-clinic-report-pipeline/SPEC.md), yang masih menunggu persetujuan pendiri.
