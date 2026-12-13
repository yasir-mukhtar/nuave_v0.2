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
  // The founder's words (13 December 2026) carry no date, question count
  // or order number, so nothing is read for them.
  return pairReadyEmail({
    businessName: order.business_name,
    reportLink: `${asal}/r#${input.secret}`,
    appendixLink: `${asal}${JALUR_LAMPIRAN}#${input.secret}`,
    scope: parseClinicIntake(order.intake_json)?.area.name,
  });
}
