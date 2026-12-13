// @vitest-environment node
/**
 * Gold recipe port, PR 7a: the report pages, the proof print and the
 * delivery of the OTHER recipes are unchanged. A `fakta` test order and an
 * E5 order made before PR 5 are taken through the real routes this PR
 * touches (the review route, the report data route, the PDF route) and the
 * real senders, on a local SQLite D1, with every SQL statement, every
 * request to Browser Run, every email and every answer recorded.
 *
 * The SHA-256 of each recording is pinned to what the commit BEFORE this
 * PR (d486ac2, the head of PR 6b-2) gave for this very file. So for these
 * two recipes this PR sends the same SQL in the same order, asks Browser
 * Run for the same pages with the same options, sends the same email and
 * answers the same pages. No model or provider is called.
 */
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { MailMessage, MailSender } from "../../orders/mail";

const mocks = vi.hoisted(() => ({
  getCloudflareContext: vi.fn(),
  mail: { sender: null as unknown as MailSender },
}));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: mocks.getCloudflareContext,
}));
vi.mock("../../orders/mail", async (original) => ({
  ...(await original<typeof import("../../orders/mail")>()),
  fakeMailSender: () => (message: MailMessage) => mocks.mail.sender(message),
}));

import { POST as clinicOrderPOST } from "../../../app/api/clinic-orders/route";
import { POST as reviewPOST } from "../../../app/api/clinic-orders/review/route";
import { POST as pdfPOST } from "../../../app/api/report/pdf/route";
import { POST as reportPOST } from "../../../app/api/report/route";
import { generateSyntheticLocalReport } from "../../audit/local-direct-ten-audit";
import { syntheticCheckSend } from "../../checks/synthetic";
import { mailbox, secretIn } from "../../orders/orders.test-helper";
import { runOrders, type RunnerDeps } from "../../orders/runner";
import { ensureOrderNumber, getOrder } from "../../orders/store";
import type { SpendDb } from "../../spending/spend-ledger";
import { openFileD1 } from "../../spending/sqlite-d1.test-helper";
import { existingE5Order } from "../e5-order.test-helper";
import type { ClinicProviders } from "../providers";
import { putRecord } from "../records";
import { queueForFounder } from "../release";
import { PASSED_R08 } from "../release.test-helper";

vi.setConfig({ testTimeout: 60_000 });

const KODE = "test-pass-code-of-at-least-24-chars";
const EMAIL = "owner@example.com";
const ASAL = "https://v2.nuave.test";
const NIRMALA = readFileSync(
  join(
    process.cwd(),
    "experiments/laporan-konsultan/m5-nirmala-selesai/hasil/laporan.md",
  ),
  "utf8",
);
const JUDUL = NIRMALA.split("\n")[0]!.replace(/^#\s+/, "");
const allow = { limit: async () => ({ success: true }) };
const sha = (v: unknown) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex");

let dir: string;
let d1: ReturnType<typeof openFileD1>;
/** Every SQL statement prepared while recording, in order. */
let sql: string[];
/** Every request to Browser Run, its print code masked. */
let cetak: unknown[];
let merekam: boolean;
let surat: ReturnType<typeof mailbox>;

/** The database, with every statement's text recorded. */
function perekam(db: SpendDb): SpendDb {
  return new Proxy(db, {
    get(target, prop, receiver) {
      if (prop !== "prepare") return Reflect.get(target, prop, receiver);
      return (text: string) => {
        if (merekam) sql.push(text.replace(/\s+/g, " ").trim());
        return target.prepare(text);
      };
    },
  }) as SpendDb;
}

const post = (
  handler: (r: Request) => Promise<Response>,
  path: string,
  body: unknown,
) =>
  handler(
    new Request(`${ASAL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );

/** A PDF that opens, with both appendices as bookmarks. */
const PDF = [
  "%PDF-1.7",
  "1 0 obj << /Type /Catalog >> endobj",
  "2 0 obj << /Type /Page >> endobj",
  "<< /Title (Lampiran A. Cara kerja audit ini) >>",
  "<< /Title (Lampiran B. Pertanyaan dan jawaban lengkap) >>",
  "startxref",
  "9",
  "%%EOF",
  "",
].join("\n");

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "nuave-tak-berubah-"));
  d1 = openFileD1(join(dir, "orders.sqlite"));
  sql = [];
  cetak = [];
  merekam = false;
  surat = mailbox();
  mocks.mail.sender = surat.sender;
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-12T02:00:00.000Z"));
  const db = perekam(d1.db);
  mocks.getCloudflareContext.mockImplementation(() => ({
    env: {
      SPEND_DB: db,
      ORDER_CREATE_CALLER_RATE_LIMITER: allow,
      REVIEW_CALLER_RATE_LIMITER: allow,
      REPORT_DATA_CALLER_RATE_LIMITER: allow,
      REPORT_PDF_CALLER_RATE_LIMITER: allow,
      BROWSER: {
        quickAction: async (
          action: string,
          options: Record<string, unknown>,
        ) => {
          const url = new URL(String(options.url));
          // The print page reads the report with its print code.
          const read = await post(reportPOST, "/api/report", {
            print_token: url.hash.slice(1),
          });
          cetak.push({
            action,
            options: { ...options, url: `${url.origin}${url.pathname}#KODE` },
            dibaca: read.ok ? sha(await read.json()) : read.status,
          });
          return new Response(PDF, {
            headers: { "Content-Type": "application/pdf" },
          });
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
  vi.stubEnv("NUAVE_SITE_URL", ASAL);
  vi.stubEnv("NUAVE_TEST_PASS_CODE", KODE);
  vi.stubEnv("NUAVE_ORDER_SPEND_LIMIT_USD", "");
  vi.stubEnv("NUAVE_DAILY_SPEND_LIMIT_USD", "");
  for (const method of ["info", "warn"] as const)
    vi.spyOn(console, method).mockImplementation(() => {});
});
afterEach(() => {
  d1.close();
  rmSync(dir, { recursive: true, force: true });
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  mocks.getCloudflareContext.mockReset();
});

