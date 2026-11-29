/**
 * Spec 029 Part B: the report steps of a new-pipeline order, one piece of
 * work per scheduler step, read from and saved to `clinic_records` like the
 * data steps.
 *
 * 1. plan: the analyst writes the claim list (one call), then a plain text
 *    per section (a second call); code checks every number and every
 *    counted "X dari Y" (one rewrite each, then offending sentences drop).
 * 2. plan check: Qwen checks the analyst's texts against the claims (R-13:
 *    the conclusions are checked too); the analyst revises what was flagged.
 * 3. draft: FlashX restyles every section; a section whose numbers do not
 *    match its sources keeps the analyst's text.
 * 4. check: Qwen checks every section, twice, merged. A section the checker
 *    could not read twice counts as flagged.
 * 5. fixes (R-14): the analyst decides which alarms are right; FlashX
 *    rewrites; Qwen checks once more; a section still flagged prints the
 *    analyst's text. A flagged title becomes a neutral one made by code; a
 *    flagged limit is dropped.
 * 6. the report is assembled and saved.
 */
import type { SpendDb } from "../spending/spend-ledger";
import {
  checkSection,
  CHECK_RUNS,
  flaggedUnits,
  splitUnits,
  type Finding,
  type SectionCheck,
} from "./checker";
import type {
  ChatgptRaw,
  CountedFacts,
  GoogleRaw,
  ReportQuestion,
} from "./count";
import type { ClinicIntake } from "./intake";
import { WRITER_MODEL, type ClinicProviders } from "./providers";
import { jsonFromAnswer } from "./questions";
import { getRecord, listRecords, putRecord, recordItems } from "./records";
import {
  assemble,
  cleanWriterText,
  docSections,
  normalizeModelText,
  WRITER_SYSTEM,
  writerNumberProblems,
  writerPrompt,
  type DocSection,
} from "./report-doc";
import {
  allowedNumbers,
  claimsForChecker,
  countedPairs,
  DEFAULT_HEADINGS,
  numberProblems,
  numbersIn,
  pairProblems,
  planInput,
  planPrompt,
  readPlanPart,
  ReportPlan,
  type PlanPart,
  type SectionKey,
} from "./report-plan";
import {
  readProfile,
  reportTables,
  tablesForChecker,
  type ReportTable,
} from "./report-tables";
import type { SiteFacts } from "./site-facts";

/** Sections checked per scheduler step (two Qwen runs each). */
export const SECTIONS_PER_CHECK_STEP = 6;
const WRITER_CONCURRENCY = 8;
const MAX_PLAN_TRIES = 2;
/** A section whose checker answers could not be read this many times is
 * treated as flagged. */
const MAX_UNREADABLE = 2;
// The analyst's thinking counts against the same limit as its answer. In the
// first live orders (2026-11-29) 12,000 was spent on thinking alone, so the
// limits leave room for both; at about 120 tokens a second the largest still
// fits inside one step.
const PLAN_MAX_TOKENS: Record<PlanPart, number> = {
  claims: 24_000,
  texts: 24_000,
};
/** The analyst's revision and decision calls: thinking plus a short JSON. */
const ANALYST_FIX_MAX_TOKENS = 20_000;

export type ReportStepDeps = {
  db: SpendDb;
  now: () => Date;
  providers: ClinicProviders;
};

export type ReportStepResult =
  | { kind: "progress"; did: string }
  | { kind: "report_done" }
  | { kind: "failed"; code: string };

export type SavedReport = {
  title: string;
  markdown: string;
  /** Sections printed as the analyst wrote them, and why. */
  fallback: Array<{ key: string; why: string }>;
};

/** The compact page list saved with the site facts (pipeline.ts). */
export type SitePageSummary = { url: string; title: string; text: string };

type Counted = { pairs: Set<string>; totals: Set<string> };

type Inputs = {
  questions: ReportQuestion[];
  facts: CountedFacts;
  tables: ReportTable[];
  tableMap: Map<string, ReportTable>;
  opening: string;
  neutralTitle: string;
  data: Record<string, unknown>;
  allowed: Set<string>;
  counted: Counted;
};

/** "28 November 2026", in Jakarta time. */
export function indonesianDate(at: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(at);
}

