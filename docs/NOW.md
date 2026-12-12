# Nuave now

> Updated: 2026-12-11
> Stage: Stage 1 accepted; S0 decided; S2 merged (#127); S3 (Spec 016) Verified — merged, deployed and live-tested (#129, `d641701`); S4 (Spec 017) Verified — merged, deployed and live-tested (#137, #138, #139); Spec 018 merged (#151), AC-14 live run passed 2026-10-26 (NV-3WDSAY); S5 (terms, privacy, support, FAQ wording) done, approved 2026-10-25 (#159); S6 (Spec 020, clinic landing page) approved 2026-10-25 and built on PR #155, in review; then G1
> Plan: [first paying customer](./PAYING_CUSTOMER_PLAN.md); S2 merged to main 2026-10-12 as `2d2c4ec`
> History: the previous 954-line page is at `git show 29addbe:docs/NOW.md`

## Current state

- **The plan:** [`PAYING_CUSTOMER_PLAN.md`](./PAYING_CUSTOMER_PLAN.md)
  ([approved 2026-09-27](./DECISION_LOG.md#2026-09-27--approve-the-paying-customer-plan)).
  Its §1 ledger is the progress record. Which plan governs what:
  [`INDEX.md`](./INDEX.md#current-development-plan).
- **What works today:** on `v2.nuave.ai`, anyone with the link can enter a
  business website and confirm the business (free). To go further they place
  an order with an email; in live mode only addresses on the founder's private
  list (`NUAVE_ORDER_EMAIL_ALLOWLIST`) are accepted until S4. The order holds
  USD 2.00 of the USD 5 daily cap. The paid website reading, intake and ten
  questions follow; after approval the audit runs on the server, one step per
  minute, so the customer can close the tab. The saved report is reached
  through a private link emailed by Resend (PDF and JSON downloads on the
  report page). There is no payment yet. First live order (AC-21,
  2026-10-13): delivered about 10.5 minutes after approval, USD 0.1372.
- **Design (2026-10-21):** the journey follows the founder's v2 mobile
  design (Figma J01–J35) in
  [PR #144](https://github.com/yasir-mukhtar/nuave_v0.2/pull/144); gates,
  payment and the audit method are unchanged, and desktop shows the same
  phone column until its own design is ready
  ([decision](./DECISION_LOG.md#2026-10-21--adopt-the-v2-mobile-journey-design-figma-j01j35)).
  Since 2026-10-23 it uses the violet look of Figma page 11: same screens and
  words, violet accent, cool greys, clinic miniatures
  ([decision](./DECISION_LOG.md#2026-10-23--switch-the-v2-journey-to-the-violet-design-figma-page-11)).
- **Specs:** [Spec 013](../specs/013-airbnb-intake-journey/SPEC.md) (Stage 1
  intake) is **Verified with documented evidence exceptions**; J2–J7/JQ and
  PR121 merged, the latter deployed. Alfred accepted JZ under delegated founder
  authority, with Yasir's successful-result approval and the composite
  [verification](../specs/013-airbnb-intake-journey/VERIFICATION.md#final-jz-closeout).
  Canonical docs merged in [PR #122](https://github.com/yasir-mukhtar/nuave_v0.2/pull/122#issuecomment-5979454013). Also verified:
  [Spec 011](../specs/011-smart-consultant-intake/SPEC.md) (intake) and
  [Spec 012](../specs/012-evidence-first-report/SPEC.md) (report, with the
  AC-18 exception). Checkpoint: [2026-09-19 live report](./checkpoints/2026-09-19-live-direct-ten-report/CHECKPOINT.md).
- **Engineering track:** [playbook](./AGENTIC_ENGINEERING_PLAYBOOK.md)
  adopted 2026-09-26; its §B.3 guards merged through PR #91 on 2026-09-27.

## Next action

- **Clinic report, state 2026-12-10:** the
  [Spec 032 amendment of 10 December](../specs/032-clinic-report-code-owned-facts/SPEC.md)
  (approved by Yasir on 10 December,
  [decision](./DECISION_LOG.md#2026-12-10-later--spec-032-amendment-approved-the-next-clinic-test-runs-from-the-main-website))
  records AC-07 (7 December, failed on quality), the new direction
  "resep 5 Desember + pagar fakta" (8 December,
  [decision](./DECISION_LOG.md#2026-12-08--clinic-report-the-5-december-recipe-with-a-fact-fence-yasir-reads-every-report-first)),
  and the paid program-path test on saved Nirmala data (SIAP DIBACA, USD 4.73;
  Yasir: "75-80% dari standar ideal saya, tapi saya mulai berani menjual ini"),
  which he counts as his yes for AC-09 (that Nirmala report only).
  The recipe runs only as a local tool (`scripts/clinic-replay/resep-emas.ts`,
  latest on branch `laporan-pola-yasir`, PR #280, stacked on #278, #277 and
  #276, all drafts); the website's Spec 032 path has been off since 7 December.
  Next: port the gold recipe into the website engine, merge it to `main` and
  deploy it behind a switch; then AC-08 on the main website, on a clinic never
  tested, ordered by Yasir himself. The next clinic test does not run from a
  branch or the local tool. On 11 December Yasir agreed to the port's six
  proposals
  ([decision](./DECISION_LOG.md#2026-12-11--gold-recipe-port-the-test-order-no-new-e5-orders-one-retry-usd-10-cap)):
  the test is his own `/uji/klinik` order on the deployed `main`; no new E5
  orders (running ones keep their frozen texts); one automatic retry per
  call, then Lanjutkan; a hard cap of USD 10 per gold-recipe test order
  (existing `fakta` test orders keep their one USD 10 raise after
  Lanjutkan, USD 20 in total, until he decides otherwise); the full appendix
  free, as a second file; fact-check flags shown only after his verdict.
  Questions still open are in the amendment's section A11, among them a
  pending proposal that Lanjutkan never raises the gold recipe's cap without
  his separate approval. Where this differs from the Spec 032 bullet below,
  this bullet governs. Later on 11 December he decided that proposal
  ([decision](./DECISION_LOG.md#2026-12-11-later--gold-recipe-lanjutkan-stays-within-the-usd-10-cap-one-front-box-sentence-reworded)):
  for a gold-recipe test order Lanjutkan only retries within the USD 10 cap,
  and raising the cap needs his separate, explicit approval. He also
  reworded one sentence of the front box "Cara kerja audit ini".
- **Clinic report E5, keadaan 2026-12-05:** handoff brief
  [`briefs/laporan-klinik-e5-serah-terima.md`](./briefs/laporan-klinik-e5-serah-terima.md).
  PR #249 and #250 are live for test orders only; no engine order has
  delivered a report yet. The Nirmala test batch (NV-TG9QQZ, NV-924VFT) is
  being finished first, with PR #251 held; the end-to-end risk map is in
  [`experiments/laporan-konsultan/m4/40-kesimpulan.md`](../experiments/laporan-konsultan/m4/40-kesimpulan.md).
  A separate session will plan how to fix report generation for good.
- **Clinic report: Spec 032 approved** (2026-12-05,
  [decision](./DECISION_LOG.md#2026-12-05-night--spec-032-approved-clinic-report-with-code-owned-facts)).
  Code computes every count and renders the tables; the model writes the story
  with fact references that code fills in; no model checker can hold a report;
  every report goes to Yasir's release queue first. Amends Spec 031's report
  steps. Next: the free parts (fact book, assembly checks, replay, delivery test),
  then a paid test through the website with Yasir's go-ahead.
- **Clinic report: Spec 031 approved** (2026-12-04,
  [decision](./DECISION_LOG.md#2026-12-04--spec-031-approved-the-e5-recipe-through-the-website)).
  The report is made the E5 way: evidence per question, an Opus investigator
  writes the findings sheet, GLM 5.3 Flash writes the whole report with the
  `laporan-klinik` skill, an Opus editor, code checks before sending.
  Customers enter through v2.nuave.ai with safeguards. Build order M0–M5 in
  [Spec 031](../specs/031-clinic-report-e5-recipe/SPEC.md); it supersedes
  the rules-based report below.
- **Clinic report: rules in force** (2026-11-28,
  [decision](./DECISION_LOG.md#2026-11-28-evening--report-rules-consolidated-older-rules-that-no-longer-apply)).
  The clinic enters its site, area and email on the website. Code crawls the
  site, asks 18 questions 5 times each on ChatGPT and Google, and computes
  every number. An analyst model (Claude Opus 5.5 to start)
  writes the conclusions, GLM 5.3 FlashX writes the Indonesian, and Qwen 4
  Max checks each section in both directions, twice. The report goes
  straight to the customer's email; Yasir gets a copy of every report until
  he says enough. Evidence: the real-clinic test on Estetika Dental Clinic
  ([`uji-estetika/`](../experiments/report-format-baru/uji-estetika/README.md)),
  the checker tests
  ([`uji-pemeriksa-model/`](../experiments/report-format-baru/uji-pemeriksa-model/README.md))
  and the pipeline code so far
  ([`jalur/`](../experiments/report-format-baru/jalur/README.md)).
  Now (2026-11-28 night,
  [decision](./DECISION_LOG.md#2026-11-28-night--build-the-new-report-pipeline-into-the-website-first-then-the-design)):
  build it into the website next to the current flow, for test orders, with
  Opus as the analyst to start; the design pass comes after it works. That
  pass must add a picture of a Google search page marking where the AI
  Overview and the map appear
  ([decision](./DECISION_LOG.md#2026-12-01--plain-words-in-the-report-peta-google-and-pencarian), item 10).
  [Spec 029](../specs/029-clinic-report-pipeline/SPEC.md) is approved
  (2026-11-28). Test clinics in Depok: Damessa and Orange Dental (chains)
  and Nirmala Dental (one location). The first live run delivered no
  report (the analyst step); [Spec 030](../specs/030-clinic-report-bounded-analysis/SPEC.md)
  (approved 2026-11-30) replaces Spec 029's analysis steps. Now (2026-12-01):
  Spec 030 Phases 0 to 5 are built and reviewed on the branch; after the
  paid comparison Yasir chose rules-first reports with the analyst switched
  off (`ANALYST_ENABLED`). Next: Yasir's merge and deploy approval, then
  Phase 6, three new real clinics entered one at a time. Sales
  material, showing reports to owners and the paid pilot are set aside. This
  supersedes the report bullets below where they differ.
- **Report direction under review** (2026-11-14,
  [decision](./DECISION_LOG.md#2026-11-14--report-language-reference-and-writer-experiments)):
  after the first check of Spec 027 Parts A and B (merged, #229 and #230) the
  founder stopped patching the current format. Two free consultant
  experiments gave a deeper report; the language reference from them is in
  [`docs/content/report/acuan-bahasa/`](./content/report/acuan-bahasa/README.md).
  Spec 027 Part C and plan stages 4 to 6 are on hold. Next: fidelity guards
  for the writer, a single-location clinic test, then the product shape.
- **Report depth and trust** (2026-11-11,
  [decision](./DECISION_LOG.md#2026-11-11--report-depth-and-trust-plan-approved-spec-027)):
  the founder holds the release until the report is good enough.
  [Spec 027](../specs/027-report-depth-and-trust/SPEC.md) is approved: Part A
  (trusted counts), Part B (writing rules), Part C (analyst, writer,
  checker). Next: Part A, then the founder's first check on saved orders.
- **Report PDF design** (2026-11-07,
  [decision](./DECISION_LOG.md#2026-11-07--approve-the-pdf-report-design-plan-d-0-to-d-10)):
  [`REPORT_PDF_DESIGN_PLAN.md`](./REPORT_PDF_DESIGN_PLAN.md) is approved
  (D-0 to D-10) and follows the approved Report v3 page order; the
  reference is exported (`experiments/report-pdf-design/reference.pdf`, 39
  pages). Step 0 spike measured
  (`experiments/report-pdf-design/spike/`): 86 pages at the limits, 2.2 s
  through Browser Run, 851 KB. The longest saved texts fit the writer
  limits (7 reports); at real answer lengths the PDF is 76 pages, 2.4 s.
  [Spec 024](../specs/024-report-pdf-design/SPEC.md) is approved
  (2026-11-07). Next: Part 1 (PR 1, the page frame).
- **Report v3 plan, approved** (2026-11-07,
  [decision](./DECISION_LOG.md#2026-11-07--approve-the-report-v3-plan-f-1)):
  [`REPORT_V3_PLAN.md`](./REPORT_V3_PLAN.md) (revision 6.4) sets the report
  and worksheet work the founder wants done before launch (the last step of
  G1), with gates the founder judges. It is aligned with the PDF design plan
  and Spec 024 (bullet above): the new sections appear in the 16:9 PDF, and
  the web report stays frozen. Proofs of concept:
  [`experiments/report-v3-poc/`](../experiments/report-v3-poc/README.md).
  Next: Part A of [Spec 025](../specs/025-report-v3-phase-0/SPEC.md), the
  Phase 0 spec, which is approved (2026-11-08,
  [decision](./DECISION_LOG.md#2026-11-08--approve-spec-025-report-v3-phase-0)).
  Its Part A follows Spec 024 Parts 1 to 3, and Part A's blind test runs only
  with the founder's go-ahead. Its page templates are Spec 024 Part 5. F-13 is decided: the
  worksheet downloads from a button next to "Unduh PDF" (2026-11-07,
  [decision](./DECISION_LOG.md#2026-11-07--report-section-titles-approved-worksheet-download-is-a-button)).
  [Spec 026](../specs/026-business-names/SPEC.md) (business names) is
  approved (2026-11-08,
  [decision](./DECISION_LOG.md#2026-11-08--approve-spec-026-business-names)):
  Part B is merged (#216, 2026-11-08), and its shared-host list has four more
  hosts ([decision](./DECISION_LOG.md#2026-11-08--spec-026-part-b-merged-four-more-shared-hosts)).
  Part A is merged (#221), Part C is merged (#222), and NV-8XAPUF's report
  was corrected once as version 2 (2026-11-08). Spec 026 is verified.
  This bullet is as of 2026-11-08 and the one above as of 2026-11-07; the
  rest of this page is as of 2026-10-30.
- **Report writing quality** (2026-10-28,
  [decision](./DECISION_LOG.md#2026-10-28--spec-023-approved-report-writing-quality)):
  [Spec 023](../specs/023-report-writing-quality/SPEC.md) is approved. The
  test harness merged with #194. The writer change (draft PR #195) passed the
  founder's blind test on 2026-10-30 (two pairs, Sozo and NV-8XAPUF; the
  after writer won both). The review's fact-safety notes are fixed on the PR.
  Waiting on the founder: the merge decision.
- **Report v2 before G1** (2026-10-26,
  [decision](./DECISION_LOG.md#2026-10-26--report-v2-before-g1-confident-advice-no-score)):
  [Spec 021](../specs/021-report-v2/SPEC.md) reworks the report in four
  parts plus a server-made PDF. **Approved 2026-10-26** after four prototype
  rounds ([prototype](../experiments/report-v2-poc/),
  [decision](./DECISION_LOG.md#2026-10-26--approve-spec-021-server-pdf-now-re-audit-reminder-later)).
  The [build plan](../specs/021-report-v2/PLAN.md) passed independent
  review (round 3). Merged: layout (Part A,
  [#173](https://github.com/yasir-mukhtar/nuave_v0.2/pull/173)), answers
  (Part D, [#175](https://github.com/yasir-mukhtar/nuave_v0.2/pull/175)),
  PDF, competitor data (Part C,
  [#179](https://github.com/yasir-mukhtar/nuave_v0.2/pull/179)) and the new
  writer (Part B,
  [#182](https://github.com/yasir-mukhtar/nuave_v0.2/pull/182)).
- **Go live with Opus 5.5 and pages read** (2026-10-28,
  [decision](./DECISION_LOG.md#2026-10-28--go-live-opus-55-with-pages-read-for-every-live-two-source-order)):
  [#185](https://github.com/yasir-mukhtar/nuave_v0.2/pull/185) (PLAN PR 6b)
  writes every live two-source report with Claude Opus 5.5 at medium effort
  from the pages Firecrawl read, at USD 5.00 an order and USD 50 a day, and
  promises the report in 30 minutes. The founder's pre-merge steps are done
  (2026-10-28); Anthropic auto-reload and Firecrawl's monthly credits follow
  the first live orders.

  After the deploy, the first live order or two measure the time, cost,
  pages and CPU per report.

- **Step 3 reads with Firecrawl** (2026-10-28,
  [#189](https://github.com/yasir-mukhtar/nuave_v0.2/pull/189),
  [decision](./DECISION_LOG.md#2026-10-28--firecrawl-reads-the-own-site-at-the-paid-website-reading)),
  then GPT-5.6 Luna at medium effort drafts the quiz, with up to 20
  branches
  ([decision](./DECISION_LOG.md#2026-10-28--step-3-at-medium-effort-20-branches-and-an-easy-model-switch)).
  To switch the step 3 or step 7 model, read [`MODELS.md`](./MODELS.md).
- **Audit stack plan** (approved 2026-10-26,
  [decision](./DECISION_LOG.md#2026-10-26--audit-stack-plan-report-test-before-g1-reading-after),
  [plan](https://claude.ai/artifact/BJ3gmR68chCiczK8CwYFR8)): its blind
  report-writer test is Spec 021 B-07: five writers on Spec 021's new writer
  (Luna low and high, Claude Sonnet 5.5 medium and high, Claude Haiku 5.5
  medium), on three orders with ChatGPT and Google answers, with the
  delivered NV-3WDSAY report as a labelled reference. The OpenAI, Anthropic
  and Firecrawl keys are in the cloud environment (seen 2026-10-27; Anthropic as
  `NUAVE_ANTHROPIC_API_KEY`, so Claude Code does not use it). Still needed:
  two more founder-run live orders (two businesses, two cities, one at a
  time), best run after Spec 021 PR 5 (competitor data) is deployed so they
  carry everything the new writer reads. The reading test (Firecrawl) moved
  before G1 on 2026-10-27, for the report writer: does reading the
  business's own site and the pages AI cited make the report deeper
  ([decision](./DECISION_LOG.md#2026-10-27--reading-test-before-g1-the-writer-may-use-pages-read)).
  Cloudflare and Apify follow G1.

- **Question writing fixed** (2026-10-26): orders with a search city failed
  to get their ten questions; four causes fixed and a live check added
  ([decision](./DECISION_LOG.md#2026-10-26--question-writing-four-fixes-and-a-live-canary)).
  Run `npm run test:canary:questions` (needs `CHEAPERINFERENCE_API_KEY`,
  about USD 0.01) after any change to the question writer, and when orders
  fail at the question step.

- **S6 is built, in review** ([#155](https://github.com/yasir-mukhtar/nuave_v0.2/pull/155)):
  [Spec 020](../specs/020-clinic-landing-page/SPEC.md) replaces the page at
  `/` with the founder's clinic landing page (Figma 244:2). The founder
  approved the spec and its four decisions on 2026-10-25; next, the founder
  checks the PR preview on a phone and a laptop, then merges and deploys.
- **S5 is done** ([#159](https://github.com/yasir-mukhtar/nuave_v0.2/pull/159)):
  the terms, privacy, support and FAQ pages state the paid product
  (Rp249.000, the delivery promise, refunds, record lifetimes, Meta ad
  tracking only after consent). Independent review PASS; the founder
  approved the wording on 2026-10-25
  ([decisions](./DECISION_LOG.md#2026-10-24--s5-meta-consent-operator-refunds-and-record-deletion)).
- **Cleanup job live** (#161, deployed 2026-10-25): an hourly cleanup
  makes orders anonymous at the end of the lifetimes the privacy page promises
  (12 months after the report is saved, 30 days after failure or expiry), with
  a support hold for open cases. The first failed orders reach 30 days around
  12 November. From then, check one failed order older than 30 days with
  `npm run support -- show <order>`: it should print "Made anonymous".
- **Support commands (2026-10-25):** `npm run support -- email <order>
<new-email>` fixes a mistyped order email after the founder checks the
  receipt, and sends a new report link to the new address;
  `npm run support -- norefund <order> <declined|delivered|settled>` closes a
  refund case without a refund
  ([decision](./DECISION_LOG.md#2026-10-25--support-commands-fix-an-order-email-close-a-refund-case-without-a-refund)).
- **Before Meta ads go live:** the tracking change must meet the list in
  [`content/website/PRIVACY.md`](./content/website/PRIVACY.md) (cookie notice,
  consent-only server events, no Pixel on `/r` or `/uji`, value 249000).
  [Spec 019](../specs/019-cookie-notice-and-meta-pixel/SPEC.md) builds the
  browser part (notice, footer link, Pixel). The Pixel ID (890453577390181)
  is set in the production build, so it goes live with that merge; before
  merging, switch off "Automatic advanced matching" in Meta Events Manager.
  Server events (Conversions API) are the next step:
  [Spec 022](../specs/022-meta-conversions-api/SPEC.md) was approved on
  2026-10-26 (Purchase only, sent when the buyer's browser reaches the paid
  screen; privacy page to 1.4) and is built on
  [PR #170](https://github.com/yasir-mukhtar/nuave_v0.2/pull/170). Founder
  step 0 (Cloudflare's per-request log keeps visitor IP addresses, so it is
  switched off) and the Meta access token are done (2026-10-27). Its
  migration is 0015; Report v2 keeps 0014, which must be named by hand
  (`wrangler d1 migrations create` would suggest 0016) and must not touch
  the `meta_` columns.

- **Spec 018 is merged** ([#151](https://github.com/yasir-mukhtar/nuave_v0.2/pull/151)):
  questions from real Google search data, each answered by the ChatGPT app
  and Google AI Overview, one package at Rp249.000
  ([approval](./DECISION_LOG.md#2026-10-24--approve-spec-018)). S6 and G1
  follow S5. **AC-14 passed** on 2026-10-26 (founder-run, order NV-3WDSAY):
  delivered by email 12.5 minutes after approval, USD 0.177 in provider
  costs, questions approved by the founder; the report layout waits for its
  own design sessions
  ([record](../specs/018-search-grounded-chatgpt-google-audit/VERIFICATION.md#2026-10-26--ac-14-live-run-founder)).
  Improvements it found are in the plan's
  [parking lot](./PAYING_CUSTOMER_PLAN.md#6-parking-lot-after-we-have-paying-customers);
  the plan continues to G1.

- **S0 is decided** ([2026-10-05](./DECISION_LOG.md#2026-10-05--s0-private-report-delivery-and-recovery-approved)):
  one immutable private report per order, stored on the server, reached through
  a revocable private link emailed to the order email; no account, password,
  dashboard or report-history product at launch. Reviewed `a0738376`
  (PASS+NOTES), approved by Fox `d68c7478`. It is internal policy, not a
  published promise; main code and the live product are unchanged.
- **S2 is merged: [PR #127](https://github.com/yasir-mukhtar/nuave_v0.2/pull/127)**
  (2026-10-12; review PASS+NOTES, notes fixed in `8c9d6a6`). Every paid
  provider call reserves its maximum cost in D1 database `nuave-v2-spend`
  (binding `SPEND_DB`) before dispatch and settles to the actual cost. New
  paid work is refused once today's UTC total reaches
  `NUAVE_DAILY_SPEND_LIMIT_USD` (default USD 5, founder decision 2026-10-12).
  Live mode without the binding fails closed. Browser-sent spend history is
  ignored. It replaces the unmerged `feat/s2-ledger-foundation-20261004` and
  `feat/s2-spend-guard-integration-20261005` branches (PRs #123 and #125
  closed). S4 adds a per-order cost limit and founder alerts at 80%, 90% and
  100% of the cap.
- **S3 is merged and deployed: [PR #129](https://github.com/yasir-mukhtar/nuave_v0.2/pull/129)**
  (merge `d641701`, 2026-10-13). [CI run](https://github.com/yasir-mukhtar/nuave_v0.2/actions/runs/38365476032):
  `validate`, `verify-main-origin`, D1 migrations 0001–0005 and the deploy all
  passed; 14 Worker secrets written; the every-minute cron is registered;
  worker version `e7e4ee58-4e4a-49f3-a6c1-005a94806aea`. Offline criteria
  AC-01..AC-20 pass (AC-20 with a founder-accepted evidence exception).
  **AC-21 passed** (2026-10-13, founder-run, USD 2.00 approved): the live
  order was delivered by email link for USD 0.1372, within its hold
  ([record](../specs/016-order-and-saved-report/VERIFICATION.md#ac-21-live-run-2026-10-13)).
  Cron CPU time (read 2026-10-14): 12–22 ms per question step and 55 ms for
  the report, above Workers Free's 10 ms per run; Cloudflare stops Workers
  that exceed it consistently. Founder decision 2026-10-14: move to
  Workers Paid before G1 ([log](./DECISION_LOG.md#2026-10-14--bank-transfer-kept-workers-paid-before-g1)). Spec 016 is **Verified**. **Next:** S4,
  [Spec 017](../specs/017-payment-and-test-pass/SPEC.md): founder answers
  recorded ([2026-10-13](./DECISION_LOG.md#2026-10-13--s4-answers-for-spec-017-draft));
  revision 6 passed five plan review rounds (last: PASS+NOTES, notes
  applied) and was **approved by Yasir on 2026-10-14**
  ([decision](./DECISION_LOG.md#2026-10-14--approve-spec-017-s4)). **S4 is built:**
  [PR #137](https://github.com/yasir-mukhtar/nuave_v0.2/pull/137) (draft,
  not merged). Offline criteria AC-01..AC-24 pass (independent review per
  slice and on the full PR, PASS+NOTES;
  [record](../specs/017-payment-and-test-pass/VERIFICATION.md)). Founder
  answers during the build: Q11 B, Q12 A, Q13 A, Q14–Q17
  ([log](./DECISION_LOG.md#2026-10-14--s4-build-partial-chargeback-and-lost-second-payment-try)).
  Merged and deployed 2026-10-15 (#137 `15842d4`, #138 `b879afe`; migrations
  0006–0008 and four new Worker secrets applied) and 2026-10-18 (#139
  `d42032d`, website-read retry). **AC-25 passed** 2026-10-18 (founder-run,
  USD 4.00 worst case approved): paid order NV-45M3AW (QRIS, sandbox) and
  test pass NV-SQ7SPT both reached the report by email link; total USD
  0.4048. The refund-notification and DANA-refund checks could not run in
  the sandbox (no merchant balance) and move to G1. Spec 017 is
  **Verified** with that exception. Cloudflare CPU per invocation is about
  200 ms (P50) on Workers Free; Q10 (Workers Paid before G1) stands.
  **Next:** S5, then G1. **Done 2026-10-26:** the founder confirmed the
  Cloudflare account runs on **Workers Paid**
  ([log](./DECISION_LOG.md#2026-10-26--production-runs-on-workers-paid)).
  Post-spec decisions: [2026-10-13](./DECISION_LOG.md#2026-10-13--s3-decisions-after-spec-016).
- **S2 diagnostic (brief):** the last native child handoffs were complete; the
  old session identifiers are not recognized now, with no cancellation or
  billing proof. No unidentified process was killed and no Desktop state was
  edited.
- **The S0/Stage 2 pause is superseded only for this approved sequence.**
  Spec 015 stays an unapproved held draft on `docs/stage2-paid-report-spec`
  at `582f426`, not present on main. Outside users, payment, publication and
  polish remain gated as below. No spending allowance is reset.
- **Polish waits until all intended screens exist**, for one later pass.
  [Current delegation and limits](./DECISION_LOG.md#2026-10-05--s0-private-report-delivery-and-recovery-approved):
  Fox is the scoped decision/merge-deploy delegate; Pac coordinates delivery.
  Merge, closure, deletion, privacy/spending changes and live actions remain
  separate.

## Rules still in force

- **No outside users yet.** Before anyone other than the founder uses the
  live product: the server-side spending cap (S2), terms and privacy wording
  (S5), and a way to fix or refund a bad result (D3, D5) must exist. Track V
  shows existing reports; it does not share the live link.
- **Open live audit:** the site is public with no login
  ([2026-09-19](./DECISION_LOG.md#2026-09-19--new-flow-becomes-the-public-trial-journey-on-v2nuaveai-without-login)).
  The founder watches provider billing. Per-IP limits and per-session ceilings
  reduce bursts but are not a hard cap. The 2026-08-20 "interim exposure" row
  in [`DECISION_LOG.md`](./DECISION_LOG.md) requires a server-side guard
  before sharing the link beyond direct outreach.
- **Live AI calls by agents** need a named founder approval; earlier
  allowances are used up. Agent-run spend was USD 1.06241155 of a USD 5
  allowance on 2026-09-27; update this line after each approved agent run.
  The founder's own test runs (plan §5, JZ) are not counted here; the
  provider dashboards show total spend.
- **Audit stack tests allowance** (approved 2026-10-26; raised from USD 5 to
  USD 7 by the founder on 2026-10-27): agent-run live calls for the reading
  test and the report-writer test together. USD 5.77 used as of 2026-10-27,
  all with order NV-3WDSAY: eight writers on the earlier writer (USD 1.89),
  Luna high and Opus medium on Spec 021's new writer (USD 0.91), the same
  two with pages read (USD 1.31; 16 Firecrawl requests, not in USD), then
  Sonnet medium and high with the same pages (USD 1.66, including a Sonnet
  high answer cut off at 16,000 output tokens and rerun at 32,000). Opus
  medium with pages won the pairs
  ([decision](./DECISION_LOG.md#2026-10-27--reading-test-opus-55-medium-with-pages-read-wins-on-nv-3wdsay)).
  Public business pages and the founder's own test-order
  data only. The Anthropic key is not scoped to a workspace: runs need
  `NUAVE_ANTHROPIC_WORKSPACE_ID` (see `scripts/report-writer-test/README.md`).
- **JZ accounting:** parent-reported agent live spend is USD 0 for this JZ
  engagement only. This does not reset the separately dated September allowance
  usage above. Founder-run charges remain unknown; no new spending is authorized.
- **S0/S2 sequence allowance:** USD 5 total provider-call allowance, USD 0 used
  as of 2026-10-05. It does not authorize infrastructure charges or new tool
  subscriptions, and does not replace the named-approval rule above.
- **Private evidence stays out of Git:** `.local-evidence/` and `.secrets/`
  (both ignored). The old `devin/sol-smart-consultant-intake-plan` branch's
  uncommitted files are in `.local-evidence/branch-closeout-20260927/`.

## Deployment

- **Current main release:** [CI run](https://github.com/yasir-mukhtar/nuave_v0.2/actions/runs/38365476032)
  validated `d641701` (PR #129) and passed the merged-PR-origin gate, D1
  migrations and deployment; worker version `e7e4ee58-4e4a-49f3-a6c1-005a94806aea`.
- **Previous main release:** [CI run](https://github.com/yasir-mukhtar/nuave_v0.2/actions/runs/37198166636)
  validated `613f1b3` and passed the merged-PR-origin gate and deployment.
  [Closeout record](https://github.com/yasir-mukhtar/nuave_v0.2/pull/122#issuecomment-5979454013)
  reports worker version `00a8c286-d344-4a80-8954-2a0d2f2c9b4c`. This is recorded
  release evidence, not a fresh browser drive, provider call or live report.
- **Repository enforcement:** GitHub reports PRIVATE/unprotected main; protection
  APIs return HTTP 403. Mandatory review/release rules remain, but enforcement
  readiness is unresolved; no visibility, billing or settings change is approved.
- **Additional operational finding:** [PR #122 closed-preview removal failed](https://github.com/yasir-mukhtar/nuave_v0.2/pull/122#issuecomment-5979315878).
  Cause found 2026-10-30; see the closed-preview cleanup note below.
- **PR121 earlier release:** [main CI](https://github.com/yasir-mukhtar/nuave_v0.2/actions/runs/37192219597)
  validated/deployed `d7a2f50fddafae222eb62dbabaec5497010743b8`, the same tree as
  reviewed `7aa6fc9a08d141ecab03ff98e05a06408ade405d`.
  [Deployment job](https://github.com/yasir-mukhtar/nuave_v0.2/actions/runs/37192219597/job/111407548044)
  reported worker `nuave-v2` version `09c25e17-02e8-498b-bfe7-20e43f7ea0cd`.
  GitHub's deployments API was empty; the association comes from that job log.
  Parent's `https://v2.nuave.ai` HTTP smoke: Python home GET 403, then curl home and
  `/audit` HTTP 200. No browser JavaScript, business submission, provider call,
  rendered QA or fresh production report was exercised.
- **Separate operational finding:** [closed-preview cleanup failed](https://github.com/yasir-mukhtar/nuave_v0.2/actions/runs/37192219083/job/111406635060).
  This does not negate the successful main deployment. **Cause (found
  2026-10-30, fix approved by Yasir):** the cleanup job never installed the
  project, so the Cloudflare step tried to install wrangler on its own and the
  package.json wrangler override refused it. Closed-PR removals failed, and
  about 85 `nuave-pr-<number>` workers (dummy keys, synthetic mode) were left.
  The fix installs the project first. **Preview cleanup** (Actions, run by
  hand, dry run by default) removes previews whose PR is not open, keeping the
  three parked PRs' previews.
- Cloudflare **Workers** on the **Workers Paid** plan (founder-confirmed
  2026-10-26; the Workers Free limits recorded below are history, not a
  blocker), not Pages (Pages could not serve the static assets); worker `nuave-v2` serves `https://v2.nuave.ai` (noindex). Fallback:
  `https://nuave-v2.mail-yasirmukhtar.workers.dev`. `nuave.ai` is untouched.
- CI (`.github/workflows/ci.yml`): on every PR, code checks and unit tests;
  the build and the browser suites (the largest split in four) run too unless
  the PR is a draft or changes only docs, and the Meta Pixel suite only when a
  file it depends on changes. `validate` passes only when every check the PR
  needs passes. On `main`, no tests run again: `verify-main-origin` (fails a
  commit without a merged PR), then `deploy`. Each non-draft PR that changes
  code gets a `nuave-pr-<number>` preview worker with dummy keys
  ([decision](./DECISION_LOG.md#2026-10-28--ci-runs-only-what-a-pr-needs-to-fit-2000-actions-minutes)).
- **Since Spec 016 (PR #129, deployed 2026-10-13):** the deploy job also writes the
  runtime settings as **Worker secrets** (mode, emergency switch, daily cap,
  order limit, email list, Resend key and sender, provider keys). At run time a
  Worker secret wins over the build-time value, and the every-minute cron reads
  only Worker secrets. The deploy job applies D1 migrations first.
- **Emergency stop:** in the Cloudflare dashboard, worker
  `nuave-v2` → Settings → Variables and Secrets, set `NUAVE_NEW_AUDIT_ENABLED`
  to `false` (change it; do not delete it, or the build value `true` applies). This stops new orders, paid steps and the cron within a minute; an
  open audit tab shows "waiting". The next deploy from `main` sets it back to
  `true` unless `ci.yml` is changed too. Changing only the build value in
  `ci.yml` stops nothing.
- Secrets (names only): `OPENAI_API_KEY`, `CHEAPERINFERENCE_API_KEY`,
  `DATAFORSEO_LOGIN`, `DATAFORSEO_PASSWORD` (written to the Worker on every
  deploy since Spec 018),
  `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `NUAVE_ORDER_EMAIL_ALLOWLIST`,
  `RESEND_API_KEY`, `NUAVE_MAIL_FROM`. D1:
  `nuave-v2-spend` (production), `nuave-v2-preview` (PR previews).
- Deploy settings: `NUAVE_PROVIDER=openai`, `NUAVE_QUESTION_PROVIDER=openai`,
  `OPENAI_BASE_URL=https://api.openai.com/v1`,
  `OPENAI_AUDIT_MODEL=gpt-5.6-luna`, `OPENAI_AUDIT_REASONING_EFFORT=low`,
  `NUAVE_AUDIT_MODE=live`, `NUAVE_NEW_AUDIT_ENABLED=true`. The last is the
  emergency switch: off stops every audit endpoint before provider work.
- Per-IP Cloudflare rate limits are in `wrangler.jsonc`.
- **Founder to-do:** delete the unused `NUAVE_ACCESS_CODE` GitHub secret.

## Production AI setup

- Since Spec 018 (#151): reading the website and writing the report use
  OpenAI directly (`gpt-5.6-luna`, low reasoning). DataForSEO supplies the
  Google search data and both checks (the ChatGPT app's answers and Google
  AI Overview); payment start refuses new orders when its balance is below
  USD 2. AC-14 (a live order through to the report on this audit) passed
  on 2026-10-26. Question writing uses GLM 5.3 Flash through Cheaper Inference,
  given the DataForSEO search data
  ([2026-09-20](./DECISION_LOG.md#2026-09-20--audit-provider-switches-to-direct-openai-opencode-go-dropped)),
  with a 16,384-token reply limit since 2026-10-26; its live check is
  `npm run test:canary:questions`.
- Web search: OpenAI's web search only for reading the business's own
  website; the checks are real ChatGPT app answers and Google results
  fetched through DataForSEO; none for question writing or the report.
- Call limits: `AUDIT_STAGE_CALL_LIMITS` in `src/lib/audit/telemetry.ts`.
  The USD 5 per-session ceiling uses spending history sent by the browser
  (S2 replaces this). `OPENAI_AUDIT_CARRYOVER_COST_USD` adds a minimum
  already-spent amount; the deploy job does not set it.

## Deferred security work — before customer testing or public sharing

**S1 merged in [#110](https://github.com/yasir-mukhtar/nuave_v0.2/pull/110):** root patches
and the production dependency audit pass; dev-only brace findings remain disclosed.
This is not full security or customer-exposure readiness; S2 and safeguards still apply.
Dependency alerts remain unassessed by the JZ acceptance, not waived or resolved.

## Not now

- Standing task exclusions remain in [AGENTS.md](../AGENTS.md#parked-work); broad cleanup does not reactivate them.
- The plan's [parking lot](./PAYING_CUSTOMER_PLAN.md#6-parking-lot-after-we-have-paying-customers),
  including the open questions, waits until after the first paying customer.
  Report v3 left it on 2026-11-07: it is milestone R3 in Stage 3.
- Non-scope: [`END_TO_END_PLAN.md` §12](./END_TO_END_PLAN.md#12-explicit-non-scope-through-initial-launch),
  plus an agency or white-label reseller layer, advanced brand controls,
  automated recurring monitoring (a re-check the customer buys is allowed),
  any score beyond the direct count out of ten, and fabricated demand,
  results or testimonials.
