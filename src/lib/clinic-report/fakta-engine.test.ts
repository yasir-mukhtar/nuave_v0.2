// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { MailMessage, MailSender } from "../orders/mail";

const mocks = vi.hoisted(() => ({
  getCloudflareContext: vi.fn(),
  /** The email service the review route's Kirim reaches in synthetic mode
   * (a stand-in that keeps Resend's idempotency rule). */
  mail: { sender: null as unknown as MailSender },
}));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: mocks.getCloudflareContext,
}));
vi.mock("../orders/mail", async (original) => ({
  ...(await original<typeof import("../orders/mail")>()),
  fakeMailSender: () => (message: MailMessage) => mocks.mail.sender(message),
}));

import { POST as clinicOrderPOST } from "../../app/api/clinic-orders/route";
import { POST as reviewPOST } from "../../app/api/clinic-orders/review/route";
import { POST as reportPOST } from "../../app/api/report/route";
import { generateSyntheticLocalReport } from "../audit/local-direct-ten-audit";
import { syntheticCheckSend } from "../checks/synthetic";
import { cronClinic } from "../orders/cron";
import { sha256Hex } from "../orders/link-secret";
import { mailbox, secretIn } from "../orders/orders.test-helper";
import { runOrders, type RunnerDeps } from "../orders/runner";
import { ensureOrderNumber, getOrder, reportForLink } from "../orders/store";
import type { SpendDb } from "../spending/spend-ledger";
import { openFileD1 } from "../spending/sqlite-d1.test-helper";
import { faktaModels } from "./fakta-models";
import type { FaktaModels } from "./fakta-report";
import { CHECKER_MODEL, type ClinicProviders } from "./providers";
import { syntheticClinicProviders } from "./providers-synthetic";
import { existingE5Order } from "./e5-order.test-helper";
import { getRecord } from "./records";
import { reportRecord } from "./release";

// These tests run whole synthetic orders end to end (2-5 s each on a busy
// 4-core machine), which leaves no margin under vitest's 5 s default on a
// loaded CI runner. One file-wide limit instead of per-test exceptions.
vi.setConfig({ testTimeout: 20_000 });

// Spec 032 PR E5b: the engine runs a `fakta` order's report half through
// `faktaReportStep` with the fakta model adapters, from the test entry (the
// real route, R-13: a fakta order from a stored test order's data), with
// the real runner, migrations, review route, proof printer and Kirim. Every
// outside call is recorded. Synthetic providers, a fake Browser Run and a
// stand-in email service. No network, no model.

const TEST_CODE = "test-pass-code-of-at-least-24-chars";
const EMAIL = "owner@example.com";
const ORIGIN = "https://v2.nuave.test";
const allow = { limit: async () => ({ success: true }) };
const DATA_CALL =
  /^(siteMap|plain|rendered|markdown|searchVolume|businessInfo)$/;

let dir: string;
let d1: ReturnType<typeof openFileD1>;
let clock: Date;
/** The database the routes see (a killable one during a kill). */
let routeDb: SpendDb;
let printed: Array<{ report: { markdown: string } } | null>;

