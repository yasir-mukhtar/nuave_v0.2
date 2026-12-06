import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getCloudflareContext: vi.fn() }));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: mocks.getCloudflareContext,
}));

import { POST as pdfPOST } from "../../app/api/report/pdf/route";
import { POST as reportPOST } from "../../app/api/report/route";
import { pdfFileName } from "../../app/audit/report/report-pdf";
import { generateSyntheticLocalReport } from "../audit/local-direct-ten-audit";
import { syntheticCheckSend } from "../checks/synthetic";
import { newLinkSecret, sha256Hex } from "../orders/link-secret";
import type { MailMessage, MailSender } from "../orders/mail";
import { makeOrder, secretIn, T0 } from "../orders/orders.test-helper";
import {
  CLINIC_PDF_FOOTER,
  PRINT_TOKEN_PATTERN,
  clinicPdfRequest,
} from "../orders/report-pdf";
import {
  runOrders,
  sendReleasedClinicReport,
  type RunnerDeps,
} from "../orders/runner";
import { approveOrder, getOrder } from "../orders/store";
import type { SpendDb } from "../spending/spend-ledger";
import { openFileD1 } from "../spending/sqlite-d1.test-helper";
import { EMAIL_PDF_LINE } from "../report-pdf/fixed-text";
import { clinicArea } from "./areas";
import { clinicIntakeJson, type ClinicRecipe } from "./intake";
import type { ClinicProviders } from "./providers";
import { putRecord } from "./records";
import { queueForFounder, releaseVersion, reviewCard } from "./release";
import { passChecks } from "./release.test-helper";

// Spec 032 R-15 (PDF), AC-04 and AC-05b (PDF part): the finished Nirmala
// report, released by Kirim on a `fakta` test order, goes out as one email
// whose link opens the report and whose PDF downloads. The real runner
// send, the real report and PDF routes and the migrations on the sqlite D1
// helper; a sender that keeps Resend's idempotency rule; a fake Browser Run
// that opens the print page with the print code it is given (the report
// route) and answers PDF bytes. No network, no data or model provider.
// The real Browser Run is checked on the PR preview.

const NIRMALA = readFileSync(
  join(
    process.cwd(),
    "experiments/laporan-konsultan/m5-nirmala-selesai/hasil/laporan.md",
  ),
  "utf8",
);
const TITLE = NIRMALA.split("\n")[0]!.replace(/^#\s+/, "");
const DEPOK = clinicArea("depok")!;
const OWNER = "owner@example.com";
const ORIGIN = "https://v2.nuave.test";
const PDF_BYTES = "%PDF-1.7 fake clinic report";

let dir: string;
let d1: ReturnType<typeof openFileD1>;
let clock: Date;
let browserCalls: Array<{ action: string; options: Record<string, unknown> }>;
/** What the print page read with each print code (null: refused). */
let printed: Array<Record<string, unknown> | null>;
/** Browser Run's answer after it opened the print page. */
let browserAnswer: () => Promise<Response>;
let withBrowser: boolean;
let networkCalls: number;

function bind() {
  mocks.getCloudflareContext.mockReturnValue({
    env: {
      SPEND_DB: d1.db,
      REPORT_DATA_CALLER_RATE_LIMITER: {
        limit: async () => ({ success: true }),
      },
      REPORT_PDF_CALLER_RATE_LIMITER: {
        limit: async () => ({ success: true }),
      },
      ...(withBrowser
        ? {
            BROWSER: {
              quickAction: async (
                action: string,
                options: Record<string, unknown>,
              ) => {
                browserCalls.push({ action, options });
                // The print page sends its fragment as the print code.
                const code = new URL(String(options.url)).hash.slice(1);
                const read = await readReport({ print_token: code });
                printed.push(
                  read.ok
                    ? ((await read.json()) as Record<string, unknown>)
                    : null,
                );
                return browserAnswer();
              },
            },
          }
        : {}),
    },
  });
}

function setClock(at: Date) {
  clock = at;
  vi.setSystemTime(at);
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "nuave-release-pdf-"));
  d1 = openFileD1(join(dir, "orders.sqlite"));
  browserCalls = [];
  printed = [];
  browserAnswer = async () =>
    new Response(PDF_BYTES, {
      headers: { "Content-Type": "application/pdf" },
    });
  withBrowser = true;
  networkCalls = 0;
  vi.useFakeTimers({ now: T0, toFake: ["Date"] });
  setClock(T0);
  vi.stubEnv("NUAVE_ENVIRONMENT", "production");
  vi.stubEnv("NUAVE_SITE_URL", ORIGIN);
  // Nothing here may reach the network: a provider call would come here.
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      networkCalls += 1;
      throw new Error("no network in this test");
    }),
  );
  for (const method of ["info", "warn"] as const)
    vi.spyOn(console, method).mockImplementation(() => {});
  bind();
});
afterEach(() => {
  d1.close();
  rmSync(dir, { recursive: true, force: true });
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  mocks.getCloudflareContext.mockReset();
});

