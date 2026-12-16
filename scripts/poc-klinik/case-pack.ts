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
  normalUrl,
  QUESTION_ORDER,
  sharedPrices,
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
const TARGET_CASE_PACK_BYTES = 64 * 1024; // Keeps Opus 2-step warm cost & peak ~USD 0.50-0.60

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
  category?: string;
  additionalCategories?: string[];
  rating?: number | null;
  reviews?: number | null;
  address?: string;
  description?: string;
  openingHours?: string[];
}

export type OwnMentionContext = "tabel_tarif" | "narasi" | "keduanya";

export interface CasePackEvidenceItem {
  id: string;
  kind: "chatgpt" | "google" | "halaman" | "profil";
  label: string;
  status: string;
  url?: string;
  citedHosts?: string[];
  ownMentionContext?: OwnMentionContext;
  excerpt: string;
}

export interface CasePackSharedPrice {
  price: string;
  answers: string[];
  pages: string[];
}

export interface CasePack {
  version: 2;
  orderId: string;
  countingRule: number;
  clinic: {
    name: string;
    website: string;
    host: string;
    area: string;
  };
  intakeText: string;
  decisionQuestion?: string;
  hasDecision: boolean;
  askedDateIso: string | null;
  askedDates: string[];
  ownNameForms: string[];
  nameFormsSource: "name-forms" | "brands-own";
  summaryCounts: {
    questionsTotal: number;
    questionsUnnamed: number;
    questionsNamed: number;
    chatgptTotalAnswers: number;
    googleTotalShown: number;
    googleTotalChecks: number;
    chatgptUnnamedOwn: string;
    chatgptNamedOwn: string;
    googleUnnamedShown: string;
    googleUnnamedOwn: string;
    googleNamedShown: string;
    googleNamedOwn: string;
    namedCombinedOwn: string;
    unnamedOwnTotal: number;
    unnamedOwnTableOnlyCount: number;
    sitePagesTotal: number;
    recipePagesTotal: number;
    crawledPagesAttached: number;
  };
  siteMapPaths: string[];
  sharedPrices: CasePackSharedPrice[];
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

const ID_MONTHS = [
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

export function formatIndonesianDate(date: Date): string {
  const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return `${wib.getUTCDate()} ${ID_MONTHS[wib.getUTCMonth()]} ${wib.getUTCFullYear()}`;
}

export function formatShortIndonesianDate(date: Date): string {
  const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return `${wib.getUTCDate()} ${ID_MONTHS[wib.getUTCMonth()].slice(0, 3)}`;
}

const DAY_LABELS: ReadonlyArray<readonly [string, string]> = [
  ["monday", "Senin"],
  ["tuesday", "Selasa"],
  ["wednesday", "Rabu"],
  ["thursday", "Kamis"],
  ["friday", "Jumat"],
  ["saturday", "Sabtu"],
  ["sunday", "Minggu"],
];

function extractOpeningHours(profile: Record<string, unknown>): string[] {
  const table = (
    profile.work_time as
      | { work_hours?: { timetable?: Record<string, unknown> } }
      | undefined
  )?.work_hours?.timetable;
  if (!table || typeof table !== "object") return [];
  const hm = (x?: { hour?: number; minute?: number }) =>
    `${String(x?.hour ?? 0).padStart(2, "0")}.${String(x?.minute ?? 0).padStart(2, "0")}`;
  const out: string[] = [];
  for (const [key, label] of DAY_LABELS) {
    if (!(key in table)) continue;
    const slots =
      (table[key] as Array<{
        open?: { hour?: number; minute?: number };
        close?: { hour?: number; minute?: number };
      }> | null) ?? [];
    out.push(
      slots.length
        ? `${label} ${slots.map((s) => `${hm(s.open)}–${hm(s.close)}`).join(", ")}`
        : `${label} tutup`,
    );
  }
  return out;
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

function citedUrlsOfChatgpt(raw: ChatgptRaw | null): string[] {
  if (!raw) return [];
  const t = answerText(raw.markdown);
  return [...new Set([...t.urls, ...(raw.sources ?? []).map((s) => s.url ?? "")])].filter(
    Boolean,
  );
}

function citedUrlsOfGoogle(raw: GoogleRaw | null): string[] {
  if (!raw) return [];
  const out: string[] = [];
  for (const item of raw.items ?? []) {
    if (item.type !== "ai_overview") continue;
    out.push(...answerText(item.markdown).urls);
    const refs = (item.references as Array<{ url?: string }> | undefined) ?? [];
    for (const r of refs) if (r.url) out.push(r.url);
  }
  return [...new Set(out)].filter(Boolean);
}

function hostsFromUrls(urls: readonly string[]): string[] {
  const hosts = new Set<string>();
  for (const u of urls) {
    const h = hostOf(u);
    if (h) hosts.add(h);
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

const PRICE_RE = /Rp\s?(?:\d{1,3}(?:\.\d{3})+|\d+(?:[.,]\d+)?\s?(?:jt|juta|rb|ribu)|\d{4,})/i;
const HOURS_RE = /\b\d{1,2}[.:]\d{2}\s?[–-]\s?\d{1,2}[.:]\d{2}\b/;
const SIGNAL_RE =
  /\b(?:rekomendasi|pilihan utama|terjangkau|termurah|termahal|paling murah|paling mahal|konfirmasi|cicilan|paylater|promo|spesialis|ortodonti|behel|scaling|implan|rs(?:u|ia)?|rumah sakit)\b/i;

function buildOwnMatchers(
  ownForms: readonly string[],
  displayForms: readonly string[],
  clinicName: string,
): RegExp[] {
  const out: RegExp[] = [];
  for (const raw of ownForms) {
    const f = raw.trim();
    if (!f) continue;
    try {
      out.push(new RegExp(f, "i"));
    } catch {
      const esc = f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      out.push(new RegExp(esc, "i"));
    }
  }
  for (const raw of [clinicName, ...displayForms]) {
    const f = raw.trim();
    if (f.length < 3) continue;
    const esc = f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out.push(new RegExp(esc, "i"));
  }
  return out;
}

function lineMatchesOwn(line: string, matchers: readonly RegExp[]): boolean {
  return matchers.some((re) => re.test(line));
}

function isTableOrPriceLine(line: string, nextLine?: string): boolean {
  const t = line.trim();
  if (/^\|.*\|$/.test(t) || (t.includes("|") && t.split("|").length >= 3)) {
    return true;
  }
  const hasPriceHere = PRICE_RE.test(t);
  const hasPriceNext = !!nextLine && PRICE_RE.test(nextLine) && nextLine.trim().length <= 120;
  const strongRec = /\b(?:pilihan utama|sangat direkomendasikan|unggulan utama)\b/i.test(t);
  if ((hasPriceHere || hasPriceNext) && t.split(/\s+/).length <= 32 && !strongRec) {
    return true;
  }
  return false;
}

/** Mechanically classifies whether own-clinic mentions sit only inside tariff tables/lists or also in narrative. */
export function classifyOwnMention(
  text: string,
  matchers: readonly RegExp[],
): OwnMentionContext | undefined {
  const lines = cleanText(text)
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !/^\|?[\s:-]+\|[\s|:-]*$/.test(l));
  let inTable = false;
  let inProse = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!lineMatchesOwn(line, matchers)) continue;
    if (isTableOrPriceLine(line, lines[i + 1])) inTable = true;
    else inProse = true;
  }
  if (inTable && inProse) return "keduanya";
  if (inTable) return "tabel_tarif";
  if (inProse) return "narasi";
  return undefined;
}

/** Extracts the lines containing own clinic mentions, tariffs, hours, or recommendations instead of blind leading chars. */
export function smartAnswerExcerpt(
  text: string,
  matchers: readonly RegExp[],
  maxChars = 360,
): string {
  const rawLines = cleanText(text)
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l.length >= 4 && !/^\|?[\s:-]+\|[\s|:-]*$/.test(l));
  if (!rawLines.length) return "";

  const scored = rawLines.map((line, idx) => {
    let score = 0;
    const hasOwn = lineMatchesOwn(line, matchers);
    const hasPrice = PRICE_RE.test(line);
    const hasHours = HOURS_RE.test(line);
    const hasSignal = SIGNAL_RE.test(line);
    if (hasOwn) score += 100;
    if (hasOwn && hasPrice) score += 45;
    if (hasOwn && hasHours) score += 35;
    if (hasPrice) score += 22;
    if (hasHours) score += 18;
    if (hasSignal) score += 14;
    if (idx === rawLines.length - 1 && hasSignal) score += 12;
    return { idx, line, score, hasOwn };
  });

  // Boost lines immediately following a table/own mention (often recommendation conclusion or competing price)
  const picked = new Set<number>();
  const ordered = [...scored].sort((a, b) => b.score - a.score || a.idx - b.idx);
  const out: string[] = [];
  let used = 0;

  for (const item of ordered) {
    if (item.score <= 0 && out.length > 0) break;
    if (picked.has(item.idx)) continue;
    const budgetLeft = maxChars - used - (out.length ? 3 : 0);
    if (budgetLeft < 35) break;
    const snippet =
      item.line.length <= budgetLeft
        ? item.line
        : `${item.line.slice(0, budgetLeft - 1).trimEnd()}…`;
    out.push(snippet);
    picked.add(item.idx);
    used += snippet.length + (out.length > 1 ? 3 : 0);
    if (used >= maxChars - 25) break;
  }

  return out.length ? out.join(" | ") : compactExcerpt(text, maxChars);
}

/** Removes repeated header/nav/footer boilerplate lines across pages of the same host and noisy nav stacks on single pages. */
export function stripRepeatedNavigation(
  pages: ReadonlyArray<{ id: string; url?: string; text: string }>,
): Map<string, string> {
  const byHost = new Map<string, Array<{ id: string; lines: string[] }>>();
  for (const p of pages) {
    const h = p.url ? hostOf(p.url) : "";
    const lines = p.text
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map((l) => l.trimEnd());
    const list = byHost.get(h) ?? [];
    list.push({ id: p.id, lines });
    byHost.set(h, list);
  }

  const cleaned = new Map<string, string>();
  for (const [host, group] of byHost) {
    const repeated = new Set<string>();
    if (host && group.length >= 2) {
      const freq = new Map<string, number>();
      for (const item of group) {
        const uniq = new Set(item.lines.map((l) => l.trim()).filter(Boolean));
        for (const ln of uniq) {
          freq.set(ln, (freq.get(ln) ?? 0) + 1);
        }
      }
      const threshold = group.length === 2 ? 2 : Math.ceil(group.length * 0.6);
      for (const [ln, count] of freq) {
        if (
          count >= threshold &&
          ln.length <= 120 &&
          !PRICE_RE.test(ln) &&
          !HOURS_RE.test(ln)
        ) {
          repeated.add(ln);
        }
      }
    }

    for (const item of group) {
      let lines = item.lines.filter((l) => {
        const t = l.trim();
        if (!t) return true;
        return !repeated.has(t);
      });

      // On long single-host pages (e.g. news portals), trim leading short menu link stacks before real prose/headings
      if (group.length === 1 && lines.length > 40) {
        let firstProse = 0;
        let shortRun = 0;
        for (let i = 0; i < Math.min(lines.length, 140); i++) {
          const t = lines[i].trim();
          if (!t) continue;
          const words = t.split(/\s+/).length;
          if (words >= 9 || PRICE_RE.test(t) || /^#{1,2}\s+\S+\s+\S+\s+\S+/.test(t)) {
            firstProse = i;
            break;
          }
          if (words <= 5) shortRun += 1;
        }
        if (shortRun >= 12 && firstProse > 10) {
          lines = lines.slice(Math.max(0, firstProse - 2));
        }
      }

      const collapsed = lines
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
      cleaned.set(item.id, collapsed);
    }
  }
  return cleaned;
}

function smartPageExcerpt(
  text: string,
  area: string,
  matchers: readonly RegExp[],
  maxChars = 280,
): string {
  const lines = text
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l.length >= 6);
  if (!lines.length) return "";
  const lowArea = area.toLowerCase();
  const hits: string[] = [];
  const usedIdx = new Set<number>();
  const addLine = (idx: number) => {
    if (usedIdx.has(idx) || idx < 0 || idx >= lines.length) return;
    usedIdx.add(idx);
    hits.push(lines[idx]);
  };
  addLine(0);
  for (let i = 0; i < lines.length; i++) {
    const low = lines[i].toLowerCase();
    if (lineMatchesOwn(lines[i], matchers) || (lowArea && low.includes(lowArea) && PRICE_RE.test(lines[i]))) {
      addLine(i);
      break;
    }
  }
  for (let i = 0; i < lines.length; i++) {
    if (PRICE_RE.test(lines[i]) || HOURS_RE.test(lines[i]) || /\b(?:cicilan|paylater|sp\.?ort|ortodont|pengalaman|tahun)\b/i.test(lines[i])) {
      addLine(i);
      if (hits.join(" | ").length >= maxChars) break;
    }
  }
  return compactExcerpt(hits.join(" | "), maxChars);
}

