// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import ClinicReport, {
  startsNewPage,
  type ClinicReportJson,
} from "./ClinicReport";
import SavedReport from "./SavedReport";

// Spec 032 R-15: a released `fakta` clinic report offers "Download PDF" as the
// two-source report does; its print is the same page, with the appendices
// on new pages. Every other clinic report has no PDF button.

const NIRMALA = readFileSync(
  join(
    process.cwd(),
    "experiments/laporan-konsultan/m5-nirmala-selesai/hasil/laporan.md",
  ),
  "utf8",
);
const report: ClinicReportJson = {
  kind: "clinic-v1",
  title: "AI Visibility Report · Nirmala Dental · Depok",
  markdown: NIRMALA,
};
const buttons = () => screen.queryAllByRole("button", { name: "Download PDF" });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.location.hash = "";
});

describe("the clinic report page", () => {
  it("draws the Nirmala report: its tables, and both appendices marked to start a new page", () => {
    const { container } = render(
      <ClinicReport report={report} synthetic={false} />,
    );
    expect(container.querySelector('[data-saved-report="ready"]')).not.toBe(
      null,
    );
    expect(container.querySelectorAll("table").length).toBeGreaterThan(3);
    expect(
      [...container.querySelectorAll("h2[data-new-page]")].map((h) =>
        h.textContent?.slice(0, 11),
      ),
    ).toEqual(["Lampiran A.", "Lampiran B."]);
    // A <br> in a table header is a line break, not the text "<br>".
    expect(container.querySelector("table")?.textContent).not.toContain("<br>");
    expect(container.querySelector("th br")).not.toBeNull();
    // No PDF without the server PDF.
    expect(buttons()).toEqual([]);
  });

  it("only appendices start a new page", () => {
    expect(startsNewPage("Lampiran A. Cara kerja audit ini")).toBe(true);
    expect(startsNewPage("1. Jawaban singkat")).toBe(false);
    expect(startsNewPage("Hal 1. Lampirkan harga")).toBe(false);
  });

  it("Download PDF asks for the server PDF once, and a failure offers Coba lagi", async () => {
    vi.spyOn(window, "print").mockImplementation(() => {});
    const download = vi
      .fn<() => Promise<"saved" | "print" | "failed">>()
      .mockResolvedValueOnce("failed")
      .mockResolvedValueOnce("saved");
    render(
      <ClinicReport
        report={report}
        synthetic={false}
        onDownloadPdf={download}
      />,
    );
    expect(buttons()).toHaveLength(2);
    await userEvent.click(buttons()[0]!);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "PDF belum bisa dibuat. Coba lagi",
    );
    await userEvent.click(screen.getByRole("button", { name: "Coba lagi" }));
    expect(download).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(window.print).not.toHaveBeenCalled();
  });
});

describe("the saved report page passes the PDF only for a released fakta report", () => {
  async function opened(via: "link" | "print", pdf: boolean | undefined) {
    window.location.hash = via === "link" ? "S".repeat(32) : "P".repeat(43);
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              report,
              synthetic: false,
              ...(pdf === undefined ? {} : { pdf }),
            }),
            { status: 200 },
          ),
      ),
    );
    const { container } = render(<SavedReport via={via} designed />);
    await waitFor(() =>
      expect(
        container.querySelector('[data-saved-report="ready"]'),
      ).not.toBeNull(),
    );
    return buttons().length;
  }

  it("the link page shows Download PDF when the server offers it", async () => {
    expect(await opened("link", true)).toBe(2);
  });

  it("no button for any other clinic report, nor on the page Browser Run prints", async () => {
    expect(await opened("link", undefined)).toBe(0);
    cleanup();
    expect(await opened("print", true)).toBe(0);
  });
});
