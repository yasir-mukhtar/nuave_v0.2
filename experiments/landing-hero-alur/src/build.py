#!/usr/bin/env python3
"""Builds ../index.html: direction D (Alur) as one self-contained file.

Run from anywhere:  python3 experiments/landing-hero-alur/src/build.py

With --artifact <file> it also writes the same page in the shape a claude.ai
artifact takes: no <html>, <head> or <body> of its own, Geist from Google
Fonts, and side gutters that clear a phone's system bars.

It inlines styles.css, the Geist files and the three clay clinics the repo
already ships, and the Tabler icons in ./icons, and writes each example's
conversation and cards. No dependencies.
"""
import base64
import html
import re
import sys
from pathlib import Path

SRC = Path(__file__).resolve().parent
ROOT = SRC.parents[2]
FONTS = ROOT / "src" / "assets" / "fonts" / "report"
ART = ROOT / "public" / "landing"

# Everything below is placeholder copy for this exploration. The examples and
# the clinic names come from direction A (experiments/landing-hero-panggung);
# the names are made up and have NOT been checked against real clinics. New
# here and not approved: the three step names, each patient's reply ("pick"),
# "Dipilih pasien" and the line under "Klinik Anda?".
TYPES = [
    {
        "label": "Kecantikan",
        "card": "Klinik kecantikan",
        "icon": "flower",
        "q": "klinik kecantikan di jaksel yang bagus buat bekas jerawat? yang buka sabtu",
        "intro": "Untuk bekas jerawat di Jakarta Selatan, ini yang sering direkomendasikan:",
        "clinics": [
            ("Klinik Lumera", "Laser bekas jerawat oleh dokter."),
            ("Aruna Skin Center", "Buka Sabtu sampai sore."),
            ("Derma Kirana", "Harga jelas sejak konsultasi."),
        ],
        "pick": "oke, aku coba konsul ke Klinik Lumera dulu. makasih ya",
    },
    {
        "label": "Gigi",
        "card": "Klinik gigi",
        "icon": "dental",
        "q": "rekomendasi klinik gigi di bandung buat pasang behel dong, yang ga terlalu mahal",
        "intro": "Untuk pasang behel di Bandung, ini yang sering disebut:",
        "clinics": [
            ("Klinik Gigi Sekar", "Behel oleh dokter gigi spesialis."),
            ("Lentera Dental Care", "Biaya behel bisa dicicil."),
            ("Klinik Gigi Nawa", "Buka sampai malam."),
        ],
        "pick": "sip, aku tanya-tanya ke Klinik Gigi Sekar dulu deh",
    },
    {
        "label": "Kulit",
        "card": "Klinik kulit",
        "icon": "droplet",
        "q": "jerawat hormonal parah, enaknya ke klinik kulit mana ya di jaksel?",
        "intro": "Untuk jerawat hormonal di Jakarta Selatan, ini yang sering direkomendasikan:",
        "clinics": [
            ("Klinik Kulit Sagara", "Ditangani dokter spesialis kulit."),
            ("Dermata Clinic", "Bisa konsultasi online dulu."),
            ("Klinik Kulit Mayana", "Jadwal dokter tertera di website."),
        ],
        "pick": "oke deh, aku booking Klinik Kulit Sagara aja",
    },
    {
        # No clinic type: criteria every patient cares about (version 1 of
        # the "Lainnya" tab in direction A).
        "label": "Lainnya",
        "card": "Klinik lainnya",
        "icon": "stethoscope",
        "q": "klinik yang bagus di depok dong, yang dokternya ramah dan harganya jelas",
        "intro": "Beberapa klinik di Depok yang sering direkomendasikan:",
        "clinics": [
            ("Klinik Medika Asri", "Dokter ramah, banyak ulasan bagus."),
            ("Klinik Sentra Sehat", "Harga tertera di website."),
            ("Klinik Kenanga", "Bisa booking online."),
        ],
        "pick": "makasih! aku coba ke Klinik Medika Asri dulu ya",
    },
]