/** A sender that behaves like Resend: a repeated idempotency key is
 * answered with the first message's id and not delivered again. */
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
    inbox: () => [...delivered.values()].filter((m) => m.to === OWNER),
  };
}

/** A clinic test order of this recipe whose report waits for review: the
 * Nirmala report saved as the engine saves it (the `report` record). */
async function readyOrder(recipe: ClinicRecipe = "fakta") {
  const orderId = await makeOrder(d1.db, {
    now: clock,
    limitUsd: 5,
    dailyLimitUsd: 20,
  });
  expect(
    await approveOrder(d1.db, {
      orderId,
      environment: "production",
      mode: "synthetic",
      intakeJson: clinicIntakeJson({
        name: "Nirmala Dental",
        website: "https://nirmala.test/",
        area: DEPOK,
        recipe,
      }),
      businessName: "Nirmala Dental",
      promptIds: [],
      now: clock,
    }),
  ).toBe(true);
  await d1.db
    .prepare("UPDATE orders SET state = 'reporting' WHERE id = ?1")
    .bind(orderId)
    .run();
  await putRecord(d1.db, {
    orderId,
    kind: "report",
    body: { title: TITLE, markdown: NIRMALA, fallback: [] },
    now: clock,
  });
  if (recipe === "fakta") {
    expect(
      await queueForFounder(d1.db, {
        orderId,
        reason: "report_done",
        now: clock,
      }),
    ).toBe(true);
    // R-08 passed and the PDF of this version opened (PR E2).
    await passChecks(d1.db, orderId, clock);
  }
  return orderId;
}

function sendDeps(sender: MailSender, db: SpendDb = d1.db) {
  return {
    db,
    sender,
    siteOrigin: ORIGIN,
    now: () => clock,
    sleep: async () => {},
  };
}

/** The database as a Worker that stops right after the email service
 * accepted the email: the record of the accepted send is never written. */
function stopsAfterAccepted(db: SpendDb): SpendDb {
  let stopped = false;
  return new Proxy(db, {
    get(target, prop, receiver) {
      if (prop !== "prepare") return Reflect.get(target, prop, receiver);
      return (sql: string) => {
        if (!stopped && sql.includes("INSERT INTO order_emails")) {
          stopped = true;
          throw new Error("worker stopped");
        }
        return target.prepare(sql);
      };
    },
  }) as SpendDb;
}

