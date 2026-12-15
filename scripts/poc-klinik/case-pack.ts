import {
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { answerText, hostOf } from "../../src/lib/clinic-report/answer-text";
import type {
  Ask,
  BrandPattern,
  ChatgptRaw,
  GoogleRaw,
  ReportQuestion,
} from "../../src/lib/clinic-report/count";
import type { KasusCek } from "../../src/lib/clinic-report/cek-fakta";
import type { HalamanSitus } from "../../src/lib/clinic-report/emas/halaman";
import {
  buildSearchIndex,
  shortUrl,
} from "../../src/lib/clinic-report/evidence-table";
import {
  buildFactBook,
  COUNTING_RULE,
  type FactBook,
  type NameForms,
} from "../../src/lib/clinic-report/fact-book";
import {
  intakeAnswersText,
  parseClinicIntake,
  type ClinicIntake,
} from "../../src/lib/clinic-report/intake";
import type { NameFormsRecord } from "../../src/lib/clinic-report/name-forms";
import {
  cleanText,
  QUESTION_ORDER,
  type ProfileRow,
  type ReadPage,
} from "../../src/lib/clinic-report/recipe-evidence";
import {
  assertNoCutRows,
  parseWranglerResults,
  sanitizeOrderRow,
  type CleanPageLine,
  type WranglerRow,
} from "./prepare";

export const MAX_CASE_PACK_BYTES = 100 * 1024; // 102,400 bytes UTF-8 hard limit

export interface CasePackQuestionRow {
  code: string;
  text: string;
  named: boolean;
  chatgptOwn: string;
  googleOwn: string;
  googleShown: string;
  topBrandsChatgpt: string[];
  topSitesChatgpt: string[];
}

export interface CasePackBrandRow {
  brand: string;
  chatgptUnnamed: number;
  chatgptUnnamedDenom: number;
  chatgptQuestions: number;
  googleUnnamed: number;
  googleUnnamedDenom: number;
}

export interface CasePackSiteRow {
  host: string;
  chatgptAnswers: number;
  chatgptDenom: number;
  googleAnswers: number;
  googleDenom: number;
}

export interface CasePackProfileSummary {
  id: string;
  name: string;
  own: boolean;
  status: "terambil" | "gagal";
  title?: string;
  rating?: number | null;
  reviews?: number | null;
  address?: string;
}

export interface CasePackEvidenceItem {
  id: string;
  kind: "chatgpt" | "google" | "halaman" | "profil";
  label: string;
  status: string;
  url?: string;
  citedHosts?: string[];
  excerpt: string;
}

export interface CasePack {
  version: 1;
  orderId: string;
  countingRule: number;
  clinic: {
    name: string;
    website: string;
    host: string;
    area: string;
  };
  intakeText: string;
  hasDecision: boolean;
  askedDates: string[];
  ownNameForms: string[];
  nameFormsSource: "name-forms" | "brands-own";
  summaryCounts: {
    questionsTotal: number;
    questionsUnnamed: number;
    questionsNamed: number;
    chatgptUnnamedOwn: string;
    chatgptNamedOwn: string;
    googleUnnamedShown: string;
    googleUnnamedOwn: string;
    googleNamedShown: string;
    googleNamedOwn: string;
    sitePagesTotal: number;
    recipePagesTotal: number;
  };
  questions: CasePackQuestionRow[];
  brands: CasePackBrandRow[];
  sites: CasePackSiteRow[];
  profiles: CasePackProfileSummary[];
  catalog: CasePackEvidenceItem[];
}

export interface EvidenceStoreItem {
  id: string;
  kind: "chatgpt" | "google" | "halaman" | "profil";
  label: string;
  status: string;
  url?: string;
  text: string;
}

export type EvidenceStore = Record<string, EvidenceStoreItem>;

function formatIndonesianDate(date: Date): string {
  const months = [
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember",
  ];
  // Jakarta UTC+7
  const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return `${wib.getUTCDate()} ${months[wib.getUTCMonth()]} ${wib.getUTCFullYear()}`;
}

function readExportRows(exportDir: string, kind: string, required = true): WranglerRow[] {
  const p = join(exportDir, `${kind}.json`);
  if (!existsSync(p)) {
    if (required) throw new Error(`Berkas wajib tidak ditemukan: ${p}`);
    return [];
  }
  const rows = parseWranglerResults<WranglerRow>(readFileSync(p, "utf8"), p);
  assertNoCutRows(rows, p);
  return rows.sort(
    (a, b) =>
      (a.created_at ?? "").localeCompare(b.created_at ?? "") ||
      (a.item ?? "").localeCompare(b.item ?? ""),
  );
}

async function readCleanPagesNdjson(ndjsonPath: string): Promise<HalamanSitus[]> {
  if (!existsSync(ndjsonPath)) {
    throw new Error(`Berkas pages-clean.ndjson tidak ditemukan: ${ndjsonPath}`);
  }
  const pages: HalamanSitus[] = [];
  const rl = createInterface({
    input: createReadStream(ndjsonPath, { encoding: "utf8" }),
    crlfDelay: Infinity,
  });
  for await (const rawLine of rl) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const parsed = JSON.parse(trimmed) as CleanPageLine;
    if (parsed.page && typeof parsed.page.url === "string") {
      pages.push(parsed.page);
    }
  }
  return pages;
}

