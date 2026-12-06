// @vitest-environment node
/**
 * Spec 032 R-12, AC-06 (PR E2): the free replay of a `fakta` report half.
 * The saved order's raw data (`.clinic-fixtures/<id>/`, never in Git) is put
 * into a fresh local database as a `fakta` test order, and the same
 * functions the engine runs take it from the frozen case to the report:
 * `faktaCaseStep` (freeze, budget gate, name forms, fact book), then
 * `faktaReportStep` (L1, L3, L5, R-08 `periksa`). Every model answer comes
 * from the sample answers stored with the tests (`contoh/<order>/`); no data
 * provider and no model is called. Then the PDF of the version is printed by
 * a real Chromium and opened (`proofPrint`), Kirim releases it, and the mock
 * email goes out. Run it with:
 *
 *   npm run clinic:replay -- <order id or number> [--out <folder>]
 *
 * Outputs (in the folder): `laporan.html` (the report page the recipient
 * opens, the same component), `laporan.pdf`, `email.txt` and `email.json`
 * (the mock email), `kartu.json` (the review card), `r08.json`,
 * `tanda-mutlak.md` (the absolute-word flags on the sample sheet, AC-06) and
 * `kunci.json` (the fact dictionary the investigator gets).
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../src/app/r/clinic-report.module.css", () => ({
  default: new Proxy({}, { get: (_t, key) => String(key) }),
}));

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ClinicReport, {
  type ClinicReportJson,
} from "../../src/app/r/ClinicReport";
import { compactFacts } from "../../src/lib/clinic-report/fact-book";
import {
  faktaCaseStep,
  RAW_DATA_KINDS,
  type FrozenCase,
} from "../../src/lib/clinic-report/fakta-case";
import {
  faktaBook,
  faktaReportStep,
  type FaktaModels,
  type FaktaSavedReport,
} from "../../src/lib/clinic-report/fakta-report";
import { parseClinicIntake } from "../../src/lib/clinic-report/intake";
import type { NameFormClassifier } from "../../src/lib/clinic-report/name-forms";
import { periksa, uraiMasalah } from "../../src/lib/clinic-report/periksa";
import {
  proofPrint,
  type ProofPrinter,
} from "../../src/lib/clinic-report/proof-pdf";
import type { ClinicProviders } from "../../src/lib/clinic-report/providers";
import { getRecord } from "../../src/lib/clinic-report/records";
import {
  queueForFounder,
  releaseVersion,
  reviewCard,
} from "../../src/lib/clinic-report/release";
import { sha256Hex } from "../../src/lib/orders/link-secret";
import type { MailMessage } from "../../src/lib/orders/mail";
import {
  CLINIC_PDF_FOOTER,
  clinicProofPdfRequest,
} from "../../src/lib/orders/report-pdf";
import { sendReleasedClinicReport } from "../../src/lib/orders/runner";
import {
  approveOrder,
  createOrder,
  getOrder,
  reportForLink,
} from "../../src/lib/orders/store";
import { openFileD1 } from "../../src/lib/spending/sqlite-d1.test-helper";
import { FIXTURES } from "./load";

const CONTOH = resolve(process.cwd(), "scripts/clinic-replay/contoh");
const ORIGIN = "https://v2.nuave.test";

/** A sample folder: `pesanan.json` names the order it answers for. */
type Sample = { dir: string; id: string; nomor: string };

function samples(): Sample[] {
  if (!existsSync(CONTOH)) return [];
  return readdirSync(CONTOH)
    .map((name) => join(CONTOH, name))
    .filter((dir) => existsSync(join(dir, "pesanan.json")))
    .map((dir) => ({
      dir,
      ...(JSON.parse(readFileSync(join(dir, "pesanan.json"), "utf8")) as {
        id: string;
        nomor: string;
      }),
    }));
}

const wanted = process.env.CLINIC_REPLAY_ORDER ?? "NV-P93ZQN";
const sample = samples().find((s) => s.id === wanted || s.nomor === wanted);
const run =
  process.env.CLINIC_REPLAY === "1" &&
  !!sample &&
  existsSync(join(FIXTURES, sample.id));

type Row = {
  item: string;
  body: string;
  cost_usd: number;
  ms: number;
  created_at: string;
};
function rows(id: string, kind: string): Row[] {
  const file = join(FIXTURES, id, `${kind}.json`);
  return existsSync(file)
    ? (JSON.parse(readFileSync(file, "utf8"))[0].results as Row[])
    : [];
}

