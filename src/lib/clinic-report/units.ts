/**
 * Spec 030 R-09 to R-11: the report's units after the analyst. The analyst's
 * valid units are kept (salvaged when its answer was cut); a targeted re-ask
 * fills what is missing; the reviewed rule interpretation fills the rest,
 * only for rules that passed Yasir's gate (AC-01). Every unit carries the
 * route it took (R-20). Then the code half of the acceptance test (R-11a).
 */
import type {
  AnalystAnswer,
  AttachmentUnit,
  FindingUnit,
  JobUnit,
  NoteUnit,
  PriorityUnit,
} from "./analyst";
import type { PackNomination } from "./evidence";
import { ruleAnswer, type Nomination } from "./rules";

export type Route = "analyst" | "salvaged" | "reask" | "backup" | "rule";

export type RoutedFinding = FindingUnit & { route: Route; rule?: string };
export type RoutedJob = JobUnit & { route: Route; rule?: string };
export type RoutedPriority = PriorityUnit & { route: Route };

export type Units = {
  findings: RoutedFinding[];
  priority: RoutedPriority | null;
  jobs: RoutedJob[];
  not_now: NoteUnit[];
  attachments: AttachmentUnit[];
};

export const JOBS = 3;

/**
 * The switch for the analyst (Yasir, 2026-12-01, option A after AC-06):
 * off, every report is built from the rules that passed AC-01, then the
 * writer and the checker; no analyst call is made. Set to true to go back
 * to that decision point: the analyst, the re-ask and the rule fill run as
 * built (Spec 030 R-08 to R-10). Tests may set it per order.
 */
export const ANALYST_ENABLED = false;

/** AC-01: the rules whose reviewed interpretation may stand in for the
 * analyst. Yasir passed the gate for every rule on 2026-12-01 ("would you
 * send the rules-only version to a paying clinic?": yes). A new or changed
 * rule is reviewed the same way before it is added here (R-06). */
export const AC01_PASSED: ReadonlySet<string> = new Set<string>([
  "peta-absen",
  "chatgpt-jarang",
  "jam-berbeda",
  "ai-kelompok-absen",
  "harga-tanpa-halaman",
  "profil-tidak-terbaca",
  "data-terstruktur",
  "teks-javascript",
  "logo-tanpa-teks",
  "chatgpt-sering",
]);

/** The nominations as the pack shows them: N1, N2, ... by weight. */
export const nominationId = (i: number) => `N${i + 1}`;

/** The nominations as the analyst sees them (R-04): no wording, no jobs. */
export function packNominations(
  nominations: Nomination[],
  about: (rule: string) => string,
): PackNomination[] {
  return nominations.map((n, i) => ({
    id: nominationId(i),
    about: about(n.rule),
    direction: n.direction,
    strength: n.strength,
    evidence: Object.values(n.slots),
  }));
}

/** The rule interpretation with the pack's ids (N1, ...) instead of R1. */
export function ruleUnits(
  nominations: Nomination[],
  base: { klinik: string; area: string },
): AnalystAnswer {
  const a = ruleAnswer(nominations, base);
  const id = (r: string) => `N${r.slice(1)}`;
  return {
    findings: a.findings.map((f) => ({ ...f, id: id(f.id) })),
    priority: a.priority
      ? { ...a.priority, finding: id(a.priority.finding) }
      : null,
    jobs: a.jobs.map((j) => ({ ...j, findings: j.findings.map(id) })),
    not_now: [],
    attachments: [],
  };
}

/** What the units still lack. */
export function missing(u: Pick<Units, "findings" | "priority" | "jobs">): {
  findings: boolean;
  priority: boolean;
  jobs: number;
} {
  return {
    findings: u.findings.length === 0,
    priority: !u.priority,
    jobs: Math.max(0, JOBS - u.jobs.length),
  };
}

const sameTitle = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/** Adds `extra` units where `units` lacks them, with the given route. A
 * finding with an id already kept is not added twice; jobs are added while
 * fewer than three, each distinct by title and by the finding it rests on;
 * the priority only when none is kept and its finding is kept. */
