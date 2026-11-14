#!/usr/bin/env python3
"""Builds ../index.html: one self-contained file with the three hero directions.

Run from anywhere:  python3 experiments/landing-hero-benchmark/src/build.py

It inlines styles.css, the Geist files the repo already ships, the clinic
miniatures from public/landing/ and the Tabler icons in ./icons, and writes the
conversation of each clinic tab into each direction's markup. No dependencies.
"""
import base64
import html
import re
from pathlib import Path

SRC = Path(__file__).resolve().parent
ROOT = SRC.parents[2]
FONTS = ROOT / "src" / "assets" / "fonts" / "report"
IMAGES = ROOT / "public" / "landing"

# The conversations are placeholders for this exploration. The tab names wait
# for WORK-52 and the final words for WORK-54. Clinic names are made up and
# have NOT been checked against real clinics yet.
TABS = [
    {
        "key": "kecantikan",
        "label": "Kecantikan",
        "icon": "flower",
        "q": "klinik kecantikan di jaksel yang bagus buat bekas jerawat? yang buka sabtu",
        "lead": "Beberapa klinik di Jakarta Selatan yang sering direkomendasikan:",
        "sentence": "Untuk bekas jerawat di Jakarta Selatan, klinik yang sering direkomendasikan antara lain",
        "clinics": [
            ("Klinik Lumera", "laser bekas jerawat oleh dokter"),
            ("Aruna Skin Center", "buka Sabtu sampai sore"),
            ("Derma Kirana", "harga jelas sejak konsultasi"),
        ],
    },
    {
        "key": "gigi",
        "label": "Gigi",
        "icon": "dental",
        "q": "rekomendasi klinik gigi di bandung buat pasang behel dong, yang ga terlalu mahal",
        "lead": "Beberapa klinik gigi di Bandung yang sering disebut untuk behel:",
        "sentence": "Untuk pasang behel di Bandung, klinik gigi yang sering disebut antara lain",
        "clinics": [
            ("Klinik Gigi Sekar", "behel oleh dokter gigi spesialis"),
            ("Lentera Dental Care", "biaya behel bisa dicicil"),
            ("Klinik Gigi Nawa", "buka sampai malam"),
        ],
    },
    {
        "key": "kulit",
        "label": "Kulit",
        "icon": "droplet",
        "q": "jerawat hormonal parah, enaknya ke klinik kulit mana ya di jaksel?",
        "lead": "Beberapa klinik kulit di Jakarta Selatan yang sering direkomendasikan:",
        "sentence": "Untuk jerawat hormonal di Jakarta Selatan, klinik kulit yang sering direkomendasikan antara lain",
        "clinics": [
            ("Klinik Kulit Sagara", "ditangani dokter spesialis kulit"),
            ("Dermata Clinic", "bisa konsultasi online dulu"),
            ("Klinik Kulit Mayana", "jadwal dokter tertera di website"),
        ],
    },
]

THUMBS = ["clinic-a", "clinic-b", "clinic-c"]
E = html.escape


def data_uri(path: Path, mime: str) -> str:
    return f"data:{mime};base64,{base64.b64encode(path.read_bytes()).decode()}"


def icon(name: str) -> str:
    return f'<svg class="ic" aria-hidden="true"><use href="#i-{name}"/></svg>'


def sprite() -> str:
    symbols = []
    for file in sorted((SRC / "icons").glob("*.svg")):
        paths = re.findall(r"<path[^>]*/>", file.read_text())
        paths = [p for p in paths if 'stroke="none"' not in p]
        symbols.append(
            f'<symbol id="i-{file.stem}" viewBox="0 0 24 24">{"".join(paths)}</symbol>'
        )
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" style="display:none" aria-hidden="true">'
        + "".join(symbols)
        + "</svg>"
    )


def radios(arah: str) -> str:
    out = []
    for i, tab in enumerate(TABS, start=1):
        checked = " checked" if i == 1 else ""
        out.append(
            f'<input class="r r{i}" type="radio" name="tab-{arah}" id="{arah}{i}" '
            f'aria-label="{E(tab["label"])}"{checked}>'
        )
    return "".join(out)


def tabs(arah: str) -> str:
    return "".join(
        f'<label class="tab t{i}" for="{arah}{i}">{icon(tab["icon"])}{E(tab["label"])}</label>'
        for i, tab in enumerate(TABS, start=1)
    )


def thumb(i: int) -> str:
    return f'<span class="thumb"><i class="timg timg--{THUMBS[i]}"></i></span>'