async function loadInputs(
  db: SpendDb,
  orderId: string,
  intake: ClinicIntake,
  startedAt: Date,
): Promise<Inputs | null> {
  const questions = (
    await getRecord<{ questions: ReportQuestion[] }>(db, orderId, "questions")
  )?.questions;
  const counts = await getRecord<{ facts: CountedFacts }>(
    db,
    orderId,
    "counts",
  );
  const brands = await getRecord<{
    own: string;
    brands: Array<{ brand: string; pattern: string }>;
  }>(db, orderId, "brands");
  const site = await getRecord<SiteFacts>(db, orderId, "site-facts");
  if (!questions || !counts || !brands || !site) return null;
  const searchVolume = await getRecord<
    Array<{ keyword: string; volume: number | null }> | { error: string }
  >(db, orderId, "search-volume");
  const profiles =
    (await getRecord<
      Array<{
        name: string;
        own: boolean;
        profile: Record<string, unknown> | null;
      }>
    >(db, orderId, "profiles")) ?? [];
  const logos = await getRecord(db, orderId, "logos");
  // Only the compact page list: the pages' HTML is never read again here.
  const pages =
    (await getRecord<SitePageSummary[]>(db, orderId, "site-pages")) ?? [];
  const asks = async <T>(source: string) =>
    (await listRecords<{ result: T | null }>(db, orderId, `ask-${source}`)).map(
      (r) => {
        const [code, repeat] = r.item.split("-");
        return { code, repeat: Number(repeat), result: r.body.result };
      },
    );
  const date = indonesianDate(startedAt);
  // The clinic's row in the tables is found by the analyst's brand name.
  const ownBrand =
    brands.brands.find((b) => b.pattern === brands.own)?.brand ?? intake.name;
  const volumeRows = Array.isArray(searchVolume) ? searchVolume : [];
  const tables = reportTables({
    clinic: intake.name,
    ownBrand,
    facts: counts.facts,
    questions,
    searchVolume: volumeRows,
    profiles: profiles.map((p) => readProfile(p.name, p.own, p.profile)),
  });
  const opening = `Diperiksa ${date} · ${questions.length} pertanyaan · ${counts.facts.chatgpt.answers} jawaban ChatGPT dan ${counts.facts.google.pages} halaman Google · Disusun oleh Nuave`;
  const data = planInput({
    intake,
    date,
    questions,
    facts: counts.facts,
    site,
    pages,
    brands: brands.brands,
    searchVolume: searchVolume ?? [],
    profiles: profiles.map((p) => ({
      ...readProfile(p.name, p.own, p.profile),
      address: p.profile?.address ?? null,
      category: p.profile?.category ?? null,
    })),
    logos,
    chatgpt: await asks<ChatgptRaw>("chatgpt"),
    google: await asks<GoogleRaw>("google"),
    ownPattern: brands.own,
  });
  return {
    questions,
    facts: counts.facts,
    tables,
    tableMap: new Map(tables.map((t) => [t.id, t])),
    opening,
    neutralTitle: `Bagaimana ChatGPT dan ringkasan AI Google menampilkan ${intake.name} di ${intake.area.name}`,
    data,
    allowed: allowedNumbers([
      JSON.stringify(data),
      opening,
      ...tables.map((t) => t.markdown),
    ]),
    counted: countedPairs(counts.facts, tables),
  };
}

const textOk = (t: string, allowed: Set<string>, counted: Counted) =>
  numbersIn(t).every((n) => allowed.has(n)) &&
  !pairProblems(t, counted.pairs, counted.totals).length;

/** The text without the sentences whose numbers or counted pairs are not
 * in the data. */
