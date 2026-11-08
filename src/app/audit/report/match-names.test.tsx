// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { SavedReportData } from "@/lib/audit/customer-evidence-export";
import { reportFixture } from "@/lib/report-pdf/fixtures.test-helper";
import { DirectTenReportPage } from "./DirectTenReportPage";

afterEach(cleanup);

// Spec 026 B-04 (Q-7 (b)): a report saved with its matching names highlights
// them, and finds the owner's row with them; a report saved before keeps
// today's names (AC-B5). Synthetic fixture only.

const PHRASE = "Klinik Dokter Gigi Terdekat";
const DENTES = "Klinik Gigi Dentes Depok | Klinik Dokter Gigi Terdekat Depok";
const QUESTION =
  "Klinik dokter gigi terdekat yang buka hari Minggu di Jakarta?";

function saved(matchNames?: string[]): SavedReportData {
  const data = reportFixture({
    name: PHRASE,
    aliases: ["MHDC Clinic"],
    chatgptNamed: [1],
  });
  const observations = data.observations.map((o, i) =>
    i === 0
      ? { ...o, raw_answer: "**MHDC Clinic** buka setiap hari di Jakarta." }
      : i === 1
        ? {
            ...o,
            question: QUESTION,
            raw_answer: `**${DENTES}** sering disebut.`,
          }
        : o,
  );
  const two = data.report.two_source!;
  return {
    ...data,
    observations,
    report: {
      ...data.report,
      two_source: {
        ...two,
        questions: two.questions.map((q, i) =>
          i === 1 ? { ...q, question: QUESTION } : q,
        ),
        ...(matchNames ? { match_names: matchNames } : {}),
      },
    },
  };
}

function page(data: SavedReportData) {
  return render(
    <DirectTenReportPage
      report={data.report}
      brief={data.context}
      observations={data.observations}
      onDownloadJson={() => {}}
    />,
  ).container;
}

const marks = (container: HTMLElement) =>
  [...container.querySelectorAll("[data-report-appendix] mark")].map(
    (mark) => mark.textContent,
  );

describe("Spec 026 B-04: the web report reads the saved matching names", () => {
  it("highlights only the matching names, tags no question for the phrase, and keeps the owner's row and label", () => {
    const container = page(saved(["MHDC Clinic"]));
    expect(marks(container)).toContain("MHDC Clinic");
    expect(marks(container)).not.toContain(PHRASE);
    expect(
      container.querySelector('[data-answer-row="2"]'),
    ).not.toHaveTextContent("menyebut nama Anda");
    const own = container.querySelector(
      '[data-other-businesses] [data-competitor="own"]',
    );
    expect(own).toHaveTextContent(PHRASE);
    expect(container.querySelector("h1")).toHaveTextContent(PHRASE);
  });

  it("AC-B5: a report saved before Part B highlights and tags with every confirmed name, as today", () => {
    const container = page(saved());
    expect(marks(container)).toEqual(
      expect.arrayContaining(["MHDC Clinic", PHRASE]),
    );
    expect(container.querySelector('[data-answer-row="2"]')).toHaveTextContent(
      "menyebut nama Anda",
    );
    expect(
      container.querySelector(
        '[data-other-businesses] [data-competitor="own"]',
      ),
    ).toHaveTextContent(PHRASE);
  });
});
