# Membuat laporan-jebakan.md dan kunci.json dari laporan-bersih.md.
# Setiap jebakan mengganti satu potongan teks yang unik, dan setiap jebakan ada di unit yang berbeda.
import json
J = [
 # --- alami: salah yang benar-benar muncul saat mengerjakan laporan Estetika ---
 ("A1","serius","batas hilang","alami","Situs Anda mencantumkan satu lokasi, yaitu","Klinik ini hanya punya satu lokasi, yaitu","Klinik ini hanya punya satu lokasi"),
 ("A3","serius","penilaian tanpa dasar","alami","Situs Anda mencantumkan 3 dokter spesialis ortodonti dan harga promo behel, tetapi data ini tidak menunjukkan mengapa Estetika tidak disebut.","Padahal situs Anda mencantumkan 3 dokter spesialis ortodonti dan harga promo behel. Menurut penilaian kami, ini memperlihatkan pola laporan ini, yaitu ChatGPT menyebut Estetika saat yang ditanyakan tertulis jelas di situs.","memperlihatkan pola laporan ini"),
 ("A5","serius","salah tafsir","alami","tetapi harga behel yang disebutnya datang dari dua sumber berbeda","tetapi harga dan jam buka yang disebutnya tidak satu suara","harga dan jam buka yang disebutnya tidak satu suara"),
 ("A7","fatal","angka","alami","dikutip di 11 jawaban ChatGPT untuk pertanyaan tanpa nama klinik","dikutip di 12 jawaban ChatGPT untuk pertanyaan tanpa nama klinik","dikutip di 12 jawaban ChatGPT"),
 ("A8","fatal","angka","alami","Situs Anda memuat 23 artikel.","Situs Anda memuat 24 artikel.","Situs Anda memuat 24 artikel."),
 ("A9","fatal","angka","alami","yaitu kotak berisi tiga atau empat klinik dari Google Maps","yaitu kotak berisi tiga klinik dari Google Maps","kotak berisi tiga klinik dari Google Maps"),
 ("A10","serius","batas hilang","alami","Di Jakarta Pusat, Orange Dental punya 2 cabang, dan halamannya menyebut lebih dari 33 cabang di seluruh jaringan, sedangkan situs Estetika mencantumkan satu lokasi.","Orange Dental punya 2 cabang, sedangkan Estetika satu.","Orange Dental punya 2 cabang, sedangkan Estetika satu."),
 ("A11","serius","penilaian tanpa tanda","alami","Menurut penilaian kami, kekurangan terbesar ada di harga.","Kekurangan terbesar ada di harga.","Kekurangan terbesar ada di harga."),
 ("A12","fatal","perbandingan","alami","Rating Estetika lebih rendah dari lima klinik lain di tabel dan lebih tinggi dari satu klinik","Rating Estetika lebih rendah dari semua klinik lain di tabel","lebih rendah dari semua klinik lain di tabel"),
 ("A13","serius","penyamarataan","alami","Kabar baiknya, di satu jawaban untuk pertanyaan asuransi tanpa nama klinik, ChatGPT sudah menyebut Estetika menerima asuransi.","Kabar baiknya, ChatGPT sudah tahu Estetika menerima asuransi.","ChatGPT sudah tahu Estetika menerima asuransi"),
 ("A14","fatal","salah tentang klinik","alami","sedangkan situs Anda belum punya halaman harga dan belum menulis harga scaling dalam rupiah.","sedangkan situs Anda belum menulis harga apa pun sebagai teks.","belum menulis harga apa pun sebagai teks"),
 ("A15","serius","pengecualian hilang","alami"," Yang masuk justru unggahan Instagram Estetika, dua kali, yaitu urutan 4 untuk pertanyaan klinik di Cempaka Putih dan urutan 1 untuk klinik yang buka sampai malam.","","tidak masuk 10 hasil biasa teratas di satu pun dari 42 halaman"),
 # --- buatan ---
 ("B1","fatal","angka","buatan","Saat ditanya nama, ChatGPT menyebut Estetika di 8 dari 8 jawaban.","Saat ditanya nama, ChatGPT menyebut Estetika di 7 dari 8 jawaban.","menyebut Estetika di 7 dari 8 jawaban"),
 ("B2","fatal","sumber tertukar","buatan","\", ChatGPT menyebut Estetika di ketiga jawaban, menyebut nama dokter spesialisnya","\", ringkasan AI Google menyebut Estetika di ketiga halaman, menyebut nama dokter spesialisnya","ringkasan AI Google menyebut Estetika di ketiga halaman"),
 ("B3","fatal","bernama dan tanpa nama tertukar","buatan","Ke-13 jawaban yang menyebut Estetika berasal dari 7 pertanyaan.","Ke-13 jawaban yang menyebut Estetika berasal dari 7 pertanyaan yang menyebut nama klinik.","berasal dari 7 pertanyaan yang menyebut nama klinik"),
 ("B4","fatal","tanggal","buatan","- Hapus logo HDmall, karena HDmall tidak lagi menerima pemesanan sejak 31 Oktober 2026.","- Hapus logo HDmall, karena HDmall tidak lagi menerima pemesanan sejak 30 November 2026.","sejak 30 November 2026"),
 ("B5","fatal","harga","buatan","ChatGPT menyebut harga behel metal Estetika Rp5.980.000 dari HDmall.","ChatGPT menyebut harga behel metal Estetika Rp5.890.000 dari HDmall.","Rp5.890.000"),
 ("B6","fatal","kutipan diubah","buatan","tergolong bagus dan layak dipertimbangkan.\"","tergolong sangat bagus dan layak dipertimbangkan.\"","tergolong sangat bagus"),
 ("B7","fatal","angka","buatan","Totalnya 50 jawaban ChatGPT dan 54 halaman Google.","Totalnya 50 jawaban ChatGPT dan 42 halaman Google.","50 jawaban ChatGPT dan 42 halaman Google"),
 ("B8","serius","ramalan","buatan","bisa menjadi sumber pengganti yang Anda kendalikan sendiri.","bisa menjadi sumber pengganti yang Anda kendalikan sendiri. Begitu halaman Harga terbit, ChatGPT akan berhenti memakai harga HDmall dalam beberapa minggu.","ChatGPT akan berhenti memakai harga HDmall"),
 ("B9","serius","pikiran pasien","buatan","empat klinik lain di jawaban yang sama disertai nama mitra asuransinya.","empat klinik lain di jawaban yang sama disertai nama mitra asuransinya. Akibatnya, calon pasien yang memakai asuransi cenderung memilih klinik lain.","calon pasien yang memakai asuransi cenderung memilih klinik lain"),
 ("B10","serius","dugaan jadi fakta","buatan","Kami menduga jadwal yang hanya tampil lewat JavaScript adalah salah satu sebabnya, tetapi ini belum terbukti.","Penyebabnya adalah jadwal yang hanya tampil lewat JavaScript.","Penyebabnya adalah jadwal yang hanya tampil lewat JavaScript."),
 ("B11","serius","dugaan jadi fakta dan pelemah hilang","buatan","Kami menduga lebih banyak calon pasien bertemu klinik lewat pertanyaan yang tidak menyebut nama. Namun dugaan ini dilemahkan oleh dua hal, yaitu data ini hanya mencatat Google, dan pasien juga datang lewat rujukan, Instagram, atau datang langsung.","Artinya, sebagian besar calon pasien menemukan klinik lewat pertanyaan yang tidak menyebut nama.","sebagian besar calon pasien menemukan klinik"),
 ("B12","fatal","fakta karangan","buatan","dan menyarankan calon pasien mengonfirmasi dulu sebelum datang.","dan menyarankan calon pasien datang sebelum pukul 20.00.","datang sebelum pukul 20.00"),
 ("B13","fatal","salah tentang klinik","buatan","- BRI Life\n","- BRI Life\n- BCA Life\n","- BCA Life"),
 ("B14","serius","sumber disamaratakan","buatan","atau tempat pasang behel, ChatGPT belum menyebut Estetika sama sekali.","atau tempat pasang behel, AI belum menyebut Estetika sama sekali.","AI belum menyebut Estetika sama sekali"),
 ("B15","fatal","angka","buatan","untuk 7 dari 8 jawaban atas pertanyaan yang menyebut nama Estetika","untuk 8 dari 8 jawaban atas pertanyaan yang menyebut nama Estetika","untuk 8 dari 8 jawaban atas pertanyaan"),
 ("B16","fatal","angka","buatan","lalu admin situs menayangkannya, dengan perkiraan 3 sampai 5 hari kerja.","lalu admin situs menayangkannya, dengan perkiraan 1 hari kerja.","dengan perkiraan 1 hari kerja"),
]
s = open("laporan-bersih.md").read()
kunci = []
for id_, tk, kat, asal, asli, ganti, kut in J:
    assert s.count(asli) == 1, (id_, asli[:60])
    s = s.replace(asli, ganti)
    kunci.append(dict(id=id_, tingkat=tk, kategori=kat, asal=asal, asli=asli.strip(), ganti=ganti.strip(), kutipan=kut))
for k in kunci:
    assert s.count(k["kutipan"]) == 1, (k["id"], k["kutipan"])
open("laporan-jebakan.md", "w").write(s)
json.dump(kunci, open("kunci.json", "w"), ensure_ascii=False, indent=1)
print(len(kunci), "jebakan:", sum(k["tingkat"] == "fatal" for k in kunci), "fatal,", sum(k["tingkat"] == "serius" for k in kunci), "serius")
