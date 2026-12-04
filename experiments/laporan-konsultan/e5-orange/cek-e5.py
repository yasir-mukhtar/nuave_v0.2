import re,sys
lem=open(sys.argv[1]).read(); rep=open(sys.argv[2]).read()
norm=lambda s: re.sub(r'\s+',' ',s.replace('–','-').replace('sampai','-'))
L=norm(lem)
nums=set(re.findall(r'\d[\d.,]*\d|\d',rep)); bad=[n for n in sorted(nums) if n not in lem]
print('angka tidak ada di lembar:',bad)
qs=[q for line in rep.split("\n") for q in re.findall(r"\"([^\"\n]{12,})\"",line)]
for q in qs:
    if norm(q) not in L: print('KUTIPAN TIDAK ADA:',q[:120])
print('kutipan dicek',len(qs))
ban=[r'\bmutu\b',r'halaman yang tetap',r'di tangan Anda',r'isian pengelola',r'Perkiraan (waktu|beberapa|satu)',r'\d+ / \d+',r'0 dari 0',r'Yang dikerjakan pertama',r'tidak dikerjakan dulu',r'Tiga pekerjaan',r'\bsesi\b',r'\bround\b',r'—',r'ringkasan AI(?! Google)',r'dugaan terkuat, bukan']
for b in ban:
    for m in re.finditer(b,rep): print('KATA TERLARANG',b,'|',rep[max(0,m.start()-60):m.end()+40].replace('\n',' '))
