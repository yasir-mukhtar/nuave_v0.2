# Nuave design guide

> Status: **Canonical current UI/design authority**
> Updated: 2026-11-07 (Spec 024 D-3: the designed report PDF's fonts); 2026-10-21 (v2 mobile journey from the founder's Figma file)

This guide governs Nuave's presentation layer. Product, audit, voice, privacy,
and journey contracts remain governed by their canonical documents in
[`docs/INDEX.md`](./INDEX.md). This document does not change those contracts.

## Approved stack

- **shadcn/ui** provides generic reusable components.
- **Base UI** provides the behavioral and accessibility foundation underneath
  shadcn components.
- **Tailwind CSS v4** provides styling, layout, responsive behavior, and the
  token bridge.
- **BeUI** provides higher-order visual character, AI UI, progressive
  disclosure, and meaningful interaction patterns. Search its registry before
  building a custom animated, AI, or disclosure component.
- **Motion** (`motion/react`) is the one animation engine. Since the v2
  journey (2026-10-21) it carries the journey's screen transitions, sheets and
  small state changes, through the shared presets in
  `src/components/motion/` (see Motion and accessibility).
- **Tabler Icons** is the canonical generic icon library.

The visual baseline is the **v2 kit** in the founder's Figma file
(`eXCVryQzgx93oaYTR9NYGA`), in its **violet** version since 2026-10-23
(page 11, mobile journey J01–J35): a white canvas, cool ink neutrals, quiet
hairlines, two elevations, and **one violet accent**. The orange version
(page 09) stays in Figma but is no longer used. Figma keeps the kit's
variable names, so the accent ramp is still called `ember` in code; its
values are the "Nuave v2" collection's Violet mode.

### v2 visual system

