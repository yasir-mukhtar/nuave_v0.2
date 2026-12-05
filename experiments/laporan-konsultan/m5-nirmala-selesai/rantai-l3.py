# Spec 031: finish the Nirmala report (NV-P93ZQN) from its twice-fixed sheet, L3 to L6.
# A copy of m3-nirmala/rantai.py that starts at L3; checks are advice for the final human-grade read. Every call is
# timed and costed; everything is saved under the output folder.
import json, os, re, sys, time, urllib.request, concurrent.futures as cf
R = '/home/user/nuave_v0.2'; D = sys.argv[1]; OUT = sys.argv[2]; os.makedirs(OUT, exist_ok=True)
aturan = open(f'{R}/.agents/skills/laporan-klinik/aturan-tulis.md').read(); aturan = aturan[aturan.index('Anda menulis laporan'):]
emas = open(f'{R}/docs/content/report/acuan-bahasa/contoh-emas.md').read()
# The phrases the word table now forbids, replaced as the table says (as goldForWriter in the engine).
emas = re.sub(r'(\d+ dari \d+) / \d+', r'\1', emas).replace('mutu', 'kualitas').replace('seberapa banyak yang ada di tangan Anda sendiri', 'seberapa besar kendali Anda').replace('pada hari yang sama', 'pada hari jawaban AI diambil')
kerangka = open(f'{R}/experiments/laporan-konsultan/m2-penyelidik/kerangka-lembar.md').read()
bukti = open(f'{D}/bukti.md').read(); lengkap = json.load(open(f'{D}/lengkap.json'))
peran_src = open(f'{R}/experiments/laporan-konsultan/m2-penyelidik/selidik.py').read()
PERAN = eval(peran_src[peran_src.index('PERAN = ') + 8: peran_src.index('def call')].strip(), {'aturan': aturan, 'emas': emas, 'kerangka': kerangka})
LOG = []
def log(step, sec, usd, extra=None):
    LOG.append({'langkah': step, 'detik': sec, 'usd': round(usd, 4), **(extra or {})}); json.dump(LOG, open(f'{OUT}/log.json', 'w'), indent=1, ensure_ascii=False)
def opus(system_blocks, user, max_tokens, effort='medium'):
    body = {'model': 'claude-opus-5-5', 'max_tokens': max_tokens, 'stream': True, 'thinking': {'type': 'adaptive'}, 'output_config': {'effort': effort}, 'system': system_blocks, 'messages': [{'role': 'user', 'content': user}]}
    req = urllib.request.Request('https://api.anthropic.com/v1/messages', data=json.dumps(body).encode(), headers={'x-api-key': os.environ['NUAVE_ANTHROPIC_API_KEY'], 'anthropic-version': '2023-06-01', 'anthropic-workspace-id': os.environ['NUAVE_ANTHROPIC_WORKSPACE_ID'], 'content-type': 'application/json'})
    t = time.time(); text = []; u = {}
    with urllib.request.urlopen(req, timeout=1200) as resp:
        for line in resp:
            line = line.decode().strip()
            if not line.startswith('data:'): continue
            ev = json.loads(line[5:])
            if ev['type'] == 'message_start': u.update(ev['message']['usage'])
            elif ev['type'] == 'message_delta': u.update(ev.get('usage') or {})
            elif ev['type'] == 'content_block_delta' and ev['delta'].get('type') == 'text_delta': text.append(ev['delta']['text'])
    cost = (u.get('input_tokens', 0) * 4 + u.get('cache_read_input_tokens', 0) * 0.2 + u.get('cache_creation_input_tokens', 0) * 5 + u.get('output_tokens', 0) * 20) / 1e6
    return ''.join(text), round(time.time() - t), cost, u
def ci(model, messages, max_tokens, stream=False):
    body = {'model': model, 'max_tokens': max_tokens, 'messages': messages}
    if model.startswith('glm'): body.update({'reasoning_effort': 'medium', 'stream': True, 'stream_options': {'include_usage': True}})
    req = urllib.request.Request('https://api.cheaperinference.com/v1/chat/completions', data=json.dumps(body).encode(), headers={'Authorization': 'Bearer ' + os.environ['CHEAPERINFERENCE_API_KEY'], 'Content-Type': 'application/json'})
    t = time.time()
    if body.get('stream'):
        c = []; u = {}; fin = None
        with urllib.request.urlopen(req, timeout=1200) as resp:
            for line in resp:
                line = line.decode().strip()
                if not line.startswith('data:') or line[5:].strip() == '[DONE]': continue
                j = json.loads(line[5:]); u = j.get('usage') or u
                for ch in j.get('choices') or []: c.append((ch.get('delta') or {}).get('content') or ''); fin = ch.get('finish_reason') or fin
        tok_in, tok_out = u.get('prompt_tokens', 0), u.get('completion_tokens', 0)
        return ''.join(c), round(time.time() - t), (tok_in * 0.2405 + tok_out * 0.8125) / 1e6, fin
    r = json.load(urllib.request.urlopen(req, timeout=600))
    return r['choices'][0]['message']['content'] or '', round(time.time() - t), float((r.get('usage') or {}).get('cost') or 0), r['choices'][0].get('finish_reason')
