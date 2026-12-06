import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { generateSyntheticLocalReport } from "../audit/local-direct-ten-audit";
import { syntheticCheckSend } from "../checks/synthetic";
import { mailbox, makeOrder, T0 } from "../orders/orders.test-helper";
import { runOrders, type RunnerDeps } from "../orders/runner";
import { approveOrder, getOrder } from "../orders/store";
import { openFileD1 } from "../spending/sqlite-d1.test-helper";
import { clinicArea } from "./areas";
import { clinicIntakeJson } from "./intake";
import { pickPages } from "./pipeline";
import type { ClinicProviders } from "./providers";
import { syntheticClinicProviders } from "./providers-synthetic";
import { getRecord, listRecords, recordItems } from "./records";
import { checkQuestions, QUESTION_PLAN } from "./questions";
import { checkBrands } from "./brands";
import { SpendCapError } from "../spending/provider-spend";
import { copyClinicRecords, resumeSource } from "./resume";

// These tests run whole synthetic orders end to end (2-5 s each on a busy
// 4-core machine), which leaves no margin under vitest's 5 s default on a
// loaded CI runner. One file-wide limit instead of per-test exceptions.
vi.setConfig({ testTimeout: 20_000 });

let dir: string;
let d1: ReturnType<typeof openFileD1>;
let clock: Date;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "nuave-clinic-"));
  d1 = openFileD1(join(dir, "orders.sqlite"));
  clock = T0;
});
afterEach(() => {
  d1.close();
  rmSync(dir, { recursive: true, force: true });
});

const DEPOK = clinicArea("depok")!;

async function clinicOrder(name = "Nirmala Dental", recipe?: "e5") {
  const orderId = await makeOrder(d1.db, {
    now: clock,
    limitUsd: 5,
    dailyLimitUsd: 20,
  });
  const started = await approveOrder(d1.db, {
    orderId,
    environment: "production",
    mode: "synthetic",
    intakeJson: clinicIntakeJson({
      name,
      website: "https://nirmala.test/",
      area: DEPOK,
      ...(recipe ? { recipe } : {}),
    }),
    businessName: name,
    promptIds: [],
    now: clock,
  });
  expect(started).toBe(true);
  return orderId;
}

function deps(
  providers: (name: string) => ClinicProviders = (name) =>
    syntheticClinicProviders({ name, area: "Depok" }),
): RunnerDeps {
  return {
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
      send: async (input) => syntheticCheckSend({ ...input, now: clock }),
    },
    clinic: { providers: (intake) => providers(intake.name) },
    sender: mailbox().sender,
    sleep: async () => {},
  };
}

async function runUntil(d: RunnerDeps, orderId: string, maxRuns = 80) {
  const outcomes: string[] = [];
  for (let i = 0; i < maxRuns; i++) {
    const run = await runOrders(d);
    outcomes.push(...run.outcomes);
    clock = new Date(clock.getTime() + 61_000);
    const order = await getOrder(d1.db, orderId);
    if (order?.state !== "running") return { order, outcomes, runs: i + 1 };
  }
  return { order: await getOrder(d1.db, orderId), outcomes, runs: maxRuns };
}

