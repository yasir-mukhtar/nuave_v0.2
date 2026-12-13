/**
 * Test-only (gold recipe port, PR 6b-2): the engine around a gold recipe
 * ("emas") order, as it runs on the site: the real test entry
 * (`/api/clinic-orders`), the real runner one cron run at a time
 * (`runOrders`), the real review route, the migrations in a local SQLite
 * D1. Every outside call goes to recording stand-ins: the synthetic clinic
 * providers and the synthetic checks. In live mode the stand-ins book their
 * cost in the spend ledger the way the live clients do (a data call
 * reserves and settles its own row; a recipe call claims the row its
 * attempt reserved), so the ledger sees every call of the order. No model
 * or provider is called, the network is closed, and nothing is paid.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, vi } from "vitest";

import { POST as clinicOrderPOST } from "../../../app/api/clinic-orders/route";
import { POST as reviewPOST } from "../../../app/api/clinic-orders/review/route";
import { generateSyntheticLocalReport } from "../../audit/local-direct-ten-audit";
import { syntheticCheckSend } from "../../checks/synthetic";
import type { MailMessage } from "../../orders/mail";
import { mailbox } from "../../orders/orders.test-helper";
import { runOrders, type RunnerDeps } from "../../orders/runner";
import {
  ensureOrderNumber,
  getOrder,
  type OrderMode,
} from "../../orders/store";
import { reserveProviderSpend } from "../../spending/provider-spend";
import { SPEND_UNITS_PER_USD } from "../../spending/spend-ledger";
import { openFileD1 } from "../../spending/sqlite-d1.test-helper";
import { faktaModels } from "../fakta-models";
import type { KartuEmas } from "./kartu";
import type { NameFormClassifier } from "../name-forms";
import { claimCallerReserved, type ClinicProviders } from "../providers";
import { syntheticClinicProviders } from "../providers-synthetic";

export const KODE_UJI = "test-pass-code-of-at-least-24-chars";
export const EMAIL = "owner@example.com";
export const ASAL = "https://v2.nuave.test";
export const BUILD_A = "a".repeat(40);
export const BUILD_B = "b".repeat(40);
export const BUILD_C = "c".repeat(40);

const allow = { limit: async () => ({ success: true }) };

/** One outside call a stand-in received, and the cron run it came in. */
export type Panggilan = {
  client: string;
  purpose?: string;
  model?: string;
  putaran: number;
};

/** What a stand-in does for one try of one model call (by its purpose). */
export type Respon = {
  text?: string;
  cut?: boolean;
  /** The finish reason; null: none (a stream closed mid-answer). */
  stop?: string | null;
  /** What the provider billed (live). Default USD 0.05 for the analyst and
   * 0.01 for the chat client. */
  costUsd?: number;
  /** No bill came back with the answer. */
  tanpaTagihan?: true;
  /** Thrown instead of answering. */
  lempar?: unknown;
};

export type OpsiRunner = {
  /** The build this runner is; default the build of admission. */
  build?: string | null;
  /** The answer of a model call, by purpose and try; undefined: the
   * synthetic answer. */
  jawab?: (purpose: string, ke: number) => Respon | undefined;
  /** Live: what a data call costs in USD, by client or purpose (default
   * USD 0.001 each). */
  biaya?: (apa: string) => number | undefined;
  /** A data call that throws instead of answering, by client. */
  lemparData?: (client: string) => unknown;
  /** The fakta model steps over the same stand-ins (a fakta order). */
  fakta?: true;
  classifyNames?: NameFormClassifier;
  /** The runner's mode, when it is not the world's. */
  mode?: OrderMode;
};

type Mocks = {
  getCloudflareContext: ReturnType<typeof vi.fn>;
};

