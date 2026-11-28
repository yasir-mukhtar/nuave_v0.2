import json,glob,re,collections
Q={q['kode']:q for q in json.load(open('pertanyaan.json'))}
ME=re.compile(r'estetika\s*dental|estetikadental\.com',re.I)
def dom(u):
  m=re.match(r'https?://([^/]+)',u or ''); return (m.group(1) if m else '').replace('www.','')
cg=[];gg=[]
for f in sorted(glob.glob('raw/chatgpt/*.json')):
  r=json.load(open(f));h=r['hasil'] or {}
  md=h.get('markdown') or ''
  lb=[e for i in h.get('items') or [] if i['type']=='chat_gpt_local_businesses' for e in i.get('items') or []]
  src=[s for s in h.get('sources') or []]
  names=[e['title'] for e in lb]
  bold=re.findall(r'\*\*(?:\d+\\?\.\s*)?([^*\n]{3,70})\*\*',md)
  me_text=bool(ME.search(md)); me_lb=any(ME.search(e['title']+' '+(e.get('domain') or '')) for e in lb)
  me_src=[s['url'] for s in src if 'estetikadental' in (s.get('url') or '')]
  # position of first mention among local businesses
  pos=next((k+1 for k,e in enumerate(lb) if ME.search(e['title'])),None)
  cg.append(dict(kode=r['kode'],ulang=r['ulang'],q=r['q'],sebut=me_text or me_lb,sebut_teks=me_text,lb=names,lb_pos=pos,bold=bold,src=[dom(s['url']) for s in src],src_me=me_src,model=h.get('model'),n_char=len(md)))
for f in sorted(glob.glob('raw/google/*.json')):
  r=json.load(open(f));h=r['hasil'] or {}
  items=h.get('items') or []
  ai=[i for i in items if i['type']=='ai_overview']
  aitext=''; refs=[]
  def walk(n):
    global aitext
    if isinstance(n,dict):
      if n.get('type')=='ai_overview_reference': refs.append((n.get('source') or '')+' | '+(n.get('title') or ''))
      for v in n.values(): walk(v)
    elif isinstance(n,list):
      for v in n: walk(v)
  for a in ai: aitext+= (a.get('markdown') or ''); walk(a)
  lp=[e for i in items if i['type']=='local_pack' for e in [i]]
  lp_titles=[i.get('title') for i in items if i['type']=='local_pack']
  org=[i for i in items if i['type']=='organic']
  org_rank=next((i['rank_group'] for i in org if 'estetikadental' in (i.get('website_name') or '')+(i.get('breadcrumb') or '')),None)
  lp_rank=next((k+1 for k,t in enumerate(lp_titles) if ME.search(t or '')),None)
  gg.append(dict(kode=r['kode'],ulang=r['ulang'],q=r['q'],ai=bool(ai),ai_teks=bool(aitext.strip()),ai_sebut=bool(ME.search(aitext)),ai_refs=sorted(set(refs)),ai_me=sorted({u for u in refs if 'estetika' in u.lower()}),ai_text=aitext,lp=lp_titles,lp_rank=lp_rank,org_rank=org_rank,org_top=[(i.get('website_name') or '')+' | '+(i.get('title') or '') for i in org[:10]],types=sorted({i['type'] for i in items})))
json.dump(dict(chatgpt=cg,google=gg),open('olah.json','w'),indent=1,ensure_ascii=False)
print('ChatGPT')
for k in Q:
  rows=[c for c in cg if c['kode']==k]; g=[x for x in gg if x['kode']==k]
  print(f"{k} cg {sum(c['sebut'] for c in rows)}/{len(rows)} pos{[c['lb_pos'] for c in rows]} srcme{sum(bool(c['src_me']) for c in rows)} | G n{len(g)} ai{sum(x['ai_teks'] for x in g)} aisebut{sum(x['ai_sebut'] for x in g)} lp{[x['lp_rank'] for x in g]} org{[x['org_rank'] for x in g]} | {Q[k]['q']}")
print(collections.Counter(c['model'] for c in cg))
