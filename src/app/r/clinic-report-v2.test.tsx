// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  BARIS_TANGGAL,
  JUDUL_KOTAK,
  JUDUL_LAMPIRAN,
} from "@/lib/clinic-report/fakta-rakit";
import { judulPertanyaan } from "@/lib/clinic-report/emas/bukti-pdf";
import type { LampiranV2, LaporanV2 } from "@/lib/clinic-report/emas/dokumen";
import { barisPertanyaan } from "@/lib/clinic-report/emas/versi";
import ClinicReport from "./ClinicReport";
import ClinicReportV2, {
  BARIS_TANGGAL_HALAMAN,
  ClinicAppendix,
  JUDUL_KOTAK_HALAMAN,
} from "./ClinicReportV2";
import SavedReport from "./SavedReport";

// Gold recipe port, PR 7a, part B (plan section 4): the page for the new
// report kind `clinic-v2`, a gold recipe report as two documents. The old
// kind `clinic-v1` (fakta, E5, the rules pipeline) is drawn exactly as
// before: its markup and its styles are pinned to what the commit before
// this PR gave.

const VERSI = "a".repeat(64);
const SECRET = "S".repeat(32);

/** A report in the gold recipe's shape: the date line, the box up to
 * section 1, a footnote marked BEFORE the mock-up's marker, a table, a
 * link and an image (both switched off), and the footnotes at the end. */
const ISI = [
  "# Klinik Contoh jarang disebut AI di Depok",
  "",
  "Audit 5 Desember 2026",
  "",
  "Laporan ini menjawab empat hal.[^1]",
  "",
  "## Cara kerja audit ini",
  "",
  "- **Gambaran umum.** Kami menyiapkan 18 pertanyaan.",
  "",
  "### Batasan laporan ini",
  "",
  "- Semua jawaban diambil pada satu hari.",
  "",
  "## 1. Jawaban singkat",
  "",
  "Ringkasan AI Google adalah kotak jawaban yang disusun AI Google.",
  "",
  "[[ringkasan-ai-google]]",
  "",
  "Klinik Contoh disebut di 2 dari 5 jawaban.[^2] Lihat [situsnya](https://klinikcontoh.test/) dan ![logo](https://klinikcontoh.test/logo.png).",
  "",
  "| Pertanyaan | ChatGPT |",
  "|---|---|",
  "| klinik gigi di Depok | 2 dari 5<br>jawaban |",
  "",
  "## 2. Posisi klinik Anda",
  "",
  "Teks bagian dua.",
  "",
  "[^1]: https://beritadepok.test/artikel/klinik-gigi-depok-dengan-alamat-yang-panjang",
  "[^2]: https://klinikcontoh.test/layanan/pasang-behel",
].join("\n");

const laporan: LaporanV2 = {
  kind: "clinic-v2",
  version: VERSI,
  title: "Klinik Contoh jarang disebut AI di Depok",
  markdown: ISI,
  overview: {
    query: "klinik gigi di Depok",
    paragraphs: ["**Klinik Contoh** disebut sebagai pilihan."],
    highlight: "Klinik Contoh",
  },
  appendix: { sha256: "b".repeat(64) },
};

const PERTANYAAN = ["klinik gigi di Depok", "harga behel di Klinik Contoh"];
const lampiran: LampiranV2 = {
  kind: "clinic-v2-lampiran",
  version: VERSI,
  title: laporan.title,
  markdown: [
    JUDUL_LAMPIRAN,
    "",
    "Lampiran ini memuat 2 pertanyaan beserta jawaban ChatGPT.",
    "",
    "### ChatGPT",
    "",
    "#### ChatGPT, putaran 1",
    "",
    ...PERTANYAAN.flatMap((q) => [
      barisPertanyaan(q),
      "",
      "**ChatGPT:**",
      "",
      `Jawaban untuk ${q}, dengan [tautan](https://lain.test/).`,
      "",
      "---",
      "",
    ]),
  ].join("\n"),
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.location.hash = "";
});