/** Opens the engine for one test. Call `tutup` after it. */
export function bukaMesin(mocks: Mocks, mode: OrderMode = "synthetic") {
  const dir = mkdtempSync(join(tmpdir(), "nuave-emas-mesin-"));
  // As D1 does, this database refuses a LIKE pattern over 50 bytes (PR
  // 7b: a version is 64 characters, so no query may match one with LIKE).
  const d1 = openFileD1(join(dir, "orders.sqlite"), { d1LikeLimit: true });
  // One clock for the routes (`new Date()`) and the runner (`deps.now`):
  // only `Date` is faked, never the timers.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-12T02:00:00.000Z"));
  const majukan = (ms: number) => {
    vi.setSystemTime(Date.now() + ms);
  };
  let putaran = 0;
  let tertutup = false;
  /** Every email any sender was asked to send (the runner's and, in
   * synthetic mode, the review route's). */
  const surat = mailbox();
  /** Every page Browser Run was asked to print. */
  const cetak: string[] = [];
  /** PR 7a: what Browser Run answers for a page it is asked to print;
   * null: bytes that are no PDF. */
  const peramban: {
    cetak: ((options: Record<string, unknown>) => Promise<Response>) | null;
  } = { cetak: null };
  mocks.getCloudflareContext.mockImplementation(() => ({
    env: {
      SPEND_DB: d1.db,
      ORDER_CREATE_CALLER_RATE_LIMITER: allow,
      REVIEW_CALLER_RATE_LIMITER: allow,
      REPORT_DATA_CALLER_RATE_LIMITER: allow,
      REPORT_PDF_CALLER_RATE_LIMITER: allow,
      BROWSER: {
        quickAction: async (
          _action: string,
          options: { url: string } & Record<string, unknown>,
        ) => {
          cetak.push(options.url);
          return peramban.cetak
            ? peramban.cetak(options)
            : new Response(new TextEncoder().encode("not a pdf"));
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
  vi.stubEnv("NUAVE_AUDIT_MODE", mode);
  vi.stubEnv("NUAVE_ENVIRONMENT", "production");
  vi.stubEnv("NUAVE_SITE_URL", ASAL);
  vi.stubEnv("NUAVE_TEST_PASS_CODE", KODE_UJI);
  vi.stubEnv("NUAVE_ORDER_SPEND_LIMIT_USD", "");
  vi.stubEnv("NUAVE_DAILY_SPEND_LIMIT_USD", "");
  vi.stubEnv("NUAVE_ORDER_EMAIL_ALLOWLIST", EMAIL);
  vi.stubEnv("NUAVE_RESEP_EMAS", "on");
  vi.stubEnv("NUAVE_BUILD_ID", BUILD_A);
  if (mode === "live") {
    vi.stubEnv("NUAVE_PROVIDER", "openai");
    vi.stubEnv("OPENAI_API_KEY", "offline-test-key");
    vi.stubEnv("CHEAPERINFERENCE_API_KEY", "offline-test-key");
    vi.stubEnv("RESEND_API_KEY", "offline-test-resend-key");
    vi.stubEnv("NUAVE_MAIL_FROM", "Nuave <laporan@nuave.test>");
    vi.stubEnv("MIDTRANS_SERVER_KEY", "offline-test-midtrans-key");
    vi.stubEnv("MIDTRANS_IS_PRODUCTION", "false");
    vi.stubEnv("NUAVE_FOUNDER_ALERT_EMAIL", "founder@nuave.test");
  }

  const post = (path: string, body: unknown) =>
    new Request(`${ASAL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  const m = {
    d1,
    db: d1.db,
    mode,
    now: () => new Date(),
    majukan,
    surat,
    cetak,
    peramban,
    /** The emails addressed to the customer (never the founder's). */
    suratPelanggan: (): MailMessage[] =>
      surat.sent.filter((s) => s.to === EMAIL),

    /** A request to the test entry, as the form sends it. */
    pesan(body: Record<string, unknown> = {}) {
      return clinicOrderPOST(
        post("/api/clinic-orders", {
          test_pass_code: KODE_UJI,
          website: "https://nirmala.test/",
          name: "Nirmala Dental",
          area: "depok",
          email: EMAIL,
          ...body,
        }),
      );
    },
    /** A gold recipe order, admitted: its id. */
    async pesanEmas(body: Record<string, unknown> = {}): Promise<string> {
      const response = await m.pesan({ recipe: "emas", ...body });
      expect(response.status).toBe(200);
      return ((await response.json()) as { order_id: string }).order_id;
    },
    async nomor(orderId: string): Promise<string> {
      return ensureOrderNumber(d1.db, (await getOrder(d1.db, orderId))!);
    },
    /** The review route: the card and the result of an action, or null. */
    async kartu(
      orderId: string,
      action = "view",
      extra: Record<string, unknown> = {},
    ) {
      // The founder acts some time after the order stopped.
      if (action !== "view") majukan(30_000);
      const r = await reviewPOST(
        post("/api/clinic-orders/review", {
          test_pass_code: KODE_UJI,
          order_number: await m.nomor(orderId),
          action,
          ...extra,
        }),
      );
      if (action !== "view") majukan(1_000);
      return r.ok
        ? ((await r.json()) as {
            result: string;
            card: Record<string, unknown> & {
              recipe?: string;
              reason: string | null;
              since: string | null;
              releaseStatus: string | null;
              canSend: boolean;
              released: boolean;
              version: string | null;
              limitUsd: number | null;
              emas:
                | ({
                    tunggu: {
                      code: string;
                      alasan: string;
                      build: { asal: string; berjalan: string } | null;
                    } | null;
                    laporan: { judul: string; status: string } | null;
                    setujuVersi?: {
                      needUsd: number;
                      roomUsd: number;
                      cukup: boolean;
                      dariBahan: boolean;
                    } | null;
                    setujuVersiTakTerbaca?: boolean;
                    /** PR 7b: Kirim's gate. */
                    kirim?: { bisa: boolean; kurang: string[] };
                  } & Partial<KartuEmas>)
                | null;
            };
          })
        : null;
    },
    /** The review route's raw answer (PR 7a: a PDF, or a neutral
     * refusal), with the code given or another. */
    async tinjau(
      orderId: string,
      action: string,
      extra: Record<string, unknown> = {},
    ): Promise<Response> {
      return reviewPOST(
        post("/api/clinic-orders/review", {
          test_pass_code: KODE_UJI,
          order_number: await m.nomor(orderId),
          action,
          ...extra,
        }),
      );
    },

    /** The runner's deps for this world, with recording stand-ins. */
    runner(o: OpsiRunner = {}) {
      const runMode = o.mode ?? mode;
      const base = syntheticClinicProviders({
        name: "Nirmala Dental",
        area: "Depok",
      });
      const calls: Panggilan[] = [];
      const tries = new Map<string, number>();
      const live = runMode === "live";
      /** A data call: live, it reserves and settles its own ledger row. */
      const data = async <T>(
        client: string,
        provider: string,
        run: () => Promise<T>,
      ): Promise<T> => {
        calls.push({ client, putaran });
        const lempar = o.lemparData?.(client);
        if (lempar !== undefined) throw lempar;
        if (!live) return run();
        const usd = o.biaya?.(client) ?? 0.001;
        const spend = await reserveProviderSpend({
          provider,
          stage: "observation",
          usd,
        });
        const r = await run();
        await spend.settle(usd);
        return r;
      };
      type ModelCall = {
        purpose: string;
        stage: string;
        model?: string;
        reserved?: { id: string; boundUsd: number };
      };
      /** A model call: a recipe call claims its attempt's row; any other
       * reserves and settles its own. */
      const model = async <
        T extends {
          text: string;
          costUsd: number;
          cut?: boolean;
          meta?: { stop: string | null } & Record<string, unknown>;
        },
      >(
        client: "chat" | "analyst",
        call: ModelCall,
        run: () => Promise<T>,
      ): Promise<T> => {
        calls.push({
          client,
          purpose: call.purpose,
          model: client === "chat" ? call.model : "analyst",
          putaran,
        });
        const provider =
          client === "analyst" ? "anthropic" : "cheaper-inference";
        const ke = (tries.get(call.purpose) ?? 0) + 1;
        tries.set(call.purpose, ke);
        const r = o.jawab?.(call.purpose, ke);
        let own: Awaited<ReturnType<typeof reserveProviderSpend>> | null = null;
        const dataUsd = o.biaya?.(call.purpose) ?? 0.001;
        if (live) {
          if (call.reserved)
            await claimCallerReserved(call.reserved, provider, 0);
          else
            own = await reserveProviderSpend({
              provider,
              stage: call.stage,
              usd: dataUsd,
            });
        }
        if (r?.lempar !== undefined) throw r.lempar;
        const out = await run();
        await own?.settle(dataUsd);
        const costUsd = call.reserved
          ? r?.tanpaTagihan
            ? call.reserved.boundUsd
            : (r?.costUsd ?? (client === "chat" ? 0.01 : 0.05))
          : live
            ? dataUsd
            : out.costUsd;
        return {
          ...out,
          ...(r?.text !== undefined ? { text: r.text } : {}),
          ...(r?.cut ? { cut: true } : {}),
          costUsd,
          ...(call.reserved ? { costBilled: !r?.tanpaTagihan } : {}),
          ...(out.meta && r?.stop !== undefined
            ? { meta: { ...out.meta, stop: r.stop } }
            : {}),
        };
      };
      const providers: ClinicProviders = {
        siteMap: (url) => data("siteMap", "firecrawl", () => base.siteMap(url)),
        plain: (url) => data("plain", "firecrawl", () => base.plain(url)),
        rendered: (url) =>
          data("rendered", "firecrawl", () => base.rendered(url)),
        markdown: (url) =>
          data("markdown", "firecrawl", () => base.markdown(url)),
        chat: (call) => model("chat", call, () => base.chat(call)),
        analyst: (call) => model("analyst", call, () => base.analyst(call)),
        searchVolume: (keywords, code) =>
          data("searchVolume", "dataforseo", () =>
            base.searchVolume(keywords, code),
          ),
        businessInfo: (keyword, code) =>
          data("businessInfo", "dataforseo", () =>
            base.businessInfo(keyword, code),
          ),
      };
      const d: RunnerDeps = {
        db: d1.db,
        environment: "production",
        mode: runMode,
        siteOrigin: ASAL,
        now: () => new Date(),
        execute: async () => {
          throw new Error("a clinic order never calls the one-source path");
        },
        generateReport: generateSyntheticLocalReport,
        checks: {
          send: (input) =>
            data(`ask-${input.source}`, "dataforseo", async () =>
              syntheticCheckSend({ ...input, now: new Date() }),
            ),
        },
        clinic: {
          providers: () => providers,
          emasBuild: o.build === undefined ? BUILD_A : o.build,
          ...(o.fakta ? { faktaModels: () => faktaModels(providers) } : {}),
          ...(o.classifyNames ? { classifyNames: o.classifyNames } : {}),
        },
        sender: surat.sender,
        sleep: async () => {},
        payments: {
          midtrans: null,
          limitUnits: null,
          dailyLimitUnits: null,
          founderEmail: "founder@nuave.test",
        },
      };
      const purposes = () =>
        calls.filter((c) => c.purpose !== undefined).map((c) => c.purpose!);
      return {
        d,
        calls,
        purposes,
        /** Every model call in order, as "<client> <purpose>". */
        urutan: () =>
          calls
            .filter((c) => c.purpose !== undefined)
            .map((c) => `${c.client} ${c.purpose}`),
        /** The gold recipe's own calls, in order. */
        resep: () => purposes().filter((p) => p.startsWith("resep-")),
        /** The calls of every other report writer: the fakta report half,
         * the E5 one, and the rules pipeline's. */
        penulisLain: () =>
          purposes().filter((p) =>
            /^(f-l|r-l|plan-|analyst$|reask$|write$|rewrite$|decide$|check$)/.test(
              p,
            ),
          ),
        /** Calls that fetch data (asks, pages, volume, profiles). */
        data: () => calls.filter((c) => c.purpose === undefined),
      };
    },

    /** Cron runs, one at a time, until the order waits for the founder or
     * ends, or `sampai` holds. The clock moves a minute after each. */
    async jalan(
      d: RunnerDeps,
      orderId: string,
      sampai: () => Promise<boolean> | boolean = () => false,
      maks = 250,
    ) {
      for (let i = 0; i < maks; i++) {
        if (await sampai()) break;
        putaran += 1;
        await runOrders(d).catch(() => {});
        majukan(61_000);
        const o = await getOrder(d1.db, orderId);
        if (
          o?.release_status ||
          (o?.state !== "running" && o?.state !== "reporting")
        )
          break;
      }
      return (await getOrder(d1.db, orderId))!;
    },
    /** Exactly one cron run. */
    async sekali(d: RunnerDeps, orderId: string) {
      return m.jalan(d, orderId, () => false, 1);
    },

    order: (orderId: string) => getOrder(d1.db, orderId),
    rows<T = Record<string, unknown>>(
      sql: string,
      ...v: Array<string | number>
    ): T[] {
      return d1.query<T>(sql, ...v);
    },
    record<T>(orderId: string, kind: string, item = ""): T | null {
      const r = d1.query<{ body: string }>(
        "SELECT body FROM clinic_records WHERE order_id = ? AND kind = ? AND item = ?",
        orderId,
        kind,
        item,
      )[0];
      return r ? (JSON.parse(r.body) as T) : null;
    },
    /** What the order's calls hold in the ledger, and its hold, in USD. */
    buku(orderId: string): { terpakai: number; hold: number | null } {
      const used = d1.query<{ u: number }>(
        "SELECT COALESCE(SUM(held_units), 0) AS u FROM provider_spend WHERE kind = 'order_call' AND order_id = ?",
        orderId,
      )[0].u;
      const hold = d1.query<{ h: number }>(
        "SELECT reserved_units AS h FROM provider_spend WHERE kind = 'order_hold' AND order_id = ?",
        orderId,
      )[0];
      return {
        terpakai: used / SPEND_UNITS_PER_USD,
        hold: hold ? hold.h / SPEND_UNITS_PER_USD : null,
      };
    },
    /** Rows left by requests: orders and ledger rows. */
    jejak() {
      return {
        orders: d1.query<{ n: number }>("SELECT COUNT(*) AS n FROM orders")[0]
          .n,
        spend: d1.query<{ n: number }>(
          "SELECT COUNT(*) AS n FROM provider_spend",
        )[0].n,
        records: d1.query<{ n: number }>(
          "SELECT COUNT(*) AS n FROM clinic_records",
        )[0].n,
      };
    },
    /** Nothing of the order reached the customer: no email was asked of
     * any sender for them, no email is on record, and no link, version or
     * saved report exists on the order. */
    async tidakTerkirim(orderId: string) {
      expect(m.suratPelanggan()).toEqual([]);
      expect(
        d1.query("SELECT kind FROM order_emails WHERE order_id = ?", orderId),
      ).toEqual([]);
      const o = (await getOrder(d1.db, orderId))!;
      expect(o.link_hash).toBeNull();
      expect(o.release_link_pending ?? null).toBeNull();
      expect(o.release_version ?? null).toBeNull();
      expect(o.report_json).toBeNull();
      expect(o.state).not.toBe("delivered");
      expect(cetak).toEqual([]);
      expect(
        d1.query(
          "SELECT kind FROM clinic_records WHERE order_id = ? AND kind IN ('report', 'report-pdf')",
          orderId,
        ),
      ).toEqual([]);
    },
    tutup() {
      if (tertutup) return;
      tertutup = true;
      d1.close();
      rmSync(dir, { recursive: true, force: true });
      vi.useRealTimers();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      mocks.getCloudflareContext.mockReset();
    },
  };
  return m;
}

export type Mesin = ReturnType<typeof bukaMesin>;
