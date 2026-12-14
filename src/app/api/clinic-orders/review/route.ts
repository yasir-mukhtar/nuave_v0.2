import { NextResponse } from "next/server";
import { enforceAuditCallerRateLimit } from "@/lib/audit/rate-limit";
import {
  approveBuildFromQueue,
  closeFromQueue,
  EMAS_BUKAN_AKSI,
  recordCardOpened,
  recordDecision,
  releaseVersion,
  resumeFromQueue,
  reviewCard,
  sendToWorkshop,
  type ReviewCard,
  type ReviewDecision,
} from "@/lib/clinic-report/release";
import {
  BATAS_CETAK_BUKTI_SEHARI,
  buktiPdf,
  cetakBukti,
  cetakBuktiHariIni,
  pilihTanpaPdf,
  unduhPdf,
  type PencetakEmas,
} from "@/lib/clinic-report/emas/bukti-pdf";
import {
  DOKUMEN_EMAS,
  dokumenEmas,
  type DokumenEmas,
} from "@/lib/clinic-report/emas/dokumen";
import {
  catatanDari,
  catatPutusan,
  putusanDari,
} from "@/lib/clinic-report/emas/putusan";
import {
  bacaanEmas,
  bekukanVersi,
  dokumenDitahan,
  dokumenVersi,
} from "@/lib/clinic-report/emas/versi";
import { setujuiCalon } from "@/lib/clinic-report/fakta-report";
import { parseClinicIntake } from "@/lib/clinic-report/intake";
import { proofPrint } from "@/lib/clinic-report/proof-pdf";
import { buildIdUntuk } from "@/lib/orders/build-id";
import { getOrder } from "@/lib/orders/store";
import { RECIPE_TEST_DEADLINE_MS } from "@/lib/clinic-report/resume";
import {
  founderReportCopy,
  resendSettings,
  sha256Hex,
  siteOrigin,
  testPassCodeMatches,
} from "@/lib/orders/config";
import {
  orderModeIsExplicit,
  orderRuntime,
  orderUnavailableResponse,
} from "@/lib/orders/http";
import {
  fakeMailSender,
  resendMailSender,
  type MailSender,
} from "@/lib/orders/mail";
import {
  browserPencetakEmas,
  browserProofPrinter,
  clinicName,
  pdfBrowser,
  pdfContentDisposition,
  printOrigin,
} from "@/lib/orders/report-pdf";
import { sendReleasedClinicReport } from "@/lib/orders/runner";
import type { OrderMode } from "@/lib/orders/store";
import { dailySpendLimitUsd } from "@/lib/spending/provider-spend";
import { usdToUnits } from "@/lib/spending/spend-ledger";

export const runtime = "nodejs";

const ACTIONS = [
  "view",
  "kirim",
  "lanjutkan",
  "bengkel",
  "tutup",
  "cetak",
  "setujui",
  "setujui_build",
  // Gold recipe port, PR 7a: reading and proof-printing a gold recipe
  // report. None of them releases, publishes or emails anything.
  "baca",
  "bukti",
  "unduh",
  // Gold recipe port, PR 7b: the founder's verdict on the version shown.
  "putusan",
  // PR 8: the founder chooses to send the version shown without PDFs,
  // after its proof print failed.
  "tanpa_pdf",
] as const;
type Action = (typeof ACTIONS)[number];

/** Gold recipe port, PR 7a: the founder reads one document of the report
 * (`baca`), has both documents of the version printed and checked
 * (`bukti`), or downloads one proof PDF (`unduh`). Only a gold recipe
 * order has them. */
const AKSI_BACA: readonly Action[] = ["baca", "bukti", "unduh"];

/** What the card shows: everything but the internal order ID. */
function cardBody(card: ReviewCard) {
  const { orderId: _internal, ...shown } = card;
  void _internal;
  return shown;
}

/** The sender the cron uses in this mode: Resend in live mode (null when it
 * is not set up), the fake sender in synthetic mode. */
function modeSender(mode: OrderMode): MailSender | null {
  if (mode !== "live") return fakeMailSender();
  const resend = resendSettings();
  return resend ? resendMailSender(resend) : null;
}

