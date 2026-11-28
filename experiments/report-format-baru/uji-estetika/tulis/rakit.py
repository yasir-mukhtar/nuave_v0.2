import re,json,sys
lib={}
for m in re.finditer(r'^### (\S+)\n(.*?)(?=\n### |\Z)',open('pustaka.md').read(),re.S|re.M): lib[m.group(1)]=m.group(2).strip()
data=json.load(open('data.json'))
def isi(t):
  def f(m):
    k=m.group(1)
    if k not in data: sys.exit('isian hilang '+k)
    return data[k]
  return re.sub(r'\{([a-z_0-9]+)\}',f,t)
s=open('kerangka.md').read()
s=re.sub(r'\{\{P:([\w-]+)\}\}',lambda m: isi(lib[m.group(1)]),s)
open('rakitan.md','w').write(s)
# with tables
tab={m.group(1):m.group(2).strip() for m in re.finditer(r'@@(TB\d+)\n(.*?)(?=\n@@|\Z)',open('../tabel.md').read(),re.S)}
open('rakitan-tabel.md','w').write(re.sub(r'\{\{TABEL:(TB\d+)\}\}',lambda m:tab[m.group(1)],s))
print('ok',len(s.split()))