export function dropBadSentences(
  text: string,
  allowed: Set<string>,
  counted: Counted = { pairs: new Set(), totals: new Set() },
): string {
  return text
    .split(/\n\s*\n/)
    .map((block) =>
      block
        .split(/(?<=[.!?])\s+(?=[A-Z"“(])/)
        .filter((s) => textOk(s, allowed, counted))
        .join(" "),
    )
    .filter((b) => b.trim())
    .join("\n\n");
}

/** After the last try: what still fails the number guard is dropped or
 * replaced by a neutral text made by code. */
function stripPlan(plan: ReportPlan, inputs: Inputs): ReportPlan {
  const ok = (t: string) => textOk(t, inputs.allowed, inputs.counted);
  const fix = <T extends { text: string }>(s: T): T => ({
    ...s,
    text:
      dropBadSentences(s.text, inputs.allowed, inputs.counted) ||
      "Tidak ada temuan untuk bagian ini.",
  });
  return {
    ...plan,
    title: ok(plan.title) ? plan.title : inputs.neutralTitle,
    claims: plan.claims.filter((c) => ok(c.text)),
    sections: Object.fromEntries(
      Object.entries(plan.sections).map(([k, s]) => [
        k,
        {
          ...fix(s),
          heading:
            s.heading && ok(s.heading)
              ? s.heading
              : DEFAULT_HEADINGS[k as SectionKey],
        },
      ]),
    ) as ReportPlan["sections"],
    findings: plan.findings.filter((f) => ok(f.heading)).map(fix),
    jobs: plan.jobs.map((j, i) => ({
      ...fix(j),
      title: ok(j.title) ? j.title : `Pekerjaan ${i + 1}`,
    })),
    attachments: plan.attachments.map(fix),
  };
}

/** The claims a section rests on (all claims when it names none). */
function claimsFor(plan: ReportPlan, section: DocSection): string {
  const ids = new Set(section.supportedBy);
  const picked = plan.claims.filter((c) => ids.has(c.id));
  const list = picked.length ? picked : plan.claims;
  return list
    .map((c) => `- ${c.id} | ${c.source} | ${c.text} | ${c.strength}`)
    .join("\n");
}

async function pool<T, R>(
  items: T[],
  limit: number,
  work: (item: T) => Promise<R>,
): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await work(items[i]);
      }
    }),
  );
  return out;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** A checked section, or one the checker could not read: `unchecked`. */
type SavedCheck = SectionCheck & { unchecked?: boolean };

/**
 * One batch of section checks; true when every wanted section is saved.
 * Each section is saved as soon as it is checked, so a failed call loses
 * only its own section. A section with no readable answer is tried again;
 * after `MAX_UNREADABLE` such tries it is saved as `unchecked`.
 */
async function checkBatch(
  deps: ReportStepDeps,
  orderId: string,
  kind: string,
  docs: DocSection[],
  document: string,
  wanted: number[],
  claims: string,
  tables: string,
): Promise<boolean> {
  const sections = splitUnits(document);
  if (sections.length !== docs.length)
    throw new Error(
      `The report has ${sections.length} sections for ${docs.length} parts.`,
    );
  const done = new Set(await recordItems(deps.db, orderId, kind));
  const todo = wanted.filter((i) => !done.has(pad(i)));
  if (!todo.length) return true;
  const batch = todo.slice(0, SECTIONS_PER_CHECK_STEP);
  const unreadable = await recordItems(deps.db, orderId, `${kind}-unreadable`);
  const started = Date.now();
  const results = await Promise.allSettled(
    batch.map(async (index) => {
      const r = await checkSection(deps.providers, {
        sections,
        index,
        claims,
        tables,
        stage: "report",
      });
      if (r.unreadable >= CHECK_RUNS) {
        const tries =
          unreadable.filter((u) => u.startsWith(`${pad(index)}-`)).length + 1;
        await putRecord(deps.db, {
          orderId,
          kind: `${kind}-unreadable`,
          item: `${pad(index)}-${tries}`,
          body: r,
          costUsd: r.costUsd,
          now: deps.now(),
        });
        if (tries < MAX_UNREADABLE) return;
        r.findings = [];
        (r as SavedCheck).unchecked = true;
      }
      await putRecord(deps.db, {
        orderId,
        kind,
        item: pad(index),
        body: r,
        costUsd: r.costUsd,
        ms: Date.now() - started,
        now: deps.now(),
      });
    }),
  );
  // Every call failed: the step failed (it counts as a step error).
  const failed = results.filter((r) => r.status === "rejected");
  if (failed.length === results.length)
    throw (failed[0] as PromiseRejectedResult).reason;
  return false;
}

async function checks(
  db: SpendDb,
  orderId: string,
  kind: string,
): Promise<Array<{ index: number; check: SavedCheck }>> {
  return (await listRecords<SavedCheck>(db, orderId, kind)).map((r) => ({
    index: Number(r.item),
    check: r.body,
  }));
}

type Flag = { index: number; unit: string; text: string; findings: Finding[] };