- **Colour.** Ink `--ink-900…400`, lines `--line-300/200`, stone surfaces
  `--stone-100/50`, cream `--cream` (a pale lavender, #f5f3ff) for the two
  calm moments (the "how customers ask" band and the report-ready page).
  The violet accent `--ember-50…900` appears at most once per screen: the
  commit buttons (`--commit`, `--ember-650` = ember-600 #4129e0: pay, run
  the audit, open the report; white labels read 8.0:1), a brand accent word
  (ember-500) and small violet text (ember-700, for contrast). Small grey
  text is ink-500 or darker on white and stone-50, and ink-600 on stone-100
  and cream, where ink-500 reaches only 4.6:1 and 4.8:1, too close to the
  4.5:1 line (ink-400 is for borders, icons and disabled controls only).
  Selection is ink, never ember: a 2px ink edge on stone-50 (`--edge-ink`).
  Errors are red, never violet: Jeton red from Figma page 09's "JETON"
  study. Error text is `text-error` (`--red` #bc2410, 6.2:1), a wrong
  field's edge and warning icons `--red-edge` #e02e14 (`--edge-error`), and
  a problem box `bg-error-light`. Running states and highlights stay violet.
- **Shape.** Chips 22px pill, buttons and inputs 14px, tiles 16px, cards
  20–24px, sheets 28px (`--radius-token-*`). Two shadows on the white
  canvas: `--elevation-card` and `--elevation-float`. The full-violet paid
  reading (J09) uses its violet-tinted pair, `--elevation-ember-pill` and
  `--elevation-ember-card`, and `--glow-reading`; the report beads use
  `--bead-ember` / `--bead-ink` and their shadows. Components name these
  tokens; they do not write colours or shadows inline.
- **Frame.** The journey is one 480px phone column (`JourneyPage`): a top bar
  (back · Bantuan, or Simpan & keluar · Bantuan) and a fixed bottom bar with
  the three-step progress on its top edge, "Kembali" left and the one forward
  action right. Desktop shows the same column until its own design exists.
- **Illustration.** The custom 3D miniatures live in `public/v2/3d/` as WebP
  at about twice their largest size (`Art`); the kedai (now a small clinic)
  is the same building made busier across the steps (bare → open → busy).
  The files are trimmed to the object, while Figma's carry clear space, so
  a call site sizes the picture to what Figma shows, not to the frame (the
  J11 option pictures are the exception: untrimmed, in a 64px box). Email
  uses PNG/JPEG copies in `public/v2/email/`.
- **Pickers.** Option rows (single choice with a 64px miniature), chips
  (multi or single), 2 × 2 tiles, tick rows (`CheckRow`), and "+ Lainnya"
  (`ChipAdder`), all on Base UI radio, toggle and checkbox semantics.

## Composition and ownership

Use the smallest approved component that fits the job:

```text
Base UI → shadcn → Nuave product components
                         ↑
                 BeUI interactions
```

- `src/components/ui/` contains generic shadcn/Base UI primitives only.
- `src/components/agents/` contains borrowed or composed BeUI AI-oriented
  components.
- `src/components/motion/` contains reusable low-level motion only when a
  retained interaction needs it.
- `src/components/product/` contains Nuave-specific semantic composition.
- Existing feature-local components do not need to move solely to satisfy this
  tree. New and migrated components should use these boundaries where useful.

Product components compose approved generic primitives; product meaning must
not leak into `ui/`. Do not recreate a generic button, field, dialog,
disclosure, sheet, or progress primitive when an approved component can serve
it. Record the source/name of borrowed BeUI components in the implementation
verification record so their provenance stays reviewable.

## Tokens, typography, and icons

`src/styles/tokens.css` is the single owner of global design values: canvas and
surface colors, ink and muted text, borders, radii, spacing, shadows, type
scale, focus, semantic status colors, and motion values. `src/app/globals.css`
is the application adapter and Tailwind/shadcn bridge; do not create a second
`theme.css` or duplicate semantic ownership. Components consume semantic tokens,
not ad hoc raw values.

### Typography families

`src/app/fonts.ts` is the only font-loading owner.

- **Geist Sans** is the canonical interface and marketing font.
- **Geist Mono** is the canonical technical/code font.
- A system serif stack is allowed only inside bounded report-display surfaces
  such as the report cover name, editorial section headings, and result metrics.
- **The designed report PDF** (Spec 024 D-3, from 2026-11-07) has its own four
  families, loaded in `src/app/fonts.ts` as static files (one weight per file,
  so Chromium embeds them as TrueType) and used only inside the PDF pages
  (`/r/print` with the designed print on): **Newsreader** for headlines and
  big numbers, **Geist** for text, **Roboto Condensed** for labels and page
  numbers, and **Geist Mono** only for text that shows code. Newsreader and
  Roboto Condensed are the two families added for the PDF.

Do not add per-component font loaders, introduce Inter or another UI font, or
use the report serif as a second application-wide type system. Exception:
Roboto Condensed is allowed inside the designed report PDF's pages only
(Spec 024 D-3), never in the app's interface.

### Canonical scale

The only general text sizes are:

| Token | Size |
| --- | ---: |
| `--type-size-xs` | 12px |
| `--type-size-sm` | 14px |
| `--type-size-base` | 16px |
| `--type-size-lg` | 18px |
| `--type-size-xl` | 20px |
| `--type-size-2xl` | 24px |
| `--type-size-3xl` | 32px |
| `--type-size-4xl` | 48px |
| `--type-size-5xl` | 64px |

Tailwind's standard `text-*` utilities map to these same values. Do not create a
parallel mathematical scale or arbitrary one-off sizes for normal UI copy.

### Semantic roles

Prefer semantic role classes for product and marketing copy:

- `type-display` — major hero/display text; the only strongly fluid role;
  fluid 36–64px (36px minimum since 2026-10-25, Spec 020 D-1).
- `type-heading-xl` — expressive section/page heading; fluid 32–48px.
- `type-heading-lg` — 32px heading.
- `type-heading-md` — 24px heading.
- `type-heading-sm` — 20px heading.
- `type-copy-lg` — 18px intro/emphasized copy.
- `type-copy` — 16px default reading copy.
- `type-copy-sm` — 14px supporting copy.
- `type-label` — 14px labels and controls.
- `type-label-sm` — 12px metadata and compact labels.
- `type-mono` — 14px technical/code text.
- `type-mono-sm` — 12px compact technical identifiers.
- `type-label-lg` — 16px medium labels (chips, step eyebrows).
- `type-label-strong` — 14px semibold text links and emphasised labels.
- `type-label-sm-strong` — 12px semibold eyebrows (e.g. "AI Visibility
  Report").
- `type-caption` — 12px regular notes and counters.
- `type-title` — 18px semibold titles inside a screen (section titles).
- `type-title-sm` — 16px semibold titles (rows, sheet headers).
- `type-number` — 64px result numbers (report, J32).

Each role owns font family, size, weight, line-height, and tracking. Color is a
separate semantic concern. Do not mix a role with competing local font-size,
font-weight, line-height, tracking, or font-family declarations.

Native `h1`–`h6` elements provide semantics only. They intentionally do not
impose visual sizes. Choose visual hierarchy explicitly with a semantic role or,
where attaching a global class is impractical, the corresponding canonical
`--type-*` tokens.

### Responsive typography

Keep responsive behavior intentional and scarce:

- `type-display` uses `clamp()` for large display moments.
- `type-heading-xl` uses `clamp()` for expressive section headings.
- normal copy, labels, controls, and ordinary headings stay stable across
  breakpoints;
- do not create page-specific mobile/desktop typography systems.

### Report exception

Report display typography is a bounded editorial exception. Its serif display,
heading, title, and metric values live in `tokens.css` and may only be used
inside the historical report renderer. The designed report PDF (Spec 024)
uses Newsreader instead of the system serif stack; its type roles and sizes
are the `.report-pdf` block in `tokens.css`, and each role's minimum size is
listed in `src/lib/report-pdf/type-roles.ts`. The v2 direct-ten report (J32–J35)
uses the core Geist roles throughout, like the rest of the journey.

### Drift guard

`npm run check:typography` rejects legacy perfect-fourth tokens, Inter, the old
text-color/font-size collision, arbitrary Tailwind typography, non-canonical
650 weights, and raw CSS font sizes outside the canonical owner. It runs as
part of `npm run check` and therefore `npm run verify`.

Use Tabler for generic interface icons. A different icon is allowed only for a
specific non-generic product asset or a documented compatibility reason. Do not
add Lucide or another general-purpose icon library.

## Motion and accessibility

Motion communicates a meaningful state transition, progressive disclosure, AI
activity, or visual character; it is not ambient decoration. Prefer named
`fast`, `base`, and `slow` durations with one ease-out curve.

The v2 journey's motion (benchmark: Airbnb's host flow) comes from
`src/components/motion/`: `presets.ts` (the standard and exit curves and three
springs: settle, sheet, pop), `JourneyScene` (a new step slides in from the
side the person is heading, 28px with a fade; the next view of the same
question cross-fades instead), `BottomSheet` (rises from the bottom; drag the
handle down past a third, or flick, to close) and `useMotionAllowed` (false on
the server, under reduced motion, and where `matchMedia` is missing, so tests
see instant swaps). Small moments: press scale 0.97, chip checks pop in,
progress fills grow, findings and question rows drop in one after another, the
kedai builds up across the chapter covers, and the magnifier sweeps only while
a website is really being read. Do not use
decorative perpetual loops, cursor glows, marquees, drifting gradients, or
animated filler. Indeterminate activity indicators may loop only while genuine
work is in progress. Reduced-motion mode must remove unnecessary spatial motion
while preserving the state and information: every enter, exit and height
change checks `useMotionAllowed` (fades may stay), and `MotionPreferences`
(Motion's `reducedMotion="user"`, around the whole app) drops any movement a
component forgot to check. Do not retain global Lenis scrolling
unless a concrete customer experience justifies it here.

The report's answer panel (Spec 021 Part D) is the one ease-in-out exception,
at the founder's request: the shadcn `Sheet` slides in from the right with
`--ease-in-out` (420ms, transform only) while its overlay fades (opacity
only). It uses the sheet's own CSS transitions, not Motion; under reduced
motion it appears at once, without sliding (the site-wide reduced-motion rule
shortens every transition).

All migrated interactions preserve keyboard operation, visible focus, Escape
and focus-return behavior where applicable, status announcements, responsive
layout, and approximately 44px touch targets. Presentation refactors must not
change provider-call gates, audit/report semantics, validation, persistence,
or handoff contracts.

## Prohibited competing stacks

Do not introduce or retain a second generic UI, primitive, motion, icon, or
font system. In particular, do not add new HeroUI components, bespoke generic
primitive layers, Lucide icons, or global Lenis scrolling. HeroUI may remain
only temporarily while an active feature slice is being migrated; it is removed
once the repository-wide active-code search proves there are no consumers.

## Design judgment

These are reusable presentation judgments. They do not define product meaning,
behavior, or copy; those remain owned by the contracts listed in
[`docs/INDEX.md`](./INDEX.md).

### Avoid card soup

Do not give every concept its own card, bordered panel, or raised surface.
Establish hierarchy first through layout, spacing, typography, alignment, and
grouping. Use a container when it communicates a meaningful boundary, state, or
interaction, not merely because content exists.

### Visual prominence follows product importance

Visual hierarchy should reflect what matters most to the customer's current
task. Implementation complexity, data volume, backend importance, or
engineering effort must not determine visual prominence.

### Mobile is an intentionally composed state

Treat mobile as a deliberate composition, not a desktop layout that has merely
become narrower or vertically stacked. Decide information order, what is
visible first, density, grouping, primary-action placement, touch-target
usability, and progressive disclosure on purpose. Typography stays governed by
the responsive-typography rules above; this principle does not authorize
page-specific mobile typography systems.

## Where recurring design knowledge belongs

When a recurring design failure is observed, first check whether an existing
canonical Nuave document already owns the decision. If none does:

- judgment that requires interpretation belongs in this guide;
- repeatable presentation mechanics belong in tokens, components, or shared
  styles;
- objectively detectable violations belong in deterministic checks;
- an isolated failure does not become a global rule without evidence that it
  recurs.

This keeps this guide from accumulating one-off preferences while still letting
repeated failures improve the system.
