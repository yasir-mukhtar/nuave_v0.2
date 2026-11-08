// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FIXTURES } from "@/lib/report-pdf/fixtures.test-helper";
import { appendixNotes } from "@/lib/report-pdf/appendix";
import { pdfInput, reportPdfPages } from "@/lib/report-pdf/page-list";
import type { SavedReportData } from "@/lib/audit/customer-evidence-export";

vi.mock("@/app/fonts", () => ({
  REPORT_FONTS: ["serifX", "sansX", "labelX", "codeX"].map((name) => ({
    style: { fontFamily: `'${name}'` },
    variable: `var-${name}`,
  })),
}));

import DesignedReport from "./DesignedReport";
import { expandAppendix, type AppendixPlan } from "./Appendix";

// Spec 024 Part 3: the appendix (AC-L1, AC-L2, AC-L4, AC-L5). The split
// by measuring (L-05, L-06, AC-L2's labels, AC-L3) needs a real layout and
// is checked in the browser (tests/e2e/report-pdf-frame.spec.ts).

beforeEach(() => {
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

afterEach(cleanup);

async function printed(data: SavedReportData) {
  const { container } = render(<DesignedReport data={data} />);
  await waitFor(() =>
    expect(
      container.querySelector('[data-saved-report="ready"]'),
    ).not.toBeNull(),
  );
  const pages = [...container.querySelectorAll<HTMLElement>("[data-pdf-page]")];
  const question = (n: number) =>
    pages.filter(
      (p) =>
        p.dataset.kind === "lampiran_soal" &&
        p.dataset.label?.startsWith(`A${n}`),
    );
  return { container, pages, question };
}

/** Letters and digits only, lowercase: markdown marks, table bars, list
 * numbers and line breaks drop out on both sides (AC-L1). */
const letters = (text: string) =>
  text
    .replace(/^\s*(\d+[.)]|[-*+])\s+/gm, "")
    .replace(/[^\p{L}\p{N}]+/gu, "")
    .toLowerCase();

describe("the appendix holds every answer in full (AC-L1)", () => {
  for (const name of [
    "typical",
    "answer_with_table",
    "failed_each_source",
  ] as const) {
    it(`every saved answer's paragraphs are in the PDF text: ${name}`, async () => {
      const data = FIXTURES[name]();
      const { question } = await printed(data);
      for (const q of data.report.two_source!.questions) {
        const text = letters(
          question(q.ordinal)
            .map((p) => p.textContent)
            .join(" "),
        );
        const observation = data.observations.find(
          (o) => o.prompt_id === q.prompt_id,
        )!;
        const answers = [
          q.chatgpt.outcome === "answered" ? observation.raw_answer : "",
          q.google.outcome === "summary" ? q.google.text : "",
        ];
        for (const answer of answers)
          for (const paragraph of answer.split(/\n\s*\n/))
            if (letters(paragraph)) expect(text).toContain(letters(paragraph));
      }
    });
  }
});

describe("A0 and the page labels", () => {
  it("A0 lists every question with its state per source and its page", async () => {
    const data = FIXTURES.typical();
    const { pages } = await printed(data);
    const a0 = pages.find((p) => p.dataset.kind === "lampiran_a0")!;
    const rows = a0.querySelectorAll("[data-a0-row]");
    expect(rows).toHaveLength(10);
    for (const row of rows) {
      const target = Number(
        row.querySelector("[data-target]")!.getAttribute("data-target"),
      );
      expect(pages[target - 1]!.dataset.label).toMatch(
        new RegExp(`^A${row.getAttribute("data-a0-row")}( · 1/\\d+)?$`),
      );
    }
    // The divider "05 Lampiran" comes first (L-01).
    const index = pages.indexOf(a0);
    expect(pages[index - 1]!.dataset.kind).toBe("divider");
    expect(pages[index - 1]!.dataset.section).toBe("05");
  });

  it("a split question's parts are labelled A3 · 1/2 and A3 · 2/2 and renumbered (AC-L2)", () => {
    const base = reportPdfPages(pdfInput(FIXTURES.typical())).pages;
    const plan: AppendixPlan = new Map([
      [
        3,
        [
          {
            layout: "columns",
            columns: [
              { source: "chatgpt", html: "<p>a</p>", continued: false },
              { source: "chatgpt", html: "<p>b</p>", continued: true },
            ],
          },
          {
            layout: "columns",
            columns: [
              { source: "google", html: "<p>c</p>", continued: false },
              null,
            ],
          },
        ],
      ],
    ]);

    const pages = expandAppendix(base, plan);
    expect(pages).toHaveLength(base.length + 1);
    expect(pages.map((p) => p.number)).toEqual(pages.map((_, i) => i + 1));
    expect(pages.filter((p) => p.question === 3).map((p) => p.label)).toEqual([
      "A3 · 1/2",
      "A3 · 2/2",
    ]);
  });

  it("the ready marker is set only with the appendix split (AC-L2)", async () => {
    const { container } = await printed(FIXTURES.typical());
    const main = container.querySelector("main")!;
    expect(main).toHaveAttribute("data-appendix", "split");
    // The measuring copy has left the document.
    expect(container.querySelector("[data-flow]")).toBeNull();
  });
});

describe("states and empty cards (AC-L4)", () => {
  it("a failed check shows Tidak dapat diuji and the Minta bantuan mail with the order number; no button", async () => {
    const data = FIXTURES.failed_each_source();
    const { container, question } = await printed(data);
    const seven = question(7)[0]!;
    const card = seven.querySelector(
      '[data-source-column="chatgpt"] [data-state-card="failed"]',
    )!;
    expect(card.textContent).toContain("Tidak dapat diuji");
    const link = card.querySelector<HTMLAnchorElement>("[data-help-link]")!;
    expect(link.textContent).toBe("Minta bantuan");
    expect(link.getAttribute("href")).toMatch(
      /^mailto:support@nuave\.ai\?subject=/,
    );
    expect(decodeURIComponent(link.getAttribute("href")!)).toContain(
      "NV-FIKSI1",
    );
    expect(container.querySelectorAll("button, [role=button]")).toHaveLength(0);
    const two = question(2)[0]!;
    expect(
      two.querySelector(
        '[data-source-column="google"] [data-state-card="failed"]',
      ),
    ).not.toBeNull();
  });

  it("no AI Overview shows its card, not an answer", async () => {
    const { question } = await printed(FIXTURES.three_no_overview());
    const three = question(3)[0]!;
    expect(
      three.querySelector(
        '[data-source-column="google"] [data-state-card="noaio"]',
      ),
    ).not.toBeNull();
    expect(three.querySelector('[data-answer-share="google"]')).toBeNull();
  });

  it("no search volume and no cited sources show their lines", async () => {
    const data = FIXTURES.no_search_volume();
    const { question } = await printed(data);
    const one = question(1)[0]!;
    expect(one.textContent).toContain("Tidak ada data");
  });
});

describe("Catatan Nuave (AC-L5, D-5)", () => {
  const kinds = (data: SavedReportData, ordinal: number) => {
    const input = pdfInput(data);
    const q = input.two_source.questions.find((x) => x.ordinal === ordinal)!;
    return appendixNotes(
      input.two_source,
      q,
      data.observations,
      input.ownNames!,
    ).map((n) => ("source" in n ? `${n.kind}:${n.source}` : n.kind));
  };

  it("a note shows only with its fact", () => {
    const typical = FIXTURES.typical();
    // Q6: ChatGPT cited the site without the name; Q3: Google did.
    expect(kinds(typical, 6)).toContain("cited:chatgpt");
    expect(kinds(typical, 3)).toContain("cited:google");
    expect(kinds(typical, 1)).not.toContain("cited:chatgpt");
    // Q5 has no AI Overview; Q1 has one.
    expect(kinds(typical, 5)).toContain("noaio");
    expect(kinds(typical, 1)).not.toContain("noaio");
    // Failed checks per source.
    const failed = FIXTURES.failed_each_source();
    expect(kinds(failed, 7)).toContain("failed:chatgpt");
    expect(kinds(failed, 2)).toContain("failed:google");
    expect(kinds(failed, 1)).not.toContain("failed:chatgpt");
    // No search volume.
    expect(kinds(FIXTURES.no_search_volume(), 1)).toContain("no_volume");
    expect(kinds(typical, 1)).not.toContain("no_volume");
    // No cited sources: an answer whose sources were emptied.
    const noSources = FIXTURES.typical();
    noSources.observations[0] = { ...noSources.observations[0]!, sources: [] };
    expect(kinds(noSources, 1)).toContain("no_sources:chatgpt");
    expect(kinds(typical, 1)).not.toContain("no_sources:chatgpt");
    // No business named: question 3's answers name none.
    const none = FIXTURES.answer_without_business();
    expect(kinds(none, 3)).toContain("no_business:chatgpt");
    expect(kinds(none, 1)).not.toContain("no_business:chatgpt");
  });

  it("the notes print on the question's first page", async () => {
    const { question } = await printed(FIXTURES.typical());
    const six = question(6)[0]!;
    expect(six.querySelector('[data-note="cited"]')!.textContent).toContain(
      "dikutip di jawaban ChatGPT, tetapi namanya tidak disebut",
    );
  });
});