/** Units flagged fatal or serious, with their section index and text. */
function flagged(
  document: string,
  list: Array<{ index: number; check: SavedCheck }>,
): Flag[] {
  const sections = splitUnits(document);
  const out: Flag[] = [];
  for (const { index, check } of list)
    for (const [unit, findings] of flaggedUnits([check])) {
      const text =
        sections[index]?.units.find((u) => u.id === unit)?.text ?? "";
      out.push({ index, unit, text, findings });
    }
  return out;
}

const uncheckedIndexes = (list: Array<{ index: number; check: SavedCheck }>) =>
  list.filter((c) => c.check.unchecked).map((c) => c.index);

/** One part of the plan: write it, or try again with the problems. */
async function planPart(
  deps: ReportStepDeps,
  orderId: string,
  part: PlanPart,
  inputs: Inputs,
  claims?: string,
): Promise<{ done: boolean } | { failed: true }> {
  const kind = `plan-${part}`;
  if (await getRecord(deps.db, orderId, kind)) return { done: true };
  const tries = await listRecords<{ problems: string[] }>(
    deps.db,
    orderId,
    `${kind}-try`,
  );
  const prompt = planPrompt({
    part,
    data: inputs.data,
    tables: inputs.tables,
    claims,
    problems: tries.at(-1)?.body.problems,
  });
  const started = Date.now();
  const answer = await deps.providers.analyst({
    system: prompt.system,
    user: prompt.user,
    maxTokens: PLAN_MAX_TOKENS[part],
    stage: "report",
    purpose: kind,
  });
  const read = readPlanPart(part, answer.text);
  const problems = answer.cut
    ? ["The answer was cut off at the length limit. Write shorter texts."]
    : read.ok
      ? numberProblems(read.plan, inputs.allowed, inputs.counted)
      : read.problems;
  await putRecord(deps.db, {
    orderId,
    kind: `${kind}-try`,
    item: String(tries.length + 1),
    body: { answer: answer.text, problems },
    costUsd: answer.costUsd,
    ms: Date.now() - started,
    now: deps.now(),
  });
  const lastTry = tries.length + 1 >= MAX_PLAN_TRIES;
  if (read.ok && !answer.cut && (!problems.length || lastTry)) {
    await putRecord(deps.db, {
      orderId,
      kind,
      body: { part: read.plan, problems },
      now: deps.now(),
    });
    return { done: false };
  }
  if (lastTry) return { failed: true };
  return { done: false };
}

