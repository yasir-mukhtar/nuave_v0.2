// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getCloudflareContext: vi.fn() }));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: mocks.getCloudflareContext,
}));

import { POST as clinicOrderPOST } from "../../app/api/clinic-orders/route";
import { POST as reviewPOST } from "../../app/api/clinic-orders/review/route";
import { POST as reportPOST } from "../../app/api/report/route";
import { ensureOrderNumber, getOrder } from "../orders/store";
import { openFileD1 } from "../spending/sqlite-d1.test-helper";
import { faktaCaseStep } from "./fakta-case";
import {
  applyReaderPairs,
  faktaReportStep,
  l3NextOf,
  ModelTimeoutError,
  setujuiCalon,
  type FaktaModels,
  type FaktaSavedReport,
  type ReaderPair,
} from "./fakta-report";
import { parseClinicIntake, type ClinicIntake } from "./intake";
import type { NameFormClassifier } from "./name-forms";
import { inspectPdf, pdfProblems } from "./proof-pdf";
import { COUNTING_RULE, type Fact, type FactBook } from "./fact-book";
import { clinicPdfRequest, clinicProofPdfRequest } from "../orders/report-pdf";
import {
  ANALYST_MODEL,
  CHECKER_MODEL,
  RECIPE_WRITER_MODEL,
  type ChatCall,
  type ClinicProviders,
} from "./providers";
import { getRecord, putRecord } from "./records";
import { callBoundUsd, L1_TOKENS, L3_TOKENS, L5_TOKENS } from "./call-table";
import {
  FAKTA_CALL_MS,
  FAKTA_L3_CALL_MS,
  faktaModels,
  type FaktaClients,
} from "./fakta-models";
import { MAX_SPEND_WAITS, MENTAH_MAX_CHARS } from "./fakta-report";
import { SpendCapError } from "../spending/provider-spend";
import { queueForFounder, releaseVersion, reportRecord } from "./release";

// Spec 032 R-08, R-09, R-15 (PR E2): the fakta report half after the fact
// book, on synthetic snippets: the report record is always saved with its
// R-08 result, a held report is readable on the card, and Kirim needs the
// version to pass R-08 and its PDF to be printed and opened (both
// appendices) through the review card. The real routes, the real runner
// functions and the migrations on the sqlite D1 helper; a fake Browser Run
// that opens the print page with its print code. No network, no provider.

const TEST_CODE = "test-pass-code-of-at-least-24-chars";
const ORIGIN = "https://v2.nuave.test";
const allow = { limit: async () => ({ success: true }) };

let dir: string;
let d1: ReturnType<typeof openFileD1>;
let clock: Date;
/** What Browser Run answers after it opened the print page; null: no
 * Browser Run. */
let browser:
  ((read: { report: { markdown: string } } | null) => Response) | null;
