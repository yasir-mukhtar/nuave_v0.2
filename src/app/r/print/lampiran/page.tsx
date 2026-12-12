import type { Metadata } from "next";
import SavedReport from "../../SavedReport";

// Gold recipe port, PR 7a: the page Browser Run prints for the appendix of
// a gold recipe report. Its fragment is a single-use print code made for
// one order, one version and this document; it is spent when the document
// is read, and opens nothing else.
export const metadata: Metadata = {
  title: "Lampiran laporan Nuave",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export const dynamic = "force-dynamic";

export default function AppendixPrintPage() {
  return <SavedReport via="print" doc="lampiran" />;
}