describe("the clinic data steps (synthetic)", () => {
  it("runs from the test entry to the report steps and saves every piece", async () => {
    const orderId = await clinicOrder();
    const { order, runs } = await runUntil(deps(), orderId);
    expect(order?.state).toBe("reporting");

    const questions = await getRecord<{ questions: unknown[] }>(
      d1.db,
      orderId,
      "questions",
    );
    expect(questions?.questions).toHaveLength(18);
    // 18 questions x 5 asks on each source; failed asks are saved as missing.
    expect(await recordItems(d1.db, orderId, "ask-chatgpt")).toHaveLength(90);
    expect(await recordItems(d1.db, orderId, "ask-google")).toHaveLength(90);
    for (const kind of [
      "site-map",
      "site-facts",
      "brands",
      "counts",
      "search-volume",
      "profiles",
      "logos",
    ])
      expect(await getRecord(d1.db, orderId, kind), kind).not.toBeNull();
    expect((await listRecords(d1.db, orderId, "page")).length).toBeGreaterThan(
      0,
    );
    // About one step a minute: the map, the pages, the questions, 18 ask
    // steps, a retry step, and the brand and extra-data steps.
    expect(runs).toBeLessThan(40);
  });

  it("adds the E5 recipe's parses, pages and evidence pack for a recipe order (Spec 031 M4.1)", async () => {
    const orderId = await clinicOrder("Nirmala Dental", "e5");
    const { order } = await runUntil(deps(), orderId, 120);
    expect(order?.state).toBe("reporting");
    const questions = await getRecord<{
      frozen?: boolean;
      questions: Array<{ code: string; text: string }>;
    }>(d1.db, orderId, "questions");
    expect(questions?.frozen).toBe(true);
    expect(questions?.questions.find((q) => q.code === "H1")?.text).toBe(
      "biaya scaling gigi di Depok",
    );
    const parses = await listRecords(d1.db, orderId, "recipe-parse");
    expect(parses.length).toBeGreaterThan(0);
    const pick = await getRecord<{ urls: string[] }>(
      d1.db,
      orderId,
      "recipe-pages",
    );
    expect(pick).not.toBeNull();
    expect(await recordItems(d1.db, orderId, "recipe-page")).toHaveLength(
      pick!.urls.length,
    );
    const pack = await getRecord<{
      markdown: string;
      full: Record<string, string>;
    }>(d1.db, orderId, "recipe-evidence");
    expect(pack?.markdown).toContain("## Hitungan per pertanyaan (kode)");
    expect(Object.keys(pack!.full).some((k) => k.startsWith("C-"))).toBe(true);
  });

  it("delivers an E5 recipe report with the mock-up and Lampiran B (Spec 031 M4.2, synthetic)", async () => {
    const orderId = await clinicOrder("Nirmala Dental", "e5");
    const d = deps();
    let order = (await runUntil(d, orderId, 120)).order;
    expect(order?.state).toBe("reporting");
    for (let i = 0; i < 30 && order?.state === "reporting"; i++) {
      await runOrders(d);
      clock = new Date(clock.getTime() + 61_000);
      order = await getOrder(d1.db, orderId);
    }
    expect(order?.state).toBe("delivered");
    const report = JSON.parse(order!.report_json!) as {
      markdown: string;
      overview: unknown;
    };
    expect(report.markdown).toContain("[[ringkasan-ai-google]]");
    expect(report.markdown).toContain("#### ChatGPT, putaran 1");
    for (const kind of [
      "r-l1-plan",
      "r-l1-sheet-1",
      "r-l1-sheet-2",
      "r-l2-check",
      "r-l3-write-1",
      "r-l3-write-2",
      "r-l4-check",
      "r-l5-edit",
      "r-l6-check",
    ])
      expect(await getRecord(d1.db, orderId, kind), kind).not.toBeNull();
  });

  it("holds an E5 recipe report the final check still flags, and never sends it", async () => {
    const orderId = await clinicOrder("Nirmala Dental", "e5");
    const d = deps((name) => {
      const base = syntheticClinicProviders({ name, area: "Depok" });
      return {
        ...base,
        chat: async (call) =>
          call.purpose === "r-l6-check"
            ? {
                text: JSON.stringify({
                  masalah: [{ kutipan: "x", jenis: 2, alasan: "uji" }],
                }),
                costUsd: 0,
              }
            : base.chat(call),
      };
    });
    let order = (await runUntil(d, orderId, 120)).order;
    for (let i = 0; i < 30 && order?.state === "reporting"; i++) {
      await runOrders(d);
      clock = new Date(clock.getTime() + 61_000);
      order = await getOrder(d1.db, orderId);
    }
    expect(order?.state).toBe("failed");
    expect(order?.failure_code).toBe("report_held");
    expect(order?.report_json ?? null).toBeNull();
    expect(await getRecord(d1.db, orderId, "r-held")).not.toBeNull();
  });

  /** Runs a recipe order to its end with some calls replaced. */
  async function runRecipe(
    replace: (
      base: ClinicProviders,
    ) => Partial<Pick<ClinicProviders, "chat" | "analyst">>,
  ) {
    const orderId = await clinicOrder("Nirmala Dental", "e5");
    const d = deps((name) => {
      const base = syntheticClinicProviders({ name, area: "Depok" });
      return { ...base, ...replace(base) };
    });
    let order = (await runUntil(d, orderId, 120)).order;
    for (let i = 0; i < 30 && order?.state === "reporting"; i++) {
      await runOrders(d);
      clock = new Date(clock.getTime() + 61_000);
      order = await getOrder(d1.db, orderId);
    }
    return { orderId, order };
  }
  const flagged = JSON.stringify({
    masalah: [{ kutipan: "x", jenis: 2, alasan: "uji" }],
  });

  it("holds the report when the sheet still fails the check after two fixes (Spec 031 §5)", async () => {
    const { orderId, order } = await runRecipe((base) => ({
      chat: async (call) =>
        call.purpose.startsWith("r-l2-")
          ? { text: flagged, costUsd: 0 }
          : base.chat(call),
    }));
    expect(order?.failure_code).toBe("report_held");
    expect(await getRecord(d1.db, orderId, "r-l2-fix")).not.toBeNull();
    expect(await getRecord(d1.db, orderId, "r-l2-fix-2")).not.toBeNull();
    expect(
      (await getRecord<{ stage: string }>(d1.db, orderId, "r-held"))?.stage,
    ).toBe("L2");
    // The writer never ran on a failed sheet.
    expect(await getRecord(d1.db, orderId, "r-l3-write-1")).toBeNull();
  });

  it("goes on when the sheet passes after the second fix", async () => {
    const { orderId, order } = await runRecipe((base) => ({
      chat: async (call) =>
        call.purpose === "r-l2-check" || call.purpose === "r-l2-recheck"
          ? { text: flagged, costUsd: 0 }
          : base.chat(call),
    }));
    expect(order?.state).toBe("delivered");
    expect(await getRecord(d1.db, orderId, "r-l2-recheck-2")).not.toBeNull();
  });

  it("tries a checker run again after a technical failure, and holds only when it keeps failing", async () => {
    let failures = 0;
    const once = await runRecipe((base) => ({
      chat: async (call) => {
        if (call.purpose === "r-l6-check" && failures < 1) {
          failures++;
          throw new Error("Cheaper Inference answered 524.");
        }
        return base.chat(call);
      },
    }));
    expect(once.order?.state).toBe("delivered");
    const always = await runRecipe((base) => ({
      chat: async (call) => {
        if (call.purpose === "r-l2-check")
          throw new Error("Cheaper Inference answered 524.");
        return base.chat(call);
      },
    }));
    expect(always.order?.failure_code).toBe("report_held");
    const held = await getRecord<{ stage: string; reason: string }>(
      d1.db,
      always.orderId,
      "r-held",
    );
    expect(held?.reason).toContain("gangguan teknis");
    expect(
      await recordItems(d1.db, always.orderId, "r-l2-check-try"),
    ).toHaveLength(4);
  });

  it("tries a cut checker answer again instead of counting it unreadable", async () => {
    let cuts = 0;
    const { order } = await runRecipe((base) => ({
      chat: async (call) => {
        if (call.purpose === "r-l6-check" && cuts < 1) {
          cuts++;
          return { text: "{", costUsd: 0, cut: true };
        }
        return base.chat(call);
      },
    }));
    expect(cuts).toBe(1);
    expect(order?.state).toBe("delivered");
  });

  it("goes on when the fixed sheet passes the second check", async () => {
    const { orderId, order } = await runRecipe((base) => ({
      chat: async (call) =>
        call.purpose === "r-l2-check"
          ? { text: flagged, costUsd: 0 }
          : base.chat(call),
    }));
    expect(order?.state).toBe("delivered");
    expect(await getRecord(d1.db, orderId, "r-l2-recheck")).not.toBeNull();
  });

  it("prices the pack as a cache read while it is warm", async () => {
    const warm: Record<string, boolean | undefined> = {};
    const { order } = await runRecipe((base) => ({
      analyst: async (call) => {
        warm[call.purpose] = call.cacheWarm;
        return base.analyst(call);
      },
    }));
    expect(order?.state).toBe("delivered");
    expect(warm["r-l1-plan"]).toBe(false);
    expect(warm["r-l1-sheet-1"]).toBe(true);
    expect(warm["r-l5-edit"]).toBe(false);
  });

  it("holds the report when the sheet fix cannot be read", async () => {
    const { orderId, order } = await runRecipe((base) => ({
      chat: async (call) =>
        call.purpose === "r-l2-check"
          ? { text: flagged, costUsd: 0 }
          : base.chat(call),
      analyst: async (call) =>
        call.purpose === "r-l2-fix"
          ? { text: "bukan JSON", costUsd: 0, cut: false }
          : base.analyst(call),
    }));
    expect(order?.failure_code).toBe("report_held");
    expect(await getRecord(d1.db, orderId, "r-l2-recheck")).toBeNull();
  });

  it("holds the report when a sheet part or a draft part was cut off", async () => {
    const sheet = await runRecipe((base) => ({
      analyst: async (call) =>
        call.purpose === "r-l1-sheet-2"
          ? { ...(await base.analyst(call)), cut: true }
          : base.analyst(call),
    }));
    expect(sheet.order?.failure_code).toBe("report_held");
    expect(await getRecord(d1.db, sheet.orderId, "r-l2-check")).toBeNull();
    const draft = await runRecipe((base) => ({
      chat: async (call) =>
        call.purpose === "r-l3-write-2"
          ? { ...(await base.chat(call)), cut: true }
          : base.chat(call),
    }));
    expect(draft.order?.failure_code).toBe("report_held");
    expect(await getRecord(d1.db, draft.orderId, "r-l4-check")).toBeNull();
  });

  it("holds a final text that misses a required section", async () => {
    const { order } = await runRecipe((base) => ({
      chat: async (call) =>
        call.purpose === "r-l3-write-2"
          ? { text: "## Penutup\n\nTanpa lampiran.", costUsd: 0 }
          : base.chat(call),
    }));
    expect(order?.failure_code).toBe("report_held");
  });

  it("runs a checker again when a spending limit refused it, instead of holding", async () => {
    let refusals = 0;
    const { order } = await runRecipe((base) => ({
      chat: async (call) => {
        if (call.purpose === "r-l6-check" && refusals < 2) {
          refusals++;
          throw new SpendCapError("limit_reached");
        }
        return base.chat(call);
      },
    }));
    expect(refusals).toBe(2);
    expect(order?.state).toBe("delivered");
  });

  it("retries a failed parse, and stops the order at the order limit", async () => {
    let failures = 0;
    const retried = await runRecipe((base) => ({
      chat: async (call) => {
        if (call.purpose === "recipe-parse" && failures < 3) {
          failures++;
          throw new Error("Cheaper Inference answered 503.");
        }
        return base.chat(call);
      },
    }));
    expect(retried.order?.state).toBe("delivered");
    const parses = await listRecords<{ failed?: boolean }>(
      d1.db,
      retried.orderId,
      "recipe-parse",
    );
    expect(parses.some((p) => p.body.failed)).toBe(false);

    const capped = await runRecipe((base) => ({
      chat: async (call) => {
        if (call.purpose === "recipe-parse")
          throw new SpendCapError("order_limit");
        return base.chat(call);
      },
    }));
    expect(capped.order?.failure_code).toBe("order_limit");
    expect(
      await recordItems(d1.db, capped.orderId, "recipe-parse"),
    ).toHaveLength(0);
  });

  it("carries a stopped recipe test order on in a new order from the sheet check (Spec 031 testing)", async () => {
    const calls: string[] = [];
    const counting = (name: string) => {
      const base = syntheticClinicProviders({ name, area: "Depok" });
      return {
        ...base,
        chat: async (call: Parameters<ClinicProviders["chat"]>[0]) => {
          calls.push(call.purpose);
          return base.chat(call);
        },
        analyst: async (call: Parameters<ClinicProviders["analyst"]>[0]) => {
          calls.push(call.purpose);
          return base.analyst(call);
        },
      };
    };
    // The first order stops at the sheet fix.
    const first = await runRecipe((base) => ({
      chat: async (call) =>
        call.purpose === "r-l2-check"
          ? { text: flagged, costUsd: 0 }
          : base.chat(call),
      analyst: async (call) => {
        if (call.purpose === "r-l2-fix") throw new SpendCapError("order_limit");
        return base.analyst(call);
      },
    }));
    expect(first.order?.failure_code).toBe("order_limit");
    const source = await resumeSource(d1.db, {
      orderNumber: first.order!.order_number!,
      email: first.order!.email,
      mode: "synthetic",
    });
    expect(source?.intake.recipe).toBe("e5");
    // Not for another email.
    expect(
      await resumeSource(d1.db, {
        orderNumber: first.order!.order_number!,
        email: "other@example.com",
        mode: "synthetic",
      }),
    ).toBeNull();

    const orderId = await makeOrder(d1.db, {
      now: clock,
      limitUsd: 5,
      dailyLimitUsd: 20,
    });
    await copyClinicRecords(d1.db, source!.id, orderId);
    expect(
      await approveOrder(d1.db, {
        orderId,
        environment: "production",
        mode: "synthetic",
        intakeJson: JSON.stringify(source!.intake),
        businessName: source!.intake.name,
        promptIds: [],
        now: clock,
      }),
    ).toBe(true);
    const d = deps(counting);
    let order = (await runUntil(d, orderId, 40)).order;
    for (let i = 0; i < 30 && order?.state === "reporting"; i++) {
      await runOrders(d);
      clock = new Date(clock.getTime() + 61_000);
      order = await getOrder(d1.db, orderId);
    }
    expect(order?.state).toBe("delivered");
    // No data call, no investigator call and no first check again: the
    // order goes on at the sheet fix, with the first check's flags.
    expect(calls.filter((c) => c === "recipe-parse")).toHaveLength(0);
    expect(calls.some((c) => c.startsWith("r-l1"))).toBe(false);
    expect(calls).not.toContain("r-l2-check");
    expect(calls[0]).toBe("r-l2-fix");
    expect(await getRecord(d1.db, orderId, "r-l1-sheet-2")).not.toBeNull();
    // The old order is left as it was.
    expect((await getOrder(d1.db, first.orderId))?.state).toBe("failed");
  });

  it("leaves an order without the recipe exactly as before", async () => {
    const orderId = await clinicOrder();
    await runUntil(deps(), orderId);
    expect(await getRecord(d1.db, orderId, "recipe-evidence")).toBeNull();
    expect(await recordItems(d1.db, orderId, "recipe-parse")).toHaveLength(0);
  });

  it("sends a question's Google asks one at a time (Google refuses the same search sent at once)", async () => {
    const orderId = await clinicOrder();
    let inFlight = 0;
    let most = 0;
    const d = deps();
    d.checks = {
      send: async (input) => {
        if (input.source === "google") {
          inFlight += 1;
          most = Math.max(most, inFlight);
          await new Promise((r) => setTimeout(r, 1));
          inFlight -= 1;
        }
        return syntheticCheckSend({ ...input, now: clock });
      },
    };
    const { order } = await runUntil(d, orderId);
    expect(order?.state).toBe("reporting");
    expect(most).toBe(1);
  });

  it("never repeats a Google search within a step, and spaces repeats by steps", async () => {
    const orderId = await clinicOrder();
    const byRun: string[][] = [];
    let run: string[] = [];
    const d = deps();
    d.checks = {
      send: async (input) => {
        if (input.source === "google") run.push(String(input.body.keyword));
        return syntheticCheckSend({ ...input, now: clock });
      },
    };
    for (let i = 0; i < 80; i++) {
      run = [];
      await runOrders(d);
      byRun.push(run);
      clock = new Date(clock.getTime() + 61_000);
      if ((await getOrder(d1.db, orderId))?.state !== "running") break;
    }
    expect((await getOrder(d1.db, orderId))?.state).toBe("reporting");
    for (const [i, r] of byRun.entries()) {
      expect(new Set(r).size).toBe(r.length);
      // The same search is not sent again in the next step either.
      const next = byRun[i + 1] ?? [];
      expect(r.filter((k) => next.includes(k))).toEqual([]);
    }
  });

  it("leaves orders of the current flow alone (AC-04)", async () => {
    const other = await makeOrder(d1.db, { now: clock });
    await runOrders(deps());
    expect((await getOrder(d1.db, other))?.state).toBe("open");
  });

  it("fails the order when the questions fail the code checks twice", async () => {
    const orderId = await clinicOrder();
    const bad = (name: string): ClinicProviders => {
      const p = syntheticClinicProviders({ name, area: "Depok" });
      return {
        ...p,
        chat: async (call) =>
          call.purpose === "questions"
            ? {
                text: '{"pertanyaan":[{"kode":"T1","teks":"Nirmala Dental Depok"}]}',
                costUsd: 0,
              }
            : p.chat(call),
      };
    };
    const { order } = await runUntil(deps(bad), orderId, 10);
    expect(order?.state).toBe("failed");
    expect(order?.failure_code).toBe("questions_invalid");
  });

  it("fails the order after repeated step errors instead of retrying until the deadline", async () => {
    const orderId = await clinicOrder();
    const broken = (name: string): ClinicProviders => ({
      ...syntheticClinicProviders({ name, area: "Depok" }),
      chat: async () => {
        throw new Error("provider down");
      },
    });
    const { order } = await runUntil(deps(broken), orderId, 20);
    expect(order?.state).toBe("failed");
    expect(order?.failure_code).toBe("clinic_step_failed");
  });
});