function xyText(book: FactBook, key: string): string {
  const f = book.facts[key];
  if (!f) return "-";
  if (f.y === 0) return "Ringkasan tidak muncul";
  return `${f.x} dari ${f.y}`;
}

function citedHostsOfChatgpt(raw: ChatgptRaw | null): string[] {
  if (!raw) return [];
  const t = answerText(raw.markdown);
  const hosts = new Set<string>();
  for (const u of [...t.urls, ...(raw.sources ?? []).map((s) => s.url ?? "")]) {
    const h = hostOf(u);
    if (h) hosts.add(h);
  }
  return [...hosts].sort();
}

function citedHostsOfGoogle(raw: GoogleRaw | null): string[] {
  if (!raw) return [];
  const hosts = new Set<string>();
  for (const item of raw.items ?? []) {
    if (item.type !== "ai_overview") continue;
    const t = answerText(item.markdown);
    for (const u of t.urls) {
      const h = hostOf(u);
      if (h) hosts.add(h);
    }
    const refs =
      (item.references as Array<{ url?: string }> | undefined) ?? [];
    for (const r of refs) {
      const h = hostOf(r.url ?? "");
      if (h) hosts.add(h);
    }
  }
  return [...hosts].sort();
}

function topFactPrefix(
  book: FactBook,
  prefix: string,
  limit: number,
): Array<{ name: string; x: number; y: number }> {
  return Object.entries(book.facts)
    .filter(([k, v]) => k.startsWith(prefix) && v.x > 0)
    .map(([k, v]) => ({ name: k.slice(prefix.length), x: v.x, y: v.y }))
    .sort((a, b) => b.x - a.x || a.name.localeCompare(b.name))
    .slice(0, limit);
}

function compactExcerpt(text: string, maxChars: number): string {
  const flat = cleanText(text).replace(/\s+/g, " ").trim();
  if (flat.length <= maxChars) return flat;
  return `${flat.slice(0, Math.max(0, maxChars - 1)).trimEnd()}…`;
}

