## The guarantee has to be structural, not procedural

The only way to promise interpretation on every paid report without reading every report is to make interpretation a **total function in code** and let the model be an *optimiser* of it, never its only source:

```
interpret(finding) -> Interpretation     // total: rules always return one
model_interpret(finding) -> ?Interpretation  // partial: may fail
report uses model_interpret() ?? interpret()
```

If the report schema cannot be assembled without an `Interpretation` per finding — verdict, evidence sentences with rendered slots, "what it means", judgement label, job — then a facts-only report is a build error, not a runtime outcome. Everything below follows from that.

## Q1 — the recovery ladder

**Units are findings, not sections.** One call returns interpretations for all findings as an array of objects with stable `finding_id`. On a cut, keep every complete object, template the rest. All-or-nothing parsing is what turned a truncated answer into a total loss; a salvage parser (last complete object in the stream, or bracket-closing / object-extraction on a non-streamed body) recovers most of a cut call for free.

**Five tiers, with explicit contracts:**

| Tier | Path | What it is |
|---|---|---|
| T0 | primary model, full units | normal |
| T1 | salvaged / repaired / targeted re-ask of missing units only | same substance, less prose |
| T2 | secondary **provider**, same compact evidence, same schema | independent failure domain |
| T3 | rule-selected template per finding, slot-rendered, checker still runs | deterministic floor |
| T4 | requeue 15–30 min, retry from T0 | only for infrastructure failures with time left |
| T5 | stop + automatic refund | data or build failure only |

T1 and T3 are not "degraded reports" in the accuracy sense: same claims, same numbers, same judgement scale, same limits, same three jobs. They are a lower *insight* tier, and you must say so internally rather than pretend otherwise (see Q5).

**The rule engine owns the verdict; the model owns selection, synthesis and wording.** Rules compute candidate findings and their direction/strength from fact ids (`named_unnamed_rate < 0.2 AND competitor_rate > 0.5`). The model ranks them, may add PENILAIAN/DUGAAN, writes the cross-finding synthesis and the three jobs. This is what makes a mixed T1/T3 report coherent: the substance comes from one engine in both tiers, so you never get "model says strong, template says weak" in the same report.

**Template library requirements (build fails if violated):**
- Every finding type has at least one `default` rule that still cites the strongest available fact. Coverage is total, not best-effort.
- Every rendered template must contain ≥2 rendered numbers and ≥1 named entity from the data; otherwise reject and fall to the next matching rule. This is the mechanical anti-generic test.
- Every finding type has a job template with slots (`{question_theme}`, `{competitor}`, `{page}`); code picks three distinct ones by priority and dedupes.
- Rules are authored by a human, versioned, and unit-tested with satisfying and non-satisfying fixtures.

**Provider fallback is an adapter, not a second code path.** `interpret(evidence, schema) -> {units, usage}` with a price table per model so reservation works identically. Secondary must be a *different provider* to survive an outage, and must pass the same schema and Indonesian rubric on the golden set — otherwise T2 is a hidden quality drop.

**Budget is reserved for the whole ladder at order creation**, not per call: data + three interpretation attempts + checker/writer + contingency. If that reservation exceeds the hold, fail at order creation, never mid-report. After the input shrink each compact attempt is ~$0.10–0.20, so the full ladder is ~$0.6; worst case lands around $2.0–2.5, well under $5.

**What the customer gets:** the same 15 sections, tables, limits and three jobs. No "we could not analyse" language, no per-report tier label. A methods note that is true for all tiers ("computed data + editorial rules + AI assistance") and an explicit limits paragraph if a data dimension was missing.

## Q2 — decision table

| Failure | Detect | Action | Same-provider retry | Switch provider | Template | Stop |
|---|---|---|---|---|---|---|
| 429 / 5xx before tokens | HTTP status | backoff 2–5 s, jitter | ≤2 | after 2 | no | no |
| Timeout / abort mid-stream | AbortError | salvage complete units, template rest | no | only if 0 units | yes, for missing | no |
| `max_tokens` with partial JSON | stop_reason + parse | keep valid units, re-ask **missing units only**, "one sentence each" | once, targeted | if targeted fails | yes, for missing | no |
| Empty + `max_tokens` | `text == ""` | no same-shape retry; thinking off, scope halved | once, reduced | yes | yes, for missing | no |
| Invalid JSON, non-empty | parse error | cheap repair to schema, no new content, nulls allowed | repair once | if repair fails | yes, for affected | no |
| Number not in facts | guard | strip the sentence, log defect; if >30% of units, treat as invalid JSON | no | if widespread | yes, for affected | no |
| "X dari Y" mismatch | guard | should be impossible with slots; if seen, it is a code defect | no | no | yes, for affected | no |
| Checker flags >30% of a section | checker | the input was wrong, not the prose: template that section | no rewrite | no | yes | no |
| Checker flags isolated sentence | checker | rewrite from claim wording once, then template | once | no | yes | no |
| Checker provider down | adapter | second checker provider; then deterministic guard only + internal flag; requeue if time | no | yes (checker) | n/a | after 2 failed requeues |
| Circuit open (3 infra failures across orders) | status/aggregate | stop per-order attempts, requeue 15–30 min | no | on requeue | if deadline near | if >2 h |
| Budget below next attempt's max | ledger | straight to template for remaining units | no | no | yes | no |
| Deadline near (order age > 90 min) | clock | finish with done units + templates | no | no | yes | no |
| Data insufficient (<50% of 180 answers, site dead, no profile) | data step | — | — | — | — | **refund** |
| Template coverage missing | build-time test | should never ship | — | — | — | **refund + alert** |
| Order age > 2 h | clock | — | — | — | — | **refund + alert** |
| Payment / abuse / not a dental clinic | order intake | — | — | — | — | **refund** |

