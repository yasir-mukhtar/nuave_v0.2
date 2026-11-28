import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { generateSyntheticLocalReport } from "../audit/local-direct-ten-audit";
import { syntheticCheckSend } from "../checks/synthetic";
import { mailbox, makeOrder, secretIn, T0 } from "../orders/orders.test-helper";
import { sha256Hex } from "../orders/config";
import { reportForLink } from "../orders/store";
import { founderReportCopy } from "../orders/cron";
import { runOrders, type RunnerDeps } from "../orders/runner";
import { approveOrder, getOrder } from "../orders/store";
import { openFileD1 } from "../spending/sqlite-d1.test-helper";
import { clinicArea } from "./areas";
import { countFacts } from "./count";
import { loadEstetika } from "./estetika-fixture";
import { clinicIntakeJson } from "./intake";
import type { ClinicProviders } from "./providers";
import { syntheticClinicProviders, syntheticPlan } from "./providers-synthetic";
import { getRecord, recordItems } from "./records";
import { docSections, normalizeModelText } from "./report-doc";
import { compactHtml, logoUrls, searchKeyword } from "./pipeline";
import {
  allowedNumbers,
  numberProblems,
  numbersIn,
  pairProblems,
  ReportPlan,
} from "./report-plan";
import { dropBadSentences, type SavedReport } from "./report-steps";
import { reportTables } from "./report-tables";

let dir: string;
let d1: ReturnType<typeof openFileD1>;
let clock: Date;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "nuave-clinic-report-"));
  d1 = openFileD1(join(dir, "orders.sqlite"));
  clock = T0;
});
afterEach(() => {
  d1.close();
  rmSync(dir, { recursive: true, force: true });
});

async function clinicOrder(name = "Nirmala Dental") {
  const orderId = await makeOrder(d1.db, {
    now: clock,
    limitUsd: 5,
    dailyLimitUsd: 20,
  });
  await approveOrder(d1.db, {
    orderId,
    environment: "production",
    mode: "synthetic",
    intakeJson: clinicIntakeJson({
      name,
      website: "https://nirmala.test/",
      area: clinicArea("depok")!,
    }),
    businessName: name,
    promptIds: [],
    now: clock,
  });
  return orderId;
}

let mail: ReturnType<typeof mailbox>;
function deps(
  providers: (name: string) => ClinicProviders,
  extra: Partial<RunnerDeps> = {},
): RunnerDeps {
  mail = mailbox();
  return {
    db: d1.db,
    environment: "production",
    mode: "synthetic",
    siteOrigin: "https://v2.nuave.test",
    now: () => clock,
    execute: async () => {
      throw new Error("not used");
    },
    generateReport: generateSyntheticLocalReport,
    checks: {
      send: async (input) => syntheticCheckSend({ ...input, now: clock }),
    },
    clinic: { providers: (intake) => providers(intake.name) },
    sender: mail.sender,
    sleep: async () => {},
    ...extra,
  };
}

async function runUntilReport(d: RunnerDeps, orderId: string, maxRuns = 120) {
  for (let i = 0; i < maxRuns; i++) {
    await runOrders(d);
    clock = new Date(clock.getTime() + 61_000);
    const report = await getRecord<SavedReport>(d1.db, orderId, "report");
    if (report) return { report, runs: i + 1 };
    const order = await getOrder(d1.db, orderId);
    if (order?.state === "failed")
      throw new Error(`failed: ${order.failure_code}`);
  }
  throw new Error("no report");
}

const synthetic = (name: string) =>
  syntheticClinicProviders({ name, area: "Depok" });

