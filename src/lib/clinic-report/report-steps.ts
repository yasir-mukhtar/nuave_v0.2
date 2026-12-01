/**
 * Spec 030: the report steps of a clinic order, one piece of work per
 * scheduler step, read from and saved to `clinic_records`.
 *
 * 1. pack: the fact catalog, the rules' nominations and the evidence pack
 *    (R-01 to R-05); before any report spending, the order's remaining room
 *    must cover the report's worst case (R-14).
 * 2. analyst: one compact call (R-08); its valid units are kept, a cut
 *    answer's complete units too (R-09). A failed call is tried once more;
 *    never the same call after a cut answer (R-17).
 * 3. re-ask: one smaller call for the missing units only (R-10.1).
 * 4. units: the reviewed rule interpretation fills the rest, for rules that
 *    passed Yasir's gate (R-10.3); the code acceptance test (R-11a). After
 *    90 minutes the order goes straight to valid units plus rules (R-15).
 * 5. draft: FlashX restyles the sections; plain text on failure (R-18).
 * 6. check: Qwen checks the exact wording, twice (R-19).
 * 7. fix: one round (R-12): a flagged restyled section returns to its plain
 *    text; a materially flagged unit (R-12a) is replaced by its rule
 *    version, or dropped when it is optional.
 * 8. recheck: the changed sections, once. A unit still materially flagged,
 *    or a section never readable, stops the order (R-13).
 * 9. the report is assembled and saved with each unit's route (R-20).
 */
