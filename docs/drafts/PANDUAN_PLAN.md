# Panduan Nuave plan

> Status: **Approved by the founder on 2026-11-08**, with the decisions in §11.
> P-14 (structured data) was approved the same day.
> Written: 2026-11-08. Revision 5 (2026-11-08) records the founder's
> decisions. Independent review: PASS on revision 4, after four rounds.
> Owner: Yasir (founder).
> Scope: the umbrella plan for every Panduan session: structure, design,
> content, technical set-up, and how it joins the main product later.
> Promotion path: §14.

## 0. How a session uses this plan

1. Read §1 (what and why) and §2 (rules). Then read the ledger row you will
   work on (§12): its **Read** column lists exactly what else to load, and
   its **Done when** column is the finish condition.
2. Work on one ledger item per session, so it can be reviewed the same day.
3. At the end, fill in the row's **PR** and **Date** columns, set its status,
   and name the next item.
4. If an item needs a decision this plan does not make, stop and ask the
   founder. Do not guess.

Main-repository documents are linked with absolute GitHub addresses, so the
links work from the Panduan repository too. The Panduan repository also keeps
pinned copies of the few texts its pages must match (§10.2).

## 1. What Panduan is, and why

**Panduan** is Nuave's public library of guides. It shows business owners,
and the vendors or developers who build their websites, how to carry out the
advice in a Nuave report, and how search and AI answers work in general.

It does two jobs:

1. **Earn trust and citations.** Clear, sourced, honest pages that search
   engines and AI answers can quote.
2. **Carry the "how" for the report.** The report says *what* to do. Each
   recommendation can later link to one Panduan page that says *how*, step by
   step, for the owner's website platform (§9).

What it is **not**:

- not a blog: no feed of latest posts, no dated news;
- not a course you must take in order (it may offer ordered paths later);
- not a place for claims or advice the report itself may not give (§2).

Founder's settled answers (2026-11-08): the name is **Panduan**; readers are
business owners **and** their vendors or developers; content is **general**,
not clinic-only; **Indonesian only** for now.

### Benchmark summary (2026-11-08)

The shape comes from a benchmark of Webflow University, Framer Academy,
Ahrefs Academy, Moz and Backlinko's learning hubs, Google Search Central,
MDN, Stripe and Vercel docs, Mintlify-style docs and Wikipedia, plus the
Diátaxis documentation framework.

| Source | We take |
|---|---|
| Webflow University | Entry by goal ("Saya ingin…") and by role (owner or vendor); a glossary |
| Framer Academy | Small units tagged with several topics, not long courses |
| Ahrefs Academy | Free tools that lead into the product (later, if ever) |
| Moz, Backlinko | One term, one page |
| Google Search Central | Basics, tasks and reference kept apart; task-shaped titles; "last checked" dates |
| MDN | Levels and short checks after a path (later) |
| Stripe, Vercel | Prominent search; copy-ready blocks |
| Mintlify-style docs | Copy a page as text (later) |
| Wikipedia | Dense links; a page may start short and grow |
| Diátaxis | Every page is one of four kinds; mixing kinds confuses readers |

The chosen form is a **documentation and wiki hybrid with a handbook feel**.

## 2. Rules every Panduan page follows

