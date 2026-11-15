# Landing hero, direction D (Alur): one patient's story, playing by itself

> Status: design exploration, 2026-11-15 (Linear WORK-58). Not product code.
> Nothing in `src/` uses these files, and the live page is unchanged.

The founder asked for one more hero concept, made by taking apart how
[flighty.com](https://flighty.com/) designs its hero and bringing the same
design decisions to Nuave. This folder holds the breakdown and the concept.
It sits next to directions A, B and C of
[`experiments/landing-hero-benchmark`](../landing-hero-benchmark/README.md);
direction A (the one chosen so far) is refined in
[`experiments/landing-hero-panggung`](../landing-hero-panggung/README.md).

**Revised the same day, after the founder's review of the first version:**

1. The three ticks under the lede are gone: they did not help.
2. The story no longer waits for scrolling. It plays by itself, and the three
   step tabs ("Pasien bertanya" and so on) are gone.
3. The form stays in a bar that follows the screen.
4. Each kind of clinic has an icon in a coloured circle, different hues of
   the same weight.
5. The cards on the left are chips: the icon and the clinic's kind at 16px
   semibold, no question text, the same corner all round.
6. Eight kinds of clinic, in the founder's order: umum, kecantikan, gigi,
   hewan, sunat, mata, ibu & anak, lainnya.
7. The chips and cards no longer stand in a straight line.

**Revised again, after a second review:**

8. The icon colours come from a palette measured on Flighty (see
   [Colour](#colour)).
9. Less violet. The button is black, as Flighty's. The bar's glow and the
   card "Klinik Anda?" (its dashed edge, title, question mark and the box
   around it) are neutral grey.
10. The light behind the phone takes the colour of the kind of clinic in
    focus, kept faint.
11. The phone's screen is laid out like the ChatGPT app in the app's own
    store pictures, and the phone has no notch.

## See it

Open [`index.html`](./index.html) in a browser, on a laptop or a phone. It is
one self-contained file. The same page is hosted as an artifact, to try on any
device: [Hero Alur Nuave](https://claude.ai/artifact/18G9939f8FjSGFuP2XEJYj).

| | |
| --- | --- |
| Laptop: four moments of one story, the next kind of clinic, and the scene held in place after a short scroll | [`previews/alur-laptop.jpg`](./previews/alur-laptop.jpg) |
| Phone, the same six | [`previews/alur-ponsel.jpg`](./previews/alur-ponsel.jpg) |
| Flighty's colours as measured, and the icon palette made from them | [`previews/palet.jpg`](./previews/palet.jpg) |

A link can carry the state, joined by `-`: `t1` to `t8` (the kind of clinic),
`henti` (do not move on to the next kind), `diam` (no motion). For example
`index.html#t4-henti`.

The hero is also drawn in Figma, as layers the founder can adjust by hand:
page
[Hero - 15 Nov 2026](https://www.figma.com/design/pE6HryXbVyJo24lxqy6JZE/Nuave-Landing-Page?node-id=368-2)
of the file "Nuave Landing Page". Four frames: laptop 1440 and phone 390, each
as the first screen and as the scene held in place. Each frame is one moment,
the end of the first story. The layers are text, shapes and icon paths with
readable names; only the three clay clinics are pictures. Nothing there is
linked to styles, variables or components.

## Critique, measured against Flighty

The founder asked what makes this hero look tacky and machine-made next to
Flighty's. Both first screens were measured the same way on 2026-11-15, at
1440 × 900 in Chromium: every piece of text and every drawn box on screen,
read from the page's computed styles, then twelve seconds of pictures with no
input. Text inside pictures is not counted. Flighty's phone screen is a
picture; ours is live text, so our word count includes the conversation.

| On the first screen | This hero (D) | Flighty | Direction A |
| --- | --- | --- | --- |
| Words | 159 | 175 | 137 |
| Type sizes | 11 (64, 22, 20, 18, 16, 15, 14, 13, 12, 11.5, 11) | 7 (65, 18, 17, 16, 15, 14, 13) | 7 |
| Words set under 13px | 9 | 0 | 6 |
| Title weight | 500 | 700 | 500 |
| Boxes drawn (a fill, a border or a shadow) | 40 | 15 | 21 |
| Corner shapes | 9 | 4 (ten of the fifteen boxes share one) | 10 |
| Shadow recipes | 10 | 2 | 10 |
| Borders | 13 solid, 2 dashed | none | 3 solid, 1 dashed |
| Fill colours | 14, eight of them strong hues | 3, one strong (yellow) | 7, one strong (violet) |
| Faded text | 32 words, at 58% and at 50% | 47 words, at 20% | none |
| Moves with no input, in 12 s | up to 15 animations at once, 10 pieces | nothing | almost nothing once the story has played |

Direction A's column includes the prototype's own option bar, so its real
numbers are a little lower.

What the numbers and the pictures say:

1. **It takes Flighty's surface, not its substance.** Flighty's cards are the
   product's own output (real notifications), around a photograph of a hand
   holding the real app. Here the centre is an imitation of someone else's
   app, with made-up clinics and a caption that has to say so. Nothing on
   screen is Nuave's own product.
2. **Too many kinds of thing.** Chips, cards, a dashed slot, chat bubbles, a
   pill bar, a caption: 40 boxes in 9 corner shapes with 10 shadows. Flighty
   has one card, one corner and one layered shadow, and no borders at all.
3. **Colour without a job.** Eight hues, each used once, on decoration. Faded
   to 58% they turn pastel, next to clay toys and a pale blue glow. Flighty's
   one accent marks the stage in focus; the rest of its colour is content
   (the app's screen, airline marks, a photograph).
4. **Half-faded is neither on nor off.** Flighty drops what is out of focus
   to 20%, so it becomes background. Here seven chips sit at 58% and two
   cards at 50%: still asking to be read, and harder to read.
5. **The same fact, several times.** The three clinics are in the phone and
   again on the cards (21 words, twice). The picked clinic is marked by a
   black edge, a label, a number and the patient's reply.
6. **It does not rest.** Words stream, cards light, a ring pulses, the light
   changes colour, then the next kind starts. Flighty moves only when the
   reader scrolls.
7. **Stock parts.** Geist at weights 400 and 500, hairline borders together
   with soft shadows, outline icons in tinted circles, a glow behind a
   centred phone drawn in CSS, the same three clay miniatures for every kind
   of clinic. Each is common; together they are what a generated page looks
   like.
8. **Loose ends at a common size.** At 1440 × 900 about two fifths of the
   phone are under the bar or below the screen, the patient's question has
   scrolled out of the conversation, two of the eight chips are hidden and
   the caption is half covered. The gaps between the chips and the phone run from 62 to 154px,
   which reads as accident.

Shadows and corner shapes are as many in direction A: that debt sits in the
shared styles, not only in D.

What would change it most, in this order: one idea for the hero instead of a
whole funnel; something real and Nuave's own in the centre (a real answer
from a real audit, or the report); one card, one corner, one shadow, no
borders; one accent colour with a meaning; about six type sizes, none under
13px, and a heavier title; stillness after the first play.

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
  Each has a picture at its left: a logo, a face, an arrow in a coloured
  circle. The cards sit at different distances from the phone, not in a line.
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
| 2 | Proof sits next to the promise. | Trust before the picture. | Left out. Nuave has no awards, and the founder found the three ticks unhelpful. |
| 3 | The product's output is taken out of the device and shown at reading size. | The value is read, not guessed from a small screen. | The clinics AI names sit next to the phone as cards. |
| 4 | Everything is shown, one thing is in focus; the rest fades but stays. | Breadth and focus at once. | Eight kinds of clinic, one in focus. The named clinics light up as AI names them. |
| 5 | Each card has a simple, familiar picture, in varied colours. | The cards are quick to tell apart and pleasant to look at. | An icon in a coloured circle per kind of clinic; a clay clinic per named clinic. |
| 6 | The cards do not stand in a line. | The scene feels alive, not like a list. | Chips and cards each sit a different distance from the phone. |
| 7 | The structure is time: stages named after moments in the customer's day. | A story is easier to follow than a list of features. | The story still runs in order (the patient asks, AI answers, the patient picks), but it plays by itself and is not named in a bar. |
| 8 | The reader's scroll moves the time; the scene stays put. | The reader sets the pace. | Not taken. A reader who does not scroll would wait at AI's three dots, so the story plays by itself. The scene is only held in place for a short stretch. |
| 9 | One bar is progress, navigation and action. | The ask comes when the reader has seen the point. | The bar holds the action only: the form. It follows the screen. |
| 10 | The last stage changes the whole scene. | The ask is a moment, not a button. | At the end of each story the field takes the look of the open slot "Klinik Anda?". |
| 11 | Examples are specific and human ("Mom landed in New York"). | A real detail is believed. | Patients' questions in their own casual words; AI's short reasons. |
| 12 | The action is black; colour belongs to the content (cards, stickers), and one yellow marks "current". | Colour means something, and the button never competes with it. | The button is black. Colour belongs to the kinds of clinic, in Flighty's own palette. The reader's slot is neutral grey. |
| 13 | A phone gets less, not smaller. | The story must fit one hand. | Cards dropped; the kinds of clinic are a strip of chips that scrolls sideways; a compact bar like a chat's input row. |

**Not taken**, because it is Flighty's look and not a principle: the hand
photo, yellow on black, the laurel badges, the dark turn at the end, and the
floating menu pill (a decision about the site's header, outside the hero).

**Where D resembles Flighty**, said plainly: a centred phone with cards on
both sides that do not stand in a line, each with a picture at its left, a
pill bar at the bottom, a scene held in place while scrolling, a black
button, and now the icon colours, which are Flighty's. After the two reviews
D is closer to Flighty's look than the first version was. What differs is
what the pieces mean (kinds of clinic on the left, AI's answer on the right),
a bar that is a form, the story that plays by itself, and the ending.

## The concept

**The story is the title.** "Pasien sekarang tanya AI dulu sebelum pilih
klinik" has three beats, and the scene plays them in order, for one kind of
clinic at a time, without the reader doing anything:

1. **The patient asks.** The chip of that kind of clinic is in focus. The
   phone shows the patient's question, and AI "thinking". The clinic cards on
   the right are faint: no answer yet.
2. **AI answers.** The answer arrives word by word on the phone. Each time a
   clinic's row arrives, its card lights up on the right, with the same number
   as in AI's list.
3. **The patient picks.** The patient replies and picks the first clinic; its
   card is marked "Dipilih pasien". The other two step back. The dashed card
   "Klinik Anda?" becomes the open question.
4. **The ask.** The field in the bar takes the dashed grey look of
   "Klinik Anda?": the empty slot is the field to fill.

One story takes about twelve seconds. After a rest of about five seconds the
next kind of clinic starts, so a reader who only watches sees every kind in
turn. It stops moving on once the reader picks a kind themselves, and it waits
while the field is in use or the scene is out of sight.

**Eight kinds of clinic, as chips.** Klinik umum, kecantikan, gigi, hewan,
sunat, mata, ibu & anak, lainnya. Each chip is an icon in a coloured circle
and the name, 16px semibold. The eight colours come from Flighty's palette
(see [Colour](#colour)). Choosing a chip plays that kind's story. On a laptop the chips sit to the left of the phone, each a different
distance from it. On a phone and a tablet they are one strip that scrolls
sideways, with the chosen chip brought to the middle.

**The answer, as cards.** The three clinics AI names sit to the right of the
phone, each with a clay clinic at its top left, then the dashed card
"Klinik Anda?". They do not stand in a line either.

**The form is a bar that follows the screen.** "Website atau Instagram
klinik" and "Cek klinik saya di AI", with the price line under it. The scene
and the bar stay in place for a short stretch of scrolling (under half a
screen), then the page moves on. On a phone the bar is compact, like the input
row of a chat app: the field and a round send button. It opens into the full
form (the button with its words, the price line) whenever the field is in
use.

**The conversation always shows its newest message above the bar.** The
script measures how much of the phone is on screen and moves the conversation
up the way a chat does, so the whole story can be read on the first screen.

**The phone's screen is laid out like the ChatGPT app**, after the app's own
store picture: no notch, two floating buttons at the top, the person's
message in a soft blue bubble, the answer as plain text, the row of actions
under it, a pulsing dot while it "thinks", and the input row with the blue
voice button. The frame is still the dark phone of the live page.

**A light behind the phone** takes the colour of the kind of clinic in focus,
kept faint, and moves with the story.

## Colour

Flighty's colours were measured on 2026-11-15, from the colours its page sets
in code and from pixels of its hero, its footer stickers and the founder's
screenshots:

| Colour | Value | Where Flighty uses it |
| --- | --- | --- |
| Yellow | `#F7BE00` | The current stage in the bar, chips |
| Orange | `#FF9706` | Stickers |
| Red | `#E9504F` (also `#D92D20`) | Lettering, "delayed" |
| Pink | `#F899B2` | Lettering |
| Purple | `#874FBD` | Lettering |
| Blue | `#0085FF` | Links and small accents |
| Teal | `#13979A` | Lettering |
| Green | `#30C65A` (also `#08A85B`) | "Landed", tags |
| Lime | `#7AD32C` | The boarding pass |
| Dark indigo | `#2C218E` | The banner, the passport |
| Black | `#000000` | Every button that asks for an action |

The icon palette takes eight of them, one per kind of clinic:

| Kind of clinic | Value | From Flighty's |
| --- | --- | --- |
| Klinik umum | `#0085FF` | Blue |
| Klinik kecantikan | `#EF6A9A` | Pink, a little deeper so a white icon reads on it |
| Klinik gigi | `#13979A` | Teal |
| Klinik hewan | `#FF9706` | Orange |
| Klinik sunat | `#30C65A` | Green |
| Klinik mata | `#F7BE00` | Yellow, with a dark icon as Flighty's yellow has |
| Klinik ibu & anak | `#E9504F` | Red |
| Klinik lainnya | `#874FBD` | Purple |

The rules that go with it:

- **The button is black**, as Flighty's (the product's `ink-900`).
- **The reader's slot is neutral**: a dashed grey edge, a grey question mark.
  The bar's glow at the ask is grey too.
- **Colour belongs to the kinds of clinic**: their icons, and the faint light
  behind the phone, which follows the kind in focus.
- Violet is left in one place, Nuave's own mark in the menu.

## Decisions for the founder

1. **The form is in the bottom bar** (kept for now, at the founder's word). On
   a phone the bar is compact: the button's words and the price line appear
   only when the field is used. This is the change most likely to move
   conversion, in either direction.
2. **The story moves on to the next kind of clinic by itself.** This was not
   asked for; it follows from "the animation should just happen" and from
   having eight kinds to show. If a hero that keeps moving is unwanted, the
   link token `henti` shows the alternative: one story, then rest.
3. **The three ticks are gone.** COPY.md (S1) lists them, so building this
   needs that change approved there too.
4. **The title is on two lines on a laptop.** COPY.md sets three. A phone
   keeps three.
5. **The third beat says more than the approved copy.** A patient picking a
   named clinic illustrates the title, but it also suggests "named, so
   chosen". `docs/VOICE.md` §3 allows no forecast. If that reads too strong,
   the story can end on "Klinik Anda?" without the patient's reply.
6. **Two icons are a guess**: a bandage for "Klinik sunat" and three dots for
   "Klinik lainnya". Tabler has no closer picture for either.
7. **The phone now looks like ChatGPT.** The caption still says only "Nama
   klinik hanya ilustrasi." A reader could take the conversation for a real
   ChatGPT answer, and the product's rule is never to make up AI results. A
   caption that also covers the conversation ("Percakapan dan nama klinik
   hanya ilustrasi.") would need approval in COPY.md. The app's name appears
   once, in the input row ("Tanya ChatGPT"), which is this prototype's own
   rendering of the app's "Ask ChatGPT" and was not checked against the
   Indonesian app.
8. **Purple is still one of the eight icon colours** ("Klinik lainnya"),
   because it is in Flighty's palette. If any purple is too much, lime or
   grey can take its place.
9. **D or A.** D uses A's conversation as it is. Parts of D can also be
   brought into A. By the measurements in the
   [critique](#critique-measured-against-flighty), D is by far the busier of
   the two.

## What is a placeholder

- **Every conversation.** Kecantikan and gigi come from direction A; the six
  others are new. All are examples to judge the look with.
- **Every clinic name.** Made up and **not** checked against real clinics.
  The caption "Nama klinik hanya ilustrasi." stays.
- **New words, not approved**: "Dipilih pasien" and the line "Disebut juga,
  atau tidak?" under "Klinik Anda?".
- **The eight colours** of the kinds of clinic are new and are not tokens of
  the product. The two blues of the person's bubble and the blue of the voice
  button are measured from ChatGPT's store picture.
- **The three clay clinics** on the cards are the ones the live hero already
  uses, the same three for every kind.
- **Approved words, unchanged**: the title, the lede, the field, the button,
  the price line and the caption (COPY.md, S1).
- The dashed box under the hero stands for the rest of the page.

## Checked, and not checked

Checked in Chromium (Playwright):

- Twelve screen sizes from 320 × 568 to 1920 × 1080, plus short laptop
  screens (1366 × 657, 1536 × 730, 1280 × 720): the page never scrolls
  sideways, and on a laptop the first screen holds the story's end, "Klinik
  Anda?". A laptop sizes the phone, the words and the cards by the screen's
  height.
- The story plays without any scrolling, then moves on to the next kind.
  Choosing a kind by mouse, touch or keyboard plays it and stops the moving
  on; the page stays where it is. With the field in use the story waits.
- Tab reaches the kinds of clinic, the field and the button, in that order.
- Readers who ask for less motion get the finished story of the first kind,
  and nothing moves. Without script the same shows, with no held scene.

Not checked:

- Safari and Firefox. The scene relies on `position: sticky`, `svh` units,
  `clip-path` and `:is()`, which all three support, but nothing was opened
  there.
- Real phones: the browser bars that grow and shrink, the on-screen keyboard
  over the bar, and the in-app browsers of Instagram and WhatsApp.
- Whether a hero that keeps moving helps or distracts. That needs real
  readers, not screenshots.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The built prototype, self-contained. |
| `previews/` | Six pictures each at 1440 and 390 wide, at double resolution, two storyboards and the palette sheet. |
| `references/` | Two captures of flighty.com's hero while scrolling, for the breakdown above. |
| `src/styles.css` | Every style. The menu, type, form pieces, phone and conversation come from the live page and direction A; the held scene, the chips, the cards and the bar are new. |
| `src/index.src.html` | The page skeleton and the script that plays the story. |
| `src/build.py` | Writes `index.html`. Holds the eight kinds of clinic and their conversations. With `--artifact <file>` it also writes the page in the shape a claude.ai artifact takes. |
| `src/icons/` | Tabler icons 3.39.0 (MIT), the set and version the product uses. |

To rebuild after an edit:

```bash
python3 experiments/landing-hero-alur/src/build.py
```
