# Spec 031 D2/D3: the evidence pack for the investigator, built by code from a
# saved order. Writes bukti.md (the pack) and lengkap.json (full texts by id).
import json, re, sys, collections, glob, os
fx, parse_dir, out = sys.argv[1], sys.argv[2], sys.argv[3]
page_dirs = sys.argv[4].split(',')
isian = open(sys.argv[5]).read()
L = lambda k: json.load(open(f'{fx}/{k}.json'))[0]['results']
order = L('order')[0]; intake = json.loads(order['intake_json'])
brands = json.loads(L('brands')[0]['body']); own_re = re.compile(brands['own'], re.I)
domain = re.sub(r'^https?://(www\.)?', '', intake['website']).strip('/')
qs = {q['code']: q['text'] for q in json.loads(L('questions')[0]['body'])['questions']}
ORDER = ['T1','T2','T3','P1','P2','P3','H1','H2','H3','A1','A2','A3','L1','L2','N1','N2','N3','N4']
def clean(t):
    t = re.sub(r'!\[[^\]]*\]\([^)]*\)', '', t or '')
    t = re.sub(r'\[\[(\d+)\]\]\([^)]*\)', '', t)
    t = re.sub(r'\)\[', ') · [', t); t = re.sub(r'\[([^\]]*)\]\([^)]*\)', r'\1', t)
    return re.sub(r'\\([:.\-!#*_()])', r'\1', t).replace('[Awal sorotan]', '').replace('[Akhir sorotan]', '')
norm_url = lambda u: re.sub(r'://www\.', '://', re.sub(r'\?.*$', '', u or '')).rstrip('/')
full = {}; cg = {}; ao = {}
for r in L('ask-chatgpt'):
    res = json.loads(r['body']).get('result') or {}
    md = clean(res.get('markdown')); it = r['item']
    cards = [e.get('title') for i in res.get('items') or [] if i.get('type') == 'chat_gpt_local_businesses' for e in i.get('items') or []]
    srcs = sorted({norm_url(s.get('url')) for s in res.get('sources') or [] if s.get('url')})
    cg[it] = {'md': md, 'cards': cards, 'srcs': srcs}
    full[f'C-{it}'] = md
for r in L('ask-google'):
    res = json.loads(r['body']).get('result') or {}
    items = res.get('items') or []
    a = [i for i in items if i['type'] == 'ai_overview']
    lp = [e.get('title') for i in items if i['type'] == 'local_pack' for e in [i]]
    ao[r['item']] = {'md': clean(a[0].get('markdown')) if a else None, 'map': lp}
    if a: full[f'G-{r["item"]}'] = ao[r['item']]['md']
def parsed(src, it):
    p = f'{parse_dir}/{src}-{it}.json'
    if not os.path.exists(p): return None
    return (json.load(open(p)).get('parsed') or {}).get('klinik')
o = []
o.append(f"# Paket bukti: {intake['name']}, wilayah {intake['area']['name'] if isinstance(intake.get('area'),dict) else intake.get('area')}\n")
o.append(f"- Situs: {intake['website']}\n- Jawaban ChatGPT dan Google diambil: {order['created_at'][:10]}\n- Halaman dibaca: 2026-12-04\n- Pola nama klinik: `{brands['own']}`\n- Nomor bukti: C-<kode>-<putaran> untuk jawaban ChatGPT, G-<kode>-<putaran> untuk Ringkasan AI Google, H-<n> untuk halaman. Teks utuh bisa diminta lewat nomornya.\n")
o.append("## Masukan dari pengelola klinik (bukan bukti)\n\n" + isian.strip() + "\n")
# counts
o.append("## Hitungan per pertanyaan (kode)\n\n'Teks' = nama klinik ada di teks jawaban. 'Kartu' = muncul di daftar kartu klinik yang ditampilkan ChatGPT di samping jawaban. Ringkasan AI Google: disebut dari berapa kali muncul. Peta: berapa kali klinik ada di peta Google dari berapa kali peta tampil.\n")
o.append("| Kode | Pertanyaan | ChatGPT teks | ChatGPT kartu | Ringkasan AI Google | Peta Google |\n|---|---|---|---|---|---|")
tot = collections.Counter()
for c in ORDER:
    n = [k for k in cg if k.split('-')[0] == c]
    t = sum(1 for k in n if own_re.search(cg[k]['md'])); kd = sum(1 for k in n if any(own_re.search(x or '') for x in cg[k]['cards']))
    g = [k for k in ao if k.split('-')[0] == c]; gs = [k for k in g if ao[k]['md']]; gm = sum(1 for k in gs if own_re.search(ao[k]['md']))
    ms = [k for k in g if ao[k]['map']]; mm = sum(1 for k in ms if any(own_re.search(x or '') for x in ao[k]['map']))
    gtxt = f'{gm} dari {len(gs)}' if gs else 'tidak muncul'
    o.append(f"| {c} | {qs[c]} | {t} dari {len(n)} | {kd} dari {len(n)} | {gtxt} | {mm} dari {len(ms)} |")
    if not c.startswith('N'): tot['t'] += t; tot['n'] += len(n); tot['gs'] += len(gs); tot['gm'] += gm; tot['ms'] += len(ms); tot['mm'] += mm; tot['q'] += t > 0
