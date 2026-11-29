# Consultation brief: the clinic report's analyst step is too costly and unpredictable

You are being consulted as a senior engineer. The founder wants a solution that is
**durable and has no surprises** (predictable cost, predictable time, no silent
quality loss). Please answer in English, concretely.

## The product

A paid report (price Rp249.000, about USD 15) for the owner of a dental clinic in
Indonesia, about how ChatGPT and Google's AI Overview present the clinic. Accuracy
matters more than prose: every number must be traceable to collected data.

## The pipeline (Spec 029), running on Cloudflare Workers

- A cron runs every minute; each run takes **one step per order** (a "long step"
  may last up to 300 s wall clock; a single analyst call is aborted at 270 s).
  State lives in Cloudflare D1 (SQLite). A per-order spend hold (default
  **USD 5**) is enforced by a ledger: before every paid call the code reserves
  the call's *maximum* cost (input estimate + max_tokens × output price); if the
  reservation would pass the hold, the order fails with `order_limit`.
- **Data steps** (work well now, about USD 0.75 per order): read up to 100 pages of
  the clinic site; 18 questions (14 unnamed, 4 naming the clinic); each asked 5×
  on ChatGPT (DataForSEO scraper) and 5× on Google mobile with AI Overview
  (DataForSEO SERP), so 90 + 90 answers; counts computed by code (who is named,
  where, how often); search volume, Google Business profile, partner logos.
- **Report steps**:
  1. *plan-claims*: the analyst (Claude Opus 5.5, adaptive thinking, effort
     medium, streamed) receives ALL data as one JSON (counts, site facts, up to
     100 site pages × 1,200 chars, answer excerpts for 90 ChatGPT answers and up
     to 2–5 AI Overviews per question, search volume, profiles, logos, tables made
     by code) and returns a claim list (K01..Kn with source, exact numbers,
     strength PASTI/PENILAIAN/DUGAAN), "don't conclude" list and limits.
     Code then checks every number and every "X dari Y" pair against the counts;
     a failing answer is retried once (max 2 tries) with the problems listed.
  2. *plan-texts*: a second analyst call receives the SAME full data again plus
     the claim list and writes the plain text of 15 fixed sections + findings +
     3 jobs + attachments, as JSON. Same number guards, max 2 tries.
  3. *plan-check*: a cheap checker (Qwen via Cheaper Inference, two runs per
     section, merged) compares every sentence against the claims.
  4. *plan-revise*: if flagged, the analyst revises flagged sections (input:
     claims + flags only, no raw data).
  5. *draft*: a cheap writer (GLM FlashX) restyles each section into flowing
     Indonesian; *check* again with Qwen; *decide*: the analyst rules on each
     flag (claims + flags only); *rewrite* by FlashX; *recheck*; fallbacks to the
     analyst's plain text, neutral title by code, etc. Then the report is saved
     and emailed.

## What happened in the first live runs (3 real clinics, 2026-11-29)

Pricing used: Opus 5.5 at USD 4 / M input, USD 20 / M output (thinking billed as
output).

- Each plan call's input is about **160,000 tokens** (estimated from billed cost:
  a call cut at 12,000 output tokens cost USD 0.879 → ~160k input). The input
  alone is ~USD 0.64 per call, and the same data is sent twice (claims + texts).
- With max_tokens 12,000, **thinking consumed the whole budget**: answers were
  either cut mid-JSON or **completely empty** (stop_reason max_tokens, no text
  block). The old code treated an empty answer as a step error and retried each
  minute: one order burned 5 empty calls (~USD 4.2) and hit the USD 5 hold.
- After raising max_tokens to 24,000 (and counting an empty+max_tokens answer as
  a "cut try"): try 1 of plan-claims was **still cut at 24,000 for all three
  orders** (one still had zero text), taking ~200 s and costing USD 1.02–1.12.
  Try 2 (whose prompt adds "Your previous answer was cut off. Write shorter
  texts.") succeeded in 105–138 s for USD 0.88–0.93. plan-texts: try 1 not cut
  (130–164 s, ~USD 1.0) but failed the "X dari Y" guard in 2 of 3 orders; try 2
  clean (~USD 0.9–1.0).
- So a report that goes *well* still costs roughly: data 0.75 + plan ~4.0 +
  revise/decide ~0.5–1.0 + cheap models ~0.3 = **USD 5.5–6.5**, above the USD 5
  hold. All three orders then failed `order_limit` before plan-revise even after
  we manually added USD 5 to each hold. Total spent on 3 test orders: USD 26.3
  (USD 21.3 of it Opus). No report was delivered.
- Thinking length is highly variable between identical-shaped inputs (one call
  stopped after ~110 s, another burned 24k tokens with zero answer).
- The checker and writer (cheap models) behave fine and cost cents.

## Constraints

- Cloudflare Workers cron, one step per minute per order, step ≤ 300 s, an
  analyst call ≤ 270 s. Queues/Durable Objects are possible but not yet used.
- Model-agnostic is a goal (we already swap models per role via config).
- Target unit economics: the founder has not fixed a number, but USD 6+ per report
  on a USD 15 price is too much; I am aiming at **≤ USD 3 per report, with a hard
  predictable ceiling**, and a report finished within ~30–60 min.
- Accuracy guards (numbers must exist in the data; "X dari Y" pairs must match the
  counts; a separate checker) must stay.
- Concurrency planning for ads is in progress; costs must scale linearly and be
  knowable before the order starts.

## Question 1

If you were the engineer in charge, what solutions would you explore, and in what
order? What would you measure first before changing anything?

## Question 2: my current thinking, please critique hard

1. **Prompt caching** (Anthropic cache_control on the shared data block) so the
   second plan call (texts) and any retry read the 160k tokens at the cache price
   (USD 0.20/M instead of 4/M). Concern: claims and texts calls are ~1–3 minutes
   apart (one step per cron minute); the default cache TTL is 5 min, so it should
   hit, but a slow step or retry could miss it.
2. **Shrink the input**: most of the 160k tokens are 100 site pages × 1,200 chars
   and long answer excerpts. Site facts are already computed by code; pass only
   the pages the claims need (key pages, price/hours/branch pages) and shorter
   answer excerpts; pre-summarise answers by code (counts already exist).
3. **Bound thinking**: effort "low" for the plan calls, or a fixed thinking budget
   instead of adaptive, so output length is predictable; keep max_tokens
   generous but with a known ceiling.
4. **Split the work into smaller calls** (e.g. claims per section group: method /
   ChatGPT / Google / site / competitors), each with only the data it needs,
   running in parallel inside one step; deterministic merge by code.
5. **Move more of the "analysis" into code**: most claims are templated facts
   from counts (e.g. "ChatGPT names you in 26 of 70 answers to unnamed
   questions"); generate those claims by code, and let the model only add
   judgements (PENILAIAN/DUGAAN) and choose what matters. The model then needs far
   less input and output.
6. **A cheaper or different analyst model** for the plan (Sonnet 5.5, or a
   non-Anthropic model), keeping Opus only if a side-by-side shows it matters.
7. **Cost accounting**: compute the hold per order from the planned calls (a cost
   budget per stage) instead of a flat USD 5; preflight estimate before each
   call; never retry a cut/empty answer with the same budget; on budget exhaustion
   fall back gracefully (e.g. claims by code only) instead of failing.
8. **Queued/batch API** (Anthropic Message Batches, 50% off) since the report may
   take up to an hour anyway.

What am I missing? What is risky or wrong in the list above? Which 2–3 changes
give the most durable result with the least surprise? What would you test (and
how, cheaply, ideally offline on the saved data of the 3 orders) before shipping?
