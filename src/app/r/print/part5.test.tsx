// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FIXTURES, reportFixture } from "@/lib/report-pdf/fixtures.test-helper";
import { PLAYBOOK_LINES } from "@/lib/audit/report-playbook";
import {
  DECISION,
  MOMENT,
  PLAYBOOK_TAG,
  READING_GUIDE,
} from "@/lib/report-pdf/fixed-text";
import type { SavedReportData } from "@/lib/audit/customer-evidence-export";

vi.mock("@/app/fonts", () => ({
  REPORT_FONTS: ["serifX", "sansX", "labelX", "codeX"].map((name) => ({
    style: { fontFamily: `'${name}'` },
    variable: `var-${name}`,
  })),
}));

import DesignedReport from "./DesignedReport";

// Spec 024 Part 5 with Spec 025 Part A (AC-T1, AC-T2, AC-A10, AC-A11).
// Layout at 1.5 times the budgets is checked in the browser
// (tests/e2e/report-pdf-frame.spec.ts, the phase0 fixtures).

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
  const of = (kind: string) => pages.filter((p) => p.dataset.kind === kind);
  return { container, pages, of };
}

describe("the moment page (A-02 to A-06, AC-T1)", () => {
  it("follows Ringkasan and shows the writer's caption, the businesses, the business's line, the counts and the average", async () => {
    const data = FIXTURES.phase0();
    const { pages, of } = await printed(data);
    const moment = of("saat_bertanya")[0]!;
    expect(pages[pages.indexOf(moment) - 1]!.dataset.kind).toBe("ringkasan");
    const saved = data.report.two_source_writing!.moment!;
    expect(moment.querySelector("[data-caption]")!.textContent).toBe(
      saved.caption,
    );
    expect(
      moment.querySelectorAll("[data-moment-others] li").length,
    ).toBeGreaterThan(0);
    expect(moment.querySelector("[data-moment-clinic]")).not.toBeNull();
    expect(moment.querySelector("[data-counts]")).not.toBeNull();
    expect(moment.querySelector("[data-density]")).not.toBeNull();
    const full = moment.querySelector<HTMLElement>("[data-target]")!;
    const target = pages[Number(full.dataset.target) - 1]!;
    expect(target.dataset.kind).toBe("lampiran_soal");
    expect(full.textContent).toContain(
      MOMENT.fullAnswer(Number(target.dataset.label!.match(/A(\d+)/)![1])),
    );
  });

  it("a report saved before Part A shows the fixed caption (Q-3, AC-A11)", async () => {
    const { of } = await printed(FIXTURES.typical());
    const caption = of("saat_bertanya")[0]!.querySelector("[data-caption]")!;
    expect([
      MOMENT.fallback(false, "klinik"),
      MOMENT.fallback(true, "klinik"),
    ]).toContain(caption.textContent);
  });

  it("no page without an eligible answer (T-03, AC-T2)", async () => {
    const { of } = await printed(reportFixture({ otherBusinesses: 0 }));
    expect(of("saat_bertanya")).toHaveLength(0);
  });
});