/** A PDF as Chromium writes it: pages, and an outline entry per heading. */
function fakePdf(titles: string[]): Uint8Array<ArrayBuffer> {
  const esc = (t: string) => t.replace(/[()\\]/g, "\\$&");
  return new TextEncoder().encode(
    [
      "%PDF-1.4",
      "1 0 obj\n<</Type /Catalog /Pages 2 0 R /Outlines 9 0 R>>\nendobj",
      "2 0 obj\n<</Type /Pages /Count 4>>\nendobj",
      ...[0, 1, 2, 3].map(
        (i) => `${100 + i} 0 obj\n<</Type /Page /Parent 2 0 R>>\nendobj`,
      ),
      ...titles.map(
        (t, i) =>
          `${10 + i} 0 obj\n<</Title (${esc(t)}) /Parent 9 0 R>>\nendobj`,
      ),
      "trailer\n<</Root 1 0 R>>\nstartxref\n123\n%%EOF\n",
    ].join("\n"),
  );
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "nuave-fakta-engine-"));
  d1 = openFileD1(join(dir, "orders.sqlite"));
  routeDb = d1.db;
  clock = new Date();
  printed = [];
  mocks.mail.sender = mailbox().sender;
  mocks.getCloudflareContext.mockImplementation(() => ({
    env: {
      SPEND_DB: routeDb,
      ORDER_CREATE_CALLER_RATE_LIMITER: allow,
      REVIEW_CALLER_RATE_LIMITER: allow,
      REPORT_DATA_CALLER_RATE_LIMITER: allow,
      BROWSER: {
        quickAction: async (_action: string, options: { url: string }) => {
          const code = new URL(options.url).hash.slice(1);
          const read = await reportPOST(
            post("/api/report", { print_token: code }),
          );
          const body = read.ok
            ? ((await read.json()) as { report: { markdown: string } })
            : null;
          printed.push(body);
          return new Response(
            body
              ? fakePdf(
                  [...body.report.markdown.matchAll(/^##\s+(.+)$/gm)].map(
                    (m) => m[1],
                  ),
                )
              : new TextEncoder().encode("not a pdf"),
          );
        },
      },
    },
  }));
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      throw new Error("no network in this test");
    }),
  );
  vi.stubEnv("NUAVE_NEW_AUDIT_ENABLED", "true");
  vi.stubEnv("NUAVE_AUDIT_MODE", "synthetic");
  vi.stubEnv("NUAVE_ENVIRONMENT", "production");
  vi.stubEnv("NUAVE_SITE_URL", ORIGIN);
  vi.stubEnv("NUAVE_TEST_PASS_CODE", TEST_CODE);
  vi.stubEnv("NUAVE_ORDER_SPEND_LIMIT_USD", "");
  vi.stubEnv("NUAVE_DAILY_SPEND_LIMIT_USD", "");
});
afterEach(() => {
  d1.close();
  rmSync(dir, { recursive: true, force: true });
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  mocks.getCloudflareContext.mockReset();
});

function post(path: string, body: unknown) {
  return new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function order(body: Record<string, unknown>) {
  const response = await clinicOrderPOST(
    post("/api/clinic-orders", {
      test_pass_code: TEST_CODE,
      website: "https://nirmala.test/",
      name: "Nirmala Dental",
      area: "depok",
      email: EMAIL,
      ...body,
    }),
  );
  expect(response.status).toBe(200);
  return ((await response.json()) as { order_id: string }).order_id;
}

type Card = {
  result: string;
  card: {
    version: string | null;
    canSend: boolean;
    released: boolean;
    reason: string | null;
    state: string;
    pdf: { ok: boolean } | null;
    percobaanGagal: unknown[];
  };
};
async function card(number: string, action = "view", extra = {}) {
  const r = await reviewPOST(
    post("/api/clinic-orders/review", {
      test_pass_code: TEST_CODE,
      order_number: number,
      action,
      ...extra,
    }),
  );
  return r.ok ? ((await r.json()) as Card) : null;
}

/** One outside call: which client, what for, and which model. */
type Call = { client: string; purpose?: string; model?: string };

/** Providers that record every call (synthetic answers), and the runner
 * deps that use them: the fakta adapters over the same clients, unless
 * `fakta` says otherwise. */
function setup(
  options: {
    fakta?: (providers: ClinicProviders) => FaktaModels | null;
    db?: SpendDb;
  } = {},
) {
  const base = syntheticClinicProviders({
    name: "Nirmala Dental",
    area: "Depok",
  });
  const calls: Call[] = [];
  const providers = new Proxy(base, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        const call = args[0] as { purpose?: string; model?: string };
        calls.push({
          client: String(prop),
          ...(prop === "chat" || prop === "analyst"
            ? {
                purpose: call.purpose,
                model: prop === "chat" ? call.model : "analyst",
              }
            : {}),
        });
        return value.apply(target, args);
      };
    },
  }) as ClinicProviders;
  const checks: string[] = [];
  const d: RunnerDeps = {
    db: options.db ?? d1.db,
    environment: "production",
    mode: "synthetic",
    siteOrigin: ORIGIN,
    now: () => clock,
    execute: async () => {
      throw new Error("a clinic order never calls the one-source path");
    },
    generateReport: generateSyntheticLocalReport,
    checks: {
      send: async (input) => {
        checks.push(input.source);
        return syntheticCheckSend({ ...input, now: clock });
      },
    },
    clinic: {
      providers: () => providers,
      faktaModels: () =>
        options.fakta ? options.fakta(providers) : faktaModels(providers),
    },
    sender: mailbox().sender,
    sleep: async () => {},
    payments: {
      midtrans: null,
      limitUnits: null,
      dailyLimitUnits: null,
      founderEmail: "founder@nuave.test",
    },
  };
  const model = () => calls.filter((c) => c.purpose !== undefined);
  return {
    d,
    calls,
    /** DataForSEO (asks, volume, profiles) and Firecrawl calls. */
    dataCalls: () => [
      ...checks,
      ...calls.filter((c) => DATA_CALL.test(c.client)).map((c) => c.client),
    ],
    /** The Qwen name-form classifier (R-03): allowed. */
    nameForms: () =>
      model().filter(
        (c) => c.model === CHECKER_MODEL && c.purpose === "name-forms",
      ),
    /** Any other Qwen checker call (L2, L4, L6): never. */
    checkers: () =>
      model().filter(
        (c) =>
          (c.model === CHECKER_MODEL && c.purpose !== "name-forms") ||
          /^r-l[246]/.test(c.purpose ?? ""),
      ),
    /** The old E5 report half's calls (plan, sheet, fixes, writer, checks,
     * editor) and the older report steps: never. */
    oldReport: () =>
      model().filter((c) =>
        /^(r-l|plan-|analyst$|reask$|write$|rewrite$|decide$)/.test(
          c.purpose ?? "",
        ),
      ),
    /** The fakta report half's model calls. */
    fakta: () =>
      model()
        .filter((c) => /^f-l[135]-/.test(c.purpose ?? ""))
        .map((c) => c.purpose!),
    model,
  };
}

