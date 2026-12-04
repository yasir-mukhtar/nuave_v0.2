# Spec 031 D3: the clinic's own pages to read (cited by AI, plus pages with
# prices from the site reading), and third-party pages cited for named questions.
import json, re, sys, collections
fx, own, area = sys.argv[1], sys.argv[2], sys.argv[3].lower()
L = lambda k: json.load(open(f'{fx}/{k}.json'))[0]['results']
norm = lambda u: re.sub(r'://www\.', '://', re.sub(r'\?.*$', '', u or '')).rstrip('/')
cited, named3 = collections.Counter(), collections.Counter()
for r in L('ask-chatgpt'):
    res = json.loads(r['body']).get('result') or {}
    for u in {norm(s.get('url')) for s in res.get('sources') or []}:
        if own in u: cited[u] += 1
        elif r['item'].startswith('N') and not re.search(r'google\.|youtube\.|facebook\.|instagram\.', u): named3[u] += 1
pages = [u for u, _ in cited.most_common(8)]
sp = json.loads(L('site-pages')[0]['body'])
priced = sorted(((area in (p.get('text') or '').lower(), len(re.findall(r'Rp\s?\d[\d.]{3,}', p.get('text') or '')), norm(p['url'])) for p in sp), reverse=True)
pages += [u for a, n, u in priced if n >= 2 and u not in pages][:4]
pages += [u for u, _ in named3.most_common(3)]
print('\n'.join(pages))
