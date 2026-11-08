# Illustration color refresh (2026-11-08)

The founder asked for the 3D illustrations on the landing page and in the audit
journey to be more colorful, like real objects, taking Airbnb's 3D icons as the
reference. This folder records why the old set looked flat, what we took from
Airbnb, and how the new set was made, so it can be redone or extended.

![Before (left) and after (right)](./before-after.webp)

## What was wrong with the old set

All 21 pictures (9 in `public/landing/`, 12 in `public/v2/3d/`) used one shared
palette: cream, sage green and light wood. Measured on the coloured pixels of
every image:

- 89% of them were red, orange or yellow hues, and almost all of that was the
  same cream/tan/wood. Blue, violet and pink together were under 1%.
- The sage green is so grey that it barely counts as a colour (low
  saturation). It was used for every awning, sign, cross, text line and bar.
- Average saturation was 0.35 (0 is grey, 1 is full colour).

The result: every object (a magnifier, a clipboard, a phone, a clinic) looked
like it was made of the same beige clay, nothing stood out from the light
page, and the set did not match the violet product either.

## What we took from Airbnb

Airbnb's 2025 3D icons (house, hot-air balloon, bell and so on) do not force
the coral brand colour onto everything. Each object keeps the colours it has
in real life (terracotta roof, striped balloon, silver bell), rendered soft
and rounded. Rules we used:

1. Colour comes from what the object really is.
2. Several hue families per picture: one lead colour plus small bright
   accents.
3. Mixed real materials: plaster, roof tile, glass, metal, paper, plastic,
   leaves.
4. Cream and wood only as small supporting parts.
5. No forced brand colour; violet appears only where it fits (a phone case,
   a chart bar, a sparkle).

## How the new set was made

- Images generated with Codex CLI 0.167.0 (signed in with ChatGPT, its
  built-in image tool), one call per picture, with the old picture attached
  so the subject, angle and layout stay the same.
  [`style-brief.txt`](./style-brief.txt) is the shared brief;
  [`prompts.json`](./prompts.json) holds each picture's notes.
- The three journey clinic stages (`kedai-bare`, `kedai-open`, `kedai-busy`)
  and the small clinics inside `phone-chat` were made with the new
  `kedai-busy` attached too, so they show the same building.
- `focus-product` and `beauty-thumb` share one picture, as before.
- Backgrounds, two ways:
  - Nine pictures with large white or light parts or enclosed gaps
    (`kedai-bare`, `kedai-open`, `kedai-busy`, `website`, `website-card`,
    `bubble-loupe`, `envelope`, `focus-brand`, `form`) were generated a
    second time by Codex with a real
    transparent background, using the first colored version as the
    reference. A first cut of them on white let the background removal
    leak into white walls and cards; the review of the PR caught it
    (the website card was see-through on the violet paid screen).
  - The other twelve were generated on white and cut out by flooding in
    from the image edge, with any see-through pocket enclosed by the
    object refilled from the original pixels; soft shadows were kept as
    see-through dark.
  - Checked with a script that counts enclosed see-through pixels and by
    rendering every picture on violet `#3a22cc`, `#f5f3ff` and white. The
    count cannot catch a gap wrongly filled with white; the renders and a
    second review did (the sign bracket and the clipboard clip, now
    regenerated). What is left are small gaps of up to about 40 pixels
    between leaves and in a scooter wheel, which are meant to be open.
- Each new picture keeps the old file's exact pixel size and is fitted
  inside the old object's box, so no code or layout changed. Where the new
  shape differs it is a little smaller than the box (the street is about
  6% narrower, its empty lot still in the middle).
- `street.webp` keeps its empty lot in the middle, under the
  "Klinik Anda?" marker.
- `public/v2/email/kedai-busy.jpg` was rebuilt from the new `kedai-busy` on
  the email card tint (`#f5f3ff`).
- Checked in the real app (synthetic mode, local, first version of the
  set): `verify-nuave drive all` passed all six journey features, and the
  landing sections were screenshotted at 1280 and 390 px wide. That
  evidence is in the git-ignored `.local-evidence/` folder, not in Git.

The Figma file (page 11) still has the old colours; it needs the new images
if it should stay the reference.