/** The version on the card passed R-08 and waits to be sent, but its PDF
 * was not printed and opened yet. */
function needsProof(card: ReviewCard, retry: boolean): boolean {
  return (
    card.releaseStatus === "awaiting" &&
    card.reason === "report_done" &&
    !card.released &&
    card.version !== null &&
    card.checks?.passed === true &&
    (retry ? card.pdf?.ok !== true : card.pdf === null)
  );
}

/** The decisions that changed something, for R-09's decision time. */
const DECIDED: Record<string, ReviewDecision> = {
  sent: "kirim",
  send_pending: "kirim",
  resumed: "lanjutkan",
  bengkel: "bengkel",
  closed: "tutup",
  build_approved: "setujui_build",
};

/** Gold recipe port: the two release actions of a `fakta` report that do
 * not exist for a gold recipe ("emas") order: Cetak ulang PDF, and
 * Setujui, which assembles a fakta report again. They are refused for it
 * before anything is prepared (`EMAS_BUKAN_AKSI`). PR 6b-2 refused Kirim
 * with them; since PR 7b Kirim goes through the gold recipe's own gate
 * (`rilisEmas`, behind `releaseVersion`). */
const AKSI_FAKTA_SAJA: readonly Action[] = ["cetak", "setujui"];

/**
 * Spec 032 R-09, R-14, R-15: the founder's review card for a `fakta` test
 * order (since PR 6b-2 of the gold recipe port, also a gold recipe "emas"
 * test order), and its decisions (Kirim, Lanjutkan, Ke bengkel, Tutup).
 * Since PR 7a the founder can read a gold recipe report here: opening the
 * card freezes the version of a finished report (`bekukanVersi`), `baca`
 * answers one of its two documents for the preview, and `bukti` and
 * `unduh` print them as proofs. All of that needs exactly what the card
 * needs, makes no link secret, writes no `report_json` and publishes
 * nothing. Since PR 7b `putusan` records his verdict on the version shown,
 * and Kirim releases a gold recipe report through its own gate only
 * (`emas/kirim.ts`): READY passed, the latest proof print of both PDFs
 * opened (or, since PR 8, the founder chose `tanpa_pdf` after a proof
 * print failed), and the current verdict on that version is "layak
 * kirim". Guarded
 * like the test entry (/api/clinic-orders): a caller rate limit of its own,
 * an explicit mode, then the test pass code in the request body. Every
 * refusal, a wrong code and an unknown order alike, gets the same neutral
 * answer, so nothing about an order can be learned without the code.
 */
