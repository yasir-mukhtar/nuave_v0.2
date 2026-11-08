import { describe, expect, it } from "vitest";
import { findNames } from "@/lib/audit/find-names";
import type { SavedReportData } from "@/lib/audit/customer-evidence-export";
import { reportFixture } from "./fixtures.test-helper";
import { competitorBlocks, pdfInput, reportName } from "./page-list";

// Spec 026 B-04: the PDF reads the saved matching names when the report has
// them (`pdfInput`), and today's names otherwise. Synthetic fixture only.

const PHRASE = "Klinik Dokter Gigi Terdekat";
const DENTES = "Klinik Gigi Dentes Depok | Klinik Dokter Gigi Terdekat Depok";

function saved(matchNames?: string[]): SavedReportData {
  const data = reportFixture({
    name: PHRASE,
    aliases: ["MHDC Clinic"],
    chatgptNamed: [1],
  });
  const two = data.report.two_source!;
  return {
    ...data,
    report: {
      ...data.report,
      two_source: {
        ...two,
        ...(matchNames ? { match_names: matchNames } : {}),
      },
    },
  };
}

const answer = `Coba **MHDC Clinic** atau **${DENTES}**.`;

describe("Spec 026 B-04: pdfInput reads the saved matching names", () => {
  it("with match_names, the search-phrase name is not highlighted and the owner's row is still found", () => {
    const data = saved(["MHDC Clinic"]);
    const input = pdfInput(data);
    expect(input.ownNames).toEqual(["MHDC Clinic"]);
    // The answers mark exactly what findNames finds in them.
    expect(findNames(answer, input.ownNames!).map((m) => m.name)).toEqual([
      "MHDC Clinic",
    ]);
    const { view } = competitorBlocks(input);
    expect(view.shown.filter((row) => row.own)).toHaveLength(1);
    // The PDF's own label is unchanged, on the cover and on Pesaing's
    // owner row, although the search-phrase name never decides a match.
    expect(reportName(data)).toBe(PHRASE);
    expect(input.ownLabel).toBe(PHRASE);
    expect(view.shown.find((row) => row.own)?.name).toBe(PHRASE);
  });

  it("without match_names (a report saved before Part B), the names are today's", () => {
    const data = saved();
    const input = pdfInput(data);
    expect(input.ownNames).toEqual([PHRASE, "MHDC Clinic"]);
    expect(input.ownLabel).toBeUndefined();
    expect(findNames(answer, input.ownNames!).map((m) => m.name)).toEqual([
      "MHDC Clinic",
      PHRASE,
    ]);
    const { view } = competitorBlocks(input);
    expect(view.shown.find((row) => row.own)?.name).toBe(PHRASE);
  });
});