describe("the clinic report steps (synthetic)", () => {
  it("makes the report with the fixed sections in order and the code-made tables", async () => {
    const orderId = await clinicOrder();
    const { report, runs } = await runUntilReport(deps(synthetic), orderId);
    const headings = [...report.markdown.matchAll(/^## (.+)$/gm)].map(
      (m) => m[1],
    );
    expect(headings).toEqual([
      "Ringkasan satu halaman",
      "Klinik yang kami periksa",
      "Satu pertanyaan contoh",
      "Pertanyaan tanpa nama di ChatGPT",
      "Pertanyaan tanpa nama di ringkasan AI Google",
      "Pencarian nama klinik di Google",
      "Klinik yang paling sering disebut",
      "Pertanyaan yang menyebut nama klinik",
      "Temuan sintetis tentang situs",
      "Hal kecil lainnya",
      "Yang dikerjakan pertama, kedua, dan ketiga",
      "Yang sebaiknya tidak dikerjakan dulu",
      "Lampiran siap pakai",
      "Batas laporan ini",
    ]);
    expect(report.markdown).toMatch(/^# \[Data sintetis berlabel\]/);
    expect(report.markdown).toContain(
      "Diperiksa 12 Oktober 2026 · 18 pertanyaan · 89 jawaban ChatGPT dan 90 halaman Google",
    );
    expect(report.markdown).toContain("| Kelompok pertanyaan |");
    expect(report.markdown).toContain("Tabel lengkap per pertanyaan:");
    expect(report.fallback).toEqual([]);
    // The step that finishes the report also delivers it.
    expect((await getOrder(d1.db, orderId))?.state).toBe("delivered");
    // Data steps plus about a dozen report steps.
    expect(runs).toBeLessThan(60);
  });

  it("delivers the report: saved on the order, emailed with a private link and a hidden copy to the founder", async () => {
    const orderId = await clinicOrder();
    const d = deps(synthetic, {
      founderReportCopy: ["founder@nuave.test", "copy@nuave.test"],
    });
    await runUntilReport(d, orderId);
    for (
      let i = 0;
      i < 3 && (await getOrder(d1.db, orderId))?.state !== "delivered";
      i++
    ) {
      await runOrders(d);
      clock = new Date(clock.getTime() + 61_000);
    }
    expect((await getOrder(d1.db, orderId))?.state).toBe("delivered");
    const ready = mail.sent.find((m) => m.subject.includes("sudah siap"))!;
    expect(ready.to).toBe("owner@example.com");
    expect(ready.bcc).toEqual(["founder@nuave.test", "copy@nuave.test"]);
    expect(ready.text).toContain("untuk 18 pertanyaan");
    expect(ready.text).toContain("Nirmala Dental, Depok");
    expect(ready.text).not.toContain("PDF");
    const saved = await reportForLink(d1.db, {
      linkHash: await sha256Hex(secretIn(ready)),
      environment: "production",
      now: clock,
    });
    const json = JSON.parse(saved!.report_json) as {
      kind: string;
      markdown: string;
    };
    expect(json.kind).toBe("clinic-v1");
    expect(json.markdown).toContain("## Ringkasan satu halaman");
  });

  it("tells the founder which step stopped a failed order", async () => {
    const orderId = await clinicOrder();
    const broken = (name: string): ClinicProviders => ({
      ...synthetic(name),
      chat: async () => {
        throw new Error("provider down");
      },
    });
    const d = deps(broken);
    for (
      let i = 0;
      i < 20 && (await getOrder(d1.db, orderId))?.state !== "failed";
      i++
    ) {
      await runOrders(d);
      clock = new Date(clock.getTime() + 61_000);
    }
    const notice = await d1.db
      .prepare(
        "SELECT kind, detail_json FROM founder_notices WHERE kind = 'clinic_order_failed'",
      )
      .bind()
      .first<{ kind: string; detail_json: string }>();
    expect(JSON.parse(notice!.detail_json).reason).toBe(
      "clinic_step_failed (running: Error: provider down)",
    );
  });

  it("uses the analyst's text for a section that is still flagged after the rewrite", async () => {
    const orderId = await clinicOrder();
    const flagging = (name: string): ClinicProviders => {
      const p = synthetic(name);
      return {
        ...p,
        chat: async (call) => {
          if (
            call.purpose === "check" &&
            typeof call.user === "string" &&
            call.user.includes(": Klinik yang kami periksa")
          ) {
            const unit = call.user.match(/\[(U\d+)\]/)?.[1] ?? "U1";
            return {
              text: JSON.stringify({
                temuan: [
                  {
                    unit,
                    tingkat: "serius",
                    kutipan: "x",
                    alasan: "batas hilang",
                  },
                ],
              }),
              costUsd: 0,
            };
          }
          if (
            call.purpose === "write" &&
            typeof call.user === "string" &&
            call.user.includes("Klinik yang kami periksa")
          )
            return { text: "Teks penulis yang ditandai.", costUsd: 0 };
          return p.chat(call);
        },
      };
    };
    const { report } = await runUntilReport(deps(flagging), orderId);
    expect(await recordItems(d1.db, orderId, "recheck")).not.toHaveLength(0);
    expect(report.fallback.map((f) => f.key)).toContain("klinik");
    expect(report.markdown).toContain(
      "[Data sintetis berlabel] Bagian klinik untuk Nirmala Dental.",
    );
  });
});

describe("the number guard", () => {
  it("reads Indonesian numbers", () => {
    expect(
      numbersIn(
        "13 dari 42 jawaban, rating 4,8, Rp16.999.999 dan 1.820 ulasan.",
      ),
    ).toEqual(["13", "42", "4.8", "16999999", "1820"]);
  });
  it("finds plan sentences with numbers that are not in the data and drops them", () => {
    const allowed = allowedNumbers(['{"mentions":13,"answers":42}']);
    const plan = ReportPlan.parse(syntheticPlan("Nirmala Dental"));
    plan.sections.chatgpt.text =
      "ChatGPT menyebut klinik di 13 dari 42 jawaban. Lalu di 14 dari 42 jawaban.";
    expect(numberProblems(plan, allowed)).toEqual([
      "chatgpt: number(s) 14 are not in the data",
    ]);
    expect(dropBadSentences(plan.sections.chatgpt.text, allowed)).toBe(
      "ChatGPT menyebut klinik di 13 dari 42 jawaban.",
    );
  });
});

describe("tables and sections", () => {
  it("builds the group table from the Estetika counts with the verified numbers", () => {
    const e = loadEstetika();
    const brandPattern = e.clinic.brandPattern;
    const { facts } = countFacts(
      { ...e.clinic, brandPattern },
      e.brands,
      e.questions,
      e.chatgpt,
      e.google,
    );
    const tables = reportTables({
      clinic: "Estetika Dental Clinic",
      facts,
      questions: e.questions,
      searchVolume: [],
      profiles: [],
    });
    const tb1 = tables.find((t) => t.id === "TB1")!.markdown;
    expect(tb1).toContain(
      "| Tempat (4 pertanyaan) | 2 dari 12 jawaban | 0 dari 12 halaman | 0 |",
    );
    expect(tb1).toContain(
      "| **Semua pertanyaan tanpa nama** | **13 dari 42 jawaban** | **4 dari 42 halaman** | **0** |",
    );
    expect(tables.find((t) => t.id === "TB2")!.markdown).toContain(
      "| FDC Dental Clinic | 14 | 33 |",
    );
  });
  it("puts the findings between the named questions and the small things", () => {
    const keys = docSections(
      ReportPlan.parse(syntheticPlan("X Dental")),
      "Diperiksa",
    ).map((s) => s.key);
    expect(keys).toEqual([
      "pembuka",
      "ringkasan",
      "klinik",
      "contoh",
      "chatgpt",
      "google",
      "pencarian",
      "pesaing",
      "bernama",
      "temuan-1",
      "hal_kecil",
      "pekerjaan",
      "jangan_dulu",
      "lampiran",
      "batas",
    ]);
  });
});

describe("founderReportCopy", () => {
  it("reads one or more addresses and leaves out the invalid ones", () => {
    expect(
      founderReportCopy(
        "a@nuave.test, b@example.test;not-an-email  a@nuave.test",
      ),
    ).toEqual(["a@nuave.test", "b@example.test"]);
    expect(founderReportCopy("")).toEqual([]);
  });
});

describe("review fixes", () => {
  it("finds the clinic's table row by the analyst's brand name", () => {
    const e = loadEstetika();
    const { facts } = countFacts(
      e.clinic,
      e.brands,
      e.questions,
      e.chatgpt,
      e.google,
    );
    const tables = reportTables({
      clinic: "estetika dental",
      ownBrand: "Estetika Dental Clinic",
      facts,
      questions: e.questions,
      searchVolume: [],
      profiles: [],
    });
    const tb2 = tables.find((t) => t.id === "TB2")!.markdown;
    expect(tb2).toContain("| **Estetika Dental Clinic** | **13** | **1** |");
    expect(tb2).not.toContain("estetika dental |");
  });

  it("keeps model text inside the fixed sections: no ## headings, no tables", () => {
    expect(
      normalizeModelText("Teks.\n\n## Harga\n\n| a | b |\n| - | - |\n\nLagi."),
    ).toBe("Teks.\n\n### Harga\n\nLagi.");
  });

  it("says so when there are no findings and no attachments", () => {
    const plan = ReportPlan.parse({
      ...syntheticPlan("X Dental"),
      findings: [],
      attachments: [],
    });
    const docs = docSections(plan, "Diperiksa");
    expect(docs.find((d) => d.key === "temuan-0")?.heading).toBe("Temuan lain");
    expect(docs.find((d) => d.key === "lampiran")?.plain).toBe(
      "Laporan ini tidak memuat lampiran.",
    );
  });

  it("tells the founder when a clinic order runs out of time", async () => {
    const orderId = await clinicOrder();
    const stalled = (name: string): ClinicProviders => ({
      ...synthetic(name),
      siteMap: () => new Promise(() => {}),
    });
    clock = new Date(clock.getTime() + 25 * 3600_000);
    await runOrders(deps(stalled));
    expect((await getOrder(d1.db, orderId))?.failure_code).toBe("deadline");
    const notice = await d1.db
      .prepare(
        "SELECT detail_json FROM founder_notices WHERE kind = 'clinic_order_failed'",
      )
      .bind()
      .first<{ detail_json: string }>();
    expect(JSON.parse(notice!.detail_json).reason).toBe("deadline (failed)");
  });

  it("guards counted pairs: a wrong 'X dari Y' with a counted total is a problem", () => {
    const counted = {
      pairs: new Set(["13/42", "3/8"]),
      totals: new Set(["42", "8"]),
    };
    expect(
      pairProblems(
        "disebut di 7 dari 42 jawaban",
        counted.pairs,
        counted.totals,
      ),
    ).toEqual(["7 dari 42"]);
    expect(
      pairProblems(
        "disebut di 13 dari 42 jawaban, 4 dari 8 dokter",
        counted.pairs,
        counted.totals,
      ),
    ).toEqual([]);
  });

  it("cleans names for Google Ads and keeps only raster logo addresses", () => {
    expect(searchKeyword("Dr. Budi & Rekan (Depok)!")).toBe(
      "dr budi rekan depok",
    );
    expect(
      logoUrls(
        "x_com_",
        [
          "data:image/svg+xml;base64,AA",
          "/wp/a.png",
          "",
          "https://cdn.x.com/b.svg",
          "/wp/a.png",
          "c.webp?v=2",
        ],
        ["https://x.com/"],
        "https://x.com/",
      ),
    ).toEqual(["https://x.com/wp/a.png", "https://x.com/c.webp?v=2"]);
  });

  it("drops scripts, styles and drawings from saved pages but keeps structured data", () => {
    const html =
      '<script>var a=1;</script><script type="application/ld+json">{"@type":"Dentist"}</script><style>p{}</style><svg><path/></svg><p>Senin 09.00</p>';
    expect(compactHtml(html)).toBe(
      '<script type="application/ld+json">{"@type":"Dentist"}</script><p>Senin 09.00</p>',
    );
  });
});
