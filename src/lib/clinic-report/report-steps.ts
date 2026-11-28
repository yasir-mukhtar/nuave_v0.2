/**
 * Spec 029 Part B: the report steps of a new-pipeline order, one piece of
 * work per scheduler step, read from and saved to `clinic_records` like the
 * data steps.
 *
 * 1. plan: the analyst writes the claim list and a plain text per section;
 *    code checks every number (one rewrite, then offending sentences drop).
 * 2. plan check: Qwen checks the analyst's texts against the claims (R-13:
 *    the conclusions are checked too); the analyst revises what was flagged.
 * 3. draft: FlashX restyles every section; a section whose numbers do not
 *    match its source keeps the analyst's text.
 * 4. check: Qwen checks every section, twice, merged.
 * 5. fixes (R-14): the analyst decides which alarms are right; FlashX
 *    rewrites; Qwen checks once more; a section still flagged prints the
 *    analyst's text.
 * 6. the report is assembled and saved.
 */
import type { SpendDb } from "../spending/spend-ledger";
import {
  checkSection,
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
  WRITER_SYSTEM,
  writerNumberProblems,
  writerPrompt,
  type DocSection,
} from "./report-doc";
import {
  allowedNumbers,
  claimsForChecker,
  numberProblems,
  numbersIn,
  planInput,
  planPrompt,
  readPlan,
  type ReportPlan,
} from "./report-plan";
import {
  readProfile,
  reportTables,
  tablesForChecker,
  type ReportTable,
} from "./report-tables";
import type { SiteFacts } from "./site-facts";
import { textFromHtml } from "./site-facts";

/** Sections checked per scheduler step (two Qwen runs each). */
export const SECTIONS_PER_CHECK_STEP = 6;
const WRITER_CONCURRENCY = 8;
const MAX_PLAN_TRIES = 2;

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

type Inputs = {
  questions: ReportQuestion[];
  facts: CountedFacts;
  tables: ReportTable[];
  tableMap: Map<string, ReportTable>;
  opening: string;
  data: Record<string, unknown>;
  allowed: Set<string>;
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
    brands: Array<{ brand: string }>;
  }>(db, orderId, "brands");
  const site = await getRecord<SiteFacts>(db, orderId, "site-facts");
  if (!questions || !counts || !brands || !site) return null;
  const searchVolume =
    (await getRecord<Array<{ keyword: string; volume: number | null }>>(
      db,
      orderId,
      "search-volume",
    )) ?? [];
  const profiles =
    (await getRecord<
      Array<{
        name: string;
        own: boolean;
        profile: Record<string, unknown> | null;
      }>
    >(db, orderId, "profiles")) ?? [];
  const logos = await getRecord(db, orderId, "logos");
  const pages = (
    await listRecords<{
      url: string;
      plain: string | null;
      rendered: string | null;
    }>(db, orderId, "page")
  ).map((r) => r.body);
  const asks = async <T>(source: string) =>
    (await listRecords<{ result: T | null }>(db, orderId, `ask-${source}`)).map(
      (r) => {
        const [code, repeat] = r.item.split("-");
        return { code, repeat: Number(repeat), result: r.body.result };
      },
    );
  const date = indonesianDate(startedAt);
  const tables = reportTables({
    clinic: intake.name,
    facts: counts.facts,
    questions,
    searchVolume,
    profiles: profiles.map((p) => readProfile(p.name, p.own, p.profile)),
  });
  const opening = `Diperiksa ${date} · ${questions.length} pertanyaan · ${counts.facts.chatgpt.answers} jawaban ChatGPT dan ${counts.facts.google.pages} halaman Google · Disusun oleh Nuave`;
  const data = planInput({
    intake,
    date,
    questions,
    facts: counts.facts,
    site,
    pages: pages.map((p) => ({
      url: p.url,
      title: (
        p.plain?.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? ""
      ).trim(),
      text: p.rendered ?? (p.plain ? textFromHtml(p.plain) : ""),
    })),
    brands: brands.brands,
    searchVolume,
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
    data,
    allowed: allowedNumbers([
      JSON.stringify(data),
      opening,
      ...tables.map((t) => t.markdown),
    ]),
  };
}

