#!/usr/bin/env python3
"""M6 uji gratis 1: buku fakta dihitung kode dari data mentah.

Membaca ekspor pesanan (.clinic-fixtures/<id>/, di luar Git) dan menulis
buku fakta: untuk setiap pertanyaan x mesin (ChatGPT, Ringkasan AI Google),
berapa jawaban yang terambil, berapa yang menyebut klinik sendiri (di teks
isi, di kartu, atau hanya di tautan), pesaing yang disebut, dan situs yang
dikutip. Satu fungsi pembersih teks dipakai di mana-mana.

    python3 fakta.py <dir-ekspor> <pola-nama-sendiri> > fakta.json
"""
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

IMAGE = re.compile(r"!\[[^\]]*\]\([^)]*\)")
FOOTNOTE = re.compile(r"\[\[\d+\]\]\([^)]*\)")
LINK = re.compile(r"\[([^\]]*)\]\(([^)]*)\)")
BARE_URL = re.compile(r"https?://\S+|\b[\w.-]+\.(?:com|id|co\.id|net|org|clinic)(?:/\S*)?", re.I)


def rows(d: Path, kind: str):
    f = d / f"{kind}.json"
    if not f.exists():
        return []
    return json.loads(f.read_text())[0]["results"]


def split_text(markdown: str):
    """Teks isi (tanpa gambar, tanpa tautan, tanpa alamat situs) dan teks tautan."""
    t = IMAGE.sub(" ", markdown or "")
    t = FOOTNOTE.sub(" ", t)
    links = [m.group(1) for m in LINK.finditer(t)]
    urls = [m.group(2) for m in LINK.finditer(t)]
    body = LINK.sub(" ", t)
    body = BARE_URL.sub(" ", body)
    body = re.sub(r"\\([:.\-!#*_()])", r"\1", body)
    return body, " ".join(links), urls


def domain(url: str) -> str:
    m = re.match(r"https?://(?:www\.)?([^/?#]+)", url or "")
    return m.group(1).lower() if m else ""


def build(d: Path, own_pattern: str):
    own = re.compile(own_pattern, re.I)
    questions = json.loads(rows(d, "questions")[0]["body"])["questions"]
    qtext = {q["code"]: q["text"] for q in questions}
    named = {q["code"]: q["named"] for q in questions}
    brands = json.loads(rows(d, "brands")[0]["body"])["brands"]
    comp = [(b["brand"], re.compile(b["pattern"], re.I)) for b in brands if b["pattern"] != json.loads(rows(d, "brands")[0]["body"])["own"]]

    cells = defaultdict(lambda: {"answers": 0, "own_body": 0, "own_link_only": 0, "own_card": 0,
                                 "own_any": 0, "brands": Counter(), "cited": Counter(), "first": Counter(), "ids": defaultdict(list)})
    answers = {}
    for r in rows(d, "ask-chatgpt"):
        code, rep = r["item"].rsplit("-", 1)
        res = json.loads(r["body"]).get("result")
        if not res:
            continue
        aid = f"C-{code}-{rep}"
        # Seluruh jawaban (teks, tabel, daftar). Versi pertama skrip ini hanya
        # membaca potongan chat_gpt_text dan melewatkan 34 tabel harga.
        md = res.get("markdown") or ""
        body, linktext, urls = split_text(md)
        cards = [e.get("title") or "" for i in res.get("items") or [] if i["type"] == "chat_gpt_local_businesses" for e in i.get("items") or []]
        ents = [e.get("title") or "" for e in res.get("brand_entities") or []]
        cited = sorted({domain(u) for u in urls if domain(u)} | {domain(s.get("url")) for s in res.get("sources") or [] if s.get("url")})
        in_body = bool(own.search(body))
        in_card = any(own.search(c) for c in cards)
        in_link = bool(own.search(linktext)) or any(own.search(u) for u in urls)
        c = cells[("chatgpt", code)]
        c["answers"] += 1
        c["own_body"] += in_body
        c["own_card"] += in_card
        # Definisi "disebut" (30-pendekatan.md): nama di isi jawaban saja. Kartu peta
        # dan label tautan dihitung terpisah, tidak masuk angka utama.
        c["own_any"] += in_body
        c["own_link_only"] += (in_link and not in_body)
        pos = {}
        for name, pat in comp + [("__own__", own)]:
            m = pat.search(body)
            if m:
                pos[name] = m.start()
            if name != "__own__" and m:
                c["brands"][name] += 1
        if pos:
            c["first"][min(pos, key=pos.get)] += 1
        for dm in cited:
            c["cited"][dm] += 1
            c["ids"][dm].append(aid)
        if in_body:
            c["ids"]["__own__"].append(aid)
        answers[aid] = {"body": body, "cited": cited, "own": in_body, "entities": ents}

    for r in rows(d, "ask-google"):
        code, rep = r["item"].rsplit("-", 1)
        res = json.loads(r["body"]).get("result")
        if not res:
            continue
        aid = f"G-{code}-{rep}"
        aio = [i for i in res.get("items") or [] if i["type"] == "ai_overview"]
        c = cells[("google_aio", code)]
        c["answers"] += 1  # pencarian terambil
        if not aio:
            continue
        c.setdefault("aio_shown", 0)
        c["aio_shown"] = c.get("aio_shown", 0) + 1
        md = "".join(i.get("markdown") or "" for i in aio)
        body, linktext, urls = split_text(md)
        refs = [domain(x.get("url")) for i in aio for x in i.get("references") or [] if x.get("url")]
        in_body = bool(own.search(body))
        c["own_body"] += in_body
        c["own_any"] += in_body
        c["own_link_only"] += (not in_body) and (bool(own.search(linktext)) or any(own.search(u) for u in urls))
        for name, pat in comp:
            if pat.search(body):
                c["brands"][name] += 1
        for dm in sorted(set(refs)):
            c["cited"][dm] += 1
            c["ids"][dm].append(aid)
        if in_body:
            c["ids"]["__own__"].append(aid)
        answers[aid] = {"body": body, "cited": sorted(set(refs)), "own": in_body}

    out = []
    for (engine, code), c in sorted(cells.items(), key=lambda x: (x[0][0], list(qtext).index(x[0][1]))):
        out.append({
            "engine": engine, "code": code, "question": qtext[code], "named": named[code],
            "answers": c["answers"], "aio_shown": c.get("aio_shown"),
            "own_any": c["own_any"], "own_body": c["own_body"], "own_card": c["own_card"],
            "own_link_only": c["own_link_only"],
            "brands": dict(c["brands"].most_common()), "cited": dict(c["cited"].most_common()),
            "first": dict(c["first"].most_common()),
            "ids": {k: v for k, v in c["ids"].items()},
        })
    return {"cells": out, "answers": answers, "questions": qtext, "keys": keys(out)}


