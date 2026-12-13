/**
 * The gold recipe ("emas"), PR 7b of its port to the engine: the email of
 * a released gold recipe report. ONE builder for every sender of it (the
 * founder's Kirim through the release sender in runner.ts, and the support
 * resend), so a clinic always gets the same two-document email: the report
 * and its appendix, each with its own address under the one link secret.
 */
import { pairReadyEmail } from "../../orders/mail";
import type { SpendDb } from "../../spending/spend-ledger";
import { parseClinicIntake } from "../intake";
import { firstRecordAt } from "../records";
import { pertanyaanPesanan } from "./versi";

/** Where the appendix page lives, beside the report page (`/r`). */
export const JALUR_LAMPIRAN = "/r/lampiran";

export async function emailRilisEmas(
  db: SpendDb,
  input: {
    order: {
      id: string;
      business_name: string;
      intake_json: string | null;
      started_at: string | null;
    };
    siteOrigin: string;
    /** The link secret: the same one opens both pages. */
    secret: string;
    orderNumber: string;
  },
) {
  const { order } = input;
  const asal = input.siteOrigin.replace(/\/$/, "");
  return pairReadyEmail({
    businessName: order.business_name,
    reportLink: `${asal}/r#${input.secret}`,
    appendixLink: `${asal}${JALUR_LAMPIRAN}#${input.secret}`,
    orderNumber: input.orderNumber,
    scope: parseClinicIntake(order.intake_json)?.area.name,
    // The day the answers were asked (the first saved ChatGPT answer), as
    // the report itself dates them.
    observedAt:
      (await firstRecordAt(db, order.id, "ask-chatgpt"))?.toISOString() ??
      order.started_at,
    questionCount: (await pertanyaanPesanan(db, order.id))?.length ?? 18,
  });
}
