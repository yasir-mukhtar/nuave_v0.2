import json,re,sys
fx=sys.argv[1]
L=lambda k: json.load(open(f'{fx}/{k}.json'))[0]['results']
qs={q['code']:q['text'] for q in json.loads(L('questions')[0]['body'])['questions']}
order=['H1','H2','H3','A2','L2','L1','T1','A3','T2','T3','P1','P2','P3','A1','N1','N2','N3','N4']
def clean(t):
    t=t or ''
    t=re.sub(r'!\[[^\]]*\]\([^)]*\)','',t)
    t=re.sub(r'\[\[(\d+)\]\]\([^)]*\)','',t)
    t=re.sub(r'\)\[','),· [',t); t=re.sub(r'\[([^\]]*)\]\([^)]*\)',r'\1',t); t=t.replace(',· ',' · ')
    t=t.replace('[Awal sorotan]','').replace('[Akhir sorotan]','')
    t=re.sub(r'\\([:.\-!#*_()])',r'\1',t)
    out=[]
    for line in t.splitlines():
        m=re.match(r'\s*#+\s*(.*)',line)
        if m and m.group(1).strip(): line='**'+m.group(1).strip().strip('*')+'**'
        if re.match(r'\s*-{3,}\s*$',line): continue
        out.append(line)
    t='\n'.join(out); t=re.sub(r'\n{3,}','\n\n',t).strip()
    return t
cg={r['item']:clean((json.loads(r['body'])['result'] or {}).get('markdown','')) for r in L('ask-chatgpt')}
ao={}
for r in L('ask-google'):
    a=[i for i in (json.loads(r['body'])['result'] or {}).get('items') or [] if i['type']=='ai_overview']
    ao[r['item']]=clean(a[0].get('markdown','')) if a else None
o=['## Lampiran B. Pertanyaan dan jawaban lengkap','',
 'Lampiran ini memuat 18 pertanyaan beserta jawaban ChatGPT dan Ringkasan AI Google di setiap putaran, persis seperti yang kami terima pada 2 Desember 2026. Satu putaran berarti satu kali setiap pertanyaan diajukan. Tautan dan gambar di dalam jawaban tidak kami tampilkan.','']
o+=['### ChatGPT','']
for p in range(1,6):
    o+=[f'#### ChatGPT, putaran {p}','']
    for q in order:
        o+=[f'**Pertanyaan:** {qs[q]}','','**Jawaban:**','',cg.get(f'{q}-{p}') or '(tidak ada jawaban)','','<div class="pisah-jawaban"></div>','']
o+=['### Ringkasan AI Google','']
for p in range(1,6):
    o+=[f'#### Ringkasan AI Google, putaran {p}','']
    for q in order:
        a=ao.get(f'{q}-{p}')
        o+=[f'**Pertanyaan:** {qs[q]}','']
        o+=(['**Ringkasan AI Google:**','',a] if a else ['Ringkasan AI Google tidak muncul untuk pencarian ini.'])+['','<div class="pisah-jawaban"></div>','']
print('\n'.join(o))