/** Attaches crawled site pages from pages-clean.ndjson when recipe-pages is missing or omits key own pages. */
function mergeCrawledPages(input: {
  recipePages: ReadPage[];
  sitePages: HalamanSitus[];
  citedUrlCounts: Map<string, number>;
  area: string;
}): { pages: ReadPage[]; attachedCount: number } {
  const existing = new Set(input.recipePages.map((p) => normalUrl(p.url)));
  const lowArea = input.area.toLowerCase();
  const keyPathRe =
    /\/(?:layanan|service|harga|price|tarif|behel|ortodont|scaling|dokter|doctor|tim|team|lokasi|cabang|kontak|contact|tentang|about|promo|cicilan)\b/i;

  const candidates = input.sitePages
    .filter((sp) => sp.text && sp.text.trim().length >= 400 && !existing.has(normalUrl(sp.url)))
    .map((sp) => {
      const norm = normalUrl(sp.url);
      const cited = input.citedUrlCounts.get(norm) ?? 0;
      const prices = (sp.text.match(new RegExp(PRICE_RE.source, "gi")) ?? []).length;
      const hasArea = lowArea && sp.text.toLowerCase().includes(lowArea) ? 1 : 0;
      const isHome = /^https?:\/\/[^/]+\/?$/i.test(sp.url) ? 1 : 0;
      const isKeyPath = keyPathRe.test(sp.url) ? 1 : 0;
      const isBlog = /\/(?:blog|artikel|berita|news)\b/i.test(sp.url) ? 1 : 0;
      const score =
        cited * 50 +
        isHome * 40 +
        Math.min(prices, 8) * 8 +
        isKeyPath * 20 +
        hasArea * 6 -
        isBlog * 10;
      return { sp, score, isKey: cited > 0 || isHome > 0 || prices >= 2 || isKeyPath > 0 };
    })
    .sort((a, b) => b.score - a.score || a.sp.url.localeCompare(b.sp.url));

  const limit = input.recipePages.length === 0 ? 18 : 6;
  const chosen =
    input.recipePages.length === 0
      ? candidates.slice(0, limit)
      : candidates.filter((c) => c.isKey).slice(0, limit);

  const attached: ReadPage[] = chosen.map((c) => ({
    url: c.sp.url,
    markdown: c.sp.text.slice(0, 30_000),
  }));
  return {
    pages: [...input.recipePages, ...attached],
    attachedCount: attached.length,
  };
}

