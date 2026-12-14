// @vitest-environment node
/**
 * PR 7a of the gold recipe port: the free replay of the founder's reading.
 * Exported orders in `.clinic-fixtures/` (never in Git; only read), a fresh
 * local D1, fake clients. Nothing calls a model and nothing is paid.
 *
 * - Nirmala 70bd8f53: the saved answers of 8 December are fed step by step
 *   to the engine's step (`langkahEmas`) until the report waits for
 *   review. The assembled text equals the local runner's at 31c9d99 apart
 *   from the appendix split (and the box's one sentence in the founder's
 *   words of 11 December). Then the version is frozen (`bekukanVersi`),
 *   both documents are drawn by the pages' own components, a real Chromium
 *   prints both with the proof request, and each PDF is opened and checked
 *   (`cetakBukti`): the report has sections 1 to 7 and no appendix, the
 *   appendix lists all 18 questions. The review card shows the status, the
 *   two proofs and the paid steps with their cost from the ledger, and no
 *   field of the fact checker's flags.
 * - Orange 849d94f1: its export has no saved recipe answers and no name
 *   forms, so the order stops before any call; there is no report to read
 *   and nothing is frozen. No page of Orange is drawn here.
 * - The footnote block: the 8 December answers hold no footnote, so the
 *   block is drawn from a SYNTHETIC text, labelled so (`sintetis-…`).
 *
 * Outputs (CLINIC_REPLAY_OUT, else `<fixtures>/<id>/emas-baca/`): both
 * pages as HTML, both PDFs, the card as JSON, and screenshots of the first
 * page, the front box, the mock-up and the synthetic footnote block.
 *
 *   CLINIC_REPLAY=1 CHROMIUM_PATH=/usr/bin/google-chrome npx vitest run \
 *     --config vitest.live-provider.config.ts scripts/clinic-replay/emas-baca.spec.ts
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../src/app/r/clinic-report.module.css", () => ({
  default: new Proxy({}, { get: (_t, key) => String(key) }),
}));

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ClinicReportV2, { ClinicAppendix } from "../../src/app/r/ClinicReportV2";
import {
  buktiPdf,
  cetakBukti,
  type PencetakEmas,
} from "../../src/lib/clinic-report/emas/bukti-pdf";
import type {
  LampiranV2,
  LaporanV2,
} from "../../src/lib/clinic-report/emas/dokumen";
import { denganLabel11Des } from "../../src/lib/clinic-report/emas/jalur.test-helper";
import { langkahEmas } from "../../src/lib/clinic-report/emas/langkah";
import { JENIS_EMAS } from "../../src/lib/clinic-report/emas/percobaan";
import { kutipanGambar } from "../../src/lib/clinic-report/emas/rakit";
import {
  bacaanEmas,
  bekukanVersi,
  dokumenVersi,
} from "../../src/lib/clinic-report/emas/versi";
import { inspectPdf } from "../../src/lib/clinic-report/proof-pdf";
import type { ClinicProviders } from "../../src/lib/clinic-report/providers";
import { OVERVIEW_MARKER } from "../../src/lib/clinic-report/recipe-report";
import {
  queueForFounder,
  reviewCard,
} from "../../src/lib/clinic-report/release";
import { emasPdfRequest } from "../../src/lib/orders/report-pdf";
import { SPEND_UNITS_PER_USD } from "../../src/lib/spending/spend-ledger";
import {
  BUILD_REPLAY,
  JAWABAN_8_DES,
  NIRMALA,
  NOMOR_REPLAY,
  ORANGE,
  jalankan8Des,
  pesananEkspor,
} from "./emas-ekspor";
import { FIXTURES } from "./load";

const run = process.env.CLINIC_REPLAY === "1" ? describe : describe.skip;

function outDir(id: string): string {
  const dir = process.env.CLINIC_REPLAY_OUT
    ? resolve(process.env.CLINIC_REPLAY_OUT)
    : join(FIXTURES, id, "emas-baca");
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** A page as the reader's browser draws it: the pages' own component, with
 * the site's tokens and the report's own styles. */