SYS_PACK = [{'type': 'text', 'text': PERAN}, {'type': 'text', 'text': '=== PAKET BUKTI ===\n' + bukti, 'cache_control': {'type': 'ephemeral'}}]
def step(name):
    p = f'{OUT}/{name}'
    return open(p).read() if os.path.exists(p) else None
def save(name, text): open(f'{OUT}/{name}', 'w').write(text); return text

lembar = open(f'{OUT}/lembar-temuan.md').read()

QSYS_L2 = """Kamu pemeriksa lembar temuan. Kamu menerima PAKET BUKTI (sumber fakta, disusun kode) dan LEMBAR TEMUAN yang ditulis dari bukti itu. Setiap fakta di lembar diberi nomor bukti dalam kurung siku.
Cari HANYA empat jenis kesalahan di LEMBAR:
1. Generalisasi: klaim tentang "klinik pesaing", "semua pertanyaan", "AI" secara umum, padahal bukti hanya menunjukkan satu klinik atau sebagian pertanyaan.
2. Klaim tanpa dasar di bukti: fakta, angka, atau penilaian "benar", "sesuai" yang tidak didukung bukti bernomornya, termasuk hal yang melampaui masukan pengelola klinik.
3. Pola ditulis sebagai sebab yang pasti, atau sumber salah: kalimat situs ditulis sebagai ucapan ChatGPT, kata Ringkasan AI Google ditulis sebagai kata ChatGPT, atau angka dikaitkan ke sumber yang berbeda.
4. Bagian tanpa simpulan, atau jawaban atas keputusan pengelola klinik yang hilang.
JANGAN menandai: penjelasan, contoh, "artinya", dugaan yang ditulis sebagai dugaan, atau kalimat yang menyebut batas data.
Keluarkan HANYA JSON: {"masalah":[{"kutipan":"potongan persis dari LEMBAR, maks 200 karakter","jenis":1,"alasan":"satu kalimat"}]}. Kalau tidak ada, {"masalah":[]}."""
QSYS_L6 = open(f'{R}/experiments/laporan-konsultan/m1-pemeriksa/uji.py').read().split('SYS = """')[1].split('"""')[0]
def qwen(sysmsg, source_label, source, target_label, target):
    c, sec, usd, fin = ci('qwen4-max', [{'role': 'system', 'content': sysmsg}, {'role': 'user', 'content': f'=== {source_label} ===\n{source}\n\n=== {target_label} ===\n{target}'}], 16000)
    m = re.search(r'\{.*\}', c, re.S)
    try: return json.loads(m.group(0))['masalah'], sec, usd
    except Exception: return None, sec, usd
def qwen2(name, *args):
    p = f'{OUT}/{name}.json'
    if os.path.exists(p): return json.load(open(p))
    with cf.ThreadPoolExecutor(2) as ex: rs = list(ex.map(lambda _: qwen(*args), range(2)))
    flags = []; seen = set()
    for fl, _, _ in rs:
        for f in fl or []:
            k = f['kutipan'][:60]
            if k not in seen: seen.add(k); flags.append(f)
    log(name, max(r[1] for r in rs), sum(r[2] for r in rs), {'tanda': len(flags), 'gagal_urai': sum(r[0] is None for r in rs)})
    json.dump(flags, open(p, 'w'), ensure_ascii=False, indent=1); return flags

# L3 writer, two calls
lembar_penulis = re.sub(r'\s*\[(?:hitungan[^\]]*|[CGH]-[^\]]*)\]', '', lembar)
W = f"{aturan}\n\n=== lembar-temuan.md ===\n\n{lembar_penulis}\n\n=== contoh-emas.md ===\n\n{emas}"
w1 = step('L3-W1.md')
if w1 is None:
    w1, sec, usd, fin = ci('glm-5.3-flash', [{'role': 'user', 'content': W + "\n\n=== TUGAS ===\nTulis bagian pertama laporan saja: judul, paragraf \"Laporan ini menjawab ...\", baris data, bagian 1 (Jawaban singkat), bagian 2 (Posisi klinik Anda), dan bagian 3 (Mengapa hasilnya seperti ini, semua temuan). Berhenti sesudah temuan terakhir."}], 40000)
    save('L3-W1.md', w1); log('L3 W1 penulis bagian 1-3', sec, usd, {'selesai': fin})