/** An email with what differs from run to run masked: the link secret and
 * the order number. */
const suratTetap = (nomor: string) =>
  surat.sent.map((s) => ({
    to: s.to,
    subject: s.subject.replaceAll(nomor, "NV-NOMOR"),
    text: s.text
      .replace(/\/r#[A-Za-z0-9_-]+/g, "/r#RAHASIA")
      .replaceAll(nomor, "NV-NOMOR"),
    idempotencyKey: s.idempotencyKey
      .replaceAll(nomor, "NV-NOMOR")
      .replace(/-[0-9a-f]{12}-[0-9a-f]{12}$/, "-VERSI-TAUTAN")
      .replace(/-[0-9a-f]{12}$/, "-TAUTAN"),
  }));

describe("fakta and E5: the same SQL, the same requests, the same answers as before this PR", () => {
  it("a fakta report: the card, the proof print, Kirim, the page and the PDF", async () => {
    const dibuat = await post(clinicOrderPOST, "/api/clinic-orders", {
      test_pass_code: KODE,
      website: "https://nirmala.test/",
      name: "Nirmala Dental",
      area: "depok",
      email: EMAIL,
      recipe: "fakta",
    });
    expect(dibuat.status).toBe(200);
    const { order_id: id } = (await dibuat.json()) as { order_id: string };
    const nomor = await ensureOrderNumber(d1.db, (await getOrder(d1.db, id))!);
    await d1.db
      .prepare("UPDATE orders SET state = 'reporting' WHERE id = ?1")
      .bind(id)
      .run();
    await putRecord(d1.db, {
      orderId: id,
      kind: "report",
      body: {
        title: JUDUL,
        markdown: NIRMALA,
        fallback: [],
        periksa: PASSED_R08,
      },
      now: new Date(),
    });
    expect(
      await queueForFounder(d1.db, {
        orderId: id,
        reason: "report_done",
        now: new Date(),
      }),
    ).toBe(true);

    merekam = true;
    const jawaban: unknown[] = [];
    const tinjau = async (body: Record<string, unknown>) => {
      const r = await post(reviewPOST, "/api/clinic-orders/review", {
        test_pass_code: KODE,
        order_number: nomor,
        ...body,
      });
      const isi = (await r.json()) as {
        result: string;
        card: Record<string, unknown> & {
          version: string;
          since: string;
          pdf: { printedAt: string } | null;
        };
      };
      return { status: r.status, ...isi };
    };
    // The card: its first opening prints and opens the PDF of the version.
    const dibuka = await tinjau({ action: "view" });
    expect(dibuka.card.canSend).toBe(true);
    jawaban.push({
      status: dibuka.status,
      result: dibuka.result,
      // The card without what this PR adds for a gold recipe order and
      // what differs from run to run.
      kartu: {
        ...dibuka.card,
        orderNumber: "NV-NOMOR",
        report: sha(dibuka.card.report),
      },
    });
    vi.setSystemTime(Date.now() + 60_000);
    // Kirim: the version released, its email sent.
    const kirim = await tinjau({
      action: "kirim",
      version: dibuka.card.version,
    });
    expect(kirim.result).toBe("sent");
    jawaban.push({ status: kirim.status, result: kirim.result });
    const secret = secretIn(surat.sent.find((s) => s.to === EMAIL)!);
    vi.setSystemTime(Date.now() + 60_000);
    // The recipient's page and PDF.
    const halaman = await post(reportPOST, "/api/report", { secret });
    jawaban.push({ status: halaman.status, isi: sha(await halaman.json()) });
    const pdf = await post(pdfPOST, "/api/report/pdf", { secret });
    jawaban.push({
      status: pdf.status,
      jenis: pdf.headers.get("Content-Type"),
      nama: pdf.headers.get("Content-Disposition"),
      isi: await pdf.text(),
    });
    merekam = false;

    expect(cetak).toHaveLength(2);
    expect({
      sql: sha(sql),
      jumlahSql: sql.length,
      cetak: sha(cetak),
      surat: sha(suratTetap(nomor)),
      jawaban: sha(jawaban),
    }).toEqual(FAKTA);
  });

  it("an E5 report: delivered by the runner's own sender, its page, and no PDF", async () => {
    const id = await existingE5Order(d1.db, { email: EMAIL, now: new Date() });
    const nomor = await ensureOrderNumber(d1.db, (await getOrder(d1.db, id))!);
    await d1.db
      .prepare("UPDATE orders SET state = 'reporting' WHERE id = ?1")
      .bind(id)
      .run();
    await putRecord(d1.db, {
      orderId: id,
      kind: "report",
      body: {
        title: JUDUL,
        markdown: `${NIRMALA}\n\n[[ringkasan-ai-google]]\n`,
        fallback: [],
        overview: {
          query: "klinik gigi di Depok",
          paragraphs: ["**Nirmala Dental** disebut."],
          highlight: "Nirmala Dental",
        },
      },
      now: new Date(),
    });
    const tolak = new Proxy({} as ClinicProviders, {
      get() {
        return () => {
          throw new Error("no provider call");
        };
      },
    });
    const deps: RunnerDeps = {
      db: perekam(d1.db),
      environment: "production",
      mode: "synthetic",
      siteOrigin: ASAL,
      now: () => new Date(),
      execute: async () => {
        throw new Error("no one-source call");
      },
      generateReport: generateSyntheticLocalReport,
      checks: {
        send: async (input) =>
          syntheticCheckSend({ ...input, now: new Date() }),
      },
      clinic: { providers: () => tolak },
      sender: surat.sender,
      sleep: async () => {},
    };
    merekam = true;
    const jawaban: unknown[] = [];
    // Cron runs: the finished report is saved on the order and emailed.
    for (let i = 0; i < 3; i++) {
      jawaban.push((await runOrders(deps)).outcomes);
      vi.setSystemTime(Date.now() + 61_000);
    }
    expect((await getOrder(d1.db, id))!.state).toBe("delivered");
    const secret = secretIn(surat.sent.find((s) => s.to === EMAIL)!);
    const halaman = await post(reportPOST, "/api/report", { secret });
    jawaban.push({ status: halaman.status, isi: sha(await halaman.json()) });
    const pdf = await post(pdfPOST, "/api/report/pdf", { secret });
    jawaban.push({ status: pdf.status, isi: await pdf.json() });
    // The review card is not an E5 order's: the neutral answer.
    const kartu = await post(reviewPOST, "/api/clinic-orders/review", {
      test_pass_code: KODE,
      order_number: nomor,
      action: "view",
    });
    jawaban.push({ status: kartu.status, isi: await kartu.json() });
    merekam = false;

    expect(cetak).toEqual([]);
    expect({
      sql: sha(sql),
      jumlahSql: sql.length,
      surat: sha(suratTetap(nomor)),
      jawaban: sha(jawaban),
    }).toEqual(E5);
  });
});

/** What d486ac2 (before this PR) gave for the two recordings above. */
const FAKTA = {
  sql: "08e88202c3b98d532a9df1be3c0f7a763ce858527bc0749b90a193d0e27f382e",
  jumlahSql: 64,
  cetak: "061bed5544850493c41ac42c365295c6f95ee7e5a2107009f32967c3f4e40b26",
  surat: "9675c2fc7a7a1a240e37248571560002cf481336e0bfdb8261368609a5cb9ef9",
  jawaban: "0fa7cc37a098b973f1435feb111e5c6286525e27ef7401cbb259d67cf27cb574",
};
const E5 = {
  sql: "579ffcca8d2fdf251e0eb0e8a60f61f4877d3de649a8837ea42248088a52e4c1",
  jumlahSql: 42,
  surat: "fc49c050c33cc37e3a74fb05134c3bc3ab8e5a235742d83dfee74490e6036a64",
  jawaban: "db03870804af30b9bb147c81a77fc62759f54604fc8ae0723b0f29d7d171aff9",
};
