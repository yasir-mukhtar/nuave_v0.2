The failure is structural, not a tuning problem. Two numbers show it: at 24k max_tokens and ~120 tok/s, a call can produce ~24k tokens in ~200 s — which is exactly what you observed — so the cap and the 270 s abort are the same ceiling. Raising max_tokens cannot fix a cut, it only raises the price of failure (an empty 24k call costs $0.48 of output for nothing, versus $0.24 at 12k). And your own design says a fact not in the claim list cannot be used later — yet the texts call is sent the raw data again. That second copy has no contract reason to exist.

## Q1 — what I'd do, in order

**Phase 0 (half a day, no behaviour change): measure what the ledger and the API already tell you.**

1. **Real `usage` per call**, not `length/3`. Log `input_tokens`, `output_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens`, `stop_reason`, wall ms. Your reservation currently uses `Math.ceil((system+user).length/3)`, which for Indonesian + JSON + URLs is probably an *under*-estimate, so the hold is not an upper bound.
2. **Thinking vs text tokens.** Output minus text is your thinking cost. My prior: claims needs ~0, texts ~1–2k, revise/decide ~500. If claims is burning 12–24k, effort/adaptive is mis-set for an extraction task.
3. **Ledger reconciliation per order**: reserved, settled, released. The `catch` in `analyst()` is truncated in your excerpt — verify it settles or releases on abort. If it doesn't, every 270 s abort permanently eats hold, which would explain why adding $5 still tripped `order_limit`.
4. **Duplicate steps.** Cron every minute + 200 s steps means an order can be picked up while the previous step is still running. Count `plan-*-try` records per cron tick and check for a lease (`UPDATE ... WHERE lease_expires < now`). Five empty calls in one order smells like this as much as like retries.
5. **Cache hit rate.** I expect 0, for the reason below.
6. **Fallback rate.** How often is the shipped text the analyst's plain text rather than the FlashX restyle? If that's high, Opus prose is being paid for and discarded.
7. **Guard failure taxonomy.** Which numbers and which "X dari Y" pairs fail, and why — arithmetic, unit, or paraphrase? That tells you whether the guard is catching a prompt bug or a design bug.

**Phase 1 — two structural fixes** (below, top 3).
**Phase 2 — shrink the input** to what judgement actually needs.
**Phase 3 — caching, cheaper model, splitting.** Only after 1–2, because each of those is a multiplier on a cost you should first delete.

## Q2 — point by point

**1. Prompt caching — right idea, wrong execution, and probably a 0% hit rate today.**
Cache matching is a *prefix* match. In `planPrompt`, the user message starts with `claimsTask` or `textsTask`, which differ from the first token; the 160k `Data:` block sits at the very end. So the shared block can never be cached. The retry is worse: `problems` is inserted before the tables and data, so a retry misses too. Fix: `system` (identical for both parts) → `[shared serialized ReportData]` with `cache_control` → task instructions after it. Keep a short instruction *before* the block as well, or a model reading 160k tokens before its instructions will drift.

Second, check the arithmetic. At $4/M, a 5-minute cache write is 1.25× = **$0.80** for 160k, and a read is 0.1× = **$0.40/M = $0.064**. That is break-even after ~1.4 reads. So on a clean two-call run caching saves nothing; it pays only when texts + a retry + revise all hit the same block. Your "$0.20/M" implies a 0.05× multiplier — verify against current pricing before you build on it. A 1-hour TTL is 2× write ($1.28), needing ~2.2 reads.

Net: caching is a real lever on a bad day, roughly neutral on a good day, and irrelevant once the input is 12k instead of 160k. It is not a top-3 change.

**2. Shrink the input — right direction, but "the pages the claims need" is a silent-quality-loss trap.**
A heuristic that picks "key pages" is exactly the kind of unpredictable behaviour you're trying to remove. Make the selection deterministic and logged: a fixed rule (pages whose text matches price/hours/branch/doctor/service terms, capped at N, ordered by rule), plus a recorded list of dropped URLs and truncation counts. Better still: site facts are already computed by code, so claims about the site should come from code-extracted facts with page citations, not from the model reading pages. Then the model needs 10–20 short evidence snippets, not 100 pages. This is where most of your 160k lives: roughly 40–45% pages, 25% answer excerpts, the rest tables/JSON.

**3. Bound thinking — correct, but "effort low" is a bias, not a bound.**
Adaptive thinking plus a shared `max_tokens` is the actual bug: text and thinking draw from one unknown split, so "no text at all" is a legal outcome. Use an explicit thinking budget if your SDK/API version exposes one, and set `max_tokens = thinking_budget + text_budget` where `text_budget` is a measured p95. For the claims call, turn thinking off entirely — it is extraction and validation, not reasoning. And note the asymmetry you've already hit: raising the cap makes each failed call more expensive, so a bigger cap is a worse failure mode, not a better success mode.

**4. Split into parallel calls — defer.**
It multiplies orchestration states (partial success, merge conflicts, per-call retries) and adds per-call thinking overhead. Do it only if, after 2 and 3, a single call still exceeds the step budget. Fan-out inside one 300 s step also means N simultaneous worst cases, which is the opposite of a predictable ceiling.

