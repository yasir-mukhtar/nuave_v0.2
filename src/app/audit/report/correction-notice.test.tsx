// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SavedReportData } from "@/lib/audit/customer-evidence-export";
import { correctionTextProblems } from "@/lib/orders/report-corrections";
import { CORRECTION_LINE, SYNTHETIC_LABEL } from "@/lib/report-pdf/fixed-text";
import {
  CORRECTION_EXPLANATION_AT_LIMIT,
  FIXTURES,
} from "@/lib/report-pdf/fixtures.test-helper";
import { words } from "@/lib/audit/two-source-writing";

// next/font is a build-time loader; here each PDF font is a family name.
vi.mock("@/app/fonts", () => ({
  REPORT_FONTS: ["serifX", "sansX", "labelX", "codeX"].map((name) => ({
    style: { fontFamily: `'${name}'` },
    variable: `var-${name}`,
  })),
}));

import SavedReport from "@/app/r/SavedReport";
import DesignedReport from "@/app/r/print/DesignedReport";
import { correctionLine } from "./CorrectionNotice";

// Spec 026 C-03 (AC-C2): a corrected report shows one line near the top of
// the web report and on the PDF's cover, with the date and the explanation;
// a report never corrected shows neither. Synthetic fixtures only.

const LINE = CORRECTION_LINE(
  "8 November 2026",
  CORRECTION_EXPLANATION_AT_LIMIT,
);

beforeEach(() => {
  // Every PDF font has loaded, so the designed pages render (F-08).
  const faces = ["serifX", "sansX", "labelX", "codeX"].map((family) => ({
    family,
    status: "loaded",
    load: () => Promise.resolve(),
  }));
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: Object.assign(faces, { ready: Promise.resolve() }),
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.location.hash = "";
});

/** The private report page, opened by its link with the given data. */
async function webReport(data: SavedReportData) {
  window.location.hash = "S".repeat(32);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(data), { status: 200 })),
  );
  const view = render(<SavedReport />);
  await waitFor(() =>
    expect(
      view.container.querySelector('[data-saved-report="ready"]'),
    ).not.toBeNull(),
  );
  return view.container;
}

async function pdfCover(data: SavedReportData) {
  const { container } = render(<DesignedReport data={data} />);
  await waitFor(() =>
    expect(
      container.querySelector('[data-saved-report="ready"]'),
    ).not.toBeNull(),
  );
  return container.querySelector<HTMLElement>('[data-kind="sampul"]')!;
}

describe("the correction line (C-03)", () => {
  it("the fixture's explanation is at its limits and passes the shared checks", () => {
    expect(words(CORRECTION_EXPLANATION_AT_LIMIT)).toBe(40);
    expect([...CORRECTION_EXPLANATION_AT_LIMIT].length).toBeLessThanOrEqual(
      280,
    );
    expect(
      correctionTextProblems({
        explanation: CORRECTION_EXPLANATION_AT_LIMIT,
        reason: "Spec 026 Part C.",
        author: "Founder",
      }),
    ).toEqual([]);
  });

  it("the web line is the PDF's sentence, dated in the report's date format", () => {
    expect(correctionLine(FIXTURES.corrected().correction!)).toBe(LINE);
    expect(LINE).toBe(
      `Laporan ini dikoreksi pada 8 November 2026. ${CORRECTION_EXPLANATION_AT_LIMIT} Versi pertama tetap disimpan Nuave.`,
    );
  });

  it("the web report shows the line near its top on a corrected report only", async () => {
    const corrected = await webReport(FIXTURES.corrected());
    const notice = corrected.querySelector("[data-correction-notice]");
    expect(notice).toHaveTextContent(LINE);
    expect(notice).toHaveAttribute("role", "note");
    // Near the top: before the report's own title.
    const title = screen.getByRole("heading", { level: 1 });
    expect(
      notice!.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    cleanup();
    const plain = await webReport(FIXTURES.typical());
    expect(plain.querySelector("[data-correction-notice]")).toBeNull();
    expect(plain.textContent).not.toContain("dikoreksi");
  });

  it("on a synthetic corrected report the synthetic notice comes first", async () => {
    const container = await webReport({
      ...FIXTURES.corrected(),
      synthetic: true,
    });
    const text = container.textContent ?? "";
    expect(text.indexOf("Audit uji")).toBeGreaterThan(-1);
    expect(text.indexOf("Audit uji")).toBeLessThan(
      text.indexOf("Laporan ini dikoreksi"),
    );
  });

  it("the print page passes the report data's correction to the designed cover", async () => {
    window.location.hash = "P".repeat(43);
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify(FIXTURES.corrected()), { status: 200 }),
      ),
    );
    const { container } = render(<SavedReport via="print" designed />);
    await waitFor(() =>
      expect(
        container.querySelector('[data-saved-report="ready"]'),
      ).not.toBeNull(),
    );
    expect(
      container.querySelector('[data-kind="sampul"]')!.textContent,
    ).toContain(LINE);
  });

  it("the PDF's cover shows the same line on a corrected report only, after the synthetic block", async () => {
    const cover = await pdfCover(FIXTURES.corrected());
    expect(cover.textContent).toContain(LINE);
    const line = [...cover.querySelectorAll('[data-type="small"]')].find(
      (el) => el.textContent === LINE,
    );
    expect(line).toBeDefined();
    cleanup();
    const plain = await pdfCover(FIXTURES.typical());
    expect(plain.textContent).not.toContain("dikoreksi");
    cleanup();
    const both = await pdfCover({ ...FIXTURES.corrected(), synthetic: true });
    const text = both.textContent ?? "";
    expect(text.indexOf(SYNTHETIC_LABEL)).toBeGreaterThan(-1);
    expect(text.indexOf(SYNTHETIC_LABEL)).toBeLessThan(text.indexOf(LINE));
  });
});