/** The sample answers of one order, as the three model steps and the name
 * form classifier. Each call is counted. */
function sampleModels(s: Sample) {
  const calls: string[] = [];
  const read = (name: string) => readFileSync(join(s.dir, name), "utf8");
  const models: FaktaModels = {
    lembar: async () => {
      calls.push("L1 lembar.md");
      return { text: read("lembar.md"), costUsd: 0 };
    },
    naskah: async () => {
      calls.push("L3 naskah.md");
      return { text: read("naskah.md"), costUsd: 0 };
    },
    pembaca: async () => {
      calls.push("L5 pembaca.json");
      return {
        pairs: JSON.parse(read("pembaca.json")) as Array<{
          lama: string;
          baru: string;
        }>,
        costUsd: 0,
      };
    },
  };
  const rule = JSON.parse(read("bentuk-nama.json")) as {
    klinik_ini: string;
  };
  const classify: NameFormClassifier = async ({ candidates }) => {
    calls.push("R-03 bentuk-nama.json");
    const re = new RegExp(rule.klinik_ini, "iu");
    return {
      classes: candidates.map((form) => {
        const m = re.exec(form);
        return m
          ? { form, class: "klinik_ini" as const, name: m[0] }
          : { form, class: "bukan_nama" as const, name: form };
      }),
      costUsd: 0,
    };
  };
  return { models, classify, calls };
}

/** Providers that refuse every call: the replay makes none. */
function noProviders(counter: string[]): ClinicProviders {
  return new Proxy({} as ClinicProviders, {
    get(_t, key) {
      return () => {
        counter.push(String(key));
        throw new Error("no provider call in the replay");
      };
    },
  });
}

/** The report page as the recipient's browser draws it: the same
 * component, with its own print styles and the site's tokens. */