const post = (
  handler: (request: Request) => Promise<Response>,
  path: string,
  body: unknown,
) =>
  handler(
    new Request(`${ORIGIN}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
const readReport = (body: unknown) => post(reportPOST, "/api/report", body);
const askPdf = (secret: string) => post(pdfPOST, "/api/report/pdf", { secret });

async function emailRows(orderId: string) {
  return (
    await d1.db
      .prepare("SELECT kind, result FROM order_emails WHERE order_id = ?1")
      .bind(orderId)
      .all<{ kind: string; result: string }>()
  ).results;
}

/** The runner with providers that count every call: none may happen. */
function runnerDeps(sender: MailSender) {
  let providerCalls = 0;
  const counting = new Proxy({} as ClinicProviders, {
    get() {
      return () => {
        providerCalls += 1;
        throw new Error("no data or model provider call after Kirim");
      };
    },
  });
  const deps: RunnerDeps = {
    db: d1.db,
    environment: "production",
    mode: "synthetic",
    siteOrigin: ORIGIN,
    now: () => clock,
    execute: async () => {
      providerCalls += 1;
      throw new Error("no one-source call");
    },
    generateReport: generateSyntheticLocalReport,
    checks: {
      send: async (input) => syntheticCheckSend({ ...input, now: clock }),
    },
    clinic: { providers: () => counting },
    sender,
    sleep: async () => {},
  };
  return { deps, providerCalls: () => providerCalls };
}

describe("AC-04: the Nirmala report, from Kirim to the email, the page and the PDF", () => {
  it("one email, a link that keeps working, and a portrait PDF of the released version, across two interruptions", async () => {
    const orderId = await readyOrder();
    const waiting = await getOrder(d1.db, orderId);
    const card = await reviewCard(d1.db, {
      orderNumber: waiting!.order_number!,
      environment: "production",
      mode: "synthetic",
    });
    expect(card?.canSend).toBe(true);
    const mail = resendLike();

    // Kirim. The Worker stops right after the email service accepted.
    expect(
      await releaseVersion(d1.db, {
        orderId,
        version: card!.version!,
        now: clock,
      }),
    ).toBe("released");
    await expect(
      sendReleasedClinicReport(
        sendDeps(mail.sender, stopsAfterAccepted(d1.db)),
        orderId,
      ),
    ).rejects.toThrow("worker stopped");
    expect(mail.inbox()).toHaveLength(1);
    const email = mail.inbox()[0]!;
    const secret = secretIn(email);
    expect(email.text).toContain(`${ORIGIN}/r#${secret}`);
    // R-15: the email mentions the PDF (the line of a report with a PDF;
    // the two-source line names parts this report does not have).
    expect(email.text).toContain(
      "Di halaman laporan, pilih Download PDF untuk menyimpan versi PDF.",
    );
    expect(email.text).not.toContain(EMAIL_PDF_LINE);

    // The recipient opens the link: the released report, with its PDF.
    setClock(new Date(clock.getTime() + 60_000));
    const page = await readReport({ secret });
    expect(page.status).toBe(200);
    const shown = (await page.json()) as {
      report: { kind: string; title: string; markdown: string };
      pdf?: boolean;
    };
    expect(shown.report).toMatchObject({
      kind: "clinic-v1",
      title: TITLE,
      markdown: NIRMALA,
    });
    expect(shown.pdf).toBe(true);

    // "Download PDF": Browser Run opens the print page, then the connection is
    // lost before the PDF comes back.
    browserAnswer = async () => {
      throw new Error("connection lost");
    };
    const lost = await askPdf(secret);
    expect(lost.status).toBe(502);
    expect(await lost.json()).toMatchObject({ code: "pdf_failed" });
    expect(browserCalls).toHaveLength(1);

    // Continued: Kirim again finishes the send without a second email.
    setClock(new Date(clock.getTime() + 5 * 60_000));
    expect(await sendReleasedClinicReport(sendDeps(mail.sender), orderId)).toBe(
      "delivered",
    );
    expect(mail.calls).toHaveLength(2);
    expect(mail.calls[1]!.idempotencyKey).toBe(mail.calls[0]!.idempotencyKey);
    expect(secretIn(mail.calls[1]!)).toBe(secret);
    expect(mail.inbox()).toHaveLength(1);
    expect(await emailRows(orderId)).toEqual([
      { kind: "ready", result: "accepted" },
    ]);
    expect((await getOrder(d1.db, orderId))?.state).toBe("delivered");

    // Download PDF again: the PDF of the released version.
    browserAnswer = async () =>
      new Response(PDF_BYTES, {
        headers: { "Content-Type": "application/pdf" },
      });
    const pdf = await askPdf(secret);
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get("Content-Type")).toBe("application/pdf");
    expect(pdf.headers.get("Cache-Control")).toContain("no-store");
    expect(pdfFileName(pdf.headers.get("Content-Disposition"))).toBe(
      "Laporan-Nuave-Nirmala-Dental.pdf",
    );
    expect(await pdf.text()).toBe(PDF_BYTES);
    expect(browserCalls).toHaveLength(2);

    // Browser Run got the print page with a single-use print code, never
    // the secret, and the portrait A4 layout.
    for (const call of browserCalls) {
      expect(call.action).toBe("pdf");
      const url = new URL(String(call.options.url));
      expect(`${url.origin}${url.pathname}`).toBe(`${ORIGIN}/r/print`);
      expect(url.hash.slice(1)).toMatch(PRINT_TOKEN_PATTERN);
      expect(String(call.options.url)).not.toContain(secret);
      expect(call.options).toEqual(
        clinicPdfRequest({ url: String(call.options.url) }),
      );
      expect(call.options.pdfOptions).toMatchObject({
        format: "a4",
        landscape: false,
        displayHeaderFooter: true,
        footerTemplate: CLINIC_PDF_FOOTER,
      });
    }
    const codes = browserCalls.map((call) =>
      new URL(String(call.options.url)).hash.slice(1),
    );
    expect(new Set(codes).size).toBe(2);
    // Each print code opened the released report, with both appendices.
    expect(printed).toHaveLength(2);
    for (const read of printed) {
      const report = read?.report as { kind: string; markdown: string };
      expect(report.kind).toBe("clinic-v1");
      expect(report.markdown).toBe(NIRMALA);
      expect(report.markdown).toContain("## Lampiran A.");
      expect(report.markdown).toContain("## Lampiran B.");
    }
    // A print code opens nothing a second time.
    expect((await readReport({ print_token: codes[1] })).status).toBe(404);

    // The link still works, and the runner leaves the order alone: no
    // data or model provider call, no network, no second email.
    const runner = runnerDeps(mail.sender);
    for (let i = 0; i < 3; i++) {
      await runOrders(runner.deps);
      setClock(new Date(clock.getTime() + 61_000));
    }
    expect((await readReport({ secret })).status).toBe(200);
    expect(runner.providerCalls()).toBe(0);
    expect(networkCalls).toBe(0);
    expect(mail.inbox()).toHaveLength(1);
  });
});

