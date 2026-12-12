import type { Metadata } from "next";
import SavedReport from "../SavedReport";

// Gold recipe port, PR 7a: the appendix of a gold recipe report, the second
// document on the same private link as the report (`/r`). The secret is in
// the URL fragment, which the server never sees, so this page is the same
// for every visitor; the appendix arrives only through the rate-limited
// data route, under the same secret, expiry and switch-off as the report.
export const metadata: Metadata = {
  title: "Lampiran laporan Nuave",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

// Never prerendered or cached as a static page.
export const dynamic = "force-dynamic";

export default function AppendixPage() {
  return <SavedReport doc="lampiran" />;
}