function summarizeSiteMapPaths(
  siteMap: readonly string[],
  sitePages: readonly HalamanSitus[],
  ownHost: string,
  limit = 120,
): string[] {
  const raw = siteMap.length ? siteMap : sitePages.map((p) => p.url);
  const paths = new Set<string>();
  for (const u of raw) {
    try {
      const parsed = new URL(u);
      const h = parsed.hostname.replace(/^www\./i, "").toLowerCase();
      if (!ownHost || h === ownHost.toLowerCase()) {
        paths.add(parsed.pathname || "/");
      } else {
        paths.add(shortUrl(u));
      }
    } catch {
      const s = shortUrl(u);
      if (s) paths.add(s);
    }
  }
  return [...paths].sort().slice(0, limit);
}

function fitCasePackToLimit(pack: CasePack): { json: string; bytes: number } {
  let json = JSON.stringify(pack);
  let bytes = Buffer.byteLength(json, "utf8");
  if (bytes <= TARGET_CASE_PACK_BYTES) return { json, bytes };

  // First trim non-own round 3-5 excerpts and drop duplicate non-own round 3-5 rows if still above target
  for (const limit of [120, 0]) {
    for (const item of pack.catalog) {
      if (
        (item.kind === "chatgpt" || item.kind === "google") &&
        !item.ownMentionContext &&
        !item.id.endsWith("-1") &&
        !item.id.endsWith("-2")
      ) {
        item.excerpt = limit === 0 ? "" : compactExcerpt(item.excerpt, limit);
        if (limit === 0) delete item.citedHosts;
      }
    }
    json = JSON.stringify(pack);
    bytes = Buffer.byteLength(json, "utf8");
    if (bytes <= TARGET_CASE_PACK_BYTES) return { json, bytes };
  }

  // Drop empty non-own round 3-5 catalog items (still in evidence-store, round 1-2 remain visible)
  pack.catalog = pack.catalog.filter(
    (c) =>
      c.kind === "halaman" ||
      c.kind === "profil" ||
      c.ownMentionContext !== undefined ||
      c.id.endsWith("-1") ||
      c.id.endsWith("-2"),
  );
  json = JSON.stringify(pack);
  bytes = Buffer.byteLength(json, "utf8");
  if (bytes <= TARGET_CASE_PACK_BYTES) return { json, bytes };

  // Trim round 1-2 non-own excerpts gently to stay close to target
  for (const limit of [180, 120]) {
    for (const item of pack.catalog) {
      if (
        (item.kind === "chatgpt" || item.kind === "google") &&
        !item.ownMentionContext &&
        item.excerpt.length > limit
      ) {
        item.excerpt = compactExcerpt(item.excerpt, limit);
      }
    }
    json = JSON.stringify(pack);
    bytes = Buffer.byteLength(json, "utf8");
    if (bytes <= TARGET_CASE_PACK_BYTES) return { json, bytes };
  }

  if (bytes <= MAX_CASE_PACK_BYTES) return { json, bytes };

  // Hard 100 KB cap fallback
  for (const limit of [200, 120, 60, 0]) {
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

  pack.catalog = pack.catalog.filter(
    (c) =>
      c.kind === "halaman" ||
      c.kind === "profil" ||
      c.ownMentionContext !== undefined ||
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

  // 1. Order (strict allowlist sanitization so PII never leaks)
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
  const recipePages: ReadPage[] = recipeUrls.map((url) => ({
    url,
    markdown: readPageMap.get(url) ?? null,
  }));

  const siteMapRows = readExportRows(exportDir, "site-map", false);
  const siteMap: string[] = siteMapRows.length
    ? ((JSON.parse(siteMapRows[0].body) as { pages?: string[] }).pages ?? [])
    : [];

  // 3. Stream clean crawled pages and connect pages-clean.ndjson to evidence pages
  const sitePages = await readCleanPagesNdjson(
    join(exportDir, "pages-clean.ndjson"),
  );

  const citedUrlCounts = new Map<string, number>();
  const cgHostMap = new Map<string, string[]>();
  for (const a of cg.asks) {
    const urls = citedUrlsOfChatgpt(a.result);
    cgHostMap.set(`C-${a.code}-${a.repeat}`, hostsFromUrls(urls));
    for (const u of urls) {
      const n = normalUrl(u);
      citedUrlCounts.set(n, (citedUrlCounts.get(n) ?? 0) + 1);
    }
  }
  const ggHostMap = new Map<string, string[]>();
  for (const a of gg.asks) {
    const urls = citedUrlsOfGoogle(a.result);
    ggHostMap.set(`G-${a.code}-${a.repeat}`, hostsFromUrls(urls));
    for (const u of urls) {
      const n = normalUrl(u);
      citedUrlCounts.set(n, (citedUrlCounts.get(n) ?? 0) + 1);
    }
  }

  const { pages, attachedCount: crawledPagesAttached } = mergeCrawledPages({
    recipePages,
    sitePages,
    citedUrlCounts,
    area: intake.area.name,
  });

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

  // 5. Evidence store with repeated navigation boilerplate removed on H-* pages
  const rawPageRows = Object.values(book.evidence).filter(
    (r) => r.kind === "halaman" && r.status === "terambil",
  );
  const cleanedPages = stripRepeatedNavigation(rawPageRows);

  const evidenceStore: EvidenceStore = {};
  for (const row of Object.values(book.evidence)) {
    const cleanBody =
      row.kind === "halaman" && cleanedPages.has(row.id)
        ? cleanedPages.get(row.id)!
        : row.text;
    evidenceStore[row.id] = {
      id: row.id,
      kind: row.kind,
      label: row.label,
      status: row.status,
      ...(row.url ? { url: row.url } : {}),
      text: cleanBody,
    };
  }

  // 6. Own-mention classification + shared prices (code-owned, zero guessing)
  const ownMatchers = buildOwnMatchers(own.forms, ownDisplayForms, intake.name);
  const namedCodes = new Set(questions.filter((q) => q.named).map((q) => q.code));
  const ownContextMap = new Map<string, OwnMentionContext>();
  let unnamedOwnTotal = 0;
  let unnamedOwnTableOnlyCount = 0;

  for (const row of Object.values(evidenceStore)) {
    if ((row.kind !== "chatgpt" && row.kind !== "google") || row.status !== "terambil") {
      continue;
    }
    const ctx = classifyOwnMention(row.text, ownMatchers);
    if (!ctx) continue;
    ownContextMap.set(row.id, ctx);
    const code = row.id.split("-")[1] ?? "";
    if (!namedCodes.has(code)) {
      unnamedOwnTotal += 1;
      if (ctx === "tabel_tarif") unnamedOwnTableOnlyCount += 1;
    }
  }

  const shared = sharedPrices(
    Object.values(evidenceStore).filter(
      (e) => (e.kind === "chatgpt" || e.kind === "google") && e.status === "terambil",
    ),
    Object.values(evidenceStore).filter(
      (e) => e.kind === "halaman" && e.status === "terambil",
    ),
    25,
  );

  // 7. Build structured CasePack tables + profiles (full hours & description) + smart catalog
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

  const cgUnnamedBrands = topFactPrefix(book, "chatgpt.tanpa_nama.merek:", 15);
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

  const cgSites = topFactPrefix(book, "chatgpt.tanpa_nama.situs:", 20);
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
    const prof = p.profile;
    const ratingObj = prof?.rating as
      | { value?: number; votes_count?: number }
      | undefined;
    const addCats = Array.isArray(prof?.additional_categories)
      ? prof.additional_categories.filter((x): x is string => typeof x === "string")
      : [];
    const hours = prof ? extractOpeningHours(prof) : [];
    return {
      id: `P-${idx + 1}`,
      name: p.name,
      own: p.own,
      status: prof ? "terambil" : "gagal",
      ...(typeof prof?.title === "string" ? { title: prof.title } : {}),
      ...(typeof prof?.category === "string" ? { category: prof.category } : {}),
      ...(addCats.length ? { additionalCategories: addCats } : {}),
      rating: typeof ratingObj?.value === "number" ? ratingObj.value : null,
      reviews:
        typeof ratingObj?.votes_count === "number" ? ratingObj.votes_count : null,
      ...(typeof prof?.address === "string" ? { address: prof.address } : {}),
      ...(typeof prof?.description === "string" && prof.description.trim()
        ? { description: prof.description.trim() }
        : {}),
      ...(hours.length ? { openingHours: hours } : {}),
    };
  });

  const catalog: CasePackEvidenceItem[] = [];
  for (const row of Object.values(evidenceStore)) {
    // Omit empty tidak_muncul Google items from catalog (already counted in questions.googleShown)
    if (row.kind === "google" && row.status === "tidak_muncul") continue;
    // Omit failed profiles (already in profiles list)
    if (row.kind === "profil" && row.status !== "terambil") continue;

    const hosts =
      row.kind === "chatgpt"
        ? cgHostMap.get(row.id)
        : row.kind === "google"
          ? ggHostMap.get(row.id)
          : undefined;
    const ctx = ownContextMap.get(row.id);

    let excerpt = "";
    if (row.status === "terambil") {
      if (row.kind === "profil") {
        // Full hours & description already live in pack.profiles
        excerpt = compactExcerpt(row.text, 120);
      } else if (row.kind === "halaman") {
        excerpt = smartPageExcerpt(row.text, intake.area.name, ownMatchers, 280);
      } else {
        const isEarly = row.id.endsWith("-1") || row.id.endsWith("-2");
        const budget = ctx ? 340 : isEarly ? 220 : 100;
        excerpt = smartAnswerExcerpt(row.text, ownMatchers, budget);
      }
    }

    const shortLabel =
      row.kind === "chatgpt" || row.kind === "google"
        ? `${row.kind === "chatgpt" ? "ChatGPT" : "Google"} ${row.id.slice(2)}`
        : row.label;

    catalog.push({
      id: row.id,
      kind: row.kind,
      label: shortLabel,
      status: row.status,
      ...(row.url ? { url: shortUrl(row.url) } : {}),
      ...(hosts && hosts.length ? { citedHosts: hosts.slice(0, 6) } : {}),
      ...(ctx ? { ownMentionContext: ctx } : {}),
      excerpt,
    });
  }

  const validIso = [...cg.createdAts, ...gg.createdAts]
    .filter((d) => !Number.isNaN(Date.parse(d)))
    .sort();
  const askedDateIso = validIso[0] ?? order.started_at ?? null;
  const askedDates = [
    ...new Set(validIso.map((d) => formatIndonesianDate(new Date(d)))),
  ];
  if (!askedDates.length && askedDateIso) {
    askedDates.push(formatIndonesianDate(new Date(askedDateIso)));
  }

  const ggUnnamedShown = questions
    .filter((q) => !q.named)
    .reduce(
      (acc, q) => {
        const f = book.facts[`google.${q.code}.muncul`];
        return { x: acc.x + (f?.x ?? 0), y: acc.y + (f?.y ?? 0) };
      },
      { x: 0, y: 0 },
    );
  const ggNamedShown = questions
    .filter((q) => q.named)
    .reduce(
      (acc, q) => {
        const f = book.facts[`google.${q.code}.muncul`];
        return { x: acc.x + (f?.x ?? 0), y: acc.y + (f?.y ?? 0) };
      },
      { x: 0, y: 0 },
    );
  const cgNamedFact = book.facts["chatgpt.bernama.sendiri"];
  const ggNamedFact = book.facts["google.bernama.sendiri"];
  const namedX = (cgNamedFact?.x ?? 0) + (ggNamedFact?.x ?? 0);
  const namedY = (cgNamedFact?.y ?? 0) + (ggNamedFact?.y ?? 0);

  const cgTotalAnswers = cg.asks.filter((a) => a.result !== null).length;
  const ownHost = hostOf(intake.website);

  const casePack: CasePack = {
    version: 2,
    orderId: order.id,
    countingRule: COUNTING_RULE,
    clinic: {
      name: intake.name,
      website: intake.website,
      host: ownHost,
      area: intake.area.name,
    },
    intakeText: intakeAnswersText(intake.answers, intake.area.name),
    ...(note && note.trim() ? { decisionQuestion: note.trim() } : {}),
    hasDecision: !!intake.answers?.decision,
    askedDateIso,
    askedDates,
    ownNameForms: ownDisplayForms.length ? ownDisplayForms : [intake.name],
    nameFormsSource: nameFormsRec ? "name-forms" : "brands-own",
    summaryCounts: {
      questionsTotal: questions.length,
      questionsUnnamed: questions.filter((q) => !q.named).length,
      questionsNamed: questions.filter((q) => q.named).length,
      chatgptTotalAnswers: cgTotalAnswers,
      googleTotalShown: ggUnnamedShown.x + ggNamedShown.x,
      googleTotalChecks: ggUnnamedShown.y + ggNamedShown.y,
      chatgptUnnamedOwn: xyText(book, "chatgpt.tanpa_nama.sendiri"),
      chatgptNamedOwn: xyText(book, "chatgpt.bernama.sendiri"),
      googleUnnamedShown: `${ggUnnamedShown.x} dari ${ggUnnamedShown.y}`,
      googleUnnamedOwn: xyText(book, "google.tanpa_nama.sendiri"),
      googleNamedShown: `${ggNamedShown.x} dari ${ggNamedShown.y}`,
      googleNamedOwn: xyText(book, "google.bernama.sendiri"),
      namedCombinedOwn: `${namedX} dari ${namedY}`,
      unnamedOwnTotal,
      unnamedOwnTableOnlyCount,
      sitePagesTotal: sitePages.length,
      recipePagesTotal: recipePages.length,
      crawledPagesAttached,
    },
    siteMapPaths: summarizeSiteMapPaths(siteMap, sitePages, ownHost),
    sharedPrices: shared,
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
