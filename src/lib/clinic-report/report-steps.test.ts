import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
import {
  syntheticAnalystAnswer,
  syntheticClinicProviders,
  syntheticPlan,
} from "./providers-synthetic";
import { getRecord, putRecord, recordItems } from "./records";
import { docSections, normalizeModelText } from "./report-doc";
import { compactHtml, logoUrls, searchKeyword } from "./pipeline";
import {
  allowedNumbers,
  numberProblems,
  numbersIn,
  pairProblems,
  ReportPlan,
} from "./report-plan";
import { type SavedReport } from "./report-steps";
import { RULES } from "./rules";
import { reportTables } from "./report-tables";

// The full synthetic report run takes about 3 s locally and passed 6 s on a
// loaded CI runner, past vitest's 5 s default. One file-wide limit, as in
// release.test.ts, instead of per-test exceptions.
vi.setConfig({ testTimeout: 20_000 });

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
    // The analyst path is tested with the switch on; the default is off.
    clinic: {
      providers: (intake) => providers(intake.name),
      analystEnabled: true,
    },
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
      "Cara kami memeriksa",
      "Pertanyaan tanpa menyebut nama klinik tertentu, di ChatGPT",
      "Pertanyaan tanpa menyebut nama klinik tertentu, di Google",
      "Pencarian nama klinik di Google",
      "Klinik yang paling sering disebut",
      "Pertanyaan yang menyebut nama klinik",
      "[Data sintetis berlabel] Temuan pertama",
      "[Data sintetis berlabel] Temuan kedua",
      "[Data sintetis berlabel] Temuan ketiga",
      "Hal kecil lainnya",
      "Yang dikerjakan pertama, kedua, dan ketiga",
      "Yang sebaiknya tidak dikerjakan dulu",
      "Lampiran siap pakai",
      "Batas laporan ini",
    ]);
    expect(report.markdown).toMatch(
      /^# Bagaimana ChatGPT dan Google menampilkan Nirmala Dental di Depok/,
    );
    expect(report.markdown).toContain("Diperiksa 12 Oktober 2026");
    expect(report.markdown).toContain("| Kelompok pertanyaan |");
    expect(report.markdown).toContain("Tabel lengkap per pertanyaan:");
    expect(report.fallback).toEqual([]);
    expect(new Set(report.routes?.map((r) => r.route))).toEqual(
      new Set(["analyst"]),
    );
    expect(report.markdown).not.toMatch(/\{(F|E)\d/);
    // The step that finishes the report also delivers it.
    expect((await getOrder(d1.db, orderId))?.state).toBe("delivered");
    // R-20: the founder's one line.
    const notice = await d1.db
      .prepare(
        "SELECT detail_json FROM founder_notices WHERE kind = 'clinic_order_delivered'",
      )
      .bind()
      .first<{ detail_json: string }>();
    expect(JSON.parse(notice!.detail_json).route).toMatch(
      /^Route \(findings and jobs\): analyst 6; rules v4\. Cost USD 0\.00\. Time \d+ min\.$/,
    );
    expect(runs).toBeLessThan(60);
  });

  it("with the analyst switched off (the default), builds the report from the rules without calling it", async () => {
    const orderId = await clinicOrder();
    let called = 0;
    const providers = (name: string): ClinicProviders => {
      const p = synthetic(name);
      return {
        ...p,
        analyst: async (call) => {
          if (call.purpose === "analyst" || call.purpose === "reask") called++;
          return p.analyst(call);
        },
      };
    };
    const d = deps(providers, {
      clinic: { providers: (intake) => providers(intake.name) },
    });
    const { report } = await runUntilReport(d, orderId);
    expect(called).toBe(0);
    expect(new Set(report.routes!.map((r) => r.route))).toEqual(
      new Set(["rule"]),
    );
  });

  it("still uses the writer after 90 minutes", async () => {
    const orderId = await clinicOrder();
    clock = new Date(clock.getTime() + 2 * 60 * 60_000);
    const writing = (name: string): ClinicProviders => {
      const p = synthetic(name);
      return {
        ...p,
        chat: async (call) => {
          if (
            call.purpose === "write" &&
            typeof call.user === "string" &&
            call.user.includes("Klinik yang kami periksa")
          )
            return { text: "Teks klinik dari penulis.", costUsd: 0 };
          return p.chat(call);
        },
      };
    };
    const { report } = await runUntilReport(deps(writing), orderId);
    expect(report.markdown).toContain("Teks klinik dari penulis.");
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

  it("prints a fact section's code text when the writer's version drew a flag, without a recheck", async () => {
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
    expect(await recordItems(d1.db, orderId, "recheck")).toHaveLength(0);
    expect(report.fallback.map((f) => f.key)).toContain("klinik");
    expect(report.markdown).not.toContain("Teks penulis yang ditandai.");
  });
});