export async function POST(request: Request) {
  const rateLimited = await enforceAuditCallerRateLimit(
    request,
    (bindings) => bindings.reviewCaller,
  );
  if (rateLimited) return orderUnavailableResponse();
  if (!orderModeIsExplicit()) return orderUnavailableResponse();

  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  const record =
    body && typeof body === "object" && !Array.isArray(body) ? body : {};
  if (!(await testPassCodeMatches(record.test_pass_code)))
    return orderUnavailableResponse();
  const server = orderRuntime();
  if (!server) return orderUnavailableResponse();
  const action = (ACTIONS as readonly unknown[]).includes(record.action)
    ? (record.action as Action)
    : null;
  const orderNumber =
    typeof record.order_number === "string" ? record.order_number : "";
  if (!action || !orderNumber) return orderUnavailableResponse();

  try {
    const scope = {
      orderNumber,
      environment: server.environment,
      mode: server.mode,
    };
    let card = await reviewCard(server.db, scope);
    if (!card) return orderUnavailableResponse();
    const now = new Date();
    // Gold recipe port: by the stored recipe, before anything else. For a
    // gold recipe order no fakta PDF is printed on any action, and a
    // fakta-only release action is refused with its named reason.
    const emas = card.recipe === "emas";
    const refused = emas && AKSI_FAKTA_SAJA.includes(action);
    // Gold recipe port, PR 7a: reading and proof-printing exist for a gold
    // recipe order only; any other order gets the neutral answer, as for
    // an action it does not know.
    if (AKSI_BACA.includes(action)) {
      if (!emas) return orderUnavailableResponse();
      return await bacaEmas(request, server, card, action, record, scope, now);
    }
    // Gold recipe port, PR 7b: the founder's verdict, for a gold recipe
    // order only.
    if (action === "putusan") {
      if (!emas) return orderUnavailableResponse();
      return await putusanEmas(server, card, record, scope, now);
    }
    // PR 8: "Kirim tanpa PDF", for a gold recipe order only.
    if (action === "tanpa_pdf") {
      if (!emas) return orderUnavailableResponse();
      return await tanpaPdfEmas(server, card, record, scope, now);
    }
    // Opening the card freezes the version of a finished report READY
    // passed, once: what the founder reads from then on is that version.
    if (
      emas &&
      action === "view" &&
      card.emas?.baca?.siap &&
      !card.emas.baca.versi &&
      card.emas.baca.masalahVersi.length === 0
    ) {
      const order = await getOrder(server.db, card.orderId);
      const intake = order ? parseClinicIntake(order.intake_json) : null;
      if (order && intake) {
        // A version that could not be frozen now is tried again at the
        // next opening; the card still opens.
        await bekukanVersi(server.db, {
          orderId: card.orderId,
          intake,
          startedAt: order.started_at ?? null,
          now,
        }).catch(() => null);
        card = (await reviewCard(server.db, scope)) ?? card;
      }
    }
    // Spec 032 R-08 (PR E2): before Kirim is available, the PDF of the
    // version on the card is printed and opened, once per version.
    let pdfNote: "print_unavailable" | "print_failed" | null = null;
    // "cetak" (Cetak ulang PDF) prints a version whose PDF failed again.
    const retry = action === "cetak";
    if (
      !emas &&
      (action === "view" || action === "kirim" || retry) &&
      needsProof(card, retry)
    ) {
      const browser = pdfBrowser();
      const origin = printOrigin(request, server.environment);
      if (!browser || !origin) pdfNote = "print_unavailable";
      else {
        const proof = await proofPrint(
          server.db,
          browserProofPrinter({
            db: server.db,
            browser,
            origin,
            now: () => new Date(),
            hash: sha256Hex,
          }),
          { orderId: card.orderId, version: card.version!, now, retry },
        );
        if ("error" in proof) pdfNote = "print_failed";
        card = (await reviewCard(server.db, scope)) ?? card;
      }
    }
    let result: string = "shown";
    if (refused) {
      result = EMAS_BUKAN_AKSI;
    } else if (action === "view") {
      // R-09: the first opening of the card for this entry into the queue.
      if (card.releaseStatus === "awaiting" && card.since)
        await recordCardOpened(server.db, {
          orderId: card.orderId,
          since: card.since,
          now,
        }).catch(() => {});
    } else if (action === "kirim") {
      result = await kirim(server, card, record.version, now);
    } else if (action === "cetak") {
      result = card.pdf?.ok ? "printed" : "print_failed";
    } else if (card.released && action !== "tutup") {
      // A released version only goes out (Kirim again) or is closed.
      result = "released";
    } else if (action === "lanjutkan") {
      result = await resumeFromQueue(server.db, {
        orderId: card.orderId,
        now,
        dailyLimitUnits: usdToUnits(dailySpendLimitUsd()),
        deadlineMs: RECIPE_TEST_DEADLINE_MS,
      });
    } else if (action === "setujui_build") {
      // Gold recipe port, PR 6b-2: Yasir approves going on under the new
      // build. The request names the build and the wait the card showed;
      // a stale or repeated click approves nothing (`approveBuildFromQueue`).
      result = !emas
        ? "not_waiting"
        : await approveBuildFromQueue(server.db, {
            orderId: card.orderId,
            build: typeof record.build === "string" ? record.build : "",
            since: typeof record.since === "string" ? record.since : "",
            running: buildIdUntuk({
              mode: server.mode,
              environment: server.environment,
            }),
            now,
            deadlineMs: RECIPE_TEST_DEADLINE_MS,
          });
    } else if (action === "setujui") {
      // PR E4 round 2 (P3): Yasir approves a word-evidence candidate; the
      // report is assembled again as a new version.
      const order = await getOrder(server.db, card.orderId);
      const intake = order ? parseClinicIntake(order.intake_json) : null;
      const nomor = Number(record.nomor);
      result = card.released
        ? "released"
        : card.releaseStatus !== "awaiting"
          ? "not_waiting"
          : intake &&
              Number.isInteger(nomor) &&
              typeof record.version === "string"
            ? await setujuiCalon(
                { db: server.db, now: () => new Date() },
                {
                  orderId: card.orderId,
                  intake,
                  version: record.version,
                  currentVersion: card.version,
                  nomor,
                },
              )
            : "not_candidate";
    } else if (action === "bengkel") {
      result = (await sendToWorkshop(server.db, { orderId: card.orderId }))
        ? "bengkel"
        : "not_waiting";
    } else if (action === "tutup") {
      result = (await closeFromQueue(server.db, {
        orderId: card.orderId,
        now,
      }))
        ? "closed"
        : "not_waiting";
    }
    // R-09: when the decision was recorded, once per decision and entry.
    const decided = DECIDED[result];
    if (decided && card.since)
      await recordDecision(server.db, {
        orderId: card.orderId,
        since: card.since,
        decision: decided,
        now,
      }).catch(() => {});
    const after = action === "view" ? card : await reviewCard(server.db, scope);
    if (!after) return orderUnavailableResponse();
    return NextResponse.json(
      { result, card: { ...cardBody(after), pdfNote } },
      { headers: { "cache-control": "no-store" } },
    );
  } catch {
    return orderUnavailableResponse();
  }
}

