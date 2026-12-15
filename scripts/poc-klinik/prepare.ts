import { execFileSync } from "node:child_process";
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import {
  halamanSitus,
  type HalamanSitus,
} from "../../src/lib/clinic-report/emas/halaman";
import { readR2Config, type R2Client } from "./r2";

/** Only these safe columns may ever be read from `order.json` (strips email, link_hash, paid_*, meta_*). */
export const ALLOWED_ORDER_COLUMNS = [
  "id",
  "business_name",
  "website",
  "started_at",
  "intake_json",
] as const;

export type SafeOrderRow = {
  id: string;
  business_name: string | null;
  website: string | null;
  started_at: string | null;
  intake_json: string | null;
};

/** Only these export kinds are ever downloaded or read by the PoC. */
export const ALLOWED_EXPORT_KINDS = [
  "order",
  "questions",
  "ask-chatgpt",
  "ask-google",
  "ask-fail",
  "page",
  "site-map",
  "profiles",
  "brands",
  "name-forms",
  "recipe-pages",
  "recipe-page",
] as const;

export const OPTIONAL_EXPORT_KINDS = new Set<string>([
  "ask-fail",
  "name-forms",
  "recipe-pages",
  "recipe-page",
  "site-map",
  "profiles",
]);

/** Patterns explicitly forbidden from entering case-pack or prompts. */
export const FORBIDDEN_EXPORT_PATTERN =
  /^(?:provider_spend|review-|call(?:$|-)|e-|f-|recipe-parse|report|counts|pack|draft|check|fix|recheck|units|logos|search-volume|source-order|case-|fact-book)/;

export interface WranglerRow {
  kind?: string;
  item: string;
  body: string;
  created_at?: string;
}

export interface CleanPageLine {
  item: string;
  created_at: string;
  page: HalamanSitus;
}

export class CutRecordError extends Error {
  constructor(
    readonly file: string,
    readonly item: string,
  ) {
    super(
      `Data ekspor terpotong ditemukan pada ${file} (item: ${item || "-"}). Proses dihentikan.`,
    );
    this.name = "CutRecordError";
  }
}

export function isCutBody(body: string): boolean {
  if (!body.startsWith('{"cut":true,"start":')) return false;
  try {
    const parsed = JSON.parse(body) as Record<string, unknown>;
    return (
      parsed.cut === true &&
      typeof parsed.start === "string" &&
      Object.keys(parsed).length === 2
    );
  } catch {
    return false;
  }
}