Two rules behind the table: **transient failures branch to requeue or provider switch; content failures branch to reduced scope or template, never to a same-shape retry.** And every branch has a maximum attempt count and a reserved budget before it starts.

Refunds are automatic with a reason code, no human in the loop. Target <1/50; alert at 2%.

## Q3 — keeping templates honest

**Overuse guards, all mechanical:**
- A rendered template with fewer than 2 facts or no named entity is rejected at render time and logged as a defect.
- Alert if template share of findings >10% in a day, or any single rule fires in >25% of reports (too generic), or a rule never fires in 30 days (dead or mis-specified).
- Build fails if a finding type lacks a default rule or job template.

**Measurement, per report:** `tier`, per-finding `path` (`model_primary`, `model_salvaged`, `model_repaired`, `model_secondary`, `template_rule`, `template_default`), attempts, cost, latency, checker flags by path, guard defects, rendered-fact count, requeue count, refund reason.

**Dashboard:** tier mix over time, template rule histogram, cost p50/p95/max against the $5 cap, time p50/p95 against 30 min, checker-flag rate by path, refund rate. One alert list, not a report to read.

**Review proportional to risk, not to volume:** 100% of reports where templates cover >50% of findings, 5% of T1/T2, 1% of T0. At a healthy template rate that is a handful per week, which satisfies "rare exception" without hiding drift.

**Shadow mode is the cheapest quality signal you have.** Render the template path for *every* report alongside the model path, ship the model path, and diff the two. Agreement on the top finding and its direction is a direct, free measure of whether the floor is good. Disagreements are your template backlog.

**Template harvesting:** when a model interpretation passes the checker and a reviewer marks it good, promote it to a reviewed template keyed by `(finding_type, rule_id, evidence signature)` with slots preserved. Templates then grow to cover the long tail, and the template rate becomes a maturity metric rather than a failure metric. Cache validated model output as few-shot exemplars and regression fixtures — not as served text, unless the entity and number fields are slots re-rendered per clinic.

## Q4 — testing, cheaply

1. **Replay harness with fault injection at the adapter**, not by editing prompts. Three saved orders × ~12 injected failures (truncate at 40%/70%, empty, invalid JSON, guard violation, checker storm, 429, 500, timeout, budget exhausted, deadline) = ~36 offline runs, cents. Assert for every run: report completes, every finding has interpretation and a job, every number is a fact, tier and path logged, cost ≤ ceiling.
2. **Determinism test:** the template path must be byte-identical for the same input. That gives you golden files and free regression testing.
3. **Coverage and specificity unit tests:** every finding type has a rule and a job; every rule has a satisfying and a non-satisfying fixture; every rendered template has ≥2 facts and ≥1 entity.
4. **Cost simulator in CI:** compute the worst-case ladder from config and assert ≤$5. Run on every pricing or model change.
5. **Chaos on the scheduler:** kill a step mid-call; assert lease release, settlement, no duplicate charge, correct requeue.
6. **Shadow mode for two weeks** before enabling templates as a live fallback; measure agreement.
7. **Small paid comparison:** re-run the three saved orders on T0 and forced-T3, blind rubric, ~45–60 minutes of human time. This is the only test that tells you whether T3 is a product you are willing to sell.

## Q5 — what is risky in this proposal

- **T3 is a genuinely lower product.** Calling it "no quality drop" is only true if quality means accuracy, specificity and actionability. It will read less like a human analyst. The dashboard needs teeth: if template share stays above 10% for a week, pause ads or stop selling, not "monitor".
- **The rule engine is a second product.** Every new finding type needs a rule, a job, a template and fixtures. Taxonomy creep is the likely long-term maintenance failure. Keep the taxonomy small and versioned, with a named owner.
- **Code owning verdicts conflicts with "the model interprets."** It is the right trade for durability, but it caps how much insight the model can add. If the founder wants genuinely novel analysis, the template tier will look thin next to T0 and the gap will be visible.
- **Mixed-tier reports can be incoherent** in voice and judgement emphasis even with a shared verdict engine. The writer smooths prose, not logic.
- **Two providers means two schema surfaces and two price tables.** Drift and prompt rot are real; contract tests and the golden set are mandatory, not optional.
- **The checker is not independent of the template author** when it checks template text. It catches unsupported claims, not weak judgement. Only human sampling catches the latter.
- **"Always deliver" can mask data-quality failure.** A report built on 60% of the answers is confident and wrong. Data sufficiency must be a separate hard gate, not folded into interpretation recovery.
- **Reserving per call instead of per ladder** recreates your original bug: a late failure with no budget left for the fallback. Reserve the full path up front.
- **Requeue plus ad-driven concurrency can blow the 2 h promise** through queue backlog alone, independent of model latency. The time budget needs to include queue wait, not just step time.
- **Automatic refunds can fire in bulk** if a stop condition has a bug. Cap the daily refund count and alert on it.