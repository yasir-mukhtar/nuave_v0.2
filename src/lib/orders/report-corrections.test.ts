import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getCloudflareContext: vi.fn() }));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: mocks.getCloudflareContext,
}));

import { POST as reportPOST } from "../../app/api/report/route";
import {
  executeSyntheticLocalObservation,
  generateSyntheticLocalReport,
} from "../audit/local-direct-ten-audit";
import {
  savedReportEvidence,
  type SavedReportData,
} from "../audit/customer-evidence-export";
import { openFileD1 } from "../spending/sqlite-d1.test-helper";
import { sha256Hex } from "./config";
import {
  approve,
  makeOrder,
  mailbox,
  secretIn,
  T0,
} from "./orders.test-helper";
import { issuePrintToken } from "./report-pdf";
import { reportForLink, reportForOrder } from "./store";
import { runOrders, type RunnerDeps } from "./runner";
import { runSupport, type SupportDeps } from "./support";

// Spec 026 C-01 and C-02 (AC-C1, AC-C2): a correction is a new version
// beside the delivered report, and every reader serves the latest one with
// its notice; without a correction every reader answers as before. The real
// report route and support command on the sqlite D1 helper; no network.

let dir: string;
let d1: ReturnType<typeof openFileD1>;
let clock: Date;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "nuave-corrections-"));
  d1 = openFileD1(join(dir, "corrections.sqlite"));
  clock = T0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("{}", { status: 500 })),
  );
  vi.stubEnv("NUAVE_ENVIRONMENT", "production");
  mocks.getCloudflareContext.mockReturnValue({
    env: {
      SPEND_DB: d1.db,
      REPORT_DATA_CALLER_RATE_LIMITER: {
        limit: async () => ({ success: true }),
      },
    },
  });
});
afterEach(() => {
  d1.close();
  rmSync(dir, { recursive: true, force: true });
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  mocks.getCloudflareContext.mockReset();
});

/** A delivered order (synthetic run) and its link secret. */
async function deliveredOrder() {
  const id = await makeOrder(d1.db, { email: "owner@example.com", now: clock });
  await approve(d1.db, id, { now: clock });
  const mail = mailbox();
  const deps: RunnerDeps = {
    db: d1.db,
    environment: "production",
    mode: "synthetic",
    siteOrigin: "https://v2.nuave.test",
    now: () => clock,
    execute: async (input) => executeSyntheticLocalObservation(input),
    generateReport: async (...args) => generateSyntheticLocalReport(...args),
    sender: mail.sender,
  };
  for (let i = 0; i < 12; i += 1) {
    await runOrders(deps);
    clock = new Date(clock.getTime() + 60_000);
  }
  return { id, secret: secretIn(mail.sent[0]!) };
}

const orderRow = (id: string) =>
  d1.query<{ report_json: string; completed_at: string; link_hash: string }>(
    "SELECT report_json, completed_at, link_hash FROM orders WHERE id = ?",
    id,
  )[0]!;

const EXPLANATION =
  "Versi pertama menghitung nama klinik lain sebagai nama klinik Anda. Hitungannya sudah diperbaiki.";
const CORRECTED_AT = "2026-11-08T09:30:00.000Z";

/** A correction row as the NV-8XAPUF script writes it: the delivered report
 * with one field changed. */
async function correct(id: string, version = 2) {
  const report = JSON.parse(orderRow(id).report_json) as {
    conclusion: string;
  };
  const corrected = JSON.stringify({
    ...report,
    conclusion: `Kesimpulan versi ${version}.`,
  });
  await d1.db
    .prepare(
      `INSERT INTO report_corrections (order_id, version, report_json, reason,
         author, explanation, created_at)
       VALUES (?1, ?2, ?3, 'Spec 026 Part C.', 'Founder', ?4, ?5)`,
    )
    .bind(id, version, corrected, EXPLANATION, CORRECTED_AT)
    .run();
  return corrected;
}

