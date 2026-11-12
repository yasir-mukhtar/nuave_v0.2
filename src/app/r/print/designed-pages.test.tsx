// @vitest-environment jsdom
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FIXTURES,
  reportFixture,
  type FixtureName,
} from "@/lib/report-pdf/fixtures.test-helper";
import { verdictFromConclusion } from "@/app/audit/report/report-v2-data";
import { pdfInput, reportPdfPages } from "@/lib/report-pdf/page-list";
import type { SavedReportData } from "@/lib/audit/customer-evidence-export";

// next/font is a build-time loader; here each PDF font is a family name.
vi.mock("@/app/fonts", () => ({
  REPORT_FONTS: ["serifX", "sansX", "labelX", "codeX"].map((name) => ({
    style: { fontFamily: `'${name}'` },
    variable: `var-${name}`,
  })),
}));

import DesignedReport from "./DesignedReport";

// Spec 024 Part 2: the report pages from saved data (AC-S1 to AC-S8, and
// AC-G3 for these pages). Pages are rendered as the print page renders
// them; layout (nothing outside its box) is checked in the browser by
// tests/e2e/report-pdf-frame.spec.ts on every fixture.

// Every PDF font has loaded, so the pages render (F-08) once the appendix is
// measured (L-05; jsdom measures 0, so each question is one page).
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

const NAMES = Object.keys(FIXTURES) as FixtureName[];

async function printed(data: SavedReportData) {
  const { container } = render(<DesignedReport data={data} />);
  await waitFor(() =>
    expect(
      container.querySelector('[data-saved-report="ready"]'),
    ).not.toBeNull(),
  );
  const pages = [...container.querySelectorAll<HTMLElement>("[data-pdf-page]")];
  const of = (kind: string) => pages.filter((p) => p.dataset.kind === kind);
  const text = (el: Element) => (el.textContent ?? "").replace(/\s+/g, " ");
  return { container, pages, of, text, all: text(container) };
}

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

describe("counts on the Part 2 pages (AC-S1, AC-G3)", () => {
  for (const name of NAMES) {
    it(`every count is one source's own, never a sum: ${name}`, async () => {
      const data = FIXTURES[name]();
      const two = pdfInput(data).two_source;
      const { chatgpt, google } = two.counts;
      const { container, all } = await printed(data);
      const denominators: Record<string, number> = {
        chatgpt: chatgpt.completed,
        google_m: google.completed,
        google_z: google.summaries,
      };
      // Each marked count states its own source's denominator.
      for (const el of container.querySelectorAll<HTMLElement>(
        "[data-count]",
      )) {
        const base = el.dataset.count!;
        const of = Number(el.dataset.of);
        expect(of).toBe(denominators[base]);
        const match = squash(el.textContent ?? "").match(/(\d+) dari (\d+)/);
        if (of === 0) expect(el.textContent).toContain("Tidak diuji");
        else expect(Number(match?.[2])).toBe(of);
      }
      // Every "X dari Y" in the PDF's text: Y is a source's own
      // denominator, or the questions a finding cites (its headline, kept
      // under B-05). Position labels ("Temuan 1 dari 5") are not counts.
      const cited = new Set(
        data.report.key_findings.map((f) => f.evidence_prompt_ids.length),
      );
      const allowed = new Set([
        chatgpt.completed,
        google.completed,
        google.summaries,
        ...cited,
      ]);
      const sums = [
        chatgpt.completed + google.completed,
        chatgpt.completed + google.summaries,
        chatgpt.named + google.named,
        chatgpt.failed + google.failed,
      ].filter((n) => !allowed.has(n));
      for (const m of all.matchAll(/(\d+) dari (\d+)/g)) {
        if (/(Temuan|Langkah) $/.test(all.slice(0, m.index))) continue;
        const [x, y] = [Number(m[1]), Number(m[2])];
        expect(allowed, `${m[0]}`).toContain(y);
        expect(sums).not.toContain(y);
        expect(x).toBeLessThanOrEqual(y);
      }
      expect(two.counts.failed === chatgpt.failed + google.failed).toBe(true);
      expect(all).not.toMatch(
        new RegExp(`\\b${two.counts.failed} pemeriksaan`),
      );
    });
  }
});