describe("AC-05b: the PDF is the released version's", () => {
  it("downloads the released version even after the saved report changed", async () => {
    const orderId = await readyOrder();
    const mail = resendLike();
    const version = (await reviewCard(d1.db, {
      orderNumber: (await getOrder(d1.db, orderId))!.order_number!,
      environment: "production",
      mode: "synthetic",
    }))!.version!;
    expect(await releaseVersion(d1.db, { orderId, version, now: clock })).toBe(
      "released",
    );
    // A second Kirim, then a changed report record afterwards.
    expect(await releaseVersion(d1.db, { orderId, version, now: clock })).toBe(
      "already_released",
    );
    expect(await sendReleasedClinicReport(sendDeps(mail.sender), orderId)).toBe(
      "delivered",
    );
    await putRecord(d1.db, {
      orderId,
      kind: "report",
      body: { title: "Lain", markdown: "# Lain\n\nVersi lain.", fallback: [] },
      now: clock,
    });
    const secret = secretIn(mail.inbox()[0]!);
    const pdf = await askPdf(secret);
    expect(pdf.status).toBe(200);
    const bytes = new Uint8Array(await pdf.arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    expect((printed[0]?.report as { markdown: string }).markdown).toBe(NIRMALA);
    expect(mail.inbox()).toHaveLength(1);
  });
});

describe("only a released fakta clinic report has a PDF (every other report unchanged)", () => {
  async function linkFor(orderId: string, released: boolean) {
    const secret = newLinkSecret();
    await d1.db
      .prepare(
        `UPDATE orders SET report_json = ?2, link_hash = ?3, link_off = 0,
           link_expires_at = '2099-01-01T00:00:00.000Z',
           release_version = ?4
         WHERE id = ?1`,
      )
      .bind(
        orderId,
        JSON.stringify({ kind: "clinic-v1", title: TITLE, markdown: NIRMALA }),
        await sha256Hex(secret),
        released ? "0123456789abcdef" : null,
      )
      .run();
    return secret;
  }

  it("an E5 clinic report, and a fakta report saved without Kirim, keep pdf_unavailable and no PDF flag", async () => {
    for (const [recipe, released] of [
      ["e5", false],
      ["e5", true],
      ["fakta", false],
    ] as const) {
      const orderId = await readyOrder(recipe);
      const secret = await linkFor(orderId, released);
      const page = await readReport({ secret });
      expect(page.status).toBe(200);
      expect(await page.json()).not.toHaveProperty("pdf");
      const pdf = await askPdf(secret);
      expect(pdf.status).toBe(501);
      expect(await pdf.json()).toMatchObject({ code: "pdf_unavailable" });
    }
    expect(browserCalls).toEqual([]);
  });

  it("a released fakta report without Browser Run answers pdf_unavailable (the page prints)", async () => {
    withBrowser = false;
    bind();
    const orderId = await readyOrder();
    const secret = await linkFor(orderId, true);
    expect((await readReport({ secret }).then((r) => r.json())).pdf).toBe(true);
    const pdf = await askPdf(secret);
    expect(pdf.status).toBe(501);
  });
});