/**
 * Kirim (R-15): only for an order waiting with a finished report that
 * passed the checks (`card.canSend`, or a version already released whose
 * email is not yet accepted), and only for the version the card showed.
 * The version is released once; the email then goes out with that
 * version's one link, and a repeat sends the same email again, which the
 * email service does not deliver twice.
 *
 * Gold recipe port, PR 7b: for a gold recipe order `card.canSend` is its
 * own gate (`gerbangKirim`), the version is the frozen one the card
 * showed, and `releaseVersion` releases through `rilisEmas`, whose one
 * write checks the gate again. A gate that is not passed answers
 * `kirim_belum`; the card lists what is missing.
 */
async function kirim(
  server: NonNullable<ReturnType<typeof orderRuntime>>,
  card: ReviewCard,
  version: unknown,
  now: Date,
): Promise<string> {
  const emas = card.recipe === "emas";
  const belum = emas ? "kirim_belum" : "not_ready";
  if (!card.canSend && !card.released)
    return card.releaseStatus === "awaiting" ? belum : "not_waiting";
  const shown = emas ? (card.emas?.baca?.versi ?? null) : card.version;
  if (typeof version !== "string" || version !== shown)
    return "version_changed";
  const origin = siteOrigin();
  const sender = modeSender(server.mode);
  // Nothing is released while no email could be sent.
  if (!origin || !sender) return "send_unavailable";
  const released = await releaseVersion(server.db, {
    orderId: card.orderId,
    version,
    now,
  });
  if (released === "version_changed") return released;
  if (released === "not_ready") return belum;
  const sent = await sendReleasedClinicReport(
    {
      db: server.db,
      sender,
      siteOrigin: origin,
      now: () => new Date(),
      founderReportCopy: founderReportCopy(),
    },
    card.orderId,
  );
  return sent === "delivered"
    ? "sent"
    : sent === "email_pending"
      ? "send_pending"
      : "not_ready";
}

/** The card's answer to a reading action: its result and the card as it
 * is now. */
async function jawabBaca(
  server: NonNullable<ReturnType<typeof orderRuntime>>,
  scope: Parameters<typeof reviewCard>[1],
  result: string,
  lain: Record<string, unknown> = {},
) {
  const after = await reviewCard(server.db, scope);
  if (!after) return orderUnavailableResponse();
  return NextResponse.json(
    { result, ...lain, card: { ...cardBody(after), pdfNote: null } },
    { headers: { "cache-control": "no-store" } },
  );
}

