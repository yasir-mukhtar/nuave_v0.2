"""Fakta situs dihitung kode, tanpa model.

usage: python3 situs.py <folder-klinik>
Membaca mentah/situs/tanpa-js/*.html (halaman apa adanya, tanpa JavaScript)
dan mentah/situs/dengan-js/*.txt (teks setelah JavaScript berjalan, hanya halaman utama).
Keluaran: fakta-situs.json
"""
import json, re, os, sys, html, glob, collections

D = sys.argv[1].rstrip('/')
HARI = r'(senin|selasa|rabu|kamis|jumat|jum\'at|sabtu|minggu|mo|tu|we|th|fr|sa|su)'
JAM = r'\d{1,2}[.:]\d{2}'


def teks_dari_html(s):
    t = re.sub(r'<(script|style|noscript|svg)\b.*?</\1>', ' ', s, flags=re.S | re.I)
    t = re.sub(r'<(br|/p|/h\d|/li|/div|/tr)[^>]*>', '\n', t, flags=re.I)
    t = html.unescape(re.sub(r'<[^>]+>', ' ', t))
    t = re.sub(r'[ \t]+', ' ', t)
    return re.sub(r'\n\s*\n+', '\n', t)


def ldjson(s):
    out = []
    for blok in re.findall(r'<script[^>]*ld\+json[^>]*>(.*?)</script>', s, re.S):
        try:
            d = json.loads(blok)
        except Exception:
            continue
        for g in (d.get('@graph') if isinstance(d, dict) and '@graph' in d else [d]):
            if isinstance(g, dict):
                out.append(g)
    return out


halaman = {}
for f in sorted(glob.glob(f'{D}/mentah/situs/tanpa-js/*.html')):
    s = open(f, errors='ignore').read()
    nama = os.path.basename(f)[:-5]
    judul = html.unescape((re.findall(r'<title[^>]*>(.*?)</title>', s, re.S) or [''])[0]).strip()
    teks = teks_dari_html(s)
    halaman[nama] = dict(judul=judul, teks=teks, ld=ldjson(s), html=s)

# --- jenis halaman ---
artikel = [n for n, h in halaman.items() if any('BlogPosting' in str(g.get('@type')) or 'Article' == g.get('@type') for g in h['ld'])]
kata_harga = re.compile(r'\b(harga|biaya|tarif|price|pricelist)\b', re.I)
halaman_harga = [n for n, h in halaman.items() if n not in artikel and kata_harga.search(h['judul'] + ' ' + n.replace('_', ' '))]

# --- harga dalam rupiah: kalimat yang memuat Rp, per halaman ---
harga = collections.defaultdict(list)
for n, h in halaman.items():
    # pecah per kalimat; titik di antara angka (pemisah ribuan) bukan akhir kalimat
    kalimat = re.split(r'(?<!\d)\.(?!\d)|\n', h['teks'])
    for kal in kalimat:
        if not re.search(r'Rp\s?\d', kal):
            continue
        kal = re.sub(r'\s+', ' ', kal).strip()[:240]
        if kal not in harga[n]:
            harga[n].append(kal)

# --- jam buka: setiap versi tulisan yang memuat nama hari dan jam ---
versi_jam = collections.defaultdict(set)
for n, h in halaman.items():
    for baris in h['teks'].split('\n'):
        b = baris.strip()
        jamnya = re.search(JAM, b) or re.search(r'\b(tutup|libur|perjanjian|appointment|24 jam)\b', b, re.I)
        if re.search(rf'\b{HARI}\b', b, re.I) and jamnya and len(b) < 160 and not re.search(r'\b20\d\d\b', b):
            versi_jam[re.sub(r'\s+', ' ', b)].add(n)
    # baris jam yang terpisah dari nama hari (mis. "Senin - Sabtu: 09.00 - 20.00" ditulis di dua baris)
    for m in re.finditer(rf'({HARI}[^\n]{{0,40}})\n\s*({JAM}[^\n]{{0,30}})', h['teks'], re.I):
        versi_jam[re.sub(r'\s+', ' ', m.group(1) + ' ' + m.group(3))].add(n)
