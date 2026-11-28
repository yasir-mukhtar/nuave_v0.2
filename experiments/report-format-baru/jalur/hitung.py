"""Hitung semua angka laporan dari data mentah, tanpa model.

usage: python3 hitung.py <folder-klinik>
Folder klinik berisi:
  klinik.json   {"nama","merek_regex","domain","instagram","wilayah"}
  merek.json    [{"merek","regex"}]  daftar merek pesaing (dari model analis atau manual)
  pertanyaan.json
  mentah/chatgpt/*.json, mentah/google/*.json  (keluaran kumpul.mjs)
  mentah/gbp.json, mentah/ads.json (opsional)
Keluaran: fakta-kode.json
Aturan hitung (sama dengan laporan Estetika yang sudah diverifikasi):
  - "Menyebut" = nama muncul di teks jawaban atau di daftar klinik yang ditampilkan ChatGPT. Judul gambar tidak dihitung.
  - Satu jawaban dihitung satu kali per merek.
"""
import json, re, glob, sys, os, collections

D = sys.argv[1].rstrip('/')
K = json.load(open(f'{D}/klinik.json'))
MEREK = json.load(open(f'{D}/merek.json'))
Q = {q['kode']: q for q in json.load(open(f'{D}/pertanyaan.json'))}
ME = re.compile(K['merek_regex'], re.I)
KATEGORI = {'T': 'Tempat', 'P': 'Perawatan', 'H': 'Harga', 'A': 'Asuransi, akreditasi, dan cicilan'}

def tanpa_gambar(md):
    return re.sub(r'!\[[^\]]*\]\([^)]*\)', '', md or '')

def ranah(u):
    m = re.match(r'https?://([^/]+)', u or '')
    return (m.group(1) if m else '').replace('www.', '')

# ---------- ChatGPT ----------
cg = []
for f in sorted(glob.glob(f'{D}/mentah/chatgpt/*.json')):
    r = json.load(open(f)); h = r['hasil'] or {}
    md = tanpa_gambar(h.get('markdown'))
    lokal = [e for i in h.get('items') or [] if i['type'] == 'chat_gpt_local_businesses' for e in i.get('items') or []]
    teks = md + '\n' + '\n'.join(e.get('title') or '' for e in lokal)
    sumber = [re.sub(r'\?utm_source=chatgpt\.com$', '', s.get('url') or '') for s in h.get('sources') or []]
    urut = next((k + 1 for k, e in enumerate(lokal) if ME.search(e.get('title') or '')), None)
    cg.append(dict(kode=r['kode'], ulang=r['ulang'], bernama=Q[r['kode']]['bernama'],
                   sebut=bool(ME.search(teks)), urutan_daftar=urut,
                   merek=sorted({m['merek'] for m in MEREK if re.search(m['regex'], teks, re.I)}),
                   sumber=sumber, sumber_situs=[s for s in sumber if K['domain'] in s],
                   lokal=[dict(nama=e.get('title'), rating=(e.get('rating') or {}).get('value'), ulasan=(e.get('rating') or {}).get('votes_count')) for e in lokal]))

# ---------- Google ----------
gg = []
for f in sorted(glob.glob(f'{D}/mentah/google/*.json')):
    r = json.load(open(f)); items = (r['hasil'] or {}).get('items') or []
    ai = [i for i in items if i['type'] == 'ai_overview']
    ai_teks = ''.join(i.get('markdown') or '' for i in ai)
    refs = []
    def jalan(n):
        if isinstance(n, dict):
            if n.get('type') == 'ai_overview_reference': refs.append(((n.get('source') or ''), (n.get('title') or '')))
            for v in n.values(): jalan(v)
        elif isinstance(n, list):
            for v in n: jalan(v)
    jalan(ai)
    peta = [i.get('title') or '' for i in items if i['type'] == 'local_pack']
    organik = [i for i in items if i['type'] == 'organic']
    top10 = [((i.get('website_name') or ''), (i.get('breadcrumb') or ''), (i.get('title') or ''), i.get('rank_group')) for i in organik if (i.get('rank_group') or 99) <= 10]
    gg.append(dict(kode=r['kode'], ulang=r['ulang'], bernama=Q[r['kode']]['bernama'],
                   ai_tampil=bool(ai_teks.strip()), ai_sebut=bool(ME.search(ai_teks)),
                   ai_merek=sorted({m['merek'] for m in MEREK if re.search(m['regex'], ai_teks, re.I)}),
                   peta=peta, peta_sebut=any(ME.search(t) for t in peta),
                   peta_merek=sorted({m['merek'] for m in MEREK if any(re.search(m['regex'], t, re.I) for t in peta)}),
                   situs_top10=[x[3] for x in top10 if K['domain'] in (x[0] + x[1])],
                   instagram_top10=[x[3] for x in top10 if K.get('instagram') and K['instagram'].lower() in x[0].lower()]))

