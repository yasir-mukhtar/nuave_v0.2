#!/usr/bin/env python3
"""Builds ../index.html: direction A (Panggung), refined, as one self-contained file.

Run from anywhere:  python3 experiments/landing-hero-panggung/src/build.py

It inlines styles.css, the Geist files the repo already ships and the Tabler
icons in ./icons, and writes each tab's conversation into the phone. No
dependencies.
"""
import base64
import html
import re
from pathlib import Path

SRC = Path(__file__).resolve().parent
ROOT = SRC.parents[2]
FONTS = ROOT / "src" / "assets" / "fonts" / "report"

# Everything below is placeholder copy for this exploration. Tab names wait
# for WORK-52, final words for WORK-54. Clinic names are made up and have NOT
# been checked against real clinics yet.

# {you} is the reader's own clinic; {rot} / {Rot} is the clinic type that
# changes in version 2 of the "Lainnya" tab.
FOLLOW_UP_Q = "kalau {you} gimana?"
FOLLOW_UP_A = "Saya belum menemukan cukup informasi tentang {you} untuk merekomendasikannya."

TABS = [
    {
        "label": "Kecantikan",
        "icon": "flower",
        "talks": [
            {
                "q": "klinik kecantikan di jaksel yang bagus buat bekas jerawat? yang buka sabtu",
                "intro": "Untuk bekas jerawat di Jakarta Selatan, ini yang sering direkomendasikan:",
                "clinics": [
                    ("Klinik Lumera", "Laser bekas jerawat oleh dokter."),
                    ("Aruna Skin Center", "Buka Sabtu sampai sore."),
                    ("Derma Kirana", "Harga jelas sejak konsultasi."),
                ],
            }
        ],
    },
    {
        "label": "Gigi",
        "icon": "dental",
        "talks": [
            {
                "q": "rekomendasi klinik gigi di bandung buat pasang behel dong, yang ga terlalu mahal",
                "intro": "Untuk pasang behel di Bandung, ini yang sering disebut:",
                "clinics": [
                    ("Klinik Gigi Sekar", "Behel oleh dokter gigi spesialis."),
                    ("Lentera Dental Care", "Biaya behel bisa dicicil."),
                    ("Klinik Gigi Nawa", "Buka sampai malam."),
                ],
            }
        ],
    },
    {
        "label": "Kulit",
        "icon": "droplet",
        "talks": [
            {
                "q": "jerawat hormonal parah, enaknya ke klinik kulit mana ya di jaksel?",
                "intro": "Untuk jerawat hormonal di Jakarta Selatan, ini yang sering direkomendasikan:",
                "clinics": [
                    ("Klinik Kulit Sagara", "Ditangani dokter spesialis kulit."),
                    ("Dermata Clinic", "Bisa konsultasi online dulu."),
                    ("Klinik Kulit Mayana", "Jadwal dokter tertera di website."),
                ],
            }
        ],
    },
    {
        "label": "Lainnya",
        "icon": "stethoscope",
        "talks": [
            # Version 1: no clinic type, criteria every patient cares about.
            {
                "only": "only-lain-1",
                "q": "klinik yang bagus di depok dong, yang dokternya ramah dan harganya jelas",
                "intro": "Beberapa klinik di Depok yang sering direkomendasikan:",
                "clinics": [
                    ("Klinik Medika Asri", "Dokter ramah, banyak ulasan bagus."),
                    ("Klinik Sentra Sehat", "Harga tertera di website."),
                    ("Klinik Kenanga", "Bisa booking online."),
                ],
            },
            # Version 2: the clinic type changes (see ROT in index.src.html).
            {
                "only": "only-lain-2",
                "q": "rekomendasi klinik {rot} yang bagus di surabaya dong",
                "intro": "Beberapa klinik {rot} di Surabaya yang sering direkomendasikan:",
                "clinics": [
                    ("Klinik {Rot} Asri", "Dokter berpengalaman."),
                    ("Klinik {Rot} Sentra Medika", "Banyak ulasan pasien yang bagus."),
                    ("Klinik {Rot} Kenanga", "Bisa booking online."),
                ],
            },
        ],
    },
]

