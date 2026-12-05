#!/usr/bin/env python3
"""M6 uji gratis 3: model menulis rujukan fakta, kode mengisi angkanya.

    python3 render.py <fakta.json> <naskah-dengan-rujukan.md> > hasil.md

Rujukan: {{kunci}} -> "x dari y"; {{kunci|x}} -> x; {{kunci|y}} -> y.
Laporan ke stderr: rujukan yang tidak dikenal (menahan) dan angka "x dari y"
yang ditulis langsung oleh model di luar rujukan (menahan), dan kata mutlak
("sekali pun", "tidak pernah", "selalu") di kalimat yang rujukannya bukan 0 atau
penuh (menahan).
"""
import json
import re
import sys

# Kata "tidak ada" butuh nilai 0; kata "selalu" butuh nilai penuh.
NONE_WORDS = re.compile(r"sekali pun|tidak pernah|tak pernah|tidak ada satu", re.I)
ALL_WORDS = re.compile(r"selalu|semua jawaban|setiap jawaban", re.I)
ABSOLUTE = re.compile(NONE_WORDS.pattern + "|" + ALL_WORDS.pattern, re.I)
WORDS = "nol|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh"
REF = re.compile(r"\{\{([^}|]+)(?:\|([xy]))?\}\}")


def render(keys, text):
    unknown = []
    absolute = []
    zero = []

    def sub(m):
        k, part = m.group(1).strip(), m.group(2)
        if k not in keys:
            unknown.append(k)
            return f"[[?{k}]]"
        x, y = keys[k]
        if y == 0 and part != "x":
            # "0 dari 0" bukan fakta: Ringkasan AI tidak muncul sama sekali.
            zero.append(k)
            return f"[[penyebut-nol:{k}]]"
        return str(x) if part == "x" else str(y) if part == "y" else f"{x} dari {y}"

    out = REF.sub(sub, text)
    # Kata mutlak harus bersandar pada rujukan bernilai 0 atau penuh.
    for sent in re.split(r"(?<=[.!?])\s+|\n+", text):
        if not ABSOLUTE.search(sent):
            continue
        for m in REF.finditer(sent):
            k = m.group(1).strip()
            if k not in keys:
                continue
            x, y = keys[k]
            need_none, need_all = NONE_WORDS.search(sent), ALL_WORDS.search(sent)
            if y == 0 or (need_none and x != 0) or (need_all and x != y):
                absolute.append(f"{ABSOLUTE.search(sent).group(0)!r} tetapi {k} = {keys[k][0]} dari {keys[k][1]}")
    plain = re.sub(r"rating \d+([.,]\d+)? dari 5", "", REF.sub("", text), flags=re.I)
    bare = [m.group(0) for m in re.finditer(r"\b(\d+|%s) dari (\d+|%s)\b" % (WORDS, WORDS), plain, re.I)]
    return out, unknown, bare, absolute, zero


if __name__ == "__main__":
    keys = json.load(open(sys.argv[1]))["keys"]
    out, unknown, bare, absolute, zero = render(keys, open(sys.argv[2]).read())
    sys.stdout.write(out)
    refs = len(REF.findall(open(sys.argv[2]).read()))
    print(json.dumps({"rujukan": refs, "tidak_dikenal": unknown, "angka_bebas": bare, "kata_mutlak_bertentangan": absolute, "penyebut_nol": zero},
                     ensure_ascii=False), file=sys.stderr)