/** Runs until the order waits for the founder, ends, or `until` holds. */
async function run(
  d: RunnerDeps,
  orderId: string,
  until: () => Promise<boolean> = async () => false,
) {
  for (let i = 0; i < 200; i++) {
    if (await until()) break;
    await runOrders(d).catch(() => {});
    clock = new Date(clock.getTime() + 61_000);
    const o = await getOrder(d1.db, orderId);
    if (
      o?.release_status ||
      (o?.state !== "running" && o?.state !== "reporting")
    )
      break;
  }
  return (await getOrder(d1.db, orderId))!;
}

/** A stored test order (R-13): an E5 test order whose data is complete,
 * run with its own providers (not counted). New E5 orders are refused since
 * PR 5, so it is one made before that. */
async function storedOrder() {
  const id = await existingE5Order(d1.db, { email: EMAIL, now: clock });
  const s = setup();
  const o = await run(
    s.d,
    id,
    async () => (await getOrder(d1.db, id))?.state === "reporting",
  );
  expect(o.state).toBe("reporting");
  const number = await ensureOrderNumber(d1.db, o);
  // The stored order ended long ago: the runner only runs the new one, so
  // every call recorded below is the fakta order's.
  await d1.db
    .prepare("UPDATE orders SET state = 'failed' WHERE id = ?1")
    .bind(id)
    .run();
  return { id, number };
}

/** The record kinds an order has. */
async function kindsOf(orderId: string): Promise<string[]> {
  const { results } = await d1.db
    .prepare(
      "SELECT DISTINCT kind FROM clinic_records WHERE order_id = ?1 ORDER BY kind",
    )
    .bind(orderId)
    .all<{ kind: string }>();
  return results.map((r) => r.kind);
}

/**
 * A database for a process that dies: every operation works until a write
 * for which `killAfter` is true has been made; from then on every
 * operation throws, as nothing more can happen in a dead process (the
 * runner's lease is never released, the step error never recorded).
 */
function killable(
  base: SpendDb,
  killAfter: (sql: string, values: unknown[]) => boolean,
) {
  let dead = false;
  const alive = () => {
    if (dead) throw new Error("process killed");
  };
  type Bound = {
    run(): Promise<unknown>;
    first(): Promise<unknown>;
    all(): Promise<unknown>;
    runSync(): unknown;
  };
  const db = {
    prepare(sql: string) {
      alive();
      const statement = base.prepare(sql);
      return {
        bind(...values: unknown[]) {
          alive();
          const b = statement.bind(...values) as unknown as Bound;
          const after = <T>(r: T): T => {
            if (killAfter(sql, values)) dead = true;
            return r;
          };
          return {
            runSync: () => (alive(), after(b.runSync())),
            run: async () => (alive(), after(await b.run())),
            first: async () => (alive(), b.first()),
            all: async () => (alive(), b.all()),
          };
        },
      };
    },
    async batch(statements: unknown[]) {
      alive();
      return base.batch(statements as never);
    },
  } as unknown as SpendDb;
  return { db, killed: () => dead };
}

