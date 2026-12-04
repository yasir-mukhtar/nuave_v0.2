# Spec 031 region guard (experiment). Hold an order only when the site has a
# readable branch list and nothing on the site points to a branch in the area.
import json, re, sys
AREA = {
 'depok': ['depok', 'margonda', 'beji', 'bojongsari', 'cilodong', 'cimanggis', 'cinere', 'cipayung', 'limo', 'pancoran mas', 'sawangan', 'sukmajaya', 'tapos', 'pekapuran'],
 'jakarta-pusat': ['jakarta pusat', 'gambir', 'sawah besar', 'kemayoran', 'senen', 'cempaka putih', 'menteng', 'tanah abang', 'johar baru'],
}
def guard(fx):
    L = lambda k: json.load(open(f'{fx}/{k}.json'))[0]['results']
    it = json.loads(L('order')[0]['intake_json']); key = it['area']['key']; words = AREA[key]
    sm = json.loads(L('site-map')[0]['body'])['pages']
    branch = [u for u in sm if re.search(r'/(lokasi|cabang|location|locations|clinics?|branch(es)?)(/|$)', u.lower())]
    slug = lambda u: re.sub(r'[-_/]+', ' ', u.lower())
    sp = json.loads(L('site-pages')[0]['body'])
    texts = [(p.get('title') or '') + ' ' + (p.get('text') or '') for p in sp if p['url'] in branch]
    hit_url = [u for u in sm if any(w in slug(u) for w in words)]
    hit_txt = any(any(w in t.lower() for w in words) for t in texts)
    readable = len(branch) >= 2
    hold = readable and not hit_url and not hit_txt
    return {'klinik': it['name'], 'wilayah': it['area']['name'], 'daftar_cabang_terbaca': readable, 'halaman_cabang': len(branch), 'cocok_url': hit_url[:3], 'cocok_teks': hit_txt, 'tahan': hold}
for fx in sys.argv[1:]: print(json.dumps(guard(fx), ensure_ascii=False))