function fitCasePackToLimit(pack: CasePack): { json: string; bytes: number } {
  let json = JSON.stringify(pack);
  let bytes = Buffer.byteLength(json, "utf8");
  if (bytes <= MAX_CASE_PACK_BYTES) return { json, bytes };

  // Progressively trim catalog excerpts and drop lowest-priority non-fetched items
  const excerptBudgets = [220, 140, 80, 40, 0];
  for (const limit of excerptBudgets) {
    for (const item of pack.catalog) {
      if (item.excerpt.length > limit) {
        item.excerpt = limit === 0 ? "" : compactExcerpt(item.excerpt, limit);
      }
      if (item.citedHosts && item.citedHosts.length > 5) {
        item.citedHosts = item.citedHosts.slice(0, 5);
      }
    }
    json = JSON.stringify(pack);
    bytes = Buffer.byteLength(json, "utf8");
    if (bytes <= MAX_CASE_PACK_BYTES) return { json, bytes };
  }

  // Drop tidak_muncul / gagal items from catalog if still over 100 KB
  pack.catalog = pack.catalog.filter((c) => c.status === "terambil");
  pack.sites = pack.sites.slice(0, 20);
  pack.brands = pack.brands.slice(0, 15);
  json = JSON.stringify(pack);
  bytes = Buffer.byteLength(json, "utf8");
  if (bytes <= MAX_CASE_PACK_BYTES) return { json, bytes };

  // Final proportional cap on catalog count while preserving H-* and P-* and round-1 C/G
  pack.catalog = pack.catalog.filter(
    (c) =>
      c.kind === "halaman" ||
      c.kind === "profil" ||
      c.id.endsWith("-1") ||
      c.id.endsWith("-2"),
  );
  json = JSON.stringify(pack);
  bytes = Buffer.byteLength(json, "utf8");
  if (bytes > MAX_CASE_PACK_BYTES) {
    throw new Error(
      `case-pack.json masih melebihi batas keras ${MAX_CASE_PACK_BYTES} byte (${bytes} byte).`,
    );
  }
  return { json, bytes };
}

