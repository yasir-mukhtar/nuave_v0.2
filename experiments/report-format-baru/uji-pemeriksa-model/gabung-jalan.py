# Menggabungkan temuan dari beberapa kali jalan (union) menjadi satu berkas hasil.
import json,sys
out=sys.argv[1]; fs=sys.argv[2:]
rs=[json.load(open(f)) for f in fs]
base=rs[0]
for k,h in enumerate(base['hasil']):
  for r in rs[1:]: h['temuan']=h['temuan']+r['hasil'][k]['temuan']
base['biaya']=sum(r['biaya'] for r in rs); base['detik']=max(r['detik'] for r in rs); base['cara']=base['cara']+f' x{len(rs)} (gabungan)'
json.dump(base,open(out,'w'),ensure_ascii=False)
