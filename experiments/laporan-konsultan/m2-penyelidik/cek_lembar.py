# Spec 031 L2 (code part): every quoted string in the sheet must appear verbatim
# in the evidence (pack or full texts); every evidence id must exist; numbers
# must appear somewhere in the evidence.
import json, re, sys
lembar = open(sys.argv[1]).read(); bukti = open(sys.argv[2]).read(); lengkap = json.load(open(sys.argv[3]))
norm = lambda s: re.sub(r'[\s*_\\]+', ' ', s.replace('–', '-').replace('—', '-').replace('“', '"').replace('”', '"')).strip().lower()
corpus = norm(bukti + '\n' + '\n'.join(lengkap.values()))
masalah = []
qs = [q for line in lembar.split('\n') for q in re.findall(r'"([^"\n]{8,})"', line)]
for q in qs:
    if norm(q).rstrip('.') not in corpus: masalah.append(('kutipan', q[:140]))
ids = set(re.findall(r'\b([CG]-[A-Z]\d-\d|H-\d+)\b', lembar))
for i in ids:
    if i not in lengkap and f'**{i}**' not in bukti and f'### {i} ' not in bukti: masalah.append(('nomor', i))
nums = set(re.findall(r'\d[\d.,]*\d', lembar))
for n in nums:
    if n not in bukti and not any(n in t for t in lengkap.values()): masalah.append(('angka', n))
print(f'{len(qs)} kutipan, {len(ids)} nomor bukti, {len(nums)} angka diperiksa')
for m in masalah: print(m)
