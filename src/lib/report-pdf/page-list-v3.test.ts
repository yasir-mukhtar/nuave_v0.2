import { describe, expect, it } from "vitest";
import { PLAYBOOK_LINES } from "@/lib/audit/report-playbook";
import { pdfInput, reportPdfPages, shownPriorities } from "./page-list";
import { FIXTURES, reportFixture } from "./fixtures.test-helper";

describe("Spec 025 Part A: pdfInput's v3 data", () => {
  it("carries a v2 report's writer fields and each recommendation's tags", () => {
    const data = reportFixture({ phase0: { items: [6, undefined, 2, 9] } });
    expect(data.report.two_source_writing?.version).toBe(
      "nuave-two-source-writing-v2",
    );
    const v3 = pdfInput(data).v3!;
    expect(v3.moment).not.toBeNull();
    expect(v3.moment!.caption.kind).toBe("writer");
    expect(v3.decisions.every((decision) => decision !== null)).toBe(true);
    expect(v3.intros.competitors).toMatch(/\.$/);
    expect(v3.tags).toEqual([
      PLAYBOOK_LINES[6],
      null,
      PLAYBOOK_LINES[2],
      PLAYBOOK_LINES[9],
    ]);
    expect(v3.tags).toHaveLength(shownPriorities(data.report).length);
  });

  it("shows the moment with the fallback caption on a report saved before Part A (Q-3, AC-A11)", () => {
    const data = FIXTURES.typical();
    expect(data.report.two_source_writing?.version).toBe(
      "nuave-two-source-writing-v1",
    );
    expect(data.report.two_source_writing?.moment).toBeUndefined();
    const v3 = pdfInput(data).v3!;
    expect(v3.moment).not.toBeNull();
    expect(v3.moment!.caption).toMatchObject({ kind: "fallback" });
    expect(v3.decisions.every((decision) => decision === null)).toBe(true);
    expect(v3.intros).toEqual({ competitors: null, topics: null });
    expect(v3.tags.every((tag) => tag === null)).toBe(true);
  });

  it("shows no counts or average lines without a moment (founder, 2026-11-08)", () => {
    const data = reportFixture({ otherBusinesses: 0 });
    const v3 = pdfInput(data).v3!;
    expect(v3.moment).toBeNull();
    expect(v3.counts).toEqual({ chatgpt: null, google: null });
    expect(v3.density).toEqual({ chatgpt: null, google: null });
  });

  it("changes no page: the page list stays Spec 024's until Part 5's templates", () => {
    const data = reportFixture({ phase0: true });
    const before = reportFixture();
    expect(reportPdfPages(pdfInput(data)).pages.map((p) => p.kind)).toEqual(
      reportPdfPages(pdfInput(before)).pages.map((p) => p.kind),
    );
  });
});
