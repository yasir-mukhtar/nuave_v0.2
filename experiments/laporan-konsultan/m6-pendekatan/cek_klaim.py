#!/usr/bin/env python3
"""M6 uji gratis 2: seberapa banyak angka "x dari y" yang ditulis bebas oleh
model bisa dicocokkan kode dengan buku fakta, dan berapa yang salah.

    python3 cek_klaim.py <fakta.json> <teks.md> [nama-sendiri-regex]

Setiap kalimat yang memuat "N dari M" dicoba dipetakan ke satu sel buku fakta:
pertanyaan (dari teks pertanyaan dalam tanda kutip atau kodenya), mesin
(ChatGPT atau Ringkasan AI Google), dan subjek (klinik sendiri, pesaing, atau
situs yang dikutip). Hasil: COCOK, SELISIH, atau TIDAK-TERPETAKAN.
"""
import json
import re
import sys

NUM = re.compile(r"(\d+) dari (\d+)")


def sentences(text):
    text = re.sub(r"\s+", " ", text)
    return re.split(r"(?<=[.!?])\s+(?=[A-Z\"“])", text)


def main():
    book = json.load(open(sys.argv[1]))
    text = open(sys.argv[2]).read()
    own = re.compile(sys.argv[3] if len(sys.argv) > 3 else r"\bnirmala\b", re.I)
    cells = {(c["engine"], c["code"]): c for c in book["cells"]}
    qs = book["questions"]
    brands = set()
    for c in book["cells"]:
        brands.update(c["brands"])
    out = []
    for s in sentences(text):
        for m in NUM.finditer(s):
            x, y = int(m.group(1)), int(m.group(2))
            # Kalimat lokal: potongan sekitar angka (klausa)
            clause = s[max(0, m.start() - 160): m.end() + 60]
            codes = [code for code, q in qs.items() if q.lower() in clause.lower()]
            codes += re.findall(r"\b([TPHALN]\d)\b", clause)
            codes = list(dict.fromkeys(codes))
            eng = None
            before = s[: m.start()]
            ic, ig = before.rfind("ChatGPT"), max(before.rfind("Ringkasan AI Google"), before.rfind("Google"))
            if ic >= 0 or ig >= 0:
                eng = "chatgpt" if ic > ig else "google_aio"
            subj = None
            near = s[max(0, m.start() - 120): m.start()]
            hits = [b for b in brands if re.search(re.escape(b.split()[0]), near, re.I)]
            if own.search(near):
                subj = ("own", None)
            elif re.search(r"mengutip|dikutip", near):
                dm = re.findall(r"([a-z0-9-]+\.(?:com|id|co\.id))", near)
                subj = ("site", dm[-1]) if dm else None
            elif hits:
                subj = ("brand", hits[-1])
            status, expect = "TIDAK-TERPETAKAN", None
            if eng and subj and len(codes) == 1:
                c = cells.get((eng, codes[0]))
                if c:
                    if subj[0] == "own":
                        expect = (c["own_any"], c["answers"] if eng == "chatgpt" else c["aio_shown"] or 0)
                    elif subj[0] == "brand":
                        expect = (c["brands"].get(subj[1], 0), c["answers"] if eng == "chatgpt" else c["aio_shown"] or 0)
                    elif subj[0] == "site":
                        n = sum(v for k, v in c["cited"].items() if subj[1] in k)
                        expect = (n, c["answers"] if eng == "chatgpt" else c["aio_shown"] or 0)
                    status = "COCOK" if expect == (x, y) else "SELISIH"
            out.append({"klaim": f"{x} dari {y}", "status": status, "harap": expect,
                        "mesin": eng, "subjek": subj, "kode": codes, "konteks": clause.strip()})
    json.dump(out, sys.stdout, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