describe("the report document of the new kind", () => {
  it("the box is an aside from its heading to the next H2", () => {
    const { container } = render(
      <ClinicReportV2 report={laporan} synthetic={false} />,
    );
    const kotak = container.querySelectorAll("aside[data-front-box]");
    expect(kotak).toHaveLength(1);
    expect(kotak[0].querySelector("h2")).toHaveTextContent(
      "Cara kerja audit ini",
    );
    expect(kotak[0]).toHaveTextContent("Kami menyiapkan 18 pertanyaan.");
    expect(kotak[0]).toHaveTextContent("Batasan laporan ini");
    expect(kotak[0]).toHaveTextContent("Semua jawaban diambil pada satu hari.");
    // Section 1 and everything after it are outside the box.
    expect(kotak[0]).not.toHaveTextContent("Jawaban singkat");
    expect(kotak[0].querySelectorAll("h2")).toHaveLength(1);
    expect(kotak[0].nextElementSibling?.tagName).toBe("H2");
    expect(kotak[0].nextElementSibling).toHaveTextContent("1. Jawaban singkat");
    // The intro before the box is outside it too.
    expect(kotak[0]).not.toHaveTextContent("Laporan ini menjawab empat hal.");
  });

  it("the one date line under the title is marked, and nothing else is", () => {
    const { container } = render(
      <ClinicReportV2 report={laporan} synthetic={false} />,
    );
    const tanggal = container.querySelectorAll("p[data-audit-date]");
    expect(tanggal).toHaveLength(1);
    expect(tanggal[0]).toHaveTextContent(/^Audit 5 Desember 2026$/);
    expect(tanggal[0].previousElementSibling?.tagName).toBe("H1");
  });

  it("footnotes: labelled Catatan kaki, no back arrow, no Footnotes, and a mark before the mock-up finds its text", () => {
    const { container } = render(
      <ClinicReportV2 report={laporan} synthetic={false} />,
    );
    const kaki = container.querySelectorAll("section[data-footnotes]");
    expect(kaki).toHaveLength(1);
    const judul = kaki[0].querySelector("h2")!;
    expect(judul).toHaveTextContent(/^Catatan kaki$/);
    // A heading the reader sees, not one for screen readers only.
    expect(judul.className).not.toContain("sr-only");
    const teks = container.textContent ?? "";
    expect(teks).not.toContain("↩");
    expect(teks).not.toContain("Footnotes");
    expect(teks).not.toContain("Kembali ke teks");
    expect(teks).not.toContain("[^1]");
    expect(teks).not.toContain("[^2]");
    // Both marks are numbers in the text: the first stands before the
    // mock-up's marker, the second after it.
    expect(
      [...container.querySelectorAll("article sup")].map((s) => s.textContent),
    ).toEqual(["1", "2"]);
    const butir = [...kaki[0].querySelectorAll("li")].map((li) =>
      li.textContent?.trim(),
    );
    expect(butir).toEqual([
      "https://beritadepok.test/artikel/klinik-gigi-depok-dengan-alamat-yang-panjang",
      "https://klinikcontoh.test/layanan/pasang-behel",
    ]);
    // The footnotes are after the last section, outside the box.
    expect(kaki[0].closest("aside")).toBeNull();
  });

  it("links and images stay switched off: an address is plain text", () => {
    const { container } = render(
      <ClinicReportV2 report={laporan} synthetic={false} />,
    );
    expect(container.querySelectorAll("article a")).toHaveLength(0);
    expect(container.querySelectorAll("img")).toHaveLength(0);
    expect(container.querySelector("article")).toHaveTextContent(
      "Lihat situsnya dan",
    );
  });

  it("the marker shows the mock-up from the version's own object, once, and no marker is left", () => {
    const { container } = render(
      <ClinicReportV2 report={laporan} synthetic={false} />,
    );
    const tiruan = container.querySelectorAll(
      'figure[aria-label="Tiruan tampilan Ringkasan AI Google"]',
    );
    expect(tiruan).toHaveLength(1);
    expect(tiruan[0]).toHaveTextContent("klinik gigi di Depok");
    expect(tiruan[0].querySelector("mark")).toHaveTextContent("Klinik Contoh");
    // After the paragraph that explains it, before the next one.
    expect(tiruan[0].previousElementSibling).toHaveTextContent(
      "Ringkasan AI Google adalah kotak jawaban",
    );
    expect(tiruan[0].nextElementSibling).toHaveTextContent(
      "Klinik Contoh disebut di 2 dari 5 jawaban.",
    );
    expect(container.textContent).not.toContain("ringkasan-ai-google");
  });

  it("a marker with no object draws nothing, and a held report's quoted block stays a quoted block", () => {
    const tanpa = render(
      <ClinicReportV2
        report={{ ...laporan, overview: null }}
        synthetic={false}
      />,
    );
    expect(tanpa.container.querySelector("figure")).toBeNull();
    expect(tanpa.container.textContent).not.toContain("ringkasan-ai-google");
    cleanup();
    const ditahan = render(
      <ClinicReportV2
        report={{
          markdown: ISI.replace(
            "[[ringkasan-ai-google]]",
            '> **Ringkasan AI Google** untuk pencarian "klinik gigi di Depok"\n>\n> Klinik Contoh disebut.',
          ),
          overview: null,
        }}
        synthetic={false}
      />,
    );
    expect(ditahan.container.querySelector("blockquote")).toHaveTextContent(
      "Ringkasan AI Google untuk pencarian",
    );
  });

  it("tables keep their line breaks, and no heading starts a new page", () => {
    const { container } = render(
      <ClinicReportV2 report={laporan} synthetic={false} />,
    );
    expect(container.querySelector("td br")).not.toBeNull();
    expect(container.querySelector("table")?.textContent).not.toContain("<br>");
    expect(container.querySelector("[data-new-page]")).toBeNull();
    expect(
      container.querySelector('main[data-saved-report="ready"]'),
    ).toHaveAttribute("data-clinic-doc", "laporan");
  });

  it("leads to the appendix: a link on the customer's page, a button in the preview, nothing on paper", async () => {
    const { container } = render(
      <ClinicReportV2
        report={laporan}
        synthetic={false}
        appendix={{ href: `/r/lampiran#${SECRET}` }}
      />,
    );
    const tautan = [...container.querySelectorAll("a")];
    expect(tautan).toHaveLength(2);
    for (const a of tautan) {
      expect(a).toHaveAttribute("href", `/r/lampiran#${SECRET}`);
      expect(a).toHaveTextContent("Buka lampiran");
    }
    // The links are outside the report's own text.
    expect(container.querySelectorAll("article a")).toHaveLength(0);
    cleanup();
    const buka = vi.fn();
    render(
      <ClinicReportV2
        report={laporan}
        synthetic={false}
        appendix={{ onOpen: buka }}
      />,
    );
    expect(document.querySelector("a")).toBeNull();
    await userEvent.click(
      screen.getAllByRole("button", { name: "Buka lampiran" })[0],
    );
    expect(buka).toHaveBeenCalledTimes(1);
    cleanup();
    const cetak = render(<ClinicReportV2 report={laporan} synthetic={false} />);
    expect(cetak.container.querySelector("[data-clinic-bar]")).toBeNull();
    expect(cetak.container.querySelector("a, button")).toBeNull();
  });

  it("Download PDF only with the server PDF, and the synthetic notice only for a synthetic report", () => {
    const { container } = render(
      <ClinicReportV2
        report={laporan}
        synthetic
        onDownloadPdf={async () => "saved"}
      />,
    );
    expect(
      screen.getAllByRole("button", { name: "Download PDF" }),
    ).toHaveLength(2);
    expect(container).toHaveTextContent("Laporan uji dari data sintetis");
    cleanup();
    const biasa = render(<ClinicReportV2 report={laporan} synthetic={false} />);
    expect(screen.queryByRole("button", { name: "Download PDF" })).toBeNull();
    expect(biasa.container).not.toHaveTextContent("data sintetis");
  });

  it("the page's own two constants follow the assembly's", () => {
    expect(JUDUL_KOTAK).toBe(`## ${JUDUL_KOTAK_HALAMAN}`);
    for (const baris of [
      "Audit 5 Desember 2026",
      "Audit 12 Desember 2026",
      "Diperiksa 1 Januari 2027",
    ]) {
      expect(baris.match(BARIS_TANGGAL)).not.toBeNull();
      expect(BARIS_TANGGAL_HALAMAN.test(baris)).toBe(true);
    }
    for (const bukan of [
      "Laporan ini menjawab empat hal.",
      "Audit ini memakai 18 pertanyaan.",
    ])
      expect(BARIS_TANGGAL_HALAMAN.test(bukan)).toBe(false);
  });
});

