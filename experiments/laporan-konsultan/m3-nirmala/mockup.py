# Spec 031 L7: render a mock-up of one Google AI Overview from saved evidence,
# with the clinic's name highlighted. Usage: mockup.py lengkap.json G-ID "query" own_regex out.png
import json, re, sys, html, subprocess, os
L = json.load(open(sys.argv[1])); gid, query, own, out = sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5]
md = L[gid]
paras = [p.strip() for p in re.split(r'\n\s*\n', md) if p.strip() and not re.search(r'Telepon|Rute|^-{3,}$|\(\d+(\.\d)?K\)', p.strip())][:3]
def inline(t):
    t = html.escape(re.sub(r'\s+', ' ', t))
    t = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', t)
    return re.sub(f'(<b>)?({own})', lambda m: '<span class="hl">' + (m.group(1) or '') + m.group(2) + '</span>', t, flags=re.I)
body = []
for p in paras:
    if p.startswith('|'):
        rows = [r for r in p.split('\n') if r.startswith('|') and not re.match(r'^\|\s*-', r)][:5]
        body.append('<table>' + ''.join('<tr>' + ''.join(f'<td>{inline(c)}</td>' for c in r.strip('|').split('|')) + '</tr>' for r in rows) + '</table>')
    elif re.match(r'^[-*] ', p):
        body.append('<ul>' + ''.join(f'<li>{inline(x[2:])}</li>' for x in p.split('\n') if re.match(r'^[-*] ', x))[:3000] + '</ul>')
    elif p.startswith('#'): body.append(f'<h4>{inline(p.lstrip("# "))}</h4>')
    else: body.append(f'<p>{inline(p)}</p>')
tpl = open('/home/user/nuave_v0.2/experiments/laporan-konsultan/e5-orange/mockup-ringkasan-ai.html').read()
style = tpl[tpl.index('<style>'):tpl.index('</style>') + 8].replace('.hl{', 'table{font-size:12px;border-collapse:collapse;margin:6px 0}td{border:1px solid #d7dde8;padding:3px 5px}.hl{')
page = f'''<!doctype html><html lang="id"><head><meta charset="utf-8">{style}</head><body>
<div class="bar"><div class="logo"><span>G</span><span>o</span><span>o</span><span>g</span><span>l</span><span>e</span></div><div class="q">{html.escape(query)}</div></div>
<div class="tabs"><b>Semua</b><span>Gambar</span><span>Maps</span><span>Berita</span></div>
<div class="wrap"><div class="ao"><div class="lbl">Ringkasan AI Google</div><div class="aoh"><span class="spark">✦</span> Ringkasan AI</div>{''.join(body)}</div></div>
<div class="rest">Hasil pencarian biasa ada di bawah kotak ini<div class="res" style="width:80%"></div><div class="res" style="width:60%"></div></div></body></html>'''
h = out.replace('.png', '.html'); open(h, 'w').write(page)
subprocess.run(['node', '-e', f'''const {{chromium}}=require("playwright");(async()=>{{const b=await chromium.launch({{executablePath:"/opt/pw-browsers/chromium"}});const p=await b.newPage({{viewport:{{width:420,height:600}},deviceScaleFactor:2}});await p.goto("file://{os.path.abspath(h)}");await p.screenshot({{path:"{os.path.abspath(out)}",fullPage:true}});await b.close();}})();'''], check=True)
print('ok', out)
