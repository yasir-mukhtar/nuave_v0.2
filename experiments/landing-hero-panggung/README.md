# Landing hero, direction A (Panggung): a realistic conversation, four tabs

> Status: design exploration, 2026-11-14 (Linear WORK-57). Not product code.
> Nothing in `src/` uses these files, and the live page is unchanged.

The founder chose direction A of
[`experiments/landing-hero-benchmark`](../landing-hero-benchmark/README.md) and
asked for two things before it is built:

1. the conversation inside the phone should feel like a real AI app, the way
   the chat on haloai.co.id feels real;
2. four tabs instead of three: the top three clinic types plus "Lainnya", whose
   content must fit any clinic.

This folder holds that refinement, with **two versions of the "Klinik Anda?"
device** and **two versions of the "Lainnya" tab** to choose from.

## See it

Open [`index.html`](./index.html) in a browser, on a laptop or a phone. It is
one self-contained file. The same page is hosted as an artifact, to try on any
device: [Hero Panggung Nuave](https://claude.ai/artifact/PfQoz8qkaDwBXFNVAVHTDo)
(private to the founder's Claude account).

The dark pill at the bottom switches the versions:

- **Slot A / B**: how "Klinik Anda?" is shown.
- **Lainnya 1 / 2**: what the fourth tab says. Choosing one opens that tab.
- **Putar ulang**: plays the conversation again.

Each tab plays its conversation once: the question, a short "thinking" pause,
then the answer word by word. Links can carry the state, for example
`index.html#sb-l2-t4` (slot B, Lainnya 2, fourth tab).

## What makes the conversation read as real

Real AI apps were looked up on Mobbin on 2026-11-14 ([ChatGPT][c1],
[Google Gemini][c2], [Perplexity][c3], [Meta AI][c4], [Mindtrip][c5],
[Microsoft Copilot][c6]). They share one anatomy, and the phone now follows
it:

- Only the person's message has a bubble. The answer is plain text.
- The answer opens with one short sentence, then a numbered list with each
  name in bold and its reason on the line below.
- A small row of actions (copy, thumbs, redo) closes the answer.
- The app bar has a menu, the assistant's name with a small arrow, and a
  new-chat button.
- The answer is preceded by a short "thinking" state and then arrives in
  pieces.

From haloai.co.id the conversation takes its rhythm only: short, lower-case,
casual messages from the person, and more than one turn (slot B).

The clay clinic thumbnails are gone from the phone, because no real AI app
shows a list like that. They stay everywhere else on the page.

[c1]: https://mobbin.com/screens/3ca0f3ff-2355-4f2b-9212-b09a3a076ca9?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp
[c2]: https://mobbin.com/screens/ae9f71bf-7726-44f7-a35a-218fdf2cdc32?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp
[c3]: https://mobbin.com/screens/fffa0933-33f4-4131-898a-24227b629f3b?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp
[c4]: https://mobbin.com/screens/04e93ff0-aff7-48cc-9111-45de472e854b?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp
[c5]: https://mobbin.com/screens/70733f60-36cf-4896-8ee4-f4ba82222e64?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp
[c6]: https://mobbin.com/screens/a5b4c105-1d22-4b5c-a0d1-1d866a1e0f48?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp

## "Klinik Anda?": two versions

![Slot A and slot B](./previews/banding-slot.jpg)

| | A · Catatan Nuave | B · Pertanyaan lanjutan |
| --- | --- | --- |
| What it shows | After the answer, a dashed note with Nuave's mark asks "Klinik Anda?". It floats and sits a little askew, so it reads as something laid over the screen, not as part of what AI said. | The patient asks about one more clinic ("kalau [Klinik Anda] gimana?") and AI answers that it has not found enough about it. The dashed chip stands for the reader's own clinic name. |
| Strength | Leaves the question open, which matches the lede ("Cari tahu apakah…"). Same device as the sections "Di jawaban AI, tidak ada halaman kedua" and the closing street. Shorter hero. | Nothing but conversation, so it is the more realistic of the two, and the problem is said by AI itself. |
| Cost | One element on the screen is not from the app. | It shows AI saying something negative about the reader's clinic, which may not be true for that reader. The hero is 56px taller on a laptop and 48px on a phone. |
| Previews | [laptop](./previews/slot-a-catatan-nuave-laptop-1440.jpg), [phone](./previews/slot-a-catatan-nuave-ponsel-390.jpg) | [laptop](./previews/slot-b-pertanyaan-lanjutan-laptop-1440.jpg), [phone](./previews/slot-b-pertanyaan-lanjutan-ponsel-390.jpg) |

**Recommendation: A.** Nuave sells an honest reading of what AI says ("Apa
adanya" is one of the page's own promises). B shows a result nobody has
measured for the reader. If B's realism is wanted, a middle way is to end B on
the "thinking" dots: the patient asks about the reader's clinic and the answer
never arrives. That keeps the question open without a made-up answer. It is
not built here.

## The "Lainnya" tab: two versions

![Lainnya 1 and Lainnya 2](./previews/banding-lainnya.jpg)

| | 1 · Kriteria umum | 2 · Jenis berganti |
| --- | --- | --- |
| What it shows | A question with no clinic type, built on what any patient cares about: a friendly doctor, clear prices, online booking. | The clinic type in the question, the answer and the three names changes every 2.4 seconds: mata, hewan, anak, fisioterapi. A dashed underline marks the word that changes. |
| Strength | Names no type, so no clinic is left out. Fully realistic. Needs no extra motion. | Shows outright that this is about every kind of clinic. |
| Cost | It can read as a general clinic. | A sent message that rewrites itself is not realistic. At a glance it reads as an eye clinic. A reader who asks for less motion sees only "mata". A type that is not on the list is still left out. |
| Previews | [laptop](./previews/lainnya-1-kriteria-umum-laptop-1440.jpg), [phone](./previews/lainnya-1-kriteria-umum-ponsel-390.jpg) | [laptop](./previews/lainnya-2-jenis-berganti-laptop-1440.jpg), [phone](./previews/lainnya-2-jenis-berganti-ponsel-390.jpg) |

**Recommendation: 1.** It does what "Lainnya" has to do without relying on
timing, and it keeps the conversation real, which is the point of this round.

## Four tabs

- Laptop and tablet: icon and word, as before.
- Phone: the word only. Four tabs with icons are wider than the stage at
  390px, so the icons show from 480px up.
- Checked from 320 to 1920px wide: the tabs and the phone stay inside the
  stage, the page never scrolls sideways, and every conversation fits the part
  of the screen above the stage's edge.

## What is a placeholder

- **Tab names.** Kecantikan, Gigi and Kulit stand in until WORK-52 ranks the
  clinic types.
- **Conversations.** They are examples to judge the look with. WORK-54 writes
  the final words, and the founder approves them.
- **Clinic names.** Made up for this exploration and **not** checked against
  real clinics. WORK-54 requires that check before any name goes live. The
  caption "Nama klinik hanya ilustrasi." stays.
- **The app's name.** The phone shows a neutral "AI". Whether it should look
  like ChatGPT is the founder's call (the section "Di jawaban AI, tidak ada
  halaman kedua" already shows ChatGPT's real mark).

## Not checked

- Only Chromium was used (Playwright). Safari and Firefox were not opened.
- The input row of the app sits below the stage's edge at every size, so it
  is never seen. Showing the whole phone would need a smaller phone or a
  taller hero.
- The tabs are radio buttons and a small script plays the conversation. The
  product would use its shadcn tabs. Without script, and for readers who ask
  for less motion, every conversation shows in its final state.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The built prototype, self-contained. |
| `previews/` | Each version at 1440 and 390 wide, at double resolution, and the two comparison images. |
| `src/styles.css` | Every style. The stage is direction A; the conversation, the two slot versions and the control are new. |
| `src/index.src.html`, `src/copy.html` | The page skeleton, its script and the hero's words. |
| `src/build.py` | Writes `index.html`. Holds the conversations of the four tabs. With `--artifact <file>` it also writes the page in the shape a claude.ai artifact takes. |
| `src/icons/` | Tabler icons 3.39.0 (MIT), the set and version the product uses. |

To rebuild after an edit:

```bash
python3 experiments/landing-hero-panggung/src/build.py
```