**5. Move analysis into code — your best idea, and it should go further than you wrote it.**
Don't just generate templated claims in code and let the model add judgements. **Forbid the model from emitting numbers at all.** Claims carry `fact_id`; section text carries slots (`{{F12}}`) that code renders to "26 dari 70 jawaban". Then the "X dari Y" guard failure class disappears by construction — you currently lose ~$0.9–1.0 per order to it in 2 of 3 cases. The checker's job narrows to "does this sentence assert more than the claim", which is cheaper and more reliable. The model keeps what it is good at: ranking what matters, PENILAIAN/DUGAAN, and prose.

**6. Cheaper analyst — do it, but test blind and do it after 5.**
With 160k input, a 5× cheaper model still costs $0.13–0.5 per call, so input size dominates the choice. After 5, model choice is a small line item and you can pick on quality. Judge on the three saved orders with a rubric and no knowledge of which model wrote what; "it looked fine" is how quality silently drops.

**7. Cost accounting — necessary, but your flat $5 was mathematically guaranteed to fail.**
Worst case today is 4 plan calls × ~$1.12 plus revise/decide ≈ $5.5–6.5, so a $5 hold with max-cost reservations must trip even on a successful run. The hold must be ≥ the pre-computed worst case for the *planned* call graph, or the plan must be capped. Also: "never retry a cut answer with the same budget" should be stronger — never retry a cut answer in the same shape. A retry should reduce scope (fewer sections, shorter text, no thinking), and it must be inside the budget before the call is made. And the fallback should be the *primary* path, not the exception path: a code-only report (tables + templated claims + explicit "this edition used the deterministic path" note) is complete, accurate, and cheap. That is your "no silent quality loss" answer — the tier is explicit and logged, not a degraded report passed off as normal.

**8. Batch API — not on this path.**
50% off, but asynchronous with a latency window measured in hours, which breaks the one-step-per-minute state machine and your 30–60 min promise. It is the opposite of "no surprises" on time. Revisit as a cheaper "deep" tier later; verify batch/cache interaction first.

## What's missing from the list

- **Slot rendering of numbers** (the big one; makes an entire retry class impossible).
- **Cache-aware prompt layout** — the block must be a prefix; today it isn't.
- **Idempotency/lease** for cron steps that outlive a minute.
- **A frozen `ReportData` artifact**: serialise once at the end of the data step, hash it, store it. Both plan calls read the same bytes (cache-consistent), and you can replay offline exactly.
- **Explicit quality tiers with a logged fallback**, so a model failure changes the tier, never the truth.
- **A latency budget per step and per order**, plus measured tokens/s, because that is the real cap on output.
- **A golden-set eval**: 3 saved orders plus synthetic edges (0 mentions, all mentions, no AI Overview, 100 pages, missing profile).

## The 2–3 changes with the most durable result

**A. Code owns every number; the model owns judgement and prose.** Claims generated by code from `CountedFacts`/tables with stable `fact_id`s; text written with slots; code renders. Kills the "X dari Y" retries, shrinks output, and makes accuracy structural instead of post-hoc.

**B. Separate thinking from text, and make failure cheap.** No thinking on claims; explicit small budget elsewhere; `max_tokens = thinking + text_p95`; a `max_tokens` stop is a deterministic branch to the next tier, never a same-shape retry; reservation from real token counts; hold = pre-computed worst case.

**C. Stop sending raw data to the texts call.** By your own contract it may only use the claim list. If the claim list is incomplete, fix the claim list — don't re-send 160k. This one is free and halves plan input immediately.

Rough target cost with A+B+C:

| Stage | Today | After |
|---|---|---|
| Data | $0.75 | $0.75 |
| Claims | $1.1–2.2 | ~$0 (code) |
| Judgement call (12k in / 4k out) | — | ~$0.13 |
| Texts (15k in / 8k out) | $1.0–2.0 | ~$0.22 |
| Revise + decide | $0.5–1.0 | ~$0.10 |
| Cheap models | $0.3 | $0.3–0.5 |
| **Total** | **$5.5–6.5** | **~$1.5–1.9**, ceiling ~$2.4 with retries |

That is under $3 with headroom, and the ceiling is computable before the order starts. Caching then becomes a nice-to-have on the 15k block, not a load-bearing assumption.

## What I'd test, cheaply, before shipping

1. **Replay harness** — the three saved orders' exact `ReportData` JSON as fixtures, run from a CLI with no Workers/D1. For each variant, record tokens (`countTokens` if available), cost, latency, guard failures, and a diff against the shipped claims. This is your entire experiment loop; build it first.
2. **Ledger unit tests** — reserve → success, reserve → abort, reserve → empty+max_tokens. Assert the remaining budget equals hold − settled in every path. This alone would have caught the $5 failure.
3. **Slot property test** — every rendered sentence's numbers equal the facts; fuzz 0, 1, N, and a missing count.
4. **One real cache probe** — two calls, assert `cache_read_input_tokens > 0` on the second. If it's 0, the prefix is wrong; one call pair settles it.
5. **Forced-cut test** — set `max_tokens` to 500 on a fixture; assert no same-shape retry, one tier downgrade, and a complete report out the other end.
6. **Blind quality eval** — 3 orders × 2 variants, rubric, ~45 minutes of human time. Without this, "cheaper" is a guess.

If I could ship only one thing this week: **C plus the ledger fix**. Both are small, both remove a guaranteed failure, and neither touches quality. A follows immediately after, and it is what makes the cost ceiling real.