export function parseWranglerResults<T>(rawText: string, fileLabel: string): T[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    throw new Error(
      `JSON tidak valid pada ${fileLabel}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  if (
    Array.isArray(parsed) &&
    parsed.length > 0 &&
    typeof parsed[0] === "object" &&
    parsed[0] !== null &&
    Array.isArray((parsed[0] as { results?: unknown }).results)
  ) {
    return (parsed[0] as { results: T[] }).results;
  }
  throw new Error(`Format hasil Wrangler tidak dikenali pada ${fileLabel}.`);
}

export function sanitizeOrderRow(raw: Record<string, unknown>): SafeOrderRow {
  const strOrNull = (v: unknown) => (typeof v === "string" ? v : null);
  const id = strOrNull(raw.id);
  if (!id) throw new Error("Baris order.json tidak memiliki kolom id.");
  return {
    id,
    business_name: strOrNull(raw.business_name),
    website: strOrNull(raw.website),
    started_at: strOrNull(raw.started_at),
    intake_json: strOrNull(raw.intake_json),
  };
}

export function sanitizeOrderJsonText(rawText: string): string {
  const rows = parseWranglerResults<Record<string, unknown>>(
    rawText,
    "order.json",
  );
  if (rows.length === 0) throw new Error("order.json tidak berisi pesanan.");
  const safeRows = rows.map(sanitizeOrderRow);
  return JSON.stringify([{ results: safeRows, success: true }], null, 2);
}

export function assertNoCutRows(
  rows: ReadonlyArray<{ item?: string; body?: unknown }>,
  fileLabel: string,
): void {
  for (const r of rows) {
    if (typeof r.body === "string" && isCutBody(r.body)) {
      throw new CutRecordError(fileLabel, r.item ?? "");
    }
  }
}

export async function convertPageJsonToNdjson(
  pageJsonPath: string,
  outNdjsonPath: string,
): Promise<{ pages: number }> {
  const raw = readFileSync(pageJsonPath, "utf8");
  const rows = parseWranglerResults<WranglerRow>(raw, pageJsonPath);
  assertNoCutRows(rows, pageJsonPath);
  const stream = createWriteStream(outNdjsonPath, { encoding: "utf8" });
  let count = 0;
  try {
    for (const r of rows) {
      const page = halamanSitus(r.body);
      const line: CleanPageLine = {
        item: r.item ?? "",
        created_at: r.created_at ?? "",
        page,
      };
      if (!stream.write(`${JSON.stringify(line)}\n`)) {
        await new Promise<void>((res) => stream.once("drain", res));
      }
      count += 1;
    }
    await new Promise<void>((res, rej) => {
      stream.end(() => res());
      stream.on("error", rej);
    });
  } catch (err) {
    stream.destroy();
    throw err;
  }
  return { pages: count };
}

export function assertGitIgnored(
  targetPath = ".clinic-fixtures/poc-cache",
  cwd = process.cwd(),
): void {
  try {
    execFileSync("git", ["check-ignore", "-q", targetPath], {
      cwd,
      stdio: "ignore",
    });
  } catch {
    throw new Error(
      `Keamanan repo publik: "${targetPath}" tidak diabaikan Git (git check-ignore gagal). Operasi dibatalkan.`,
    );
  }
}

export function checkPrereqs(
  env: Record<string, string | undefined> = process.env,
): { ok: boolean; missing: string[] } {
  const missing: string[] = [];
  if (!env.NUAVE_ANTHROPIC_API_KEY?.trim()) missing.push("NUAVE_ANTHROPIC_API_KEY");
  if (!env.NUAVE_ANTHROPIC_WORKSPACE_ID?.trim())
    missing.push("NUAVE_ANTHROPIC_WORKSPACE_ID");
  if (!env.CHEAPERINFERENCE_API_KEY?.trim()) missing.push("CHEAPERINFERENCE_API_KEY");
  if (!readR2Config(env)) {
    for (const k of [
      "NUAVE_POC_R2_ACCOUNT_ID",
      "NUAVE_POC_R2_BUCKET",
      "NUAVE_POC_R2_ACCESS_KEY_ID",
      "NUAVE_POC_R2_SECRET_ACCESS_KEY",
    ]) {
      if (!env[k]?.trim()) missing.push(k);
    }
  }
  return { ok: missing.length === 0, missing };
}

export function defaultCacheRoot(cwd = process.cwd()): string {
  return resolve(cwd, ".clinic-fixtures", "poc-cache");
}

export async function prepareOrderFromR2(input: {
  r2: R2Client;
  orderId: string;
  cacheRoot?: string;
  skipGitCheck?: boolean;
}): Promise<{ exportDir: string; pages: number; hasNameForms: boolean }> {
  const { r2, orderId } = input;
  if (!input.skipGitCheck) assertGitIgnored(".clinic-fixtures/poc-cache");
  const cacheRoot = input.cacheRoot ?? defaultCacheRoot();
  const exportDir = join(cacheRoot, "exports", orderId);
  mkdirSync(exportDir, { recursive: true });

  let hasNameForms = false;
  for (const kind of ALLOWED_EXPORT_KINDS) {
    if (FORBIDDEN_EXPORT_PATTERN.test(kind)) continue;
    const key = `exports/${orderId}/${kind}.json`;
    const res = await r2.get(key);
    if (res.status === 404 && OPTIONAL_EXPORT_KINDS.has(kind)) continue;
    if (res.status !== 200 || res.body === null) {
      throw new Error(`Berkas wajib R2 tidak tersedia: ${key} (HTTP ${res.status}).`);
    }
    if (kind === "order") {
      const sanitized = sanitizeOrderJsonText(res.body);
      writeFileSync(join(exportDir, "order.json"), sanitized, "utf8");
      continue;
    }
    const rows = parseWranglerResults<WranglerRow>(res.body, key);
    assertNoCutRows(rows, key);
    if (kind === "name-forms") hasNameForms = true;
    writeFileSync(join(exportDir, `${kind}.json`), res.body, "utf8");
  }

  const pageJsonPath = join(exportDir, "page.json");
  const ndjsonPath = join(exportDir, "pages-clean.ndjson");
  const { pages } = await convertPageJsonToNdjson(pageJsonPath, ndjsonPath);

  const ndjsonText = readFileSync(ndjsonPath, "utf8");
  const put = await r2.put(
    `exports/${orderId}/pages-clean.ndjson`,
    ndjsonText,
    { contentType: "application/x-ndjson" },
  );
  if (put.status < 200 || put.status >= 300) {
    throw new Error(
      `Gagal mengunggah pages-clean.ndjson ke R2 (HTTP ${put.status}).`,
    );
  }
  if (!existsSync(ndjsonPath)) {
    throw new Error("pages-clean.ndjson tidak terbentuk.");
  }
  return { exportDir, pages, hasNameForms };
}
