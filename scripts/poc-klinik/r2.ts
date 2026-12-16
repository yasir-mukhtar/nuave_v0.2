import { createHash, createHmac } from "node:crypto";

export interface R2Config {
  accountId: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

export interface R2GetResult {
  status: number;
  body: string | null;
  etag: string | null;
}

export interface R2HeadResult {
  status: number;
  etag: string | null;
}

export interface R2PutResult {
  status: number;
  etag: string | null;
}

export interface R2Client {
  get(key: string): Promise<R2GetResult>;
  head(key: string): Promise<R2HeadResult>;
  put(
    key: string,
    body: string,
    opts?: { contentType?: string; ifMatch?: string },
  ): Promise<R2PutResult>;
}

export type LedgerEntryStatus = "reserved" | "settled" | "released";

export interface LedgerEntry {
  id: string;
  orderId: string;
  variant: string;
  step: string;
  model: string;
  status: LedgerEntryStatus;
  reservedUsd: number;
  actualUsd?: number;
  uncertain?: boolean;
  reason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GlobalLedger {
  limitUsd: number;
  entries: LedgerEntry[];
}

export const LEDGER_KEY = "ledger/ledger-global.json";

export function readR2Config(
  env: Record<string, string | undefined> = process.env,
): R2Config | null {
  const accountId = env.NUAVE_POC_R2_ACCOUNT_ID?.trim() ?? "";
  const bucket = env.NUAVE_POC_R2_BUCKET?.trim() ?? "";
  const accessKeyId = env.NUAVE_POC_R2_ACCESS_KEY_ID?.trim() ?? "";
  const secretAccessKey = env.NUAVE_POC_R2_SECRET_ACCESS_KEY?.trim() ?? "";
  if (!accountId || !bucket || !accessKeyId || !secretAccessKey) return null;
  return { accountId, bucket, accessKeyId, secretAccessKey };
}

function sha256Hex(input: string | Buffer): string {
  return createHash("sha256").update(input).digest("hex");
}

function hmac(key: string | Buffer, data: string): Buffer {
  return createHmac("sha256", key).update(data).digest();
}

function encodeKeyPath(key: string): string {
  return key
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function amzDates(now: Date): { amzDate: string; dateStamp: string } {
  const iso = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return { amzDate: iso, dateStamp: iso.slice(0, 8) };
}

function signRequest(input: {
  config: R2Config;
  method: "GET" | "HEAD" | "PUT";
  key: string;
  body: string;
  extraHeaders?: Record<string, string>;
  now: Date;
}): { url: string; headers: Record<string, string> } {
  const { config, method, key, body, extraHeaders, now } = input;
  const host = `${config.accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${encodeURIComponent(config.bucket)}/${encodeKeyPath(key)}`;
  const payloadHash = sha256Hex(Buffer.from(body, "utf8"));
  const { amzDate, dateStamp } = amzDates(now);

  const rawHeaders: Record<string, string> = {
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  for (const [k, v] of Object.entries(extraHeaders ?? {})) {
    if (v) rawHeaders[k.toLowerCase()] = v.trim();
  }

  const sortedNames = Object.keys(rawHeaders).sort();
  const canonicalHeaders = sortedNames
    .map((k) => `${k}:${rawHeaders[k]}\n`)
    .join("");
  const signedHeaders = sortedNames.join(";");
  const canonicalRequest = [
    method,
    canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const scope = `${dateStamp}/auto/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmac(`AWS4${config.secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, "auto");
  const kService = hmac(kRegion, "s3");
  const kSigning = hmac(kService, "aws4_request");
  const signature = createHmac("sha256", kSigning)
    .update(stringToSign)
    .digest("hex");

  const headers: Record<string, string> = {
    ...rawHeaders,
    authorization: `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
  delete headers.host;

  return { url: `https://${host}${canonicalUri}`, headers };
}

function normalizeEtag(etag: string | null): string | null {
  if (!etag) return null;
  const trimmed = etag.trim();
  return trimmed.startsWith("W/") ? trimmed.slice(2) : trimmed;
}

export function createR2Client(
  config: R2Config,
  fetchFn: typeof fetch = globalThis.fetch,
  now: () => Date = () => new Date(),
): R2Client {
  return {
    async get(key) {
      const { url, headers } = signRequest({
        config,
        method: "GET",
        key,
        body: "",
        now: now(),
      });
      const res = await fetchFn(url, {
        method: "GET",
        headers: { ...headers, "accept-encoding": "identity" },
      });
      const etag = normalizeEtag(res.headers.get("etag"));
      if (res.status === 404) return { status: 404, body: null, etag: null };
      const body = res.ok ? await res.text() : null;
      return { status: res.status, body, etag };
    },
    async head(key) {
      const { url, headers } = signRequest({
        config,
        method: "HEAD",
        key,
        body: "",
        now: now(),
      });
      const res = await fetchFn(url, { method: "HEAD", headers });
      return { status: res.status, etag: normalizeEtag(res.headers.get("etag")) };
    },
    async put(key, body, opts) {
      const extraHeaders: Record<string, string> = {};
      if (opts?.contentType) extraHeaders["content-type"] = opts.contentType;
      const strongMatch = normalizeEtag(opts?.ifMatch ?? null);
      if (strongMatch) extraHeaders["if-match"] = strongMatch;
      const { url, headers } = signRequest({
        config,
        method: "PUT",
        key,
        body,
        extraHeaders,
        now: now(),
      });
      const res = await fetchFn(url, { method: "PUT", headers, body });
      return { status: res.status, etag: normalizeEtag(res.headers.get("etag")) };
    },
  };
}

export interface MemoryR2Hooks {
  onGet?: (key: string) => R2GetResult | undefined;
  onHead?: (key: string) => R2HeadResult | undefined;
  onPut?: (
    key: string,
    body: string,
    opts?: { contentType?: string; ifMatch?: string },
  ) => R2PutResult | undefined;
}

export interface MemoryR2Client extends R2Client {
  readonly store: Map<string, { body: string; etag: string }>;
  setHooks(hooks: MemoryR2Hooks): void;
}

export function createMemoryR2Client(
  initial: Record<string, string> = {},
): MemoryR2Client {
  const store = new Map<string, { body: string; etag: string }>();
  let hooks: MemoryR2Hooks = {};
  const makeEtag = (body: string) => `"${sha256Hex(body)}"`;

  for (const [k, v] of Object.entries(initial)) {
    store.set(k, { body: v, etag: makeEtag(v) });
  }

  return {
    store,
    setHooks(next) {
      hooks = next;
    },
    async get(key) {
      const hooked = hooks.onGet?.(key);
      if (hooked) return hooked;
      const hit = store.get(key);
      if (!hit) return { status: 404, body: null, etag: null };
      return { status: 200, body: hit.body, etag: hit.etag };
    },
    async head(key) {
      const hooked = hooks.onHead?.(key);
      if (hooked) return hooked;
      const hit = store.get(key);
      if (!hit) return { status: 404, etag: null };
      return { status: 200, etag: hit.etag };
    },
    async put(key, body, opts) {
      const hooked = hooks.onPut?.(key, body, opts);
      if (hooked) return hooked;
      const existing = store.get(key);
      if (opts?.ifMatch !== undefined) {
        if (!existing || existing.etag !== opts.ifMatch) {
          return { status: 412, etag: existing?.etag ?? null };
        }
      }
      const etag = makeEtag(body);
      store.set(key, { body, etag });
      return { status: 200, etag };
    },
  };
}

export function entryCostUsd(entry: LedgerEntry): number {
  if (entry.status === "released") return 0;
  if (entry.status === "settled") return entry.actualUsd ?? entry.reservedUsd;
  return entry.reservedUsd;
}

export function totalLedgerUsd(ledger: GlobalLedger): number {
  return roundUsd(ledger.entries.reduce((sum, e) => sum + entryCostUsd(e), 0));
}

export function runLedgerUsd(
  ledger: GlobalLedger,
  orderId: string,
  variant: string,
): number {
  return roundUsd(
    ledger.entries
      .filter((e) => e.orderId === orderId && e.variant === variant)
      .reduce((sum, e) => sum + entryCostUsd(e), 0),
  );
}

export function roundUsd(usd: number): number {
  return Math.round(usd * 1_000_000) / 1_000_000;
}

export async function readLedgerStrict(
  r2: R2Client,
): Promise<{ ledger: GlobalLedger; etag: string }> {
  const res = await r2.get(LEDGER_KEY);
  if (res.status !== 200 || res.body === null || !res.etag) {
    throw new Error(
      `R2 ledger tidak siap (HTTP ${res.status}). Mode --bayar ditolak sebelum panggilan AI.`,
    );
  }
  const parsed = JSON.parse(res.body) as Partial<GlobalLedger>;
  if (
    typeof parsed.limitUsd !== "number" ||
    !Number.isFinite(parsed.limitUsd) ||
    !Array.isArray(parsed.entries)
  ) {
    throw new Error("Format ledger-global.json di R2 tidak valid.");
  }
  return {
    ledger: { limitUsd: parsed.limitUsd, entries: parsed.entries },
    etag: res.etag,
  };
}

export async function reserveInLedger(input: {
  r2: R2Client;
  entry: Omit<LedgerEntry, "status" | "createdAt" | "updatedAt">;
  runLimitUsd: number;
  now?: () => Date;
}): Promise<LedgerEntry> {
  const { r2, entry, runLimitUsd } = input;
  const { ledger, etag } = await readLedgerStrict(r2);
  const globalUsed = totalLedgerUsd(ledger);
  const runUsed = runLedgerUsd(ledger, entry.orderId, entry.variant);
  if (roundUsd(globalUsed + entry.reservedUsd) > ledger.limitUsd + 1e-9) {
    throw new Error(
      `Plafon global USD ${ledger.limitUsd.toFixed(2)} terlampaui (terpakai USD ${globalUsed.toFixed(4)} + cadangan USD ${entry.reservedUsd.toFixed(4)}).`,
    );
  }
  if (roundUsd(runUsed + entry.reservedUsd) > runLimitUsd + 1e-9) {
    throw new Error(
      `Plafon jalan USD ${runLimitUsd.toFixed(2)} terlampaui untuk ${entry.orderId}/${entry.variant} (terpakai USD ${runUsed.toFixed(4)} + cadangan USD ${entry.reservedUsd.toFixed(4)}).`,
    );
  }
  const ts = (input.now ?? (() => new Date()))().toISOString();
  const full: LedgerEntry = {
    ...entry,
    status: "reserved",
    createdAt: ts,
    updatedAt: ts,
  };
  const next: GlobalLedger = {
    ...ledger,
    entries: [...ledger.entries, full],
  };
  const put = await r2.put(LEDGER_KEY, JSON.stringify(next, null, 2), {
    contentType: "application/json",
    ifMatch: etag,
  });
  if (put.status < 200 || put.status >= 300) {
    throw new Error(
      `Gagal mengunci cadangan ledger di R2 (HTTP ${put.status}); panggilan AI dibatalkan.`,
    );
  }
  return full;
}

/** Updates a reserved ledger entry to settled/released, retrying ETag read on 412. */
export async function updateLedgerEntry(input: {
  r2: R2Client;
  entryId: string;
  status: "settled" | "released" | "reserved";
  actualUsd?: number;
  uncertain?: boolean;
  reason?: string;
  now?: () => Date;
  maxTries?: number;
}): Promise<void> {
  const maxTries = input.maxTries ?? 3;
  let lastStatus = 0;
  for (let attempt = 1; attempt <= maxTries; attempt++) {
    const { ledger, etag } = await readLedgerStrict(input.r2);
    const idx = ledger.entries.findIndex((e) => e.id === input.entryId);
    if (idx < 0) {
      throw new Error(`Baris ledger ${input.entryId} tidak ditemukan di R2.`);
    }
    const prev = ledger.entries[idx];
    const ts = (input.now ?? (() => new Date()))().toISOString();
    const updated: LedgerEntry = {
      ...prev,
      status: input.status,
      ...(input.actualUsd !== undefined ? { actualUsd: roundUsd(input.actualUsd) } : {}),
      ...(input.uncertain !== undefined ? { uncertain: input.uncertain } : {}),
      ...(input.reason !== undefined ? { reason: input.reason } : {}),
      updatedAt: ts,
    };
    const entries = [...ledger.entries];
    entries[idx] = updated;
    const put = await input.r2.put(
      LEDGER_KEY,
      JSON.stringify({ ...ledger, entries }, null, 2),
      { contentType: "application/json", ifMatch: etag },
    );
    lastStatus = put.status;
    if (put.status >= 200 && put.status < 300) return;
    if (put.status !== 412) break;
  }
  throw new Error(
    `Gagal memperbarui ledger R2 untuk ${input.entryId} setelah ${maxTries} percobaan (HTTP ${lastStatus}).`,
  );
}