describe("the appendix document", () => {
  it("names its report, draws every question as a heading, and leads back to the report", () => {
    const { container } = render(
      <ClinicAppendix
        appendix={lampiran}
        synthetic={false}
        report={{ href: `/r#${SECRET}` }}
      />,
    );
    expect(
      container.querySelector('main[data-saved-report="ready"]'),
    ).toHaveAttribute("data-clinic-doc", "lampiran");
    expect(container.querySelector("article")).toHaveTextContent(
      `Lampiran untuk laporan${laporan.title}`,
    );
    expect(container.querySelector("article h2")).toHaveTextContent(
      "Lampiran. Pertanyaan dan jawaban lengkap, per putaran",
    );
    // Each question is a heading, as the proof print reads it.
    expect(
      [...container.querySelectorAll("h5[data-question]")].map(
        (h) => h.textContent,
      ),
    ).toEqual(PERTANYAAN.map(judulPertanyaan));
    // The answers' own labels stay paragraphs, and links stay off.
    expect(container.querySelectorAll("h5")).toHaveLength(2);
    expect(container.querySelectorAll("article a")).toHaveLength(0);
    const kembali = [...container.querySelectorAll("a")];
    expect(kembali).toHaveLength(2);
    for (const a of kembali) {
      expect(a).toHaveAttribute("href", `/r#${SECRET}`);
      expect(a).toHaveTextContent("Kembali ke laporan");
    }
  });

  it("on paper it has no link and no button", () => {
    const { container } = render(
      <ClinicAppendix appendix={lampiran} synthetic={false} />,
    );
    expect(container.querySelector("a, button")).toBeNull();
  });
});