const recordWrite =
  (kind: string, item?: (i: string) => boolean) =>
  (sql: string, values: unknown[]) =>
    /INSERT OR IGNORE INTO clinic_records/.test(sql) &&
    values[1] === kind &&
    (!item || item(String(values[2])));

describe("Spec 032 PR E5b: a fakta order's report half in the engine", () => {
  it("from the test entry on stored data (R-13): faktaReportStep with the fakta adapters, zero data calls, zero Qwen L2/L4/L6, zero old E5 report steps; only the R-03 classifier uses Qwen", async () => {
    const source = await storedOrder();
    const orderId = await order({ recipe: "fakta", from_order: source.number });
    const s = setup();
    const o = await run(s.d, orderId);
    expect(o.release_status).toBe("awaiting");
    expect(o.release_reason).toBe("report_done");
    expect(o.failure_code).toBeNull();

    // The call recorder, every try of every outside call.
    expect(s.dataCalls()).toEqual([]);
    expect(s.checkers()).toEqual([]);
    expect(s.oldReport()).toEqual([]);
    expect(s.nameForms().length).toBeGreaterThan(0);
    expect(s.fakta()).toEqual([
      "f-l1-rencana",
      "f-l1-bagian-1",
      "f-l1-bagian-2",
      "f-l1-bagian-3",
      "f-l1-bagian-4",
      "f-l1-sintesis",
      "f-l3-naskah",
      "f-l5-pembaca",
    ]);
    // Nothing else: the name forms, the brand grouping of the copied data
    // (data half), and the fakta calls.
    expect(
      s
        .model()
        .filter(
          (c) =>
            c.purpose !== "name-forms" &&
            c.purpose !== "brands" &&
            !/^f-l[135]-/.test(c.purpose ?? ""),
        ),
    ).toEqual([]);
    // L1 and L5 through the analyst client, L3 through the GLM writer.
    expect(
      s
        .model()
        .filter((c) => /^f-/.test(c.purpose ?? ""))
        .every((c) =>
          c.purpose!.startsWith("f-l3-")
            ? c.client === "chat" && c.model !== CHECKER_MODEL
            : c.client === "analyst",
        ),
    ).toBe(true);

    // The records: the fakta path's, never the E5 report half's.
    const kinds = await kindsOf(orderId);
    expect(kinds).toEqual(
      expect.arrayContaining([
        "f-l1-call",
        "f-l1-sheet",
        "f-l3-call",
        "report",
      ]),
    );
    expect(kinds.filter((k) => /^r-|^pack$/.test(k))).toEqual([]);
    const saved = (await reportRecord(d1.db, orderId))!;
    expect(
      (saved.report as unknown as { periksa?: { passed: boolean } }).periksa
        ?.passed,
    ).toBe(true);
  });

  it("without its model adapters, the order waits for the founder: never the E5 report steps, never a checker", async () => {
    const source = await storedOrder();
    const orderId = await order({ recipe: "fakta", from_order: source.number });
    const s = setup({ fakta: () => null });
    const o = await run(s.d, orderId);
    expect(o.release_status).toBe("awaiting");
    expect(o.release_reason).toBe("fakta_models_unavailable");
    expect(o.failure_code).toBeNull();
    expect(s.dataCalls()).toEqual([]);
    expect(s.checkers()).toEqual([]);
    expect(s.oldReport()).toEqual([]);
    expect(s.fakta()).toEqual([]);
    // The case is built; no report half record exists.
    expect(await getRecord(d1.db, orderId, "fact-book")).not.toBeNull();
    expect(await getRecord(d1.db, orderId, "report")).toBeNull();
    expect((await kindsOf(orderId)).filter((k) => /^(r-|f-l)/.test(k))).toEqual(
      [],
    );
  });

  it("the cron's settings: synthetic fakta adapters in synthetic mode; none under test in live mode (the order would wait)", () => {
    const synthetic = cronClinic("synthetic").clinic!;
    const intake = {
      name: "Nirmala Dental",
      website: "https://nirmala.test/",
      area: { key: "depok", name: "Depok" },
      recipe: "fakta",
    } as never;
    expect(synthetic.faktaModels?.(intake)).not.toBeNull();
    vi.stubEnv("NUAVE_AUDIT_MODE", "live");
    vi.stubEnv("CHEAPERINFERENCE_API_KEY", "ci");
    vi.stubEnv("NUAVE_ANTHROPIC_API_KEY", "an");
    expect(cronClinic("live").clinic!.faktaModels?.(intake)).toBeNull();
  });
});