describe("recovery after the analyst (Spec 030 AC-02)", () => {
  const withAnalyst =
    (
      answer: (
        purpose: string,
        user: string,
      ) => Promise<{
        text: string;
        costUsd: number;
        cut: boolean;
      }>,
      chat?: ClinicProviders["chat"],
    ) =>
    (name: string): ClinicProviders => {
      const p = synthetic(name);
      return {
        ...p,
        analyst: async (call) =>
          call.purpose === "analyst" || call.purpose === "reask"
            ? answer(call.purpose, call.user)
            : p.analyst(call),
        ...(chat ? { chat: (c) => chat(c) ?? p.chat(c) } : {}),
      };
    };
  const cutAfterFirstJob = (user: string) => {
    const full = JSON.stringify(syntheticAnalystAnswer(user));
    // Cut inside the second job: the first finding, priority and job stay.
    return full.slice(
      0,
      full.indexOf('"title":"[Data sintetis berlabel] Pekerjaan kedua"') - 2,
    );
  };

  const noGate = (providers: (name: string) => ClinicProviders) =>
    deps(providers, {
      clinic: {
        providers: (intake) => providers(intake.name),
        rulesPassed: new Set(),
        analystEnabled: true,
      },
    });

  it("keeps a cut answer's complete units and re-asks for the rest", async () => {
    const orderId = await clinicOrder();
    const asked: string[] = [];
    const providers = withAnalyst(async (purpose, user) => {
      asked.push(purpose);
      return purpose === "analyst"
        ? { text: cutAfterFirstJob(user), costUsd: 0, cut: true }
        : {
            text: JSON.stringify(syntheticAnalystAnswer(user)),
            costUsd: 0,
            cut: false,
          };
    });
    const { report } = await runUntilReport(deps(providers), orderId);
    expect(asked).toEqual(["analyst", "reask"]);
    const routes = report.routes!.map((r) => `${r.unit}:${r.route}`);
    expect(routes).toContain("job-1:salvaged");
    expect(routes).toContain("job-2:reask");
  });

  it("falls back to the rules that passed the gate when the analyst fails", async () => {
    const orderId = await clinicOrder();
    const providers = withAnalyst(async () => {
      throw new Error("analyst down");
    });
    const d = deps(providers, {
      clinic: {
        providers: (intake) => providers(intake.name),
        rulesPassed: new Set(RULES.map((r) => r.id)),
        analystEnabled: true,
      },
    });
    const { report } = await runUntilReport(d, orderId);
    expect(new Set(report.routes!.map((r) => r.route))).toEqual(
      new Set(["rule"]),
    );
  });

  it("stops the order when the analyst fails and no rule has passed the gate", async () => {
    const orderId = await clinicOrder();
    const providers = withAnalyst(async () => {
      throw new Error("analyst down");
    });
    await expect(runUntilReport(noGate(providers), orderId)).rejects.toThrow(
      "failed: report_cannot_pass",
    );
  });

  const flagIn = (heading: string, unitPattern: RegExp) =>
    ((call: Parameters<ClinicProviders["chat"]>[0]) => {
      if (
        call.purpose === "check" &&
        typeof call.user === "string" &&
        call.user.includes(`: ${heading}`)
      ) {
        const unit = call.user.match(unitPattern)?.[1];
        if (!unit) return undefined;
        return Promise.resolve({
          text: JSON.stringify({
            temuan: [
              { unit, tingkat: "fatal", kutipan: "x", alasan: "angka salah" },
            ],
          }),
          costUsd: 0,
        });
      }
      return undefined;
    }) as unknown as ClinicProviders["chat"];
  const fullAnswer = async (_p: string, user: string) => ({
    text: JSON.stringify(syntheticAnalystAnswer(user)),
    costUsd: 0,
    cut: false,
  });

  it("never replaces a flagged priority with a rule that has not passed the gate", async () => {
    const orderId = await clinicOrder();
    const providers = withAnalyst(
      fullAnswer,
      flagIn(
        "Ringkasan satu halaman",
        /\[(U\d+)\] \[Data sintetis berlabel\] Temuan pertama/,
      ),
    );
    await expect(runUntilReport(noGate(providers), orderId)).rejects.toThrow(
      "failed: report_flagged",
    );
    const fix = await getRecord<{ units: { priority: { route: string } } }>(
      d1.db,
      orderId,
      "fix",
    );
    expect(fix?.units.priority.route).toBe("analyst");
  });

  it("accepts a re-ask that gives only the missing jobs, resting on kept findings", async () => {
    const orderId = await clinicOrder();
    const providers = withAnalyst(async (purpose, user) => {
      const full = syntheticAnalystAnswer(user);
      if (purpose === "analyst")
        return { text: cutAfterFirstJob(user), costUsd: 0, cut: true };
      const first = full.findings[0].id;
      return {
        text: JSON.stringify({
          jobs: full.jobs.slice(1).map((j) => ({
            ...j,
            findings: [first],
            evidence: full.findings[0].evidence,
          })),
        }),
        costUsd: 0,
        cut: false,
      };
    });
    const { report } = await runUntilReport(deps(providers), orderId);
    const routes = report.routes!.map((r) => `${r.unit}:${r.route}`);
    expect(routes).toContain("job-2:reask");
    expect(routes).toContain("job-3:reask");
  });

  it("drops a flagged attachment whose text has slots, and checks the section again", async () => {
    const orderId = await clinicOrder();
    const providers = withAnalyst(
      async (_p, user) => {
        const a = syntheticAnalystAnswer(user);
        const fact = a.findings[0].evidence[0];
        return {
          text: JSON.stringify({
            ...a,
            attachments: [
              {
                title: "Teks untuk profil",
                text: `Tulis di profil: {${fact}}.`,
                evidence: [fact],
              },
            ],
          }),
          costUsd: 0,
          cut: false,
        };
      },
      flagIn("Lampiran siap pakai", /\[(U\d+)\] Tulis di profil/),
    );
    const { report } = await runUntilReport(deps(providers), orderId);
    expect(await recordItems(d1.db, orderId, "recheck")).not.toHaveLength(0);
    expect(report.markdown).toContain("Laporan ini tidak memuat lampiran.");
  });

  it("does not ask the checker again for a section tried before a restart", async () => {
    const orderId = await clinicOrder();
    await putRecord(d1.db, {
      orderId,
      kind: "check-try",
      item: "01",
      body: {},
      now: clock,
    });
    await runUntilReport(deps(synthetic), orderId);
    const first = await getRecord<{ unchecked?: boolean }>(
      d1.db,
      orderId,
      "check",
      "01",
    );
    expect(first?.unchecked).toBe(true);
  });

  it("stops the order when a job stays flagged by both checker runs", async () => {
    const orderId = await clinicOrder();
    const providers = withAnalyst(
      async (_p, user) => ({
        text: JSON.stringify(syntheticAnalystAnswer(user)),
        costUsd: 0,
        cut: false,
      }),
      ((call: Parameters<ClinicProviders["chat"]>[0]) => {
        if (
          call.purpose === "check" &&
          typeof call.user === "string" &&
          call.user.includes(": Yang dikerjakan pertama")
        ) {
          const unit = call.user.match(/\[(U\d+)\] ###/)?.[1] ?? "U1";
          return Promise.resolve({
            text: JSON.stringify({
              temuan: [
                { unit, tingkat: "fatal", kutipan: "x", alasan: "angka salah" },
              ],
            }),
            costUsd: 0,
          });
        }
        return undefined;
      }) as unknown as ClinicProviders["chat"],
    );
    await expect(runUntilReport(deps(providers), orderId)).rejects.toThrow(
      "failed: report_flagged",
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
  it("finds plan sentences with numbers that are not in the data", () => {
    const allowed = allowedNumbers(['{"mentions":13,"answers":42}']);
    const plan = ReportPlan.parse(syntheticPlan("Nirmala Dental"));
    plan.sections.chatgpt.text =
      "ChatGPT menyebut klinik di 13 dari 42 jawaban. Lalu di 14 dari 42 jawaban.";
    expect(numberProblems(plan, allowed)).toEqual([
      "chatgpt: number(s) 14 are not in the data",
    ]);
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
