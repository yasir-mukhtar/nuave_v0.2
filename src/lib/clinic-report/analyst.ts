/**
 * Spec 030 R-08, R-09: the analyst's one compact call and the code checks
 * on its answer. The analyst reads the evidence pack and returns findings,
 * the top priority, three jobs, what not to do yet and attachments, each a
 * unit that stands on its own. Numbers appear only as slots (`slots.ts`).
 */
import type { EvidencePack } from "./evidence";
import type { Fact } from "./facts";
import { checkSlots, type Excerpt } from "./slots";

export type Strength = "PASTI" | "PENILAIAN" | "DUGAAN";

export type FindingUnit = {
  id: string;
  title: string;
  rank: number;
  strength: Strength;
  evidence: string[];
  meaning: string;
  limits: string[];
  contrary: string[];
};
export type PriorityUnit = { finding: string; why: string; evidence: string[] };
export type JobUnit = {
  title: string;
  what: string;
  where: string;
  done_when: string;
  findings: string[];
  evidence: string[];
};
export type NoteUnit = { text: string; evidence: string[] };
export type AttachmentUnit = {
  title: string;
  text: string;
  evidence: string[];
};

export type AnalystAnswer = {
  findings: FindingUnit[];
  priority: PriorityUnit | null;
  jobs: JobUnit[];
  not_now: NoteUnit[];
  attachments: AttachmentUnit[];
};

export type Rejected = { unit: string; problems: string[] };

export const ANALYST_SYSTEM = `You are the analyst of a paid report (Rp249.000) for the owner of a dental clinic in Indonesia, about how ChatGPT and Google's AI Overview present the clinic. Code has already counted everything and written every factual sentence. Your job is judgement: which findings matter most for this clinic, what they mean for it, the single top priority and why, three concrete jobs, what not to do yet, and up to three ready-to-use attachments.

The user message holds the evidence pack: the fact catalog (facts F01, F02, ... each with its sentence), the questions, the findings our rules nominated (N1, N2, ... with what each is about, its strength and its evidence), and short excerpts (E01, E02, ...) from ChatGPT answers, Google AI Overviews, the clinic's site and its Google profile, chosen by the rules listed in the pack. To adopt a nominated finding, use its id (N2) as the finding's id; a finding of your own gets an id T1, T2, ... and must rest on evidence ids. You may rank, merge or drop nominations; say why in the meaning when you drop the top one.

Rules (they are not negotiable):
1. NEVER write a digit. Every number goes through a slot: {F12} gives the fact's count as code writes it ("26 dari 70 jawaban"), {F12.n} only its first number, {F12.of} only its second. To quote a number, price, time or phrase from an excerpt, write {E07:"exact text"}, copying the text exactly as it appears in that excerpt (e.g. {E07:"Rp5,5 juta"} or {E12:"09.00-21.00"}). A digit outside a slot makes the unit invalid. Spell small counts in words only when they are not data (e.g. "tiga tugas").
2. Every unit lists in "evidence" every F and E id it uses or rests on. Use only ids that exist in the pack.
3. Name the source exactly: "ChatGPT", "ringkasan AI Google", "peta Google", "hasil biasa Google", "website Anda", "profil bisnis di Google" (the Google Business Profile; first mention "profil bisnis klinik Anda di Google", later "profil bisnis" is enough). Never "AI" or "Google" alone for a result that holds for one source only. Never mix questions that name the clinic with questions that do not.
4. Strength: PASTI only restates what the facts and excerpts show. PENILAIAN is our judgement and its text starts with "Menurut penilaian kami". DUGAAN is possible, written with doubt ("Mungkin", "kemungkinan") and says what weakens it. No causes stated as fact, no predictions, no promises, nothing about what patients think.
5. When the evidence is doubtful or contradictory, say so and keep the contrary evidence in "contrary"; do not force a conclusion.
6. Jobs: exactly three, distinct, most useful first. Each says what to do, where (which page, profile or listing), how the owner can tell it is done, and which findings justify it. The report prints a job as one paragraph, "<what> Lokasinya di <where>. Dianggap selesai kalau <done_when>.", so "where" is only the place (a noun phrase) and "done_when" only the condition. A job that names a page or a fix must rest on evidence that shows that page or problem.
7. Indonesian: plain and natural, for a reader who has never heard any of the terms; insurance partners are "rekanan"; no colon in a paragraph; "Anda" for the owner and "kami" for Nuave. No colon inside a sentence. No long dash. Use the industry term when one exists (schema markup, JavaScript) and explain a term an owner may not know (ringkasan AI Google, peta Google, schema markup, JavaScript) in one short sentence the first time. When you explain ringkasan AI Google, say it does not appear on every search.
8. Keep it short: at most 7 findings; each "meaning" at most 3 sentences; each job field at most 2 sentences.

Answer with one JSON object only, no other text, in this shape:
{"findings":[{"id":"T1","title":"...","rank":1,"strength":"PENILAIAN","evidence":["F03","E07"],"meaning":"...","limits":["..."],"contrary":["F51"]}],
 "priority":{"finding":"T1","why":"...","evidence":["F03"]},
 "jobs":[{"title":"...","what":"...","where":"...","done_when":"...","findings":["T1"],"evidence":["E07"]}],
 "not_now":[{"text":"...","evidence":["F25"]}],
 "attachments":[{"title":"...","text":"...","evidence":["E07"]}]}`;