SLOT = (
    '<p class="slot s s--pop" style="--d:{d}"><span class="slot__thumb" aria-hidden="true">?</span>'
    '<span class="slot__label">Klinik Anda?</span></p>'
)


def panels_a() -> str:
    out = []
    for n, tab in enumerate(TABS, start=1):
        rows = "".join(
            f'<li class="result s" style="--d:{1150 + 250 * i}">{thumb(i)}'
            f'<span class="result__text"><span class="result__name">{E(name)}</span>'
            f'<span class="result__why">{E(why)}</span></span></li>'
            for i, (name, why) in enumerate(tab["clinics"])
        )
        out.append(
            f'<div class="panel thread p{n}">'
            f'<p class="bubble s" style="--d:150">{E(tab["q"])}</p>'
            f'<p class="lead s" style="--d:900">{E(tab["lead"])}</p>'
            f'<ul class="results">{rows}</ul>'
            f"{SLOT.format(d=2200)}</div>"
        )
    return "".join(out)


def panels_b() -> str:
    out = []
    for n, tab in enumerate(TABS, start=1):
        rows = "".join(
            f'<li class="mention s" style="--d:{1150 + 250 * i}">{thumb(i)}'
            f'<span class="mention__text"><span class="mention__name"><mark>{E(name)}</mark></span>'
            f'<span class="mention__why">{E(why)}</span></span>'
            f'<span class="tag">{icon("check")}<span>Disebut AI</span></span></li>'
            for i, (name, why) in enumerate(tab["clinics"])
        )
        out.append(
            f'<div class="panel body p{n}">'
            f'<p class="q s" style="--d:150">{E(tab["q"])}</p>'
            f'<p class="a-lead s" style="--d:900">{E(tab["lead"])}</p>'
            f'<ul class="mentions">{rows}</ul>'
            f"{SLOT.format(d=2300)}</div>"
        )
    return "".join(out)


def panels_c() -> str:
    out = []
    for n, tab in enumerate(TABS, start=1):
        chips = [
            f'<span class="chip s" style="--d:{1250 + 280 * i}">'
            f'<i class="timg timg--{THUMBS[i]}"></i>{E(name)}</span>'
            for i, (name, _why) in enumerate(tab["clinics"])
        ]
        out.append(
            f'<div class="panel say p{n}">'
            f'<p class="q s" style="--d:150">{E(tab["q"])}</p>'
            f'<p class="a"><span class="s" style="--d:900">'
            f'<span class="ai-dot">{icon("sparkles")}</span>{E(tab["sentence"])}</span> '
            f'{chips[0]}<span class="pn s" style="--d:1250">,</span> '
            f'{chips[1]}<span class="pn s" style="--d:1530">, dan</span> '
            f'{chips[2]}<span class="pn s" style="--d:1810">.</span> '
            f'<span class="chip chip--slot s s--pop" style="--d:2300">'
            f'<i aria-hidden="true">?</i>Klinik Anda?</span></p></div>'
        )
    return "".join(out)


def copy(arah: str) -> str:
    template = (SRC / "copy.html").read_text()
    return template.replace("{{arah}}", arah)


def main() -> None:
    css = (SRC / "styles.css").read_text()
    css = re.sub(
        r'url\("@font/([^"]+)"\)',
        lambda m: f'url("{data_uri(FONTS / m.group(1), "font/woff2")}")',
        css,
    )
    css = re.sub(
        r'url\("@img/([^"]+)"\)',
        lambda m: f'url("{data_uri(IMAGES / m.group(1), "image/webp")}")',
        css,
    )

    page = (SRC / "index.src.html").read_text()
    replacements = {
        "{{CSS}}": css,
        "{{SPRITE}}": sprite(),
        "{{PANELS_A}}": panels_a(),
        "{{PANELS_B}}": panels_b(),
        "{{PANELS_C}}": panels_c(),
    }
    for arah in "abc":
        replacements[f"{{{{COPY_{arah.upper()}}}}}"] = copy(arah)
        replacements[f"{{{{RADIOS_{arah.upper()}}}}}"] = radios(arah)
        replacements[f"{{{{TABS_{arah.upper()}}}}}"] = tabs(arah)
    for key, value in replacements.items():
        page = page.replace(key, value)

    left = re.findall(r"\{\{[A-Z_]+\}\}", page)
    if left:
        raise SystemExit(f"unfilled placeholders: {left}")

    out = SRC.parent / "index.html"
    out.write_text(page)
    print(f"wrote {out.relative_to(ROOT)} ({out.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