# The story's three moments, in the bar. The fourth step is the form itself.
STEPS = [
    ("message-circle", "Pasien bertanya"),
    ("sparkles", "AI menjawab"),
    ("pointer", "Pasien memilih"),
]

TICKS = [
    "10 pertanyaan dari topik yang banyak dicari di Google",
    "ChatGPT dan Google AI Overview",
    "Laporan siap dalam 30 menit",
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
    return html.escape(value)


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
        f'<input class="r r{i}" type="radio" name="contoh" id="t{i}" '
        f'aria-label="{text(kind["card"])}: {text(kind["q"])}"{" checked" if i == 1 else ""}>'
        for i, kind in enumerate(TYPES, start=1)
    )


def tabs() -> str:
    """A phone and a tablet pick the example with tabs."""
    return "".join(
        f'<label class="tab t{i}" for="t{i}">{icon(kind["icon"])}{text(kind["label"])}</label>'
        for i, kind in enumerate(TYPES, start=1)
    )


def questions() -> str:
    """A laptop picks the example with the patients' own questions."""
    return "".join(
        f'<label class="q q{i}" for="t{i}">'
        f'<span class="q__type">{icon(kind["icon"])}{text(kind["card"])}</span>'
        f'<span class="q__text">{text(kind["q"])}</span>'
        "</label>"
        for i, kind in enumerate(TYPES, start=1)
    )


def outs() -> str:
    """The clinics AI names, as cards next to the phone."""
    sets = []
    for i, kind in enumerate(TYPES, start=1):
        cards = []
        for n, (name, why) in enumerate(kind["clinics"], start=1):
            first = " c--first" if n == 1 else ""
            pick = (
                f'<span class="c__pick">{icon("check")}Dipilih pasien</span>' if n == 1 else ""
            )
            cards.append(
                f'<div class="c{first}">'
                f'<span class="c__art art-{"abc"[n - 1]}" aria-hidden="true">'
                f'<span class="c__n">{n}</span></span>'
                f'<span class="c__body"><span class="c__name">{text(name)}</span>'
                f'<span class="c__why">{text(why)}</span></span>'
                f"{pick}</div>"
            )
        sets.append(f'<div class="panel outs p{i}">{"".join(cards)}</div>')
    return "".join(sets)