o.append(f"\nTotal pertanyaan tanpa nama: disebut di teks {tot['t']} dari {tot['n']} jawaban ChatGPT; {tot['q']} dari 14 pertanyaan memunculkan klinik; Ringkasan AI Google menyebut klinik {tot['gm']} dari {tot['gs']} kali muncul; peta Google {tot['mm']} dari {tot['ms']}.\n")
# brands
bt = []
for b in brands['brands']:
    rb = re.compile(b['pattern'], re.I)
    ks = [k for k in cg if not k.startswith('N') and rb.search(cg[k]['md'])]
    gk = [k for k in ao if not k.startswith('N') and ao[k]['md'] and rb.search(ao[k]['md'])]
    bt.append((len(ks), b['brand'], len({k.split('-')[0] for k in ks}), len(gk)))
o.append(f"## Merek yang disebut (pertanyaan tanpa nama, kode)\n\n| Merek | Jawaban ChatGPT (dari {tot['n']}) | Pertanyaan (dari 14) | Ringkasan AI Google (dari {tot['gs']}) |\n|---|--:|--:|--:|")
for n, b, q, g in sorted(bt, reverse=True)[:12]: o.append(f"| {b} | {n} | {q} | {g} |")
dc = collections.Counter(); 
for k, v in cg.items():
    if k.startswith('N'): continue
    for d in {re.sub(r'^https?://', '', s).split('/')[0] for s in v['srcs']}: dc[d] += 1
o.append(f"\nSitus yang dikutip ChatGPT (jawaban tanpa nama yang mengutipnya, dari {tot['n']}): " + ', '.join(f'{d} {n}' for d, n in dc.most_common(12)) + "\n")
prof = json.loads(L('profiles')[0]['body'])
o.append("## Profil Google (kode)\n\n" + '\n'.join(f"- {x['name']}: " + (f"rating {x['profile']['rating']['value']} dari {x['profile']['rating']['votes_count']} ulasan, buka {json.dumps(x['profile'].get('work_time',{}).get('work_hours',{}).get('timetable',{}).get('monday'))}" if x['profile'] and x['profile'].get('rating') else 'tidak ditemukan') for x in prof) + "\n- Profil cabang klinik sendiri tidak ditemukan. Jangan menulis rating atau ulasan klinik sendiri kecuali dikutip dari jawaban AI.\n")
# per question
o.append("## Bukti per pertanyaan\n")
for c in ORDER:
    o.append(f"### {c}. {qs[c]}\n")
    for k in sorted([k for k in cg if k.split('-')[0] == c], key=lambda x: int(x.split('-')[1])):
        p = parsed('chatgpt', k) or []
        names = '; '.join(f"{x['urutan']}. {x['nama']} ({x['peran']})" for x in p[:8]) or '(urai gagal, minta teks utuh)'
        ownq = [x['kutipan'] for x in p if own_re.search(x.get('nama') or '') and x.get('kutipan_cocok')]
        firstq = [x['kutipan'] for x in p[:1] if x.get('kutipan_cocok')]
        line = f"- **C-{k}** klinik: {names}"
        if ownq: line += f"\n  - tentang klinik ini: \"{ownq[0][:220]}\""
        if firstq and not own_re.search(p[0]['nama']): line += f"\n  - klinik pertama: \"{firstq[0][:180]}\""
        if cg[k]['cards']: line += f"\n  - kartu klinik: {', '.join(x for x in cg[k]['cards'] if x)}"
        line += f"\n  - situs dikutip: {', '.join(re.sub(r'^https?://', '', s) for s in cg[k]['srcs'][:10])}"
        o.append(line)
    for k in sorted([k for k in ao if k.split('-')[0] == c], key=lambda x: int(x.split('-')[1])):
        if not ao[k]['md']: continue
        p = parsed('google', k) or []
        names = '; '.join(f"{x['urutan']}. {x['nama']}" for x in p[:8]) or '(lihat teks utuh)'
        m = own_re.search(ao[k]['md'])
        sent = ''
        if m:
            s0 = ao[k]['md'].rfind('\n', 0, m.start()) + 1; s1 = ao[k]['md'].find('\n', m.end())
            sent = f"\n  - tentang klinik ini: \"{ao[k]['md'][s0:s1 if s1 > 0 else None].strip()[:240]}\""
        o.append(f"- **G-{k}** Ringkasan AI Google: {names}{sent}")
    o.append('')
# pages
o.append("## Halaman yang dibaca\n")
n = 0
for d in page_dirs:
    for f in sorted(glob.glob(f'{d}/*.json')):
        if f.endswith('pilihan.json'): continue
        pg = json.load(open(f)); n += 1
        md = clean(pg.get('markdown')); md = re.sub(r'\n\s*\n+', '\n', md)
        bad = len(md) < 400 or re.search(r'page not found|404|tidak ditemukan', md[:400], re.I)
        hid = f'H-{n}'; full[hid] = md
        if bad: o.append(f"### {hid} {pg['url']}\n\nGagal dibuka atau kosong (halaman tidak ditemukan).\n"); continue
        o.append(f"### {hid} {pg['url']}\n\n{md[:5000]}\n")
sm = json.loads(L('site-map')[0]['body'])['pages']
o.append("## Peta situs klinik (daftar halaman)\n\n" + ', '.join(re.sub(r'^https?://[^/]+', '', u) or '/' for u in sm) + "\n")
open(f'{out}/bukti.md', 'w').write('\n'.join(o)); json.dump(full, open(f'{out}/lengkap.json', 'w'), ensure_ascii=False)
print(len('\n'.join(o)), 'karakter;', len(full), 'teks utuh')