export async function clinicReportStep(
  deps: ReportStepDeps,
  orderId: string,
  intake: ClinicIntake,
  startedAt: Date,
): Promise<ReportStepResult> {
  const { db } = deps;
  const save = (
    kind: string,
    body: unknown,
    extra: { item?: string; costUsd?: number; ms?: number } = {},
  ) => putRecord(db, { orderId, kind, body, now: deps.now(), ...extra });
  if (await getRecord(db, orderId, "report")) return { kind: "report_done" };
  const inputs = await loadInputs(db, orderId, intake, startedAt);
  if (!inputs) return { kind: "failed", code: "clinic_data_missing" };
  const tablesText = tablesForChecker(inputs.tables);

  // 1. The plan, in two calls: the claims, then the texts.
  let planRecord = await getRecord<{ plan: ReportPlan }>(db, orderId, "plan");
  if (!planRecord) {
    const claimsDone = await planPart(deps, orderId, "claims", inputs);
    if ("failed" in claimsDone) return { kind: "failed", code: "plan_invalid" };
    if (!claimsDone.done) return { kind: "progress", did: "plan-claims" };
    const claims = (await getRecord<{
      part: Pick<ReportPlan, "title" | "claims" | "dont_conclude" | "limits">;
    }>(db, orderId, "plan-claims"))!.part;
    const claimList = claims.claims
      .map((c) => `- ${c.id} | ${c.source} | ${c.text} | ${c.strength}`)
      .join("\n");
    const textsDone = await planPart(deps, orderId, "texts", inputs, claimList);
    if ("failed" in textsDone) return { kind: "failed", code: "plan_invalid" };
    if (!textsDone.done) return { kind: "progress", did: "plan-texts" };
    const texts = (await getRecord<{
      part: Pick<ReportPlan, "sections" | "findings" | "jobs" | "attachments">;
    }>(db, orderId, "plan-texts"))!.part;
    const merged = ReportPlan.parse({ ...claims, ...texts });
    const plan = numberProblems(merged, inputs.allowed, inputs.counted).length
      ? stripPlan(merged, inputs)
      : merged;
    planRecord = { plan };
    await save("plan", planRecord);
  }
  const plan = planRecord.plan;

  // 2. The plan check, then the analyst's revisions.
  const plainDocs = docSections(plan, inputs.opening);
  const plainDocument = assemble(plainDocs, new Map(), inputs.tableMap, true);
  const allIndexes = plainDocs.map((_, i) => i);
  const final = await getRecord<{ overrides: Record<string, string> }>(
    db,
    orderId,
    "plan-final",
  );
  if (!final) {
    const complete = await checkBatch(
      deps,
      orderId,
      "plan-check",
      plainDocs,
      plainDocument,
      allIndexes,
      claimsForChecker(plan, false),
      tablesText,
    );
    if (!complete) return { kind: "progress", did: "plan-check" };
    const flags = flagged(
      plainDocument,
      await checks(db, orderId, "plan-check"),
    ).filter((f) => plainDocs[f.index].restyle);
    const overrides: Record<string, string> = {};
    if (flags.length) {
      const keys = [...new Set(flags.map((f) => plainDocs[f.index].key))];
      const started = Date.now();
      const answer = await deps.providers.analyst({
        system:
          "You are the analyst of the report. A checker flagged sentences in your section texts. For each flagged section, decide which alarms are right, then return the section text corrected (or unchanged when every alarm is wrong). Keep every rule of the plan: only facts and numbers from the claims, exact sources, limits kept, judgements marked, no tables, no headings. Answer with JSON only.",
        user: [
          'Shape: {"sections":[{"key":"...","text":"..."}]}',
          "",
          "Claims:",
          claimsForChecker(plan, false),
          "",
          ...keys.flatMap((key) => {
            const doc = plainDocs.find((d) => d.key === key)!;
            return [
              `## Section ${key}: ${doc.heading ?? "(pembuka)"}`,
              doc.plain,
              "",
              "Flagged:",
              ...flags
                .filter((f) => plainDocs[f.index].key === key)
                .flatMap((f) =>
                  f.findings.map(
                    (x) =>
                      `- [${x.level}] "${f.text}" | ${x.reason}${x.replacement ? ` | suggested: ${x.replacement}` : ""}`,
                  ),
                ),
              "",
            ];
          }),
        ].join("\n"),
        maxTokens: ANALYST_FIX_MAX_TOKENS,
        stage: "report",
        purpose: "plan-revise",
      });
      const revised = answer.cut
        ? []
        : ((
            jsonFromAnswer(answer.text) as {
              sections?: Array<{ key?: unknown; text?: unknown }>;
            } | null
          )?.sections ?? []);
      for (const r of revised) {
        if (
          typeof r.key !== "string" ||
          typeof r.text !== "string" ||
          !keys.includes(r.key)
        )
          continue;
        const text = normalizeModelText(r.text);
        if (text && textOk(text, inputs.allowed, inputs.counted))
          overrides[r.key] = text;
      }
      await save(
        "plan-final",
        { overrides, flagged: flags.length },
        { costUsd: answer.costUsd, ms: Date.now() - started },
      );
    } else {
      await save("plan-final", { overrides, flagged: 0 });
    }
    return { kind: "progress", did: "plan-final" };
  }
  const docs = plainDocs.map((d) =>
    final.overrides[d.key] ? { ...d, plain: final.overrides[d.key] } : d,
  );

  // 3. The draft.
  let draft = await getRecord<{
    texts: Record<string, string>;
    fallback: Array<{ key: string; why: string }>;
  }>(db, orderId, "draft");
  if (!draft) {
    const started = Date.now();
    let cost = 0;
    const fallback: Array<{ key: string; why: string }> = [];
    const written = await pool(docs, WRITER_CONCURRENCY, async (d) => {
      if (!d.restyle) return d.plain;
      const tables = d.tables
        .map((id) => inputs.tableMap.get(id))
        .filter((t): t is ReportTable => !!t);
      const claims = claimsFor(plan, d);
      try {
        const answer = await deps.providers.chat({
          model: WRITER_MODEL,
          system: WRITER_SYSTEM,
          user: writerPrompt(d, claims, tables),
          maxTokens: 8_000,
          stage: "report",
          purpose: "write",
        });
        cost += answer.costUsd;
        const text = cleanWriterText(answer.text, d.heading);
        const bad = writerNumberProblems(text, [
          d.plain,
          claims,
          ...tables.map((t) => t.markdown),
        ]);
        if (!text || bad.length) {
          fallback.push({
            key: d.key,
            why: text ? `numbers ${bad.join(", ")}` : "empty",
          });
          return d.plain;
        }
        return text;
      } catch (error) {
        fallback.push({
          key: d.key,
          why:
            error instanceof Error
              ? error.message.slice(0, 120)
              : "writer failed",
        });
        return d.plain;
      }
    });
    draft = {
      texts: Object.fromEntries(docs.map((d, i) => [d.key, written[i]])),
      fallback,
    };
    await save("draft", draft, { costUsd: cost, ms: Date.now() - started });
    return { kind: "progress", did: "draft" };
  }
  const texts = new Map(Object.entries(draft.texts));
  const claimsWithConclusions = claimsForChecker(plan, true);
  const document = assemble(docs, texts, inputs.tableMap, true);

  // 4. The check.
  if (
    !(await checkBatch(
      deps,
      orderId,
      "check",
      docs,
      document,
      allIndexes,
      claimsWithConclusions,
      tablesText,
    ))
  )
    return { kind: "progress", did: "check" };
  const checked = await checks(db, orderId, "check");
  const flags = flagged(document, checked);
  const unchecked = uncheckedIndexes(checked);

  // 5. Fixes: the analyst decides, FlashX rewrites, Qwen checks once more.
  let decide = await getRecord<{
    decisions: Array<{ unit: string; real: boolean; correct: string }>;
  }>(db, orderId, "decide");
  if (flags.length && !decide) {
    const started = Date.now();
    const answer = await deps.providers.analyst({
      system:
        "You are the analyst of the report. A checker flagged sentences of the written report. For each, decide whether the alarm is right (the sentence is wrong or loses a limit) and, when it is, write the correct statement in plain Indonesian, using only the claims. Answer with JSON only.",
      user: [
        'Shape: {"decisions":[{"unit":"U12","real":true,"correct":"..."}]}',
        "",
        "Claims:",
        claimsWithConclusions,
        "",
        "Flagged sentences:",
        ...flags.map(
          (f) =>
            `- ${f.unit} (section: ${docs[f.index].heading ?? "judul laporan"}): "${f.text}" | ${f.findings.map((x) => `[${x.level}] ${x.reason}`).join(" / ")}`,
        ),
      ].join("\n"),
      maxTokens: ANALYST_FIX_MAX_TOKENS,
      stage: "report",
      purpose: "decide",
    });
    const raw = answer.cut
      ? []
      : ((
          jsonFromAnswer(answer.text) as {
            decisions?: Array<Record<string, unknown>>;
          } | null
        )?.decisions ?? []);
    decide = {
      decisions: raw
        .filter((d) => typeof d.unit === "string")
        .map((d) => ({
          unit: String(d.unit),
          real: d.real !== false,
          correct: typeof d.correct === "string" ? d.correct : "",
        })),
    };
    await save("decide", decide, {
      costUsd: answer.costUsd,
      ms: Date.now() - started,
    });
    return { kind: "progress", did: "decide" };
  }
  // Alarms the analyst did not answer for count as real.
  const real = flags.filter(
    (f) => decide?.decisions.find((d) => d.unit === f.unit)?.real !== false,
  );
  const correctionOf = (f: Flag) =>
    decide?.decisions.find((x) => x.unit === f.unit)?.correct ?? "";

  let rewrite = await getRecord<{
    texts: Record<string, string>;
    indexes: number[];
    fallback: Array<{ key: string; why: string }>;
  }>(db, orderId, "rewrite");
  if (real.length && !rewrite) {
    const byIndex = new Map<number, Flag[]>();
    for (const f of real)
      if (docs[f.index].restyle)
        byIndex.set(f.index, [...(byIndex.get(f.index) ?? []), f]);
    const started = Date.now();
    let cost = 0;
    const next = { ...draft.texts };
    const fallback: Array<{ key: string; why: string }> = [];
    await pool(
      [...byIndex.entries()],
      WRITER_CONCURRENCY,
      async ([index, items]) => {
        const d = docs[index];
        // A correction with a number that is not in the data is not used.
        if (
          items.some(
            (f) =>
              correctionOf(f) &&
              !textOk(correctionOf(f), inputs.allowed, inputs.counted),
          )
        ) {
          fallback.push({
            key: d.key,
            why: "a correction failed the number guard",
          });
          return;
        }
        const corrections = items.map(
          (f) =>
            `- Kalimat: "${f.text}"\n  Yang benar: ${correctionOf(f) || f.findings[0]?.replacement || "(hapus kalimat ini)"}`,
        );
        try {
          const answer = await deps.providers.chat({
            model: WRITER_MODEL,
            system: WRITER_SYSTEM,
            user: [
              `Judul bagian (jangan ditulis ulang): ${d.heading}`,
              "",
              "Teks bagian sekarang:",
              texts.get(d.key) ?? d.plain,
              "",
              'Perbaiki hanya kalimat berikut sesuai keterangan "Yang benar". Bagian lain tetap sama. Keluarkan seluruh teks bagian.',
              ...corrections,
            ].join("\n"),
            maxTokens: 8_000,
            stage: "report",
            purpose: "rewrite",
          });
          cost += answer.costUsd;
          const text = cleanWriterText(answer.text, d.heading);
          const bad = writerNumberProblems(text, [
            d.plain,
            texts.get(d.key) ?? "",
            claimsFor(plan, d),
            ...items.map(correctionOf),
          ]);
          if (text && !bad.length) next[d.key] = text;
          else
            fallback.push({
              key: d.key,
              why: bad.length ? `numbers ${bad.join(", ")}` : "empty rewrite",
            });
        } catch {
          fallback.push({ key: d.key, why: "rewrite failed" });
        }
      },
    );
    rewrite = { texts: next, indexes: [...byIndex.keys()], fallback };
    await save("rewrite", rewrite, { costUsd: cost, ms: Date.now() - started });
    return { kind: "progress", did: "rewrite" };
  }

  const finalTexts = new Map(Object.entries(rewrite?.texts ?? draft.texts));
  const fallback = [...draft.fallback, ...(rewrite?.fallback ?? [])];
  const toPlain = (index: number, why: string) => {
    const d = docs[index];
    if (!d.restyle) return;
    if (finalTexts.get(d.key) !== d.plain) fallback.push({ key: d.key, why });
    finalTexts.set(d.key, d.plain);
  };
  for (const index of unchecked)
    toPlain(index, "the checker could not read it");
  if (rewrite && rewrite.indexes.length) {
    const rewritten = assemble(docs, finalTexts, inputs.tableMap, true);
    if (
      !(await checkBatch(
        deps,
        orderId,
        "recheck",
        docs,
        rewritten,
        rewrite.indexes,
        claimsWithConclusions,
        tablesText,
      ))
    )
      return { kind: "progress", did: "recheck" };
    const rechecked = await checks(db, orderId, "recheck");
    for (const { index } of flagged(rewritten, rechecked))
      toPlain(index, "still flagged after the rewrite");
    for (const index of uncheckedIndexes(rechecked))
      toPlain(index, "the checker could not read the rewrite");
  }
  for (const f of fallback) {
    const d = docs.find((x) => x.key === f.key);
    if (d) finalTexts.set(d.key, d.plain);
  }

  // Text that is never restyled: a flagged title becomes a neutral one made
  // by code, a flagged limit is dropped.
  let title = plan.title;
  const fixedDocs = docs.map((d) => ({ ...d }));
  for (const f of real) {
    const d = fixedDocs[f.index];
    if (d.key === "pembuka" && f.text.startsWith("#")) {
      title = inputs.neutralTitle;
      d.plain = `# ${title}\n\n${inputs.opening}`;
      finalTexts.set(d.key, d.plain);
    }
    if (d.key === "batas") {
      const kept = (finalTexts.get(d.key) ?? d.plain)
        .split("\n")
        .filter((l) => l.trim().replace(/\s+/g, " ") !== f.text);
      finalTexts.set(d.key, kept.join("\n"));
    }
  }

  // 6. The report.
  const report: SavedReport = {
    title,
    markdown: assemble(fixedDocs, finalTexts, inputs.tableMap, false),
    fallback,
  };
  await save("report", report);
  return { kind: "report_done" };
}