describe("pickPages", () => {
  it("reads the start page, the area's pages and key pages before articles, on the same site only", () => {
    const pages = pickPages(
      [
        "https://damessa.id/blog/tips-behel/",
        "https://damessa.id/cabang/damessa-margonda-depok/",
        "https://damessa.id/harga/",
        "https://damessa.id/cabang/damessa-bekasi/",
        "https://other.example/depok/",
        "https://damessa.id/wp-content/uploads/a.jpg",
        "https://damessa.id/",
      ],
      "https://damessa.id/",
      "Depok",
    );
    expect(pages).toEqual([
      "https://damessa.id/",
      "https://damessa.id/cabang/damessa-margonda-depok/",
      "https://damessa.id/harga/",
      "https://damessa.id/cabang/damessa-bekasi/",
      "https://damessa.id/blog/tips-behel/",
    ]);
  });
});

describe("checkQuestions", () => {
  const good = {
    pertanyaan: QUESTION_PLAN.map((q) => ({
      kode: q.code,
      teks: q.named
        ? `nirmala dental depok ${q.code}`
        : `klinik gigi depok ${q.code}`,
    })),
  };
  it("accepts 18 questions that follow the rules", () => {
    expect(
      checkQuestions(good, { name: "Nirmala Dental", area: DEPOK }).ok,
    ).toBe(true);
  });
  it("refuses an unnamed question that names the clinic, and one without the area", () => {
    const bad = structuredClone(good);
    bad.pertanyaan[0].teks = "nirmala depok bagus";
    bad.pertanyaan[1].teks = "klinik gigi bagus";
    const check = checkQuestions(bad, { name: "Nirmala Dental", area: DEPOK });
    expect(check.ok).toBe(false);
    expect(!check.ok && check.problems).toEqual([
      "T1 names the clinic",
      "T2 has no area",
    ]);
  });
});

describe("checkBrands", () => {
  it("drops a competitor pattern that matches any clinic, keeps the rest", () => {
    const check = checkBrands(
      {
        brands: [
          { brand: "Nirmala Dental", pattern: "nirmala\\s*dental", own: true },
          { brand: "Orange Dental", pattern: "orange\\s*dental" },
          { brand: "Klinik", pattern: "klinik" },
        ],
      },
      "Nirmala Dental",
    );
    expect(check.ok && check.brands.map((b) => b.brand)).toEqual([
      "Nirmala Dental",
      "Orange Dental",
    ]);
    expect(check.ok && check.dropped).toEqual(["Klinik"]);
  });
  it("fails when the clinic's own pattern does not find its name", () => {
    const check = checkBrands(
      {
        brands: [{ brand: "Nirmala", pattern: "nirmala\\s*klinik", own: true }],
      },
      "Nirmala Dental",
    );
    expect(check.ok).toBe(false);
  });
});
