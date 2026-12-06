// @vitest-environment node
/**
 * Spec 032 R-12, AC-06 (PR E2): the free replay of a `fakta` report half.
 * The saved order's raw data (`.clinic-fixtures/<id>/`, never in Git) is put
 * into a fresh local database as a `fakta` test order, and the same
 * functions the engine runs take it from the frozen case to the report:
 * `faktaCaseStep` (freeze, budget gate, name forms, fact book), then
 * `faktaReportStep` (L1 as plan, four parts and synthesis (PR E3), L3, L5,
 * R-08 `periksa`). Every model answer comes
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
 * `tanda-mutlak.md` (the absolute-word flags on the sample sheet, AC-06),
 * `lembar.md` (the sheet code assembled from the L1 JSON) and `kunci.json`
 * (the fact dictionary the investigator gets). PR E5c: `rekaman/<id>/`, the
 * replay order's records in the shape `export.sh` writes, for the AC-07
 * tools (`npm run clinic:ac07-sample`, `clinic:ac07-measure`, with `--dir`).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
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
import type { FrozenCase } from "../../src/lib/clinic-report/fakta-case";
import {
  parseBagian,
  parseSintesis,
  type HasilLembar,
} from "../../src/lib/clinic-report/fakta-lembar";
import { naskahInput } from "../../src/lib/clinic-report/fakta-naskah";
import {
  faktaBook,
  faktaReportStep,
  type FaktaSavedReport,
} from "../../src/lib/clinic-report/fakta-report";
import { periksa, uraiMasalah } from "../../src/lib/clinic-report/periksa";
import {
  proofPrint,
  type ProofPrinter,
} from "../../src/lib/clinic-report/proof-pdf";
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
import { getOrder, reportForLink } from "../../src/lib/orders/store";
import {
  CONTOH,
  faktaOrderToBook,
  sampleModels,
  samples,
  type Sample,
} from "./fakta-order";
import { FIXTURES } from "./load";

const ORIGIN = "https://v2.nuave.test";

const wanted = process.env.CLINIC_REPLAY_ORDER ?? "NV-P93ZQN";
const sample = samples().find((s) => s.id === wanted || s.nomor === wanted);
const run =
  process.env.CLINIC_REPLAY === "1" &&
  !!sample &&
  existsSync(join(FIXTURES, sample.id));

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
    // 1-2. The saved order as a fakta test order, to its fact book, then
    // the same report steps the engine runs, with sample answers only.
    const { models, classify, calls, sizes, prompts } = sampleModels(s);
    const order0 = await faktaOrderToBook(s, classify);
    const { d1, db, orderId, intake, now, tick, steps, providerCalls } = order0;
    let end = "";
    for (let i = 0; i < 40; i++) {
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
    expect(
      report,
      `the report record is saved, held or not (${steps.join(" → ")} → ${end})`,
    ).toBeTruthy();
    expect(
      await queueForFounder(db, {
        orderId,
        reason: end === "report_done" ? "report_done" : "report_held",
        now: order0.clockNow(),
      }),
    ).toBe(true);

    // AC-06: the absolute-word flags on the sample sheet, one by one.
    const frozen = (await getRecord<FrozenCase>(db, orderId, "case-frozen"))!;
    const book = (await faktaBook(db, orderId, frozen))!;
    writeFileSync(
      join(out, "kunci.json"),
      JSON.stringify(compactFacts(book), null, 1),
    );
    // The sample sheet is now the investigator's JSON (PR E3): every
    // sentence it wrote, checked one by one.
    const sentencesOf = (file: string): string[] => {
      const text = readFileSync(join(s.dir, file), "utf8");
      if (file.includes("sintesis")) {
        const v = parseSintesis(text);
        return [...v.cerita, ...v.jawaban_keputusan].map((k) => k.teks);
      }
      const v = parseBagian(text);
      return [
        ...v.temuan.flatMap((t) => [
          t.judul,
          ...[...t.lihat, ...t.penilaian, ...t.arti].map((k) => k.teks),
        ]),
        ...v.saran.flatMap((x) => [
          x.sasaran,
          x.keadaan_sekarang.teks,
          x.perubahan,
        ]),
      ];
    };
    const sampleSentences = [1, 2, 3, 4]
      .map((n) => `l1-bagian-${n}.json`)
      .concat("l1-sintesis.json")
      .flatMap(sentencesOf);
    const sheetProblems = sampleSentences.flatMap(
      (text) => periksa({ tahap: "L1", text, book }).problems,
    );
    const sheetCheck = { problems: sheetProblems };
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
    const assembled = (await getRecord<{ text: string; hasil: HasilLembar }>(
      db,
      orderId,
      "f-l1-sheet",
    ))!;
    writeFileSync(join(out, "lembar.md"), assembled.text);
    // PR E4: what the writer (L3) and the reader (L5) were sent.
    for (const [langkah, file] of [
      ["naskah", "masukan-l3.md"],
      ["pembaca", "masukan-l5.md"],
    ] as const)
      if (prompts[langkah]) writeFileSync(join(out, file), prompts[langkah]);
    writeFileSync(
      join(out, "lembar-penulis.md"),
      naskahInput(assembled.hasil, book).text,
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
          now: order0.clockNow(),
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
          now: order0.clockNow(),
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
        now: order0.clockNow(),
      });
      expect(JSON.parse(opened!.report_json).markdown).toBe(report.markdown);
    }

    const l1 = report.periksa.lembar;
    const summary = [
      `# Putar ulang fakta ${s.nomor} (${s.id})`,
      "",
      `- Langkah: ${steps.join(" → ")} → ${end}`,
      `- Jawaban contoh dipakai: ${calls.join(", ")}`,
      `- Panggilan penyedia data atau model: ${providerCalls.length}`,
      `- R-08: ${report.periksa.passed ? "lulus" : `ditahan, ${report.periksa.problems.length} masalah`}`,
      `- Kalimat lembar dibuang: ${report.periksa.dropped.length}; suntingan pembaca dibatalkan: ${report.periksa.undone.length}`,
      `- L1: ${l1?.panggilan.length ?? 0} panggilan; ${l1?.dikembalikan ?? 0} butir dikembalikan sekali; rujukan dikenal pada jawaban pertama ${l1?.rujukan.dikenal ?? 0} dari ${l1?.rujukan.total ?? 0}`,
      ...(l1?.saran ?? []).map(
        (x) =>
          `  - Saran ${x.nomor} [${x.status}${x.prioritas ? `, prioritas ${x.prioritas}` : ""}] ${x.sasaran}: ${x.keadaan.kutipan
            .map((k) => `${k.id} "${k.teks}"`)
            .concat(
              x.keadaan.cari.map(
                (c) =>
                  `cari "${c.frasa}" di ${c.tempat}: ${c.ditemukan.length ? `ditemukan ${c.ditemukan.map((f) => f.id).join(", ")}` : "tidak ditemukan"}`,
              ),
            )
            .join("; ")}`,
      ),
      "",
      "| Panggilan L1 | Masuk (karakter) | Keluar (karakter) |",
      "|---|---:|---:|",
      ...(l1?.panggilan ?? []).map(
        (c) => `| ${c.langkah} | ${c.masuk} | ${c.keluar} |`,
      ),
      `- PDF: ${card.pdf ? `${card.pdf.pages} halaman, ${card.pdf.ok ? "terbuka dengan Lampiran A dan B" : card.pdf.problems.join("; ")}` : "tidak diperiksa (laporan ditahan)"}`,
      `- Email tiruan: ${sent.length}`,
      "",
      ...report.periksa.problems.map(
        (p) => `  - ${uraiMasalah(p)} [${p.where ?? ""}]`,
      ),
    ].join("\n");
    writeFileSync(join(out, "ringkasan.md"), `${summary}\n`);
    console.info(`${summary}\n\nKeluaran: ${out}`);

    // PR E5c: the replay order's records in the shape `export.sh` writes,
    // so the AC-07 tools can be tried on them (`--dir`):
    //   npm run clinic:ac07-sample -- <id> --seed <n> --dir <out>/rekaman/<id>
    const records = join(out, "rekaman", orderId);
    mkdirSync(records, { recursive: true });
    const { results: all } = await db
      .prepare(
        `SELECT kind, item, body, cost_usd, ms, created_at FROM clinic_records
         WHERE order_id = ?1 ORDER BY created_at, rowid`,
      )
      .bind(orderId)
      .all<{ kind: string }>();
    for (const kind of new Set(all.map((r) => r.kind)))
      writeFileSync(
        join(records, `${kind}.json`),
        JSON.stringify([{ results: all.filter((r) => r.kind === kind) }]),
      );
    console.info(`Rekaman pesanan putar ulang: ${records}`);
    d1.close();

    expect(providerCalls).toEqual([]);
    expect(sizes.length).toBe(
      (l1?.panggilan.length ?? 0) +
        (report.periksa.panggilanModel?.length ?? 0),
    );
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