w2 = step('L3-W2.md')
if w2 is None:
    w2, sec, usd, fin = ci('glm-5.3-flash', [{'role': 'user', 'content': W + "\n\n=== BAGIAN YANG SUDAH DITULIS ===\n\n" + w1 + "\n\n=== TUGAS ===\nLanjutkan laporan di atas tanpa mengulanginya. Tulis bagian 4 (Siapa yang disebut), bagian 5 (Apa kata AI tentang klinik Anda), bagian 6 (Bagaimana meningkatkan posisi klinik Anda di mata AI, dengan cek ulang), bagian 7 (Hal-hal yang belum menjadi prioritas), Lampiran A, dan judul Lampiran B dengan kalimat pengantarnya."}], 40000)
    save('L3-W2.md', w2); log('L3 W2 penulis bagian 4-7', sec, usd, {'selesai': fin})
draf = step('draf.md') or save('draf.md', w1.strip() + '\n\n' + w2.strip() + '\n')

# L4 code
def kode(lem, rep):
    norm = lambda s: re.sub(r'[\s*_>|"“”,;:·]+', ' ', s.replace('–', '-').replace('sampai', '-')).strip().lower()
    Ln = norm(lem); out = []
    for n in sorted(set(re.findall(r'\d[\d.,]*\d|\d', rep))):
        if n not in lem: out.append({'jenis': 'angka', 'kutipan': n})
    for line in rep.split('\n'):
        for q in re.findall(r'"([^"\n]{12,})"', line):
            if norm(q).rstrip('.') not in Ln: out.append({'jenis': 'kutipan', 'kutipan': q[:160]})
    for b in [r'\bmutu\b', r'halaman yang tetap', r'di tangan Anda', r'isian pengelola', r'\d+ / \d+', r'0 dari 0', r'—', r'pada hari yang sama', r'\bsesi\b']:
        for m in re.finditer(b, rep): out.append({'jenis': 'kata terlarang', 'kutipan': rep[max(0, m.start()-60):m.end()+40]})
    return out
L4 = kode(lembar_penulis, draf); json.dump(L4, open(f'{OUT}/L4-kode.json', 'w'), ensure_ascii=False, indent=1)
l4q = qwen2('L4-qwen', QSYS_L6, 'LEMBAR TEMUAN', lembar_penulis, 'LAPORAN', draf)

# L5 editor
final = step('laporan.md')
if final is None:
    cek = aturan[aturan.index('## 12. Pemindaian akhir'):]
    ed, sec, usd, u = opus([{'type': 'text', 'text': 'Anda penyunting laporan klinik Nuave. Aturan menulis:\n\n' + aturan}], "LEMBAR TEMUAN (sumber fakta):\n\n" + lembar_penulis + "\n\nLAPORAN:\n\n" + draf + "\n\nTanda dari pemeriksaan kode:\n" + json.dumps(L4, ensure_ascii=False) + "\n\nTanda dari pemeriksa model:\n" + json.dumps(l4q, ensure_ascii=False) + "\n\n" + cek + """

Baca seluruh laporan dengan pemindaian akhir di atas. Perbaiki setiap tanda yang benar dan setiap pelanggaran aturan yang Anda temukan, tanpa menambah fakta yang tidak ada di lembar. Keluarkan HANYA JSON: {"ganti":[{"lama":"teks persis dari laporan, cukup panjang supaya unik","baru":"teks pengganti"}]}. Paling banyak 40 pasangan.""", 24000)
    j = json.loads(re.search(r'\{.*\}', ed, re.S).group(0)); final = draf; miss = []
    for g in j.get('ganti', []):
        if final.count(g['lama']) == 1: final = final.replace(g['lama'], g['baru'])
        else: miss.append(g['lama'][:80])
    save('laporan.md', final); json.dump(j, open(f'{OUT}/L5-suntingan.json', 'w'), ensure_ascii=False, indent=1)
    log('L5 penyunting Opus', sec, usd, {'ganti': len(j.get('ganti', [])), 'gagal_terap': len(miss)})

# L6 final check
L6 = kode(lembar_penulis, final); json.dump(L6, open(f'{OUT}/L6-kode.json', 'w'), ensure_ascii=False, indent=1)
l6q = qwen2('L6-qwen', QSYS_L6, 'LEMBAR TEMUAN', lembar_penulis, 'LAPORAN', final)
print(json.dumps(LOG, indent=1, ensure_ascii=False)); print('L4 kode', len(L4), 'L6 kode', len(L6), 'L6 qwen', len(l6q)); print('total USD', round(sum(x['usd'] for x in LOG), 3))
