# Panduan Nuave plan

> Status: **Draft, waiting for founder approval.** Do not build from it until
> the founder approves it and decides P-1 to P-10 (§11).
> Written: 2026-11-08. Owner: Yasir (founder).
> Scope: the umbrella plan for every Panduan session: structure, design,
> content, technical set-up and how it joins the main product later.
> Once approved, this file moves to the Panduan repository (P-2) as its
> `PLAN.md`, and this repository keeps a one-line pointer in `docs/INDEX.md`.

## 0. How a session uses this plan

1. Read §1 (what and why) and §2 (rules), then the section your work item
   needs. Do not load the main product's specs unless the item says so.
2. Pick the next open item in the ledger (§12). Work on one item per
   session, so each one can be reviewed the same day.
3. At the end, update the item's row in the ledger (status, PR, date) and
   name the next item.
4. If an item needs a decision this plan does not make, stop and ask the
   founder. Do not guess.

## 1. What Panduan is, and why

**Panduan** is Nuave's public library of guides. It shows business owners,
and the vendors or developers who build their websites, how to carry out the
advice in a Nuave report, and how search and AI answers work in general.

It does two jobs:

1. **Earn trust and citations.** Clear, sourced, honest pages that search
   engines and AI answers can quote. When someone asks ChatGPT or Google
   "apa itu robots.txt" or "cara minta ulasan Google", a Panduan page should
   be a good answer to cite.
2. **Carry the "how" for the report.** The report says *what* to do. Each
   recommendation can link to one Panduan page that says *how*, step by
   step, for the owner's website platform.

What it is **not**:

- not a blog: no feed of latest posts, no "5 tips" articles, no dated news;
- not a course you must take in order (though it offers ordered paths);
- not a place for claims the report itself may not make (§2).

### Benchmark summary (2026-11-08)

The shape comes from a benchmark of Webflow University, Framer Academy,
Ahrefs Academy, Moz and Backlinko's learning hubs, Google Search Central,
MDN, Stripe and Vercel docs, Mintlify-style docs and Wikipedia, plus the
Diátaxis documentation framework. What we take from each:

| Source | We take |
|---|---|
| Webflow University | Entry by goal ("Saya ingin…") and by role (owner or vendor); a glossary; checklists |
| Framer Academy | Small units tagged with several topics, not long courses |
| Ahrefs Academy | Free tools that lead into the product; named educators |
| Moz, Backlinko | One term, one page; topic hubs |
| Google Search Central | Three kinds of page (basics, tasks, reference); task-shaped titles; "last checked" dates |
| MDN | Levels (start, core, more); short checks after a path |
| Stripe, Vercel | A prominent search with a keyboard shortcut; copy-ready blocks |
| Mintlify-style docs | Copy a page as text; open it in ChatGPT |
| Wikipedia | Dense links between pages; a page may start short and grow |
| Diátaxis | Every page is one of four kinds; mixing kinds is what makes docs confusing |

The chosen form is a **documentation and wiki hybrid with a handbook feel**:
Diátaxis page kinds for structure, wiki-style linking for growth and
citations, and playbook-style task pages for action.

## 2. Rules every Panduan page follows

1. **Never contradict the report playbook**
   ([`docs/content/report/PLAYBOOK.md`](../content/report/PLAYBOOK.md)).
   Panduan may cover more ground (keyword research, writing, routines), but
   where the playbook speaks, Panduan says the same thing. When the playbook
   changes, the matching Panduan page changes within a week.
2. **The playbook's "never advises" list holds here too.** No paid placement,
   no "guarantee", no fake or rewarded reviews, no special AI files or markup
   presented as a fix, no medical claims, no dates for when AI will name a
   business.