/** Sentences of a text whose numbers are all allowed. */
export function dropBadSentences(text: string, allowed: Set<string>): string {
  return text
    .split(/\n\s*\n/)
    .map((block) =>
      block
        .split(/(?<=[.!?])\s+(?=[A-Z"“(])/)
        .filter((s) => numbersIn(s).every((n) => allowed.has(n)))
        .join(" "),
    )
    .filter((b) => b.trim())
    .join("\n\n");
}

function stripPlan(plan: ReportPlan, allowed: Set<string>): ReportPlan {
  const ok = (t: string) => numbersIn(t).every((n) => allowed.has(n));
  const fix = <T extends { text: string }>(s: T): T => ({
    ...s,
    text: dropBadSentences(s.text, allowed) || s.text,
  });
  return {
    ...plan,
    claims: plan.claims.filter((c) => ok(c.text)),
    sections: Object.fromEntries(
      Object.entries(plan.sections).map(([k, s]) => [k, fix(s)]),
    ) as ReportPlan["sections"],
    findings: plan.findings.filter((f) => ok(f.heading)).map(fix),
    jobs: plan.jobs.map(fix),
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

/** One batch of section checks; true when every section is checked. */
async function checkBatch(
  deps: ReportStepDeps,
  orderId: string,
  kind: string,
  document: string,
  wanted: number[],
  claims: string,
  tables: string,
): Promise<boolean> {
  const sections = splitUnits(document);
  const done = new Set(await recordItems(deps.db, orderId, kind));
  const todo = wanted.filter((i) => i < sections.length && !done.has(pad(i)));
  if (!todo.length) return true;
  const batch = todo.slice(0, SECTIONS_PER_CHECK_STEP);
  const started = Date.now();
  const results = await Promise.all(
    batch.map((index) =>
      checkSection(deps.providers, {
        sections,
        index,
        claims,
        tables,
        stage: "report",
      }),
    ),
  );
  for (const [i, r] of results.entries())
    await putRecord(deps.db, {
      orderId,
      kind,
      item: pad(batch[i]),
      body: r,
      costUsd: r.costUsd,
      ms: Date.now() - started,
      now: deps.now(),
    });
  return todo.length <= batch.length;
}

async function checks(
  db: SpendDb,
  orderId: string,
  kind: string,
): Promise<Array<{ index: number; check: SectionCheck }>> {
  return (await listRecords<SectionCheck>(db, orderId, kind)).map((r) => ({
    index: Number(r.item),
    check: r.body,
  }));
}

/** Units flagged fatal or serious, with their section index and text. */
function flagged(
  document: string,
  list: Array<{ index: number; check: SectionCheck }>,
): Array<{ index: number; unit: string; text: string; findings: Finding[] }> {
  const sections = splitUnits(document);
  const out: Array<{
    index: number;
    unit: string;
    text: string;
    findings: Finding[];
  }> = [];
  for (const { index, check } of list)
    for (const [unit, findings] of flaggedUnits([check])) {
      const text =
        sections[index]?.units.find((u) => u.id === unit)?.text ?? "";
      out.push({ index, unit, text, findings });
    }
  return out;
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

  // 1. The plan.
  const planRecord = await getRecord<{ plan: ReportPlan }>(db, orderId, "plan");
  if (!planRecord) {
    const tries = await listRecords<{ answer: string; problems: string[] }>(
      db,
      orderId,
      "plan-try",
    );
    const last = tries.at(-1)?.body;
    const prompt = planPrompt({
      data: inputs.data,
      tables: inputs.tables,
      problems: last?.problems,
    });
    const started = Date.now();
    const answer = await deps.providers.analyst({
      system: prompt.system,
      user: prompt.user,
      maxTokens: 32_000,
      stage: "report",
      purpose: "plan",
    });
    const read = readPlan(answer.text);
    const problems = read.ok
      ? numberProblems(read.plan, inputs.allowed)
      : read.problems;
    await save(
      "plan-try",
      { answer: answer.text, problems },
      {
        item: String(tries.length + 1),
        costUsd: answer.costUsd,
        ms: Date.now() - started,
      },
    );
    const lastTry = tries.length + 1 >= MAX_PLAN_TRIES;
    if (read.ok && (!problems.length || lastTry)) {
      const plan = problems.length
        ? stripPlan(read.plan, inputs.allowed)
        : read.plan;
      await save("plan", { plan, dropped: problems });
      return { kind: "progress", did: "plan" };
    }
    if (!read.ok && lastTry) return { kind: "failed", code: "plan_invalid" };
    return { kind: "progress", did: "plan-retry" };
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
      plainDocument,
      allIndexes,
      claimsForChecker(plan, false),
      tablesText,
    );
    if (!complete) return { kind: "progress", did: "plan-check" };
    const flags = flagged(
      plainDocument,
      await checks(db, orderId, "plan-check"),
    );
    const overrides: Record<string, string> = {};
    if (flags.length) {
      const keys = [...new Set(flags.map((f) => plainDocs[f.index].key))];
      const started = Date.now();
      const answer = await deps.providers.analyst({
        system:
          "You are the analyst of the report. A checker flagged sentences in your section texts. For each flagged section, decide which alarms are right, then return the section text corrected (or unchanged when every alarm is wrong). Keep every rule of the plan: only facts and numbers from the claims, exact sources, limits kept, judgements marked. Answer with JSON only.",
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
        maxTokens: 16_000,
        stage: "report",
        purpose: "plan-revise",
      });
      const revised =
        (
          jsonFromAnswer(answer.text) as {
            sections?: Array<{ key?: unknown; text?: unknown }>;
          } | null
        )?.sections ?? [];
      for (const r of revised)
        if (
          typeof r.key === "string" &&
          typeof r.text === "string" &&
          keys.includes(r.key) &&
          r.text.trim() &&
          numbersIn(r.text).every((n) => inputs.allowed.has(n))
        )
          overrides[r.key] = r.text.trim();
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
    final!.overrides[d.key] ? { ...d, plain: final!.overrides[d.key] } : d,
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
        const text = cleanWriterText(answer.text);
        const bad = writerNumberProblems(text, [
          d.plain,
          claims,
          ...tables.map((t) => t.markdown),
        ]);
        if (!text) {
          fallback.push({ key: d.key, why: "empty" });
          return d.plain;
        }
        if (bad.length) {
          fallback.push({ key: d.key, why: `numbers ${bad.join(", ")}` });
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
      document,
      allIndexes,
      claimsWithConclusions,
      tablesText,
    ))
  )
    return { kind: "progress", did: "check" };
  const flags = flagged(document, await checks(db, orderId, "check"));

  // 5. Fixes: the analyst decides, FlashX rewrites, Qwen checks once more.
  let rewrite = await getRecord<{
    texts: Record<string, string>;
    indexes: number[];
    fallback: Array<{ key: string; why: string }>;
  }>(db, orderId, "rewrite");
  if (flags.length && !rewrite) {
    let decide = await getRecord<{
      decisions: Array<{ unit: string; real: boolean; correct: string }>;
    }>(db, orderId, "decide");
    if (!decide) {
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
              `- ${f.unit} (section: ${docs[f.index].heading ?? "pembuka"}): "${f.text}" | ${f.findings.map((x) => `[${x.level}] ${x.reason}`).join(" / ")}`,
          ),
        ].join("\n"),
        maxTokens: 8_000,
        stage: "report",
        purpose: "decide",
      });
      const raw =
        (
          jsonFromAnswer(answer.text) as {
            decisions?: Array<Record<string, unknown>>;
          } | null
        )?.decisions ?? [];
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
    // Units the analyst did not answer for count as real alarms.
    const real = flags.filter(
      (f) => decide!.decisions.find((d) => d.unit === f.unit)?.real !== false,
    );
    const byIndex = new Map<number, typeof real>();
    for (const f of real)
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
        if (!d.restyle) return;
        const corrections = items.map(
          (f) =>
            `- Kalimat: "${f.text}"\n  Yang benar: ${decide!.decisions.find((x) => x.unit === f.unit)?.correct || f.findings[0]?.replacement || "(hapus kalimat ini)"}`,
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
          const text = cleanWriterText(answer.text);
          const bad = writerNumberProblems(text, [
            d.plain,
            texts.get(d.key) ?? "",
            claimsFor(plan, d),
            corrections.join("\n"),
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
  if (rewrite && rewrite.indexes.length) {
    const rewritten = assemble(docs, finalTexts, inputs.tableMap, true);
    if (
      !(await checkBatch(
        deps,
        orderId,
        "recheck",
        rewritten,
        rewrite.indexes,
        claimsWithConclusions,
        tablesText,
      ))
    )
      return { kind: "progress", did: "recheck" };
    for (const { index } of flagged(
      rewritten,
      await checks(db, orderId, "recheck"),
    )) {
      const d = docs[index];
      if (finalTexts.get(d.key) !== d.plain) {
        finalTexts.set(d.key, d.plain);
        fallback.push({ key: d.key, why: "still flagged after the rewrite" });
      }
    }
    for (const f of fallback)
      finalTexts.set(f.key, docs.find((d) => d.key === f.key)?.plain ?? "");
  }

  // 6. The report.
  const report: SavedReport = {
    title: plan.title,
    markdown: assemble(docs, finalTexts, inputs.tableMap, false),
    fallback,
  };
  await save("report", report);
  return { kind: "report_done" };
}