import { readAnalystAnswer, ANALYST_SYSTEM, analystUser } from "./analyst";
import { REPORT_LIMITS, reportWorstCaseUsd } from "./call-table";
import {
  checkerSystem,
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
import { buildEvidencePack, type EvidencePack } from "./evidence";
import { buildFactCatalog, type Fact, type LogoRead } from "./facts";
import type { ClinicIntake } from "./intake";
import { WRITER_MODEL, type ClinicProviders } from "./providers";
import { getRecord, listRecords, putRecord, recordItems } from "./records";
import {
  assemble,
  cleanWriterText,
  WRITER_SYSTEM,
  writerNumberProblems,
  writerPrompt,
  type DocSection,
} from "./report-doc";
import {
  readProfile,
  reportTables,
  tablesForChecker,
  type ReportTable,
} from "./report-tables";
import {
  factFinder,
  nominate,
  RULES,
  RULES_VERSION,
  type Nomination,
} from "./rules";
import type { SiteFacts } from "./site-facts";
import type { SpendDb } from "../spending/spend-ledger";
import { orderRoomUsd, orderSpentUsd } from "../spending/spend-ledger";
import {
  acceptanceProblems,
  AC01_PASSED,
  fill,
  fillFromRules,
  fromAnalyst,
  missing,
  nominationId,
  packNominations,
  ruleUnits,
  type Units,
} from "./units";
import { unitsDoc } from "./units-doc";

/** Sections checked per scheduler step (two Qwen runs each). */
export const SECTIONS_PER_CHECK_STEP = 6;
const WRITER_CONCURRENCY = 8;
/** Characters of the checker's fixed system text (rules and format). */
const CHECKER_SYSTEM_CHARS = checkerSystem("", "").length;
/** R-15: after this long from entry, valid units plus rules only. */
export const SWITCH_AFTER_MS = 90 * 60_000;

/** Sections made of code-rendered facts only (R-12a: a flag there is
 * logged and does not block). */
const FACT_SECTIONS = new Set([
  "pembuka",
  "klinik",
  "contoh",
  "chatgpt",
  "google",
  "pencarian",
  "pesaing",
  "bernama",
  "batas",
]);

export type ReportStepDeps = {
  db: SpendDb;
  now: () => Date;
  providers: ClinicProviders;
  /** Rules whose interpretation may stand in (AC-01); tests may widen it. */
  rulesPassed?: ReadonlySet<string>;
};

export type ReportStepResult =
  | { kind: "progress"; did: string }
  | { kind: "report_done" }
  | { kind: "failed"; code: string };

export type SavedReport = {
  title: string;
  markdown: string;
  /** Sections printed as their plain text, and why. */
  fallback: Array<{ key: string; why: string }>;
  /** R-20: the route of each finding and job, and the flags resolved. */
  routes?: Array<{ unit: string; route: string; rule?: string }>;
};

/** The compact page list saved with the site facts (pipeline.ts). */
export type SitePageSummary = { url: string; title: string; text: string };

/** "28 November 2026", in Jakarta time. */
export function indonesianDate(at: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(at);
}

type Inputs = {
  facts: Fact[];
  nominations: Nomination[];
  pack: EvidencePack;
  tables: ReportTable[];
  tableMap: Map<string, ReportTable>;
  ownBrand: string;
  date: string;
};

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
  const volume = await getRecord<unknown>(db, orderId, "search-volume");
  const searchVolume = Array.isArray(volume)
    ? (volume as Array<{ keyword: string; volume: number | null }>)
    : [];
  const profiles =
    (await getRecord<
      Array<{
        name: string;
        own: boolean;
        profile: Record<string, unknown> | null;
      }>
    >(db, orderId, "profiles")) ?? [];
  const logos = await getRecord<{ read?: { logo?: LogoRead[] } }>(
    db,
    orderId,
    "logos",
  );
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
  const ownBrand =
    brands.brands.find((b) => b.pattern === brands.own)?.brand ?? intake.name;
  const readProfiles = profiles.map((p) =>
    readProfile(p.name, p.own, p.profile),
  );
  const facts = buildFactCatalog({
    clinic: intake.name,
    ownBrand,
    area: intake.area.name,
    date,
    questions,
    facts: counts.facts,
    site,
    profiles: readProfiles,
    searchVolume,
    logos: logos?.read?.logo ?? null,
    pageUrls: pages.map((p) => p.url),
  });
  const nominations = nominate({
    facts,
    find: factFinder(facts),
    clinic: intake.name,
    ownBrand,
    area: intake.area.name,
  });
  const about = (rule: string) => RULES.find((r) => r.id === rule)?.about ?? "";
  const pack = buildEvidencePack({
    clinic: intake.name,
    ownPattern: brands.own,
    area: intake.area.name,
    questions,
    facts,
    site,
    pages,
    ownProfile: profiles.find((p) => p.own)?.profile ?? null,
    chatgpt: await asks<ChatgptRaw>("chatgpt"),
    google: await asks<GoogleRaw>("google"),
    nominations: packNominations(nominations, about),
  });
  const tables = reportTables({
    clinic: intake.name,
    ownBrand,
    facts: counts.facts,
    questions,
    searchVolume,
    profiles: readProfiles,
  });
  return {
    facts,
    nominations,
    pack,
    tables,
    tableMap: new Map(tables.map((t) => [t.id, t])),
    ownBrand,
    date,
  };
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
 * Each section is saved as soon as it is checked. A section with no
 * readable answer is saved as `unchecked`, which counts as flagged
 * (R-12a); it is not asked again.
 */
async function checkBatch(
  deps: ReportStepDeps,
  orderId: string,
  kind: string,
  docs: DocSection[],
  document: string,
  wanted: number[],
  sources: (index: number) => { claims: string; tables: string },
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
  const started = Date.now();
  const results = await Promise.allSettled(
    batch.map(async (index) => {
      const r = await checkSection(deps.providers, {
        sections,
        index,
        ...sources(index),
        stage: "report",
        maxTokens: REPORT_LIMITS.checker.maxTokens,
      });
      if (r.unreadable >= CHECK_RUNS) (r as SavedCheck).unchecked = true;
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
): Promise<Map<number, SavedCheck>> {
  return new Map(
    (await listRecords<SavedCheck>(db, orderId, kind)).map((r) => [
      Number(r.item),
      r.body,
    ]),
  );
}

type Flag = { index: number; unit: string; text: string; findings: Finding[] };

/** Units flagged fatal or serious, with their section index and text. */
function flagged(document: string, list: Map<number, SavedCheck>): Flag[] {
  const sections = splitUnits(document);
  const out: Flag[] = [];
  for (const [index, check] of list)
    for (const [unit, findings] of flaggedUnits([check])) {
      const text =
        sections[index]?.units.find((u) => u.id === unit)?.text ?? "";
      out.push({ index, unit, text, findings });
    }
  return out;
}

/** R-12a: a flag blocks when both runs raise it or it is fatal (a number,
 * subject or source mismatch). */
export const isMaterial = (f: Flag) =>
  f.findings.some((x) => x.level === "fatal") ||
  new Set(f.findings.map((x) => x.run)).size >= CHECK_RUNS;

/** What the checker reads for one section (R-14 bounds its size): the
 * facts the section prints or rests on, then the clinic's own headline
 * facts, cut to the room left beside the section text and its tables. */
function checkerSources(
  facts: Fact[],
  ownBrand: string,
  d: DocSection,
  sectionText: string,
  tableMap: Map<string, ReportTable>,
): { claims: string; tables: string } {
  const tables = tablesForChecker(
    d.tables.map((id) => tableMap.get(id)).filter((t): t is ReportTable => !!t),
  );
  const ids = new Set(d.supportedBy);
  const picked = [
    ...facts.filter((f) => sectionText.includes(f.text) || ids.has(f.id)),
    ...facts.filter((f) => f.subject === ownBrand && !f.question),
  ];
  const room =
    REPORT_LIMITS.checkerInputChars -
    CHECKER_SYSTEM_CHARS -
    sectionText.length -
    tables.length -
    200;
  const lines: string[] = [];
  const seen = new Set<string>();
  let used = 0;
  for (const f of picked) {
    if (seen.has(f.id)) continue;
    const line = `${f.id}: ${f.text}`;
    if (used + line.length + 1 > room) break;
    seen.add(f.id);
    lines.push(line);
    used += line.length + 1;
  }
  return { claims: lines.join("\n"), tables };
}

type AnalystRecord = { text: string; cut: boolean; failed?: boolean };

/** One analyst call with its tries; null while a try is still to come. */
async function analystCall(
  deps: ReportStepDeps,
  orderId: string,
  kind: "analyst" | "reask",
  call: () => Promise<{ text: string; costUsd: number; cut: boolean }>,
): Promise<AnalystRecord | null> {
  const saved = await getRecord<AnalystRecord>(deps.db, orderId, kind);
  if (saved) return saved;
  const tries = await recordItems(deps.db, orderId, `${kind}-error`);
  if (tries.length >= REPORT_LIMITS[kind].tries) {
    const gaveUp = { text: "", cut: true, failed: true };
    await putRecord(deps.db, { orderId, kind, body: gaveUp, now: deps.now() });
    return gaveUp;
  }
  const started = Date.now();
  try {
    const a = await call();
    const body = { text: a.text, cut: a.cut };
    await putRecord(deps.db, {
      orderId,
      kind,
      body,
      costUsd: a.costUsd,
      ms: Date.now() - started,
      now: deps.now(),
    });
    return body;
  } catch (error) {
    await putRecord(deps.db, {
      orderId,
      kind: `${kind}-error`,
      item: String(tries.length + 1),
      body: {
        error: error instanceof Error ? error.message.slice(0, 300) : "error",
      },
      now: deps.now(),
    });
    return null;
  }
}

/** R-10.1: the smaller shape for the missing units only. */
function reaskPrompt(units: Units, pack: EvidencePack): string {
  const lack = missing(units);
  const kept = units.findings.map((f) => `${f.id}: ${f.title}`).join("\n");
  return [
    "Your first answer was cut or partly invalid. Give ONLY what is missing, very short: one sentence per text field, the same rules (slots, evidence ids, strength markers).",
    lack.findings ? "- findings: at least three." : "",
    lack.priority ? "- priority: the top finding and why, one sentence." : "",
    lack.jobs
      ? `- jobs: ${lack.jobs} more, distinct from the kept ones, each resting on a finding id below or a nominated finding (N1, ...).`
      : "",
    "",
    "Findings already kept:",
    kept || "(none)",
    "",
    "Jobs already kept:",
    units.jobs.map((j) => `- ${j.title}`).join("\n") || "(none)",
    "",
    "Evidence pack:",
    analystUser(pack),
  ]
    .filter((l) => l !== "")
    .join("\n");
}

/** R-12: what a flagged unit section becomes. Returns the new units, or
 * null when the flagged unit cannot be replaced. */
function replaceFlagged(
  units: Units,
  key: string,
  text: string,
  rules: Units,
): Units | null {
  const lower = (s: string) => s.toLowerCase();
  const inText = (s: string) =>
    !!s && lower(text).includes(lower(s).slice(0, 60));
  const ruleFinding = (id: string) => rules.findings.find((f) => f.id === id);
  if (key.startsWith("temuan-")) {
    const rank = Number(key.slice("temuan-".length));
    const sorted = [...units.findings].sort((a, b) => a.rank - b.rank);
    const f = sorted[rank - 1];
    if (!f) return null;
    const r = f.route === "rule" ? undefined : ruleFinding(f.id);
    if (r)
      return {
        ...units,
        findings: units.findings.map((x) =>
          x.id === f.id
            ? { ...r, rank: f.rank, route: "rule", rule: r.rule }
            : x,
        ),
      };
    const needed =
      units.priority?.finding === f.id ||
      units.jobs.some((j) => j.findings.every((id) => id === f.id));
    return needed
      ? null
      : { ...units, findings: units.findings.filter((x) => x.id !== f.id) };
  }
  if (key === "ringkasan") {
    if (units.priority?.route === "rule" || !rules.priority) return null;
    const without: Units = { ...units, priority: null };
    const next = fill(
      without,
      {
        findings: rules.findings,
        priority: rules.priority,
        jobs: [],
        not_now: [],
        attachments: [],
      },
      "rule",
    );
    return next.priority ? next : null;
  }
  if (key === "pekerjaan") {
    const bad = units.jobs.filter(
      (j) => j.route !== "rule" && (inText(j.title) || inText(j.what)),
    );
    if (!bad.length) return null;
    const kept = { ...units, jobs: units.jobs.filter((j) => !bad.includes(j)) };
    const next = fill(
      kept,
      {
        findings: rules.findings,
        priority: null,
        jobs: rules.jobs,
        not_now: [],
        attachments: [],
      },
      "rule",
    );
    return next.jobs.length === units.jobs.length ? next : null;
  }
  if (key === "hal_kecil") {
    const sorted = [...units.findings].sort((a, b) => a.rank - b.rank);
    const small = sorted.slice(5).filter((f) => inText(f.title));
    return small.length
      ? {
          ...units,
          findings: units.findings.filter((f) => !small.includes(f)),
        }
      : null;
  }
  if (key === "jangan_dulu")
    return { ...units, not_now: units.not_now.filter((n) => !inText(n.text)) };
  if (key === "lampiran")
    return {
      ...units,
      attachments: units.attachments.filter(
        (a) => !inText(a.title) && !inText(a.text),
      ),
    };
  return null;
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
  const passed = deps.rulesPassed ?? AC01_PASSED;
  const late = deps.now().getTime() - startedAt.getTime() >= SWITCH_AFTER_MS;
  const base = { klinik: inputs.ownBrand, area: intake.area.name };
  const rules = fillFromRules(
    fromAnalyst(
      { findings: [], priority: null, jobs: [], not_now: [], attachments: [] },
      false,
    ),
    inputs.nominations,
    new Set(inputs.nominations.map((n) => n.rule)),
    base,
  );

  // 1. The pack, after the worst case is known to fit (R-14).
  if (!(await getRecord(db, orderId, "pack"))) {
    const worst = reportWorstCaseUsd({ packChars: inputs.pack.chars });
    const room = await orderRoomUsd(db, orderId);
    if (room !== null && room < worst) {
      await save("pack-refused", { worstUsd: worst, roomUsd: room });
      return { kind: "failed", code: "report_budget_short" };
    }
    await save("pack", {
      pack: inputs.pack,
      rulesVersion: RULES_VERSION,
      nominations: inputs.nominations.map((n, i) => ({
        id: nominationId(i),
        rule: n.rule,
        version: n.version,
      })),
      worstUsd: worst,
    });
    return { kind: "progress", did: "pack" };
  }

  // 2. The analyst.
  const facts = inputs.facts;
  const read = (text: string) =>
    readAnalystAnswer(text, { facts, excerpts: inputs.pack.excerpts });
  let analyst = await getRecord<AnalystRecord>(db, orderId, "analyst");
  if (!analyst && !late) {
    analyst = await analystCall(deps, orderId, "analyst", () =>
      deps.providers.analyst({
        system: ANALYST_SYSTEM,
        user: analystUser(inputs.pack),
        maxTokens: REPORT_LIMITS.analyst.maxTokens,
        stage: "report",
        purpose: "analyst",
      }),
    );
    return { kind: "progress", did: analyst ? "analyst" : "analyst-retry" };
  }
  const first = analyst ? read(analyst.text) : null;
  let units = fromAnalyst(
    first?.answer ?? {
      findings: [],
      priority: null,
      jobs: [],
      not_now: [],
      attachments: [],
    },
    !!analyst?.cut,
  );

  // 3. The re-ask, for what is missing.
  const lack = missing(units);
  const needsMore = lack.findings || lack.priority || lack.jobs > 0;
  let reask = await getRecord<AnalystRecord>(db, orderId, "reask");
  if (needsMore && !reask && !late && !analyst?.failed) {
    const snapshot = units;
    reask = await analystCall(deps, orderId, "reask", () =>
      deps.providers.analyst({
        system: ANALYST_SYSTEM,
        user: reaskPrompt(snapshot, inputs.pack),
        maxTokens: REPORT_LIMITS.reask.maxTokens,
        stage: "report",
        purpose: "reask",
        effort: "low",
      }),
    );
    return { kind: "progress", did: reask ? "reask" : "reask-retry" };
  }
  if (reask && !reask.failed)
    units = fill(units, read(reask.text).answer, "reask");

  // 4. The units, with the rule fill, and the code acceptance test.
  let saved = await getRecord<{ units: Units; problems: string[] }>(
    db,
    orderId,
    "units",
  );
  if (!saved) {
    const filled = fillFromRules(units, inputs.nominations, passed, base);
    const problems = acceptanceProblems(filled);
    saved = { units: filled, problems };
    await save("units", {
      ...saved,
      rejected: [
        ...(first?.rejected ?? []),
        ...(reask && !reask.failed ? read(reask.text).rejected : []),
      ],
      late,
    });
    if (problems.length) return { kind: "failed", code: "report_cannot_pass" };
    return { kind: "progress", did: "units" };
  }
  if (saved.problems.length)
    return { kind: "failed", code: "report_cannot_pass" };
  units = saved.units;

  const docFor = (u: Units) =>
    unitsDoc({
      clinic: intake.name,
      area: intake.area.name,
      date: inputs.date,
      facts,
      units: u,
    });
  const docs = docFor(units);
  const sourcesFor =
    (list: DocSection[], textOf: (d: DocSection) => string) => (i: number) =>
      checkerSources(
        facts,
        inputs.ownBrand,
        list[i],
        textOf(list[i]),
        inputs.tableMap,
      );

  // 5. The draft.
  let draft = await getRecord<{
    texts: Record<string, string>;
    fallback: Array<{ key: string; why: string }>;
  }>(db, orderId, "draft");
  if (!draft) {
    const started = Date.now();
    let cost = 0;
    const fallback: Array<{ key: string; why: string }> = [];
    const written = await pool(docs, WRITER_CONCURRENCY, async (d) => {
      if (!d.restyle || late) return d.plain;
      const tables = d.tables
        .map((id) => inputs.tableMap.get(id))
        .filter((t): t is ReportTable => !!t);
      try {
        const answer = await deps.providers.chat({
          model: WRITER_MODEL,
          system: WRITER_SYSTEM,
          user: writerPrompt(
            d,
            "(semua fakta sudah ada di teks sumber)",
            tables,
          ),
          maxTokens: REPORT_LIMITS.writer.maxTokens,
          stage: "report",
          purpose: "write",
        });
        cost += answer.costUsd;
        const text = cleanWriterText(answer.text, d.heading);
        const bad = writerNumberProblems(text, [
          d.plain,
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
  const document = assemble(docs, texts, inputs.tableMap, true);

  // 6. The check.
  const all = docs.map((_, i) => i);
  if (
    !(await checkBatch(
      deps,
      orderId,
      "check",
      docs,
      document,
      all,
      sourcesFor(docs, (d) => texts.get(d.key) ?? d.plain),
    ))
  )
    return { kind: "progress", did: "check" };
  const checked = await checks(db, orderId, "check");

  // 7. One fix round.
  let fix = await getRecord<{
    units: Units;
    texts: Record<string, string>;
    fallback: Array<{ key: string; why: string }>;
    blocked: string[];
    logged: Array<{ key: string; unit: string; reason: string }>;
  }>(db, orderId, "fix");
  if (!fix) {
    const flags = flagged(document, checked);
    let next = units;
    const nextTexts = { ...draft.texts };
    const fallback = [...draft.fallback];
    const blocked: string[] = [];
    const logged: Array<{ key: string; unit: string; reason: string }> = [];
    const toPlain = (d: DocSection, why: string) => {
      if (nextTexts[d.key] !== d.plain) fallback.push({ key: d.key, why });
      nextTexts[d.key] = d.plain;
    };
    for (const [index, check] of checked)
      if (check.unchecked)
        toPlain(docs[index], "the checker could not read it");
    for (const f of flags) {
      const d = docs[f.index];
      // Writer text that drew a flag goes back to the plain text.
      if (d.restyle && nextTexts[d.key] !== d.plain) {
        toPlain(d, "flagged after the writer");
        continue;
      }
      if (FACT_SECTIONS.has(d.key) || !isMaterial(f)) {
        logged.push({
          key: d.key,
          unit: f.unit,
          reason: f.findings
            .map((x) => x.reason)
            .join(" / ")
            .slice(0, 300),
        });
        continue;
      }
      const replaced = replaceFlagged(next, d.key, f.text, rules);
      if (replaced) next = replaced;
      else blocked.push(`${d.key}: ${f.text.slice(0, 120)}`);
    }
    // Sections whose units changed print their new plain text.
    const after = docFor(next);
    for (const d of after)
      if (docs.find((x) => x.key === d.key)?.plain !== d.plain)
        nextTexts[d.key] = d.plain;
    fix = { units: next, texts: nextTexts, fallback, blocked, logged };
    await save("fix", fix);
    return { kind: "progress", did: "fix" };
  }

  // 8. The recheck of what changed, and the final decision.
  const finalDocs = docFor(fix.units);
  const finalTexts = new Map(
    finalDocs.map((d) => [d.key, fix.texts[d.key] ?? d.plain]),
  );
  const finalDocument = assemble(finalDocs, finalTexts, inputs.tableMap, true);
  const checkedText = new Map(
    docs.map((d) => [d.key, `${d.heading}\n${texts.get(d.key) ?? d.plain}`]),
  );
  // Only interpretation sections are checked again: a fact section that
  // drew a flag now prints its code text, which R-12a lets through.
  const changed = finalDocs
    .map((d, i) => ({ d, i }))
    .filter(
      ({ d }) =>
        !FACT_SECTIONS.has(d.key) &&
        (checkedText.get(d.key) !==
          `${d.heading}\n${finalTexts.get(d.key) ?? d.plain}` ||
          [...checked].some(
            ([index, c]) => c.unchecked && docs[index].key === d.key,
          )),
    )
    .map(({ i }) => i);
  if (
    changed.length &&
    !(await checkBatch(
      deps,
      orderId,
      "recheck",
      finalDocs,
      finalDocument,
      changed,
      sourcesFor(finalDocs, (d) => finalTexts.get(d.key) ?? d.plain),
    ))
  )
    return { kind: "progress", did: "recheck" };
  const rechecked = await checks(db, orderId, "recheck");
  const stillBlocked = [...fix.blocked];
  for (const [index, c] of rechecked)
    if (c.unchecked) stillBlocked.push(`${finalDocs[index].key}: unreadable`);
  for (const f of flagged(finalDocument, rechecked)) {
    const d = finalDocs[f.index];
    if (!FACT_SECTIONS.has(d.key) && isMaterial(f))
      stillBlocked.push(`${d.key}: ${f.text.slice(0, 120)}`);
  }
  if (stillBlocked.length) {
    await save("report-blocked", { blocked: stillBlocked });
    return { kind: "failed", code: "report_flagged" };
  }

  // 9. The report.
  const report: SavedReport = {
    title: finalDocs[0].plain.split("\n")[0].replace(/^#\s*/, ""),
    markdown: assemble(finalDocs, finalTexts, inputs.tableMap, false),
    fallback: fix.fallback,
    routes: [
      ...fix.units.findings.map((f) => ({
        unit: f.id,
        route: f.route,
        rule: f.rule,
      })),
      ...(fix.units.priority
        ? [{ unit: "priority", route: fix.units.priority.route }]
        : []),
      ...fix.units.jobs.map((j, i) => ({
        unit: `job-${i + 1}`,
        route: j.route,
        rule: j.rule,
      })),
    ],
  };
  await save("report", report);
  return { kind: "report_done" };
}

export { ruleUnits };

/** R-20: the founder's one line for an order: the route mix of its
 * findings and jobs, its cost and its time. */
export async function routeLine(
  db: SpendDb,
  orderId: string,
  startedAt: Date,
  now: Date,
): Promise<string> {
  const units =
    (await getRecord<{ units: Units }>(db, orderId, "fix"))?.units ??
    (await getRecord<{ units: Units }>(db, orderId, "units"))?.units;
  const count = new Map<string, number>();
  for (const u of [...(units?.findings ?? []), ...(units?.jobs ?? [])])
    count.set(u.route, (count.get(u.route) ?? 0) + 1);
  const mix = [...count].map(([r, n]) => `${r} ${n}`).join(", ") || "none yet";
  const spent = await orderSpentUsd(db, orderId).catch(() => 0);
  const minutes = Math.round((now.getTime() - startedAt.getTime()) / 60_000);
  return `Route (findings and jobs): ${mix}; rules v${RULES_VERSION}. Cost USD ${spent.toFixed(2)}. Time ${minutes} min.`;
}
