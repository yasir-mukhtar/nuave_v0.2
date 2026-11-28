"""Uji: angka dari hitung.py harus sama dengan angka laporan Estetika yang sudah diverifikasi empat lapis.
usage: python3 uji-hitung.py   (menjalankan hitung.py pada uji-estetika lalu membandingkan)"""
import json, subprocess, sys
subprocess.run([sys.executable, 'hitung.py', 'uji-estetika'], check=True, capture_output=True)
f = json.load(open('uji-estetika/fakta-kode.json')); c, g = f['chatgpt'], f['google']
harap = {
  'chatgpt tanpa nama sebut': (c['tanpa_nama_sebut'], 13), 'chatgpt tanpa nama jawaban': (c['tanpa_nama_jawaban'], 42),
  'pertanyaan tanpa nama yang menyebut': (c['tanpa_nama_pertanyaan_sebut'], 7), 'bernama sebut': (c['bernama_sebut'], 8),
  'bernama kutip situs': (c['bernama_kutip_situs'], 7), 'tanpa nama kutip situs': (c['tanpa_nama_kutip_situs'], 4),
  'kategori tempat': (c['per_kategori']['Tempat']['sebut'], 2), 'kategori perawatan': (c['per_kategori']['Perawatan']['sebut'], 4),
  'kategori harga': (c['per_kategori']['Harga']['sebut'], 2), 'kategori asuransi': (c['per_kategori']['Asuransi, akreditasi, dan cicilan']['sebut'], 5),
  'merek': (dict(c['merek_tanpa_nama']).get('FDC Dental Clinic'), 14), 'merek orange': (dict(c['merek_tanpa_nama']).get('Orange Dental'), 14),
  'merek omdc': (dict(c['merek_tanpa_nama']).get('OMDC'), 12), 'merek yarsi': (dict(c['merek_tanpa_nama']).get('RSGM YARSI'), 11),
  'merek satu dental': (dict(c['merek_tanpa_nama']).get('Satu Dental'), 9),
  'ai tampil tanpa nama': (g['ai_tampil_tanpa_nama'], 4), 'ai sebut tanpa nama': (g['ai_sebut_tanpa_nama'], 0),
  'ai bernama': (g['ai_sebut_bernama'], 12), 'peta tampil': (g['peta_tampil_tanpa_nama'], 39), 'peta sebut': (g['peta_sebut_tanpa_nama'], 1),
  'peta isi 4 klinik': (g['peta_ukuran'].get('4'), 5), 'situs top10': (g['situs_top10_tanpa_nama'], 0),
  'instagram top10': (len(g['instagram_top10_tanpa_nama']), 2), 'peta FDC': (dict(g['merek_peta']).get('FDC Dental Clinic'), 33),
  'peta Audy': (dict(g['merek_peta']).get('Audy Dental'), 24), 'ai OMDC': (dict(g['merek_ai']).get('OMDC'), 3), 'ai Ocean': (dict(g['merek_ai']).get('Ocean Dental'), 3),
}
gagal = [(k, a, b) for k, (a, b) in harap.items() if a != b]
for k, a, b in gagal: print('BEDA', k, 'kode', a, 'terverifikasi', b)
print(f'{len(harap) - len(gagal)}/{len(harap)} angka cocok'); sys.exit(1 if gagal else 0)
