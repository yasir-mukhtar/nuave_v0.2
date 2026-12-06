// @vitest-environment node
/**
 * Spec 032 PR E5b on real data (local gate; Astra, 89-astra-e5.md point 1):
 * the saved Nirmala order (NV-P93ZQN) as a stored test order, then a fakta
 * order made through the real test entry (`/api/clinic-orders` with
 * `from_order`, R-13) and run by the real runner from its data to the review
 * queue. The engine sends the report half to `faktaReportStep` with the
 * runner's `faktaModels`: here the sample answers stored with the tests
 * (`contoh/nirmala/`), never a real model. A recorder notes every try of
 * every outside call: DataForSEO, Firecrawl, the model clients, the name
 * form classifier (R-03, a stored classing in place of the Qwen call) and
 * the fakta model steps. Offline and free; runs only with CLINIC_REPLAY=1
 * and the export in .clinic-fixtures/ (never in Git). With
 * CLINIC_REPLAY_OUT it writes `mesin.md`, the recorder's list.
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getCloudflareContext: vi.fn() }));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: mocks.getCloudflareContext,
}));

import { POST as clinicOrderPOST } from "../../src/app/api/clinic-orders/route";
import { generateSyntheticLocalReport } from "../../src/lib/audit/local-direct-ten-audit";
import type {
  FaktaModels,
  FaktaSavedReport,
} from "../../src/lib/clinic-report/fakta-report";
import { RAW_DATA_KINDS } from "../../src/lib/clinic-report/fakta-case";
import type { NameFormClassifier } from "../../src/lib/clinic-report/name-forms";
import type { ClinicProviders } from "../../src/lib/clinic-report/providers";
import { syntheticClinicProviders } from "../../src/lib/clinic-report/providers-synthetic";
import { getRecord } from "../../src/lib/clinic-report/records";
import { mailbox } from "../../src/lib/orders/orders.test-helper";
import { runOrders, type RunnerDeps } from "../../src/lib/orders/runner";
import {
  approveOrder,
  createOrder,
  ensureOrderNumber,
  getOrder,
} from "../../src/lib/orders/store";
import { openFileD1 } from "../../src/lib/spending/sqlite-d1.test-helper";
import { sampleModels, samples } from "./fakta-order";
import { FIXTURES } from "./load";

const NIRMALA = "b59e09014e51537f7f2fdc930838d247";
const TEST_CODE = "test-pass-code-of-at-least-24-chars";
const EMAIL = "owner@example.com";
const DATA_CALL =
  /^(siteMap|plain|rendered|markdown|searchVolume|businessInfo)$/;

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

const sample = samples().find((s) => s.id === NIRMALA);
const run =
  process.env.CLINIC_REPLAY === "1" &&
  !!sample &&
  existsSync(join(FIXTURES, NIRMALA));
const OUT = process.env.CLINIC_REPLAY_OUT
  ? resolve(process.env.CLINIC_REPLAY_OUT)
  : null;

let dir: string;
let d1: ReturnType<typeof openFileD1>;
let clock: Date;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "nuave-fakta-engine-"));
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

/** The saved order as a stored test order of the same email, ended. */
async function storedNirmala() {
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
    for (const r of rows(kind))
      await d1.db
        .prepare(
          `INSERT INTO clinic_records (order_id, kind, item, body, cost_usd, ms, created_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
        )
        .bind(orderId, kind, r.item, r.body, r.cost_usd, r.ms, r.created_at)
        .run();
  await d1.db
    .prepare("UPDATE orders SET state = 'failed' WHERE id = ?1")
    .bind(orderId)
    .run();
  const order = (await getOrder(d1.db, orderId!))!;
  return { id: orderId!, number: await ensureOrderNumber(d1.db, order) };
}

describe.runIf(run)(
  "Spec 032 PR E5b: the engine's fakta report half on the saved Nirmala order",
  () => {
    it("from the test entry to the review queue: zero DataForSEO/Firecrawl, zero Qwen L2/L4/L6, zero old E5 report steps; the R-03 classifier apart", async () => {
      const source = await storedNirmala();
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
            from_order: source.number,
          }),
        }),
      );
      expect(response.status).toBe(200);
      const orderId = ((await response.json()) as { order_id: string })
        .order_id;

      // The recorder: every outside call, in order.
      const log: string[] = [];
      const base = syntheticClinicProviders({
        name: "Nirmala Dental",
        area: "Depok",
      });
      const brandsAnswer = JSON.parse(rows("brands-try").at(-1)!.body)
        .answer as string;
      const providers = new Proxy(base, {
        get(target, prop, receiver) {
          const value = Reflect.get(target, prop, receiver);
          if (typeof value !== "function") return value;
          return (...args: unknown[]) => {
            const c = args[0] as { purpose?: string; model?: string };
            log.push(
              prop === "chat" || prop === "analyst"
                ? `${String(prop)} ${c.purpose}${c.model ? ` ${c.model}` : ""}`
                : String(prop),
            );
            if (prop === "analyst" && c.purpose === "brands")
              return Promise.resolve({
                text: brandsAnswer,
                costUsd: 0,
                cut: false,
              });
            return value.apply(target, args);
          };
        },
      }) as ClinicProviders;
      const samples = sampleModels(sample!);
      const classify: NameFormClassifier = async (input) => {
        log.push("R-03 penggolong bentuk nama (klasifikasi tersimpan)");
        return samples.classify(input);
      };
      const tagged = (
        tahap: string,
        f: FaktaModels["penyelidik"],
      ): FaktaModels["penyelidik"] => {
        return async (call) => {
          log.push(`${tahap} ${call.langkah} (jawaban contoh)`);
          return f(call);
        };
      };
      const models: FaktaModels = {
        penyelidik: tagged("L1", samples.models.penyelidik),
        naskah: tagged("L3", samples.models.naskah),
        pembaca: tagged("L5", samples.models.pembaca),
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
            log.push(`DataForSEO ${input.source}`);
            throw new Error("no DataForSEO in this replay");
          },
        },
        clinic: {
          providers: () => providers,
          classifyNames: classify,
          faktaModels: () => models,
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
      let o = (await getOrder(d1.db, orderId))!;
      for (let i = 0; i < 120 && !o.release_status; i++) {
        await runOrders(d);
        clock = new Date(clock.getTime() + 61_000);
        o = (await getOrder(d1.db, orderId))!;
      }
      expect(o.release_status).toBe("awaiting");
      expect(o.release_reason).toBe("report_done");

      const data = [
        ...checks,
        ...log.filter((l) => DATA_CALL.test(l.split(" ")[0])),
      ];
      const qwenChecker = log.filter(
        (l) => /^chat r-l[246]/.test(l) || / qwen/.test(l),
      );
      const oldReport = log.filter((l) =>
        /^(chat|analyst) (r-l|plan-|analyst$|reask$|write$|rewrite$|decide$)/.test(
          l,
        ),
      );
      expect(data).toEqual([]);
      expect(qwenChecker).toEqual([]);
      expect(oldReport).toEqual([]);
      // The R-03 classifier is counted apart; the brand grouping of the
      // copied data replays the order's own saved answer.
      expect(log.filter((l) => l.startsWith("R-03")).length).toBeGreaterThan(0);
      expect(log.filter((l) => /^(chat|analyst) /.test(l))).toEqual([
        "analyst brands",
      ]);
      const fakta = log.filter((l) => /^L[135] /.test(l));
      expect(fakta[0]).toBe("L1 rencana (jawaban contoh)");
      expect(fakta.slice(-2)).toEqual([
        "L3 naskah (jawaban contoh)",
        "L5 pembaca (jawaban contoh)",
      ]);
      // No E5 report record in the new order.
      const { results } = await d1.db
        .prepare(
          "SELECT DISTINCT kind FROM clinic_records WHERE order_id = ?1 ORDER BY kind",
        )
        .bind(orderId)
        .all<{ kind: string }>();
      const kinds = results.map((r) => r.kind);
      expect(kinds.filter((k) => /^r-|^pack$/.test(k))).toEqual([]);
      const report = (await getRecord<FaktaSavedReport>(
        d1.db,
        orderId,
        "report",
      ))!;
      expect(report.periksa.passed).toBe(true);

      if (OUT) {
        mkdirSync(OUT, { recursive: true });
        writeFileSync(
          join(OUT, "mesin.md"),
          [
            "# Pencatat panggilan: pesanan fakta dari formulir uji (R-13), mesin sampai antrean",
            "",
            `Pesanan asal ${source.number}; pesanan baru menunggu Yasir dengan alasan \`${o.release_reason}\`.`,
            "",
            `- DataForSEO dan Firecrawl: ${data.length}`,
            `- Pemeriksa Qwen L2/L4/L6: ${qwenChecker.length}`,
            `- Langkah laporan E5 lama: ${oldReport.length}`,
            `- Penggolong bentuk nama R-03: ${log.filter((l) => l.startsWith("R-03")).length}`,
            `- Langkah model fakta (L1, L3, L5): ${fakta.length}`,
            `- Jenis catatan pesanan baru: ${kinds.join(", ")}`,
            "",
            "## Semua panggilan, berurutan",
            "",
            ...log.map((l, i) => `${i + 1}. ${l}`),
            "",
          ].join("\n"),
        );
      }
    }, 60_000);
  },
);