NUAVE_MARK = (
    '<svg viewBox="0 5 28 18" width="28" height="18" fill="none" aria-hidden="true">'
    '<path fill="#533afd" d="M18.4026 21.6592L14 14.0021L9.53097 22.0149H0.855347L9.59703 '
    '6.34055L14 13.9972L18.4691 5.98486H27.1447L18.4026 21.6592Z"/></svg>'
)


def data_uri(path: Path, mime: str) -> str:
    return f"data:{mime};base64,{base64.b64encode(path.read_bytes()).decode()}"


def icon(name: str) -> str:
    return f'<svg class="ic" aria-hidden="true"><use href="#i-{name}"/></svg>'


def text(value: str) -> str:
    """Escapes copy and turns the placeholders into their marked spans."""
    out = html.escape(value)
    out = out.replace("{you}", '<span class="you">Klinik Anda</span>')
    out = out.replace("{rot}", '<span class="rot">mata</span>')
    out = out.replace("{Rot}", '<span class="rot" data-title>Mata</span>')
    return out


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


def radios() -> str:
    return "".join(
        f'<input class="r r{i}" type="radio" name="jenis" id="t{i}" '
        f'aria-label="{html.escape(tab["label"])}"{" checked" if i == 1 else ""}>'
        for i, tab in enumerate(TABS, start=1)
    )


def tabs() -> str:
    return "".join(
        f'<label class="tab t{i}" for="t{i}">{icon(tab["icon"])}{html.escape(tab["label"])}</label>'
        for i, tab in enumerate(TABS, start=1)
    )


AI_DOT = f'<span class="ai-dot">{icon("sparkles")}</span>'
THINK = (
    '<div class="think{extra}" data-step="think">'
    + AI_DOT
    + '<span class="dots"><i></i><i></i><i></i></span></div>'
)
ACTIONS = (
    '<div class="acts" data-step="fade">'
    + icon("copy")
    + icon("thumb-up")
    + icon("thumb-down")
    + icon("refresh")
    + "</div>"
)


def talk(item: dict) -> str:
    rows = "".join(
        f'<li><b>{text(name)}</b><span class="why">{text(why)}</span></li>'
        for name, why in item["clinics"]
    )
    only = f' {item["only"]}' if item.get("only") else ""
    return (
        f'<div class="msgs{only}">'
        # The patient asks.
        f'<p class="msg msg--user" data-step="pop">{text(item["q"])}</p>'
        + THINK.format(extra="")
        # AI answers: plain text, a numbered list, then the row of actions.
        + '<div class="msg msg--ai" data-step="show">'
        + AI_DOT
        + f'<div class="ai-text" data-step="stream"><p>{text(item["intro"])}</p><ol>{rows}</ol></div>'
        + ACTIONS
        + "</div>"
        # "Klinik Anda?", version A: Nuave's note over the screen.
        + '<p class="msg nuave-note only-slot-a" data-step="pop">'
        + f'<span class="nuave-note__mark">{NUAVE_MARK}</span>'
        + '<span class="nuave-note__label">Klinik Anda?</span></p>'
        # "Klinik Anda?", version B: the patient asks about one more clinic.
        + f'<p class="msg msg--user only-slot-b" data-step="pop">{text(FOLLOW_UP_Q)}</p>'
        + THINK.format(extra=" only-slot-b")
        + '<div class="msg msg--ai only-slot-b" data-step="show">'
        + AI_DOT
        + f'<div class="ai-text" data-step="stream"><p>{text(FOLLOW_UP_A)}</p></div>'
        + "</div>"
        + "</div>"
    )


def panels() -> str:
    return "".join(
        f'<div class="panel thread p{i}">{"".join(talk(item) for item in tab["talks"])}</div>'
        for i, tab in enumerate(TABS, start=1)
    )


def main() -> None:
    css = (SRC / "styles.css").read_text()
    css = re.sub(
        r'url\("@font/([^"]+)"\)',
        lambda m: f'url("{data_uri(FONTS / m.group(1), "font/woff2")}")',
        css,
    )

    page = (SRC / "index.src.html").read_text()
    replacements = {
        "{{CSS}}": css,
        "{{SPRITE}}": sprite(),
        "{{COPY}}": (SRC / "copy.html").read_text().replace("{{arah}}", "a"),
        "{{RADIOS}}": radios(),
        "{{TABS}}": tabs(),
        "{{PANELS}}": panels(),
        "{{NUAVE_MARK}}": NUAVE_MARK,
    }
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