1. **Never contradict what Nuave's report says or refuses to say.** The
   sources, in this order:
   - the report playbook,
     [`docs/content/report/PLAYBOOK.md`](https://github.com/yasir-mukhtar/nuave_v0.2/blob/main/docs/content/report/PLAYBOOK.md);
   - the playbook lines in
     [Spec 025 Appendix A](https://github.com/yasir-mukhtar/nuave_v0.2/blob/main/specs/025-report-v3-phase-0/SPEC.md#appendix-a-playbook-lines-f-2-for-q-2)
     ("Biasanya oleh", "Perkiraan waktu", "Cek", "Rujukan"), until they move
     into the playbook;
   - the "What we will not do" list in
     [`docs/REPORT_V3_PLAN.md`](https://github.com/yasir-mukhtar/nuave_v0.2/blob/main/docs/REPORT_V3_PLAN.md) §9;
   - the Report v3 Glossary, for any term both define.

   Panduan may cover more ground (keyword research, writing, routines), but
   where these speak, Panduan says the same thing.
2. **Panduan never advises:**
   - paying for placement, or anything that "guarantees" being named;
   - fake, paid, rewarded or selectively requested reviews (asking only
     happy customers);
   - adding structured-data code, special AI files (such as llms.txt) or
     markup as a fix. Checking that markup a site *already has* matches its
     visible text is allowed, because the playbook says so. Teaching basic
     structured data as ordinary search practice is also allowed (P-14),
     never as an AI fix and never with a promise;
   - asking to be added to "best of" list articles;
   - letting AI companies train on the owner's site. Kamus pages may explain
     what training crawlers are, without advice either way;
   - medical claims, results or promises about treatments;
   - dates for when AI will start naming a business;
   - for health businesses: superlatives such as "terbaik", comparisons with
     other providers, or patient testimonials in their own advertising
     (Permenkes 1787/2010, see the playbook's source note). Examples on any
     page follow this too, so no example models what a clinic may not do.
3. **Every factual claim names its source**, preferably the official one
   (Google, OpenAI, Microsoft, the platform's own help). Every page shows the
   date its sources were last checked, as "Diperiksa 8 November 2026"
   ([`VOICE.md`](https://github.com/yasir-mukhtar/nuave_v0.2/blob/main/docs/VOICE.md) §4).
   **A source is linked only after the writing session has read it directly**,
   and the date read is recorded in the page's `sources`. If a session does
   read OpenAI's or another source directly that the playbook marks as "not
   read directly", it tells the founder, so the playbook's "Sources checked"
   note and the report's links (Spec 025 A-11) can catch up. A source that could
   not be opened directly (as with OpenAI's help pages and Permenkes 1787/2010
   so far, see the playbook's source notes and Spec 025 A-11) is named without
   a link, the same way the report treats it, until a direct read succeeds.
4. **Say what is not known.** If a provider does not publish how something
   works (for example, where ChatGPT's local listings come from), the page
   says so, and does not repeat third-party guesses as fact.
5. **Indonesian, written to VOICE.md.** Address the reader as **Anda**. No em
   or en dashes in prose, no hype, no guarantees, short sentences, and the
   terminology table. Panduan gets its own register (PG-03).
6. **General first, business type second.** Pages are written for any small
   business. Type-specific rules sit in clearly marked boxes or tabs, or in
   the "Khusus jenis bisnis" section.
7. **No customer data.** No customer names, report findings, screenshots of
   real reports or quotes without the founder's written approval
   ([AGENTS.md](https://github.com/yasir-mukhtar/nuave_v0.2/blob/main/AGENTS.md)).
   Examples use invented businesses that are labelled as examples.
8. **Screenshots of business profiles come from a real profile** (founder
   decision, 2026-11-08). Profil Bisnis Google and Bing Places screenshots
   are taken from a real business's profile, with its owner's written
   permission and its name, address and other details hidden (§8.4). Never
   a profile, listing or review for an invented business.
9. **No author names** (founder decision, 2026-11-08: Panduan is not a blog).
   Pages show no writer or reviewer name. A short "Cara kami menyusun Panduan"
   page, also without names, says how pages are made: drafted with AI help,
   checked against official sources, and dated. This keeps authorship honest
   without a byline.
10. **Every page ends with something to do or somewhere to go next.**

## 3. Address, code home and isolation

### Address: `panduan.nuave.ai` (P-1)

The apex `nuave.ai` still serves the v1 product and is "untouched" by
decision (DECISION_LOG, 2026-08-19). The product runs on `v2.nuave.ai`, which
is noindex. A folder like `nuave.ai/panduan` is therefore not available without
reopening the domain plan. A subdomain is the practical choice:

- it can be built, deployed and indexed on its own;
- Google handles subdomains fine for search; the usual argument for a folder
  (sharing the main site's standing) does not apply while the main site is v1;
- if the apex later moves to this product, the pages can stay, or move to
  `nuave.ai/panduan/…` with permanent (301) redirects. Page paths are built to
  survive either move (§5.4).

### Code home: a separate repository (P-2)

Recommended: a new repository, `nuave-guide`, under the same GitHub account.
Its own build, deploy and review, so it cannot break the main track.

PG-01 gives the new repository its own `AGENTS.md` (and a `CLAUDE.md`
pointer) that carries over the rules that must still hold:

- merge, deploy, publishing and visibility changes are founder-only;
- no paid tools without a founder decision;
- one verdict comment on each PR from an agent that did not write it
  (`PASS`, `PASS+NOTES` or `FAIL`), as in the main
  [`WORKFLOW.md`](https://github.com/yasir-mukhtar/nuave_v0.2/blob/main/docs/WORKFLOW.md)
  "Evidence per change";
- for Panduan, this plan's ledger plus the page process (§8.3) replaces the
  main repository's specification gate. The founder confirms this with P-2.

### Building and deploying without using Actions minutes (P-8)

The GitHub account works within about 2,000 Actions minutes a month
(DECISION_LOG, 2026-10-28). Recommended: a **private** repository deployed by
**Cloudflare Workers Builds**, which builds on Cloudflare, gives each PR a
preview address, and uses no Actions minutes. The content checks (§10.3) run
inside that build, so a failing check fails the build.

A public repository would also save minutes, but it publishes every draft,
rejected page and review comment before the founder approves them, and GitHub
pages can be indexed before the site is. That conflicts with the review gate
(P-10) and needs a founder decision under AGENTS.md. Not recommended.

If GitHub Actions is ever used to deploy, it uses its own Cloudflare API token,
scoped to the `nuave-guide` worker only, never the main repository's token.

### What changes in the main repository (`nuave_v0.2`), and when

**No product code, CI or spec changes before Phase 2.** Only these small
documentation changes, each as its own pull request:

1. **When this plan is approved (PG-00):** a `DECISION_LOG.md` entry recording
   the approval and the founder's decisions; a pointer row in
   `docs/INDEX.md` that also says "When `PLAYBOOK.md` or Spec 025 Appendix A
   changes, open an issue in `nuave-guide`"; and the reconciliation in §14.
   `PLAYBOOK.md` itself is **not** touched: a unit test requires its code copy
   (`src/lib/audit/report-playbook.ts`) to match it byte for byte, and that
   copy is text the live report writer reads.
2. **When PG-01 moves this plan to the Panduan repository:** the main
   repository's draft (`docs/drafts/PANDUAN_PLAN.md`) is
   replaced by a one-line pointer.
3. **The Panduan register (PG-03):** it lives in the Panduan repository first.
   It is proposed as `VOICE.md` §7.6 only in Phase 2, so the main canonical
   voice document does not change before then.

One exception, only if the founder chooses it under P-7: a request to the
Report v3 session to rename the worksheet's "Panduan" tab before Spec 025
Part B ships. That would change approved specs now, inside that session's own
work, not as Panduan work.

**Catching playbook changes.** The Panduan repository's AGENTS.md tells every
content session to compare the source commit recorded in `reference/` with
the latest main-repository commit that touched `docs/content/report/PLAYBOOK.md`
or `specs/025-report-v3-phase-0/SPEC.md`. The main repository is private, so
the AGENTS.md also says how to read it: add `yasir-mukhtar/nuave_v0.2` to the
session with read access, or use `gh api`. If the commits differ, the session
first compares the pinned text itself with the current text (a spec's status
line changing is not a content change). Only if the pinned text changed does
it update the pinned copies and the affected pages, or stop and tell the
founder.

### Site generator: Astro Starlight (P-3)

Panduan is a content site: mostly static pages, read on phones, that must be
easy for crawlers to read. Recommended: **Astro with Starlight**, a
documentation theme.

- Plain HTML with almost no JavaScript: fast on phones, clean for crawlers.
- Built in: sidebar, Pagefind search (works without a server, supports
  Indonesian word stemming when the locale is `id`), tabs that stay in sync
  across pages (`syncKey`), numbered steps, cards, notes, badges.
- Deploys as static files to Cloudflare Workers (the product's platform, on
  the Workers Paid plan).
- Pages are Markdown (MDX) files in Git, written and reviewed as normal PRs.

Starlight's defaults must be adjusted to DESIGN.md in PG-01 (§7.2). The main
product's one-UI-stack rule covers the product app; Panduan is a separate
site. The founder confirms this reading with P-3.

Alternative: Next.js with Fumadocs, which matches the product's stack but is
heavier for a content site. Hosted tools such as Mintlify are paid
subscriptions and are not needed.

## 4. Who reads it

| Reader | Arrives from | Wants |
|---|---|---|
| **Business owner** (main reader) | Later, a report link; Google; an AI answer; a link sent on WhatsApp | Plain words, what to do this week, and whether to do it themself or ask their vendor |
| **Vendor or developer** | A "Pesan untuk tim web Anda" message the owner forwarded | The exact change, how to check it, and the source |
| **Someone searching a term** | Google or an AI answer | A clear definition and where to go next |

Owners read mostly on phones, often in short gaps. Vendors read on laptops.

## 5. Information architecture

### 5.1 Five kinds of page

Every page is exactly one kind. Explanation inside a task page is kept to two
to four sentences and links to a Dasar or Kamus page.

| Kind | Diátaxis kind | Answers | Example |
|---|---|---|---|
| **Langkah** | How-to guide | "Bagaimana cara saya…?" | Izinkan bot pencari masuk ke website Anda |
| **Dasar** | Explanation | "Kenapa / bagaimana ini bekerja?" | Cara ChatGPT mencari jawaban |
| **Kamus** | Reference | "Apa itu…?" | robots.txt |
| **Jalur** | Tutorial (ordered path) | "Mulai dari mana?" | 30 hari pertama |
| **Mitos** | Explanation, special case | "Benarkah…?" | Apakah saya perlu llms.txt? |

Mitos is its own kind because honest myth-busting is where Nuave differs most
from agencies.

**Names next to the report.** The report PDF also has a "Langkah" page per
recommendation, a "Cara membaca laporan" page and an "Untuk tim web Anda"
page (Report v3 plan, its "Format of the report PDF" paragraph and P1.1). Panduan uses the same words for the same
ideas, so the two read as one family: a report Langkah page will link to the
Panduan Langkah page of the same item, and Panduan's vendor hub is also called
**"Untuk tim web Anda"**. Panduan has no page that repeats the report's own
reading guide.

### 5.2 Sections (sidebar), full library

```text
Panduan
├── Mulai di sini
│   ├── Apa itu Panduan, dan cara memakainya
│   └── Cara kami menyusun Panduan
├── Langkah
│   ├── Website bisa dibaca           (bots, Search Console, text not images)
│   ├── Profil dan listing            (Profil Bisnis Google, Bing Places, directories)
│   ├── Ulasan
│   ├── Konten                        (service pages, FAQ, who the experts are, writing)
│   ├── Ukur hasil
│   └── Bekerja dengan tim web
├── Dasar
├── Rutinitas                         (Jalur pages)
├── Khusus jenis bisnis
│   └── Klinik dan rumah sakit        (others only when demand appears)
├── Mitos dan fakta
├── Kamus
└── Untuk tim web Anda                (one technical hub page, §5.5)
```

A section appears in the sidebar and on the home page only once it has at
least one published page.

### 5.3 Ways in

- **Search** on every page (Starlight's built-in Pagefind, locale `id`).
- **Goals** on the home page ("Saya ingin…"), only for goals that have pages.
- **Roles**: "Saya pemilik bisnis" and "Saya mengurus website orang lain".
- **Report links** (§9, later), straight to one Langkah page.
- **Term links**: the first use of a Kamus term on a page is a plain link to
  it. Hover previews are Phase 4.

### 5.4 Addresses (URLs)

- Pattern: `/{kind}/{slug}`, for example `/langkah/izinkan-bot-pencari`,
  `/kamus/robots-txt`, `/mitos/llms-txt`.
- Slugs are Indonesian, lowercase, hyphenated, without dates. Names follow
  the report's words (for example "Profil Bisnis Google").
- **An address never changes once published.** Reports and PDFs that are
  already delivered will link to it. If a page must move, the old address
  redirects permanently (301), and the redirect is kept forever.

### 5.5 The vendor hub, "Untuk tim web Anda"

One page that gathers the technical items as a checklist, each with the exact
setting, how to check it and the source. In Phase 1 it covers only items with
published pages (crawler access, bot protection, Search Console, measuring).
It grows as Phase 3 pages appear. Every "Pesan untuk tim web Anda" block links
here.

## 6. Page templates

Each kind has fixed front matter and a fixed section order. The content check
(§10.3) fails a page that misses a required field.

### 6.1 Front matter

```yaml
title: Izinkan bot pencari masuk ke website Anda
kind: langkah            # langkah | dasar | kamus | jalur | mitos
summary: >               # 1–2 sentences that answer the question directly
  Atur robots.txt dan perlindungan bot di website Anda supaya Googlebot,
  Bingbot dan OAI-SearchBot bisa membaca halaman Anda.
audience: [pemilik, tim-web]
playbook_item: 6         # langkah only, optional: the report playbook item number (1–9)
who: Vendor web atau tim IT          # langkah: Appendix A word for word when playbook_item is set; otherwise general
time: Kurang dari 1 jam              # same rule
check: >                             # same rule
  robots.txt mengizinkan Googlebot, Bingbot, dan OAI-SearchBot; cek juga
  Inspeksi URL di Search Console.
platforms: [wordpress, tim-web, belum-punya-website]   # langkah only
terms: [robots-txt, googlebot, oai-searchbot]
related: [/langkah/daftar-search-console]
sources:
  - title: "Google: AI features and your website"
    url: https://developers.google.com/search/docs/appearance/ai-features
    read: 2026-11-08
  - title: "OpenAI: Publishers and developers FAQ"   # named, not linked (§2 rule 3)
    read: tidak bisa dibuka langsung
checked: 2026-11-08      # shown as "Diperiksa 8 November 2026"
```

**Pages for a report item.** Spec 025 Appendix A was written for clinics and
hospitals and for a reader who holds a report ("ditinjau dokter", "per
pasien", "laporan ini"). Panduan is general and public, so (P-13, option a):

- The item's "Biasanya oleh", "Perkiraan waktu" and "Cek" text is copied
  **word for word** into `who`, `time` and `check`, and shown only inside a
  clearly labelled excerpt box: **"Di laporan Nuave untuk klinik dan rumah
  sakit:"**. The content check compares these fields with the pinned copy of
  Appendix A (§10.2).
- Everything outside the box is general guidance for any business (for
  example "ahlinya" where the report says "dokter"). It may generalise the
  roles, but keeps the same times and the same checks wherever they apply,
  and never contradicts the box.
- "Kenapa ini penting" restates the item's "Rujukan" meaning without changing
  it.

Option b, if the founder prefers it: the founder approves once a general
version of the health- or report-specific lines (items 1, 2, 4, 5 and 9),
pinned beside Appendix A, and the build checks each page against the set it
declares.

### 6.2 Langkah (task)

1. **Ringkasan**: the `summary`, first, in bold.
2. On a report-item page (`playbook_item` set): the excerpt box "Di laporan
   Nuave untuk klinik dan rumah sakit:" with `who`, `time` and `check` (§6.1),
   and no separate badges. On other Langkah pages: badges for who usually
   does it and roughly how long it takes, from `who` and `time`.
3. **Kenapa ini penting**: two to four sentences, with a link to a Dasar or
   Kamus page.
4. **Sebelum mulai**: the access or accounts needed.
5. **Langkah-langkah**: numbered steps in platform tabs ("Website dibuatkan
   tim web" and WordPress first; more later; "Belum punya website" where it
   makes sense).
6. **Cara cek berhasil**: how the owner confirms it worked.
7. **Kesalahan yang sering terjadi**.
8. **Pesan untuk tim web Anda**: a ready message with "Salin" and "Kirim
   lewat WhatsApp" (a `wa.me/?text=` share link with no number).
9. **Sumber** and "Diperiksa {date}".
10. **Berikutnya**: one or two related pages.

### 6.3 Dasar (explanation)

Ringkasan; the explanation (one simple diagram where it helps); **Yang sudah
diketahui / yang belum diketahui**; **Artinya untuk bisnis Anda** (links to
Langkah pages); Sumber, Diperiksa.

### 6.4 Kamus (term)

A one-sentence definition, first and in bold; a plain explanation in three to
six sentences; a small example; **Jangan tertukar dengan** (for example
GPTBot and OAI-SearchBot); related pages; Sumber. A term the Report v3
Glossary also defines keeps the same meaning.

### 6.5 Mitos

**Mitos** (the claim, as people say it); **Fakta** (a verdict label: Tidak
benar / Sebagian benar / Belum terbukti, plus one or two sentences);
**Buktinya**; **Yang sebaiknya Anda lakukan**; Sumber, Diperiksa.

### 6.6 Jalur (path)

Who it is for, total time and "Selesai ketika…"; an ordered list of Langkah
pages with their times. Ticks remembered on the reader's device and a short
"Cek pemahaman" are Phase 4.

### 6.7 Writing so AI and search can quote it

These apply to every Panduan page, and are also the content of the Langkah
page on writing (PG-41). We practise what we teach.

- One topic per page; the title says it in the reader's own words.
- The first sentence answers the question.
- Headings are short questions or tasks.
- Define each term once; link to Kamus after that.
- Specific names and numbers, each with its source.
- Text, not text inside images; every image has alt text.
- No author names, an honest "Cara kami menyusun Panduan" page, and a
  "Diperiksa" date (§2 rule 9).

## 7. Design

### 7.1 Principles

1. **A calm handbook, not a blog.** No feed, no dates on cards, no stock
   photos, no "Baca selengkapnya".
2. **Find by task, not by time.**
3. **Every page ends with an action.**
4. **Phone first.** Many owners open a link forwarded on WhatsApp.
5. **Same family as Nuave v2**
   ([`DESIGN.md`](https://github.com/yasir-mukhtar/nuave_v0.2/blob/main/docs/DESIGN.md)):
   white canvas, cool ink neutrals, quiet hairlines, Geist Sans for text,
   Tabler icons, the violet accent at most once per screen.
6. **Reading comes first.** Text column about 65 to 75 characters wide.

### 7.2 Starlight adjusted to DESIGN.md (PG-01)

- Starlight's accent colour (links, the active sidebar item, search
  highlights) is set to **ink**, with underlined links. Selection is ink,
  never violet. Violet is kept for the one main action on a screen, if any.
- **Light only**: the dark-mode toggle is removed (Nuave v2 has a white canvas).
- **Tabler icons** through one small icon component; Starlight's own icons are
  replaced where they show.
- **Geist Sans and Geist Mono**, as in the product.
- Starlight's own breakpoints are accepted (the right-hand "Di halaman ini"
  column appears only on wide screens; on phones it is a folded box).
- Design values (colours, radii, shadows) are copied once from the main
  repository's `src/styles/tokens.css`, with the source commit noted, and
  re-synced by hand when DESIGN.md changes.

### 7.3 Home page

1. Search, large: "Apa yang ingin Anda kerjakan?"
2. **Saya ingin…**: goal cards, only for goals with published pages.
3. **Saya pemilik bisnis / Saya mengurus website orang lain.**
4. **Mitos yang sering kami dengar**, once Mitos pages exist.
5. **Kamus**: a strip of common terms.
6. A quiet "Cek bisnis saya di AI" link to the Nuave audit (P-9, from the
   start), also at the end of Langkah pages. Never a pop-up.

### 7.4 Components

**Phase 1 (PG-04), the minimum:**

| Component | What it does |
|---|---|
| Report excerpt box | "Di laporan Nuave untuk klinik dan rumah sakit:" with the Appendix A lines, word for word (§6.1) |
| Pesan untuk tim web Anda | Ready text, "Salin", "Kirim lewat WhatsApp" |
| Sumber dan Diperiksa | Source list and date at the end of each page |
| Cara cek berhasil, Kesalahan umum | Starlight notes, styled per DESIGN.md (warnings in ink or red, never violet) |

Steps, synced platform tabs, badges and cards are Starlight's own.

**Phase 4, only when there is a reason:** ticks remembered on the device;
term previews on hover or tap; search synonyms and results grouped by kind
(both need a custom search interface); a changelog page; share images per
section; a print style; opening a tab from the address (`?platform=`).

### 7.5 Design gate (PG-02)

Before content work at scale, the founder approves two pages built with real
content: the home page and `/langkah/izinkan-bot-pencari` (with its Kamus term
`robots-txt`), on phone and desktop, in the browser.

## 8. Content

### 8.1 Phase 1: the go-live slice

Go-live needs only what the report will link to, plus what those pages need:

- **Nine Langkah pages**, one per playbook item:

| # | Playbook item | Page |
|---|---|---|
| 1 | Answer questions in text, one service per page | `/langkah/satu-layanan-satu-halaman` |
| 2 | Show who the experts are | `/langkah/tunjukkan-siapa-ahlinya` |
| 3 | Complete and verify the Profil Bisnis Google | `/langkah/lengkapi-profil-bisnis-google` |
| 4 | Ask for honest reviews, and reply | `/langkah/minta-dan-balas-ulasan` |
| 5 | Be listed correctly on the sites the answers cite | `/langkah/terdaftar-di-situs-yang-dikutip` |
| 6 | Let the search crawlers in | `/langkah/izinkan-bot-pencari` |
| 7 | Keep a Bing Places listing | `/langkah/daftar-bing-places` |
| 8 | Measure | `/langkah/ukur-kunjungan-dari-ai` |
| 9 | Re-audit after about eight weeks | `/langkah/cek-ulang-setelah-8-minggu` |

- **`/langkah/daftar-search-console`**, because items 6 and 8 rely on it.
- **Only the Kamus terms these pages link to** (expected: robots.txt, crawler,
  Googlebot, Bingbot, OAI-SearchBot, Search Console, Profil Bisnis Google,
  Bing Places, AI Overview, UTM; the exact list comes from the drafts).
- **Mulai di sini**, **Cara kami menyusun Panduan**, the **Untuk tim web Anda**
  hub, and the footer and legal notes (PG-25).

Page briefs that need care:

- **Item 4 (ulasan):** never models selective asking; examples follow the
  health-advertising rule in §2.
- **Item 9 (cek ulang):** follows Spec 024 D-7: re-audit advice stays, but no
  promised re-check service, date or schedule. The page's only sales line is
  the standard "Cek bisnis saya di AI" link (P-9). The comparison alone does not show what caused differences.
- **Item 2:** general wording ("siapa ahlinya"), with a "Klinik dan rumah
  sakit" box for doctors and STR/SIP; the Appendix A wording sits in the
  report excerpt box (§6.1).

### 8.2 Phase 3: the wider library

**Langkah**
- Website bisa dibaca: Bing Webmaster Tools; cek perlindungan bot
  (Cloudflare and similar); cek apakah halaman sudah terindeks; teks penting
  bukan gambar; data terstruktur dasar (`Organization`, `LocalBusiness`)
  sebagai praktik SEO biasa, bukan cara khusus untuk AI dan tanpa janji
  (P-14), termasuk: jika website Anda sudah punya data terstruktur, pastikan
  isinya sama dengan teks di halaman (checking only, never adding, §2);
  kecepatan dan tampilan di HP, pemeriksaan dasar.
- Profil dan listing: samakan nama, alamat dan nomor telepon di setiap
  listing; pastikan Profil Bisnis Google dimiliki akun Anda sendiri.
- Ulasan: membalas ulasan negatif dengan tenang; aturan ulasan Google.
- Konten: riset pertanyaan pelanggan (free sources: Google's suggestions,
  "Orang lain juga bertanya", Search Console queries, the questions staff hear
  on WhatsApp and at the desk); menulis halaman yang mudah dikutip AI (with a
  before and after example); halaman FAQ yang benar-benar menjawab;
  memperbarui halaman lama; foto dan alt text.
- Bekerja dengan tim web: cara memberi brief; serah terima website dan akses
  yang wajib Anda pegang (domain, hosting, Profil Bisnis Google, Search
  Console, analitik).

**Jalur and Rutinitas**: 30 hari pertama; rutinitas mingguan 15 menit,
bulanan 1 jam, tiap tiga bulan.

**Dasar**: cara mesin pencari bekerja; cara ChatGPT mencari jawaban; cara
Google AI Overview memilih sumber; pencarian lokal; SEO, AEO dan GEO, apa
bedanya; expertise dan kepercayaan.

**Mitos**:
- Apakah saya perlu llms.txt?
- Apakah saya perlu data terstruktur khusus AI?
- Bisakah saya membayar supaya disebut ChatGPT? The page separates labelled
  ads (paid, shown as ads in ChatGPT and around AI Overviews) from being named
  inside the answer (no paid route published). Check OpenAI's and Google's
  own pages when writing.
- Apakah ulasan bintang 5 dari teman membantu?
- Harus posting blog tiap hari?

**Khusus jenis bisnis: Klinik dan rumah sakit**: doctors as authors or
reviewers; STR/SIP on pages; health-advertising rules (Permenkes 1787/2010,
re-read from the official text first, as the playbook's source note asks).
Other business types only when real customers need them.

**Kamus** (more): AI Mode, canonical, noindex, snippet, data terstruktur,
E-E-A-T, backlink, long-tail, Bing Webmaster Tools, llms.txt, GPTBot,
kutipan, disebut, direkomendasikan (the last two with the report's meanings).

**Platform tabs**: Wix, Shopify, Webflow, Framer, Google Sites after the
first two.

### 8.3 How one page is made

1. Read the official sources; note the date read.
2. Draft to the template (§6) and the Panduan register (PG-03).
3. Self-check: front matter complete; §2 rules; Appendix A lines copied
   exactly where `playbook_item` is set; every claim sourced.
4. Screenshots per §8.4, or none.
5. Open a PR with the preview address. Another agent posts a verdict comment
   (§3).
6. The founder reviews in batches (P-10). Approved pages merge. Before
   go-live they are visible only on the noindex site; after go-live they are
   public on merge.

### 8.4 Screenshots

Screenshots are optional. Clear steps in text, with a link to the official
help page, are enough. Where a picture helps:

| Platform | Source |
|---|---|
| Google Search Console, Bing Webmaster Tools | Nuave's own property, `panduan.nuave.ai` |
| WordPress | A local WordPress install |
| Wix, Shopify and similar | A free trial site with an invented, clearly fake store that is never published or listed |
| Profil Bisnis Google, Bing Places | A real business's profile, with its owner's written permission, captured by the founder (§2 rule 8). Its name, address, phone, reviews and account details are hidden. Screens that cannot be captured this way are described in text with a link to Google's or Microsoft's help |

Every screenshot hides emails, names, account and property IDs. Account
logins stay with the founder and never enter Git, prompts or PRs. Cloud
agents cannot log into these accounts, so **capturing screenshots is a founder
task**: about 2 to 3 hours for Phase 1, if the founder wants them at all.

### 8.5 Keeping it true

- Every page has a "Diperiksa" date, the only date shown (Starlight's Git
  "last updated" line is switched off to avoid two dates).
- Dasar and Mitos pages are re-checked every three months; others at least
  yearly, matching the playbook's yearly review.
- When the playbook or Appendix A changes, the INDEX row prompts an issue in
  `nuave-guide`, and each content session's commit comparison (§3) catches
  it in any case; the pinned copy and the affected pages are updated within a
  week.

## 9. Joining the main product (Phase 2)

Each step is its own small pull request in the main repository, with its own
approval under the main WORKFLOW.md, scheduled by the founder against
[`NOW.md`](https://github.com/yasir-mukhtar/nuave_v0.2/blob/main/docs/NOW.md)
so it never jumps the first-paying-customer work.

**Timing (P-11, founder decision 2026-11-08).** The report is **not** linked
to Panduan for now. Steps 1 and 2 below wait until the founder says the
library is mature enough. They are kept here so that session knows the
constraints.

1. **The report link (PG-31).** Once Spec 025 Part A ships, each two-source
   recommendation will carry `playbook_item`, a required number from 1 to 9
   (Spec 025 A-09). A small map
   in code from item number to Panduan address (beside
   `src/lib/audit/report-playbook.ts`) is all the report needs; no new keys.
   Code, never the writer, adds the link. This is a new small spec, written
   after Spec 025 is Verified, that must fit:
   - A-10 ("No other tag") and A-11 (links only to official sources Nuave read
     directly), so the Panduan link needs its own approved place and label;
   - Spec 024 D-7 (fixed text in one approved file) and the page word budgets;
   - G-08 (wording fits clinics and hospitals).

   Spec 024 redraws a PDF on each download, so once this ships, earlier saved
   reports that carry `playbook_item` show the link too.
2. **The worksheet (PG-32).** The Rencana Kerja tab gets a "Panduan" column
   with the same address.
3. **Optional joining points:** the report's "Untuk tim web Anda" rows (P1.1)
   and the ready-to-use kit texts (P2.4) may link to the matching pages.
4. **The landing link (PG-33).** A "Panduan" link in the landing footer or
   navigation, as its own small PR in the main repository, at Panduan's
   go-live (P-9). The "Cek bisnis saya di AI" link on Panduan itself is built
   from the start (§7.3), not here.
5. **The register** moves into `VOICE.md` as §7.6 (PG-34).

**Name clash (P-7, founder decision 2026-11-08).** The worksheet already has
a tab called "Panduan" (how to use the file; Spec 025 B-02). The founder
agreed to rename it "Cara pakai" before Spec 025 Part B ships. That is the
Report v3 session's change to make, inside its own work; this plan only
records the request.

## 10. Technical set-up

### 10.1 Repository and deploy (PG-01)

- Repository `nuave-guide` (P-2), Astro Starlight (P-3), Node 22, npm,
  Starlight locale `id` (`lang="id"`), Starlight adjusted per §7.2.
- Deploy: Cloudflare Workers Builds (P-8) to a worker `nuave-guide`, custom
  domain `panduan.nuave.ai` (the founder adds the domain in Cloudflare).
- **Noindex everywhere until go-live:** every response carries
  `X-Robots-Tag: noindex` (set in the static assets `_headers` file). Do not
  block crawlers in robots.txt during staging, because then they cannot see
  the noindex.
- **Preview addresses stay noindex forever**, also after go-live: the
  `_headers` file sets noindex on the `*.workers.dev` preview hosts.
- **One go-live setting** (a build variable, for example `PANDUAN_LIVE`)
  controls both the noindex header on `panduan.nuave.ai` and whether missing
  term links are warnings or errors (§10.3), so one change does both.
- **Go-live** (PG-24) is a founder decision. It switches that setting, which
  removes noindex for `panduan.nuave.ai` only, and submits the sitemap to
  Google Search Console and Bing Webmaster Tools.

### 10.2 Pinned reference copies

The Panduan repository keeps, in `reference/`, copies of: Spec 025 Appendix A
(or the playbook once F-2 lands there), the playbook's "never advises" list,
and VOICE.md §2 to §6. Each file names its source commit. They change only by
hand, when the main repository's versions change (§8.5).

### 10.3 Content checks (run inside the build)

- Front matter complete for the page kind (§6.1). A `sources` entry may have
  no `url` only when its `read` says `tidak bisa dibuka langsung` (§2 rule 3).
- Where `playbook_item` is set, `who`, `time` and `check` equal the pinned
  Appendix A text.
- Internal links resolve; no published address removed without a redirect.
- Term links to a Kamus page that does not exist yet are a warning before
  go-live (so Langkah pages can be finished before their terms, PG-21) and an
  error once the go-live setting is on (§10.1).
- Voice check, mechanical only: no em or en dashes in prose; no "kamu"; an
  explicit short list of hype phrases from VOICE.md §6 (for example
  "mendominasi AI", "jangan sampai tertinggal", "dijamin", "game changer"),
  matched as whole words. Context-dependent words ("pasti", "semua",
  "setiap", "selalu") are left to human review.
- Images under a size limit, with alt text.

### 10.4 Search and AI readability of Panduan itself

- Clean HTML, one H1, readable without JavaScript.
- `sitemap.xml`, canonical addresses, a meta description from `summary`.
- Structured data that matches the visible page, as ordinary practice for our
  own site: `Article`, `BreadcrumbList`, `Organization`. (Panduan never advises
  owners to add markup, §2. Our own site having it is a separate matter.)
- robots.txt allows Googlebot, Bingbot and OAI-SearchBot. Whether our own site
  allows AI training crawlers (GPTBot, Google-Extended, ClaudeBot) is P-5; it
  is a choice about Nuave's own site, never advice to owners.

### 10.5 Measurement

- **PostHog web analytics** (P-6, decided 2026-11-08 by the founder's rule
  "Cloudflare unless the two are not equal"). The founder wants traffic,
  unique visitors, bounce rate and the busiest pages. Cloudflare Web Analytics
  shows visits and page views but documents no bounce rate, and it counts a
  returning visitor again on each visit because it stores nothing in the
  browser. PostHog's web analytics shows visitors, page views, sessions,
  bounce rate, session length, top pages and traffic sources. Its free
  allowance (about 1 million events a month, per third-party pricing pages;
  confirm on posthog.com/pricing in PG-01) is far above Panduan's likely
  traffic, and it bills per event above that.
- Set-up: a separate PostHog project for Panduan; page views only, no session
  recordings, no `identify` calls, no personal data. PostHog keeps an
  anonymous ID in the browser to count unique visitors; the privacy note
  (PG-25) says so. It records full addresses, so report-arrival counting
  (`?dari=laporan`) is possible later if the founder ever links the report.
- Dogfooding, from Phase 3: once a quarter, ask ChatGPT and Google a few
  Indonesian questions Panduan answers and note whether `panduan.nuave.ai` is
  cited, with the date and answers saved. A signal, never a target, and never
  presented to customers as proof.

### 10.6 Accessibility and speed

Contrast and focus per DESIGN.md; tap targets at least 44 px; tabs and steps
usable by keyboard and screen reader; no third-party scripts except PostHog.

## 11. Founder decisions

| ID | Decision | Recommendation |
|---|---|---|
| P-1 | Address | `panduan.nuave.ai` (§3) |
| P-2 | Code home, and that the ledger plus §8.3 replaces the spec gate for Panduan | **Decided:** https://github.com/yasir-mukhtar/nuave-guide, with its own AGENTS.md (§3) |
| P-3 | Site generator, and that the one-UI-stack rule covers the product app only | Astro Starlight, adjusted per §7.2 |
| P-4 | Authorship wording | **Decided:** no names at all; a "Cara kami menyusun Panduan" page without names (§2 rule 9) |
| P-5 | Whether Panduan's own site allows AI training crawlers | Allow. Never presented as advice to owners |
| P-6 | Analytics | **Decided:** PostHog web analytics (§10.5) |
| P-7 | The worksheet's existing "Panduan" tab | Ask the Report v3 session to name it "Cara pakai" before Part B ships (§9) |
| P-8 | Repository visibility and build | Private, built and deployed by Cloudflare Workers Builds (no Actions minutes) |
| P-9 | Links from Panduan to the audit, and from the landing to Panduan | **Decided:** from the start, as a founder exception to the G1 gate (§7.3, §9) |
| P-10 | Who approves content | The founder, in weekly batches of about five pages, until a delegate is named |
| P-11 | When report links arrive | **Decided:** not for now; the founder decides when the library is mature (§9) |
| P-12 | Footer, privacy note, content notice, copyright line (PG-25) | Founder approves the wording before go-live |
| P-13 | How a general page shows the report's clinic-specific Appendix A lines (§6.1) | Option a: word for word, only inside a box labelled "Di laporan Nuave untuk klinik dan rumah sakit:", with general guidance outside it. Option b: the founder approves general versions of items 1, 2, 4, 5 and 9 once |
| P-14 | **Decided 2026-11-08: yes.** May Panduan teach basic structured data (`Organization`, `LocalBusiness`) as ordinary search practice? | Yes, as one Phase 3 page, framed honestly: it helps search engines read a business's facts; it is not an AI fix and guarantees nothing. Justification: Google documents `LocalBusiness` markup for local business information in Search, and Microsoft said in March 2025 that schema markup helps its AI (Copilot) understand content. Google's AI features page still says no special markup is needed for AI Overviews, so "special AI markup" stays forbidden. The report's own rule (Report v3 §9) is unchanged |

Decisions P-1, P-3, P-5, P-7, P-8, P-10, P-12, P-13 and P-14 were approved
as recommended on 2026-11-08. Approving this plan approves Phases 0 and 1 in the
separate repository, and the documentation-only changes in §3. Phase 2 needs
its own approvals in the main repository. Go-live is a separate founder
decision (PG-24).

## 12. Ledger

Status: `open`, `in progress`, `review`, `done`. One item per session where
possible. "Read" is in addition to §1 and §2. Every content row (PG-10 to
PG-21, PG-23, and Phase 3) also needs §6 (templates), §8.3 (process), §8.4
(screenshots) and §10.3 (checks). Main-repository paths are in
`yasir-mukhtar/nuave_v0.2`.

### Phase 0: foundations

| ID | Deliverable | Needs | Read | Done when | Status | PR | Date |
|---|---|---|---|---|---|---|---|
| PG-00 | Founder approves this plan and decides P-1 to P-14; the §3 docs-only PR in the main repository | none | §11, §14 | DECISION_LOG entry and INDEX row (with the playbook-change line) merged | open | | |
| PG-01 | Repository with AGENTS.md (§3), Starlight skeleton adjusted per §7.2, Workers Builds deploy to `panduan.nuave.ai` with noindex everywhere, content checks (§10.3), pinned copies (§10.2); this plan moved in as `PLAN.md`, and a main-repository PR replaces the draft with a pointer and updates the INDEX row to the new home (§3) | PG-00 | §3, §7.2, §10; main `docs/DESIGN.md`, `src/styles/tokens.css` | An empty page with the Nuave look is live at `panduan.nuave.ai` with noindex; a PR gets a noindex preview; a bad page fails the build; `PLAN.md` is in the repository | open | | |
| PG-03 | Panduan writing register and one-page style sheet, founder approves | PG-00 | main `docs/VOICE.md` | Founder approval recorded in the PR | open | | |
| PG-04 | Phase 1 components (§7.4) | PG-01 | §6, §7.4 | Each component shown on a test page in the preview | open | | |
| PG-02 | Design gate: home page and `/langkah/izinkan-bot-pencari` with `robots-txt`, real content (first drafts of PG-11's page and that term) | PG-01, PG-03, PG-04 | §6, §7; Appendix A item 6 | Founder approves on phone and desktop | open | | |

### Phase 1: the go-live slice

| ID | Deliverable | Needs | Read | Done when | Status | PR | Date |
|---|---|---|---|---|---|---|---|
| PG-10 | Mulai di sini; Cara kami menyusun Panduan | PG-02 | §1, §2 rule 9, P-4 | Founder approves | open | | |
| PG-11 | `/langkah/izinkan-bot-pencari` (finished from PG-02) | PG-02 | Appendix A item 6; playbook item 6 | Founder approves; content checks pass | open | | |
| PG-12 | `/langkah/daftar-search-console` | PG-02 | Google Search Console help | Founder approves | open | | |
| PG-13 | `/langkah/lengkapi-profil-bisnis-google` | PG-02 | Appendix A item 3; §8.4 | Founder approves | open | | |
| PG-14 | `/langkah/minta-dan-balas-ulasan` | PG-02 | Appendix A item 4; §2 rule 2 | Founder approves | open | | |
| PG-15 | `/langkah/satu-layanan-satu-halaman` | PG-02 | Appendix A item 1 | Founder approves | open | | |
| PG-16 | `/langkah/tunjukkan-siapa-ahlinya` | PG-02 | Appendix A item 2 | Founder approves | open | | |
| PG-17 | `/langkah/terdaftar-di-situs-yang-dikutip` | PG-02 | Appendix A item 5 | Founder approves | open | | |
| PG-18 | `/langkah/daftar-bing-places` | PG-02 | Appendix A item 7 (and its caution) | Founder approves | open | | |
| PG-19 | `/langkah/ukur-kunjungan-dari-ai` | PG-12 | Appendix A item 8 | Founder approves | open | | |
| PG-20 | `/langkah/cek-ulang-setelah-8-minggu` | PG-02 | Appendix A item 9; Spec 024 D-7 | Founder approves | open | | |
| PG-21 | Kamus terms the Phase 1 pages link to | PG-11 to PG-20 | Report v3 Glossary | No term link is broken; founder approves | open | | |
| PG-23 | "Untuk tim web Anda" hub, Phase 1 items only | PG-11, PG-12, PG-19 | §5.5 | Founder approves | open | | |
| PG-25 | Footer: operator line (as `WEBSITE_STRUCTURE_CONTENT_PLAN.md` requires for public pages), privacy note (PostHog analytics and the anonymous ID it keeps in the browser, the tab choice stored in the browser), "bukan nasihat hukum atau medis" notice, copyright line; platform names as plain text, no third-party logos | PG-01 | main `docs/content/WEBSITE_STRUCTURE_CONTENT_PLAN.md`, `docs/content/website/PRIVACY.md` | Founder approves the wording (P-12) | open | | |
| PG-24 | Go-live check: all Phase 1 items done, §10.4 in place, sitemap submitted; founder decides go-live | PG-10 to PG-21, PG-23, PG-25 | §10 | No term-link warnings left; founder records go-live; the go-live setting removes noindex for `panduan.nuave.ai` only | open | | |

### Phase 2: joining (main repository; each needs its own approval)

| ID | Deliverable | Needs | Read | Done when | Status | PR | Date |
|---|---|---|---|---|---|---|---|
| PG-31 | On hold (P-11). Spec, then build: report and PDF link from `playbook_item` (§9) | founder's go-ahead, Spec 025 Verified | §9; Specs 024 and 025 | Spec approved; link shows on a test order | open | | |
| PG-32 | On hold (P-11). "Panduan" column in the worksheet's Rencana Kerja tab | PG-31 | Spec 025 B-02 | Founder approves a test worksheet | open | | |
| PG-33 | Landing link to Panduan (P-9) | PG-24 | §9 | Founder approves | open | | |
| PG-34 | Register into `VOICE.md` §7.6 | PG-03, PG-24 | main `docs/VOICE.md` | Merged with founder approval | open | | |

### Phase 3: the wider library

| ID | Deliverable | Needs | Read | Done when | Status | PR | Date |
|---|---|---|---|---|---|---|---|
| PG-40 | Riset pertanyaan pelanggan | PG-24 | §8.2 | Founder approves | open | | |
| PG-41 | Menulis halaman yang mudah dikutip AI, with before and after | PG-24 | §6.7 | Founder approves | open | | |
| PG-42 | Halaman FAQ yang benar-benar menjawab | PG-24 | | Founder approves | open | | |
| PG-43 | Rutinitas: mingguan, bulanan, tiga bulanan | PG-24 | | Founder approves | open | | |
| PG-44 | Jalur: 30 hari pertama | PG-24 | | Founder approves | open | | |
| PG-45 | Bing Webmaster Tools; cek halaman terindeks | PG-24 | | Founder approves | open | | |
| PG-46 | Cek perlindungan bot (Cloudflare and similar) | PG-24 | | Founder approves | open | | |
| PG-47 | Samakan nama, alamat dan nomor telepon; kepemilikan Profil Bisnis Google | PG-24 | | Founder approves | open | | |
| PG-48 | Data terstruktur dasar (`Organization`, `LocalBusiness`) as ordinary search practice, never an AI fix (P-14); includes checking existing markup matches the text | PG-24 | §2 rule 2; P-14; Google's LocalBusiness documentation | Founder approves | open | | |
| PG-49 | Ulasan negatif; aturan ulasan Google | PG-24 | §2 rule 2 | Founder approves | open | | |
| PG-50 | Bekerja dengan tim web: brief; serah terima dan akses | PG-24 | | Founder approves | open | | |
| PG-51 | Dasar pages (§8.2) | PG-24 | | Founder approves | open | | |
| PG-52 | Mitos pages (§8.2) | PG-24 | §8.2 briefs | Founder approves | open | | |
| PG-53 | More Kamus terms | PG-24 | Report v3 Glossary | Founder approves | open | | |
| PG-54 | Klinik dan rumah sakit section (Permenkes re-read from the official text first) | PG-24 | playbook source notes | Founder approves | open | | |
| PG-55 | More platform tabs | PG-24 | §8.4 | Founder approves | open | | |

### Phase 4: only with evidence and the founder's go-ahead

| ID | Deliverable | Needs | Status |
|---|---|---|---|
| PG-60 | Free "Cek robots.txt Anda" tool. Check first against PRODUCT.md's non-goal of "a full traditional SEO audit or automatic optimisation tool", and set abuse and cost limits | founder | open |
| PG-61 | Before and after gallery for writing | PG-41 | open |
| PG-62 | Facts from Nuave audits, aggregated and anonymous. Needs enough audits, the privacy page covering that use first, and founder approval | founder | open |
| PG-63 | "Apakah halaman ini membantu?" feedback (privacy note updated first) | PG-24 | open |
| PG-64 | The Phase 4 components in §7.4 | evidence of need | open |
| PG-65 | Markdown copies and `llms.txt` for Panduan itself, for AI coding tools; never presented as a citation fix | PG-24 | open |
| PG-66 | English version | founder | open |

## 13. Risks and founder time

**Founder time, estimated:**

| Work | Hours |
|---|---|
| PG-00 decisions | about 1 |
| PG-03 register and PG-02 design gate | about 2 to 3 |
| Phase 1 content review (about 12 pages and 10 short terms, about 20 to 30 minutes per page) | about 6 to 8 in total |
| PG-25 legal wording | about 1 |
| Screenshots, if wanted (§8.4) | about 2 to 3 |
| Cloudflare domain and Workers Builds connection | about 0.5 |

At one to two hours a week, Phase 1 takes about six to ten weeks of
calendar time. This competes with Report v3's founder hours. The founder can
pause Panduan at any time without affecting the main track.

| Risk | Handling |
|---|---|
| Panduan takes founder time from the first paying customer | Separate repository; a thin first slice; weekly batches; Phase 2 scheduled by the founder |
| A page contradicts the report | §2 rule 1; pinned Appendix A copy checked by the build; the INDEX row and each session's commit comparison (§3) catch playbook changes |
| Advice goes stale | "Diperiksa" dates; three-monthly checks of Dasar and Mitos |
| Bland AI-written pages | Template forces real steps, sources and "what is not known"; honest authorship; founder review |
| Health claims or advertising-rule problems | §2 rule 2 applies to every page and every example |
| Business-profile screenshots | Taken from a real profile with the owner's written permission, details hidden; never a profile for an invented business (§2 rule 8, §8.4) |
| Drafts exposed early | Private repository; noindex until go-live; previews noindex forever |
| Broken links in delivered reports | Addresses never change; permanent redirects |

## 14. Promotion path

When the founder approves (PG-00):

1. Record the approval and the decisions in `DECISION_LOG.md`.
2. Note in that entry that Panduan, as a separate site, is outside
   `WEBSITE_STRUCTURE_CONTENT_PLAN.md`'s line "No separate About, blog …
   page" for the V2 product site, and does not change that plan.
3. Add a row to `docs/INDEX.md` pointing to the plan's home, saying that for
   anything the report says or refuses to say, the main repository's documents
   win over Panduan's, and "When `PLAYBOOK.md` or Spec 025 Appendix A changes,
   open an issue in `nuave-guide`". `PLAYBOOK.md` is not edited (§3).
4. Move this file to the Panduan repository as `PLAN.md` in PG-01, and replace
   the main repository's draft with a one-line pointer to it (§3).

`NOW.md` is not changed: Panduan is a parallel track, not the active
milestone. If the founder wants it listed, one line under "Next action" says
so.

## 15. Sources for this plan

- Webflow University: https://university.webflow.com/
- Framer Academy: https://www.framer.com/academy/
- Ahrefs Academy: https://ahrefs.com/academy
- Google Search Central documentation: https://developers.google.com/search/docs
- MDN, Learn web development: https://developer.mozilla.org/en-US/docs/Learn_web_development
- Diátaxis: https://diataxis.fr/
- Backlinko SEO hub: https://backlinko.com/hub/seo
- Mintlify, Markdown export: https://mintlify.com/docs/ai/markdown-export
- Google, AI features and your website: https://developers.google.com/search/docs/appearance/ai-features
- Google, creating helpful, reliable, people-first content (authorship and AI
  disclosure): https://developers.google.com/search/docs/fundamentals/creating-helpful-content
- Google Business Profile eligibility: https://support.google.com/business/answer/13763036
- Starlight tabs (`syncKey`): https://starlight.astro.build/components/tabs/
- Pagefind multilingual search: https://pagefind.app/docs/multilingual/
- Cloudflare Workers static assets headers: https://developers.cloudflare.com/workers/static-assets/headers/
- Cloudflare Web Analytics FAQ (no query strings): https://developers.cloudflare.com/web-analytics/faq/
- Cloudflare Web Analytics metrics (visits, page views): https://developers.cloudflare.com/web-analytics/data-metrics/high-level-metrics
- PostHog web analytics: https://posthog.com/docs/web-analytics
- Google, Local business structured data: https://developers.google.com/search/docs/appearance/structured-data/local-business
- Microsoft on schema markup and its LLMs (Search Engine Land, March 2025):
  https://searchengineland.com/microsoft-bing-copilot-use-schema-for-its-llms-453455
- llms.txt request data (secondary report of an Ahrefs log study):
  https://ppc.land/llms-txt-adoption-rises-8-8x-but-97-of-files-get-zero-ai-requests/