describe("tags, decisions, intros and the reading guide (A-07 to A-12)", () => {
  it("each recommendation with an item carries its tags and Rujukan line on Rencana and Langkah (A-10, A-11)", async () => {
    const data = reportFixture({ phase0: { items: [6, undefined, 2] } });
    const { of } = await printed(data);
    const rows = of("rencana").flatMap((p) => [
      ...p.querySelectorAll<HTMLElement>("[data-plan-row]"),
    ]);
    expect(rows[0]!.querySelector("[data-playbook]")!.textContent).toContain(
      PLAYBOOK_LINES[6].by,
    );
    expect(rows[1]!.querySelector("[data-playbook]")).toBeNull();
    const step = of("langkah").find((p) => p.querySelector('[data-step="1"]'))!;
    const basis = step.querySelector("[data-basis]")!;
    expect(basis.textContent).toContain(PLAYBOOK_TAG.basis);
    expect(basis.textContent).toContain(PLAYBOOK_LINES[6].basis);
  });

  it("no Rujukan line links a source the playbook marks as not read directly (AC-A9)", async () => {
    const data = reportFixture({
      phase0: { items: [1, 2, 3, 4, 5, 6] },
      recommendations: 6,
    });
    const { container } = await printed(data);
    const hrefs = [
      ...container.querySelectorAll<HTMLAnchorElement>("[data-basis] a"),
    ].map((a) => a.getAttribute("href"));
    const allowed = new Set(
      Object.values(PLAYBOOK_LINES).flatMap((lines) =>
        lines.links.flatMap((link) => (link.url ? [link.url] : [])),
      ),
    );
    for (const href of hrefs) expect(allowed.has(href!)).toBe(true);
  });

  it("a source the playbook has not read directly is named without a link (AC-A9)", async () => {
    const item = (
      Object.entries(PLAYBOOK_LINES) as [string, (typeof PLAYBOOK_LINES)[1]][]
    ).find(([, lines]) => lines.links.some((link) => !link.url));
    expect(item).toBeDefined();
    const [number, lines] = item!;
    const unlinked = lines.links.find((link) => !link.url)!;
    const { of } = await printed(
      reportFixture({ phase0: { items: [Number(number)] } }),
    );
    const basis = of("langkah")[0]!.querySelector("[data-basis]")!;
    expect(basis.textContent).toContain(unlinked.label);
    for (const a of basis.querySelectorAll("a"))
      expect(a.textContent).not.toBe(unlinked.label);
  });

  it("a report saved before Part A shows no tags, decisions or intros (T-03, AC-T2)", async () => {
    const { container } = await printed(reportFixture({ otherBusinesses: 0 }));
    for (const selector of [
      "[data-playbook]",
      "[data-decision]",
      "[data-intro]",
      "[data-moment]",
    ])
      expect(container.querySelector(selector), selector).toBeNull();
  });

  it("Penutup shows each step's decision (A-07)", async () => {
    const data = FIXTURES.phase0();
    const { of } = await printed(data);
    const decisions = of("penutup").flatMap((p) => [
      ...p.querySelectorAll<HTMLElement>("[data-decision]"),
    ]);
    expect(decisions).toHaveLength(3);
    expect(decisions[0]!.textContent).toContain(DECISION);
    expect(decisions[0]!.textContent).toContain(
      data.report.two_source_writing!.plan[0]!.decision!,
    );
  });

  it("the intros head Pesaing and Celah topik; without them the code headlines stay (A-08, S-08)", async () => {
    const data = FIXTURES.phase0();
    const { of } = await printed(data);
    const intros = data.report.two_source_writing!.intros!;
    expect(
      of("pesaing")[0]!.querySelector('[data-intro="competitors"]')!
        .textContent,
    ).toBe(intros.competitors);
    expect(
      of("celah_topik")[0]!.querySelector('[data-intro="topics"]')!.textContent,
    ).toBe(intros.topics);
    const old = await printed(FIXTURES.typical());
    expect(old.of("pesaing")[0]!.querySelector("[data-intro]")).toBeNull();
  });

  it("Cara membaca shows this order's places and dates and says direkomendasikan is counted only for ChatGPT (AC-A10)", async () => {
    const data = FIXTURES.typical();
    const { of } = await printed(data);
    const page = of("cara_membaca")[0]!.textContent!;
    const two = data.report.two_source!;
    expect(page).toContain(two.places.google.name);
    expect(page).toContain(two.places.chatgpt.name);
    // Spec 027 Q-2: the lines take the subject's noun.
    expect(page).toContain(READING_GUIDE.recommended(two.subject));
    expect(page).toContain(READING_GUIDE.recorded);
    expect(page).toContain(READING_GUIDE.limits);
  });

  // Spec 027 B-10, A-05, Q-2: no internal term on Cara membaca; "Dikutip"
  // reads Part A's meaning only on a report that follows Part A. Q-2's
  // "Masuk daftar sumber" line is not printed: it overflows the page.
  it("Cara membaca carries no internal term (Spec 027 Q-2)", async () => {
    const plain = (await printed(FIXTURES.typical())).of("cara_membaca")[0]!
      .textContent!;
    for (const word of [
      "diputuskan kode",
      "dinilai model AI penulis laporan",
      "Bisnis yang tercatat",
      "Batas audit",
    ])
      expect(plain).not.toContain(word);
    expect(plain).toContain("Cakupan audit");
    expect(plain).not.toContain(READING_GUIDE.listedLabel);
    const listed = FIXTURES.part_b_at_limit();
    const page = (await printed(listed)).of("cara_membaca")[0]!.textContent!;
    // The legend names the state; the guide's line is not printed.
    expect(page).toContain("Masuk daftar sumber, tidak disebut");
    expect(page).not.toContain(
      READING_GUIDE.listed(listed.report.two_source!.subject),
    );
    expect(page).toContain(
      READING_GUIDE.cited(listed.report.two_source!.subject),
    );
    expect(page).toContain("Klinik lain yang disebut");
    // A report saved before Part A keeps its meaning of "Dikutip".
    const older = FIXTURES.typical();
    older.report.two_source!.version = "nuave-two-source-v3";
    const before = (await printed(older)).of("cara_membaca")[0]!.textContent!;
    expect(before).toContain(READING_GUIDE.citedBeforePartA);
  });
});