export async function buildCaseArtifacts(input: {
  exportDir: string;
  outDir: string;
}): Promise<{
  casePack: CasePack;
  casePackBytes: number;
  evidenceStore: EvidenceStore;
  cekKasus: KasusCek;
  paths: {
    casePackPath: string;
    evidenceStorePath: string;
    cekKasusPath: string;
  };
}> {
  const { exportDir, outDir } = input;
  mkdirSync(outDir, { recursive: true });

  // 1. Order (strict allowlist sanitization so PII never leaks even on raw exports)
  const orderPath = join(exportDir, "order.json");
  const rawOrders = parseWranglerResults<Record<string, unknown>>(
    readFileSync(orderPath, "utf8"),
    orderPath,
  );
  if (!rawOrders.length) throw new Error(`order.json kosong di ${exportDir}`);
  const order = sanitizeOrderRow(rawOrders[0]);
  const intake: ClinicIntake | null = parseClinicIntake(order.intake_json);
  if (!intake) {
    throw new Error(`intake_json pesanan ${order.id} bukan pesanan klinik yang valid.`);
  }

  // 2. Questions, asks, brands, name-forms, profiles, recipe-pages, site-map
  const qRows = readExportRows(exportDir, "questions", true);
  const questions = (
    JSON.parse(qRows[0].body) as { questions: ReportQuestion[] }
  ).questions;
  if (!questions?.length) throw new Error(`Pesanan ${order.id} tidak punya pertanyaan.`);

  const parseAsks = <T>(kind: string): { asks: Ask<T>[]; createdAts: string[] } => {
    const rows = readExportRows(exportDir, kind, true);
    const createdAts: string[] = [];
    const asks = rows.map((r) => {
      if (r.created_at) createdAts.push(r.created_at);
      const [code, rep] = r.item.split("-");
      return {
        code,
        repeat: Number(rep),
        result: (JSON.parse(r.body) as { result?: T | null }).result ?? null,
      };
    });
    return { asks, createdAts };
  };

  const cg = parseAsks<ChatgptRaw>("ask-chatgpt");
  const gg = parseAsks<GoogleRaw>("ask-google");

  const brandRows = readExportRows(exportDir, "brands", true);
  const brandsData = JSON.parse(brandRows[0].body) as {
    own: string;
    brands: BrandPattern[];
  };

  const nfRows = readExportRows(exportDir, "name-forms", false);
  const nameFormsRec = nfRows.length
    ? (JSON.parse(nfRows[0].body) as NameFormsRecord)
    : null;
  const own: NameForms = nameFormsRec?.own ?? {
    brand: intake.name,
    forms: [brandsData.own],
  };
  const ownDisplayForms = nameFormsRec
    ? [
        ...new Set(
          (nameFormsRec.classes ?? [])
            .filter((c) => c.class === "klinik_ini")
            .map((c) => c.name),
        ),
      ]
    : [intake.name];

  const competitors: NameForms[] = brandsData.brands
    .filter((b) => b.pattern !== brandsData.own)
    .map((b) => ({ brand: b.brand, forms: [b.pattern] }));

  const profileRows = readExportRows(exportDir, "profiles", false);
  const profiles: ProfileRow[] = profileRows.length
    ? (JSON.parse(profileRows[0].body) as ProfileRow[])
    : [];

  const recipePagesRows = readExportRows(exportDir, "recipe-pages", false);
  const recipeUrls: string[] = recipePagesRows.length
    ? ((JSON.parse(recipePagesRows[0].body) as { urls?: string[] }).urls ?? [])
    : [];
  const recipePageRows = readExportRows(exportDir, "recipe-page", false);
  const readPageMap = new Map<string, string | null>();
  for (const r of recipePageRows) {
    readPageMap.set(
      r.item,
      (JSON.parse(r.body) as { markdown?: string | null }).markdown ?? null,
    );
  }
  const pages: ReadPage[] = recipeUrls.map((url) => ({
    url,
    markdown: readPageMap.get(url) ?? null,
  }));

  const siteMapRows = readExportRows(exportDir, "site-map", false);
  const siteMap: string[] = siteMapRows.length
    ? ((JSON.parse(siteMapRows[0].body) as { pages?: string[] }).pages ?? [])
    : [];

  // 3. Stream clean crawled pages via node:readline (never touches 25 MB page.json)
  const sitePages = await readCleanPagesNdjson(
    join(exportDir, "pages-clean.ndjson"),
  );

  // 4. Build code-owned FactBook + SearchIndex (full, untruncated for cekFakta)
  const book = buildFactBook({
    questions,
    chatgpt: cg.asks,
    google: gg.asks,
    own,
    competitors,
    pages,
    profiles,
  });

  const index = buildSearchIndex({
    table: book.evidence,
    chatgpt: cg.asks,
    google: gg.asks,
    profiles,
    pages,
    sitePages,
  });

  const note = intake.answers?.decision?.note;
  const cekKasus: KasusCek = {
    clinic: intake.name,
    website: intake.website,
    questions,
    book,
    index,
    profiles,
    own,
    brands: brandsData.brands.filter((b) => b.pattern !== brandsData.own),
    jawaban: { chatgpt: cg.asks, google: gg.asks },
    teksLain: note ? [{ label: "masukan pengelola klinik", text: note }] : [],
    alamatLain: siteMap,
  };

  // 5. Evidence store (clean full text per evidence ID)
  const evidenceStore: EvidenceStore = {};
  for (const row of Object.values(book.evidence)) {
    evidenceStore[row.id] = {
      id: row.id,
      kind: row.kind,
      label: row.label,
      status: row.status,
      ...(row.url ? { url: row.url } : {}),
      text: row.text,
    };
  }

  // 6. Build compact CasePack (≤ 100 KB UTF-8)
  const orderedCodes = QUESTION_ORDER.filter((c) =>
    questions.some((q) => q.code === c),
  );
  for (const q of questions) {
    if (!orderedCodes.includes(q.code)) orderedCodes.push(q.code);
  }
  const qMap = new Map(questions.map((q) => [q.code, q]));

  const questionRows: CasePackQuestionRow[] = orderedCodes.map((code) => {
    const q = qMap.get(code)!;
    const topB = topFactPrefix(book, `chatgpt.${code}.merek:`, 4).map(
      (b) => `${b.name} (${b.x}/${b.y})`,
    );
    const topS = topFactPrefix(book, `chatgpt.${code}.situs:`, 4).map(
      (s) => `${s.name} (${s.x}/${s.y})`,
    );
    return {
      code,
      text: q.text,
      named: q.named,
      chatgptOwn: xyText(book, `chatgpt.${code}.sendiri`),
      googleOwn: xyText(book, `google.${code}.sendiri`),
      googleShown: xyText(book, `google.${code}.muncul`),
      topBrandsChatgpt: topB,
      topSitesChatgpt: topS,
    };
  });

  const cgUnnamedBrands = topFactPrefix(book, "chatgpt.tanpa_nama.merek:", 20);
  const brandRowsPack: CasePackBrandRow[] = cgUnnamedBrands.map((b) => {
    const gFact = book.facts[`google.tanpa_nama.merek:${b.name}`];
    let qCount = 0;
    for (const q of questions) {
      if (q.named) continue;
      if ((book.facts[`chatgpt.${q.code}.merek:${b.name}`]?.x ?? 0) > 0) {
        qCount += 1;
      }
    }
    return {
      brand: b.name,
      chatgptUnnamed: b.x,
      chatgptUnnamedDenom: b.y,
      chatgptQuestions: qCount,
      googleUnnamed: gFact?.x ?? 0,
      googleUnnamedDenom: gFact?.y ?? 0,
    };
  });
  // Ensure clinic itself appears in brand comparison table
  const ownCg = book.facts["chatgpt.tanpa_nama.sendiri"];
  const ownGg = book.facts["google.tanpa_nama.sendiri"];
  const ownQCount = book.facts["chatgpt.tanpa_nama.pertanyaan_sendiri"]?.x ?? 0;
  brandRowsPack.push({
    brand: `${intake.name} (klinik Anda)`,
    chatgptUnnamed: ownCg?.x ?? 0,
    chatgptUnnamedDenom: ownCg?.y ?? 0,
    chatgptQuestions: ownQCount,
    googleUnnamed: ownGg?.x ?? 0,
    googleUnnamedDenom: ownGg?.y ?? 0,
  });

  const cgSites = topFactPrefix(book, "chatgpt.tanpa_nama.situs:", 25);
  const siteRowsPack: CasePackSiteRow[] = cgSites.map((s) => {
    const gf = book.facts[`google.tanpa_nama.situs:${s.name}`];
    return {
      host: s.name,
      chatgptAnswers: s.x,
      chatgptDenom: s.y,
      googleAnswers: gf?.x ?? 0,
      googleDenom: gf?.y ?? 0,
    };
  });

  const profileSummaries: CasePackProfileSummary[] = profiles.map((p, idx) => {
    const ratingObj = p.profile?.rating as
      | { value?: number; votes_count?: number }
      | undefined;
    return {
      id: `P-${idx + 1}`,
      name: p.name,
      own: p.own,
      status: p.profile ? "terambil" : "gagal",
      ...(typeof p.profile?.title === "string" ? { title: p.profile.title } : {}),
      rating: typeof ratingObj?.value === "number" ? ratingObj.value : null,
      reviews:
        typeof ratingObj?.votes_count === "number" ? ratingObj.votes_count : null,
      ...(typeof p.profile?.address === "string"
        ? { address: p.profile.address }
        : {}),
    };
  });

  const cgHostMap = new Map<string, string[]>();
  for (const a of cg.asks) {
    cgHostMap.set(`C-${a.code}-${a.repeat}`, citedHostsOfChatgpt(a.result));
  }
  const ggHostMap = new Map<string, string[]>();
  for (const a of gg.asks) {
    ggHostMap.set(`G-${a.code}-${a.repeat}`, citedHostsOfGoogle(a.result));
  }

  const catalog: CasePackEvidenceItem[] = Object.values(book.evidence).map(
    (row) => {
      const hosts =
        row.kind === "chatgpt"
          ? cgHostMap.get(row.id)
          : row.kind === "google"
            ? ggHostMap.get(row.id)
            : undefined;
      return {
        id: row.id,
        kind: row.kind,
        label: row.label,
        status: row.status,
        ...(row.url ? { url: shortUrl(row.url) } : {}),
        ...(hosts && hosts.length ? { citedHosts: hosts } : {}),
        excerpt: row.status === "terambil" ? compactExcerpt(row.text, 240) : "",
      };
    },
  );

  const allDates = [...cg.createdAts, ...gg.createdAts]
    .filter((d) => !Number.isNaN(Date.parse(d)))
    .sort()
    .map((d) => formatIndonesianDate(new Date(d)));
  const askedDates = [...new Set(allDates)];
  if (!askedDates.length && order.started_at) {
    askedDates.push(formatIndonesianDate(new Date(order.started_at)));
  }

  const ggUnnamedShown = questions
    .filter((q) => !q.named)
    .reduce((acc, q) => {
      const f = book.facts[`google.${q.code}.muncul`];
      return { x: acc.x + (f?.x ?? 0), y: acc.y + (f?.y ?? 0) };
    }, { x: 0, y: 0 });
  const ggNamedShown = questions
    .filter((q) => q.named)
    .reduce((acc, q) => {
      const f = book.facts[`google.${q.code}.muncul`];
      return { x: acc.x + (f?.x ?? 0), y: acc.y + (f?.y ?? 0) };
    }, { x: 0, y: 0 });

  const casePack: CasePack = {
    version: 1,
    orderId: order.id,
    countingRule: COUNTING_RULE,
    clinic: {
      name: intake.name,
      website: intake.website,
      host: hostOf(intake.website),
      area: intake.area.name,
    },
    intakeText: intakeAnswersText(intake.answers, intake.area.name),
    hasDecision: !!intake.answers?.decision,
    askedDates,
    ownNameForms: ownDisplayForms.length ? ownDisplayForms : [intake.name],
    nameFormsSource: nameFormsRec ? "name-forms" : "brands-own",
    summaryCounts: {
      questionsTotal: questions.length,
      questionsUnnamed: questions.filter((q) => !q.named).length,
      questionsNamed: questions.filter((q) => q.named).length,
      chatgptUnnamedOwn: xyText(book, "chatgpt.tanpa_nama.sendiri"),
      chatgptNamedOwn: xyText(book, "chatgpt.bernama.sendiri"),
      googleUnnamedShown: `${ggUnnamedShown.x} dari ${ggUnnamedShown.y}`,
      googleUnnamedOwn: xyText(book, "google.tanpa_nama.sendiri"),
      googleNamedShown: `${ggNamedShown.x} dari ${ggNamedShown.y}`,
      googleNamedOwn: xyText(book, "google.bernama.sendiri"),
      sitePagesTotal: sitePages.length,
      recipePagesTotal: pages.length,
    },
    questions: questionRows,
    brands: brandRowsPack,
    sites: siteRowsPack,
    profiles: profileSummaries,
    catalog,
  };

  const { json: packJson, bytes: casePackBytes } = fitCasePackToLimit(casePack);
  const casePackPath = join(outDir, "case-pack.json");
  const evidenceStorePath = join(outDir, "evidence-store.json");
  const cekKasusPath = join(outDir, "cek-kasus.json");

  writeFileSync(casePackPath, packJson, "utf8");
  writeFileSync(evidenceStorePath, JSON.stringify(evidenceStore), "utf8");
  writeFileSync(cekKasusPath, JSON.stringify(cekKasus), "utf8");

  return {
    casePack,
    casePackBytes,
    evidenceStore,
    cekKasus,
    paths: { casePackPath, evidenceStorePath, cekKasusPath },
  };
}
