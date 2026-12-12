import type { Metadata } from "next";
import { auditMode } from "@/lib/audit/deployment-gate";
import { faktaAc07Open, resepEmasOpen } from "@/lib/orders/config";
import ClinicTestForm from "./ClinicTestForm";

/** The mode is read per request, never fixed at build time. */
export const dynamic = "force-dynamic";

/** Spec 029 R-01: the founder's test entry for the new clinic report. No
 * link anywhere points here, and search engines are told to stay away. */
export const metadata: Metadata = {
  title: "Uji laporan klinik | Nuave",
  robots: { index: false, follow: false },
};

export default function ClinicTestPage() {
  // Spec 032: the fakta recipe and "run from a stored order" show only in
  // synthetic mode until AC-06 passes (70-rencana-bangun-antrean.md,
  // decision 2). PR E5b: in live mode the one exception is the AC-07 test,
  // a fakta order from a stored test order's data, offered only while the
  // founder's switch is on (`NUAVE_FAKTA_AC07`); the API refuses any other
  // live fakta order.
  // Gold recipe port, PR 6b-2: the gold recipe ("emas") shows only while
  // the founder's switch is on (`NUAVE_RESEP_EMAS`), in either mode; the
  // API refuses it otherwise.
  const mode = auditMode();
  return (
    <ClinicTestForm
      showFakta={mode === "synthetic"}
      storedFaktaOnly={mode === "live" && faktaAc07Open()}
      showEmas={resepEmasOpen()}
    />
  );
}