describe("the saved fields appear in the PDF (AC-S2)", () => {
  it("verdict, findings, headlines, recommendations, reasons, takeaways, topic names, the first plan step", async () => {
    const data = FIXTURES.maximum();
    const { all } = await printed(data);
    const w = data.report.two_source_writing!;
    const expected = [
      w.verdict,
      w.plan[0]!.text,
      ...w.competitor_reasons.slice(0, 5).map((r) => r.reason),
      ...w.takeaways.flatMap((t) => [t.title, t.text]),
      ...data.report.key_findings.flatMap((f) => [
        f.title,
        ...(f.headline ? [f.headline.number, f.headline.caption] : []),
      ]),
      ...data.report.priorities.map((p) => p.action),
      ...data.report.two_source!.topics_missing.map((t) => t.topic),
    ];
    for (const text of expected) expect(all).toContain(squash(text));
    // Long texts are spread over continued pages: every piece is printed,
    // and the pieces add up to the saved text.
    const pages = reportPdfPages(pdfInput(data)).pages;
    data.report.key_findings.forEach((f, i) => {
      const pieces = pages
        .filter((p) => p.kind === "temuan" && !p.googleFinding && p.item === i)
        .map((p) => p.text!);
      expect(squash(pieces.join(" "))).toBe(squash(f.explanation));
      for (const piece of pieces) expect(all).toContain(squash(piece));
    });
  });
});

describe("Pesaing (S-04, AC-S3, AC-S6)", () => {
  it("Direkomendasikan shows only on the business's own row, for ChatGPT, and no logo is requested", async () => {
    const { of, container } = await printed(FIXTURES.ten_other_businesses());
    const pesaing = of("pesaing");
    expect(pesaing.length).toBeGreaterThan(0);
    for (const page of pesaing)
      for (const el of page.querySelectorAll("*"))
        if (
          el.children.length === 0 &&
          /direkomendasikan/i.test(el.textContent ?? "")
        ) {
          expect(el.closest("[data-competitor=own]")).not.toBeNull();
          expect(el.textContent).toContain("ChatGPT");
        }
    expect(container.querySelectorAll("img")).toHaveLength(0);
  });

  it("at its budget, with a long name, Pesaing is one page", async () => {
    const { of } = await printed(FIXTURES.pesaing_at_budget());
    expect(of("pesaing")).toHaveLength(1);
  });

  it("at 1.5 times its budget, it continues between rows; nothing is lost or repeated", async () => {
    const data = FIXTURES.pesaing_over_budget();
    const { of, text } = await printed(data);
    const pesaing = of("pesaing");
    expect(pesaing.length).toBeGreaterThan(1);
    expect(text(pesaing[1]!)).toContain("lanjutan");
    const rows = pesaing.flatMap((p) => [
      ...p.querySelectorAll("[data-competitor]"),
    ]);
    const names = rows.map((r) => r.getAttribute("data-name"));
    expect(new Set(names).size).toBe(names.length);
    expect(
      rows.filter((r) => r.getAttribute("data-competitor") === "own"),
    ).toHaveLength(1);
    expect(
      pesaing.flatMap((p) => [...p.querySelectorAll("[data-takeaways]")]),
    ).toHaveLength(1);
    expect(
      pesaing.flatMap((p) => [...p.querySelectorAll("[data-rarer]")]),
    ).toHaveLength(1);
  });
});

describe("Temuan (S-03, AC-S4, AC-S5)", () => {
  it("a kept headline shows as saved; a finding without one shows no number", async () => {
    const data = FIXTURES.headline_kept();
    const { of, text } = await printed(data);
    const temuan = of("temuan");
    const stats = temuan.map((p) => p.querySelector("[data-finding-stat]"));
    expect(stats[0]).not.toBeNull();
    expect(text(stats[0]!)).toContain("0 dari 2");
    expect(stats.slice(1).every((s) => s === null)).toBe(true);
  });

  it("ten findings and ten recommendations: eleven Temuan and ten Langkah", async () => {
    const { of } = await printed(FIXTURES.ten_and_ten());
    expect(
      of("temuan").filter((p) => p.querySelector("[data-finding]")),
    ).toHaveLength(11);
    expect(
      new Set(
        of("langkah").map((p) =>
          p.querySelector("[data-step]")!.getAttribute("data-step"),
        ),
      ).size,
    ).toBe(10);
    const google = of("temuan").at(-1)!;
    expect(google.querySelector("[data-finding=google]")).not.toBeNull();
    expect(google.querySelector("[data-chips]")).toBeNull();
    expect(google.querySelector("[data-finding-stat]")).toBeNull();
  });
});

