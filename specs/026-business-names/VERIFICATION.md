# Verification: Spec 026 — Business names that identify the business, and correcting a delivered report

> Result: **Pass with notes**, across every part below.
> Reviewer: independent verifier agents (Claude Code, Opus at high effort from
> PR #218 on, as the founder asked; fresh context; did not build the change)
> Date: 2026-11-08
> Spec version: `SPEC.md` revision 8, approved 2026-11-08

## Parts, PRs and verdicts

| Part | PR | Merged as | Independent verdict on the merged head | Offline gate |
| --- | --- | --- | --- | --- |
| B: matching and recording | [#216](https://github.com/yasir-mukhtar/nuave_v0.2/pull/216) | `f0300bf` | PASS+NOTES on `0ce2946` | `npm run verify` and `verify-nuave` 6 of 6 |
| B-01: four more shared hosts | [#218](https://github.com/yasir-mukhtar/nuave_v0.2/pull/218) | `b7f97fa` | PASS+NOTES on `08f33db` | `npm run verify` |
| A: the intake | [#221](https://github.com/yasir-mukhtar/nuave_v0.2/pull/221) | `bbcfbe1` | PASS+NOTES on `6dc9b13` | `npm run verify`, `verify-nuave` 6 of 6, CI's full run |
| C: corrections | [#222](https://github.com/yasir-mukhtar/nuave_v0.2/pull/222) | `06329b3` | PASS+NOTES on `74a0ca2` | `npm run verify`, `verify-nuave` 6 of 6, CI's full run |

Each PR's description lists its rounds, commands and notes. No blocking
finding remained on any merged head.

## Live evidence

- **AC-A3.** One live reading of mhdc.co.id, approved by the founder ("4.
  Ya"), returned "MHDC Group" and "Medikids" and no other business's name.
  Cost: USD 0.0037 plus 6 Firecrawl requests. The evidence is in the
  git-ignored `.local-evidence/spec026-ac-a3/`.
- **AC-C4, NV-8XAPUF's correction** (founder decision, "1–5 ya"):
  - A fresh read-only export after #222 deployed gave a dry run whose
    steps 2 to 6 were identical to the approved printout.
  - Version 2 was written on 2026-11-08 at 13:35:58 UTC, author Yasir.
  - A read-only check afterwards found version 2 stored, the first version's
    `report_json` the same length as exported (52,020 characters), the order
    still delivered and its link on. No email was sent.
  - Wrangler's logs were deleted after the export and after the write.
  - The export, dry runs and write output are in the git-ignored
    `.local-evidence/spec026-part-c/`.

## Open notes, not blocking

- A tracking tag (`?utm_source=chatgpt.com`) on a shared-host address is not
  the owner's under the exact-address rule; changing that is a founder
  decision.
- sites.google.com has no effect while `listingWebsite` drops google.*
  addresses.
- The correction script's step 3 under-reports problems an item already had
  when delivered.
