"""Uji: fakta situs dari situs.py harus sama dengan fakta situs Estetika yang sudah diverifikasi.
usage: python3 uji-situs.py"""
import json, subprocess, sys
subprocess.run([sys.executable, 'situs.py', 'uji-estetika'], check=True, capture_output=True)
d = json.load(open('uji-estetika/fakta-situs.json'))
jam = [v[0] for v in d['jam_buka_versi']]
harap = {
  'jumlah artikel': (d['jumlah_artikel'], 23),
  'tidak ada halaman harga': (d['halaman_harga'], []),
  'artikel dengan harga rupiah': (len(d['harga_rupiah']), 3),
  'versi jam buka': (len(jam), 3),
  'jam halaman kontak 20.00': (any('20.00' in j for j in jam), True),
  'minggu dengan perjanjian': (any('Perjanjian' in j for j in jam), True),
  'jadwal dokter hanya dengan JavaScript': ('estetikadental_com_jadwal_dokter_' in d['isi_hanya_dengan_javascript'], True),
  'halaman lain tidak ditandai JavaScript': (len(d['isi_hanya_dengan_javascript']), 1),
  'jumlah logo asuransi': (d['logo_asuransi']['estetikadental_com_']['jumlah'], 19),
  'logo dengan teks alternatif bermakna': (d['logo_asuransi']['estetikadental_com_']['alt_bermakna'], 0),
  'data terstruktur klinik': (d['data_terstruktur_klinik']['openingHours'], ['Mo,Tu,We,Th,Fr,Sa 09:00-21:00']),
  'kata cicilan tidak ada': (d['kata_di_situs']['cicilan'], False),
  'kata HDmall tidak ada': (d['kata_di_situs']['HDmall'], False),
}
gagal = [(k, a, b) for k, (a, b) in harap.items() if a != b]
for k, a, b in gagal: print('BEDA', k, 'kode', a, 'terverifikasi', b)
print(f'{len(harap) - len(gagal)}/{len(harap)} fakta situs cocok'); sys.exit(1 if gagal else 0)
