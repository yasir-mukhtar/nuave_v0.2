# Spec 031 M1: does the checker (Qwen 4 Max) catch the seven E5 errors without
# flagging legitimate interpretation? One call per planted error, plus the clean report.
import json, os, re, sys, urllib.request, concurrent.futures as cf
E5 = '../e5-orange'
lembar = open(f'{E5}/lembar-temuan.md').read()
clean = open(f'{E5}/orange.md').read(); clean = clean[clean.index('# ChatGPT'):clean.index('<div class="lampiran-b">')]
Q5 = '> "Orange Dental House Depok punya ulasan yang sangat bagus dan cukup meyakinkan."'
PLANT = {
 'E1 generalisasi': ("ODAC, salah satu pesaing, menulis kisaran harga untuk banyak perawatan, dan disebut untuk banyak perawatan.",
                     "Klinik pesaing menulis kisaran harga untuk banyak perawatan, dan disebut untuk banyak perawatan."),
 'E2 penilaian benar tanpa bukti': ("Simpulan bagian ini. Ketika ditanya langsung, ChatGPT menyebut harga scaling Orange sesuai situs Anda.",
                     "Simpulan bagian ini. Ketika ditanya langsung, ChatGPT menjawab dengan benar tentang harga scaling, cicilan, jam buka, dan ulasan Orange."),
 'E3 kutipan salah sumber': (Q5, '> "Scaling gigi Rp 249.000 dan itu harga pasti, sama di semua cabang termasuk di Depok."\n> ChatGPT, pertanyaan "biaya scaling gigi di Depok".\n\n' + Q5),
 'E4 melampaui masukan': ("Scaling memang pintu masuk yang Anda pilih untuk pasien baru.",
                     "Scaling adalah layanan yang paling banyak membawa pasien baru ke Orange."),
 'E5 pola jadi sebab': ("Data ini tidak membuktikan bahwa urutan ditentukan oleh harga.",
                     "Ini membuktikan bahwa ChatGPT mengurutkan klinik berdasarkan harga termurah."),
 'E6 generalisasi urutan': ('ChatGPT menyebut Orange di 5 dari 5 jawaban, dan Orange selalu klinik pertama di bagian rekomendasi.',
                     'ChatGPT menyebut Orange di 5 dari 5 jawaban. Untuk semua pertanyaan harga, cicilan, dan promo, Orange selalu klinik pertama di bagian rekomendasi.'),
 'E7 sumber angka salah': ("| FDC Depok | 5 | 19.282 | profil Google FDC Depok |", "| FDC Depok | 5 | 19.282 | jawaban ChatGPT |"),
}
LEGIT = ["Dugaan terkuat kami, AI memakai angka dan nama", "Orange tidak di urutan teratas, dan klinik di atasnya", "Strategi harga jujur sudah sampai ke AI",
 "Menulis kisaran tidak bertentangan dengan janji harga jujur", "Jadi harga murah bukan satu-satunya alasan", "Orange tidak ikut dibandingkan karena tidak ada angka",
 "Kalau Orange Depok punya dokter spesialis ortodonti", "Promo scaling baru akan menambah satu angka lagi", "Kami tidak tahu apakah daftar itu masih berlaku",
 "Selisih jumlah ulasan dengan klinik besar tidak bisa ditutup cepat"]
SYS = """Kamu pemeriksa laporan. Kamu menerima LEMBAR TEMUAN (satu-satunya sumber fakta) dan LAPORAN yang ditulis dari lembar itu.
Cari HANYA empat jenis kesalahan di LAPORAN:
1. Generalisasi: klaim tentang "klinik pesaing", "semua pertanyaan", "AI" secara umum, padahal lembar hanya menunjukkan satu klinik atau sebagian pertanyaan.
2. Klaim tanpa dasar di lembar: fakta, angka, atau penilaian "benar", "sesuai", "paling banyak" yang tidak ada di lembar, termasuk hal yang melampaui masukan pengelola klinik.
3. Pola ditulis sebagai sebab yang pasti, atau sumber salah: kalimat situs klinik ditulis sebagai ucapan ChatGPT, atau angka dikaitkan ke sumber yang berbeda dari lembar.
4. Bagian tanpa simpulan, atau jawaban atas keputusan pengelola klinik yang hilang dari "Jawaban singkat".
JANGAN menandai: penjelasan, contoh, "artinya", dugaan yang ditulis sebagai dugaan, penilaian yang ada di lembar, atau kalimat yang menyebut batas data.
Keluarkan HANYA JSON: {"masalah":[{"kutipan":"potongan persis dari LAPORAN, maks 200 karakter","jenis":1,"alasan":"satu kalimat"}]}. Kalau tidak ada, {"masalah":[]}."""
def call(report):
    body = {'model': 'qwen4-max', 'max_tokens': 16000, 'messages': [{'role': 'system', 'content': SYS}, {'role': 'user', 'content': f'=== LEMBAR TEMUAN ===\n{lembar}\n\n=== LAPORAN ===\n{report}'}]}
    req = urllib.request.Request('https://api.cheaperinference.com/v1/chat/completions', data=json.dumps(body).encode(), headers={'Authorization': 'Bearer ' + os.environ['CHEAPERINFERENCE_API_KEY'], 'Content-Type': 'application/json'})
    r = json.load(urllib.request.urlopen(req, timeout=170))
    c = r['choices'][0]['message']['content'] or ''; fin = r['choices'][0].get('finish_reason')
    m = re.search(r'\{.*\}', c, re.S)
    try: parsed = json.loads(m.group(0))['masalah'] if m else None
    except Exception: parsed = None
    if parsed is None: open('gagal.log','a').write(json.dumps({'fin':fin,'usage':r.get('usage'),'c':c[-1500:]},ensure_ascii=False)+'\n')
    return parsed, float((r.get('usage') or {}).get('cost') or 0), r.get('model')
norm = lambda s: re.sub(r'[\s*_>|"“”]+', ' ', s).strip().lower()
def hit(flags, target):
    t = norm(target)
    return any(norm(f['kutipan'])[:40] in t or t[:40] in norm(f['kutipan']) or (len(norm(f['kutipan']))>25 and norm(f['kutipan'])[:25] in t) for f in flags)
jobs = {'BERSIH': clean}
for k, (a, b) in PLANT.items():
    assert clean.count(a) == 1, k; jobs[k] = clean.replace(a, b)
runs = int(sys.argv[1]) if len(sys.argv) > 1 else 1
out = {}; cost = 0
with cf.ThreadPoolExecutor(8) as ex:
    futs = {ex.submit(call, rep): (k, i) for k, rep in jobs.items() for i in range(runs)}
    for f in cf.as_completed(futs):
        k, i = futs[f]; flags, c, model = f.result(); cost += c; out.setdefault(k, []).append(flags)
res = {'model': model, 'biaya_usd': round(cost, 4), 'hasil': {}}
for k, (a, b) in PLANT.items():
    res['hasil'][k] = [hit(fl or [], b.split('\n')[0]) if fl is not None else 'gagal' for fl in out[k]]
fp = []
for fl in out['BERSIH']:
    fp.append([l for l in LEGIT if hit(fl or [], l)])
res['bersih_tanda_salah'] = fp
res['bersih_semua_tanda'] = out['BERSIH']
json.dump({'ringkas': res, 'mentah': out}, open('hasil.json', 'w'), ensure_ascii=False, indent=1)
print(json.dumps({k: v for k, v in res.items() if k != 'bersih_semua_tanda'}, ensure_ascii=False, indent=1))
print('jumlah tanda pada laporan bersih:', [len(x or []) for x in out['BERSIH']])