/**
 * Gold recipe port, PR 7b: the founder's verdict on the version the card
 * showed, "layak" or "belum", with an optional note (`putusan.ts`). Only
 * while the order waits with its finished report and nothing of it is
 * released; only for the frozen version, and only when the card showed
 * that very version. The first verdict on a version is kept, a later one
 * is recorded beside it. It releases, publishes and emails nothing.
 */
async function putusanEmas(
  server: NonNullable<ReturnType<typeof orderRuntime>>,
  card: ReviewCard,
  record: Record<string, unknown>,
  scope: Parameters<typeof reviewCard>[1],
  now: Date,
) {
  const jawab = (result: string) => jawabBaca(server, scope, result);
  if (card.released) return jawab("released");
  if (card.releaseStatus !== "awaiting") return jawab("not_waiting");
  const versi = card.emas?.baca?.versi ?? null;
  if (!versi) return jawab("belum_ada");
  if (record.version !== versi) return jawab("versi_berubah");
  const putusan = putusanDari(record.putusan);
  const catatan = catatanDari(record.catatan);
  if (!putusan || catatan === undefined) return jawab("putusan_gagal");
  const tercatat = await catatPutusan(server.db, {
    orderId: card.orderId,
    versi,
    putusan,
    catatan,
    now,
  });
  return jawab(tercatat ? "putusan_dicatat" : "putusan_gagal");
}

/**
 * PR 8 (the founder, 14 December 2026): "Kirim tanpa PDF". The founder
 * chooses to send the version the card showed without PDFs, after a proof
 * print of it failed at the printer or gave a PDF that did not open. The
 * choice is written once per version (`pilihTanpaPdf`, whose one write
 * checks all of it again) and refused after the release. It sends
 * nothing: Kirim does, with the same email, once the verdict is "layak
 * kirim".
 */
async function tanpaPdfEmas(
  server: NonNullable<ReturnType<typeof orderRuntime>>,
  card: ReviewCard,
  record: Record<string, unknown>,
  scope: Parameters<typeof reviewCard>[1],
  now: Date,
) {
  const jawab = (result: string) => jawabBaca(server, scope, result);
  if (card.released) return jawab("released");
  if (card.releaseStatus !== "awaiting") return jawab("not_waiting");
  const versi = card.emas?.baca?.versi ?? null;
  if (!versi) return jawab("belum_ada");
  if (record.version !== versi) return jawab("versi_berubah");
  const tercatat = await pilihTanpaPdf(server.db, {
    orderId: card.orderId,
    versi,
    now,
  });
  return jawab(tercatat ? "tanpa_pdf_dicatat" : "tanpa_pdf_ditolak");
}

/**
 * Gold recipe port, PR 7a: the founder's reading of a gold recipe report,
 * from the card.
 *
 * - `baca`: one document (`dokumen`: "laporan" or "lampiran") as the pages
 *   draw it. For a report READY passed: the frozen version the card showed
 *   (`version`), or nothing when that is no longer the version. For a
 *   report READY held: the texts as saved, with no version.
 * - `bukti`: both documents of the version printed and opened, each with
 *   its own print code and its own proof record; a failed proof is printed
 *   again, one that passed is not.
 * - `unduh`: one document printed again and answered as a PDF file, only
 *   when this very print opened. Since PR 8 it has its own record and
 *   never changes the proof; the card shows the latest download that
 *   failed.
 *
 * PR 8: every print uses the customer's own print settings, and a PDF
 * passes when a real PDF reader opens it whole with at least one page
 * (`bukaPdf`); its content is only a note. A printer that fails is
 * recorded too. `bukti` and `unduh` share a daily limit per order
 * (`BATAS_CETAK_BUKTI_SEHARI`), checked before EACH document print, so a
 * click at 19 prints one document and stops.
 *
 * Nothing of the fact checker's flags is read here. The card these
 * actions answer carries them only once a verdict on the version exists
 * (`kartuEmas`).
 */