describe("Rencana (S-06, AC-S8)", () => {
  it("ten long titles continue onto a lanjutan page between rows, each once, each pointing at its Langkah", async () => {
    const { of, pages } = await printed(FIXTURES.plan_over_budget());
    const rencana = of("rencana");
    expect(rencana.length).toBeGreaterThan(1);
    const rows = rencana.flatMap((p) => [
      ...p.querySelectorAll<HTMLElement>("[data-plan-row]"),
    ]);
    expect(rows.map((r) => r.dataset.planRow)).toEqual(
      Array.from({ length: 10 }, (_, i) => String(i + 1)),
    );
    for (const row of rows) {
      const target = pages[Number(row.dataset.target) - 1]!;
      expect(target.dataset.kind).toBe("langkah");
      expect(
        target.querySelector("[data-step]")!.getAttribute("data-step"),
      ).toBe(row.dataset.planRow);
    }
  });
});

describe("fallbacks (AC-S7)", () => {
  it("a report written before Part B: the verdict comes from the conclusion, and there is no first step", async () => {
    const data = FIXTURES.before_part_b();
    const { of, text } = await printed(data);
    const ringkasan = of("ringkasan")[0]!;
    expect(text(ringkasan)).toContain(
      squash(verdictFromConclusion(data.report.conclusion)),
    );
    expect(ringkasan.querySelector("[data-first-step]")).toBeNull();
  });

  it("a business that is not a clinic says Bisnis Anda, never Klinik Anda", async () => {
    const { all, of, text } = await printed(FIXTURES.non_clinic());
    expect(all).toContain("Bisnis Anda");
    expect(all).not.toContain("Klinik Anda");
    expect(text(of("pesaing")[0]!)).toContain("Bisnis yang disebut");
  });
});

describe("Titik awal (S-09)", () => {
  it("shows today's counts per source, the date and the re-audit advice, and nothing compared", async () => {
    const data = FIXTURES.failed_each_source();
    const { of, text } = await printed(data);
    const start = text(of("titik_awal")[0]!);
    const { chatgpt, google } = pdfInput(data).two_source.counts;
    expect(start).toContain(`${chatgpt.named} dari ${chatgpt.completed}`);
    expect(start).toContain(`${google.named} dari ${google.summaries}`);
    expect(start).toContain("6 November 2026");
    expect(start).toContain("audit ulang");
    expect(start).not.toMatch(/target|naik|turun/i);
  });
});

// Spec 027 AC-B2: a finding of three paragraphs prints as three paragraphs.
describe("a Part B finding's paragraphs (Spec 027 B-04, AC-B2)", () => {
  it("prints three paragraphs as three, in order, on one page", async () => {
    const paragraphs = [
      "ChatGPT menyebut Klinik Contoh A di keempat jawaban tentang bekas jerawat.",
      "Calon pasien yang menanyakan bekas jerawat tidak melihat nama klinik Anda di jawaban itu.",
      "Rekomendasi pertama membahas halaman bekas jerawat.",
    ];
    const data = reportFixture({
      partB: true,
      findings: 3,
      findingParagraphs: 2,
      firstFinding: paragraphs.join("\n\n"),
    });
    const { of } = await printed(data);
    const first = of("temuan").filter(
      (p) =>
        p.querySelector("[data-finding]")?.getAttribute("data-finding") === "1",
    );
    expect(first).toHaveLength(1);
    const printedParagraphs = [
      ...first[0]!.querySelectorAll<HTMLElement>("[data-paragraph]"),
    ].map((el) => squash(el.textContent ?? ""));
    expect(printedParagraphs).toEqual(paragraphs);
  });
});
