// @vitest-environment node
/**
 * Spec 032 R-13 on real data (local gate, Astra, PR D): the saved Nirmala
 * order (NV-P93ZQN) as a stored test order, then a fakta order made through
 * the real test entry (`/api/clinic-orders` with `from_order`) and run by the
 * real runner up to its fact book. DataForSEO, Firecrawl and the models are
 * recording doubles; the brand grouping replays the order's own saved answer
 * and the name forms use a stored classing. Offline and free; runs only with
 * CLINIC_REPLAY=1 and the export in .clinic-fixtures/ (never in Git):
 *
 *   CLINIC_REPLAY=1 npx vitest run --config vitest.live-provider.config.ts scripts/clinic-replay/from-order.spec.ts
 */
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getCloudflareContext: vi.fn() }));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: mocks.getCloudflareContext,
}));

import { POST as clinicOrderPOST } from "../../src/app/api/clinic-orders/route";
import { generateSyntheticLocalReport } from "../../src/lib/audit/local-direct-ten-audit";
import { runOrders, type RunnerDeps } from "../../src/lib/orders/runner";
import {
  approveOrder,
  createOrder,
  ensureOrderNumber,
  getOrder,
} from "../../src/lib/orders/store";
import { mailbox } from "../../src/lib/orders/orders.test-helper";
import { openFileD1 } from "../../src/lib/spending/sqlite-d1.test-helper";
import { usdToUnits } from "../../src/lib/spending/spend-ledger";
import type { Fact } from "../../src/lib/clinic-report/fact-book";
import { cari } from "../../src/lib/clinic-report/evidence-table";
import {
  frozenSearchIndex,
  RAW_DATA_KINDS,
  type FrozenCase,
} from "../../src/lib/clinic-report/fakta-case";
import { textFromHtml } from "../../src/lib/clinic-report/site-facts";
import type { NameFormClassifier } from "../../src/lib/clinic-report/name-forms";
import type { ClinicProviders } from "../../src/lib/clinic-report/providers";
import { syntheticClinicProviders } from "../../src/lib/clinic-report/providers-synthetic";
import { firstRecordAt, getRecord } from "../../src/lib/clinic-report/records";
import { FIXTURES } from "./load";

const NIRMALA = "b59e09014e51537f7f2fdc930838d247";
const TEST_CODE = "test-pass-code-of-at-least-24-chars";
const EMAIL = "owner@example.com";
const DATA_CALL =
  /^(siteMap|plain|rendered|markdown|searchVolume|businessInfo)\b/;

type Row = {
  item: string;
  body: string;
  cost_usd: number;
  ms: number;
  created_at: string;
};
const rows = (kind: string): Row[] => {
  const file = join(FIXTURES, NIRMALA, `${kind}.json`);
  return existsSync(file)
    ? (JSON.parse(readFileSync(file, "utf8"))[0].results as Row[])
    : [];
};

const run =
  process.env.CLINIC_REPLAY === "1" && existsSync(join(FIXTURES, NIRMALA));

let dir: string;
let d1: ReturnType<typeof openFileD1>;
let clock: Date;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "nuave-from-order-"));
  d1 = openFileD1(join(dir, "orders.sqlite"));
  clock = new Date();
  mocks.getCloudflareContext.mockReturnValue({
    env: {
      SPEND_DB: d1.db,
      ORDER_CREATE_CALLER_RATE_LIMITER: {
        limit: async () => ({ success: true }),
      },
    },
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      throw new Error("no network in this replay");
    }),
  );
  vi.stubEnv("NUAVE_NEW_AUDIT_ENABLED", "true");
  vi.stubEnv("NUAVE_AUDIT_MODE", "synthetic");
  vi.stubEnv("NUAVE_ENVIRONMENT", "production");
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