3. **Every factual claim names its source**, preferably the official one
   (Google, OpenAI, Microsoft, the platform's own help). Every page shows the
   date its sources were last checked ("Diperiksa").
4. **Say what is not known.** If a provider does not publish how something
   works (for example, where ChatGPT's local listings come from), the page
   says so, and does not repeat third-party guesses as fact.
5. **Indonesian, written to [`docs/VOICE.md`](../VOICE.md).** Address the
   reader as **Anda**. No em or en dashes in prose, no hype, no guarantees,
   short sentences, and the terminology table. Panduan gets its own register
   (PG-03), close to the landing's plain spoken style but more instructional.
6. **General first, business type second.** Pages are written for any small
   business. Type-specific rules (for example STR/SIP and health advertising
   rules for clinics) live in clearly marked tabs or in the "Khusus jenis
   bisnis" section.
7. **No customer data.** No customer names, report findings, screenshots of
   real reports or quotes without the founder's approval (AGENTS.md). Examples
   use invented businesses that are labelled as examples.
8. **Real screenshots, dated.** Platform steps use screenshots of the real
   interface, taken on our own test accounts, with the date taken.
9. **Every page ends with something to do or somewhere to go next.**

## 3. Address and code home

### Address: `panduan.nuave.ai` (recommended, P-1)

The apex `nuave.ai` still serves the v1 product and is "untouched" by
decision (DECISION_LOG, 2026-08-19); the product runs on `v2.nuave.ai`,
which is noindex. So a folder like `nuave.ai/panduan` is not available today
without reopening the domain plan. A subdomain is the practical choice:

- it can be built, deployed and indexed on its own, without touching the
  product;
- Google treats a subdomain as fine for search; the usual argument for a
  folder (sharing the main site's authority) does not apply while the main
  site is v1;
- if the apex later moves to this product, the same pages can stay where
  they are, or move to `nuave.ai/panduan/…` with permanent (301) redirects.
  Page paths are designed to survive either move (§5.4).

### Code home: a separate repository (recommended, P-2)

The subdomain is only the address. The code needs a home. Recommended: a new
repository, `nuave-panduan`, under the same GitHub account.

- **It cannot disturb the main track.** Its own CI, lockfile, deploy and
  review rules. Nothing in `nuave_v0.2` changes until the joining phase (§9).
- **Agent sessions** for Panduan are started on that repository. A session
  that also needs this repository adds it.
- **Shared look without shared code.** The Nuave v2 design values (colours,
  fonts, radii, shadows) are copied once from `src/styles/tokens.css`, with
  the source commit noted. They are re-synced by hand when
  [`docs/DESIGN.md`](../DESIGN.md) changes.
- **CI minutes.** The GitHub account works within about 2,000 Actions
  minutes a month (DECISION_LOG, 2026-10-28). A private Panduan repository
  shares that budget, so its CI must stay small (a build and the content
  checks, about one to two minutes per PR). A public repository has free
  minutes; making it public is a founder decision (P-8).

Alternative (not recommended): a `panduan/` folder in this repository. It
would share the main CI, lockfile and deploy gate (`verify-main-origin`),
which is exactly the interference the founder wants to avoid.

### Site generator: Astro Starlight (recommended, P-3)

Panduan is a content site: mostly static pages, read on phones, that must be
easy for crawlers to read. Recommended: **Astro with Starlight**, a
documentation theme.

- It produces plain HTML with almost no JavaScript, which is fast on phones
  and clean for search engines and AI crawlers.
- It already has what Panduan needs: sidebar, built-in search (Pagefind,
  works without a server), "last updated" from Git, tabs that stay in sync
  across pages (so "WordPress" chosen once stays chosen), numbered steps,
  cards, notes and badges.
- It deploys as static files to Cloudflare Workers, the platform the product
  already uses (Workers Paid plan).
- Pages are Markdown (MDX) files in Git, which agent sessions can write and
  review as normal pull requests.

Alternative: Next.js with Fumadocs, which matches the main product's stack
(Next.js, Tailwind, shadcn style). It is heavier for a content site, and the
main repository's note that "this is not the Next.js you know" adds friction.
Hosted tools such as Mintlify are paid subscriptions, which need a founder
decision under AGENTS.md, and are not needed.

The main product's rule of one UI stack (DESIGN.md) covers the product app.
Panduan is a separate site, so using Starlight's own components is not a
second stack inside the app. The founder confirms this reading with P-3.

## 4. Who reads it

| Reader | Arrives from | Wants |
|---|---|---|
| **Business owner** (main reader) | A link in the Nuave report or worksheet; Google; an AI answer; a link a friend sent on WhatsApp | To understand in plain words, know what to do this week, and know whether to do it themself or ask their vendor |
| **Vendor or developer** who built the owner's site | A "Pesan untuk vendor" message the owner forwarded | The exact technical change, how to check it, and the source, without a lecture |
| **Someone searching a term** | Google or an AI answer | A clear definition and where to go next |

Owners read mostly on phones, often in short gaps. Vendors read on laptops.

## 5. Information architecture

### 5.1 Five kinds of page

Every page is exactly one kind. Mixing kinds is not allowed. Explanation
inside a task page is kept to two to four sentences and links to a Dasar page.

| Kind (Indonesian label) | Diátaxis kind | Answers | Example |
|---|---|---|---|
| **Langkah** | How-to guide | "Bagaimana cara saya…?" | Izinkan bot pencari masuk ke website Anda |
| **Dasar** | Explanation | "Kenapa / bagaimana ini bekerja?" | Cara ChatGPT mencari jawaban |
| **Kamus** | Reference | "Apa itu…?" | robots.txt |
| **Jalur** | Tutorial (ordered path) | "Mulai dari mana?" | 30 hari pertama |
| **Mitos** | Explanation, special case | "Benarkah…?" | Apakah saya perlu llms.txt? |

Mitos pages get their own kind because honest myth-busting is where Nuave is
most different from agencies, and because these questions are asked often.

### 5.2 Sections (sidebar)

```text
Panduan
├── Mulai di sini
│   ├── Apa itu Panduan, dan cara memakainya
│   ├── Cara membaca laporan Nuave         (disebut, direkomendasikan, dikutip)
│   └── Jalur: 30 hari pertama
├── Dasar
│   ├── Cara mesin pencari bekerja
│   ├── Cara ChatGPT mencari jawaban
│   ├── Cara Google AI Overview memilih sumber
│   ├── Pencarian lokal: relevansi, jarak, keterkenalan
│   ├── SEO, AEO, GEO: apa bedanya
│   └── Expertise dan kepercayaan
├── Langkah
│   ├── Website bisa dibaca           (bots, indexing, text not images)
│   ├── Profil dan listing            (Google Business Profile, Bing Places, directories)
│   ├── Ulasan                        (asking, replying, negative reviews)
│   ├── Konten                        (service pages, FAQ, experts, writing)
│   ├── Ukur hasil                    (Search Console, analytics, re-check)
│   └── Bekerja dengan vendor         (briefing, hand-over, access you must own)
├── Rutinitas                         (Jalur pages: weekly, monthly, quarterly)
├── Khusus jenis bisnis
│   └── Klinik                        (others only when demand appears)
├── Mitos dan fakta
├── Kamus A–Z
└── Untuk vendor dan developer        (one technical hub page, see §5.5)
```

"Rutinitas" pages are Jalur pages; they get their own sidebar entry because
owners look for them by that name.

### 5.3 Ways in

- **Search** on every page (keyboard: `/` or ⌘K), results grouped by kind,
  with Indonesian synonyms (for example "robot" finds robots.txt, "ulasan"
  finds review pages).
- **Goals** on the home page ("Saya ingin…").
- **Roles**: "Saya pemilik bisnis" and "Saya mengurus website orang lain".
- **Report links** (§9), straight to one Langkah page.
- **Term links**: the first use of a Kamus term on any page links to it,
  with a short preview on hover (desktop) or tap (phone).

### 5.4 Addresses (URLs)

- Pattern: `/{kind}/{slug}`, for example `/langkah/izinkan-bot-pencari`,
  `/kamus/robots-txt`, `/dasar/cara-chatgpt-mencari-jawaban`,
  `/mitos/llms-txt`, `/jalur/30-hari-pertama`.
- Slugs are Indonesian, lowercase, hyphenated, without dates or numbers that
  will age.
- **An address never changes once published.** Reports and PDFs that are
  already delivered link to it. If a page must move, the old address
  redirects permanently (301) to the new one, and the redirect is kept
  forever.
- Optional query values, ignored when unknown: `?platform=wordpress` opens
  that tab; `?dari=laporan` shows a small "Anda membuka ini dari laporan
  Nuave" note. They never carry an order number, email or business name.

### 5.5 The vendor hub

`/untuk-vendor` gathers every technical item on one page, as a checklist with
the exact setting, how to verify it and the source: crawler access, bot
protection, indexing, sitemaps, Search Console and Bing Webmaster Tools,
structured data that matches the visible text, page speed basics, and what
access the owner must keep. Every "Pesan untuk vendor" block links here.

## 6. Page templates

Each kind has fixed front matter and a fixed section order. A content check
in CI (PG-01) fails a page that misses a required field.

### 6.1 Front matter (all kinds)

```yaml
title: Izinkan bot pencari masuk ke website Anda
kind: langkah            # langkah | dasar | kamus | jalur | mitos
summary: >               # 1–2 sentences that answer the question directly
  Pastikan robots.txt dan perlindungan bot di website Anda tidak menghalangi
  Googlebot, Bingbot dan OAI-SearchBot.
audience: [pemilik, vendor]
time: 15 menit           # langkah and jalur only
level: mudah             # mudah | sedang | teknis; langkah and jalur only
playbook: izinkan-bot    # optional: the report playbook item this serves
platforms: [wordpress, wix, shopify, vendor]   # langkah only
terms: [robots-txt, googlebot, oai-searchbot]
related: [/dasar/cara-chatgpt-mencari-jawaban, /langkah/daftar-search-console]
sources:
  - title: "Google: AI features and your website"
    url: https://developers.google.com/search/docs/appearance/ai-features
    read: 2026-11-08
checked: 2026-11-08      # the date all sources were last checked
author: <name>           # P-4
```

### 6.2 Langkah (task)

1. **Ringkasan**: the `summary`, shown first, in bold.
2. Badges: time, level, who usually does it (owner, vendor, or both).
3. **Kenapa ini penting**: two to four sentences, with a link to a Dasar page.
4. **Sebelum mulai**: the access or accounts needed.
5. **Langkah-langkah**: numbered steps with tick boxes, in platform tabs
   (WordPress, Wix, Shopify, "Website dibuatkan vendor", "Belum punya
   website", and more over time). Ticks are remembered on the reader's own
   device only.
6. **Cara cek berhasil**: how the owner can confirm it worked, without
   technical knowledge where possible.
7. **Kesalahan yang sering terjadi**.
8. **Pesan untuk vendor Anda**: a ready message with a "Salin" button and a
   "Kirim lewat WhatsApp" button (a `wa.me/?text=` share link, no number).
9. **Sumber** and "Diperiksa {date}".
10. **Berikutnya**: the next step in the related Jalur, or two related pages.

### 6.3 Dasar (explanation)

1. Ringkasan (the answer in one or two sentences).
2. The explanation, with one simple diagram where it helps.
3. **Yang sudah diketahui / yang belum diketahui**: what providers publish,
   and what they do not.
4. **Artinya untuk bisnis Anda**: two to four lines, linking to Langkah pages.
5. Sumber, Diperiksa.

### 6.4 Kamus (term)

1. A one-sentence definition, first and in bold (the sentence an AI answer
   would quote).
2. A plain explanation in three to six sentences.
3. A small example.
4. **Jangan tertukar dengan** (for example GPTBot and OAI-SearchBot).
5. Related terms and pages; Sumber.

### 6.5 Mitos

1. **Mitos**: the claim, as people say it.
2. **Fakta**: a short verdict label (Tidak benar / Sebagian benar / Belum
   terbukti) and one or two sentences.
3. **Buktinya**: the sources.
4. **Yang sebaiknya Anda lakukan**: links to Langkah pages.
5. Sumber, Diperiksa.

### 6.6 Jalur (path)

1. Who it is for, total time, and "Selesai ketika…".
2. An ordered list of Langkah pages, each with its time and a tick that is
   remembered on the reader's device.
3. A short "Cek pemahaman" (three questions) at the end. Optional, Phase 4.

### 6.7 Writing so AI and search can quote it

These rules apply to every Panduan page, and are also the content of the
Langkah page on writing (PG-41). We practise what we teach.

- One topic per page; the title says the topic in the reader's own words.
- The first sentence answers the question.
- Headings are short questions or tasks.
- Define each term once, link to Kamus after that.
- Specific numbers and names, each with its source.
- Text, not text inside images; every image has alt text.
- A named author and a "Diperiksa" date.
- Facts only Nuave has (for example aggregated audit observations, PG-62)
  are the strongest material to cite, once there are enough of them.

## 7. Design

### 7.1 Principles

1. **A calm handbook, not a blog.** No feed, no dates on cards, no stock
   photos, no "Baca selengkapnya".
2. **Find by task, not by time.**
3. **Every page ends with an action.**
4. **Phone first.** Many owners open a link forwarded on WhatsApp. Desktop is
   a wider arrangement of the same content, not a different design.
5. **Same family as Nuave v2.** White canvas, cool ink neutrals, quiet
   hairlines, the violet accent at most once per screen, the type families
   in DESIGN.md. Nothing on Panduan should look like a different company.
6. **Reading comes first.** Text column about 65 to 75 characters wide,
   generous line height, strong heading rhythm.

### 7.2 Layout

- **Phone:** top bar with the Nuave mark, "Panduan", search and menu. The menu
  opens the sidebar as a sheet. "Di halaman ini" (the page contents) is a
  folded box under the title.
- **Desktop (≥ 1024 px):** sidebar left, text column centre, "Di halaman ini"
  right.
- **Print:** a clean print style, so a vendor can print a Langkah page.

### 7.3 Home page

1. Search, large: "Apa yang ingin Anda kerjakan?"
2. **Saya ingin…**: six goal cards (muncul di jawaban AI; website terbaca
   Google dan AI; profil Google lengkap; dapat ulasan jujur; menulis halaman
   yang dikutip; mengukur hasil).
3. **Mulai dari sini**: the 30-day path.
4. **Saya pemilik bisnis / Saya mengurus website orang lain.**
5. **Mitos yang sering kami dengar**: three Mitos cards.
6. **Kamus A–Z**: a strip of common terms.
7. A quiet link to the Nuave audit ("Cek bisnis saya di AI", the settled CTA
   in VOICE.md), if the founder agrees (P-9).

### 7.4 Components to build (PG-04)

| Component | What it does |
|---|---|
| Badges | Time, level, who does it |
| Numbered steps with ticks | Remembered on the reader's device (browser storage, wrapped so it fails quietly) |
| Platform tabs | Synced across pages; choosing WordPress once keeps WordPress chosen |
| Pesan untuk vendor | Ready text, "Salin", "Kirim lewat WhatsApp" |
| Cara cek berhasil | A distinct box with a check icon |
| Kesalahan umum | A distinct box with a warning icon (ink or red per DESIGN.md, never violet) |
| Sumber dan Diperiksa | Source list and date, at the end of each page |
| Term link with preview | First mention of a Kamus term; preview on hover or tap |
| Mitos card | Claim, verdict label, one line |
| Goal card, Jalur list | Home and path pages |
| "Dari laporan" note | Shown only with `?dari=laporan` |

Icons: Tabler, as in the product. Illustration: the v2 3D miniatures may be
reused sparingly for section covers; no new illustration style.

### 7.5 Design gate

Before content work at scale, the founder approves three pages built with real
content: the home page, one Langkah page (`izinkan-bot-pencari`) and one
Kamus page (`robots-txt`), on phone and desktop (PG-02). They may be designed
in Figma first, or built directly and reviewed in the browser; the founder
chooses.

## 8. Content

### 8.1 Phase 1: what the report needs first

The nine "What a clinic can do" items in the playbook each get one Langkah
page, written for any business with a clinic tab where it matters. These are
the pages the report will link to.

| Playbook item | Page |
|---|---|
| 1. Answer questions in text, one treatment per page | `/langkah/satu-layanan-satu-halaman` |
| 2. Show who the doctors are | `/langkah/tunjukkan-siapa-ahlinya` |
| 3. Complete and verify the Google Business Profile | `/langkah/lengkapi-google-business-profile` |
| 4. Ask for honest reviews, and reply | `/langkah/minta-dan-balas-ulasan` |
| 5. Be listed correctly on the sites the answers cite | `/langkah/terdaftar-di-situs-yang-dikutip` |
| 6. Let the search crawlers in | `/langkah/izinkan-bot-pencari` |
| 7. Keep a Bing Places listing | `/langkah/daftar-bing-places` |
| 8. Measure | `/langkah/ukur-kunjungan-dari-ai` |
| 9. Re-audit after about eight weeks | `/langkah/cek-ulang-setelah-8-minggu` |

Plus, in Phase 1:

- **Mulai di sini** and **Cara membaca laporan Nuave**. The definitions of
  "disebut", "direkomendasikan" and "dikutip" must match the report's own
  (Report v3 plan, P0.8). This page is written after P0.8 lands, or copies
  its text.
- **Dasar** (4): cara mesin pencari bekerja; cara ChatGPT mencari jawaban;
  cara Google AI Overview memilih sumber; pencarian lokal.
- **Mitos** (4): perlu llms.txt?; bisa bayar supaya disebut ChatGPT?; perlu
  schema khusus AI?; ulasan bintang 5 dari teman membantu?
- **Kamus** (about 15): SEO, AEO, AI Overview, ChatGPT search, crawler,
  Googlebot, Bingbot, OAI-SearchBot, GPTBot, robots.txt, sitemap,
  indeks/terindeks, Google Search Console, Google Business Profile, NAP.
- **Untuk vendor** hub (§5.5).

### 8.2 Phase 3: the wider library

**Langkah, website bisa dibaca**
- Daftarkan website ke Google Search Console dan kirim sitemap
- Daftarkan website ke Bing Webmaster Tools
- Cek apakah perlindungan bot (misalnya di Cloudflare) memblok bot pencari
- Cek apakah halaman Anda sudah terindeks
- Pastikan teks penting bukan gambar
- Data terstruktur LocalBusiness yang cocok dengan teks di halaman (framed
  honestly: ordinary search practice, not an AI fix)
- Kecepatan dan tampilan di HP: pemeriksaan dasar

**Langkah, profil dan listing**
- Samakan nama, alamat dan nomor telepon di semua tempat
- Pindahkan kepemilikan Google Business Profile ke akun Anda sendiri

**Langkah, ulasan**
- Membalas ulasan negatif dengan tenang
- Apa yang dilarang Google soal ulasan

**Langkah, konten**
- Riset pertanyaan pelanggan (keyword research for a small business, with
  free sources: Google's suggestions, "Orang lain juga bertanya", Search
  Console queries, and the questions staff hear on WhatsApp and at the desk)
- Menulis halaman yang mudah dikutip AI (with a before and after example)
- Membuat halaman FAQ yang benar-benar menjawab
- Memperbarui halaman lama
- Foto dan alt text

**Langkah, bekerja dengan vendor**
- Cara memberi brief ke vendor website
- Serah terima website: akses yang wajib Anda pegang (domain, hosting,
  Google Business Profile, Search Console, analytics)

**Jalur and Rutinitas**
- 30 hari pertama
- Rutinitas mingguan 15 menit; bulanan 1 jam; tiap tiga bulan

**Dasar**: SEO, AEO dan GEO, apa bedanya; expertise dan kepercayaan; kenapa
AI menyebut bisnis lain (without claiming causes); apa yang tidak bisa dibeli.

**Khusus jenis bisnis: Klinik**: dokter sebagai penulis atau peninjau;
STR/SIP di halaman; aturan iklan layanan kesehatan (Permenkes 1787/2010,
re-read from the official text first, see the playbook's source note).
Other business types only when real customers need them.

**Mitos** (more): harus posting blog tiap hari; AI cuma membaca Wikipedia;
semakin banyak kata kunci semakin bagus.

**Kamus** (more): AI Mode, canonical, noindex, snippet, structured data,
LocalBusiness, E-E-A-T, backlink, UTM, long-tail, Bing Places, Bing
Webmaster Tools, llms.txt, kutipan, disebut, direkomendasikan.

**Platform tabs**: WordPress and "Website dibuatkan vendor" first (most
common), then Wix, Shopify, Webflow, Framer and Google Sites. "Belum punya
website" is a tab wherever it makes sense.

### 8.3 How one page is made

1. Read the official sources; note the date read.
2. Draft to the template (§6) and the Panduan register (PG-03).
3. Self-check: front matter complete; playbook consistency (§2.1); every
   claim sourced; voice check passes (CI); screenshots real and dated.
4. Open a pull request with the page's preview link.
5. The founder reviews in batches (P-10). Approved pages merge; staging shows
   them; they become public at go-live or, after go-live, on merge.

### 8.4 Keeping it true

- Every page has a "Diperiksa" date. Dasar and Mitos pages are re-checked
  every three months; others at least yearly, matching the playbook's yearly
  review.
- When Google, OpenAI or a platform changes something we describe, the page
  is fixed first, then the date is updated.
- A short changelog page lists material content changes, so readers and AI
  crawlers can see the library is maintained.

## 9. Joining the main product (Phase 2)

Nothing in `nuave_v0.2` changes before this phase. Each step below is its own
small pull request in the main repository, needs its own approval under
[`docs/WORKFLOW.md`](../WORKFLOW.md), and is scheduled by the founder against
[`docs/NOW.md`](../NOW.md) so it never jumps the queue of the first paying
customer work.

1. **Stable keys in the playbook.** Each "What a clinic can do" item gets a
   short key (for example `izinkan-bot`) and its Panduan address. Best done
   together with F-2 in the Report v3 plan, which already adds who, effort and
   a meaning line to each item.
2. **Report link.** Under each recommendation, code (never the writer) adds
   "Pelajari caranya" linking to that item's page with `?dari=laporan`. The web
   report is frozen and the PDF follows Spec 024, so this needs an amendment
   to the right spec (likely Spec 025's P0.6 and P0.7 area).
3. **Worksheet link.** The "Rencana Kerja" tab gets a "Panduan" column with the
   same link. Note: the worksheet already has a tab called "Panduan" (how to
   use the file); the founder may want to rename one of them (P-7).
4. **Landing link.** "Panduan" in the landing footer or navigation.

Delivered reports and PDFs keep working because Panduan addresses never change
(§5.4).

## 10. Technical set-up

### 10.1 Repository and deploy (PG-01)

- Repository `nuave-panduan` (P-2), Astro Starlight (P-3), Node 22, npm.
- Deploy: static files on a Cloudflare Worker `nuave-panduan`, custom domain
  `panduan.nuave.ai` (the founder adds the domain in Cloudflare). Every PR
  gets a preview address.
- **Staging until go-live:** every response carries `X-Robots-Tag: noindex`
  and nothing links to the site. Do not block crawlers in robots.txt during
  staging, because then they cannot see the noindex.
- **Go-live** is a founder decision (PG-24). It removes noindex and submits the
  sitemap to Google Search Console and Bing Webmaster Tools.

### 10.2 CI checks (kept to about one to two minutes)

- Build.
- Front matter complete for the page kind (§6.1).
- Internal links and term links resolve; no published address removed without
  a redirect.
- Voice check: no em or en dashes in prose; none of VOICE.md §6's banned words
  outside quotes; "Anda" not "kamu".
- Images under a size limit, with alt text.

### 10.3 Search and AI readability of Panduan itself

- Clean HTML, `lang="id"`, one H1, readable without JavaScript.
- `sitemap.xml`, canonical addresses, a meta description from `summary`, a
  share image per section.
- Structured data that matches the visible page: `Article` (with author and
  dates), `BreadcrumbList`, and `Organization` for Nuave. No markup that
  claims something the page does not show.
- robots.txt allows Googlebot, Bingbot and OAI-SearchBot. Whether to allow
  AI training crawlers (GPTBot, Google-Extended, ClaudeBot) is P-5;
  recommended: allow, because Panduan is public education and we want models
  to know it.
- Optional, Phase 4 (PG-65): a Markdown copy of each page and an `llms.txt`
  index. These help AI coding tools; the Mitos page already says they are not
  a search or citation fix, and Panduan does not claim otherwise.

### 10.4 Measurement

- Cookie-free page analytics (P-6; recommended Cloudflare Web Analytics, free).
- Count visits that arrive with `?dari=laporan`, to see whether report readers
  use the guides. No personal data in addresses.
- Dogfooding: once a quarter, ask ChatGPT and Google a few Indonesian questions
  Panduan answers (for example "apa itu robots.txt") and note whether
  `panduan.nuave.ai` is cited, with the date and the answers saved. This is a
  signal, not a target, and is never presented as proof to customers.

### 10.5 Accessibility and speed

- Contrast and focus per DESIGN.md; tap targets at least 44 px; tabs and
  steps usable by keyboard and screen reader.
- Page weight small enough to load fast on a mid-range phone on 4G; no
  third-party scripts except analytics.

## 11. Founder decisions

| ID | Decision | Recommendation |
|---|---|---|
| P-1 | Address | `panduan.nuave.ai` (§3) |
| P-2 | Code home | A new repository `nuave-panduan` (§3) |
| P-3 | Site generator, and confirming the one-UI-stack rule covers the app only | Astro Starlight (§3) |
| P-4 | Author name shown on pages | A real person (the founder, or a named team member) with a short author page; "Tim Nuave" is weaker for trust |
| P-5 | Allow AI training crawlers on Panduan | Allow (§10.3) |
| P-6 | Analytics | Cloudflare Web Analytics, cookie-free |
| P-7 | The worksheet's existing "Panduan" tab name | Rename the worksheet tab to "Cara pakai" when Phase 2 starts |
| P-8 | Repository private or public | Public, if the founder is comfortable: free CI minutes, and open content anyway; otherwise private with lean CI |
| P-9 | A quiet audit link on Panduan pages | Yes, on the home page and at the end of Langkah pages, never as a pop-up |
| P-10 | Who approves content before it is public | The founder, in weekly batches of about five pages, until a delegate is named |

Approving this plan approves Phases 0 and 1 in the separate repository only.
Phase 2 needs its own approvals in the main repository (§9). Publishing
(go-live) is a separate founder decision (PG-24).

## 12. Ledger (work items for sessions)

Status: `open`, `in progress`, `review`, `done`. One item per session where
possible. "Needs" lists items that must be done first.

### Phase 0: foundations

| ID | Deliverable | Needs | Status |
|---|---|---|---|
| PG-00 | Founder approves this plan and decides P-1 to P-10 | none | open |
| PG-01 | Repository, Starlight skeleton with the §5.2 sidebar, Nuave tokens, deploy to `panduan.nuave.ai` with noindex, CI checks (§10.2) | PG-00 | open |
| PG-02 | Design gate: home, one Langkah and one Kamus page with real content, phone and desktop; founder approves (§7.5) | PG-01, PG-04 | open |
| PG-03 | Panduan writing register: a proposed VOICE.md §7.6 addition and a one-page style sheet, founder approves | PG-00 | open |
| PG-04 | Components (§7.4) | PG-01 | open |

### Phase 1: the pages the report needs

| ID | Deliverable | Needs | Status |
|---|---|---|---|
| PG-10 | Mulai di sini; Cara membaca laporan Nuave | PG-02, PG-03; Report v3 P0.8 text | open |
| PG-11 | `/langkah/izinkan-bot-pencari` (also the design gate page) | PG-02 | open |
| PG-12 | `/langkah/lengkapi-google-business-profile` | PG-02 | open |
| PG-13 | `/langkah/minta-dan-balas-ulasan` | PG-02 | open |
| PG-14 | `/langkah/satu-layanan-satu-halaman` | PG-02 | open |
| PG-15 | `/langkah/tunjukkan-siapa-ahlinya` | PG-02 | open |
| PG-16 | `/langkah/terdaftar-di-situs-yang-dikutip` | PG-02 | open |
| PG-17 | `/langkah/daftar-bing-places` | PG-02 | open |
| PG-18 | `/langkah/ukur-kunjungan-dari-ai` | PG-02 | open |
| PG-19 | `/langkah/cek-ulang-setelah-8-minggu` | PG-02 | open |
| PG-20 | Kamus, batch 1 (about 15 terms, §8.1) | PG-02 | open |
| PG-21 | Dasar, batch 1 (4 pages) | PG-02 | open |
| PG-22 | Mitos, batch 1 (4 pages) | PG-02 | open |
| PG-23 | Untuk vendor hub (§5.5) | PG-11 to PG-19 | open |
| PG-24 | Go-live check: content review complete, search basics (§10.3), Search Console and Bing Webmaster Tools; founder decides go-live | PG-10 to PG-23 | open |

### Phase 2: joining (main repository, each needs its own approval)

| ID | Deliverable | Needs | Status |
|---|---|---|---|
| PG-30 | Playbook keys and Panduan addresses (with Report v3 F-2) | PG-24 | open |
| PG-31 | "Pelajari caranya" link in the report and PDF (spec amendment) | PG-30 | open |
| PG-32 | "Panduan" column in the worksheet's Rencana Kerja tab | PG-30 | open |
| PG-33 | Panduan link in the landing footer or navigation | PG-24 | open |

### Phase 3: the wider library

| ID | Deliverable | Needs | Status |
|---|---|---|---|
| PG-40 | Riset pertanyaan pelanggan | PG-24 | open |
| PG-41 | Menulis halaman yang mudah dikutip AI, with before and after | PG-24 | open |
| PG-42 | Halaman FAQ yang benar-benar menjawab | PG-24 | open |
| PG-43 | Rutinitas: mingguan, bulanan, tiga bulanan | PG-24 | open |
| PG-44 | Jalur: 30 hari pertama | PG-11 to PG-19 | open |
| PG-45 | Search Console and sitemap; Bing Webmaster Tools | PG-24 | open |
| PG-46 | Cek perlindungan bot (Cloudflare and similar) | PG-24 | open |
| PG-47 | Samakan nama, alamat dan nomor telepon | PG-24 | open |
| PG-48 | Data terstruktur LocalBusiness, framed honestly | PG-24 | open |
| PG-49 | Ulasan negatif; aturan ulasan Google | PG-24 | open |
| PG-50 | Bekerja dengan vendor: brief; serah terima dan akses | PG-24 | open |
| PG-51 | Kamus batch 2; Dasar batch 2; Mitos batch 2 | PG-24 | open |
| PG-52 | Khusus jenis bisnis: Klinik (re-read Permenkes from the official text first) | PG-24 | open |
| PG-53 | Platform tabs completed: Wix, Shopify, Webflow, Framer, Google Sites | PG-24 | open |

### Phase 4: making it richer (each needs the founder's go-ahead)

| ID | Deliverable | Needs | Status |
|---|---|---|---|
| PG-60 | Free tool: "Cek robots.txt Anda" (runs in the browser or a small Worker; abuse and cost limits first) | PG-24 | open |
| PG-61 | Before and after gallery for writing | PG-41 | open |
| PG-62 | Facts from Nuave audits, aggregated and anonymous (needs enough audits, privacy review and founder approval) | founder | open |
| PG-63 | "Apakah halaman ini membantu?" feedback | PG-24 | open |
| PG-64 | "Cek pemahaman" on Jalur pages | PG-44 | open |
| PG-65 | Markdown copies and `llms.txt` for Panduan (§10.3) | PG-24 | open |
| PG-66 | English version | founder | open |

## 13. Risks and how this plan handles them

| Risk | Handling |
|---|---|
| Panduan steals founder time from the first paying customer | Separate repository; content reviewed in weekly batches; Phase 2 scheduled only by the founder |
| A page contradicts the report | §2.1; playbook changes trigger page changes within a week |
| Advice goes stale as AI search changes | "Diperiksa" dates; three-monthly checks of Dasar and Mitos; changelog |
| Bland, generic AI-written pages that no one cites | Template forces real steps, real screenshots, sources and a "what is not known" section; founder review |
| Health claims or advertising-rule problems for clinics | Clinic tab and section follow the playbook's never-advise list; Permenkes re-read from the official text before PG-52 |
| CI minutes | Lean CI (§10.2); public repository if approved (P-8) |
| Broken links in delivered reports | Addresses never change; permanent redirects (§5.4) |

## 14. Sources for this plan

- Webflow University: https://university.webflow.com/
- Framer Academy: https://www.framer.com/academy/
- Ahrefs Academy: https://ahrefs.com/academy
- Google Search Central documentation: https://developers.google.com/search/docs
- MDN, Learn web development: https://developer.mozilla.org/en-US/docs/Learn_web_development
- Diátaxis: https://diataxis.fr/ and Canonical's write-up,
  https://ubuntu.com/blog/diataxis-a-new-foundation-for-canonical-documentation
- Backlinko SEO hub: https://backlinko.com/hub/seo
- Mintlify, Markdown export: https://mintlify.com/docs/ai/markdown-export
- llms.txt request data (secondary report of an Ahrefs log study):
  https://ppc.land/llms-txt-adoption-rises-8-8x-but-97-of-files-get-zero-ai-requests/
- Google, AI features and your website (no special files or markup needed):
  https://developers.google.com/search/docs/appearance/ai-features
