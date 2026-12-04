# Spec 031 M0: independent text count. For each saved ChatGPT answer, does the
# clinic's own pattern appear in the answer text with image captions removed?
import json, re, sys, collections
d = sys.argv[1]; own = sys.argv[2]
L = lambda k: json.load(open(f'{d}/{k}.json'))[0]['results']
c = collections.Counter()
for r in L('ask-chatgpt'):
    res = json.loads(r['body']).get('result') or {}
    md = re.sub(r'!\[[^\]]*\]\([^)]*\)', '', res.get('markdown') or '')
    if re.search(own, md, re.I): c[r['item'].split('-')[0]] += 1
print(json.dumps(dict(c)))
