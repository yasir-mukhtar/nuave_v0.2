# Landing hero: Mobbin benchmark and three directions

> Status: design exploration, 2026-11-14 (Linear WORK-55). Not product code.
> Nothing in `src/` uses these files, and the live page is unchanged.
>
> **Decision, 2026-11-14: the founder chose A · Panggung.** Next (Linear
> WORK-57): make the conversation inside the phone feel like a real AI app,
> and use four tabs, the top three clinic types plus "Lainnya" with content
> that fits any clinic. The recommendation below is kept as it was written
> before the decision.
>
> **Added 2026-11-15:** a fourth direction, D · Alur, made from a breakdown of
> flighty.com's hero (Linear WORK-58). It is in
> [`experiments/landing-hero-alur`](../landing-hero-alur/README.md). No
> decision on it yet.

The founder asked how far the hero of `v2.nuave.ai` can be pushed, with one
rule: the hero of haloai.co.id is a good reference, but Nuave must not look
like a copy of it. This folder holds the benchmark and three hero directions
to choose from. It stops at the proposal. Building the chosen direction is a
new issue.

## See the three directions

Open [`index.html`](./index.html) in a browser. It is one self-contained file
with all three directions, and it works on a laptop and on a phone. The dark
pill at the bottom switches direction (or use `index.html#a`, `#b`, `#c`). The
tabs work with the pointer and the arrow keys, and each tab plays its
conversation once.