async function bacaEmas(
  request: Request,
  server: NonNullable<ReturnType<typeof orderRuntime>>,
  card: ReviewCard,
  action: Action,
  record: Record<string, unknown>,
  scope: Parameters<typeof reviewCard>[1],
  now: Date,
) {
  const jawab = (result: string, lain: Record<string, unknown> = {}) =>
    jawabBaca(server, scope, result, lain);
  const bacaan = await bacaanEmas(server.db, card.orderId);
  if (bacaan.kind === "tidak_ada" || bacaan.kind === "tidak_cocok")
    return jawab("belum_ada");
  const dokumen = dokumenEmas(record.dokumen);
  if (action === "baca") {
    if (!dokumen) return jawab("belum_ada");
    if (bacaan.kind === "ditahan")
      return jawab("dokumen", {
        dokumen: dokumenDitahan(bacaan.rakitan, dokumen),
      });
    if (!bacaan.versi) return jawab("belum_ada");
    if (record.version !== bacaan.versi.versi) return jawab("versi_berubah");
    const isi = await dokumenVersi(server.db, {
      orderId: card.orderId,
      versi: bacaan.versi.versi,
      dokumen,
    });
    return isi ? jawab("dokumen", { dokumen: isi }) : jawab("belum_ada");
  }
  // Proof prints: only a frozen version, and only the one the card showed.
  if (bacaan.kind !== "siap" || !bacaan.versi) return jawab("belum_ada");
  const versi = bacaan.versi;
  if (record.version !== versi.versi) return jawab("versi_berubah");
  const browser = pdfBrowser();
  const origin = printOrigin(request, server.environment);
  // Review 296-N1: with no printer on this server, a download says so, but
  // a proof print is recorded as a printer failure, like Browser Run down.
  // Then the founder's way out ("Kirim tanpa PDF") is offered.
  if ((!browser || !origin) && action !== "bukti")
    return jawab("cetak_tidak_tersedia");
  // Review 293-N2, PR 8: a daily limit on the founder's prints of one
  // order, proofs and downloads alike, checked before EACH document print
  // (before its print code is made).
  const masihBoleh = async () =>
    (await cetakBuktiHariIni(server.db, card.orderId, now)) <
    BATAS_CETAK_BUKTI_SEHARI;
  const printer: PencetakEmas =
    browser && origin
      ? browserPencetakEmas({
          db: server.db,
          browser,
          origin,
          now: () => new Date(),
          hash: sha256Hex,
        })
      : async () => {
          throw new Error("Pencetak PDF tidak tersedia di server ini.");
        };
  if (action === "bukti") {
    let gagalCetak = false;
    let lolos = true;
    for (const d of DOKUMEN_EMAS) {
      // A proof that passed is not printed again, and costs no print.
      if ((await buktiPdf(server.db, card.orderId, versi.versi, d))?.ok)
        continue;
      if (!(await masihBoleh())) return jawab("cetak_batas");
      const hasil = await cetakBukti(server.db, printer, {
        orderId: card.orderId,
        versi,
        dokumen: d,
        now,
        ulang: true,
      });
      if (hasil.cetakan?.gagalCetak) gagalCetak = true;
      else if (!hasil.bukti.ok) lolos = false;
    }
    return jawab(
      gagalCetak ? "cetak_gagal" : lolos ? "bukti_lolos" : "bukti_gagal",
    );
  }
  // unduh
  if (!dokumen) return jawab("belum_ada");
  if (!(await masihBoleh())) return jawab("cetak_batas");
  const hasil = await unduhPdf(server.db, printer, {
    orderId: card.orderId,
    versi,
    dokumen,
    now,
  });
  if (hasil.unduhan.gagalCetak) return jawab("cetak_gagal");
  // Only a PDF that opened is handed over. A download that did not open
  // is recorded and shown on the card; it changes no proof (PR 8).
  if (!hasil.pdf) return jawab("unduh_tidak_terbuka");
  const order = await getOrder(server.db, card.orderId);
  return new Response(hasil.pdf.slice().buffer, {
    headers: {
      "cache-control": "no-store",
      "Content-Type": "application/pdf",
      "Content-Disposition": pdfContentDisposition(
        order?.intake_json ? clinicName(order.intake_json) : "",
        berkas(dokumen),
      ),
    },
  });
}

const berkas = (dokumen: DokumenEmas) =>
  dokumen === "lampiran" ? "Lampiran-Nuave" : "Laporan-Nuave";