function halaman(title: string, body: string): string {
  const css = [
    readFileSync("src/styles/tokens.css", "utf8"),
    ":root{--border:var(--line-200);--muted:var(--bg-muted);--background:#fff;--muted-foreground:var(--ink-500)}",
    "*{box-sizing:border-box}h1,h2,h3,h4,h5,p,ul,ol,figure,blockquote{margin:0;padding:0}",
    "body{margin:0;background:#fff;color:var(--ink-900);font-family:system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif}",
    "b,strong{font-weight:700}",
    readFileSync("src/app/r/clinic-report.module.css", "utf8"),
  ].join("\n");
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title.replace(/</g, "&lt;")}</title><style>${css}</style></head><body>${body}</body></html>`;
}

const halamanLaporan = (
  d: Pick<LaporanV2, "title" | "markdown" | "overview">,
) =>
  halaman(
    d.title,
    renderToStaticMarkup(
      createElement(ClinicReportV2, { report: d, synthetic: false }),
    ),
  );

const halamanLampiran = (d: Pick<LampiranV2, "title" | "markdown">) =>
  halaman(
    `Lampiran: ${d.title}`,
    renderToStaticMarkup(
      createElement(ClinicAppendix, { appendix: d, synthetic: false }),
    ),
  );

function chromiumPath(): string | undefined {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  for (const path of [
    "/opt/pw-browsers/chromium_headless_shell",
    "/opt/pw-browsers/chromium",
    "/usr/bin/google-chrome",
  ])
    if (existsSync(path)) return path;
  return undefined;
}

async function bukaChromium() {
  const { chromium } = await import("@playwright/test");
  const executablePath = chromiumPath();
  return chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    // A root user (the cloud sessions) cannot use Chromium's sandbox.
    ...(process.getuid?.() === 0 ? { args: ["--no-sandbox"] } : {}),
  });
}

run("PR 7a: the founder's reading on exported orders", () => {
  const dirN = join(FIXTURES, NIRMALA);
  describe.runIf(
    existsSync(join(dirN, "resep-emas", "jawaban", JAWABAN_8_DES)) &&
      existsSync(join(dirN, "resep-emas", "rakit-31c9d99", "jawaban-8-des")),
  )("Nirmala, the answers of 8 December", () => {
    it("the version, both pages, both Chromium PDFs and the card", async () => {
      const out = outDir(NIRMALA);
      const p = await pesananEkspor(dirN, NIRMALA);
      const browser = await bukaChromium();
      try {
        const db = p.d1.db;
        // 1. The saved answers, step by step, to the finished report.
        const { akhir, panggilan, jam } = await jalankan8Des(p, dirN, NIRMALA);
        expect(akhir.kind).toBe("report_done");
        expect(panggilan).toEqual([0, ...Array(16).fill(1), 0]);
        expect(
          await queueForFounder(db, {
            orderId: NIRMALA,
            reason: "report_done",
            now: jam,
          }),
        ).toBe(true);
        const body = (kind: string) =>
          JSON.parse(
            p.d1.query<{ body: string }>(
              "SELECT body FROM clinic_records WHERE order_id = ? AND kind = ? AND item = ''",
              NIRMALA,
              kind,
            )[0].body,
          );
        // 2. The assembled text equals the local runner's, apart from the
        // appendix split (and the box's sentence of 11 December).
        const acuan = join(
          dirN,
          "resep-emas",
          "rakit-31c9d99",
          "jawaban-8-des",
        );
        const isi = body(JENIS_EMAS.isi).teks as string;
        const lampiran = body(JENIS_EMAS.lampiran).teks as string;
        expect(
          isi ===
            denganLabel11Des(
              readFileSync(join(acuan, "laporan-isi.md"), "utf8"),
            ),
          "isi laporan berbeda dari acuan",
        ).toBe(true);
        expect(
          lampiran === readFileSync(join(acuan, "lampiran.md"), "utf8"),
          "lampiran berbeda dari acuan",
        ).toBe(true);
        expect(
          `${isi}\n\n---\n\n${lampiran}` ===
            denganLabel11Des(readFileSync(join(acuan, "laporan.md"), "utf8")),
          "isi dan lampiran yang disambung berbeda dari laporan.md acuan",
        ).toBe(true);

        // 3. The version, frozen once.
        const beku = await bekukanVersi(db, {
          orderId: NIRMALA,
          intake: p.intake,
          startedAt: p.startedAt,
          now: jam,
        });
        expect(beku.ok ? [] : beku.masalah).toEqual([]);
        if (!beku.ok) throw new Error("versi tidak dibekukan");
        const v = beku.versi;
        expect(v.versi).toMatch(/^[0-9a-f]{64}$/);
        expect(v.status).toBe("SIAP DIBACA");
        expect(v.pertanyaan).toHaveLength(18);
        // The mock-up: the saved pick resolved to its object, and the body
        // is the saved body with the quoted block swapped for the marker.
        expect(v.gambar).toMatchObject({ id: "G-N2-1", pasang: true });
        expect(v.laporan.overview?.query).toBe(
          "harga behel di Nirmala Dental Depok",
        );
        expect(v.laporan.markdown.split(OVERVIEW_MARKER)).toHaveLength(2);
        expect(
          v.laporan.markdown.replace(OVERVIEW_MARKER, () =>
            kutipanGambar(v.laporan.overview!),
          ) === isi,
          "isi versi berbeda dari isi tersimpan di luar gambar tiruan",
        ).toBe(true);
        // A second freeze changes nothing.
        const lagi = await bekukanVersi(db, {
          orderId: NIRMALA,
          intake: p.intake,
          startedAt: p.startedAt,
          now: new Date(jam.getTime() + 60_000),
        });
        expect(lagi).toMatchObject({ ok: true, baru: false });
        expect(lagi.ok && lagi.versi.versi).toBe(v.versi);

        // 4. Both documents, drawn by the pages' own components.
        const dokLaporan = (await dokumenVersi(db, {
          orderId: NIRMALA,
          versi: v.versi,
          dokumen: "laporan",
        })) as LaporanV2;
        const dokLampiran = (await dokumenVersi(db, {
          orderId: NIRMALA,
          versi: v.versi,
          dokumen: "lampiran",
        })) as LampiranV2;
        expect(dokLampiran.markdown === lampiran).toBe(true);
        const html = {
          laporan: halamanLaporan(dokLaporan),
          lampiran: halamanLampiran(dokLampiran),
        };
        writeFileSync(join(out, "laporan.html"), html.laporan);
        writeFileSync(join(out, "lampiran.html"), html.lampiran);
        // The report page: the box, the date line, the mock-up from the
        // object, no appendix, and nothing left of the marker.
        expect(html.laporan).toContain("<aside data-front-box");
        expect(html.laporan).toContain("data-audit-date");
        expect(html.laporan).toContain("Tiruan tampilan Ringkasan AI Google");
        expect(html.laporan).not.toContain("ringkasan-ai-google");
        expect(html.laporan).not.toContain("Lampiran. Pertanyaan dan jawaban");
        expect(html.laporan).not.toContain("↩");
        expect(html.laporan).not.toContain("Footnotes");
        expect(html.lampiran.match(/<h5 data-question/g)).toHaveLength(180);

        // 5. A real Chromium prints both, with the proof print's request
        // (PR 8: the customer's own print settings, no bookmarks); each PDF
        // is opened by a real PDF reader, with its own proof record.
        const pdf: Record<string, Uint8Array> = {};
        const printer: PencetakEmas = async ({ dokumen }) => {
          const page = await browser.newPage();
          await page.setContent(html[dokumen], { waitUntil: "load" });
          await page.waitForSelector('[data-saved-report="ready"]');
          const o = emasPdfRequest({
            url: "about:blank",
            dokumen,
          }).pdfOptions as ReturnType<typeof emasPdfRequest>["pdfOptions"] & {
            tagged?: boolean;
            outline?: boolean;
          };
          const bytes = await page.pdf({
            format: "A4",
            landscape: o.landscape,
            printBackground: o.printBackground,
            displayHeaderFooter: o.displayHeaderFooter,
            headerTemplate: o.headerTemplate,
            footerTemplate: o.footerTemplate,
            margin: o.margin,
            tagged: o.tagged,
            outline: o.outline,
          });
          await page.close();
          return (pdf[dokumen] = new Uint8Array(bytes));
        };
        for (const dokumen of ["laporan", "lampiran"] as const) {
          const hasil = await cetakBukti(db, printer, {
            orderId: NIRMALA,
            versi: v,
            dokumen,
            now: jam,
          });
          writeFileSync(join(out, `${dokumen}.pdf`), pdf[dokumen]);
          expect(hasil.bukti.problems).toEqual([]);
          // No bookmarks are asked for: the content is not checked, and the
          // card says so in a note.
          expect(hasil.bukti.catatan).toEqual([
            "Isi PDF ini tidak diperiksa karena PDF-nya tidak punya daftar isi. Bagian dan pertanyaannya tidak bisa dicocokkan.",
          ]);
          expect((await buktiPdf(db, NIRMALA, v.versi, dokumen))?.ok).toBe(
            true,
          );
        }
        const terbuka = {
          laporan: inspectPdf(pdf.laporan),
          lampiran: inspectPdf(pdf.lampiran),
        };
        // What each page drew is checked on the page itself (step 4): the
        // report holds no appendix, the appendix all 180 questions.
        console.log(
          `Nirmala, PR 7a: versi ${v.versi.slice(0, 12)}; PDF laporan ${terbuka.laporan.pages} halaman (${terbuka.laporan.bytes} bait); PDF lampiran ${terbuka.lampiran.pages} halaman (${terbuka.lampiran.bytes} bait)`,
        );

        // 6. The card: the status, both proofs, the paid steps with their
        // cost from the ledger, and no field of the flags.
        const card = (await reviewCard(db, {
          orderNumber: NOMOR_REPLAY,
          environment: "production",
          mode: "live",
        }))!;
        writeFileSync(join(out, "kartu.json"), JSON.stringify(card, null, 1));
        expect(card.emas?.baca).toMatchObject({
          siap: true,
          status: "Siap dibaca",
          versi: v.versi,
          versiMesin: BUILD_REPLAY,
          pdf: { laporan: { ok: true }, lampiran: { ok: true } },
        });
        expect(card.canSend).toBe(false);
        expect(card.emas?.langkah).toHaveLength(16);
        const ledger = p.d1.query<{ held: number; settled: number }>(
          `SELECT COALESCE(SUM(held_units), 0) AS held,
                  COALESCE(SUM(CASE WHEN status = 'settled' THEN held_units END), 0) AS settled
           FROM provider_spend WHERE kind = 'order_call'`,
        )[0];
        const unit = (usd: number) => Math.round(usd * SPEND_UNITS_PER_USD);
        expect(unit(card.emas!.biaya.ditagihUsd)).toBe(ledger.settled);
        expect(unit(card.emas!.biaya.ditahanUsd)).toBe(
          ledger.held - ledger.settled,
        );
        // Every ledger row here is a recipe step's (the export holds no
        // data-step spend), and the steps' costs add up to the ledger's.
        expect(card.emas!.biaya).toMatchObject({ lainUsd: 0, lainJumlah: 0 });
        expect(
          unit(card.emas!.langkah.reduce((n, l) => n + (l.biayaUsd ?? 0), 0)),
        ).toBe(ledger.held);
        console.log(
          `Nirmala, PR 7a, biaya dari buku pengeluaran: ditagih USD ${card.emas!.biaya.ditagihUsd.toFixed(4)}, ditahan USD ${card.emas!.biaya.ditahanUsd.toFixed(4)}`,
        );
        expect(
          card.emas!.langkah.filter((l) => l.ditagih === true),
        ).toHaveLength(11);
        expect(
          card.emas!.langkah.filter((l) => l.ditagih === false),
        ).toHaveLength(5);
        const cek = body(JENIS_EMAS.cek) as { cek: { tanda: unknown[] } };
        expect(cek.cek.tanda.length).toBeGreaterThan(0);
        const kartuTeks = JSON.stringify(card);
        for (const kunci of [
          '"tanda"',
          '"takTercek"',
          '"ketiadaanTakTercek"',
          '"ringkas"',
          '"cekDipotong"',
          '"dipotong"',
        ])
          expect(kartuTeks).not.toContain(kunci);

        // 7. For the founder: the first page, the front box and the
        // mock-up, as the page draws them.
        const page = await browser.newPage({
          viewport: { width: 900, height: 1200 },
        });
        await page.setContent(html.laporan, { waitUntil: "load" });
        await page.screenshot({ path: join(out, "01-halaman-pertama.png") });
        await page
          .locator("aside[data-front-box]")
          .screenshot({ path: join(out, "02-kotak-depan.png") });
        await page
          .locator("figure")
          .first()
          .screenshot({ path: join(out, "03-gambar-tiruan.png") });
        await page.close();
        const lembar = await browser.newPage({
          viewport: { width: 900, height: 1200 },
        });
        await lembar.setContent(html.lampiran, { waitUntil: "load" });
        await lembar.screenshot({ path: join(out, "04-lampiran.png") });
        await lembar.close();
      } finally {
        await browser.close();
        p.tutup();
      }
    }, 600_000);

    it("SYNTHETIC text: the footnote block, labelled Catatan kaki, with addresses as plain text", async () => {
      // The answers of 8 December hold no footnote. This text is made up
      // for the test (a `.test` address) and is not Nirmala's report.
      const out = outDir(NIRMALA);
      const sintetis = {
        title: "Contoh sintetis untuk catatan kaki",
        markdown: [
          "# Contoh sintetis untuk catatan kaki",
          "",
          "Audit 1 Desember 2026",
          "",
          "## Cara kerja audit ini",
          "",
          "- Teks ini sintetis. Isinya bukan laporan klinik mana pun.",
          "",
          "## 1. Jawaban singkat",
          "",
          "Sebuah artikel berita menulis biaya perawatan mulai Rp7.500.000.[^1] Halaman layanan menulis harga yang sama.[^2]",
          "",
          "[^1]: https://beritadepok.test/artikel/klinik-gigi-depok-dengan-alamat-yang-sangat-panjang-supaya-terlihat-terlipat-di-halaman-dan-di-pdf",
          "[^2]: https://klinikcontoh.test/layanan/pasang-behel",
        ].join("\n"),
        overview: null,
      };
      const html = halamanLaporan(sintetis);
      writeFileSync(join(out, "sintetis-catatan-kaki.html"), html);
      expect(html).toContain("Catatan kaki");
      expect(html).not.toContain("↩");
      expect(html).not.toContain("Footnotes");
      expect(html).not.toContain("<a ");
      const browser = await bukaChromium();
      try {
        const page = await browser.newPage({
          viewport: { width: 700, height: 900 },
        });
        await page.setContent(html, { waitUntil: "load" });
        await page
          .locator("section[data-footnotes]")
          .screenshot({ path: join(out, "sintetis-05-catatan-kaki.png") });
        await page.screenshot({
          path: join(out, "sintetis-06-halaman-dengan-catatan-kaki.png"),
          fullPage: true,
        });
        await page.close();
      } finally {
        await browser.close();
      }
    }, 120_000);
  });

  const dirO = join(FIXTURES, ORANGE);
  describe.runIf(existsSync(join(dirO, "order.json")))("Orange", () => {
    it("the expected stop: no name forms, so no call, no report to read and nothing frozen", async () => {
      const p = await pesananEkspor(dirO, ORANGE);
      try {
        const calls: string[] = [];
        const tolak = async (c: { purpose: string }) => {
          calls.push(c.purpose);
          throw new Error("tidak boleh dipanggil");
        };
        const r = await langkahEmas(
          {
            db: p.d1.db,
            now: () => new Date("2026-12-11T01:00:00.000Z"),
            klien: { analyst: tolak, chat: tolak } as unknown as Pick<
              ClinicProviders,
              "analyst" | "chat"
            >,
            build: BUILD_REPLAY,
          },
          { orderId: ORANGE, intake: p.intake },
        );
        expect(r).toMatchObject({
          kind: "failed",
          code: "emas_tanpa_bentuk_nama",
        });
        expect(calls).toEqual([]);
        expect(await bacaanEmas(p.d1.db, ORANGE)).toEqual({
          kind: "tidak_ada",
        });
        expect(
          await bekukanVersi(p.d1.db, {
            orderId: ORANGE,
            intake: p.intake,
            startedAt: p.startedAt,
            now: new Date("2026-12-11T01:05:00.000Z"),
          }),
        ).toEqual({ ok: false, masalah: ["Belum ada laporan."] });
        const card = (await reviewCard(p.d1.db, {
          orderNumber: NOMOR_REPLAY,
          environment: "production",
          mode: "live",
        }))!;
        expect(card.emas).toMatchObject({ baca: null, laporan: null });
        expect(
          p.d1.query(
            "SELECT kind FROM clinic_records WHERE order_id = ? AND kind LIKE 'e-versi%'",
            ORANGE,
          ),
        ).toEqual([]);
      } finally {
        p.tutup();
      }
    }, 120_000);
  });
});
