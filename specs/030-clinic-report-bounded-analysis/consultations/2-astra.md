**I’d give the customer one of two outcomes: a checked report with a defensible priority, a labelled judgement about what it means for this clinic, and three concrete jobs, or a clear explanation and a full refund.** During a recoverable outage, the customer gets a status update with a decision time. I’d use 30 minutes as the normal delivery target and two hours from payment as the proposed cutoff, including time spent waiting. The founder should approve the refund and timing policy before it becomes a customer promise.

The guarantee worth making is about **every report delivered**. Sometimes the evidence cannot support three useful jobs, or the independent checker is unavailable. No analyst or template can guarantee both delivery and quality in those cases.

## 1. How recovery should work

Start with **one compact analyst call** so the analyst can weigh findings against each other. Ask for individually identifiable findings, each tied to evidence IDs, with its judgement, limitation, and proposed action. Also ask which finding comes first and why. Save each complete finding that passes validation. A truncated response can yield usable work only if the system can identify and validate complete records unambiguously. Never reconstruct missing text by guessing.

Allow **one targeted analyst recovery call per order**. It can cover several missing findings or the ranking in one request. Use a second, independently hosted analyst when the first provider is unavailable or has produced unusable output. Give it the relevant evidence, contradictions, and missing task. A different model behind the same failing gateway offers little outage protection.

For recurring findings, allow **reviewed rules to express Nuave’s judgement directly**. Skip model rewording on that path. Every route must pass the same final acceptance test:

- The report names the most important finding and explains why it deserves priority given this clinic’s other findings.
- Each interpretation is marked `PENILAIAN` or `DUGAAN`, cites the right evidence, and retains material limitations and contrary signals.
- There are exactly three distinct jobs. Each says what to do, where to do it, how the owner can tell it is done, and which finding justifies it. Three variations of “improve the website” fail.
- Code verifies factual clauses against their specific evidence IDs. The independent checker sees the **exact final wording**, priority, jobs, and relevant counterevidence. Any material unresolved flag blocks delivery.

## 2. Failure decisions

| Failure | Automatic decision |
|---|---|
| Cut, empty, or invalid JSON | Keep independently valid records. Use the single recovery call for the missing work in a smaller shape. If nothing survived, ask the backup analyst for the minimum complete interpretation on the compact evidence. |
| Number, entity, platform, or denominator guard fails | Render the factual clause from its evidence ID. If the correction changes the meaning, invalidate the attached judgement and action too. Use targeted recovery or an eligible rule, then check the result. |
| Checker flags a judgement, priority, or job | Give targeted recovery the flag and underlying evidence if its call is still available. Otherwise try an eligible reviewed rule. Recheck the assembled report. A persistent material flag blocks delivery. |
| Analyst provider outage or rate limit | Switch to the approved backup if it has an independent route. If unavailable, use rules only where they meet the full acceptance test. Otherwise requeue with backoff and a decision deadline. |
| Timeout after dispatch, or worker restart | Resume from saved findings. Count an ambiguously billed call at its reserved maximum. Reconcile or reuse its result where possible. A restart never grants another paid attempt. |
| Independent checker outage | Resume checking the saved final report after backoff, or use a previously evaluated independent backup checker. Analyst approval and earlier checks of different wording cannot release it. |
| Money or time nearly exhausted | Skip optional polishing. Use already validated findings and eligible rules only if enough money **and time** remain to assemble, independently check, and deliver. Otherwise stop. |
| Insufficient evidence, unresolved contradiction that changes the priority, or fewer than three defensible jobs | Stop and refund if no permitted route can resolve the gap. Reserve human review for a rare, specific ambiguity a reviewer can settle from existing evidence before cutoff. |
| Outage persists to cutoff | Close the order, explain the failure, and initiate the approved refund once. Prevent a late worker from also delivering or refunding again. |

Enforce the **$5 ceiling across the whole order**, including collection, failed calls, backup calls, checking, and outstanding reservations. Before dispatch, require *settled spend + outstanding exposure + proposed call maximum + maximum remaining cost to finish that branch ≤ $5*. Apply the analogous time test using queue delay, cron turns, and call deadlines. Requeueing preserves the original clock and ledger. Under $3 is the operating target to measure. The hard cap comes from the most expensive permitted path, even if every cache misses.

## 3. Keep rules specific and visible

Take the proposed “clinic below 20%, competitor above 50%” rule. **I would use it to nominate a finding, not automatically rank it first or prescribe a website edit.** Require the same platform and unnamed-question cohort, confirmed entity matches, adequate coverage across distinct relevant questions, and a signal that survives removing the most influential question. Five repeats of one question should not determine the clinic’s top job. Keep missing Google AI Overviews separate from Overviews that appeared and omitted the clinic.

An eligible judgement might be “For the service questions tested, we judge this competitor’s more frequent appearance worth investigating first.” A job to amend a particular service page needs **additional evidence** identifying that page and the specific omission. If that evidence is absent, the rule cannot prescribe the edit. Cache the reviewed rule and wording by version. Reuse a completed clinic-specific interpretation only when its evidence, counterevidence, scope, and rule version all match.

Start with a weekly query over order records. Log route **per finding**, rule version, trigger and exclusion reasons, flags and resolutions, final decision, spend, exposure, and elapsed time. Show the share of reports whose **top priority** came from a rule, plus the share entirely rule-written. Show refunds, late orders, and human holds over **all paid orders** so refunding difficult cases cannot make the review rate look healthy. Aim well below 2% human intervention and track refunds separately.

Blind-read one randomly selected delivery and one fallback-heavy delivery each week when available. Review the first uses of a new rule after delivery as well. If a rule repeatedly produces the wrong priority, disable it. If fallback use jumps, investigate the triggering failure even when the reports pass.

## 4. Cheapest test before shipping

1. **Replay the three saved orders offline.** First have a reviewer record the best-supported priority, acceptable alternative priorities, material caveats, and defensible jobs from each clinic’s evidence. Then force the rule-only path on all three. A justified refusal is a correct safety outcome and a gap in delivery coverage. Record both.
2. **Inject failures with fake providers and a fake clock.** Exercise every table row, including combined cases such as a billed analyst timeout followed by checker outage. Include threshold-edge cases, wrong entities, repeated questions, contradictory pages, and concurrent workers near cutoff. Require zero unchecked deliveries, zero duplicate terminal actions, exposure ≤ $5, and a terminal decision by cutoff. Measure normal completion against 30 minutes.
3. **With separate approval, buy six compact analyst calls** on saved evidence, one per clinic per candidate, with a fixed experiment ceiling that also covers checking. Blind-compare incumbent, backup, and rule outputs against the reviewer’s notes. Score the chosen priority, clinic-specific meaning, caveats, and whether the owner can actually execute each job. Record cost per **accepted report** and elapsed time. Three clinics can expose a bad route. They cannot establish a sub-2% review rate or production outage performance.

## 5. Biggest risk

**A report can be entirely factual and still tell the owner to do the wrong thing first.** A checker focused on sentence accuracy can miss that, especially if it receives the same compact evidence that omitted the strongest contrary signal. A backup analyst can repeat the mistake. Rules can make it repeatable across every clinic. That is why I would spend the first review effort on **priority and action quality against the original evidence**, and measure how often rules determine the top recommendation.

The next smallest action is to run the rule-only exercise on the three saved orders **before building provider failover**. It answers the founder’s central question at zero provider cost: when the analyst contributes nothing, which clinics could still receive a report worth paying for, and exactly where would Nuave owe a refund? This is a proposed design. No replay or paid comparison was run, and no files were changed.