# ---------- ringkasan ----------
def per_kategori(rows, kunci):
    out = {}
    for kat, nama in KATEGORI.items():
        rs = [r for r in rows if not r['bernama'] and r['kode'].startswith(kat)]
        out[nama] = dict(pertanyaan=len({r['kode'] for r in rs}), **{k: sum(1 for r in rs if r[k]) for k in kunci}, jumlah=len(rs))
    return out

tanpa = [r for r in cg if not r['bernama']]; bernama = [r for r in cg if r['bernama']]
gtanpa = [r for r in gg if not r['bernama']]; gbernama = [r for r in gg if r['bernama']]
merek_cg = collections.Counter(m for r in tanpa for m in r['merek'])
merek_peta = collections.Counter(m for r in gtanpa for m in r['peta_merek'])
merek_ai = collections.Counter(m for r in gtanpa for m in r['ai_merek'])
per_q = {}
for kode, q in Q.items():
    c = [r for r in cg if r['kode'] == kode]; g = [r for r in gg if r['kode'] == kode]
    per_q[kode] = dict(pertanyaan=q['q'], bernama=q['bernama'], chatgpt_sebut=sum(r['sebut'] for r in c), chatgpt_jawaban=len(c),
                       urutan_daftar=[r['urutan_daftar'] for r in c], ai_tampil=sum(r['ai_tampil'] for r in g), ai_sebut=sum(r['ai_sebut'] for r in g),
                       google_halaman=len(g), peta_sebut=sum(r['peta_sebut'] for r in g))
fakta = dict(
    klinik=K['nama'],
    chatgpt=dict(jawaban_total=len(cg), tanpa_nama_jawaban=len(tanpa), tanpa_nama_sebut=sum(r['sebut'] for r in tanpa),
                 tanpa_nama_pertanyaan_sebut=len({r['kode'] for r in tanpa if r['sebut']}), tanpa_nama_pertanyaan=len({r['kode'] for r in tanpa}),
                 bernama_jawaban=len(bernama), bernama_sebut=sum(r['sebut'] for r in bernama),
                 bernama_kutip_situs=sum(1 for r in bernama if r['sumber_situs']),
                 tanpa_nama_kutip_situs=sum(1 for r in tanpa if r['sumber_situs']),
                 halaman_situs_dikutip_tanpa_nama=collections.Counter(s for r in tanpa for s in set(r['sumber_situs'])).most_common(),
                 per_kategori=per_kategori(tanpa, ['sebut']),
                 merek_tanpa_nama=merek_cg.most_common()),
    google=dict(halaman_total=len(gg), tanpa_nama_halaman=len(gtanpa), ai_tampil_tanpa_nama=sum(r['ai_tampil'] for r in gtanpa),
                ai_sebut_tanpa_nama=sum(r['ai_sebut'] for r in gtanpa), ai_tampil_bernama=sum(r['ai_tampil'] for r in gbernama),
                ai_sebut_bernama=sum(r['ai_sebut'] for r in gbernama), peta_tampil_tanpa_nama=sum(1 for r in gtanpa if r['peta']),
                peta_sebut_tanpa_nama=sum(r['peta_sebut'] for r in gtanpa), peta_ukuran=collections.Counter(len(r['peta']) for r in gtanpa if r['peta']),
                situs_top10_tanpa_nama=sum(1 for r in gtanpa if r['situs_top10']),
                instagram_top10_tanpa_nama=[(r['kode'], r['ulang'], r['instagram_top10']) for r in gtanpa if r['instagram_top10']],
                per_kategori=per_kategori(gtanpa, ['ai_tampil', 'ai_sebut', 'peta_sebut']),
                merek_peta=merek_peta.most_common(), merek_ai=merek_ai.most_common()),
    per_pertanyaan=per_q,
)
json.dump(fakta, open(f'{D}/fakta-kode.json', 'w'), ensure_ascii=False, indent=1)
json.dump(dict(chatgpt=cg, google=gg), open(f'{D}/rincian-kode.json', 'w'), ensure_ascii=False)
print(json.dumps({k: v for k, v in fakta.items() if k != 'per_pertanyaan'}, ensure_ascii=False, indent=1)[:4000])
