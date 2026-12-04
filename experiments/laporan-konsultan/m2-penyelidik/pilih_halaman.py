# Spec 031 D3: choose competitor pages by code. For each unnamed question, the
# competitor site cited most often; then up to 6 distinct pages ranked by how
# many questions cite them (ties: total answers citing).
import json, re, sys, collections
fx = sys.argv[1]; own = sys.argv[2]
L = lambda k: json.load(open(f'{fx}/{k}.json'))[0]['results']
SKIP = ('google.', 'youtube.', 'facebook.', 'instagram.', 'tiktok.', 'wikipedia.', 'alodokter.', 'hdmall.', 'caribisnis.', 'idalamat.', 'calina.', 'halodoc.', 'imdent.', 'mediasehat.', 'hellosehat.', 'lynk.id')
by_q = collections.defaultdict(collections.Counter)
for r in L('ask-chatgpt'):
    code = r['item'].split('-')[0]
    if code.startswith('N'): continue
    res = json.loads(r['body']).get('result') or {}
    urls = {re.sub(r'://www\.', '://', re.sub(r'\?.*$', '', s.get('url') or '')).rstrip('/') for s in res.get('sources') or []}
    for u in urls:
        if not u or own in u or any(x in u for x in SKIP): continue
        by_q[code][u] += 1
score = collections.defaultdict(lambda: [0, 0])
for code, c in by_q.items():
    for u, n in c.most_common(2):
        score[u][0] += 1; score[u][1] += n
picked = sorted(score, key=lambda u: (-score[u][0], -score[u][1], u))[:8]
print(json.dumps([{'url': u, 'pertanyaan': score[u][0], 'jawaban': score[u][1], 'untuk': [c for c in by_q if u in dict(by_q[c].most_common(2))]} for u in picked], indent=1))
