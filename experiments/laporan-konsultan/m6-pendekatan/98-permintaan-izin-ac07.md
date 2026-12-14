# Permintaan izin uji berbayar AC-07 (Spec 032)

7 Desember 2026 (UTC 6 Desember malam). Ditulis sebelum pesanan AC-07 dibuat.

## Angka awal undian (seed)

**886064650** — dibuat acak oleh Opus pada saat dokumen ini ditulis, belum dipakai untuk apa pun.
Seed 20261206 tidak dipakai lagi karena hasil undiannya sudah terlihat di putar ulang.
Sesudah izin, seed ini dicatat dengan `npm run clinic:ac07-seed -- 886064650` sebelum pesanan dibuat.

## Apa yang diuji

Satu pesanan uji `fakta` dari data Nirmala tersimpan (NV-P93ZQN), lewat formulir uji di website,
dengan model sungguhan: Opus untuk lembar temuan (L1) dan pembaca (L5), GLM untuk naskah (L3).
Nol panggilan DataForSEO/Firecrawl (data tersimpan dipakai ulang). Laporan berhenti di kartu
tinjauan Yasir; tidak ada yang terkirim tanpa Kirim dari Yasir, dan penerimanya email uji Yasir.

## Biaya

| | USD |
|---|---|
| Perkiraan bila semua lancar | ±3,3–3,5 |
| Gerbang anggaran (kasus terburuk yang dihitung, termasuk merek) | 9,35 |
| Batas pesanan uji | 10 |

Kode menolak setiap panggilan yang akan melewati USD 10 sebelum dikirim. Bila batas tercapai,
pesanan menunggu Yasir; menekan Lanjutkan menaikkan batas sekali ke USD 20.

## Lulus bila (AC-07)

1. ≥95% rujukan dikenal pada jawaban PERTAMA tiap bagian L1 (`npm run clinic:ac07-measure`).
2. Setiap panggilan model selesai ≤192 detik (80% dari batas panggilan 240 detik).
3. 20 fakta acak (seed di atas, 12 dari kalimat + 8 dari sel tabel laporan) dicocokkan pembaca
   independen ke data mentah: nol selisih.
4. Saran utama layak menurut pembaca kedua (dasar saran ditelusuri sampai bukti).
5. Cetak bukti PDF berhasil dan PDF terbuka dengan Lampiran A dan B sebelum Kirim tersedia.

## Yang perlu Yasir putuskan atau ketahui

1. **Menyalakan `NUAVE_FAKTA_AC07=on` di Worker produksi**, sebagai secret Worker (langsung berlaku,
   tanpa deploy), lalu dimatikan lagi sesudah AC-07. Bisa oleh Yasir di dasbor Cloudflare, atau oleh
   Opus lewat `wrangler secret put` dengan izin.
2. **Cetak bukti PDF pertama kali diuji oleh AC-07 sendiri** (pratinjau PR tidak punya kode uji dan
   runner). Fable menilai aman: cetak terjadi sesudah semua panggilan model tersimpan; gagal →
   Kirim tertahan, bisa cetak ulang. Ini menyimpang dari arahan Astra E5 butir 3.
3. **Naskah L3 bisa terpotong pada 10.000 token** (biaya < 1 sen; lembar L1 tetap tersimpan).
4. **Batas yang diketahui** (dicatat Fable): kalimat karangan tanpa angka hanya ditandai di kartu;
   "separuh/mayoritas jawaban" belum dikenali sebagai hitungan; tanda "kata baru" ramai.
5. **AC-08 (pesanan baru dari nol) belum**: biaya data ±USD 1,5 + gerbang 9,35 melewati USD 10;
   diputuskan sesudah AC-07.
