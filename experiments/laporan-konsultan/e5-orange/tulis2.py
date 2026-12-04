import json,os,sys,urllib.request,time,concurrent.futures as cf
R='/home/user/nuave_v0.2'
_a=open(R+'/.agents/skills/laporan-klinik/aturan-tulis.md').read(); ins=_a[_a.index('Anda menulis laporan'):].strip()
lembar=open(R+'/experiments/laporan-konsultan/e5-orange/lembar-temuan.md').read()
emas=open(R+'/docs/content/report/acuan-bahasa/contoh-emas.md').read()
user=f"{ins}\n\n=== lembar-temuan.md ===\n\n{lembar}\n\n=== contoh-emas.md ===\n\n{emas}"
out=sys.argv[1]; n=int(sys.argv[2])
def run(i):
    body={'model':'glm-5.3-flash','reasoning_effort':'medium','max_tokens':64000,'stream':True,'stream_options':{'include_usage':True},'messages':[{'role':'user','content':user}]}
    req=urllib.request.Request('https://api.cheaperinference.com/v1/chat/completions',data=json.dumps(body).encode(),headers={'Authorization':'Bearer '+os.environ['CHEAPERINFERENCE_API_KEY'],'Content-Type':'application/json'})
    t=time.time(); c=[]; u={}; fin=None; model=None
    with urllib.request.urlopen(req,timeout=900) as resp:
        for line in resp:
            line=line.decode().strip()
            if not line.startswith('data:'): continue
            d=line[5:].strip()
            if d=='[DONE]': break
            j=json.loads(d); model=j.get('model') or model
            if j.get('usage'): u=j['usage']
            for ch in j.get('choices') or []:
                c.append((ch.get('delta') or {}).get('content') or ''); fin=ch.get('finish_reason') or fin
    c=''.join(c); open(f'{out}/draf-{i}.md','w').write(c)
    return i,round(time.time()-t),u.get('prompt_tokens'),u.get('completion_tokens'),u.get('cost'),model,fin
with cf.ThreadPoolExecutor(n) as ex:
    for x in ex.map(run,range(1,n+1)): print(x)