export function fill(units: Units, extra: AnalystAnswer, route: Route): Units {
  const out: Units = {
    ...units,
    findings: [...units.findings],
    jobs: [...units.jobs],
    not_now: [...units.not_now],
    attachments: [...units.attachments],
  };
  const ruleOf = (id: string) => (route === "rule" ? id : undefined);
  const has = (id: string) => out.findings.some((f) => f.id === id);
  // A job may bring the finding it rests on.
  const bring = (id: string) => {
    if (has(id)) return true;
    const f = extra.findings.find((x) => x.id === id);
    if (!f) return false;
    out.findings.push({ ...f, route, rule: ruleOf(f.id) });
    return true;
  };
  if (!out.findings.length)
    for (const f of extra.findings)
      if (!has(f.id)) out.findings.push({ ...f, route, rule: ruleOf(f.id) });
  if (!out.priority && extra.priority && bring(extra.priority.finding))
    out.priority = { ...extra.priority, route };
  for (const j of extra.jobs) {
    if (out.jobs.length >= JOBS) break;
    if (out.jobs.some((x) => sameTitle(x.title, j.title))) continue;
    // A rule job whose finding already has a job is the same work twice.
    if (
      route === "rule" &&
      out.jobs.some((x) => x.findings.some((f) => j.findings.includes(f)))
    )
      continue;
    if (!j.findings.some(bring)) continue;
    out.jobs.push({ ...j, route, rule: ruleOf(j.findings[0]) });
  }
  if (!out.not_now.length) out.not_now.push(...extra.not_now);
  if (!out.attachments.length) out.attachments.push(...extra.attachments);
  return out;
}

/** The analyst's answer as units: "salvaged" when its answer was cut. */
export function fromAnalyst(answer: AnalystAnswer, cut: boolean): Units {
  return fill(
    { findings: [], priority: null, jobs: [], not_now: [], attachments: [] },
    answer,
    cut ? "salvaged" : "analyst",
  );
}

/** The rule fill, limited to the rules that passed AC-01. */
export function fillFromRules(
  units: Units,
  nominations: Nomination[],
  passed: ReadonlySet<string>,
  base: { klinik: string; area: string },
): Units {
  const all = ruleUnits(nominations, base);
  const allowed = new Set(
    nominations
      .map((n, i) => (passed.has(n.rule) ? nominationId(i) : null))
      .filter((x): x is string => !!x),
  );
  const rule = (id: string) => nominations[Number(id.slice(1)) - 1]?.rule;
  const keep: AnalystAnswer = {
    findings: all.findings.filter((f) => allowed.has(f.id)),
    priority:
      all.priority && allowed.has(all.priority.finding) ? all.priority : null,
    jobs: all.jobs.filter((j) => j.findings.every((f) => allowed.has(f))),
    not_now: [],
    attachments: [],
  };
  const filled = fill(units, keep, "rule");
  // The rule id, not the nomination id, is what the record needs (R-20).
  return {
    ...filled,
    findings: filled.findings.map((f) =>
      f.route === "rule" ? { ...f, rule: rule(f.id) } : f,
    ),
    jobs: filled.jobs.map((j) =>
      j.route === "rule" ? { ...j, rule: rule(j.findings[0]) } : j,
    ),
  };
}

/** R-11a: the code half of the acceptance test. Empty when it passes. */
export function acceptanceProblems(u: Units): string[] {
  const p: string[] = [];
  const ids = new Set(u.findings.map((f) => f.id));
  if (!u.priority) p.push("no top finding");
  else if (!ids.has(u.priority.finding))
    p.push("the top finding is not among the findings");
  for (const f of u.findings) {
    if (!f.evidence.length) p.push(`finding ${f.id} cites no evidence`);
    if (f.strength === "PENILAIAN" && !/penilaian kami/i.test(f.meaning))
      p.push(`finding ${f.id} is a judgement without its marker`);
    if (
      f.strength === "DUGAAN" &&
      !/mungkin|kemungkinan|dugaan/i.test(f.meaning)
    )
      p.push(`finding ${f.id} is a guess without its marker`);
  }
  if (u.jobs.length !== JOBS) p.push(`${u.jobs.length} jobs, not ${JOBS}`);
  const titles = new Set(u.jobs.map((j) => j.title.trim().toLowerCase()));
  if (titles.size !== u.jobs.length) p.push("jobs are not distinct");
  for (const [i, j] of u.jobs.entries()) {
    if (!j.what.trim() || !j.where.trim() || !j.done_when.trim())
      p.push(`job ${i + 1} is incomplete`);
    if (!j.findings.some((f) => ids.has(f)))
      p.push(`job ${i + 1} rests on no finding`);
  }
  return p;
}