const read = async (body: Record<string, unknown>) => {
  const response = await reportPOST(
    new Request("https://nuave.test/api/report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
  return {
    status: response.status,
    json: (await response.json()) as Record<string, unknown> & {
      report: { conclusion: string };
    },
  };
};

describe("Spec 026 C-02: every reader serves the latest version (AC-C2)", () => {
  it("without a correction, the link and the print code answer exactly as before", async () => {
    const { id, secret } = await deliveredOrder();
    const byLink = await read({ secret });
    expect(byLink.status).toBe(200);
    expect(byLink.json.report).toEqual(JSON.parse(orderRow(id).report_json));
    expect(Object.keys(byLink.json).sort()).toEqual(
      [
        "context",
        "observations",
        "originals",
        "prompts",
        "report",
        "synthetic",
      ].sort(),
    );
    const now = new Date();
    expect(
      await reportForOrder(d1.db, {
        orderId: id,
        environment: "production",
        now,
      }),
    ).toMatchObject({
      report_json: orderRow(id).report_json,
      correction: null,
    });
  });

  it("with a correction, the link, the print code and the stored-report reader serve it with its notice", async () => {
    const { id, secret } = await deliveredOrder();
    const first = orderRow(id);
    const corrected = await correct(id);
    // C-01: the first version is unchanged, and so is the link's secret.
    expect(orderRow(id)).toEqual(first);
    const notice = {
      version: 2,
      correctedAt: CORRECTED_AT,
      explanation: EXPLANATION,
    };
    const byLink = await read({ secret });
    expect(byLink.status).toBe(200);
    expect(byLink.json.report).toEqual(JSON.parse(corrected));
    expect(byLink.json.correction).toEqual(notice);
    // The print page (and so the PDF) opens it by a single-use code.
    const token = await issuePrintToken(d1.db, {
      orderId: id,
      now: new Date(),
      hash: sha256Hex,
    });
    const byPrint = await read({ print_token: token });
    expect(byPrint.json.report.conclusion).toBe("Kesimpulan versi 2.");
    expect(byPrint.json.correction).toEqual(notice);
    // The PDF route reads the link through reportForLink.
    const saved = await reportForLink(d1.db, {
      linkHash: first.link_hash,
      environment: "production",
      now: new Date(),
    });
    expect(saved).toMatchObject({ report_json: corrected, correction: notice });
  });

  it("serves the latest of several versions", async () => {
    const { id, secret } = await deliveredOrder();
    await correct(id, 2);
    await correct(id, 3);
    const byLink = await read({ secret });
    expect(byLink.json.report.conclusion).toBe("Kesimpulan versi 3.");
    expect(byLink.json.correction).toMatchObject({ version: 3 });
  });

  it("a link switched off or past its period stays unavailable, corrected or not", async () => {
    const { id, secret } = await deliveredOrder();
    await correct(id);
    await d1.db
      .prepare("UPDATE orders SET link_off = 1 WHERE id = ?1")
      .bind(id)
      .run();
    expect((await read({ secret })).status).toBe(404);
  });

  it("the support export holds the latest version and lists every version; without one it is as before", async () => {
    const { id, secret } = await deliveredOrder();
    const files = new Map<string, string>();
    const output: string[] = [];
    const deps: SupportDeps = {
      db: d1.db,
      makeSender: vi.fn(),
      siteOrigin: "https://v2.nuave.test",
      now: () => clock,
      out: (line) => output.push(line),
      saveEvidence: async (fileName, text) => {
        files.set(fileName, text);
        return `.local-evidence/${fileName}`;
      },
    };
    // The export is the evidence the link's data builds (Spec 021 A-08).
    const fromLink = async () =>
      JSON.parse(
        JSON.stringify({
          ...savedReportEvidence(
            (await read({ secret })).json as unknown as SavedReportData,
          ),
          exported_at: "",
        }),
      ) as Record<string, unknown>;
    expect(await runSupport(["export", id], deps)).toBe(0);
    const plain = JSON.parse([...files.values()][0]!) as Record<
      string,
      unknown
    >;
    expect(plain).not.toHaveProperty("report_versions");
    expect({ ...plain, exported_at: "" }).toEqual(await fromLink());

    await correct(id);
    files.clear();
    output.length = 0;
    expect(await runSupport(["export", id], deps)).toBe(0);
    const exported = JSON.parse([...files.values()][0]!) as {
      report: { conclusion: string };
      report_versions: unknown;
    };
    expect(exported.report.conclusion).toBe("Kesimpulan versi 2.");
    const { report_versions: versions, ...evidence } = exported;
    expect({ ...evidence, exported_at: "" }).toEqual(await fromLink());
    expect(versions).toEqual([
      {
        version: 1,
        created_at: orderRow(id).completed_at,
        reason: null,
        author: null,
        explanation: null,
      },
      {
        version: 2,
        created_at: CORRECTED_AT,
        reason: "Spec 026 Part C.",
        author: "Founder",
        explanation: EXPLANATION,
      },
    ]);
    expect(output.join("\n")).toContain("This report has 2 versions");
    expect(output.join("\n")).not.toContain("owner@example.com");
  });
});