function reportPage(report: ClinicReportJson): string {
  const css = [
    readFileSync("src/styles/tokens.css", "utf8"),
    ":root{--border:var(--line-200);--muted:var(--bg-muted);--background:#fff;--muted-foreground:var(--ink-500)}",
    "body{margin:0;background:#fff;color:var(--ink-900);font-family:system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif}",
    "b,strong{font-weight:700}",
    readFileSync("src/app/r/clinic-report.module.css", "utf8"),
  ].join("\n");
  const body = renderToStaticMarkup(
    createElement(ClinicReport, { report, synthetic: false }),
  );
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${report.title.replace(/</g, "&lt;")}</title><style>${css}</style></head><body>${body}</body></html>`;
}

/** The Chromium to print with: `CHROMIUM_PATH`, else a Chromium installed
 * under /opt/pw-browsers (the cloud sessions' preinstalled one, which the
 * Playwright package may not find by its own revision), else Playwright's
 * own. */
function chromiumPath(): string | undefined {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  for (const path of [
    "/opt/pw-browsers/chromium_headless_shell",
    "/opt/pw-browsers/chromium",
  ])
    if (existsSync(path)) return path;
  return undefined;
}

/** Chromium prints the page with the clinic report's own request. */
async function chromiumPrinter(
  pageOf: () => Promise<string>,
): Promise<{ printer: ProofPrinter; close: () => Promise<void> }> {
  const { chromium } = await import("@playwright/test");
  const executablePath = chromiumPath();
  const browser = await chromium.launch(
    executablePath ? { executablePath } : {},
  );
  // The proof print's request: the recipient's, plus bookmarks.
  const request = clinicProofPdfRequest({ url: "about:blank" }).pdfOptions;
  return {
    printer: async () => {
      const page = await browser.newPage();
      await page.setContent(await pageOf(), { waitUntil: "load" });
      await page.waitForSelector('[data-saved-report="ready"]');
      const pdf = await page.pdf({
        format: "A4",
        landscape: request.landscape,
        printBackground: request.printBackground,
        displayHeaderFooter: request.displayHeaderFooter,
        headerTemplate: request.headerTemplate,
        footerTemplate: CLINIC_PDF_FOOTER,
        margin: request.margin,
        tagged: request.tagged,
        outline: request.outline,
      });
      await page.close();
      return new Uint8Array(pdf);
    },
    close: () => browser.close(),
  };
}

function outDir(s: Sample): string {
  const dir = process.env.CLINIC_REPLAY_OUT
    ? resolve(process.env.CLINIC_REPLAY_OUT)
    : join(FIXTURES, s.id, "fakta-replay");
  mkdirSync(dir, { recursive: true });
  return dir;
}

describe.runIf(run)("Spec 032 R-12: npm run clinic:replay", () => {
  it("takes the saved order from its frozen case to the report page, a Chromium PDF and the mock email, with sample answers only", async () => {
    const s = sample!;
    const out = outDir(s);
    const d1 = openFileD1(
      join(tmpdir(), `nuave-fakta-replay-${Date.now()}.sqlite`),
    );
    const db = d1.db;
    let clock = new Date();
    const now = () => clock;
    const tick = () => (clock = new Date(clock.getTime() + 61_000));

    // 1. The saved order as a fakta test order in its report half.
    const saved = JSON.parse(
      readFileSync(join(FIXTURES, s.id, "order.json"), "utf8"),
    )[0].results[0] as { intake_json: string; website: string };
    const intake = {
      ...parseClinicIntake(saved.intake_json)!,
      recipe: "fakta" as const,
    };
    const { orderId } = await createOrder(db, {
      email: "pemilik@nuave.test",
      businessName: intake.name,
      website: saved.website,
      mode: "synthetic",
      environment: "production",
      paymentKind: "test",
      limitUsd: 10,
      dailyLimitUsd: 50,
      now: clock,
    });
    await approveOrder(db, {
      orderId,
      environment: "production",
      mode: "synthetic",
      intakeJson: JSON.stringify(intake),
      businessName: intake.name,
      promptIds: [],
      now: clock,
    });
    for (const kind of [...RAW_DATA_KINDS, "brands"])
      for (const r of rows(s.id, kind))
        await db
          .prepare(
            `INSERT INTO clinic_records (order_id, kind, item, body, cost_usd, ms, created_at)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
          )
          .bind(orderId, kind, r.item, r.body, 0, 0, r.created_at)
          .run();
    await db
      .prepare("UPDATE orders SET state = 'reporting' WHERE id = ?1")
      .bind(orderId)
      .run();

    // 2. The same functions the engine runs, step by step.
    const providerCalls: string[] = [];
    const { models, classify, calls } = sampleModels(s);
    const steps: string[] = [];
    for (let i = 0; i < 20; i++) {
      const r = await faktaCaseStep(
        { db, now, providers: noProviders(providerCalls), classify },
        { orderId, intake },
      );
      tick();
      if (!r) break;
      expect(r.failed, `case step ${r.did}`).toBeUndefined();
      steps.push(r.did);
    }
    let end = "";
    for (let i = 0; i < 20; i++) {
      const r = await faktaReportStep({ db, now, models }, orderId, intake);
      tick();
      if (r.kind === "progress") {
        steps.push(r.did);
        continue;
      }
      end = r.kind === "failed" ? r.code : r.kind;
      break;
    }
    const report = (await getRecord<FaktaSavedReport>(db, orderId, "report"))!;
    expect(report, "the report record is saved, held or not").toBeTruthy();
    expect(
      await queueForFounder(db, {
        orderId,
        reason: end === "report_done" ? "report_done" : "report_held",
        now: clock,
      }),
    ).toBe(true);

    // AC-06: the absolute-word flags on the sample sheet, one by one.
    const frozen = (await getRecord<FrozenCase>(db, orderId, "case-frozen"))!;
    const book = (await faktaBook(db, orderId, frozen))!;
    writeFileSync(
      join(out, "kunci.json"),
      JSON.stringify(compactFacts(book), null, 1),
    );
    const sheet = readFileSync(join(s.dir, "lembar.md"), "utf8");
    const sheetCheck = periksa({ tahap: "L1", text: sheet, book });
    const absolute = sheetCheck.problems.filter((p) => p.kind === "absolute");
    writeFileSync(
      join(out, "tanda-mutlak.md"),
      [
        "# Tanda kata mutlak pada lembar contoh (Spec 032 AC-06)",
        "",
        `${absolute.length} tanda, dari ${sheetCheck.problems.length} masalah lembar contoh.`,
        "",
        ...absolute.map(
          (p, i) => `${i + 1}. ${uraiMasalah(p)}\n   - klausa: ${p.where}`,
        ),
        "",
      ].join("\n"),
    );

    // 3. The review card; the PDF of the version, printed and opened.
    const order = (await getOrder(db, orderId))!;
    const cardOf = () =>
      reviewCard(db, {
        orderNumber: order.order_number!,
        environment: "production",
        mode: "synthetic",
      });
    let card = (await cardOf())!;
    writeFileSync(
      join(out, "r08.json"),
      JSON.stringify(report.periksa, null, 1),
    );
    const page = reportPage({
      kind: "clinic-v1",
      title: report.title,
      markdown: report.markdown,
      overview: report.overview ?? null,
    });
    writeFileSync(join(out, "laporan.html"), page);
    const chromium = await chromiumPrinter(async () => page);
    let pdfBytes: Uint8Array | null = null;
    try {
      const printer: ProofPrinter = async (input) =>
        (pdfBytes = await chromium.printer(input));
      if (card.checks?.passed) {
        const proof = await proofPrint(db, printer, {
          orderId,
          version: card.version!,
          now: clock,
        });
        if (pdfBytes) writeFileSync(join(out, "laporan.pdf"), pdfBytes);
        expect("error" in proof ? proof.error : proof.problems).toEqual([]);
      } else {
        // A held report is printed for reading only; it is never sent.
        pdfBytes = await chromium.printer({ orderId, version: card.version! });
      }
    } finally {
      await chromium.close();
    }
    writeFileSync(join(out, "laporan.pdf"), pdfBytes!);
    card = (await cardOf())!;
    writeFileSync(
      join(out, "kartu.json"),
      JSON.stringify(
        {
          ...card,
          report: card.report && {
            ...card.report,
            markdown: `(${card.report.markdown.length} karakter)`,
          },
        },
        null,
        1,
      ),
    );

    // 4. Kirim, once, and the mock email; the link opens the version.
    const sent: MailMessage[] = [];
    if (card.canSend) {
      expect(
        await releaseVersion(db, {
          orderId,
          version: card.version!,
          now: clock,
        }),
      ).toBe("released");
      expect(
        await sendReleasedClinicReport(
          {
            db,
            sender: async (m) => {
              sent.push(m);
              return { accepted: true, messageId: `replay-${sent.length}` };
            },
            siteOrigin: ORIGIN,
            now,
            sleep: async () => {},
          },
          orderId,
        ),
      ).toBe("delivered");
      const mail = sent[0];
      writeFileSync(join(out, "email.json"), JSON.stringify(mail, null, 1));
      writeFileSync(
        join(out, "email.txt"),
        `Kepada: ${mail.to}\nJudul: ${mail.subject}\n\n${mail.text}\n`,
      );
      const secret = /\/r#([A-Za-z0-9_-]+)/.exec(mail.text)![1];
      const opened = await reportForLink(db, {
        linkHash: await sha256Hex(secret),
        environment: "production",
        now: clock,
      });
      expect(JSON.parse(opened!.report_json).markdown).toBe(report.markdown);
    }

    const summary = [
      `# Putar ulang fakta ${s.nomor} (${s.id})`,
      "",
      `- Langkah: ${steps.join(" → ")} → ${end}`,
      `- Jawaban contoh dipakai: ${calls.join(", ")}`,
      `- Panggilan penyedia data atau model: ${providerCalls.length}`,
      `- R-08: ${report.periksa.passed ? "lulus" : `ditahan, ${report.periksa.problems.length} masalah`}`,
      `- Kalimat lembar dibuang: ${report.periksa.dropped.length}; suntingan pembaca dibatalkan: ${report.periksa.undone.length}`,
      `- PDF: ${card.pdf ? `${card.pdf.pages} halaman, ${card.pdf.ok ? "terbuka dengan Lampiran A dan B" : card.pdf.problems.join("; ")}` : "tidak diperiksa (laporan ditahan)"}`,
      `- Email tiruan: ${sent.length}`,
      "",
      ...report.periksa.problems.map(
        (p) => `  - ${uraiMasalah(p)} [${p.where ?? ""}]`,
      ),
    ].join("\n");
    writeFileSync(join(out, "ringkasan.md"), `${summary}\n`);
    console.info(`${summary}\n\nKeluaran: ${out}`);
    d1.close();

    expect(providerCalls).toEqual([]);
    expect(end).toBe("report_done");
    expect(card.pdf?.ok).toBe(true);
    expect(sent).toHaveLength(1);
  }, 180_000);
});

// `npm run clinic:replay -- <order>` names an order: say so when there is
// no sample or no export for it, instead of passing with nothing run.
describe.runIf(!!process.env.CLINIC_REPLAY_ORDER && !run)(
  "npm run clinic:replay without data",
  () => {
    it("names what is missing", () => {
      throw new Error(
        sample
          ? `Tidak ada ekspor ${sample.id} di ${FIXTURES}.`
          : `Tidak ada jawaban contoh untuk ${wanted} di ${CONTOH}.`,
      );
    });
  },
);
