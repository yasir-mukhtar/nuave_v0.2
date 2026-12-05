# Spec 031 rencana 1: does a streamed Qwen 4 Max call stay alive while it thinks long
# (the non-streamed L2 checker got 524 after ~125 s)? One call on the M3 Nirmala sheet.
import json, os, time, urllib.request, sys
R = '/home/user/nuave_v0.2/experiments/laporan-konsultan'
sheet = open(f'{R}/m3-nirmala/hasil/lembar-temuan.md').read()
system = ("Kamu pemeriksa lembar temuan. Cari HANYA: 1 generalisasi, 2 klaim tanpa dasar, "
          "3 pola ditulis sebagai sebab pasti, 4 bagian tanpa simpulan. Periksa setiap kalimat "
          "dengan sangat teliti dan pikirkan panjang. Keluarkan HANYA JSON "
          '{"masalah":[{"kutipan":"...","jenis":1,"alasan":"..."}]}.')
body = {"model": "qwen4-max", "messages": [{"role": "system", "content": system},
        {"role": "user", "content": "=== LEMBAR TEMUAN ===\n" + sheet * 2}],
        "max_tokens": 16000, "stream": True, "stream_options": {"include_usage": True},
        "reasoning_effort": "medium"}
req = urllib.request.Request('https://api.cheaperinference.com/v1/chat/completions',
    data=json.dumps(body).encode(), headers={'Authorization': 'Bearer ' + os.environ['CHEAPERINFERENCE_API_KEY'],
    'Content-Type': 'application/json'})
t0 = time.time(); first = None; kinds = {}; gaps = []; last = t0; text = ''; usage = None; status = None
try:
    with urllib.request.urlopen(req, timeout=400) as resp:
        status = resp.status
        for raw in resp:
            now = time.time(); gaps.append(now - last); last = now
            line = raw.decode('utf-8', 'replace').strip()
            if not line.startswith('data:'): continue
            if first is None: first = now - t0
            data = line[5:].strip()
            if data == '[DONE]': break
            try: j = json.loads(data)
            except Exception: continue
            for c in j.get('choices') or []:
                for k, v in (c.get('delta') or {}).items():
                    if v: kinds[k] = kinds.get(k, 0) + 1
                text += (c.get('delta') or {}).get('content') or ''
            usage = j.get('usage') or usage
except Exception as e:
    print('ERROR', type(e).__name__, e, 'after', round(time.time() - t0), 's')
print(json.dumps({'status': status, 'detik': round(time.time() - t0, 1), 'byte_pertama': first and round(first, 1),
    'jeda_terlama': round(max(gaps or [0]), 1), 'jenis_delta': kinds, 'usage': usage, 'jawaban_awal': text[:200]}, ensure_ascii=False, indent=1))
