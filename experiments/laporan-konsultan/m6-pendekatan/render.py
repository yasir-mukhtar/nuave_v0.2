#!/usr/bin/env python3
"""M6 uji gratis 3: model menulis rujukan fakta, kode mengisi angkanya.

    python3 render.py <fakta.json> <naskah-dengan-rujukan.md> > hasil.md

Rujukan: {{kunci}} -> "x dari y"; {{kunci|x}} -> x; {{kunci|y}} -> y.
Laporan ke stderr: rujukan yang tidak dikenal (menahan) dan angka "x dari y"
yang ditulis langsung oleh model di luar rujukan (menahan).
"""
import json
import re
import sys

REF = re.compile(r"\{\{([^}|]+)(?:\|([xy]))?\}\}")


def render(keys, text):
    unknown = []

    def sub(m):
        k, part = m.group(1).strip(), m.group(2)
        if k not in keys:
            unknown.append(k)
            return f"[[?{k}]]"
        x, y = keys[k]
        return str(x) if part == "x" else str(y) if part == "y" else f"{x} dari {y}"

    out = REF.sub(sub, text)
    bare = [m.group(0) for m in re.finditer(r"\d+ dari \d+", REF.sub("", text))]
    return out, unknown, bare


if __name__ == "__main__":
    keys = json.load(open(sys.argv[1]))["keys"]
    out, unknown, bare = render(keys, open(sys.argv[2]).read())
    sys.stdout.write(out)
    refs = len(REF.findall(open(sys.argv[2]).read()))
    print(json.dumps({"rujukan": refs, "tidak_dikenal": unknown, "angka_bebas": bare},
                     ensure_ascii=False), file=sys.stderr)