describe("the saved report pages for the two documents", () => {
  type Jawab = { status?: number; body?: unknown };
  function server(jawab: (body: Record<string, unknown>) => Jawab) {
    const spy = vi.fn(async (_url: string, init?: RequestInit) => {
      const j = jawab(
        JSON.parse(String(init?.body)) as Record<string, unknown>,
      );
      return new Response(JSON.stringify(j.body ?? {}), {
        status: j.status ?? 200,
      });
    });
    vi.stubGlobal("fetch", spy);
    return spy;
  }
  const dikirim = (spy: ReturnType<typeof server>) =>
    spy.mock.calls.map(
      ([url, init]) =>
        [url, JSON.parse(String(init?.body))] as [string, unknown],
    );
  const siap = (container: HTMLElement) =>
    waitFor(() =>
      expect(
        container.querySelector('[data-saved-report="ready"]'),
      ).not.toBeNull(),
    );

  it("/r asks as it always did, shows a gold recipe report, and links to the appendix with the same secret", async () => {
    window.location.hash = SECRET;
    const spy = server(() => ({
      body: { report: laporan, synthetic: false, pdf: true },
    }));
    const { container } = render(<SavedReport />);
    await siap(container);
    expect(dikirim(spy)).toEqual([["/api/report", { secret: SECRET }]]);
    expect(container.querySelector("aside[data-front-box]")).not.toBeNull();
    expect(container.querySelector("a")).toHaveAttribute(
      "href",
      `/r/lampiran#${SECRET}`,
    );
    // Download PDF asks for the report's PDF, with the secret alone.
    spy.mockClear();
    await userEvent.click(
      screen.getAllByRole("button", { name: "Download PDF" })[0],
    );
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(dikirim(spy)[0]).toEqual(["/api/report/pdf", { secret: SECRET }]);
  });

  it("/r/lampiran names its document, shows the appendix, and links back with the same secret", async () => {
    window.location.hash = SECRET;
    const spy = server(() => ({
      body: { report: lampiran, synthetic: false, pdf: true },
    }));
    const { container } = render(<SavedReport doc="lampiran" />);
    await siap(container);
    expect(dikirim(spy)).toEqual([
      ["/api/report", { secret: SECRET, doc: "lampiran" }],
    ]);
    expect(container.querySelectorAll("h5[data-question]")).toHaveLength(2);
    expect(container.querySelector("a")).toHaveAttribute(
      "href",
      `/r#${SECRET}`,
    );
    spy.mockClear();
    await userEvent.click(
      screen.getAllByRole("button", { name: "Download PDF" })[0],
    );
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(dikirim(spy)[0]).toEqual([
      "/api/report/pdf",
      { secret: SECRET, doc: "lampiran" },
    ]);
  });

  it("the print pages send the print code with their document, and carry no link and no button", async () => {
    const kode = "P".repeat(43);
    for (const [doc, report, tanda] of [
      ["laporan", laporan, "aside[data-front-box]"],
      ["lampiran", lampiran, "h5[data-question]"],
    ] as const) {
      window.location.hash = kode;
      const spy = server(() => ({ body: { report, synthetic: false } }));
      const { container } = render(<SavedReport via="print" doc={doc} />);
      await siap(container);
      expect(dikirim(spy)).toEqual([
        ["/api/report", { print_token: kode, doc }],
      ]);
      expect(container.querySelector(tanda)).not.toBeNull();
      expect(container.querySelector("a, button")).toBeNull();
      cleanup();
    }
  });

  it("a page made for one document shows nothing else: not the other document, not a report of the old kind", async () => {
    const lama = { kind: "clinic-v1", title: "x", markdown: "# x" };
    for (const [doc, report] of [
      ["lampiran", laporan],
      ["lampiran", lama],
      ["laporan", lampiran],
      ["laporan", lama],
    ] as const) {
      window.location.hash = SECRET;
      server(() => ({ body: { report, synthetic: false } }));
      render(<SavedReport doc={doc} />);
      expect(
        await screen.findByText("Laporan ini tidak tersedia."),
      ).toBeInTheDocument();
      cleanup();
    }
    // And a refusal is the one "not available" page.
    window.location.hash = SECRET;
    server(() => ({ status: 404 }));
    render(<SavedReport doc="lampiran" />);
    expect(
      await screen.findByText("Laporan ini tidak tersedia."),
    ).toBeInTheDocument();
  });
});

