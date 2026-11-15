# Landing hero, direction D (Alur): one patient's story, told by scrolling

> Status: design exploration, 2026-11-15 (Linear WORK-58). Not product code.
> Nothing in `src/` uses these files, and the live page is unchanged.

The founder asked for one more hero concept, made by taking apart how
[flighty.com](https://flighty.com/) designs its hero and bringing the same
design decisions to Nuave. This folder holds the breakdown and the concept.
It sits next to directions A, B and C of
[`experiments/landing-hero-benchmark`](../landing-hero-benchmark/README.md);
direction A (the one chosen so far) is refined in
[`experiments/landing-hero-panggung`](../landing-hero-panggung/README.md).

## See it

Open [`index.html`](./index.html) in a browser, on a laptop or a phone, and
scroll slowly. It is one self-contained file. The same page is hosted as an
artifact, to try on any device:
[Hero Alur Nuave](https://claude.ai/artifact/18G9939f8FjSGFuP2XEJYj) (private
to the founder's Claude account).

| | |
| --- | --- |
| Laptop, the first screen and the four moments | [`previews/alur-laptop.jpg`](./previews/alur-laptop.jpg) |
| Phone, the same five | [`previews/alur-ponsel.jpg`](./previews/alur-ponsel.jpg) |

A link can carry the state, joined by `-`: `t1` to `t4` (the example), `s1` to
`s4` (the moment), `diam` (no motion). For example `index.html#t2-s3`.

## How Flighty's hero is designed

Looked at on 2026-11-15 in Chromium, at 1440 × 900 and 390 × 844, at rest and
while scrolling. Captures:
[`references/flighty-laptop-saat-digulir.jpg`](./references/flighty-laptop-saat-digulir.jpg),
[`references/flighty-ponsel-saat-digulir.jpg`](./references/flighty-ponsel-saat-digulir.jpg).

What is on the page:

- **One line of title**, centred: "Get the truth when you travel", 65px, bold,
  on one line on a laptop. It names a feeling, not the product. The paragraph
  under it says what the product is.
- **Proof right under it**: two small award badges.
- **No button in the copy block.** "Get the app" lives in the menu, and
  "Download" is the last item of the bar at the bottom.
- **A phone held in a hand**, centred and cut by the bottom of the first
  screen, so the reader scrolls.
- **Notification cards on both sides of the phone.** They are the product's
  real output, with a 16px title, so nobody has to read the small phone screen.
  All cards are always there; only the ones of the current stage are at full
  strength, the others are faint.
- **A dark pill bar** fixed near the bottom: "Preflight", "At the airport",
  "After landing", "Download". The first three are moments of a trip; the last
  one is the action.
- **The scene stays in place while the page scrolls.** It is a 720px block that
  sticks 180px from the top. Scrolling about one screen height moves through
  the three stages; at the last one the page turns dark and "Download" lights
  up. Nothing takes over the scroll: it is a sticky block and a state that
  follows the scroll position.
- **The menu shrinks** into a small floating pill after the first scroll.
- **On a phone the cards are dropped.** The title stays 65px (three lines), the
  phone carries the story alone, and the bar shows icons with a label on the
  current stage only.

The decisions behind it, and what each becomes here:

| # | Flighty's decision | Why it works | In direction D |
| --- | --- | --- | --- |
| 1 | The title sells the outcome; the product is explained below. | One thought to take in. | The approved title, centred, on two lines on a laptop. |
| 2 | Proof sits next to the promise. | Trust before the picture. | The three approved ticks. Nuave has no awards, so none are shown. |
| 3 | The product's output is taken out of the device and shown at reading size. | The value is read, not guessed from a small screen. | The patient's question on the left, the clinics AI names on the right, as cards. |
| 4 | Everything is shown, one thing is in focus; the rest fades but stays. | Breadth and focus at once. | Four questions, one in focus. The named clinics light up as AI names them. |
| 5 | The structure is time: stages named after moments in the customer's day. | A story is easier to follow than a list of features. | "Pasien bertanya", "AI menjawab", "Pasien memilih": the title, told in order. |
| 6 | The reader's scroll moves the time; the scene stays put. | The reader sets the pace and misses nothing. | The same mechanism, with CSS `position: sticky` and no scroll takeover. |
| 7 | One bar is progress, navigation and action; the action is the story's last step. | The ask comes when the reader has seen the point. | The bar holds the three steps and the form itself. |
| 8 | The last stage changes the whole scene. | The ask is a moment, not a button. | The cards step back, the field takes the look of the open slot "Klinik Anda?". |
| 9 | Examples are specific and human ("Mom landed in New York"). | A real detail is believed. | Patients' questions in their own casual words; AI's short reasons. |
| 10 | One accent colour, used only for "current". | Colour means something. | Violet is kept for the reader: their slot and their action. Other clinics are neutral. |
| 11 | A phone gets less, not smaller. | The story must fit one hand. | Cards dropped; tabs pick the example; a compact bar like a chat's input row. |

**Not taken**, because it is Flighty's look and not a principle: the hand
photo, yellow on black, the laurel badges, the dark turn at the end, the
scattered card positions, and the floating menu pill (a decision about the
site's header, outside the hero).

**Where D still resembles Flighty**, said plainly: a centred phone with cards
on both sides, a pill bar at the bottom, and a scene that stays in place while
scrolling. The skeleton is the same family. What differs is what the pieces
mean (questions go in on the left, names come out on the right), the bar that
carries a form, the colour rule, and the ending.

## The concept

**The story is the title.** "Pasien sekarang tanya AI dulu sebelum pilih
klinik" already has three beats. The scene plays them in order for one patient,
and the reader moves through them by scrolling:

1. **Pasien bertanya.** The question card on the left is in focus. The phone
   shows the same question sent, and AI "thinking". The clinic cards on the
   right are faint: no answer yet.
2. **AI menjawab.** The answer arrives word by word on the phone. Each time a
   clinic's row arrives, its card lights up on the right, with the same number
   as in AI's list.
3. **Pasien memilih.** The patient replies and picks the first clinic; its card
   is marked "Dipilih pasien". The other two step back. The dashed card
   "Klinik Anda?" becomes the open question.
4. **The ask.** Everything about other clinics fades. The bar's step names
   fold away, the field grows and takes the dashed violet look of
   "Klinik Anda?": the empty slot is the field to fill.

**The bar is the form.** Flighty's action is one tap, so a button at the end of
the bar is enough. Nuave's action needs a field, so the bar carries the form
for the whole hero: the three steps on the left, "Website atau Instagram
klinik" and "Cek klinik saya di AI" on the right, the price line under it. The
steps are buttons: each scrolls to its moment.

**The question cards pick the example.** There are four, one per clinic type
(Kecantikan, Gigi, Kulit, Lainnya). Choosing one keeps the current moment and
swaps the conversation and the named clinics. On a phone and a tablet the
same choice is made with the four tabs of direction A.

**On a phone**, the first screen holds the title, the lede, the tabs, the top
of the phone with the question, and the bar. The bar is compact, like the
input row of a chat app: the three steps as icons (the current one named), the
field and a round send button. It opens into the full form (field, the button
with its words, the price line) at the ask, and whenever the field is in use.
"Klinik Anda?" is Nuave's note inside the conversation, as in direction A.

**A light behind the phone** moves with the story: towards the questions, the
answer, then the reader's slot.

## Decisions for the founder

1. **The form moves from under the lede into the bottom bar.** On a laptop it
   is still on the first screen, at the bottom. On a phone the first screen
   gains the phone (today the demo is below the fold) but the form is the
   compact bar: the button's words and the price line appear when the field is
   used or at the end of the story. This is the largest change and the one
   most likely to move conversion, in either direction.
2. **The scene is held while scrolling.** It adds about one screen height of
   scrolling before the next section. A reader who never scrolls sees the first
   moment only (the question, and AI thinking). Direction A shows its whole
   conversation without scrolling.
3. **The title is on two lines on a laptop.** COPY.md sets three. A phone
   keeps three.
4. **On a phone the three ticks come after the story**, not under the lede.
5. **The third moment says more than the approved copy.** A patient picking a
   named clinic illustrates the title, but it also suggests "named, so
   chosen". `docs/VOICE.md` §3 allows no forecast. If that reads too strong,
   the third step can be "Klinik Anda?" without the patient's reply.
6. **D or A.** D uses A's conversation as it is. The choice is between A's
   stage (everything on one screen, form under the lede) and D's story.

## What is a placeholder

- **New words, not approved**: the step names "Pasien bertanya", "AI
  menjawab", "Pasien memilih"; each patient's reply; "Dipilih pasien"; the
  line "Disebut juga, atau tidak?" under "Klinik Anda?"; the labels on the
  question cards ("Klinik kecantikan" and so on).
- **Examples and clinic names** come from direction A. The names are made up
  and **not** checked against real clinics. The caption "Nama klinik hanya
  ilustrasi." stays. The tab names wait for WORK-52.
- **The three clay clinics** on the cards are the ones the live hero already
  uses, the same three for every example.
- **Approved words, unchanged**: the title, the lede, the three ticks, the
  field, the button, the price line and the caption (COPY.md, S1).
- The dashed box under the hero stands for the rest of the page.

## Checked, and not checked

Checked in Chromium (Playwright):

- Twelve screen sizes from 320 × 568 to 1920 × 1080: the page never scrolls
  sideways, and the phone, the cards and the bar keep their place. A laptop
  sizes the phone by the screen's height.
- Every moment for the four examples; scrolling back up shows the earlier
  moment without replaying it.
- Choosing another example, by mouse or keyboard, keeps the page where it is.
  Tab reaches the examples, the three steps, the field and the button, in that
  order.
- Readers who ask for less motion get every change at once. Without script
  the whole conversation and all cards show, with no held scene.

Not checked:

- Safari and Firefox. The scene relies on `position: sticky`, `svh` units and
  `clip-path`, which all three support, but nothing was opened there.
- Real phones: the browser bars that grow and shrink, the on-screen keyboard
  over the bar, and the in-app browsers of Instagram and WhatsApp.
- How it feels at speed. Screenshots show each state, not the rhythm of the
  scroll; that is what the artifact is for.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The built prototype, self-contained. |
| `previews/` | The first screen and each moment at 1440 and 390 wide, at double resolution, and two storyboards. |
| `references/` | Two captures of flighty.com's hero while scrolling, for the breakdown above. |
| `src/styles.css` | Every style. The menu, type, form pieces, phone and conversation come from the live page and direction A; the held scene, the cards and the bar are new. |
| `src/index.src.html` | The page skeleton and the script that turns scrolling into the story. |
| `src/build.py` | Writes `index.html`. Holds the four examples. With `--artifact <file>` it also writes the page in the shape a claude.ai artifact takes. |
| `src/icons/` | Tabler icons 3.39.0 (MIT), the set and version the product uses. |

To rebuild after an edit:

```bash
python3 experiments/landing-hero-alur/src/build.py
```