jam_buka = sorted(([v, len(hs), sorted(hs)[:3]] for v, hs in versi_jam.items()), key=lambda x: -x[1])

# --- data terstruktur ---
jenis_ld = collections.Counter(str(g.get('@type')) for h in halaman.values() for g in h['ld'])
ld_klinik = None
for h in halaman.values():
    for g in h['ld']:
        t = str(g.get('@type'))
        if any(k in t for k in ('MedicalClinic', 'Dentist', 'LocalBusiness', 'MedicalBusiness')):
            ld_klinik = {k: g.get(k) for k in ('@type', 'name', 'telephone', 'openingHours', 'openingHoursSpecification', 'address', 'priceRange') if g.get(k)}
            break
    if ld_klinik:
        break

# --- gambar di bagian asuransi/rekanan: berapa logo, dan apakah teks alternatifnya bermakna ---
logo = {}
for n, h in halaman.items():
    s = h['html']
    for m in re.finditer(r'(asuransi|rekanan|insurance|partner)', s, re.I):
        seg = s[m.start(): m.start() + 20000]
        imgs = re.findall(r'<img[^>]*>', seg)
        alts = [(re.findall(r'alt="([^"]*)"', i) or [''])[0] for i in imgs]
        srcs = [(re.findall(r'src="([^"]+)"', i) or [''])[0] for i in imgs]
        # ambil rangkaian logo berurutan dari satu pustaka gambar (mis. slider)
        kelas = [(re.findall(r'class="([^"]*)"', i) or [''])[0] for i in imgs]
        if not imgs:
            continue
        k0 = kelas[0]
        seri = [(a, s_) for a, s_, k in zip(alts, srcs, kelas) if k == k0]
        if len(seri) >= 5:
            logo[n] = dict(jumlah=len(seri), alt_bermakna=sum(1 for a, _ in seri if re.search(r'[a-zA-Z]{3,}', a or '') and not re.fullmatch(r'\s*\d+\s*', a or '')),
                          contoh_alt=[a for a, _ in seri[:5]], gambar=[s_ for _, s_ in seri])
            break

# --- isi yang hanya muncul dengan JavaScript ---
hanya_js = {}
for f in glob.glob(f'{D}/mentah/situs/dengan-js/*.txt'):
    nama = os.path.basename(f)[:-4]
    js = open(f, errors='ignore').read()
    if nama not in halaman:
        continue
    tanpa = halaman[nama]['teks']
    baris_js = {re.sub(r'\s+', ' ', b).strip() for b in js.split('\n') if len(b.strip()) > 12}
    bukan_isi = ('URL ', 'STATUS ', 'TITLE ', 'http', '{', 'tel:', 'mailto:', '---')
    hilang = sorted(b for b in baris_js if b not in re.sub(r'\s+', ' ', tanpa) and not b.startswith(bukan_isi) and 'copyright' not in b.lower())
    if len(hilang) >= 3:
        hanya_js[nama] = dict(jumlah_baris=len(hilang), contoh=hilang[:8])

# --- kata yang ada atau tidak ada di seluruh situs ---
semua = '\n'.join(h['teks'] for h in halaman.values()).lower()
kata = {w: (w.lower() in semua) for w in json.load(open(f'{D}/klinik.json')).get('kata_dicek', ['cicilan', 'harga', 'asuransi', 'promo', 'booking', 'reservasi'])}

fakta = dict(
    jumlah_halaman=len(halaman), jumlah_artikel=len(artikel),
    halaman_harga=halaman_harga, harga_rupiah={n: v for n, v in harga.items() if v},
    jam_buka_versi=jam_buka, data_terstruktur_jenis=jenis_ld.most_common(), data_terstruktur_klinik=ld_klinik,
    logo_asuransi=logo, isi_hanya_dengan_javascript=hanya_js, kata_di_situs=kata,
)
json.dump(fakta, open(f'{D}/fakta-situs.json', 'w'), ensure_ascii=False, indent=1)
ringkas = dict(fakta); ringkas['logo_asuransi'] = {n: {k: v for k, v in x.items() if k != 'gambar'} for n, x in logo.items()}
print(json.dumps(ringkas, ensure_ascii=False, indent=1)[:5000])