The six previews also sit side by side on a design canvas, where comments can
be pinned to a mockup:
[Arah Hero Nuave](https://claude.ai/artifact/TctE2GLNVNhyUgN9HhAUAw) (private
to the founder's Claude account).

| Direction | The idea in one line | Laptop (1440) | Phone (390) |
| --- | --- | --- | --- |
| **A · Panggung** | The phone stands on one violet stage; the tabs are the stage's header. | [preview](./previews/arah-a-panggung-laptop-1440.jpg) | [preview](./previews/arah-a-panggung-ponsel-390.jpg) |
| **B · Lembar jawaban** | No phone. The AI answer is a sheet of paper with index tabs, and the clinics AI names are marked. | [preview](./previews/arah-b-lembar-jawaban-laptop-1440.jpg) | [preview](./previews/arah-b-lembar-jawaban-ponsel-390.jpg) |
| **C · Satu kalimat** | Centred, no container. The AI answer is one large sentence, the clinic names are chips in it, and the last chip is empty. | [preview](./previews/arah-c-satu-kalimat-laptop-1440.jpg) | [preview](./previews/arah-c-satu-kalimat-ponsel-390.jpg) |

![Arah A, laptop](./previews/arah-a-panggung-laptop-1440.jpg)

![Arah B, laptop](./previews/arah-b-lembar-jawaban-laptop-1440.jpg)

![Arah C, laptop](./previews/arah-c-satu-kalimat-laptop-1440.jpg)

## Recommendation: B, Lembar jawaban

B is the direction to build, for four reasons:

1. **The names can be read.** The clinic names are 16px on a laptop and on a
   phone. In A they sit inside a phone and show at about 13px.
2. **It says the point outright.** Each clinic carries "Disebut AI" and its
   name is marked, then the empty row asks "Klinik Anda?". That is the same
   thing the report does, so the hero already shows the product's lens.
3. **It is better on a phone.** A shows a phone inside the reader's phone.
   B is a full-width sheet with larger text.
4. **The tabs are part of the object.** Index tabs on a sheet need no extra
   container, which settles WORK-51 without a separate frame.

What B gives up: the literal picture of a patient holding a phone. The
question bubble keeps the cue that someone asked.

When to pick another:

- **A** is the smallest change from today's hero and the safest to build. It
  keeps the phone, which is the clearest picture of "a patient asks AI".
- **C** is the boldest and the furthest from haloai.co.id. It is also the
  shortest hero on a phone. It needs the headline in two lines on a laptop
  (see below), and it drops the reason given for each clinic.

The directions can be mixed. The most useful mix is A's phone with B's marks:
the marked names and "Disebut AI" inside the phone's answer.

## The benchmark

- **Source:** Mobbin, through its connector, on 2026-11-14. Website sections
  only.
- **Searches (6):** "AI product hero section with chat demo", "hero section
  with phone mockup", "hero section with interactive product demo and tabs",
  "healthcare clinic website hero section", "SEO tool hero section with
  website URL input", "hero section with 3D illustration".
- **Seen:** 42 hero sections. **Kept:** the 12 below. They were kept because
  the hero's picture is a demo, a device, a conversation or an input, which
  is Nuave's case. The saved images are in [`references/`](./references/).

| # | Site | What makes it strong | What Nuave can take |
| --- | --- | --- | --- |
| 1 | [Intercom, Fin][m01] | One object carries the hero. The chat rises from the bottom edge and is cut on purpose. Colour fields give atmosphere without decoration. | Let one object be the star. A cut edge works when it is deliberate. |
| 2 | [Intercom, Fin][m02] | Four short labels with hairlines sit beside the conversation and say what to notice. | Label the demo. Say outright what the reader should see (B's "Disebut AI"). |
| 3 | [Mistral, Le Chat][m03] | The chat window overlaps one textured block on a grid-paper ground. The block gives the demo a place to stand. | A demo needs a ground. One block is enough. |
| 4 | [Sana][m04] | Two phones inside one calm rounded panel. The text on the screens is large enough to read at hero size. | One panel frames the device (A). Screen text must be readable from the hero. |
| 5 | [Superpower][m05] | A health product. The phone is centred, and a soft glow and a floor line seat it. | Seat the phone with a glow and a floor (A). |
| 6 | [Granola][m06] | The hero's object is a single prompt field that types, over a faded wall of product tiles. | An input can be the picture. Typing is enough motion. |
| 7 | [Zaro][m07] | The prompt marks its key things as small chips inside the sentence. | Mark the names inside the sentence (C). |
| 8 | [Firecrawl][m08] | The URL field and its mode tabs are one control, and the result peeks out below it. Cause and effect read top to bottom. | Form above, result below (C). |
| 9 | [Relume][m09] | The prompt is centred, the product rises below in a coloured frame, and 3D blocks at the sides carry the brand. | Brand objects can flank a centred hero. Nuave's clay clinics could, with larger renders. |
| 10 | [Maze][m10] | Pill tabs head one large container. The headline and the demo live inside it and change with the tab. | Tabs belong to the container they control (A and B). |
| 11 | [Amplemarket][m11] | The tabs are illustrated cards, one per audience. | Tabs can carry a picture. The 3D tab icons of the earlier concept exist in `experiments/landing-hero-poc/opus/assets/`. |
| 12 | [Pitch][m12] | 3D characters and objects are the hero. There is no interface at all. | Illustration can be the hero, but it says less about what the product does. |

[m01]: https://mobbin.com/sites/sections/899fe2ae-076d-460e-a242-f4b0ca170df3?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp
[m02]: https://mobbin.com/sites/sections/19604466-8f10-440d-8f55-5fcad0e9573a?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp
[m03]: https://mobbin.com/sites/sections/4b3cb1c6-ebdb-48f1-9d25-693bffddde6c?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp
[m04]: https://mobbin.com/sites/sections/d6580c33-b9f1-435e-9b56-efc9cc021f21?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp
[m05]: https://mobbin.com/sites/sections/a66c7229-39c5-4f24-b34c-c09db551575d?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp
[m06]: https://mobbin.com/sites/sections/99537552-01a8-446e-adb0-c8a85d14a29f?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp
[m07]: https://mobbin.com/sites/sections/1504b865-76c3-4681-8079-da52475e6e58?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp
[m08]: https://mobbin.com/sites/sections/b1366536-da20-4c6d-bcdb-0716d62de2b1?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp
[m09]: https://mobbin.com/sites/sections/ffbfefca-e3e6-4805-89d1-3a1552c04de0?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp
[m10]: https://mobbin.com/sites/sections/8b0efd7d-6b64-406d-a45e-e30a8af33b1c?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp
[m11]: https://mobbin.com/sites/sections/85de217d-baba-4edb-8805-3d2a76f2244b?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp
[m12]: https://mobbin.com/sites/sections/22756d39-c544-4378-b3a1-6153debc9896?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp

Three patterns repeat across the twelve:

- **One object.** The strong heroes show one thing and let it be large.
- **The switcher belongs to what it switches.** Tabs sit on the demo's own
  container, never loose above it.
- **The demo is explained.** A label, a mark or a highlight says what to
  notice.

## What works in the hero of haloai.co.id

Seen on 2026-11-14.

**Principles. These are free to use, and Intercom, Maze and Mistral use them
too:**

- The tabs and the demo are one object, so the tabs' job is obvious.
- The demo plays a short, believable conversation, one per industry.
- The demo has its own ground, apart from the copy.
- Copy left and demo right: a laptop shows both without scrolling.

**Its look. This is what must not be copied:**

- The pale green panel with a dot grid, running off the right edge.
- The white chat card with pill tabs and "Reset" in its header, a bot avatar,
  and an input bar with a send button.
- The serif headline with a highlighted underline, the badge row above it and
  the logo wall under the hero.

How each direction stays clear of that look:

| | Ground | Object | Tabs | Chat interface |
| --- | --- | --- | --- | --- |
| haloai.co.id | Green panel, dot grid, off the edge | White chat card | Pills in the card's header | Avatar, input bar, send button |
| A · Panggung | Violet stage with rings, all four corners inside the page | A phone | Segmented control on the stage | None outside the phone |
| B · Lembar jawaban | White page, a second sheet behind | A sheet of paper with marked names | Index tabs on the sheet's top edge | None: no avatar, no input |
| C · Satu kalimat | None | One sentence | Segmented control on a hairline | None |

## What each direction changes

All three already apply three decisions: headings at weight 500 with the H1 at
`-0.033em` (WORK-50), no "AI Visibility Report" card (WORK-53), and a short,
realistic conversation (WORK-54). The approved hero words are unchanged, with
the exceptions listed under C.

**A · Panggung**

- The phone stands on one rounded stage. The tabs are a segmented control at
  the top of the stage, and the stage's bottom edge cuts the phone.
- A soft light and thin rings spread from the phone. The caption sits under
  the stage.
- On a phone the stage is as wide as the page, and the phone is drawn at 90%.

**B · Lembar jawaban**

- The phone is gone. The answer is a sheet with three index tabs on its top
  edge and a second sheet behind it.
- Each clinic name is marked like a highlighter, with a "Disebut AI" tag at
  the right. On a narrow phone the tag is a tick.
- New words: "Disebut AI". They need the founder's approval.

**C · Satu kalimat**

- The whole hero is centred. The answer is one sentence at 34px on a laptop
  and 22px on a phone. Clinic names are chips with their clay miniature, and
  the last chip is the empty "Klinik Anda?".
- On a phone the chips stack under the sentence.
- Changes to approved copy rules, which need the founder's approval: the H1
  is two lines on a laptop ("Pasien sekarang tanya AI dulu / sebelum pilih
  klinik"; COPY.md fixes three), and the lede and the line under the form
  each run on one line.
- It drops the reason given for each clinic.

## What is a placeholder

- **Tab names.** Kecantikan, Gigi and Kulit stand in until WORK-52 ranks the
  clinic types.
- **Conversations.** The questions and answers are examples to judge the look
  with. WORK-54 writes the final words.
- **Clinic names.** They are made up for this exploration and have **not**
  been checked against real clinics. WORK-54 requires that check before any
  name goes live. The caption "Nama klinik hanya ilustrasi." stays.
- **Motion.** Each tab plays its conversation once: the question, then the
  answer's rows, then the empty slot. Readers who ask for reduced motion see
  the final state at once.

## Not checked

- Only Chromium was used (Playwright, 320 to 1920px wide: no sideways scroll
  in any direction). Safari and Firefox were not opened.
- The tabs are radio buttons, so the file needs no script. The product would
  use the shadcn tabs it already has.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The built prototype, all three directions, self-contained. |
| `previews/` | Each direction at 1440 and 390 wide, at double resolution. |
| `references/` | The twelve Mobbin sections, saved on 2026-11-14 (Mobbin's image links expire). |
| `src/styles.css` | Every style. The tokens, form, menu and phone are copied from the live page. |
| `src/index.src.html`, `src/copy.html` | The page skeleton and the hero's words. |
| `src/build.py` | Writes `index.html`. Holds the conversations of the three tabs. |
| `src/icons/` | Tabler icons 3.39.0 (MIT), the set and version the product uses. |

To rebuild after an edit:

```bash
python3 experiments/landing-hero-benchmark/src/build.py
```