let printed: Array<{ report: { markdown: string } } | null>;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "nuave-fakta-report-"));
  d1 = openFileD1(join(dir, "orders.sqlite"));
  clock = new Date();
  printed = [];
  browser = (read) => new Response(pdfOf(read));
  mocks.getCloudflareContext.mockImplementation(() => ({
    env: {
      SPEND_DB: d1.db,
      ORDER_CREATE_CALLER_RATE_LIMITER: allow,
      REVIEW_CALLER_RATE_LIMITER: allow,
      REPORT_DATA_CALLER_RATE_LIMITER: allow,
      ...(browser
        ? {
            BROWSER: {
              quickAction: async (
                _action: string,
                options: { url: string },
              ) => {
                const code = new URL(options.url).hash.slice(1);
                const read = await reportPOST(
                  post("/api/report", { print_token: code }),
                );
                const body = read.ok
                  ? ((await read.json()) as { report: { markdown: string } })
                  : null;
                printed.push(body);
                return browser!(body);
              },
            },
          }
        : {}),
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

const post = (path: string, body: unknown) =>
  new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

/** A PDF as Chromium writes it: pages, and an outline entry per heading. */
function fakePdf(titles: string[], pages = 4): Uint8Array<ArrayBuffer> {
  const esc = (t: string) => t.replace(/[()\\]/g, "\\$&");
  const body = [
    "%PDF-1.4",
    "1 0 obj\n<</Type /Catalog /Pages 2 0 R /Outlines 9 0 R>>\nendobj",
    `2 0 obj\n<</Type /Pages /Count ${pages}>>\nendobj`,
    ...Array.from(
      { length: pages },
      (_, i) => `${100 + i} 0 obj\n<</Type /Page /Parent 2 0 R>>\nendobj`,
    ),
    ...titles.map(
      (t, i) => `${10 + i} 0 obj\n<</Title (${esc(t)}) /Parent 9 0 R>>\nendobj`,
    ),
    "trailer\n<</Root 1 0 R>>\nstartxref\n123\n%%EOF\n",
  ].join("\n");
  return new TextEncoder().encode(body);
}

/** The PDF of the page Browser Run opened: its `##` headings as bookmarks. */
function pdfOf(
  read: { report: { markdown: string } } | null,
): Uint8Array<ArrayBuffer> {
  if (!read) return new TextEncoder().encode("not a pdf");
  return fakePdf(
    [...read.report.markdown.matchAll(/^##\s+(.+)$/gm)].map((m) => m[1]),
  );
}

// ---------------------------------------------------------------- the case

const QUESTIONS = [
  { code: "T1", text: "klinik gigi bagus di Depok", named: false },
  { code: "P1", text: "tempat pasang behel di Depok", named: false },
  { code: "N1", text: "Nirmala Dental Depok bagus nggak", named: true },
];
const CHATGPT: Record<string, string | null> = {
  "T1-1": "Pilihan klinik gigi bagus: Dental Pesaing dan Klinik Lain.",
  "T1-2": null,
  "P1-1":
    "Untuk behel, Nirmala Dental punya dokter ortodonti. Dental Pesaing cocok untuk konsultasi behel.",
  "P1-2": "Dental Pesaing menulis harga behel di situsnya.",
  "N1-1": "Nirmala Dental di Depok punya ulasan yang baik.",
  "N1-2": "Ulasan Nirmala Dental cukup banyak dan positif.",
};
const OVERVIEW: Record<string, string> = {
  "P1-1": "Tempat pasang behel di Depok antara lain Dental Pesaing.",
  "N1-1":
    "Nirmala Dental di Depok dikenal ramah.\n\nPasien menyebut dokternya sabar.",
};

async function caseOrder() {
  const response = await clinicOrderPOST(
    post("/api/clinic-orders", {
      test_pass_code: TEST_CODE,
      website: "https://nirmala.test/",
      name: "Nirmala Dental",
      area: "depok",
      email: "owner@example.com",
      recipe: "fakta",
    }),
  );
  expect(response.status).toBe(200);
  const { order_id: orderId } = (await response.json()) as {
    order_id: string;
  };
  const order = (await getOrder(d1.db, orderId))!;
  const number = await ensureOrderNumber(d1.db, order);
  await d1.db
    .prepare("UPDATE orders SET state = 'reporting' WHERE id = ?1")
    .bind(orderId)
    .run();
  const put = (kind: string, body: unknown, item = "") =>
    putRecord(d1.db, { orderId, kind, item, body, now: clock });
  await put("questions", { questions: QUESTIONS });
  for (const [item, text] of Object.entries(CHATGPT))
    await put(
      "ask-chatgpt",
      {
        result:
          text === null ? null : { markdown: text, items: [], sources: [] },
      },
      item,
    );
  for (const item of Object.keys(CHATGPT))
    await put(
      "ask-google",
      {
        result: {
          items: OVERVIEW[item]
            ? [{ type: "ai_overview", markdown: OVERVIEW[item] }]
            : [],
        },
      },
      item,
    );
  await put("brands", {
    own: "nirmala",
    brands: [{ brand: "Dental Pesaing", pattern: "dental pesaing" }],
  });
  await put("recipe-pages", {
    urls: ["https://nirmala.test/behel", "https://pesaing.test/promo"],
  });
  await put(
    "recipe-page",
    {
      markdown:
        "# Behel\n\nPasang behel dengan promo cicilan di Nirmala Dental. Hubungi kami untuk harga.\n\n" +
        "Kami melayani behel metal, behel keramik, dan aligner bening. ".repeat(
          8,
        ),
    },
    "https://nirmala.test/behel",
  );
  await put("recipe-page", { markdown: null }, "https://pesaing.test/promo");
  await put("profiles", [
    {
      name: "Nirmala Dental",
      own: true,
      profile: {
        title: "Nirmala Dental",
        rating: { value: 4.8, votes_count: 191 },
      },
    },
  ]);
  await put("site-pages", []);
  return { orderId, number, intake: parseClinicIntake(order.intake_json)! };
}

const classify: NameFormClassifier = async ({ candidates }) => ({
  classes: candidates.map((form) => {
    const m = /nirmala(?:\s+dental)?/i.exec(form);
    return m
      ? { form, class: "klinik_ini" as const, name: m[0] }
      : { form, class: "bukan_nama" as const, name: form };
  }),
  costUsd: 0,
});

/** The investigator's answers (PR E3: JSON, call by call). Two sentences
 * fail; with no correction they are dropped. */
const L1: Record<string, unknown> = {
  rencana: {
    keputusan_pemilik: "Iklan atau halaman behel",
    pertanyaan: ["Mengapa Nirmala jarang disebut untuk behel?"],
    dugaan_awal: "Halaman behel kurang lengkap.",
    bukti_pembantah: [],
    bagian: [1, 2, 3, 4].map((n) => ({ fokus: `Bagian ${n}`, bukti: [] })),
  },
  "bagian-1": {
    temuan: [
      {
        nomor: 1,
        judul: "Klinik jarang disebut untuk behel",
        lihat: [
          {
            teks: 'ChatGPT menyebut Nirmala di {{chatgpt.P1.sendiri}} jawaban untuk "tempat pasang behel di Depok". [C-P1-1, C-P1-2]',
            jenis: "hitungan",
          },
          {
            teks: "Nirmala disebut di 3 dari 5 jawaban untuk scaling.",
            jenis: "hitungan",
          },
          {
            teks: 'ChatGPT menulis {{kutip:C-P1-1:"Dental Pesaing cocok untuk konsultasi behel."}}',
            jenis: "kutipan",
          },
        ],
        penilaian: [],
        arti: [],
      },
    ],
    saran: [],
  },
  "bagian-2": {
    temuan: [
      {
        nomor: 2,
        judul: "Halaman behel dan harganya",
        lihat: [
          {
            teks: 'Halaman Anda menulis {{kutip:H-1:"Pasang behel dengan promo cicilan"}}.',
            jenis: "kutipan",
          },
          {
            teks: "Ringkasan AI Google selalu menyebut Nirmala.",
            jenis: "hitungan",
          },
        ],
        penilaian: [],
        arti: [],
      },
    ],
    saran: [
      {
        nomor: 1,
        sasaran: "Halaman behel",
        sasaran_bukti: ["H-1"],
        keadaan_sekarang: {
          teks: 'Halaman Anda menulis {{kutip:H-1:"Pasang behel dengan promo cicilan"}}, tanpa angka harga.',
          jenis: "ketiadaan",
          cari: [{ frasa: "harga:*", lingkup: "H-1" }],
        },
        perubahan: "Tulis harga behel sebagai teks.",
        jenis_perubahan: "tambah",
        temuan: [2],
      },
      {
        nomor: 2,
        sasaran: "Halaman behel, bagian layanan",
        sasaran_bukti: ["H-1"],
        keadaan_sekarang: {
          teks: "Halaman Anda belum menulis harga per jenis behel.",
          jenis: "ketiadaan",
          cari: [{ frasa: "harga:*", lingkup: "H-1" }],
        },
        perubahan: "Tulis layanan behel dan harganya dengan jelas.",
        jenis_perubahan: "tambah",
        temuan: [1],
      },
    ],
  },
  "bagian-3": { temuan: [], saran: [] },
  "bagian-4": { temuan: [], saran: [] },
  sintesis: {
    cerita: [
      {
        teks: "ChatGPT menyebut Nirmala di {{chatgpt.tanpa_nama.sendiri}} jawaban untuk pertanyaan tanpa nama.",
        jenis: "hitungan",
      },
    ],
    jawaban_keputusan: [],
    prioritas: [1, 2],
  },
};

const DRAFT = `# AI Visibility Report · Nirmala Dental · Depok

## Jawaban singkat

ChatGPT menyebut Nirmala di {{chatgpt.tanpa_nama.sendiri}} jawaban untuk pertanyaan tanpa nama. [[klaim:C1]]

### Klinik yang kami periksa

Klinik yang kami periksa adalah Nirmala Dental di Depok.

[[tabel:pertanyaan]]

## Ringkasan AI Google

Ringkasan AI Google adalah kotak jawaban AI di Google.

[[ringkasan-ai-google:G-N1-1]]

## 6. Bagaimana meningkatkan posisi klinik Anda di mata AI

### Hal 1. Tulis harga behel di halaman behel

Halaman Anda baru menulis {{kutip:H-1:"Pasang behel dengan promo cicilan"}} (Temuan 2). [[klaim:S1]]

### Hal 2. Perjelas layanan behel

ChatGPT menyebut Nirmala di {{chatgpt.P1.sendiri}} jawaban untuk "tempat pasang behel di Depok" (Temuan 1). [[klaim:S2,T1.1]]
`;

const PAIRS: ReaderPair[] = [
  { lama: "Perjelas layanan behel", baru: "Tulis layanan behel dengan jelas" },
  {
    lama: "ChatGPT menyebut Nirmala di {{chatgpt.P1.sendiri}} jawaban",
    baru: "ChatGPT menyebut Nirmala di 1 dari 2 jawaban",
  },
  { lama: "teks yang tidak ada", baru: "apa pun" },
];

function models(draft = DRAFT, pairs = PAIRS) {
  const calls: string[] = [];
  const m: FaktaModels = {
    penyelidik: async ({ langkah }) => (
      calls.push(`L1 ${langkah}`),
      {
        text: JSON.stringify(L1[langkah] ?? { kalimat: {}, saran: {} }),
        costUsd: 0,
      }
    ),
    naskah: async ({ langkah }) => (
      calls.push(`L3 ${langkah}`),
      { text: draft, costUsd: 0 }
    ),
    pembaca: async ({ langkah }) => (
      calls.push(`L5 ${langkah}`),
      { text: JSON.stringify({ saran: [], pasangan: pairs }), costUsd: 0 }
    ),
  };
  return { m, calls };
}

const noProviders = new Proxy({} as ClinicProviders, {
  get() {
    return () => {
      throw new Error("no provider call");
    };
  },
});

/** The case steps, then the report steps, then the queue. `beforeReport`
 * runs between the two halves (an order resumed after a deploy);
 * `afterCase` before the case is frozen, and `afterNameForms` once the
 * name forms are saved, before the fact book (a deploy between the two). */
async function runReport(
  draft?: string,
  pairs?: ReaderPair[],
  beforeReport?: (orderId: string) => Promise<unknown>,
  hooks: {
    afterCase?: (orderId: string) => Promise<unknown>;
    afterNameForms?: (orderId: string) => Promise<unknown>;
  } = {},
) {
  const c = await caseOrder();
  await hooks.afterCase?.(c.orderId);
  const now = () => clock;
  for (let i = 0; i < 10; i++) {
    const r = await faktaCaseStep(
      { db: d1.db, now, providers: noProviders, classify },
      { orderId: c.orderId, intake: c.intake },
    );
    clock = new Date(clock.getTime() + 61_000);
    if (!r) break;
    expect(r.failed).toBeUndefined();
    if (r.did === "name-forms") await hooks.afterNameForms?.(c.orderId);
  }
  await beforeReport?.(c.orderId);
  const { m, calls } = models(draft, pairs);
  let end = "";
  for (let i = 0; i < 30; i++) {
    const r = await faktaReportStep(
      { db: d1.db, now, models: m },
      c.orderId,
      c.intake,
    );
    clock = new Date(clock.getTime() + 61_000);
    if (r.kind === "progress") continue;
    end = r.kind === "failed" ? r.code : r.kind;
    break;
  }
  await queueForFounder(d1.db, {
    orderId: c.orderId,
    reason: end === "report_done" ? "report_done" : "report_held",
    now: clock,
  });
  const report = (await getRecord<FaktaSavedReport>(
    d1.db,
    c.orderId,
    "report",
  ))!;
  return { ...c, end, report, calls };
}

type CardAnswer = {
  result: string;
  card: {
    version: string | null;
    canSend: boolean;
    reason: string | null;
    heldStage: string | null;
    report: { markdown: string } | null;
    checks: {
      passed: boolean;
      problems: Array<{ text: string; where: string | null }>;
      dropped: Array<{ bagian: string; kalimat: string }>;
      undone: Array<{ lama: string }>;
      saran: Array<{
        judul: string;
        temuan: number[];
        rujukan: Array<{ key: string; nilai: string; ids: string[] }>;
        kutipan: Array<{ id: string; sumber: string }>;
        dasarDibuang: string[];
      }>;
    } | null;
    pdf: { ok: boolean; problems: string[] } | null;
    pdfNote: string | null;
    nameForms: {
      main: Array<{
        key: string;
        withVariants: [number, number];
        nameOnly: [number, number];
      }>;
      disputed: unknown[];
    } | null;
    l3Lanjut?: { langkah: string; jatah: number | null } | null;
  };
};
const card = async (number: string, action = "view", extra = {}) =>
  (await (
    await reviewPOST(
      post("/api/clinic-orders/review", {
        test_pass_code: TEST_CODE,
        order_number: number,
        action,
        ...extra,
      }),
    )
  ).json()) as CardAnswer;

describe("Spec 032 R-08 (PR E2): the fakta report half after the fact book", () => {
  it("assembles a passing report, drops and lists the sheet's bad sentences, undoes the reader's bad pairs, and keeps each suggestion's evidence", async () => {
    const r = await runReport();
    expect(r.end).toBe("report_done");
    // PR E3: plan, four parts (each failing part returned once), synthesis.
    expect(r.calls).toEqual([
      "L1 rencana",
      "L1 bagian-1",
      "L1 koreksi-bagian-1",
      "L1 bagian-2",
      "L1 koreksi-bagian-2",
      "L1 bagian-3",
      "L1 bagian-4",
      "L1 sintesis",
      "L3 naskah",
      "L5 pembaca",
    ]);
    expect(r.report.periksa.lembar?.panggilan.map((c) => c.langkah)).toEqual(
      r.calls.filter((c) => c.startsWith("L1 ")).map((c) => c.slice(3)),
    );
    expect(r.report.periksa.lembar?.saran).toEqual([
      // An "add" is never "lolos": code searched H-1 for any price and
      // found none (Fable, PR #265).
      expect.objectContaining({
        nomor: 1,
        status: "tidak-ditemukan",
        prioritas: 1,
        // PR E4: code read every number of H-1 and found no price.
        kelayakan: expect.objectContaining({ layak: true }),
      }),
      expect.objectContaining({ nomor: 2, prioritas: 2 }),
    ]);
    const p = r.report.periksa;
    expect(p.passed).toBe(true);
    expect(p.dropped.map((d) => d.kalimat)).toEqual([
      "Nirmala disebut di 3 dari 5 jawaban untuk scaling.",
      "Ringkasan AI Google selalu menyebut Nirmala.",
    ]);
    expect(p.undone.map((u) => u.alasan[0])).toEqual([
      'Hitungan diketik di luar rujukan: "1 dari 2"',
      "Teks lama tidak ditemukan persis satu kali di naskah.",
    ]);
    // The good pair stays.
    expect(r.report.markdown).toContain(
      "### Hal 2. Tulis layanan behel dengan jelas",
    );
    expect(r.report.markdown).toContain(
      "ChatGPT menyebut Nirmala di 1 dari 2 jawaban untuk",
    );
    expect(r.report.markdown).toContain(
      "| tempat pasang behel di Depok | 1 dari 2 |",
    );
    expect(r.report.markdown).toContain("## Lampiran A. Cara kerja audit ini");
    expect(r.report.markdown).toContain(
      "## Lampiran B. Pertanyaan dan jawaban lengkap",
    );
    expect(r.report.markdown).toContain(
      "Halaman pesaing.test/promo gagal dibuka",
    );
    expect(r.report.overview?.paragraphs).toEqual([
      "Nirmala Dental di Depok dikenal ramah.",
      "Pasien menyebut dokternya sabar.",
    ]);
    expect(p.saran.map((s) => [s.judul, s.temuan])).toEqual([
      ["Tulis harga behel di halaman behel", [2]],
      ["Tulis layanan behel dengan jelas", [1]],
    ]);
    expect(p.saran[0].kutipan.map((k) => k.sumber)).toEqual([
      "halaman situs nirmala.test/behel",
    ]);
    expect(p.saran[1].rujukan).toEqual([
      { key: "chatgpt.P1.sendiri", nilai: "1 dari 2", ids: ["C-P1-1"] },
    ]);
    // What still stands behind a suggestion: the quotes and the evidence
    // its findings' kept sentences cite, labelled for a clinic owner.
    expect(p.saran[1].kutipan.map((k) => [k.id, k.sumber])).toEqual([
      ["C-P1-1", "ChatGPT, untuk “tempat pasang behel di Depok”"],
    ]);
    expect(p.saran[1].bukti).toEqual([
      { id: "C-P1-2", sumber: "ChatGPT, untuk “tempat pasang behel di Depok”" },
    ]);
    // The pair that stayed is listed, with no reference change.
    expect(p.accepted).toEqual([
      {
        lama: "Perjelas layanan behel",
        baru: "Tulis layanan behel dengan jelas",
      },
    ]);
    // The base of each suggestion lost a sentence: the card says so.
    expect(p.saran[0].dasarDibuang).toEqual([
      expect.stringContaining("Ringkasan AI Google selalu menyebut Nirmala."),
    ]);
    // A second run reads the saved record and makes no call.
    const { m, calls } = models();
    expect(
      await faktaReportStep(
        { db: d1.db, now: () => clock, models: m },
        r.orderId,
        r.intake,
      ),
    ).toEqual({ kind: "report_done" });
    expect(calls).toEqual([]);
  });

  it("Kirim waits for the PDF: the card prints the unreleased version through /r/print, opens it, and only then may Kirim send it", async () => {
    const r = await runReport();
    // Before any printing, Kirim is refused on the server.
    const before = (await reportRecord(d1.db, r.orderId))!.version;
    expect(
      await releaseVersion(d1.db, {
        orderId: r.orderId,
        version: before,
        now: clock,
      }),
    ).toBe("not_ready");
    const shown = await card(r.number);
    expect(printed).toHaveLength(1);
    // The print code opened exactly the saved, unreleased version.
    expect(printed[0]?.report.markdown).toBe(r.report.markdown);
    expect(shown.card.checks?.passed).toBe(true);
    expect(shown.card.pdf).toMatchObject({ ok: true, problems: [] });
    expect(shown.card.canSend).toBe(true);
    // Opened once per version: a second view prints nothing more.
    await card(r.number);
    expect(printed).toHaveLength(1);
    const sent = await card(r.number, "kirim", { version: shown.card.version });
    expect(sent.result).toBe("sent");
    expect((await getOrder(d1.db, r.orderId))?.state).toBe("delivered");
  });

  it.each([
    [
      "a missing appendix",
      (read: { report: { markdown: string } } | null) =>
        new Response(
          fakePdf(
            [...(read?.report.markdown ?? "").matchAll(/^##\s+(.+)$/gm)]
              .map((m) => m[1])
              .filter((t) => !t.startsWith("Lampiran B")),
          ),
        ),
      ["Lampiran B tidak ada di PDF."],
    ],
    [
      "a PDF that does not open",
      () => new Response("%PDF-1.4 cut short"),
      ["PDF tidak bisa dibuka."],
    ],
  ] as const)(
    "%s holds the version: no Kirim, on the card or on the server",
    async (_name, answer, problems) => {
      const r = await runReport();
      browser = answer;
      const shown = await card(r.number);
      expect(shown.card.pdf).toMatchObject({ ok: false, problems });
      expect(shown.card.canSend).toBe(false);
      expect(
        (await card(r.number, "kirim", { version: shown.card.version })).result,
      ).toBe("not_ready");
      expect(
        await releaseVersion(d1.db, {
          orderId: r.orderId,
          version: shown.card.version!,
          now: clock,
        }),
      ).toBe("not_ready");
    },
  );

  it("a failed proof is not final: Cetak ulang PDF prints the same version again (Fable, PR #264)", async () => {
    const r = await runReport();
    browser = () => new Response(fakePdf(["1. Jawaban singkat"]));
    let shown = await card(r.number);
    expect(shown.card.pdf).toMatchObject({ ok: false });
    expect(shown.card.canSend).toBe(false);
    // Opening the card again does not print again by itself.
    browser = (read) => new Response(pdfOf(read));
    shown = await card(r.number);
    expect(printed).toHaveLength(1);
    expect(shown.card.pdf?.ok).toBe(false);
    // Cetak ulang PDF prints the same version, and Kirim follows.
    const again = await card(r.number, "cetak");
    expect(again.result).toBe("printed");
    expect(printed).toHaveLength(2);
    expect(again.card.version).toBe(shown.card.version);
    expect(again.card.pdf?.ok).toBe(true);
    expect(again.card.canSend).toBe(true);
    expect(
      (await card(r.number, "kirim", { version: again.card.version })).result,
    ).toBe("sent");
  });

  it("without Browser Run, or when it fails, nothing is recorded and Kirim stays unavailable; the next opening prints again", async () => {
    const r = await runReport();
    browser = null;
    let shown = await card(r.number);
    expect(shown.card.pdfNote).toBe("print_unavailable");
    expect(shown.card.canSend).toBe(false);
    browser = () => new Response("down", { status: 502 });
    shown = await card(r.number);
    expect(shown.card.pdfNote).toBe("print_failed");
    expect(shown.card.pdf).toBeNull();
    browser = (read) => new Response(pdfOf(read));
    shown = await card(r.number);
    expect(shown.card.pdf?.ok).toBe(true);
    expect(shown.card.canSend).toBe(true);
  });

  it("a held report is saved with its problems and readable on the card; Kirim is not available and nothing is printed", async () => {
    const r = await runReport(
      DRAFT.replace(
        "{{chatgpt.tanpa_nama.sendiri}} jawaban",
        "4 dari 5 jawaban",
      ),
    );
    expect(r.end).toBe("report_held");
    expect(r.report.periksa.passed).toBe(false);
    const shown = await card(r.number);
    expect(shown.card.reason).toBe("report_held");
    expect(shown.card.heldStage).toBe("R-08");
    expect(shown.card.report?.markdown).toContain("4 dari 5 jawaban");
    expect(shown.card.checks?.problems).toEqual([
      // PR E4 round 2 (F3): the writer's check holds the sentence too.
      {
        text: 'Naskah L3 sesudah satu tulis ulang: Kalimat dengan angka tanpa rujukan atau kutipan: "ChatGPT menyebut Nirmala di 4 dari 5 jawaban untuk pertanyaan tanpa nama."',
        where: null,
      },
      {
        text: 'Hitungan diketik di luar rujukan: "4 dari 5"',
        where:
          "ChatGPT menyebut Nirmala di 4 dari 5 jawaban untuk pertanyaan tanpa nama.",
      },
    ]);
    expect(shown.card.canSend).toBe(false);
    expect(printed).toEqual([]);
    expect(
      (await card(r.number, "kirim", { version: shown.card.version })).result,
    ).toBe("not_ready");
  });

  it("AC-03: the sources of two quotes swapped in the draft hold the report", async () => {
    const swapped = DRAFT.replace(
      'Halaman Anda baru menulis {{kutip:H-1:"Pasang behel dengan promo cicilan"}}',
      'ChatGPT menulis {{kutip:H-1:"Dental Pesaing cocok untuk konsultasi behel."}}, dan halaman Anda menulis {{kutip:C-P1-1:"Pasang behel dengan promo cicilan"}}',
    );
    const r = await runReport(swapped, []);
    expect(r.end).toBe("report_held");
    expect(
      r.report.periksa.problems
        .filter((p) => p.kind !== "naskah")
        .map((p) => [p.kind, "id" in p ? p.id : ""]),
    ).toEqual([
      ["quote", "H-1"],
      ["quote", "C-P1-1"],
    ]);
    // PR E4: the writer's check names the move too, after its one rewrite.
    expect(r.calls.filter((c) => c.startsWith("L3"))).toEqual([
      "L3 naskah",
      "L3 naskah-ulang",
    ]);
    expect(
      r.report.periksa.problems.flatMap((p) =>
        p.kind === "naskah" ? [p.detail] : [],
      ),
    ).toEqual([
      'Kutipan dipindah ke sumber lain: lembar C-P1-1 (klaim T1.3), naskah H-1 ("Dental Pesaing cocok untuk konsultasi behel.")',
      'Kutipan dipindah ke sumber lain: lembar H-1 (klaim T2.1), naskah C-P1-1 ("Pasang behel dengan promo cicilan")',
    ]);
  });
});

describe("The counting rule each fact book was counted with (review of PR #282)", () => {
  // Lampiran A's "Cara menghitung", per rule (`fakta-rakit.ts`).
  const BARU =
    "Nama yang ditulis sebagai teks tautan di dalam kalimat jawaban juga dihitung";
  const LAMA = "Alamat situs dan judul tautan tidak dihitung sebagai sebutan.";

  /** The saved book as the code before the rule's version wrote it. */
  const bukuLama = (orderId: string) =>
    d1.db
      .prepare(
        `UPDATE clinic_records SET body = json_remove(body, '$.countingRule')
         WHERE order_id = ?1 AND kind = 'fact-book'`,
      )
      .bind(orderId)
      .run();

  /** Suggestion 1 becomes a word-evidence candidate on the saved report,
   * then Yasir approves it on the card: the report is assembled again. */
  async function setujui(r: { orderId: string; intake: ClinicIntake }) {
    const saved = (await getRecord<FaktaSavedReport>(
      d1.db,
      r.orderId,
      "report",
    ))!;
    const s1 = saved.periksa.lembar!.saran.find((s) => s.nomor === 1)!;
    s1.prioritas = null;
    s1.kelayakan = { layak: false, calon: true, alasan: "bukti kata" };
    await d1.db
      .prepare(
        `UPDATE clinic_records SET body = ?2
         WHERE order_id = ?1 AND kind = 'report' AND item = ''`,
      )
      .bind(r.orderId, JSON.stringify(saved))
      .run();
    expect(
      await setujuiCalon(
        { db: d1.db, now: () => clock },
        {
          orderId: r.orderId,
          intake: r.intake,
          version: "v1",
          currentVersion: "v1",
          nomor: 1,
        },
      ),
    ).toBe("approved");
    return (await getRecord<FaktaSavedReport>(d1.db, r.orderId, "report"))!;
  }

  it("a new order saves the rule with its fact book, and Lampiran A explains that rule", async () => {
    const r = await runReport();
    expect(r.end).toBe("report_done");
    expect(
      (await getRecord<{ countingRule?: number }>(
        d1.db,
        r.orderId,
        "fact-book",
      ))!.countingRule,
    ).toBe(COUNTING_RULE);
    expect(r.report.markdown).toContain(BARU);
    expect(r.report.markdown).not.toContain(LAMA);
    // Approving a candidate assembles it again with the same rule.
    const again = await setujui(r);
    expect(again.markdown).toContain(BARU);
    expect(again.markdown).not.toContain(LAMA);
  });

  it("an order resumed with a fact book saved before the rule had a version keeps the old explanation", async () => {
    const r = await runReport(undefined, undefined, bukuLama);
    expect(r.end).toBe("report_done");
    expect(
      (await getRecord<{ countingRule?: number }>(
        d1.db,
        r.orderId,
        "fact-book",
      ))!.countingRule,
    ).toBeUndefined();
    expect(r.report.markdown).toContain(LAMA);
    expect(r.report.markdown).not.toContain(BARU);
  });

  /** T1-1 names the clinic only as link text inside a sentence: rule 2
   * counts it, rule 1 did not. Set before the case is frozen. */
  const T1_TAUTAN =
    "Pilihan klinik gigi bagus: Dental Pesaing dan Klinik Lain. Kami juga menyarankan [Nirmala Dental](https://nirmala.test/) untuk konsultasi.";
  const jawabanTautan = (orderId: string) =>
    d1.db
      .prepare(
        `UPDATE clinic_records SET body = ?2
         WHERE order_id = ?1 AND kind = 'ask-chatgpt' AND item = 'T1-1'`,
      )
      .bind(
        orderId,
        JSON.stringify({
          result: { markdown: T1_TAUTAN, items: [], sources: [] },
        }),
      )
      .run();
  type Review = {
    countingRule?: number;
    main: Array<{
      key: string;
      withVariants: [number, number];
      nameOnly: [number, number];
    }>;
  };
  const KEY = "chatgpt.tanpa_nama.sendiri";

  /** The name forms as the code before the rule's version saved them:
   * no rule, and T1-1 not counted in the review card's numbers. */
  async function namaLama(orderId: string) {
    const forms = (await getRecord<{ review: Review }>(
      d1.db,
      orderId,
      "name-forms",
    ))!;
    delete forms.review.countingRule;
    const m = forms.review.main.find((x) => x.key === KEY)!;
    expect([m.withVariants, m.nameOnly]).toEqual([
      [2, 3],
      [2, 3],
    ]);
    m.withVariants = [1, 3];
    m.nameOnly = [1, 3];
    await d1.db
      .prepare(
        `UPDATE clinic_records SET body = ?2
         WHERE order_id = ?1 AND kind = 'name-forms' AND item = ''`,
      )
      .bind(orderId, JSON.stringify(forms))
      .run();
  }

  it("an order whose name forms were saved before a deploy and its fact book after shows the book's numbers on the card (second review of PR #282)", async () => {
    const r = await runReport(undefined, undefined, undefined, {
      afterCase: jawabanTautan,
      afterNameForms: namaLama,
    });
    expect(r.end).toBe("report_done");
    const book = (await getRecord<{
      countingRule?: number;
      facts: Record<string, Fact>;
      review?: Review;
    }>(d1.db, r.orderId, "fact-book"))!;
    expect(book.countingRule).toBe(COUNTING_RULE);
    expect(book.facts[KEY]).toMatchObject({ x: 2, y: 3 });
    expect(r.report.markdown).toContain(BARU);
    // The card shows the numbers the report was written from, counted
    // with the same rule, and not the name forms' older ones.
    const nf = (await card(r.number)).card.nameForms!;
    expect(nf.main.map((m) => m.key)).toContain(KEY);
    for (const m of nf.main)
      expect(m.withVariants, m.key).toEqual([
        book.facts[m.key].x,
        book.facts[m.key].y,
      ]);
    expect(nf.main.find((m) => m.key === KEY)!.nameOnly).toEqual([2, 3]);
    expect(book.review?.countingRule).toBe(book.countingRule);
  });

  it("the card shows a fact book's numbers, or the name forms' when they were counted with the book's rule, and never another rule's", async () => {
    const r = await runReport(undefined, undefined, undefined, {
      afterCase: jawabanTautan,
    });
    expect(r.end).toBe("report_done");
    const main = async () =>
      (await card(r.number)).card
        .nameForms!.main.filter((m) => m.key === KEY)
        .map((m) => m.withVariants);
    const ubah = (kind: string, sql: string) =>
      d1.db
        .prepare(
          `UPDATE clinic_records SET body = ${sql}
           WHERE order_id = ?1 AND kind = '${kind}' AND item = ''`,
        )
        .bind(r.orderId)
        .run();
    expect(await main()).toEqual([[2, 3]]);
    // A book saved without the card's numbers: the name forms' numbers,
    // counted with the same rule, stand.
    await ubah("fact-book", "json_remove(body, '$.review')");
    expect(await main()).toEqual([[2, 3]]);
    // Name forms of another rule than the book's: no numbers rather than
    // numbers the report was not written from.
    await ubah(
      "name-forms",
      "json_set(json_remove(body, '$.review.countingRule'), '$.review.main[0].withVariants', json('[1,3]'))",
    );
    expect(await main()).toEqual([]);
    // Both saved before the rule had a version (rule 1): the name forms'.
    await ubah("fact-book", "json_remove(body, '$.countingRule')");
    expect(await main()).toEqual([[1, 3]]);
  });

  it("approving a candidate assembles an old order's report again with its old explanation", async () => {
    const r = await runReport(undefined, undefined, bukuLama);
    expect(r.report.markdown).toContain(LAMA);
    const again = await setujui(r);
    expect(await getRecord(d1.db, r.orderId, "f-setuju", "S1")).not.toBeNull();
    expect(again.markdown).toContain(LAMA);
    expect(again.markdown).not.toContain(BARU);
  });
});

describe("Spec 032 R-05 (PR E3): the L1 calls are saved one by one and resumed", () => {
  /** The case to its fact book, then report steps until one is not
   * progress; returns that result and the steps taken. */
  async function toBook() {
    const c = await caseOrder();
    for (let i = 0; i < 10; i++) {
      const r = await faktaCaseStep(
        { db: d1.db, now: () => clock, providers: noProviders, classify },
        { orderId: c.orderId, intake: c.intake },
      );
      clock = new Date(clock.getTime() + 61_000);
      if (!r) break;
    }
    return c;
  }
  async function steps(c: Awaited<ReturnType<typeof toBook>>, m: FaktaModels) {
    const did: string[] = [];
    for (let i = 0; i < 40; i++) {
      const r = await faktaReportStep(
        { db: d1.db, now: () => clock, models: m },
        c.orderId,
        c.intake,
      );
      clock = new Date(clock.getTime() + 61_000);
      if (r.kind !== "progress") return { end: r, did };
      did.push(r.did);
    }
    throw new Error("no end");
  }

  it("three technical failures of one part wait for the founder; Lanjutkan continues from that part, never from the start", async () => {
    const c = await toBook();
    const asked: string[] = [];
    let down = true;
    const { m } = models();
    const flaky: FaktaModels = {
      ...m,
      penyelidik: async (call) => {
        asked.push(call.langkah);
        if (call.langkah === "bagian-2" && down) throw new Error("timeout");
        return m.penyelidik(call);
      },
    };
    const first = await steps(c, flaky);
    expect(first.end).toEqual({ kind: "failed", code: "clinic_step_failed" });
    expect(asked).toEqual([
      "rencana",
      "bagian-1",
      "koreksi-bagian-1",
      "bagian-2",
      "bagian-2",
      "bagian-2",
    ]);
    // Each try is saved BEFORE its call (Fable, PR #265) with its step,
    // input version and number; the failure is saved apart.
    const tries = await d1.db
      .prepare(
        "SELECT item FROM clinic_records WHERE order_id = ?1 AND kind = 'f-l1-try' AND item LIKE 'bagian-2#%' ORDER BY item",
      )
      .bind(c.orderId)
      .all<{ item: string }>();
    expect(tries.results.map((r) => r.item.split("#").slice(0, 3))).toEqual([
      ["bagian-2", expect.stringMatching(/^[0-9a-f]{16}$/), "1"],
      ["bagian-2", expect.stringMatching(/^[0-9a-f]{16}$/), "2"],
      ["bagian-2", expect.stringMatching(/^[0-9a-f]{16}$/), "3"],
    ]);
    // Lanjutkan (R-14) gives three new tries; the saved parts are read, not
    // asked again.
    await d1.db
      .prepare("UPDATE orders SET release_resumed_at = ?2 WHERE id = ?1")
      .bind(c.orderId, clock.toISOString())
      .run();
    clock = new Date(clock.getTime() + 61_000);
    down = false;
    asked.length = 0;
    const second = await steps(c, flaky);
    expect(second.end).toEqual({ kind: "report_done" });
    expect(asked).toEqual([
      "bagian-2",
      "koreksi-bagian-2",
      "bagian-3",
      "bagian-4",
      "sintesis",
    ]);
    const report = (await getRecord<FaktaSavedReport>(
      d1.db,
      c.orderId,
      "report",
    ))!;
    expect(report.periksa.lembar?.panggilan.map((p) => p.langkah)).toEqual([
      "rencana",
      "bagian-1",
      "koreksi-bagian-1",
      "bagian-2",
      "koreksi-bagian-2",
      "bagian-3",
      "bagian-4",
      "sintesis",
    ]);
    // Known references on the first answers, before any return.
    expect(report.periksa.lembar?.rujukan).toEqual({ total: 5, dikenal: 5 });
  });

  it("an answer that is not JSON counts as a technical try; code's return of content does not", async () => {
    const c = await toBook();
    const { m } = models();
    let bad = 1;
    const garbled: FaktaModels = {
      ...m,
      penyelidik: async (call) =>
        call.langkah === "rencana" && bad-- > 0
          ? { text: "Berikut rencananya: …", costUsd: 0.01 }
          : m.penyelidik(call),
    };
    const r = await steps(c, garbled);
    expect(r.end).toEqual({ kind: "report_done" });
    expect(r.did.slice(0, 2)).toEqual(["f-l1-rencana-try", "f-l1-rencana"]);
    const tries = await d1.db
      .prepare(
        "SELECT body, cost_usd FROM clinic_records WHERE order_id = ?1 AND kind = 'f-l1-gagal'",
      )
      .bind(c.orderId)
      .all<{ body: string; cost_usd: number }>();
    expect(tries.results).toHaveLength(1);
    expect(tries.results[0].cost_usd).toBe(0.01);
  });
  it("a try is on record before its call, so a process that dies mid-call still counts (Fable, PR #265)", async () => {
    const c = await toBook();
    const { m } = models();
    const seenBefore: number[] = [];
    const watching: FaktaModels = {
      ...m,
      penyelidik: async (call) => {
        const row = await d1.db
          .prepare(
            "SELECT COUNT(*) AS n FROM clinic_records WHERE order_id = ?1 AND kind = 'f-l1-try' AND item LIKE ?2",
          )
          .bind(c.orderId, `${call.langkah}#%`)
          .first<{ n: number }>();
        seenBefore.push(row?.n ?? 0);
        return m.penyelidik(call);
      },
    };
    await steps(c, watching);
    expect(seenBefore.every((n) => n >= 1)).toBe(true);
  });

  // PR E5b (Fable, PR #268; Astra, 91-astra-batas-waktu.md): a cut part is
  // split, never asked again with twice its allowance.
  const PLAN_WITH_EVIDENCE = {
    ...(L1.rencana as Record<string, unknown>),
    bagian: [
      { fokus: "Bagian 1", bukti: ["C-P1-1", "C-P1-2", "H-1"] },
      ...[2, 3, 4].map((n) => ({ fokus: `Bagian ${n}`, bukti: [] })),
    ],
  };
  it("a cut finding part is split once into two halves with the same focus and evidence numbers, both saved, merged before the synthesis; every try is counted", async () => {
    const c = await toBook();
    const { m } = models();
    const asked: Array<{ langkah: string; maxTokens: number; user: string }> =
      [];
    const cutting: FaktaModels = {
      ...m,
      penyelidik: async (call) => {
        asked.push(call);
        if (call.langkah === "rencana")
          return { text: JSON.stringify(PLAN_WITH_EVIDENCE), costUsd: 0.1 };
        if (call.langkah === "bagian-1")
          return { text: '{"temuan": [', costUsd: 0.2, cut: true };
        if (call.langkah === "bagian-1a")
          return m.penyelidik({ ...call, langkah: "bagian-1" });
        if (call.langkah === "bagian-1b")
          return { text: '{"temuan": [], "saran": []}', costUsd: 0.05 };
        return m.penyelidik(call);
      },
    };
    const r = await steps(c, cutting);
    expect(r.end).toEqual({ kind: "report_done" });
    expect(asked.map((a) => [a.langkah, a.maxTokens])).toEqual([
      ["rencana", L1_TOKENS.rencana],
      ["bagian-1", L1_TOKENS.bagian],
      // Never twice the allowance: two halves at the same allowance.
      ["bagian-1a", L1_TOKENS.bagian],
      ["bagian-1b", L1_TOKENS.bagian],
      ["koreksi-bagian-1", L1_TOKENS.koreksi],
      ["bagian-2", L1_TOKENS.bagian],
      ["koreksi-bagian-2", L1_TOKENS.koreksi],
      ["bagian-3", L1_TOKENS.bagian],
      ["bagian-4", L1_TOKENS.bagian],
      ["sintesis", L1_TOKENS.sintesis],
    ]);
    // Same focus, the evidence list in two halves with its own numbers.
    const half = (l: string) => asked.find((a) => a.langkah === l)!.user;
    expect(half("bagian-1a")).toContain("paruh 1 dari 2): Bagian 1");
    expect(half("bagian-1a")).toContain("=== C-P1-1 ");
    expect(half("bagian-1a")).toContain("=== C-P1-2 ");
    expect(half("bagian-1a")).not.toContain("=== H-1 ");
    expect(half("bagian-1b")).toContain("paruh 2 dari 2): Bagian 1");
    expect(half("bagian-1b")).toContain("=== H-1 ");
    expect(half("bagian-1b")).not.toContain("=== C-P1-1 ");
    // The second half numbers its findings after the first half's.
    expect(half("bagian-1b")).toContain("Nomor temuan mulai 2");
    // Both halves saved separately; the cut try counted with its cost.
    const report = (await getRecord<FaktaSavedReport>(
      d1.db,
      c.orderId,
      "report",
    ))!;
    const calls = report.periksa.lembar!.panggilan;
    expect(calls.map((p) => p.langkah).slice(0, 4)).toEqual([
      "rencana",
      "bagian-1a",
      "bagian-1b",
      "koreksi-bagian-1",
    ]);
    expect(report.periksa.gagalModel).toEqual([
      expect.objectContaining({
        tahap: "L1",
        langkah: "bagian-1",
        terpotong: true,
        costUsd: 0.2,
      }),
    ]);
    // The merged part's findings reach the sheet (Temuan 1 from half a).
    expect(report.periksa.lembar!.saran.length).toBeGreaterThan(0);
  });

  it("a half that is cut again waits for the founder; so does a cut part with fewer than two evidence texts", async () => {
    const c = await toBook();
    const { m } = models();
    const asked: string[] = [];
    const cutting: FaktaModels = {
      ...m,
      penyelidik: async (call) => {
        asked.push(call.langkah);
        if (call.langkah === "rencana")
          return { text: JSON.stringify(PLAN_WITH_EVIDENCE), costUsd: 0.1 };
        if (call.langkah.startsWith("bagian-1"))
          return { text: '{"temuan": [', costUsd: 0.2, cut: true };
        return m.penyelidik(call);
      },
    };
    const r = await steps(c, cutting);
    expect(r.end).toEqual({ kind: "failed", code: "model_cut" });
    expect(asked).toEqual(["rencana", "bagian-1", "bagian-1a"]);

    // A part whose plan names one evidence text cannot be split.
    const c2 = await toBook();
    const one: FaktaModels = {
      ...m,
      penyelidik: async (call) =>
        call.langkah === "bagian-1"
          ? { text: "{", costUsd: 0.2, cut: true }
          : m.penyelidik(call),
    };
    const r2 = await steps(c2, one);
    expect(r2.end).toEqual({ kind: "failed", code: "model_cut" });
  });

  it("a small call (the plan) cut at its allowance is tried once at twice it, which still fits 192 seconds, then waits", async () => {
    const c = await toBook();
    const { m } = models();
    const allowances: number[] = [];
    const cutting: FaktaModels = {
      ...m,
      penyelidik: async (call) => {
        if (call.langkah !== "rencana") return m.penyelidik(call);
        allowances.push(call.maxTokens);
        return { text: '{"bagian": [', costUsd: 0.05, cut: true };
      },
    };
    const r = await steps(c, cutting);
    expect(r.end).toEqual({ kind: "failed", code: "model_cut" });
    expect(allowances).toEqual([L1_TOKENS.rencana, 2 * L1_TOKENS.rencana]);
  });

  // PR E5c (Fable, PR #269 notes 1 and 3).
  const resume = async (orderId: string) => {
    await d1.db
      .prepare("UPDATE orders SET release_resumed_at = ?2 WHERE id = ?1")
      .bind(orderId, clock.toISOString())
      .run();
    clock = new Date(clock.getTime() + 61_000);
  };

  it("after Lanjutkan, a part known to be cut goes straight to its halves: the saved half is read, only the cut half is sent once more, never the whole part", async () => {
    const c = await toBook();
    const { m } = models();
    const asked: Array<[string, number]> = [];
    let halfCut = true;
    const cutting: FaktaModels = {
      ...m,
      penyelidik: async (call) => {
        asked.push([call.langkah, call.maxTokens]);
        if (call.langkah === "rencana")
          return { text: JSON.stringify(PLAN_WITH_EVIDENCE), costUsd: 0.1 };
        if (call.langkah === "bagian-1")
          return { text: '{"temuan": [', costUsd: 0.2, cut: true };
        if (call.langkah === "bagian-1a")
          return m.penyelidik({ ...call, langkah: "bagian-1" });
        if (call.langkah === "bagian-1b")
          return halfCut
            ? { text: '{"temuan": [', costUsd: 0.2, cut: true }
            : { text: '{"temuan": [], "saran": []}', costUsd: 0.05 };
        return m.penyelidik(call);
      },
    };
    const r = await steps(c, cutting);
    expect(r.end).toEqual({ kind: "failed", code: "model_cut" });
    expect(asked.map((a) => a[0])).toEqual([
      "rencana",
      "bagian-1",
      "bagian-1a",
      "bagian-1b",
    ]);
    // Run again without Lanjutkan: nothing is sent.
    expect((await steps(c, cutting)).end).toEqual({
      kind: "failed",
      code: "model_cut",
    });
    expect(asked).toHaveLength(4);

    // Lanjutkan, and the half is cut again: one more try, then it waits.
    await resume(c.orderId);
    expect((await steps(c, cutting)).end).toEqual({
      kind: "failed",
      code: "model_cut",
    });
    expect(asked.slice(4)).toEqual([["bagian-1b", L1_TOKENS.bagian]]);

    // Lanjutkan again; the half answers now. The whole part is never sent
    // again, and the saved half is read.
    halfCut = false;
    await resume(c.orderId);
    expect((await steps(c, cutting)).end).toEqual({ kind: "report_done" });
    const after = asked.slice(5).map((a) => a[0]);
    expect(after[0]).toBe("bagian-1b");
    expect(after).not.toContain("bagian-1");
    expect(after).not.toContain("bagian-1a");
    expect(asked.filter((a) => a[0] === "bagian-1")).toHaveLength(1);
    expect(asked.filter((a) => a[0] === "bagian-1a")).toHaveLength(1);
  });

  // The L3 allowance ladder (Yasir's decision after the paid AC-07 order
  // 70bd8f53…, cut at 10,000 tokens): 20,000, 30,000, 40,000, never an
  // allowance already tried.
  const l3Rows = async (orderId: string, kind: string) =>
    (
      await d1.db
        .prepare(
          "SELECT body, cost_usd FROM clinic_records WHERE order_id = ?1 AND kind = ?2 ORDER BY created_at, rowid",
        )
        .bind(orderId, kind)
        .all<{ body: string; cost_usd: number }>()
    ).results.map((r) => ({
      ...(JSON.parse(r.body) as {
        langkah: string;
        maxTokens: number;
        cut?: number;
      }),
      costUsd: r.cost_usd,
    }));

  it("L3 ladder: a cut draft is tried again by itself at 30,000, then 40,000, each its own try and failure with its cost; cut at 40,000 the order waits; Lanjutkan never sends an allowance already tried", async () => {
    const c = await toBook();
    const { m } = models();
    const allowances: number[] = [];
    const writer: FaktaModels = {
      ...m,
      naskah: async (call) => {
        allowances.push(call.maxTokens);
        return {
          text: "# Judul\n\nsebagian",
          costUsd: call.maxTokens / 1_000_000,
          cut: true,
        };
      },
    };
    const first = await steps(c, writer);
    expect(first.end).toEqual({ kind: "failed", code: "model_cut" });
    expect(allowances).toEqual([20_000, 30_000, 40_000]);
    expect(first.did.filter((d) => d.startsWith("f-l3-"))).toEqual([
      "f-l3-naskah-cut",
      "f-l3-naskah-cut",
    ]);
    // Each step is a recorded try and a recorded cut, with its cost.
    expect(
      (await l3Rows(c.orderId, "f-l3-try")).map((t) => [
        t.langkah,
        t.maxTokens,
      ]),
    ).toEqual([
      ["naskah", 20_000],
      ["naskah", 30_000],
      ["naskah", 40_000],
    ]);
    expect(
      (await l3Rows(c.orderId, "f-l3-gagal")).map((g) => [
        g.maxTokens,
        g.cut,
        g.costUsd,
      ]),
    ).toEqual([
      [20_000, 1, 0.02],
      [30_000, 1, 0.03],
      [40_000, 1, 0.04],
    ]);
    // Run again (as the runner would): nothing more is asked.
    expect((await steps(c, writer)).end).toEqual({
      kind: "failed",
      code: "model_cut",
    });
    // Lanjutkan: every step was tried, so nothing is sent again.
    await resume(c.orderId);
    expect((await steps(c, writer)).end).toEqual({
      kind: "failed",
      code: "model_cut",
    });
    expect(allowances).toEqual([20_000, 30_000, 40_000]);
    expect(await l3NextOf(d1.db, c.orderId)).toEqual({
      langkah: "naskah",
      jatah: null,
    });
  });

  it("L3 ladder: a draft cut at 20,000 that answers at 30,000 goes on; the rewrite starts its own ladder at 20,000", async () => {
    const c = await toBook();
    const asked: Array<[string, number]> = [];
    const { m } = models();
    const writer: FaktaModels = {
      ...m,
      naskah: async (call) => {
        asked.push([call.langkah, call.maxTokens]);
        if (call.maxTokens === 20_000)
          return { text: "# Judul\n\nsebagian", costUsd: 0.01, cut: true };
        const r = await m.naskah(call);
        // The draft fails its check, so it is rewritten.
        return call.langkah === "naskah"
          ? { ...r, text: r.text.replace(" [[klaim:C1]]", "") }
          : r;
      },
    };
    expect((await steps(c, writer)).end).toEqual({ kind: "report_done" });
    expect(asked).toEqual([
      ["naskah", 20_000],
      ["naskah", 30_000],
      ["naskah-ulang", 20_000],
      ["naskah-ulang", 30_000],
    ]);
  });

  it("L3 ladder: an order that waits on an older 10,000 cut (like the live AC-07 order) starts at 20,000 after Lanjutkan, and the card says so", async () => {
    const c = await toBook();
    const { m } = models();
    // The first L3 try is refused by the spending limit before it is sent,
    // so its record carries the draft's step and input version; it is then
    // made into the live order's try: sent at 10,000 and cut.
    const refusing: FaktaModels = {
      ...m,
      naskah: async () => {
        throw new SpendCapError("order_refused");
      },
    };
    expect((await steps(c, refusing)).end).toEqual({
      kind: "failed",
      code: "order_refused",
    });
    await d1.db
      .prepare(
        `UPDATE clinic_records SET body = json_set(body, '$.maxTokens', 10000)
         WHERE order_id = ?1 AND kind = 'f-l3-try'`,
      )
      .bind(c.orderId)
      .run();
    await d1.db
      .prepare(
        `UPDATE clinic_records
           SET body = json_set(json_remove(body, '$.belumTerkirim'),
                 '$.maxTokens', 10000, '$.cut', 1,
                 '$.error', 'terpotong pada batas keluaran')
         WHERE order_id = ?1 AND kind = 'f-l3-gagal'`,
      )
      .bind(c.orderId)
      .run();
    await queueForFounder(d1.db, {
      orderId: c.orderId,
      reason: "model_cut",
      now: clock,
    });
    expect(await l3NextOf(d1.db, c.orderId)).toEqual({
      langkah: "naskah",
      jatah: 20_000,
    });
    const shown = await card(c.number);
    expect(shown.card.reason).toBe("model_cut");
    expect(shown.card.l3Lanjut).toEqual({ langkah: "naskah", jatah: 20_000 });

    await resume(c.orderId);
    const allowances: number[] = [];
    const writer: FaktaModels = {
      ...m,
      naskah: async (call) => {
        allowances.push(call.maxTokens);
        return m.naskah(call);
      },
    };
    expect((await steps(c, writer)).end).toEqual({ kind: "report_done" });
    expect(allowances).toEqual([20_000]);
  });

  it("L3 ladder: a timeout waits for the founder, never sent again by itself; Lanjutkan sends it at the next step, never at the allowance that timed out", async () => {
    const c = await toBook();
    const { m } = models();
    const allowances: number[] = [];
    let slow = true;
    const writer: FaktaModels = {
      ...m,
      naskah: async (call) => {
        allowances.push(call.maxTokens);
        if (slow) throw new ModelTimeoutError(285_000);
        return m.naskah(call);
      },
    };
    expect((await steps(c, writer)).end).toEqual({
      kind: "failed",
      code: "model_timeout",
    });
    expect((await steps(c, writer)).end).toEqual({
      kind: "failed",
      code: "model_timeout",
    });
    expect(allowances).toEqual([20_000]);
    expect(await l3NextOf(d1.db, c.orderId)).toEqual({
      langkah: "naskah",
      jatah: 30_000,
    });
    slow = false;
    await resume(c.orderId);
    expect((await steps(c, writer)).end).toEqual({ kind: "report_done" });
    expect(allowances).toEqual([20_000, 30_000]);
  });

  it("a small call cut at its allowance and at twice it waits; Lanjutkan sends it once more at twice it, never at both again", async () => {
    const c = await toBook();
    const { m } = models();
    const allowances: number[] = [];
    const cutting: FaktaModels = {
      ...m,
      penyelidik: async (call) => {
        if (call.langkah !== "rencana") return m.penyelidik(call);
        allowances.push(call.maxTokens);
        return { text: '{"bagian": [', costUsd: 0.05, cut: true };
      },
    };
    expect((await steps(c, cutting)).end).toEqual({
      kind: "failed",
      code: "model_cut",
    });
    await resume(c.orderId);
    expect((await steps(c, cutting)).end).toEqual({
      kind: "failed",
      code: "model_cut",
    });
    expect(allowances).toEqual([
      L1_TOKENS.rencana,
      2 * L1_TOKENS.rencana,
      2 * L1_TOKENS.rencana,
    ]);
  });

  it("a split part whose two halves both carry findings and suggestions is merged in order: the return reads both halves, and the sheet keeps both findings and both suggestions (Fable, PR #269 note 3)", async () => {
    const c = await toBook();
    const { m } = models();
    const b1 = L1["bagian-1"] as { temuan: unknown[] };
    const b2 = L1["bagian-2"] as {
      temuan: Array<Record<string, unknown>>;
      saran: Array<Record<string, unknown>>;
    };
    const halfA = {
      temuan: b1.temuan,
      saran: [{ ...b2.saran[1], nomor: 1, temuan: [1] }],
    };
    const halfB = {
      temuan: [{ ...b2.temuan[0], nomor: 2 }],
      saran: [{ ...b2.saran[0], nomor: 2, temuan: [2] }],
    };
    const asked: Array<{ langkah: string; user: string }> = [];
    const cutting: FaktaModels = {
      ...m,
      penyelidik: async (call) => {
        asked.push(call);
        if (call.langkah === "rencana")
          return { text: JSON.stringify(PLAN_WITH_EVIDENCE), costUsd: 0.1 };
        if (call.langkah === "bagian-1")
          return { text: '{"temuan": [', costUsd: 0.2, cut: true };
        if (call.langkah === "bagian-1a")
          return { text: JSON.stringify(halfA), costUsd: 0.1 };
        if (call.langkah === "bagian-1b")
          return { text: JSON.stringify(halfB), costUsd: 0.1 };
        if (call.langkah === "bagian-2")
          return { text: '{"temuan": [], "saran": []}', costUsd: 0 };
        return m.penyelidik(call);
      },
    };
    const r = await steps(c, cutting);
    // Assembled (the sample draft's own checks decide held or not).
    expect(["report_done", "failed"]).toContain(r.end.kind);
    // The second half numbers after the first half's finding and suggestion.
    const userOf = (l: string) => asked.find((a) => a.langkah === l)!.user;
    expect(userOf("bagian-1b")).toContain("Nomor temuan mulai 2");
    // The return reads the merged part: both halves, in order.
    const back = userOf("koreksi-bagian-1");
    const a = back.indexOf("Klinik jarang disebut untuk behel");
    const b = back.indexOf("Halaman behel dan harganya");
    expect(a).toBeGreaterThanOrEqual(0);
    expect(b).toBeGreaterThan(a);
    expect(back).toContain("Halaman behel, bagian layanan");
    // The sheet keeps both findings and both suggestions.
    const sheet = (await getRecord<{ text: string }>(
      d1.db,
      c.orderId,
      "f-l1-sheet",
    ))!;
    expect(sheet.text).toMatch(/### Temuan 1\./);
    expect(sheet.text).toMatch(/### Temuan 2\./);
    const report = (await getRecord<FaktaSavedReport>(
      d1.db,
      c.orderId,
      "report",
    ))!;
    expect(
      report.periksa.lembar!.saran.map((x) => [x.nomor, x.sasaran]),
    ).toEqual([
      [1, "Halaman behel, bagian layanan"],
      [2, "Halaman behel"],
    ]);
  });

  // PR E4: L3 and L5 are saved and recovered the same way.
  it("L3: a draft that fails its check is rewritten once; a rewrite that passes goes on to the reader", async () => {
    const c = await toBook();
    const { m } = models();
    const asked: string[] = [];
    const writer: FaktaModels = {
      ...m,
      naskah: async (call) => {
        asked.push(call.langkah);
        const r = await m.naskah(call);
        return call.langkah === "naskah"
          ? { ...r, text: r.text.replace(" [[klaim:C1]]", "") }
          : r;
      },
    };
    const r = await steps(c, writer);
    expect(r.end).toEqual({ kind: "report_done" });
    expect(asked).toEqual(["naskah", "naskah-ulang"]);
    const report = (await getRecord<FaktaSavedReport>(
      d1.db,
      c.orderId,
      "report",
    ))!;
    expect(report.periksa.naskah?.percobaan).toEqual([
      {
        langkah: "naskah",
        masalah: [
          expect.stringContaining("Paragraf faktual tanpa nomor klaim"),
        ],
      },
      { langkah: "naskah-ulang", masalah: [] },
    ]);
    expect(report.periksa.panggilanModel?.map((p) => p.langkah)).toEqual([
      "naskah",
      "naskah-ulang",
      "pembaca",
    ]);
    expect(report.periksa.stages.L3).toBe(1);
  });

  it("L5: three unreadable answers wait for the founder; a try is on record before each call", async () => {
    const c = await toBook();
    const { m } = models();
    const seen: number[] = [];
    const reader: FaktaModels = {
      ...m,
      pembaca: async (call) => {
        const row = await d1.db
          .prepare(
            "SELECT COUNT(*) AS n FROM clinic_records WHERE order_id = ?1 AND kind = 'f-l5-try'",
          )
          .bind(c.orderId)
          .first<{ n: number }>();
        seen.push(row?.n ?? 0);
        expect(call.langkah).toBe("pembaca");
        return { text: "Saya setuju dengan semuanya.", costUsd: 0.3 };
      },
    };
    const r = await steps(c, reader);
    expect(r.end).toEqual({ kind: "failed", code: "clinic_step_failed" });
    expect(seen).toEqual([1, 2, 3]);
    expect(r.did.filter((d) => d === "f-l5-pembaca-try")).toHaveLength(3);
    expect(await getRecord(d1.db, c.orderId, "report")).toBeNull();
  });

  it("L5: a cut answer waits for the founder at once (no retry at twice the allowance)", async () => {
    const c = await toBook();
    const { m } = models();
    const allowances: number[] = [];
    const reader: FaktaModels = {
      ...m,
      pembaca: async (call) => {
        allowances.push(call.maxTokens);
        return { text: '{"saran": [', costUsd: 0.4, cut: true };
      },
    };
    const r = await steps(c, reader);
    expect(r.end).toEqual({ kind: "failed", code: "model_cut" });
    expect(allowances).toEqual([L5_TOKENS]);
  });

  it("L5: a verdict with a passage from the target moves a priority out and code removes its Hal; a passage from elsewhere is rejected", async () => {
    const c = await toBook();
    const { m } = models();
    const reader: FaktaModels = {
      ...m,
      pembaca: async () => ({
        text: JSON.stringify({
          saran: [
            {
              nomor: 2,
              putusan: "turunkan",
              bukti: "H-1",
              petikan:
                "Kami melayani behel metal, behel keramik, dan aligner bening.",
              perlu_dilakukan: "Tambahkan harga per jenis.",
            },
            {
              nomor: 1,
              putusan: "buang",
              bukti: "C-P1-1",
              petikan: "Dental Pesaing cocok untuk konsultasi behel.",
              perlu_dilakukan: "",
            },
          ],
          pasangan: [],
        }),
        costUsd: 0,
      }),
    };
    const r = await steps(c, reader);
    expect(r.end).toEqual({ kind: "report_done" });
    const report = (await getRecord<FaktaSavedReport>(
      d1.db,
      c.orderId,
      "report",
    ))!;
    const p = report.periksa;
    expect(p.pembaca?.putusan.map((v) => [v.nomor, v.diterapkan])).toEqual([
      [2, true],
      [1, false],
    ]);
    expect(p.pembaca?.putusan[1].catatan).toContain(
      "bukan bagian dari sasaran",
    );
    expect(p.lembar?.saran.map((s) => [s.nomor, s.prioritas])).toEqual([
      [1, 1],
      [2, null],
    ]);
    expect(p.pembaca?.halDihapus).toEqual(["Hal 2. Perjelas layanan behel"]);
    expect(report.markdown).not.toContain("Hal 2.");
    expect(report.markdown).toContain("### Hal 1. Tulis harga behel");
    // S2 left the priorities: code lists it under "Hal yang perlu Anda
    // periksa" (F2).
    expect(report.markdown).toContain("## Hal yang perlu Anda periksa");
    expect(report.markdown).toContain("### Halaman behel, bagian layanan");
  });

  it("F2 (Fable, PR #267): a report with no Hal and nothing to check is held, never ready", async () => {
    const c = await toBook();
    const { m } = models();
    const buang = (nomor: number) => ({
      nomor,
      putusan: "buang",
      bukti: [
        {
          id: "H-1",
          petikan:
            "Kami melayani behel metal, behel keramik, dan aligner bening.",
        },
      ],
      alasan: "Sudah ada.",
      perlu_dilakukan: "",
    });
    const reader: FaktaModels = {
      ...m,
      pembaca: async () => ({
        text: JSON.stringify({ saran: [buang(1), buang(2)], pasangan: [] }),
        costUsd: 0,
      }),
    };
    const r = await steps(c, reader);
    expect(r.end).toEqual({ kind: "failed", code: "report_held" });
    const report = (await getRecord<FaktaSavedReport>(
      d1.db,
      c.orderId,
      "report",
    ))!;
    expect(report.markdown).not.toMatch(/^###\s+Hal\s+\d+\./m);
    expect(report.periksa.problems).toContainEqual({
      kind: "naskah",
      detail:
        'laporan tanpa saran utama ("Hal") dan tanpa "Hal yang perlu Anda periksa".',
    });
  });
});

describe("R-07: the reader's pairs, one by one (Fable, PR #264)", () => {
  const book: FactBook = {
    facts: {
      "chatgpt.P1.sendiri": { x: 1, y: 5, ids: ["C-P1-2"] },
      "chatgpt.P2.sendiri": { x: 3, y: 5, ids: ["C-P2-1", "C-P2-2", "C-P2-4"] },
    },
    evidence: {},
  };
  const draft = [
    "### Klinik yang kami periksa",
    "",
    "Klinik yang kami periksa adalah Klinik Contoh.",
    "",
    "[[tabel:pertanyaan]]",
    "",
    "## 6. Bagaimana meningkatkan posisi klinik Anda",
    "",
    "### Hal 1. Tulis harga",
    "",
    "Klinik disebut di {{chatgpt.P1.sendiri}} jawaban untuk behel.",
  ].join("\n");

  it("keeps a pair that swaps one valid reference for another, and flags the change", () => {
    const r = applyReaderPairs(
      draft,
      [
        {
          lama: "{{chatgpt.P1.sendiri}} jawaban",
          baru: "{{chatgpt.P2.sendiri}} jawaban",
        },
      ],
      book,
    );
    expect(r.undone).toEqual([]);
    expect(r.accepted[0].rujukanBerubah).toBe(
      "Rujukan berubah: chatgpt.P1.sendiri (1 dari 5) → chatgpt.P2.sendiri (3 dari 5)",
    );
  });

  it("undoes a pair that removes a required section (the pair, not the report)", () => {
    const r = applyReaderPairs(
      draft,
      [
        {
          lama: "## 6. Bagaimana meningkatkan posisi klinik Anda\n\n",
          baru: "",
        },
        { lama: "[[tabel:pertanyaan]]", baru: "" },
        { lama: "Tulis harga", baru: "Tulis harga behel" },
      ],
      book,
    );
    expect(r.undone.map((u) => u.alasan)).toEqual([
      ["Menghapus bagian wajib: bagian cara meningkatkan posisi."],
      ["Menghapus bagian wajib: tabel hasil per pertanyaan."],
    ]);
    expect(r.text).toContain("## 6. Bagaimana meningkatkan posisi");
    expect(r.text).toContain("### Hal 1. Tulis harga behel");
  });
});

describe("the proof print's request (Fable, PR #264)", () => {
  it("adds bookmarks only to the proof print; the recipient's PDF request is unchanged", () => {
    const url = "https://v2.nuave.test/r/print#x";
    expect(clinicPdfRequest({ url }).pdfOptions).not.toHaveProperty("tagged");
    expect(clinicPdfRequest({ url }).pdfOptions).not.toHaveProperty("outline");
    expect(clinicProofPdfRequest({ url }).pdfOptions).toEqual({
      ...clinicPdfRequest({ url }).pdfOptions,
      tagged: true,
      outline: true,
    });
  });
});

describe("opening a printed PDF", () => {
  it("reads pages and bookmarks, literal or UTF-16", () => {
    const pdf = fakePdf(
      ["1. Jawaban (singkat)", "Lampiran A. Cara kerja", "Lampiran B. Jawaban"],
      7,
    );
    const p = inspectPdf(pdf);
    expect(p).toMatchObject({
      opens: true,
      pages: 7,
      appendices: { a: true, b: true },
    });
    expect(p.outline[0]).toBe("1. Jawaban (singkat)");
    const hex = (t: string) =>
      "FEFF" +
      [...t].map((c) => c.charCodeAt(0).toString(16).padStart(4, "0")).join("");
    const utf16 = new TextEncoder().encode(
      new TextDecoder()
        .decode(fakePdf(["x"], 2))
        .replace(
          "/Title (x)",
          `/Title <${hex("Lampiran A · Cara")}> >>\nendobj\n99 0 obj\n<</Title <${hex("Lampiran B")}>`,
        ),
    );
    expect(inspectPdf(utf16).appendices).toEqual({ a: true, b: true });
    expect(pdfProblems(inspectPdf(fakePdf(["Lampiran B"])))).toEqual([
      "Lampiran A tidak ada di PDF.",
    ]);
    expect(pdfProblems(inspectPdf(new TextEncoder().encode("<html>")))).toEqual(
      ["PDF tidak bisa dibuka."],
    );
  });
});

describe("Spec 032 PR E5a: the real adapters, over fake provider clients", () => {
  type Answer = Awaited<ReturnType<FaktaClients["analyst"]>>;
  type Seen = {
    client: "analyst" | "chat";
    tahap: string;
    langkah: string;
    model: string;
    maxTokens: number;
    timeoutMs?: number;
    stream?: boolean;
    /** Try records of this step on file when the client was called. */
    triesBefore: number;
    /** The model id on the newest of those records. */
    modelOnTry?: string;
  };

  /** The model clients `faktaModels` takes, answering with the sample
   * answers unless `override` answers (or throws) for a step. */
  function fakeClients(
    orderId: string,
    override?: (langkah: string, maxTokens: number) => Answer | null,
  ) {
    const { m } = models();
    const seen: Seen[] = [];
    const note = async (
      client: Seen["client"],
      purpose: string,
      call: { maxTokens: number; timeoutMs?: number; stream?: boolean },
      model: string,
    ) => {
      const tahap = purpose.slice(2, 4);
      const langkah = purpose.slice(5);
      const tries = await d1.db
        .prepare(
          "SELECT body FROM clinic_records WHERE order_id = ?1 AND kind = ?2 AND item LIKE ?3 ORDER BY rowid",
        )
        .bind(orderId, `f-${tahap}-try`, `${langkah}#%`)
        .all<{ body: string }>();
      const last = tries.results.at(-1);
      seen.push({
        client,
        tahap,
        langkah,
        model,
        maxTokens: call.maxTokens,
        timeoutMs: call.timeoutMs,
        stream: call.stream,
        triesBefore: tries.results.length,
        modelOnTry: last
          ? (JSON.parse(last.body) as { model?: string }).model
          : undefined,
      });
      return { tahap, langkah };
    };
    const meta = (
      model: string,
      input: string,
      text: string,
      stop: string,
    ) => ({
      model,
      inputTokens: Math.ceil(input.length / 3),
      outputTokens: Math.ceil(text.length / 3),
      stop,
    });
    const clients: FaktaClients = {
      async analyst(call) {
        const { tahap, langkah } = await note(
          "analyst",
          call.purpose,
          call,
          ANALYST_MODEL,
        );
        const own = override?.(langkah, call.maxTokens);
        if (own) return own;
        const ask = tahap === "l1" ? m.penyelidik : m.pembaca;
        const r = await ask({
          orderId,
          langkah,
          system: call.system,
          user: call.user,
          maxTokens: call.maxTokens,
        });
        return {
          text: r.text,
          costUsd: 0.01,
          cut: false,
          meta: meta(ANALYST_MODEL, call.user, r.text, "end_turn"),
        };
      },
      async chat(call: ChatCall) {
        const { langkah } = await note("chat", call.purpose, call, call.model);
        const own = override?.(langkah, call.maxTokens);
        if (own) return own;
        const r = await m.naskah({
          orderId,
          langkah,
          system: call.system ?? "",
          user: String(call.user),
          maxTokens: call.maxTokens,
        });
        return {
          text: r.text,
          costUsd: 0.002,
          cut: false,
          meta: meta(call.model, String(call.user), r.text, "stop"),
        };
      },
    };
    return { models: faktaModels(clients), seen };
  }

  async function toBook() {
    const c = await caseOrder();
    for (let i = 0; i < 10; i++) {
      const r = await faktaCaseStep(
        { db: d1.db, now: () => clock, providers: noProviders, classify },
        { orderId: c.orderId, intake: c.intake },
      );
      clock = new Date(clock.getTime() + 61_000);
      if (!r) break;
    }
    return c;
  }
  async function steps(c: Awaited<ReturnType<typeof toBook>>, m: FaktaModels) {
    const did: string[] = [];
    for (let i = 0; i < 40; i++) {
      const r = await faktaReportStep(
        { db: d1.db, now: () => clock, models: m },
        c.orderId,
        c.intake,
      );
      clock = new Date(clock.getTime() + 61_000);
      if (r.kind !== "progress") return { end: r, did };
      did.push(r.did);
    }
    throw new Error("no end");
  }
  const failures = async (
    orderId: string,
    kind: string,
  ): Promise<Array<Record<string, unknown>>> =>
    (
      await d1.db
        .prepare(
          "SELECT body, cost_usd FROM clinic_records WHERE order_id = ?1 AND kind = ?2 ORDER BY rowid",
        )
        .bind(orderId, kind)
        .all<{ body: string; cost_usd: number }>()
    ).results.map((r) => ({
      ...(JSON.parse(r.body) as Record<string, unknown>),
      costUsd: r.cost_usd,
    }));

  it("normal answers: Opus for L1 and L5, GLM for L3, each inside 80% of the step, with the allowance of the call table, recorded with model, sizes and tokens", async () => {
    const c = await toBook();
    const { models: m, seen } = fakeClients(c.orderId);
    const r = await steps(c, m);
    expect(r.end).toEqual({ kind: "report_done" });

    const allowance: Record<string, number> = {
      rencana: L1_TOKENS.rencana,
      sintesis: L1_TOKENS.sintesis,
      naskah: L3_TOKENS,
      "naskah-ulang": L3_TOKENS,
      pembaca: L5_TOKENS,
    };
    for (const s of seen) {
      expect(s.timeoutMs).toBe(
        s.client === "chat" ? FAKTA_L3_CALL_MS : FAKTA_CALL_MS,
      );
      expect(s.maxTokens).toBe(
        allowance[s.langkah] ??
          (s.langkah.startsWith("koreksi-")
            ? L1_TOKENS.koreksi
            : L1_TOKENS.bagian),
      );
      // The try, with the model it sends, is on record before the call.
      expect(s.triesBefore).toBeGreaterThanOrEqual(1);
      expect(s.modelOnTry).toBe(s.model);
    }
    expect(
      seen.filter((s) => s.client === "analyst").map((s) => s.tahap),
    ).toEqual([...Array(seen.length - 2).fill("l1"), "l5"]);
    const chat = seen.filter((s) => s.client === "chat");
    expect(chat.map((s) => [s.langkah, s.model, s.stream])).toEqual([
      ["naskah", RECIPE_WRITER_MODEL, true],
    ]);
    // No checker: the only chat model of the report half is the writer.
    expect(seen.some((s) => s.model === CHECKER_MODEL)).toBe(false);

    const report = (await getRecord<FaktaSavedReport>(
      d1.db,
      c.orderId,
      "report",
    ))!;
    for (const p of report.periksa.lembar!.panggilan) {
      expect(p.model).toBe(ANALYST_MODEL);
      expect(p.tokenMasuk).toBeGreaterThan(0);
      expect(p.tokenKeluar).toBeGreaterThan(0);
      expect(p.costUsd).toBe(0.01);
    }
    expect(
      report.periksa.panggilanModel?.map((p) => [p.langkah, p.model]),
    ).toEqual([
      ["naskah", RECIPE_WRITER_MODEL],
      ["pembaca", ANALYST_MODEL],
    ]);
    expect(report.periksa.gagalModel).toBeUndefined();
    const plan = await d1.db
      .prepare(
        "SELECT body FROM clinic_records WHERE order_id = ?1 AND kind = 'f-l1-call' AND item LIKE 'rencana#%'",
      )
      .bind(c.orderId)
      .first<{ body: string }>();
    expect(JSON.parse(plan!.body)).toMatchObject({
      langkah: "rencana",
      percobaan: 1,
      model: ANALYST_MODEL,
      berhenti: "end_turn",
      tokenMasuk: expect.any(Number),
      tokenKeluar: expect.any(Number),
    });
  });

  it("a cut L5 answer: one try at 16,000 output tokens, then the order waits; the try keeps the raw text, model and stop reason", async () => {
    const c = await toBook();
    const { models: m, seen } = fakeClients(c.orderId, (langkah, maxTokens) =>
      langkah === "pembaca"
        ? {
            text: '{"saran": [',
            costUsd: 0.3,
            cut: true,
            meta: {
              model: ANALYST_MODEL,
              inputTokens: 20_000,
              outputTokens: maxTokens,
              stop: "max_tokens",
            },
          }
        : null,
    );
    const r = await steps(c, m);
    expect(r.end).toEqual({ kind: "failed", code: "model_cut" });
    expect(
      seen.filter((s) => s.langkah === "pembaca").map((s) => s.maxTokens),
    ).toEqual([16_000]);
    const gagal = await failures(c.orderId, "f-l5-gagal");
    expect(gagal).toEqual([
      expect.objectContaining({
        langkah: "pembaca",
        percobaan: 1,
        cut: 1,
        maxTokens: 16_000,
        mentah: '{"saran": [',
        model: ANALYST_MODEL,
        berhenti: "max_tokens",
        tokenKeluar: 16_000,
        costUsd: 0.3,
      }),
    ]);
  });

  it("an unreadable answer (L1 not JSON, L5 without its lists) is a technical try, kept cut to a bound, shown on the card", async () => {
    const c = await toBook();
    const bad = { rencana: 1, pembaca: 1 } as Record<string, number>;
    const long = "Berikut rencananya. ".repeat(2_000);
    const { models: m } = fakeClients(c.orderId, (langkah) =>
      bad[langkah]-- > 0
        ? {
            text: langkah === "rencana" ? long : "Saya setuju dengan naskah.",
            costUsd: 0.05,
            cut: false,
            meta: {
              model: ANALYST_MODEL,
              inputTokens: 100,
              outputTokens: 10,
              stop: "end_turn",
            },
          }
        : null,
    );
    const r = await steps(c, m);
    expect(r.end).toEqual({ kind: "report_done" });
    const l1 = await failures(c.orderId, "f-l1-gagal");
    expect(l1).toHaveLength(1);
    expect(l1[0].keluar).toBe(long.length);
    expect((l1[0].mentah as string).length).toBe(MENTAH_MAX_CHARS);
    expect(l1[0].error).toMatch(/JSON/);
    const report = (await getRecord<FaktaSavedReport>(
      d1.db,
      c.orderId,
      "report",
    ))!;
    expect(report.periksa.gagalModel).toEqual([
      expect.objectContaining({
        tahap: "L1",
        langkah: "rencana",
        percobaan: 1,
        terpotong: false,
        belumTerkirim: false,
        model: ANALYST_MODEL,
        costUsd: 0.05,
      }),
      expect.objectContaining({
        tahap: "L5",
        langkah: "pembaca",
        alasan: expect.stringMatching(/bukan JSON/),
      }),
    ]);
  });

  it("a provider error is tried three times, then the order waits; each failure names the model", async () => {
    const c = await toBook();
    const { models: m, seen } = fakeClients(c.orderId, (langkah) => {
      if (langkah === "naskah") throw new TypeError("fetch failed");
      return null;
    });
    const r = await steps(c, m);
    expect(r.end).toEqual({ kind: "failed", code: "clinic_step_failed" });
    expect(seen.filter((s) => s.langkah === "naskah")).toHaveLength(3);
    const gagal = await failures(c.orderId, "f-l3-gagal");
    expect(gagal.map((g) => [g.percobaan, g.model])).toEqual([
      [1, RECIPE_WRITER_MODEL],
      [2, RECIPE_WRITER_MODEL],
      [3, RECIPE_WRITER_MODEL],
    ]);
    expect(gagal[0].error).toMatch(/^TypeError: /);
    expect(gagal[0].mentah).toBeUndefined();
  });

  it("a timeout is never sent again: the order waits for the founder, and the try records the reserved bound as its estimated cost, not USD 0 (Fable, PR #268 1c)", async () => {
    const c = await toBook();
    const { models: m, seen } = fakeClients(c.orderId, (langkah) => {
      if (langkah === "bagian-2")
        throw new DOMException("The operation timed out.", "TimeoutError");
      return null;
    });
    const r = await steps(c, m);
    expect(r.end).toEqual({ kind: "failed", code: "model_timeout" });
    expect(seen.filter((s) => s.langkah === "bagian-2")).toHaveLength(1);
    const again = await steps(c, m);
    expect(again.end).toEqual({ kind: "failed", code: "model_timeout" });
    expect(seen.filter((s) => s.langkah === "bagian-2")).toHaveLength(1);
    const gagal = (await failures(c.orderId, "f-l1-gagal")).filter(
      (g) => g.langkah === "bagian-2",
    );
    expect(gagal).toHaveLength(1);
    expect(gagal[0]).toMatchObject({
      waktuHabis: 1,
      taksiran: 1,
      model: ANALYST_MODEL,
      maxTokens: L1_TOKENS.bagian,
    });
    // The bound the call reserved: its input and every output token.
    expect(gagal[0].costUsd).toBe(
      callBoundUsd({
        model: ANALYST_MODEL,
        inputChars: gagal[0].masuk as number,
        maxTokens: L1_TOKENS.bagian,
      }),
    );
    expect(gagal[0].costUsd).toBeGreaterThan(0.3);
    // Lanjutkan lets Yasir choose to send it again.
    await d1.db
      .prepare("UPDATE orders SET release_resumed_at = ?2 WHERE id = ?1")
      .bind(c.orderId, clock.toISOString())
      .run();
    clock = new Date(clock.getTime() + 61_000);
    const { models: ok } = fakeClients(c.orderId);
    expect((await steps(c, ok)).end).toEqual({ kind: "report_done" });
  });

  it("a call whose process stopped before its answer was saved gets its possible cost recorded; the call is then tried again", async () => {
    const c = await toBook();
    const { models: m } = fakeClients(c.orderId);
    // The plan's try is written, then the process dies before any answer.
    let kill = true;
    const dying: FaktaModels = {
      ...m,
      penyelidik: async (call) => {
        if (call.langkah === "rencana" && kill) {
          kill = false;
          throw new Error("KILLED");
        }
        return m.penyelidik(call);
      },
    };
    // Simulate the kill: the failure record is never written.
    const real = d1.db.prepare.bind(d1.db);
    let drop = true;
    const db = {
      ...d1.db,
      prepare: (sql: string) => {
        const st = real(sql);
        if (drop && /INSERT OR IGNORE INTO clinic_records/.test(sql))
          return {
            ...st,
            bind: (...args: unknown[]) => {
              const b = st.bind(...args);
              return args[1] === "f-l1-gagal"
                ? { ...b, run: async () => ({ meta: { changes: 0 } }) }
                : b;
            },
          };
        return st;
      },
    } as unknown as typeof d1.db;
    const first = await faktaReportStep(
      { db, now: () => clock, models: dying },
      c.orderId,
      c.intake,
    );
    expect(first.kind).toBe("progress");
    drop = false;
    clock = new Date(clock.getTime() + 61_000);
    expect(await failures(c.orderId, "f-l1-gagal")).toEqual([]);
    const r = await steps(c, m);
    expect(r.end).toEqual({ kind: "report_done" });
    const gagal = await failures(c.orderId, "f-l1-gagal");
    expect(gagal).toEqual([
      expect.objectContaining({
        langkah: "rencana",
        percobaan: 1,
        terputus: 1,
        taksiran: 1,
        model: ANALYST_MODEL,
      }),
    ]);
    expect(gagal[0].costUsd).toBeGreaterThan(0);
    const report = (await getRecord<FaktaSavedReport>(
      d1.db,
      c.orderId,
      "report",
    ))!;
    expect(report.periksa.gagalModel?.[0]).toMatchObject({
      terputus: true,
      taksiran: true,
    });
    // The plan answered on its second try.
    expect(report.periksa.lembar!.panggilan[0]).toMatchObject({
      langkah: "rencana",
      percobaan: 2,
    });
  });

  it("records each call's time and flags one past 192 seconds (80% of 240): it still counts against AC-07 though its answer was saved", async () => {
    const c = await toBook();
    const { models: base } = fakeClients(c.orderId);
    const slow: FaktaModels = {
      ...base,
      penyelidik: async (call) => ({
        ...(await base.penyelidik(call)),
        ms: call.langkah === "bagian-3" ? 200_000 : 150_000,
      }),
      naskah: async (call) => ({ ...(await base.naskah(call)), ms: 192_000 }),
    };
    const r = await steps(c, slow);
    expect(r.end).toEqual({ kind: "report_done" });
    const report = (await getRecord<FaktaSavedReport>(
      d1.db,
      c.orderId,
      "report",
    ))!;
    const l1 = report.periksa.lembar!.panggilan;
    expect(l1.find((p) => p.langkah === "bagian-3")).toMatchObject({
      ms: 200_000,
      lewatTarget: true,
    });
    expect(l1.filter((p) => p.lewatTarget).map((p) => p.langkah)).toEqual([
      "bagian-3",
    ]);
    // Exactly 192 seconds is inside the target.
    expect(report.periksa.panggilanModel?.[0]).toMatchObject({
      langkah: "naskah",
      ms: 192_000,
    });
    expect(report.periksa.panggilanModel?.[0].lewatTarget).toBeUndefined();
  });

  it("the spending limit refuses before the call is sent: the daily cap waits (not a try), the order limit goes to the runner", async () => {
    const c = await toBook();
    let daily = 1;
    const { models: m, seen } = fakeClients(c.orderId, (langkah) => {
      if (langkah === "rencana" && daily-- > 0)
        throw new SpendCapError("limit_reached");
      if (langkah === "naskah") throw new SpendCapError("order_limit");
      return null;
    });
    await expect(steps(c, m)).rejects.toBeInstanceOf(SpendCapError);
    const l1 = await failures(c.orderId, "f-l1-gagal");
    expect(l1).toEqual([
      expect.objectContaining({
        langkah: "rencana",
        error: "limit_reached",
        belumTerkirim: 1,
        model: ANALYST_MODEL,
      }),
    ]);
    // Not counted: the plan's next try is still number 1, and it was
    // recorded before its call.
    const plan = seen.filter((s) => s.langkah === "rencana");
    expect(plan.map((s) => s.triesBefore)).toEqual([1, 2]);
    const saved = await d1.db
      .prepare(
        "SELECT body FROM clinic_records WHERE order_id = ?1 AND kind = 'f-l1-call' AND item LIKE 'rencana#%'",
      )
      .bind(c.orderId)
      .first<{ body: string }>();
    expect(JSON.parse(saved!.body).percobaan).toBe(1);
    expect(await failures(c.orderId, "f-l3-gagal")).toEqual([
      expect.objectContaining({ error: "order_limit", belumTerkirim: 1 }),
    ]);
  });
  it("a refused order (no order scope in live mode) waits for the founder, unlike the daily cap (Fable, PR #268 2a)", async () => {
    const c = await toBook();
    const { models: m, seen } = fakeClients(c.orderId, (langkah) => {
      if (langkah === "rencana") throw new SpendCapError("order_refused");
      return null;
    });
    const r = await steps(c, m);
    expect(r.end).toEqual({ kind: "failed", code: "order_refused" });
    expect(seen).toHaveLength(1);
  });

  it("the daily-cap wait is bounded: three waits, then the founder, with two records each", async () => {
    const c = await toBook();
    const { models: m, seen } = fakeClients(c.orderId, (langkah) => {
      if (langkah === "rencana") throw new SpendCapError("limit_reached");
      return null;
    });
    const r = await steps(c, m);
    expect(r.end).toEqual({ kind: "failed", code: "daily_limit" });
    expect(r.did).toEqual(Array(MAX_SPEND_WAITS).fill("f-l1-rencana-wait"));
    expect(seen).toHaveLength(MAX_SPEND_WAITS);
    // More runs write nothing more.
    await steps(c, m);
    await steps(c, m);
    const n = await d1.db
      .prepare(
        "SELECT COUNT(*) AS n FROM clinic_records WHERE order_id = ?1 AND kind IN ('f-l1-try', 'f-l1-gagal')",
      )
      .bind(c.orderId)
      .first<{ n: number }>();
    expect(n?.n).toBe(2 * MAX_SPEND_WAITS);
  });

  it("the review card never carries a raw answer (`mentah`), only the try's step, reason, flags, model, time and cost", async () => {
    const c = await toBook();
    const SECRET = "JAWABAN-MENTAH-YANG-TIDAK-BOLEH-TAMPIL";
    let once = 1;
    const { models: m } = fakeClients(c.orderId, (langkah) =>
      langkah === "rencana" && once-- > 0
        ? {
            text: `{"bagian": [ ${SECRET}`,
            costUsd: 0.05,
            cut: true,
            meta: {
              model: ANALYST_MODEL,
              inputTokens: 100,
              outputTokens: 3_000,
              stop: "max_tokens",
            },
          }
        : null,
    );
    const r = await steps(c, m);
    expect(r.end).toEqual({ kind: "report_done" });
    // The raw answer is kept in its record ...
    const gagal = await failures(c.orderId, "f-l1-gagal");
    expect(String(gagal[0].mentah)).toContain(SECRET);
    // ... and appears nowhere the card reads.
    await queueForFounder(d1.db, {
      orderId: c.orderId,
      reason: "report_done",
      now: clock,
    });
    const shown = await card(c.number);
    expect(shown.card.checks).not.toBeNull();
    const text = JSON.stringify(shown);
    expect(text).toContain("terpotong pada batas keluaran");
    expect(text).not.toContain(SECRET);
    expect(text).not.toContain("mentah");
  });
});