/** The saved order as a stored test order of the same email. */
async function storedNirmala(drop?: { kind: string; item: string }) {
  const saved = JSON.parse(
    readFileSync(join(FIXTURES, NIRMALA, "order.json"), "utf8"),
  )[0].results[0] as { intake_json: string };
  const { orderId } = await createOrder(d1.db, {
    email: EMAIL,
    businessName: "Nirmala Dental",
    website: "https://nirmaladental.com/",
    mode: "synthetic",
    environment: "production",
    paymentKind: "test",
    limitUsd: 10,
    dailyLimitUsd: 50,
    now: clock,
  });
  await approveOrder(d1.db, {
    orderId: orderId!,
    environment: "production",
    mode: "synthetic",
    intakeJson: saved.intake_json,
    businessName: "Nirmala Dental",
    promptIds: [],
    now: clock,
  });
  for (const kind of RAW_DATA_KINDS)
    for (const r of rows(kind)) {
      if (drop && drop.kind === kind && drop.item === r.item) continue;
      await d1.db
        .prepare(
          `INSERT INTO clinic_records (order_id, kind, item, body, cost_usd, ms, created_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
        )
        .bind(orderId, kind, r.item, r.body, r.cost_usd, r.ms, r.created_at)
        .run();
    }
  // The stored order ended long ago.
  await d1.db
    .prepare("UPDATE orders SET state = 'failed' WHERE id = ?1")
    .bind(orderId)
    .run();
  const order = (await getOrder(d1.db, orderId!))!;
  return { id: orderId!, number: await ensureOrderNumber(d1.db, order) };
}

async function fromOrder(number: string) {
  const response = await clinicOrderPOST(
    new Request("https://nuave.test/api/clinic-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        test_pass_code: TEST_CODE,
        website: "https://lain.test/",
        name: "Lain",
        area: "depok",
        email: EMAIL,
        recipe: "fakta",
        from_order: number,
      }),
    }),
  );
  expect(response.status).toBe(200);
  return ((await response.json()) as { order_id: string }).order_id;
}

/** Nirmala's phrases: all this clinic (the AC-01 reading). */
const storedClassifier: NameFormClassifier = async ({ candidates }) => ({
  classes: candidates.map((form) => ({
    form,
    class: "klinik_ini",
    name:
      /(?:klinik\s+(?:gigi\s+)?)?nirmala(?:\s+dental)?/i.exec(form)?.[0] ??
      form,
  })),
  costUsd: 0,
});

function doubles() {
  const base = syntheticClinicProviders({
    name: "Nirmala Dental",
    area: "Depok",
  });
  const brandsAnswer = JSON.parse(rows("brands-try").at(-1)!.body)
    .answer as string;
  const providers: ClinicProviders = {
    ...base,
    analyst: async (call) => {
      base.calls.push(`analyst ${call.purpose}`);
      if (call.purpose === "brands")
        return { text: brandsAnswer, costUsd: 0, cut: false };
      return base.analyst(call);
    },
  };
  const checks: string[] = [];
  const d: RunnerDeps = {
    db: d1.db,
    environment: "production",
    mode: "synthetic",
    siteOrigin: "https://v2.nuave.test",
    now: () => clock,
    execute: async () => {
      throw new Error("a clinic order never calls the one-source path");
    },
    generateReport: generateSyntheticLocalReport,
    checks: {
      send: async (input) => {
        checks.push(input.source);
        throw new Error("no DataForSEO in this replay");
      },
    },
    clinic: { providers: () => providers, classifyNames: storedClassifier },
    sender: mailbox().sender,
    sleep: async () => {},
    payments: {
      midtrans: null,
      limitUnits: null,
      dailyLimitUnits: null,
      founderEmail: "founder@nuave.test",
    },
  };
  return {
    d,
    dataCalls: () => [
      ...checks,
      ...base.calls.filter((c) => DATA_CALL.test(c)),
    ],
    modelCalls: () => base.calls.filter((c) => /^(chat|analyst)\b/.test(c)),
  };
}

async function runTo(d: RunnerDeps, orderId: string, kind: string) {
  for (let i = 0; i < 60; i++) {
    if (await getRecord(d1.db, orderId, kind)) break;
    await runOrders(d);
    clock = new Date(clock.getTime() + 61_000);
    const o = await getOrder(d1.db, orderId);
    if (o?.release_status) break;
  }
  return (await getOrder(d1.db, orderId))!;
}

describe.runIf(run)("Spec 032 R-13 on the saved Nirmala order", () => {
  it("runs from the test entry to the fact book with no data call, the old date and the AC-01 numbers", async () => {
    const source = await storedNirmala();
    const orderId = await fromOrder(source.number);
    const s = doubles();
    const o = await runTo(s.d, orderId, "fact-book");
    expect(o.release_status).toBeNull();
    expect(s.dataCalls()).toEqual([]);
    // Only the brand grouping (replayed) before the fact book.
    expect(s.modelCalls()).toEqual(["analyst brands"]);
    // The observation date is the saved order's (5 December 2026).
    const asked = await firstRecordAt(d1.db, orderId, "ask-chatgpt");
    expect(asked).toEqual(await firstRecordAt(d1.db, source.id, "ask-chatgpt"));
    expect(asked?.toISOString().slice(0, 10)).toBe("2026-12-05");
    // The evidence pack names the days the saved order asked and read, not
    // the day this replay runs (Astra, pemantauan 2).
    const readOn = (await firstRecordAt(d1.db, source.id, "recipe-page"))!
      .toISOString()
      .slice(0, 10);
    expect(readOn).toBe("2026-12-05");
    const pack = JSON.stringify(
      await getRecord(d1.db, orderId, "recipe-evidence"),
    );
    expect(pack).toContain(`Halaman dibaca: ${readOn}`);
    expect(pack).toContain("Jawaban ChatGPT dan Google diambil: 2026-12-05");
    // The review card's name form numbers: with the variants they are the
    // fact book's; the name as entered alone can only be lower.
    const forms = (await getRecord<{
      review: {
        main: Array<{
          key: string;
          withVariants: number[];
          nameOnly: number[];
        }>;
        disputed: unknown[];
      };
    }>(d1.db, orderId, "name-forms"))!;
    const main = Object.fromEntries(forms.review.main.map((m) => [m.key, m]));
    expect(main["chatgpt.tanpa_nama.sendiri"].withVariants).toEqual([15, 70]);
    expect(main["google.tanpa_nama.sendiri"].withVariants).toEqual([6, 30]);
    expect(forms.review.disputed).toEqual([]);
    const facts = (await getRecord<{ facts: Record<string, Fact> }>(
      d1.db,
      orderId,
      "fact-book",
    ))!.facts;
    const xy = (k: string) => [facts[k]?.x, facts[k]?.y];
    expect(xy("chatgpt.tanpa_nama.sendiri")).toEqual([15, 70]);
    expect(xy("google.tanpa_nama.sendiri")).toEqual([6, 30]);
    expect(xy("chatgpt.P2.sendiri")).toEqual([3, 5]);
    expect(xy("chatgpt.tanpa_nama.merek:FDC Dental Clinic")).toEqual([44, 70]);
    expect(xy("chatgpt.tanpa_nama.pertama:FDC Dental Clinic")).toEqual([
      22, 70,
    ]);
    // Every id is an answer of the stored order that names the clinic.
    for (const id of facts["chatgpt.P2.sendiri"].ids) {
      const [, code, repeat] = id.split("-");
      const ask = await getRecord(
        d1.db,
        source.id,
        "ask-chatgpt",
        `${code}-${repeat}`,
      );
      expect(JSON.stringify(ask)).toMatch(/nirmala/i);
    }
  });

  it("searches the whole frozen case: every crawled site page, not only the recipe pages (Fable, PR #262)", async () => {
    const source = await storedNirmala();
    const orderId = await fromOrder(source.number);
    const s = doubles();
    await runTo(s.d, orderId, "fact-book");
    const frozen = (await getRecord<FrozenCase>(
      d1.db,
      orderId,
      "case-frozen",
    ))!;
    const index = await frozenSearchIndex(d1.db, orderId, frozen);
    // Counted apart from the code under test: the saved crawled pages whose
    // text holds "gigi palsu" as whole words.
    const expected = rows("page").filter((r) => {
      const p = JSON.parse(r.body) as {
        plain: string | null;
        rendered: string | null;
      };
      const text = p.rendered ?? (p.plain ? textFromHtml(p.plain) : "");
      return /(?<![\p{L}\p{N}])gigi\s+palsu(?![\p{L}\p{N}])/iu.test(text);
    }).length;
    const hits = cari(index, "gigi palsu").found;
    const onSite = hits.filter((h) => h.kind === "situs");
    expect(expected).toBeGreaterThan(0);
    expect(onSite).toHaveLength(expected);
    expect(
      onSite.every((h) =>
        h.label.startsWith("halaman situs nirmaladental.com"),
      ),
    ).toBe(true);
    // The recipe pages alone hold fewer: the old search would have missed them.
    const recipeOnly = hits.filter((h) => h.kind === "halaman").length;
    expect(recipeOnly).toBeLessThan(onSite.length);
    // Profile fields beyond the quotable text: the opening days.
    expect(cari(index, "senin").found.map((h) => h.id)).toContain("P-1");
    // A phone number: searched by spelling, separators ignored (PR E1b,
    // Fable 77 option b).
    const phone = (
      JSON.parse(rows("profiles")[0].body) as Array<{
        profile: { phone?: string } | null;
      }>
    )[0].profile?.phone;
    expect(phone).toBeTruthy();
    expect(cari(index, phone!).found.map((h) => h.id)).toContain("P-1");
    expect(
      cari(index, phone!.replace(/\D/g, "").replace(/^/, "+")).found.map(
        (h) => h.id,
      ),
    ).toContain("P-1");
  });

  it("waits for the founder, with no call, when a stored page is missing", async () => {
    const source = await storedNirmala({ kind: "page", item: "003" });
    const orderId = await fromOrder(source.number);
    const s = doubles();
    const o = await runTo(s.d, orderId, "fact-book");
    expect(o.release_reason).toBe("stored_data_incomplete");
    expect(o.failure_code).toBeNull();
    expect(s.dataCalls()).toEqual([]);
    expect(s.modelCalls()).toEqual([]);
  });

  it("waits for the founder, with no call, when the room is too small", async () => {
    const source = await storedNirmala();
    const orderId = await fromOrder(source.number);
    await d1.db
      .prepare(
        `INSERT INTO provider_spend (id, day, status, provider, stage, reserved_units,
           held_units, created_at, kind, order_id, test)
         VALUES (?1, ?2, 'reserved', 'nuave', 'order_hold', ?3, ?3, ?4, 'order_hold', ?5, 1)`,
      )
      .bind(
        crypto.randomUUID(),
        clock.toISOString().slice(0, 10),
        usdToUnits(3),
        clock.toISOString(),
        orderId,
      )
      .run();
    const s = doubles();
    const o = await runTo(s.d, orderId, "fact-book");
    expect(o.release_reason).toBe("budget_short");
    expect(s.dataCalls()).toEqual([]);
    expect(s.modelCalls()).toEqual([]);
  });
});
