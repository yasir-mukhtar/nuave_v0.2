# Review of the first Spec 030 draft by Fable 5.2 (2026-11-29)

Read-only review of the draft committed as `3fe3480`. Its changes are applied in
the revised spec. Summary of the findings:

1. **USD 5 cap not guaranteed.** The hold counts every call row whatever its
   status (`CALL_SUM`), so settling a timed-out call at its bound frees nothing;
   only smaller bounds or fewer calls help. The checker makes about 30 calls per
   pass at a flat USD 0.15 bound (about USD 4.50) with a 32,000-token output
   limit. Parallel reservations and a refused reservation mid-step were not
   covered. → R-14 call table, R-16 resized bounds and K timeouts.
2. **No facts-only report depends on a missing gate.** AC-01 had no pass rule.
   → AC-01 is Yasir's gate ("would I send this to a paying clinic?").
3. **Never unchecked: two holes.** Spec 029's `unchecked` state, and an
   undefined order between writer fallback and the final check. → R-12, R-12a.
4. **Rare stop unlikely as written.** Spec 029's analyst "decide" step absorbed
   checker over-flagging; dropping it made any "material flag" a stop, with
   "material" undefined. → R-12a.
5. **Time not met.** A long clinic step runs alone per scheduler run; data takes
   about 45 steps per order; `deadline_at` is 24 h and the ledger refuses calls
   after it. → R-15 (deadline 120 min, switch at 90), several orders at once
   left to the "siap ramai" spec.
6. **Builder traps:** "reserved" vs "computed" budget; R-03's subject check not
   code-checkable; R-11 mixing code checks and judgement; models hardcoded in
   `providers.ts`; `MAX_CLINIC_STEP_ERRORS` vs waiting; templates with literal
   digits; unclear AC-04; fixture export too late for the 30-day purge.
7. **Over-built for a raw MVP:** weekly summary, second checker provider,
   influential-question test, dropped-excerpt log, a large failure matrix, and a
   backup analyst before it is needed. Must not cut: facts by code, slots,
   salvage, the worst-case test, ledger bounds, attempts before sending, usage
   records, no same-shape retry, the final check, the replay, route per finding.
8. **Unnamed risks:** checker false positives, generic rules, analyst anchoring
   on rule text, the shared Cheaper Inference route, checker independence,
   thinking limits needed before Phase 5, AC-06 without a decision rule.
9. **Build order:** export fixtures in Phase 0; a paid probe (about USD 1.50)
   after Phase 1; measure the checker's false-flag rate in Phase 2.

Top five changes it proposed (all applied): the call table and worst-case
wording (R-14); flag handling (R-12a); time limits (R-15); AC-01 as a gate with
no digits in templates; timed-out calls keep their bound with a K limit (R-16)
and rule text hidden from the analyst (R-04).
