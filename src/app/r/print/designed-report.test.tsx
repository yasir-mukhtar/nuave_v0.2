// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FIXTURES,
  beforeSpec018Fixture,
} from "@/lib/report-pdf/fixtures.test-helper";
import { pdfInput, reportPdfPages } from "@/lib/report-pdf/page-list";
import { familyName, pdfFontsReady } from "./font-ready";

// next/font is a build-time loader; here each PDF font is a family name.
vi.mock("@/app/fonts", () => ({
  REPORT_FONTS: ["serifX", "sansX", "labelX", "codeX"].map((name) => ({
    style: { fontFamily: `'${name}'` },
    variable: `var-${name}`,
  })),
}));
// The private report itself is not under test here.
vi.mock("@/app/audit/ReportView", () => ({
  default: () => <div data-testid="todays-report" />,
}));

const mocks = vi.hoisted(() => ({ printOn: false }));
vi.mock("@/lib/orders/report-pdf", () => ({
  designedPrintOn: () => mocks.printOn,
}));

import DesignedReport from "./DesignedReport";
import ReportPrintPage from "./page";
import SavedReport from "../SavedReport";

// Spec 024 F-08 (AC-F4), F-04 and F-10 (AC-F9, AC-F10).

type Face = {
  family: string;
  status: FontFaceLoadStatus;
  load: () => Promise<Face>;
};

function face(family: string, fails = false): Face {
  const f: Face = {
    family,
    status: "unloaded",
    load: () => {
      f.status = fails ? "error" : "loaded";
      return fails
        ? Promise.reject(new Error("font failed"))
        : Promise.resolve(f);
    },
  };
  return f;
}

function setFonts(faces: Face[], ready: Promise<unknown> = Promise.resolve()) {
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: Object.assign([...faces], { ready }),
  });
}

const ALL = ["serifX", "sansX", "labelX", "codeX"];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.location.hash = "";
});

describe("pdfFontsReady", () => {
  it("reads the family next/font generated", () => {
    expect(familyName("'__serif_abc', '__serif_abc Fallback'")).toBe(
      "__serif_abc",
    );
    expect(familyName('"x"')).toBe("x");
  });

  it("is true only when every PDF family has a face and none failed", async () => {
    expect(
      await pdfFontsReady(
        Object.assign(
          ALL.map((f) => face(f)),
          { ready: Promise.resolve() },
        ),
        ALL,
      ),
    ).toBe(true);
    // A failed face: false.
    expect(
      await pdfFontsReady(
        Object.assign([...ALL.map((f) => face(f)), face("serifX", true)], {
          ready: Promise.resolve(),
        }),
        ALL,
      ),
    ).toBe(false);
    // A family with no face at all (what document.fonts.check() would miss).
    expect(
      await pdfFontsReady(
        Object.assign(
          ALL.slice(1).map((f) => face(f)),
          { ready: Promise.resolve() },
        ),
        ALL,
      ),
    ).toBe(false);
  });
});

describe("the designed body's ready marker (F-08, AC-F4)", () => {
  it("is set only after the fonts have loaded", async () => {
    let resolveReady!: () => void;
    setFonts(
      ALL.map((f) => face(f)),
      new Promise<void>((r) => {
        resolveReady = r;
      }),
    );
    const { container } = render(<DesignedReport data={FIXTURES.typical()} />);
    const main = container.querySelector("main")!;
    expect(main).toHaveAttribute("data-saved-report", "preparing");
    await act(async () => {
      await Promise.resolve();
    });
    expect(main).toHaveAttribute("data-saved-report", "preparing");
    await act(async () => {
      resolveReady();
    });
    expect(main).toHaveAttribute("data-saved-report", "ready");
    expect(container.querySelectorAll("[data-pdf-page]")).toHaveLength(
      reportPdfPages(pdfInput(FIXTURES.typical())).pages.length,
    );
  });

  it("stays unset when a PDF font fails to load", async () => {
    setFonts([...ALL.slice(1).map((f) => face(f)), face("serifX", true)]);
    const { container } = render(<DesignedReport data={FIXTURES.typical()} />);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
    const main = container.querySelector("main")!;
    expect(main).toHaveAttribute("data-pdf-fonts", "failed");
    expect(container.querySelector('[data-saved-report="ready"]')).toBeNull();
  });

  it("is absent until the data has arrived (the print page)", async () => {
    setFonts(ALL.map((f) => face(f)));
    let answer!: (r: Response) => void;
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((r) => (answer = r))),
    );
    window.location.hash = "P".repeat(43);
    const { container } = render(<SavedReport via="print" designed />);
    expect(container.querySelector('[data-saved-report="ready"]')).toBeNull();
    await act(async () => {
      answer(new Response(JSON.stringify(FIXTURES.typical()), { status: 200 }));
    });
    const ready = await screen.findByRole("main");
    await vi.waitFor(() =>
      expect(
        container.querySelector('[data-saved-report="ready"]'),
      ).not.toBeNull(),
    );
    expect(ready.querySelectorAll("[data-pdf-page]").length).toBe(
      reportPdfPages(pdfInput(FIXTURES.typical())).pages.length,
    );
  });
});

describe("the switch on the print page (F-10, AC-F9, AC-F10)", () => {
  beforeEach(() => setFonts(ALL.map((f) => face(f))));

  it("off: the print page is exactly today's element", () => {
    mocks.printOn = false;
    expect(ReportPrintPage()).toEqual(<SavedReport via="print" />);
  });

  it("on: the print page asks for the designed body", () => {
    mocks.printOn = true;
    expect(ReportPrintPage()).toEqual(<SavedReport via="print" designed />);
  });

  async function printed(data: object, designed: boolean) {
    window.location.hash = "P".repeat(43);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(data), { status: 200 })),
    );
    const view = render(
      designed ? (
        <SavedReport via="print" designed />
      ) : (
        <SavedReport via="print" />
      ),
    );
    await vi.waitFor(() =>
      expect(
        view.container.querySelector(
          "[data-testid=todays-report], [data-pdf-page]",
        ),
      ).not.toBeNull(),
    );
    return view.container;
  }

  it("off: a two-source report prints today's report body", async () => {
    const container = await printed(FIXTURES.typical(), false);
    expect(
      container.querySelector("[data-testid=todays-report]"),
    ).not.toBeNull();
    expect(container.querySelector("[data-pdf-page]")).toBeNull();
    expect(container.querySelector("main")).toHaveAttribute(
      "data-saved-report",
      "ready",
    );
  });

  it("on: a two-source report the web page cannot show (evidence does not check out) prints today's report body (G-01)", async () => {
    const data = FIXTURES.typical();
    // A completed answer with no text: buildReportPresentation says
    // unavailable, so the web report falls back, and so does the print.
    data.observations[0] = { ...data.observations[0]!, raw_answer: "" };
    const container = await printed(data, true);
    expect(
      container.querySelector("[data-testid=todays-report]"),
    ).not.toBeNull();
    expect(container.querySelector("[data-pdf-page]")).toBeNull();
  });

  it("on: a report saved before Spec 018 still prints today's report (AC-F9)", async () => {
    const container = await printed(beforeSpec018Fixture(), true);
    expect(
      container.querySelector("[data-testid=todays-report]"),
    ).not.toBeNull();
    expect(container.querySelector("[data-pdf-page]")).toBeNull();
  });
});
