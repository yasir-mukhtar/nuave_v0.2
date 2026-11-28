import type { Metadata } from "next";
import ClinicTestForm from "./ClinicTestForm";

/** Spec 029 R-01: the founder's test entry for the new clinic report. No
 * link anywhere points here, and search engines are told to stay away. */
export const metadata: Metadata = {
  title: "Uji laporan klinik | Nuave",
  robots: { index: false, follow: false },
};

export default function ClinicTestPage() {
  return <ClinicTestForm />;
}