describe("Spec 032 PR E5b, Astra point 2: recovery after the process dies, then Kirim twice", () => {
  it("kills after the L3 draft is saved, after the PDF proof is saved, and after the email service accepted (before it is recorded): no saved step asked again, the PDF is the reviewed version's, one email with one idempotency key whose link opens that version", async () => {
    const source = await storedOrder();
    const orderId = await order({ recipe: "fakta", from_order: source.number });
    const number = await ensureOrderNumber(
      d1.db,
      (await getOrder(d1.db, orderId))!,
    );

    // 1. Kill right after the L3 draft is saved.
    const k1 = killable(
      d1.db,
      recordWrite("f-l3-call", (i) => i.startsWith("naskah#")),
    );
    const first = setup({ db: k1.db });
    await run(first.d, orderId, async () => k1.killed());
    expect(k1.killed()).toBe(true);
    expect(first.fakta().at(-1)).toBe("f-l3-naskah");
    expect(first.fakta()).not.toContain("f-l5-pembaca");
    // The dead process never released its lease: the restart waits it out.
    clock = new Date(clock.getTime() + 10 * 60_000);
    const second = setup();
    const o = await run(second.d, orderId);
    expect(o.release_reason).toBe("report_done");
    // Saved model steps are read, never asked again.
    expect(second.fakta()).toEqual(["f-l5-pembaca"]);
    expect(second.dataCalls()).toEqual([]);

    // 2. Kill right after the PDF proof is saved (the card's first view).
    const k2 = killable(d1.db, recordWrite("report-pdf"));
    routeDb = k2.db;
    expect(await card(number)).toBeNull(); // the process died mid-request
    expect(k2.killed()).toBe(true);
    expect(printed).toHaveLength(1);
    routeDb = d1.db;
    const shown = (await card(number))!;
    // Not printed again; the proof is the version on the card, and the
    // page it printed is that version's report.
    expect(printed).toHaveLength(1);
    const reviewed = (await reportRecord(d1.db, orderId))!;
    expect(shown.card.version).toBe(reviewed.version);
    expect(shown.card.pdf?.ok).toBe(true);
    expect(printed[0]?.report.markdown).toBe(reviewed.report.markdown);
    expect(shown.card.canSend).toBe(true);

    // PR E5c (Fable, PR #269 note 3): the runner restarted after the PDF
    // kill asks no model and no data, prints nothing and sends no email.
    const afterPdf = setup();
    const pdfMail = resendLike();
    for (let i = 0; i < 3; i++) {
      await runOrders({ ...afterPdf.d, sender: pdfMail.sender }).catch(
        () => {},
      );
      clock = new Date(clock.getTime() + 61_000);
    }
    expect(afterPdf.model()).toEqual([]);
    expect(afterPdf.dataCalls()).toEqual([]);
    // Nothing to the recipient. The one internal "siap ditinjau" notice the
    // queue wrote goes to the founder once (its first try), never again.
    expect(pdfMail.calls.filter((m) => m.to === EMAIL)).toEqual([]);
    expect(
      pdfMail.calls.map((m) => [m.to, m.idempotencyKey.replace(/-[^-]+$/, "")]),
    ).toEqual(
      pdfMail.calls.length
        ? [["founder@nuave.test", expect.stringMatching(/^nuave-notice-/)]]
        : [],
    );
    expect(pdfMail.calls.every((m) => m.idempotencyKey.endsWith("-1"))).toBe(
      true,
    );
    expect(printed).toHaveLength(1);
    expect((await getOrder(d1.db, orderId))!.release_status).toBe("awaiting");

    // 3. Kirim: the email service accepts, then the process dies before
    // the acceptance is recorded.
    const service = resendLike();
    let dead = false;
    mocks.mail.sender = async (message) => {
      const answer = await service.sender(message);
      // Dead from here: the acceptance is never written.
      dead = true;
      return answer;
    };
    routeDb = {
      prepare: (sql: string) => {
        if (dead) throw new Error("process killed");
        return d1.db.prepare(sql);
      },
      batch: async (statements: never) => {
        if (dead) throw new Error("process killed");
        return d1.db.batch(statements);
      },
    } as unknown as SpendDb;
    expect(
      await card(number, "kirim", { version: shown.card.version }),
    ).toBeNull();
    expect(service.calls).toHaveLength(1);
    expect(service.inbox()).toHaveLength(1);
    const between = (await getOrder(d1.db, orderId))!;
    expect(between.state).toBe("reporting");
    expect(between.release_version).toBe(reviewed.version);

    // PR E5c (Fable, PR #269 note 3): the runner restarted after the email
    // kill asks no model and no data, and sends no second email.
    const afterMail = setup();
    for (let i = 0; i < 3; i++) {
      await runOrders({ ...afterMail.d, sender: service.sender }).catch(
        () => {},
      );
      clock = new Date(clock.getTime() + 61_000);
    }
    expect(afterMail.model()).toEqual([]);
    expect(afterMail.dataCalls()).toEqual([]);
    expect(service.calls).toHaveLength(1);
    expect(service.inbox()).toHaveLength(1);
    expect((await getOrder(d1.db, orderId))!.state).toBe("reporting");

    // Restart; Kirim is pressed twice.
    routeDb = d1.db;
    mocks.mail.sender = service.sender;
    const again = (await card(number, "kirim", {
      version: shown.card.version,
    }))!;
    expect(again.result).toBe("sent");
    const twice = (await card(number, "kirim", {
      version: shown.card.version,
    }))!;
    expect(twice.result).not.toBe("sent");
    // One email reached the recipient; every send used the same key.
    expect(service.inbox()).toHaveLength(1);
    expect(service.calls).toHaveLength(2);
    expect(new Set(service.calls.map((c) => c.idempotencyKey)).size).toBe(1);
    const delivered = (await getOrder(d1.db, orderId))!;
    expect(delivered.state).toBe("delivered");
    // The link opens the reviewed version.
    const opened = await reportForLink(d1.db, {
      linkHash: await sha256Hex(secretIn(service.inbox()[0])),
      environment: "production",
      now: clock,
    });
    expect(JSON.parse(opened!.report_json!).markdown).toBe(
      reviewed.report.markdown,
    );
    // After all three deaths, no model step was asked twice.
    const all = [...first.fakta(), ...second.fakta()];
    expect(all.filter((p, i) => all.indexOf(p) !== i)).toEqual([]);
  });

  it("a model call cut off by a dead process before its answer was saved gets its possible cost recorded, and is tried again on restart", async () => {
    const source = await storedOrder();
    const orderId = await order({ recipe: "fakta", from_order: source.number });
    // Dies as soon as the reader's try is on record (the call is in flight).
    const k = killable(
      d1.db,
      recordWrite("f-l5-try", (i) => i.startsWith("pembaca#")),
    );
    const first = setup({ db: k.db });
    await run(first.d, orderId, async () => k.killed());
    expect(k.killed()).toBe(true);
    clock = new Date(clock.getTime() + 10 * 60_000);
    const second = setup();
    const o = await run(second.d, orderId);
    expect(o.release_reason).toBe("report_done");
    expect(second.fakta()).toEqual(["f-l5-pembaca"]);
    const gagal = await d1.db
      .prepare(
        "SELECT body FROM clinic_records WHERE order_id = ?1 AND kind = 'f-l5-gagal'",
      )
      .bind(orderId)
      .all<{ body: string }>();
    expect(gagal.results.map((r) => JSON.parse(r.body))).toEqual([
      expect.objectContaining({
        langkah: "pembaca",
        percobaan: 1,
        terputus: 1,
        taksiran: 1,
      }),
    ]);
  });
});

/** An email service that keeps Resend's idempotency rule: a key seen
 * before is answered with the first message's id and not delivered again. */
function resendLike() {
  const calls: MailMessage[] = [];
  const delivered = new Map<string, MailMessage>();
  const sender: MailSender = async (message) => {
    calls.push(message);
    if (!delivered.has(message.idempotencyKey))
      delivered.set(message.idempotencyKey, message);
    return { accepted: true, messageId: `re_${message.idempotencyKey}` };
  };
  return {
    sender,
    calls,
    inbox: () => [...delivered.values()].filter((m) => m.to === EMAIL),
  };
}