describe("the old kind is drawn exactly as before this PR", () => {
  const sha = (s: string) => createHash("sha256").update(s).digest("hex");

  it("the same markup for a clinic-v1 report as the commit before this PR gave", () => {
    const nirmala = readFileSync(
      join(
        process.cwd(),
        "experiments/laporan-konsultan/m5-nirmala-selesai/hasil/laporan.md",
      ),
      "utf8",
    );
    const a = render(
      <ClinicReport
        report={{ kind: "clinic-v1", title: "N", markdown: nirmala }}
        synthetic={false}
      />,
    );
    expect(sha(a.container.innerHTML)).toBe(
      "bffd2ffc12d3eb21caaf07176523d95dafd6857576e74000afd40d809e38121c",
    );
    cleanup();
    // A small report with everything the new kind draws differently: a
    // date line, the box's heading, a footnote, the marker, an appendix.
    const kecil = [
      "# Judul",
      "",
      "Audit 5 Desember 2026",
      "",
      "Kalimat dengan catatan.[^1] Dan [tautan](https://contoh.test/x).",
      "",
      "## Cara kerja audit ini",
      "",
      "- Butir.",
      "",
      "## 1. Jawaban singkat",
      "",
      "Ringkasan AI Google adalah kotak jawaban.",
      "",
      "[[ringkasan-ai-google]]",
      "",
      "| A | B |",
      "|---|---|",
      "| 1<br>2 | 3 |",
      "",
      "## Lampiran A. Cara kerja",
      "",
      "Teks.",
      "",
      "[^1]: https://contoh.test/sumber",
    ].join("\n");
    const b = render(
      <ClinicReport
        report={{
          kind: "clinic-v1",
          title: "K",
          markdown: kecil,
          overview: {
            query: "klinik gigi",
            paragraphs: ["**Klinik Contoh** bagus.\nBaris dua."],
            highlight: "Klinik Contoh",
          },
        }}
        synthetic={true}
        onDownloadPdf={async () => "saved"}
      />,
    );
    expect(sha(b.container.innerHTML)).toBe(
      "8c6b8c19592350a579022d852844e3359498607522b578d6d4c9ea0be564aff5",
    );
    // The old kind keeps its own ways: no aside, no marked date line, and
    // its appendix still starts a new page.
    expect(b.container.querySelector("aside")).toBeNull();
    expect(b.container.querySelector("[data-audit-date]")).toBeNull();
    expect(b.container.querySelector("h2[data-new-page]")).not.toBeNull();
  });

  it("its styles are the same bytes, and every new rule is under the new kind's own class", () => {
    const css = readFileSync(
      join(process.cwd(), "src/app/r/clinic-report.module.css"),
      "utf8",
    );
    const LAMA = 4211;
    expect(sha(css.slice(0, LAMA))).toBe(
      "f59f78bd1df1a9bccf578c25b3e1ba54ecf5c103faa7c204bf43af1e7a551b6d",
    );
    // Every selector added after the old rules begins with a class only
    // the new pages carry.
    const baru = css.slice(LAMA).replace(/\/\*[\s\S]*?\*\//g, "");
    const pemilih = [...baru.matchAll(/(^|\})\s*([^{}@]+?)\s*\{/g)]
      .flatMap((m) => m[2].split(","))
      .map((s) => s.trim())
      .filter(Boolean);
    expect(pemilih.length).toBeGreaterThan(20);
    for (const s of pemilih)
      expect(s, s).toMatch(
        /^\.(v2|docBar|docNav|docPdf|otherLink|appendixOf)\b|^\.body \+ \.docBar$/,
      );
  });

  it("the saved report page still shows a clinic-v1 report with the old component", async () => {
    window.location.hash = SECRET;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              report: { kind: "clinic-v1", title: "x", markdown: ISI },
              synthetic: false,
            }),
            { status: 200 },
          ),
      ),
    );
    const { container } = render(<SavedReport />);
    await waitFor(() =>
      expect(
        container.querySelector('[data-saved-report="ready"]'),
      ).not.toBeNull(),
    );
    expect(container.querySelector("[data-clinic-doc]")).toBeNull();
    expect(container.querySelector("aside")).toBeNull();
    expect(container.querySelector("a")).toBeNull();
  });
});