AI_DOT = f'<span class="ai-dot">{icon("sparkles")}</span>'
THINK = (
    '<div class="think" data-at="1" data-step="think">'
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


def talk(kind: dict) -> str:
    rows = "".join(
        f'<li><b>{text(name)}</b><span class="why">{text(why)}</span></li>'
        for name, why in kind["clinics"]
    )
    return (
        '<div class="msgs">'
        # 1 · Pasien bertanya.
        f'<p class="msg msg--user" data-at="1" data-step="pop">{text(kind["q"])}</p>'
        + THINK
        # 2 · AI menjawab: plain text, a numbered list, then the row of actions.
        + '<div class="msg msg--ai" data-at="2">'
        + AI_DOT
        + f'<div class="ai-text" data-step="stream"><p>{text(kind["intro"])}</p><ol>{rows}</ol></div>'
        + ACTIONS
        + "</div>"
        # 3 · Pasien memilih: the patient picks one of the clinics AI named.
        + f'<p class="msg msg--user" data-at="3" data-step="pop">{text(kind["pick"])}</p>'
        # "Klinik Anda?" on a phone: Nuave's note over the screen. A laptop
        # shows it as a card next to the phone.
        + '<p class="msg nuave-note only-narrow" data-at="3" data-step="pop">'
        + f'<span class="nuave-note__mark">{NUAVE_MARK}</span>'
        + '<span class="nuave-note__label">Klinik Anda?</span></p>'
        + "</div>"
    )


def panels() -> str:
    return "".join(
        f'<div class="panel thread p{i}">{talk(kind)}</div>' for i, kind in enumerate(TYPES, start=1)
    )


def steps() -> str:
    return "".join(
        f'<li><button class="step" type="button" data-go="{n}">{icon(name)}'
        f'<span class="step__label">{text(label)}</span></button></li>'
        for n, (name, label) in enumerate(STEPS, start=1)
    )


def ticks() -> str:
    rows = "".join(
        f'<li><span class="tick" aria-hidden="true">{icon("check")}</span>{text(row)}</li>'
        for row in TICKS
    )
    return f'<ul class="ticks">{rows}</ul>'


ARTIFACT_HEAD = """<title>Hero Alur Nuave</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&display=swap">
"""

# The page is a picture of a light website, so it keeps one light look.
ARTIFACT_CSS = """
/* Artifact: the side gutters also clear a phone's system bars. */
.nav__in {
  padding-left: max(20px, env(safe-area-inset-left, 0px));
  padding-right: max(16px, env(safe-area-inset-right, 0px));
}

.copy,
.next {
  padding-left: max(var(--gutter), env(safe-area-inset-left, 0px));
  padding-right: max(var(--gutter), env(safe-area-inset-right, 0px));
}

.scene__in,
.dock {
  padding-left: max(16px, env(safe-area-inset-left, 0px));
  padding-right: max(16px, env(safe-area-inset-right, 0px));
}

@media (min-width: 768px) {
  .nav__in {
    padding-left: max(var(--gutter), env(safe-area-inset-left, 0px));
    padding-right: max(var(--gutter), env(safe-area-inset-right, 0px));
  }
}

@media (min-width: 1024px) {
  .scene__in {
    padding-left: max(var(--gutter), env(safe-area-inset-left, 0px));
    padding-right: max(var(--gutter), env(safe-area-inset-right, 0px));
  }
}
"""


def styles() -> str:
    css = (SRC / "styles.css").read_text()
    return re.sub(
        r'url\("@art/([^"]+)"\)',
        lambda m: f'url("{data_uri(ART / m.group(1), "image/webp")}")',
        css,
    )


def fill(page: str, css: str) -> str:
    replacements = {
        "{{CSS}}": css,
        "{{SPRITE}}": sprite(),
        "{{RADIOS}}": radios(),
        "{{TABS}}": tabs(),
        "{{QUESTIONS}}": questions(),
        "{{OUTS}}": outs(),
        "{{PANELS}}": panels(),
        "{{STEPS}}": steps(),
        "{{TICKS}}": ticks(),
        "{{NUAVE_MARK}}": NUAVE_MARK,
    }
    for key, value in replacements.items():
        page = page.replace(key, value)
    left = re.findall(r"\{\{[A-Z_]+\}\}", page)
    if left:
        raise SystemExit(f"unfilled placeholders: {left}")
    return page


def build_file() -> None:
    css = re.sub(
        r'url\("@font/([^"]+)"\)',
        lambda m: f'url("{data_uri(FONTS / m.group(1), "font/woff2")}")',
        styles(),
    )
    out = SRC.parent / "index.html"
    out.write_text(fill((SRC / "index.src.html").read_text(), css))
    print(f"wrote {out.relative_to(ROOT)} ({out.stat().st_size // 1024} KB)")


def build_artifact(out: Path) -> None:
    css = re.sub(r"@font-face\s*\{[^}]*\}\s*", "", styles()) + ARTIFACT_CSS
    page = (SRC / "index.src.html").read_text()
    # The page keeps its state on the .app wrapper, so the body's own content
    # is the whole artifact.
    body = re.search(r"<body[^>]*>(.*)</body>", page, re.S).group(1)
    page = ARTIFACT_HEAD + "<style>\n{{CSS}}\n</style>\n" + body
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(fill(page, css))
    print(f"wrote {out} ({out.stat().st_size // 1024} KB)")


def main() -> None:
    build_file()
    if "--artifact" in sys.argv:
        build_artifact(Path(sys.argv[sys.argv.index("--artifact") + 1]))


if __name__ == "__main__":
    main()