def keys(cells):
    """Kamus fakta: kunci -> [x, y]. Satu-satunya sumber angka di laporan."""
    k = {}
    agg = defaultdict(lambda: [0, 0])
    for c in cells:
        e, q = ("chatgpt" if c["engine"] == "chatgpt" else "google"), c["code"]
        y = c["answers"] if e == "chatgpt" else (c["aio_shown"] or 0)
        grp = "bernama" if c["named"] else "tanpa_nama"
        if e == "google":
            k[f"google.{q}.muncul"] = [c["aio_shown"] or 0, c["answers"]]
        k[f"{e}.{q}.sendiri"] = [c["own_any"], y]
        a = agg[f"{e}.{grp}.sendiri"]; a[0] += c["own_any"]; a[1] += y
        a = agg[f"{e}.{grp}.pertanyaan_sendiri"]; a[0] += c["own_any"] > 0; a[1] += 1
        if e == "chatgpt":
            k[f"chatgpt.{q}.kartu_sendiri"] = [c["own_card"], y]
            k[f"chatgpt.{q}.pertama:Nirmala"] = [c["first"].get("__own__", 0), y]
        for b, n in c["brands"].items():
            k[f"{e}.{q}.merek:{b}"] = [n, y]
            a = agg[f"{e}.{grp}.merek:{b}"]; a[0] += n
        for b, n in c["first"].items():
            if b != "__own__":
                k[f"{e}.{q}.pertama:{b}"] = [n, y]
        for d, n in c["cited"].items():
            k[f"{e}.{q}.situs:{d}"] = [n, y]
            a = agg[f"{e}.{grp}.situs:{d}"]; a[0] += n
    tot = {g: agg[f"{e}.{g}.sendiri"][1] for e in ("chatgpt", "google") for g in ("bernama", "tanpa_nama")}
    for key, (x, y) in agg.items():
        e, g = key.split(".")[:2]
        if ".merek:" in key or ".situs:" in key:
            y = agg[f"{e}.{g}.sendiri"][1]
        k[key] = [x, y]
    return k


if __name__ == "__main__":
    book = build(Path(sys.argv[1]), sys.argv[2])
    json.dump(book, sys.stdout, ensure_ascii=False, indent=1)
