# Spec 031 L1: the investigator. Call A reads the evidence pack and asks for up
# to 10 full texts; call B writes the findings sheet. The pack is cached.
import json, os, re, sys, time, urllib.request
R = '/home/user/nuave_v0.2'; D = sys.argv[1]; out = sys.argv[2]
aturan = open(f'{R}/.agents/skills/laporan-klinik/aturan-tulis.md').read()
aturan = aturan[aturan.index('Anda menulis laporan'):]
emas = open(f'{R}/docs/content/report/acuan-bahasa/contoh-emas.md').read()
kerangka = open(f'{R}/experiments/laporan-konsultan/m2-penyelidik/kerangka-lembar.md').read()
bukti = open(f'{D}/bukti.md').read(); lengkap = json.load(open(f'{D}/lengkap.json'))
PERAN = """Anda penyelidik Nuave. Tugas Anda menyusun lembar temuan untuk satu laporan AI visibility klinik, dari paket bukti yang disusun kode. Pembaca akhirnya pemilik klinik, dan laporan dibayar Rp249.000, jadi temuan harus tajam, berguna, dan benar.

Cara kerja yang diharapkan, seperti konsultan:
- Cari satu cerita utama yang paling penting bagi pemilik klinik: di pertanyaan mana klinik muncul dan di mana tidak, siapa yang muncul di tempatnya, dan apa yang ditulis AI tentang mereka yang tidak ditulis tentang klinik ini.
- Bandingkan apa yang dikutip AI (situs yang dikutip per jawaban) dengan isi halaman yang dibaca. Cari halaman pesaing yang dikutip untuk pertanyaan tempat klinik ini tidak muncul, dan apa isinya.
- Cocokkan kata AI tentang klinik dengan situs klinik dan masukan pengelola. Cari angka yang tidak konsisten di situs klinik sendiri.
- Jawab keputusan yang sedang ditimbang pengelola dengan bukti.
- Pisahkan yang diamati dari dugaan. Pola bukan sebab. Sebut contoh yang melemahkan dugaan.
- Jangan menghitung sendiri angka baru bila hitungan kode sudah ada. Kalau Anda menghitung dari bukti (misalnya berapa jawaban yang mengutip satu halaman), tulis hitungan itu dengan nomor bukti tiap jawaban.
- Jangan menulis rating atau ulasan klinik sendiri kecuali dikutip dari jawaban AI.
- Halaman yang gagal dibuka jangan diperlakukan seolah dibaca.

Aturan menulis berikut berlaku untuk lembar ini juga, karena penulis akan menyalin kalimatnya.

=== ATURAN MENULIS ===
""" + aturan + "\n\n=== CONTOH EMAS (laporan klinik lain, nama rekaan; tiru caranya, jangan faktanya) ===\n" + emas + "\n\n=== KERANGKA LEMBAR TEMUAN ===\n" + kerangka
def call(user, max_tokens, effort):
    body = {'model': 'claude-opus-5-5', 'max_tokens': max_tokens, 'stream': True, 'thinking': {'type': 'adaptive'}, 'output_config': {'effort': effort},
            'system': [{'type': 'text', 'text': PERAN}, {'type': 'text', 'text': '=== PAKET BUKTI ===\n' + bukti, 'cache_control': {'type': 'ephemeral'}}],
            'messages': [{'role': 'user', 'content': user}]}
    req = urllib.request.Request('https://api.anthropic.com/v1/messages', data=json.dumps(body).encode(), headers={'x-api-key': os.environ['NUAVE_ANTHROPIC_API_KEY'], 'anthropic-version': '2023-06-01', 'anthropic-workspace-id': os.environ['NUAVE_ANTHROPIC_WORKSPACE_ID'], 'content-type': 'application/json'})
    t = time.time(); text = []; usage = {}
    with urllib.request.urlopen(req, timeout=1200) as resp:
        for line in resp:
            line = line.decode().strip()
            if not line.startswith('data:'): continue
            ev = json.loads(line[5:])
            if ev['type'] == 'message_start': usage.update(ev['message']['usage'])
            elif ev['type'] == 'message_delta': usage.update(ev.get('usage') or {})
            elif ev['type'] == 'content_block_delta' and ev['delta'].get('type') == 'text_delta': text.append(ev['delta']['text'])
    u = usage; cost = (u.get('input_tokens', 0) * 4 + u.get('cache_read_input_tokens', 0) * 0.2 + u.get('cache_creation_input_tokens', 0) * 5 + u.get('output_tokens', 0) * 20) / 1e6
    return ''.join(text), round(time.time() - t), u, round(cost, 4)
log = {}
a, sec, u, c = call("""Langkah 1. Baca paket bukti. Tulis singkat (paling banyak 250 kata) cerita utama yang Anda lihat dan temuan yang akan Anda tulis. Lalu, kalau ada jawaban atau halaman yang perlu Anda baca utuh untuk memastikan sebuah temuan, sebut paling banyak 10 nomor bukti di baris terakhir dengan format persis:
MINTA: C-H3-2, G-H1-1, H-4""", 10000, 'medium')
log['A'] = {'detik': sec, 'usage': u, 'usd': c}; open(f'{out}/penyelidik-A.md', 'w').write(a)
m = re.search(r'MINTA:\s*(.+)', a); ids = [x.strip() for x in m.group(1).split(',')][:10] if m else []
susulan = '\n\n'.join(f'=== {i} (teks utuh) ===\n{lengkap[i][:12000]}' for i in ids if i in lengkap)
b, sec, u, c = call(f"""Rencana Anda dari langkah 1:
{a}

Teks utuh yang Anda minta:
{susulan or '(tidak ada)'}

Langkah 2. Tulis lembar temuan lengkap mengikuti kerangka, dalam Markdown. Tulis lembarnya saja.""", 48000, 'medium')
log['B'] = {'detik': sec, 'usage': u, 'usd': c, 'minta': ids}; open(f'{out}/lembar-temuan.md', 'w').write(b)
json.dump(log, open(f'{out}/log-penyelidik.json', 'w'), indent=1); print(json.dumps(log, indent=1)); print(len(b.split()), 'kata')