export function analystUser(pack: EvidencePack): string {
  return JSON.stringify(pack);
}

/** JSON from an answer, or the complete objects that survive a cut. */
function parseLoose(text: string): Record<string, unknown> | null {
  const body = text.replace(/^```(?:json)?\s*|\s*```\s*$/g, "").trim();
  try {
    return JSON.parse(body) as Record<string, unknown>;
  } catch {
    return salvage(body);
  }
}

/** For a cut answer: every complete object of each top-level array. */
function salvage(text: string): Record<string, unknown> | null {
  const out: Record<string, unknown[]> = {};
  for (const key of ["findings", "jobs", "not_now", "attachments"]) {
    const at = text.indexOf(`"${key}"`);
    if (at < 0) continue;
    const start = text.indexOf("[", at);
    if (start < 0) continue;
    const items: unknown[] = [];
    let depth = 0;
    let from = -1;
    let inString = false;
    for (let i = start + 1; i < text.length; i++) {
      const ch = text[i];
      if (inString) {
        if (ch === "\\") i++;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') inString = true;
      else if (ch === "{") {
        if (depth === 0) from = i;
        depth++;
      } else if (ch === "}") {
        depth--;
        if (depth === 0 && from >= 0) {
          try {
            items.push(JSON.parse(text.slice(from, i + 1)));
          } catch {
            /* skip */
          }
        }
      } else if (ch === "]" && depth === 0) break;
    }
    out[key] = items;
  }
  const p = text.match(/"priority"\s*:\s*(\{[^{}]*\})/);
  const rec: Record<string, unknown> = { ...out };
  if (p) {
    try {
      rec.priority = JSON.parse(p[1]);
    } catch {
      /* skip */
    }
  }
  return Object.keys(rec).length ? rec : null;
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const ids = (v: unknown) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

/** R-09: every complete unit that passes the code checks is kept. */
export function readAnalystAnswer(
  text: string,
  input: {
    facts: Fact[];
    excerpts: Excerpt[];
    /** Finding ids already kept from an earlier answer: a re-ask's priority
     * and jobs may rest on them (Spec 030 R-10.1). */
    known?: readonly string[];
  },
): { answer: AnalystAnswer; rejected: Rejected[]; parsed: boolean } {
  const facts = new Map(input.facts.map((f) => [f.id, f]));
  const excerpts = new Map(input.excerpts.map((e) => [e.id, e]));
  const rejected: Rejected[] = [];
  const answer: AnalystAnswer = {
    findings: [],
    priority: null,
    jobs: [],
    not_now: [],
    attachments: [],
  };
  const raw = parseLoose(text);
  if (!raw)
    return {
      answer,
      rejected: [{ unit: "answer", problems: ["not JSON"] }],
      parsed: false,
    };

  const slotsOk = (unit: string, texts: string[], declared: string[]) => {
    const problems: string[] = [];
    for (const t of texts) {
      const c = checkSlots(t, { facts, excerpts, declared });
      if (!c.ok) problems.push(...c.problems);
    }
    for (const id of declared)
      if (!facts.has(id) && !excerpts.has(id))
        problems.push(`unknown evidence ${id}`);
    if (problems.length)
      rejected.push({ unit, problems: [...new Set(problems)] });
    return problems.length === 0;
  };

  for (const f of (raw.findings as unknown[]) ?? []) {
    const r = f as Record<string, unknown>;
    const unit: FindingUnit = {
      id: str(r.id),
      title: str(r.title),
      rank: typeof r.rank === "number" ? r.rank : 99,
      strength: str(r.strength) as Strength,
      evidence: ids(r.evidence),
      meaning: str(r.meaning),
      limits: ids(r.limits),
      contrary: ids(r.contrary),
    };
    const name = `finding ${unit.id || "?"}`;
    const problems: string[] = [];
    if (!unit.id || !unit.title || !unit.meaning) problems.push("incomplete");
    if (!["PASTI", "PENILAIAN", "DUGAAN"].includes(unit.strength))
      problems.push("no strength");
    if (unit.strength === "PENILAIAN" && !/penilaian kami/i.test(unit.meaning))
      problems.push("judgement not marked");
    if (
      unit.strength === "DUGAAN" &&
      !/mungkin|kemungkinan|dugaan/i.test(unit.meaning)
    )
      problems.push("doubt not marked");
    if (!unit.evidence.length) problems.push("no evidence");
    if (problems.length) {
      rejected.push({ unit: name, problems });
      continue;
    }
    if (
      slotsOk(
        name,
        [unit.title, unit.meaning, ...unit.limits],
        [...unit.evidence, ...unit.contrary],
      )
    )
      answer.findings.push(unit);
  }
  const kept = new Set([
    ...answer.findings.map((f) => f.id),
    ...(input.known ?? []),
  ]);

  const p = raw.priority as Record<string, unknown> | undefined;
  if (p) {
    const unit: PriorityUnit = {
      finding: str(p.finding),
      why: str(p.why),
      evidence: ids(p.evidence),
    };
    if (!kept.has(unit.finding) || !unit.why)
      rejected.push({
        unit: "priority",
        problems: ["no kept finding or no reason"],
      });
    else if (slotsOk("priority", [unit.why], unit.evidence))
      answer.priority = unit;
  }

  for (const [i, j] of ((raw.jobs as unknown[]) ?? []).entries()) {
    const r = j as Record<string, unknown>;
    const unit: JobUnit = {
      title: str(r.title),
      what: str(r.what),
      where: str(r.where),
      done_when: str(r.done_when),
      findings: ids(r.findings),
      evidence: ids(r.evidence),
    };
    const name = `job ${i + 1}`;
    if (!unit.title || !unit.what || !unit.where || !unit.done_when) {
      rejected.push({ unit: name, problems: ["incomplete"] });
      continue;
    }
    if (!unit.findings.some((f) => kept.has(f))) {
      rejected.push({ unit: name, problems: ["rests on no kept finding"] });
      continue;
    }
    if (
      slotsOk(
        name,
        [unit.title, unit.what, unit.where, unit.done_when],
        unit.evidence,
      )
    )
      answer.jobs.push(unit);
  }
  for (const key of ["not_now", "attachments"] as const) {
    for (const [i, n] of ((raw[key] as unknown[]) ?? []).entries()) {
      const r = n as Record<string, unknown>;
      const texts = [
        str(r.text),
        ...(key === "attachments" ? [str(r.title)] : []),
      ];
      if (!str(r.text)) continue;
      if (slotsOk(`${key} ${i + 1}`, texts, ids(r.evidence))) {
        if (key === "not_now")
          answer.not_now.push({ text: str(r.text), evidence: ids(r.evidence) });
        else
          answer.attachments.push({
            title: str(r.title),
            text: str(r.text),
            evidence: ids(r.evidence),
          });
      }
    }
  }
  const titles = new Set(answer.jobs.map((j) => j.title.toLowerCase()));
  if (titles.size < answer.jobs.length)
    rejected.push({ unit: "jobs", problems: ["jobs not distinct"] });
  return { answer, rejected, parsed: true };
}
