// @vitest-environment node
/**
 * PR 7b of the gold recipe port: the free drill of Kirim. An exported
 * order in `.clinic-fixtures/` (never in Git; only read), a fresh local
 * D1, the real routes, a local Chromium in the place of Browser Run and a
 * mailbox in the place of the email service. Nothing calls a model, no
 * provider is asked, and nothing is paid.
 *
 * Nirmala 70bd8f53: the saved answers of 8 December are fed step by step
 * to the engine's step until the report waits for review. Then, through
 * the REAL review route, as the founder's card does it:
 *
 * 1. the card is opened (the version is frozen); it carries no field of
 *    the fact checker's flags, and Kirim is refused;
 * 2. both PDFs are printed by a local Chromium and checked;
 * 3. the verdict "layak kirim" is given; only now does the card carry the
 *    flags, as the list "perlu dilihat";
 * 4. Kirim releases that version and sends ONE email to the mailbox;
 * 5. from the emailed link the report and the appendix open through the
 *    REAL report route, and both PDFs download through the real PDF route;
 * 6. a second Kirim does nothing.
 *
 * Outputs (CLINIC_REPLAY_OUT, else `<fixtures>/<id>/emas-kirim/`): the card
 * before and after the verdict and after Kirim (JSON), both proof PDFs,
 * the email (text, HTML, a picture), both released pages (HTML, a picture
 * of each) and both downloaded PDFs.
 *
 *   CLINIC_REPLAY=1 CHROMIUM_PATH=/usr/bin/google-chrome npx vitest run \
 *     --config vitest.live-provider.config.ts scripts/clinic-replay/emas-kirim.spec.ts
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";

import type { MailMessage } from "../../src/lib/orders/mail";

const mocks = vi.hoisted(() => ({
  getCloudflareContext: vi.fn(),
  surat: [] as MailMessage[],
}));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: mocks.getCloudflareContext,
}));
// The email service: a mailbox that accepts and keeps every message. The
// real Resend sender is never built.
vi.mock("../../src/lib/orders/mail", async (original) => {
  const asli = await original<typeof import("../../src/lib/orders/mail")>();
  const kotak = async (message: MailMessage) => {
    mocks.surat.push(message);
    return { accepted: true, messageId: `drill-${mocks.surat.length}` };
  };
  return {
    ...asli,
    fakeMailSender: () => kotak,
    resendMailSender: () => kotak,
  };
});
vi.mock("../../src/app/r/clinic-report.module.css", () => ({
  default: new Proxy({}, { get: (_t, key) => String(key) }),
}));

import { POST as reviewPOST } from "../../src/app/api/clinic-orders/review/route";
import { POST as pdfPOST } from "../../src/app/api/report/pdf/route";
import { POST as reportPOST } from "../../src/app/api/report/route";
import type { KartuEmas } from "../../src/lib/clinic-report/emas/kartu";
import { JENIS_EMAS } from "../../src/lib/clinic-report/emas/percobaan";
import { inspectPdf } from "../../src/lib/clinic-report/proof-pdf";
import { queueForFounder } from "../../src/lib/clinic-report/release";
import { sha256Hex } from "../../src/lib/orders/link-secret";
import {
  JAWABAN_8_DES,
  NIRMALA,
  NOMOR_REPLAY,
  jalankan8Des,
  pesananEkspor,
} from "./emas-ekspor";
import { bukaChromium, browserRunLokal, halamanDokumen } from "./emas-halaman";
import { FIXTURES } from "./load";

const run = process.env.CLINIC_REPLAY === "1" ? describe : describe.skip;

const ASAL = "https://v2.nuave.test";
const KODE_UJI = "drill-pass-code-of-at-least-24-chars";

function outDir(id: string): string {
  const dir = process.env.CLINIC_REPLAY_OUT
    ? resolve(process.env.CLINIC_REPLAY_OUT)
    : join(FIXTURES, id, "emas-kirim");
  mkdirSync(dir, { recursive: true });
  return dir;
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

type Kartu = {
  result: string;
  card: {
    state: string;
    canSend: boolean;
    released: boolean;
    emas: (KartuEmas & { kirim: { bisa: boolean; kurang: string[] } }) | null;
  };
};

run("PR 7b: the free drill of Kirim on an exported order", () => {
  afterAll(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  const dirN = join(FIXTURES, NIRMALA);
  describe.runIf(
    existsSync(join(dirN, "resep-emas", "jawaban", JAWABAN_8_DES)),
  )("Nirmala, the answers of 8 December", () => {
    it("the card, the verdict, both Chromium PDFs, Kirim, the mock email, and both documents from the emailed link", async () => {
      const out = outDir(NIRMALA);
      const p = await pesananEkspor(dirN, NIRMALA);
      const browser = await bukaChromium();
      try {
        const db = p.d1.db;
        // The saved answers, step by step, to the finished report.
        const { akhir, jam } = await jalankan8Des(p, dirN, NIRMALA);
        expect(akhir.kind).toBe("report_done");
        expect(
          await queueForFounder(db, {
            orderId: NIRMALA,
            reason: "report_done",
            now: jam,
          }),
        ).toBe(true);
        // The order's row carries the clinic's name, as the test entry
        // stores it (the shared helper writes a placeholder).
        await db
          .prepare("UPDATE orders SET business_name = ?2 WHERE id = ?1")
          .bind(NIRMALA, p.intake.name)
          .run();

        // The site around the routes: this database, a local Chromium as
        // Browser Run, live mode, and no network.
        const peramban = browserRunLokal(browser, reportPOST);
        const boleh = { limit: async () => ({ success: true }) };
        mocks.getCloudflareContext.mockImplementation(() => ({
          env: {
            SPEND_DB: db,
            REVIEW_CALLER_RATE_LIMITER: boleh,
            REPORT_DATA_CALLER_RATE_LIMITER: boleh,
            REPORT_PDF_CALLER_RATE_LIMITER: boleh,
            BROWSER: peramban,
          },
        }));
        vi.stubGlobal(
          "fetch",
          vi.fn(async () => {
            throw new Error("no network in this drill");
          }),
        );
        vi.stubEnv("NUAVE_NEW_AUDIT_ENABLED", "true");
        vi.stubEnv("NUAVE_AUDIT_MODE", "live");
        vi.stubEnv("NUAVE_ENVIRONMENT", "production");
        vi.stubEnv("NUAVE_SITE_URL", ASAL);
        vi.stubEnv("NUAVE_TEST_PASS_CODE", KODE_UJI);
        vi.stubEnv("RESEND_API_KEY", "offline-drill-key");
        vi.stubEnv("NUAVE_MAIL_FROM", "Nuave <laporan@nuave.test>");
        vi.stubEnv("NUAVE_FOUNDER_REPORT_COPY", "");
        const tinjau = async (
          action: string,
          extra: Record<string, unknown> = {},
        ) => {
          const r = await post(reviewPOST, "/api/clinic-orders/review", {
            test_pass_code: KODE_UJI,
            order_number: NOMOR_REPLAY,
            action,
            ...extra,
          });
          expect(r.status, `${action} dijawab ${r.status}`).toBe(200);
          return (await r.json()) as Kartu;
        };
        const simpan = (nama: string, isi: unknown) =>
          writeFileSync(join(out, nama), JSON.stringify(isi, null, 1));

        // 1. The card, opened: the version is frozen, no flag is on the
        // wire, and Kirim is closed.
        const dibuka = await tinjau("view");
        simpan("kartu-1-sebelum-putusan.json", dibuka.card);
        const versi = dibuka.card.emas!.baca!.versi!;
        expect(versi).toMatch(/^[0-9a-f]{64}$/);
        expect(dibuka.card.emas!.baca!.status).toBe("Siap dibaca");
        expect(dibuka.card.emas!.putusan).toBeNull();
        expect("perluDilihat" in dibuka.card.emas!).toBe(false);
        const teksSebelum = JSON.stringify(dibuka);
        for (const kunci of [
          '"tanda"',
          '"takTercek"',
          '"ketiadaanTakTercek"',
          '"ringkas"',
          '"dipotong"',
        ])
          expect(teksSebelum).not.toContain(kunci);
        expect(dibuka.card.canSend).toBe(false);
        expect(dibuka.card.emas!.kirim).toEqual({
          bisa: false,
          kurang: [
            "PDF laporan versi ini belum dicetak.",
            "PDF lampiran versi ini belum dicetak.",
            "Putusan Anda untuk versi ini belum ada.",
          ],
        });
        expect((await tinjau("kirim", { version: versi })).result).toBe(
          "kirim_belum",
        );
        expect(mocks.surat).toEqual([]);

        // 2. Both PDFs, printed by a local Chromium and checked.
        const bukti = await tinjau("bukti", { version: versi });
        expect(bukti.result).toBe("bukti_lolos");
        expect(peramban.cetakan.map((c) => c.jalur)).toEqual([
          "/r/print/laporan",
          "/r/print/lampiran",
        ]);
        writeFileSync(join(out, "bukti-laporan.pdf"), peramban.cetakan[0].pdf!);
        writeFileSync(
          join(out, "bukti-lampiran.pdf"),
          peramban.cetakan[1].pdf!,
        );
        const halamanBukti = bukti.card.emas!.baca!.pdf;
        expect(halamanBukti).toMatchObject({
          laporan: { ok: true, problems: [] },
          lampiran: { ok: true, problems: [] },
        });
        // Still no verdict: Kirim stays closed, and still no flag.
        expect(bukti.card.emas!.kirim.kurang).toEqual([
          "Putusan Anda untuk versi ini belum ada.",
        ]);
        expect("perluDilihat" in bukti.card.emas!).toBe(false);
        expect((await tinjau("kirim", { version: versi })).result).toBe(
          "kirim_belum",
        );

        // 3. The verdict. Only now the flags, as "perlu dilihat".
        const diputus = await tinjau("putusan", {
          version: versi,
          putusan: "layak",
          catatan: "Gladi gratis: laporan dan lampiran sudah dibaca.",
        });
        expect(diputus.result).toBe("putusan_dicatat");
        simpan("kartu-2-sesudah-putusan.json", diputus.card);
        const daftar = diputus.card.emas!.perluDilihat!;
        simpan("perlu-dilihat.json", daftar);
        const cek = JSON.parse(
          p.d1.query<{ body: string }>(
            "SELECT body FROM clinic_records WHERE order_id = ? AND kind = ? AND item = ''",
            NIRMALA,
            JENIS_EMAS.cek,
          )[0].body,
        ) as { dipotong: boolean; cek: { tanda: unknown[] } };
        expect(daftar.dipotong).toBe(cek.dipotong);
        expect(daftar.jumlah.tanda).toBe(cek.cek.tanda.length);
        expect(daftar.tampil).toBe(cek.cek.tanda.length);
        expect(daftar.jumlah.tanda).toBeGreaterThan(0);
        expect(diputus.card.emas!.kirim).toEqual({ bisa: true, kurang: [] });
        expect(diputus.card.canSend).toBe(true);
        expect(mocks.surat).toEqual([]);

        // 4. Kirim: that version, one email.
        const terkirim = await tinjau("kirim", { version: versi });
        expect(terkirim.result).toBe("sent");
        simpan("kartu-3-terkirim.json", terkirim.card);
        expect(terkirim.card.state).toBe("delivered");
        expect(mocks.surat).toHaveLength(1);
        const surat = mocks.surat[0];
        writeFileSync(join(out, "email.txt"), surat.text);
        writeFileSync(join(out, "email.html"), surat.html);
        simpan("email.json", {
          to: surat.to,
          subject: surat.subject,
          idempotencyKey: surat.idempotencyKey,
        });
        const laporanLink = /Buka laporan di sini: (\S+)/.exec(surat.text)![1];
        const lampiranLink = /jawaban AI: (\S+)/.exec(surat.text)![1];
        const rahasia = laporanLink.split("#")[1];
        expect(laporanLink).toBe(`${ASAL}/r#${rahasia}`);
        expect(lampiranLink).toBe(`${ASAL}/r/lampiran#${rahasia}`);
        const order = p.d1.query<{
          state: string;
          release_version: string;
          link_hash: string;
          release_link_pending: string | null;
          report_json: string;
        }>(
          "SELECT state, release_version, link_hash, release_link_pending, report_json FROM orders WHERE id = ?",
          NIRMALA,
        )[0];
        expect(order).toMatchObject({
          state: "delivered",
          release_version: versi,
          link_hash: await sha256Hex(rahasia),
          release_link_pending: null,
        });
        expect(JSON.parse(order.report_json)).toMatchObject({
          kind: "clinic-v2",
          version: versi,
        });
        expect(order.report_json).not.toContain(
          "Lampiran. Pertanyaan dan jawaban",
        );

        // 5. From the emailed link: both documents through the real report
        // route, drawn by the pages' own components; both PDFs through
        // the real PDF route.
        const buka = async (doc?: "lampiran") => {
          const r = await post(reportPOST, "/api/report", {
            secret: rahasia,
            ...(doc ? { doc } : {}),
          });
          expect(r.status).toBe(200);
          return (
            (await r.json()) as {
              report: { kind: string; version: string; markdown: string };
            }
          ).report;
        };
        const rilis = {
          laporan: await buka(),
          lampiran: await buka("lampiran"),
        };
        expect(rilis.laporan).toMatchObject({
          kind: "clinic-v2",
          version: versi,
        });
        expect(rilis.lampiran).toMatchObject({
          kind: "clinic-v2-lampiran",
          version: versi,
        });
        const html = {
          laporan: halamanDokumen(rilis.laporan)!,
          lampiran: halamanDokumen(rilis.lampiran)!,
        };
        writeFileSync(join(out, "rilis-laporan.html"), html.laporan);
        writeFileSync(join(out, "rilis-lampiran.html"), html.lampiran);
        expect(html.laporan).toContain("<aside data-front-box");
        expect(html.laporan).not.toContain("Lampiran. Pertanyaan dan jawaban");
        expect(html.lampiran.match(/<h5 data-question/g)).toHaveLength(180);
        // What the clinic reads is what the founder judged: the frozen
        // version's own two texts.
        const beku = (kind: string) =>
          JSON.parse(
            p.d1.query<{ body: string }>(
              "SELECT body FROM clinic_records WHERE order_id = ? AND kind = ? AND item = ?",
              NIRMALA,
              kind,
              versi,
            )[0].body,
          ) as { markdown?: string; teks?: string };
        expect(rilis.laporan.markdown === beku("e-versi").markdown).toBe(true);
        expect(rilis.lampiran.markdown === beku("e-versi-lampiran").teks).toBe(
          true,
        );
        const unduhan: Record<string, ReturnType<typeof inspectPdf>> = {};
        for (const doc of ["laporan", "lampiran"] as const) {
          const r = await post(pdfPOST, "/api/report/pdf", {
            secret: rahasia,
            ...(doc === "lampiran" ? { doc } : {}),
          });
          expect(r.status, `PDF ${doc} dijawab ${r.status}`).toBe(200);
          expect(r.headers.get("Content-Type")).toBe("application/pdf");
          const bytes = new Uint8Array(await r.arrayBuffer());
          writeFileSync(join(out, `unduhan-${doc}.pdf`), bytes);
          unduhan[doc] = inspectPdf(bytes);
          expect(unduhan[doc].opens).toBe(true);
        }
        // The same pages as the proofs the gate saw.
        expect(unduhan.laporan.pages).toBe(halamanBukti.laporan!.pages);
        expect(unduhan.lampiran.pages).toBe(halamanBukti.lampiran!.pages);
        // Another secret opens nothing.
        expect(
          (await post(reportPOST, "/api/report", { secret: "x".repeat(43) }))
            .status,
        ).toBe(404);

        // 6. A second Kirim does nothing new.
        expect((await tinjau("kirim", { version: versi })).result).toBe(
          "not_waiting",
        );
        expect(mocks.surat).toHaveLength(1);

        // For the founder: the email and the two released pages, as drawn.
        const gambar = async (isi: string, nama: string, lebar = 700) => {
          const page = await browser.newPage({
            viewport: { width: lebar, height: 1100 },
          });
          // No request leaves this machine (the email's logo is the site's).
          await page.route("**/*", (route) => route.abort());
          await page.setContent(isi, { waitUntil: "load" });
          await page.screenshot({ path: join(out, nama) });
          await page.close();
        };
        await gambar(surat.html, "email.png", 560);
        await gambar(html.laporan, "rilis-laporan.png", 900);
        await gambar(html.lampiran, "rilis-lampiran.png", 900);
        console.log(
          `Nirmala, PR 7b: versi ${versi.slice(0, 12)}; bukti PDF laporan ${halamanBukti.laporan!.pages} halaman, lampiran ${halamanBukti.lampiran!.pages} halaman; perlu dilihat ${daftar.jumlah.tanda} tanda${daftar.dipotong ? " (terpotong)" : ""}; 1 email ke ${surat.to} ("${surat.subject}"); laporan dan lampiran terbuka dari tautan di email; unduhan PDF ${unduhan.laporan.pages} dan ${unduhan.lampiran.pages} halaman`,
        );
      } finally {
        await browser.close();
        mocks.getCloudflareContext.mockReset();
        p.tutup();
      }
    }, 900_000);
  });
});
