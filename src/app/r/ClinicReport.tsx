"use client";

import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  PdfButton,
  PdfFailed,
  useReportPdf,
} from "@/app/audit/report/ReportPdfButton";
import type { DownloadPdf } from "@/app/audit/report/report-pdf";
import styles from "./clinic-report.module.css";

export type OverviewMock = {
  query: string;
  paragraphs: string[];
  highlight: string;
};

export type ClinicReportJson = {
  kind: "clinic-v1";
  title: string;
  markdown: string;
  /** Spec 031 L7: the AI Overview mock-up, shown at its marker. */
  overview?: OverviewMock | null;
};

/** The marker the recipe writes where the mock-up goes (recipe-report.ts). */
export const OVERVIEW_MARKER = "[[ringkasan-ai-google]]";

/** Bold (**x**) and the clinic's name (highlighted) in one line of text. */
function inline(text: string, highlight: RegExp) {
  const out: React.ReactNode[] = [];
  text
    .replace(/^[-*]\s+/, "")
    .split(/(\*\*[^*]+\*\*)/)
    .forEach((part, i) => {
      const bold = /^\*\*(.+)\*\*$/.exec(part);
      const body = bold ? bold[1] : part;
      // matchAll, not split: a name pattern with its own brackets would add
      // pieces to a split and shift the highlighting.
      const pieces: React.ReactNode[] = [];
      let at = 0;
      for (const m of body.matchAll(highlight)) {
        if (!m[0]) continue;
        const start = m.index ?? 0;
        if (start > at) pieces.push(body.slice(at, start));
        pieces.push(
          <mark key={start} className={styles.mark}>
            {m[0]}
          </mark>,
        );
        at = start + m[0].length;
      }
      if (at < body.length) pieces.push(body.slice(at));
      out.push(bold ? <b key={i}>{pieces}</b> : <span key={i}>{pieces}</span>);
    });
  return out;
}

/** Spec 031 / Yasir 2026-12-04: a mock-up of the Google page, so the reader
 * sees where the AI Overview sits. The text is the saved AI Overview. */
export function OverviewMockup({ mock }: { mock: OverviewMock }) {
  let highlight: RegExp;
  try {
    highlight = new RegExp(`${mock.highlight}[^,.<*]*`, "gi");
  } catch {
    highlight = /$^/g;
  }
  return (
    <figure
      className={styles.mock}
      aria-label="Tiruan tampilan Ringkasan AI Google"
    >
      <div className={styles.mockSearch}>{mock.query}</div>
      <div className={styles.mockBox}>
        <span className={styles.mockLabel}>Ringkasan AI Google</span>
        <p className={styles.mockHead}>✦ Ringkasan AI</p>
        {mock.paragraphs.map((p, i) =>
          p
            .split("\n")
            .filter((l) => l.trim())
            .map((line, j) => (
              <p key={`${i}-${j}`} className={styles.mockText}>
                {inline(line, highlight)}
              </p>
            )),
        )}
      </div>
      <figcaption className={styles.mockCaption}>
        Tiruan tampilan. Isinya disalin dari Ringkasan AI Google untuk pencarian
        &ldquo;{mock.query}&rdquo;.
      </figcaption>
    </figure>
  );
}

/** The appendices ("Lampiran A. ...") start a new page on paper. */
export function startsNewPage(heading: string): boolean {
  return /^Lampiran\b/i.test(heading.trim());
}

/** A `<br>` the writer put in a table cell (GFM has no other line break
 * there) is shown as a line break, not as the text "<br>". Raw HTML is
 * otherwise never rendered. */
export function withBreaks(children: React.ReactNode): React.ReactNode {
  const parts = Array.isArray(children) ? children : [children];
  return parts.flatMap((part, i) =>
    typeof part === "string"
      ? part
          .split(/<br\s*\/?>/i)
          .flatMap((text, j) =>
            j === 0 ? [text] : [<br key={`${i}-${j}`} />, text],
          )
      : [part],
  );
}

/** The plain text of a heading's children. */
export function textOf(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return `${node}`;
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (node && typeof node === "object" && "props" in node)
    return textOf(
      (node as { props: { children?: React.ReactNode } }).props.children,
    );
  return "";
}

export function isClinicReport(report: unknown): report is ClinicReportJson {
  const r = report as Partial<ClinicReportJson> | null;
  return r?.kind === "clinic-v1" && typeof r.markdown === "string";
}

/**
 * Spec 029 R-17: the new clinic report as plain, well-ordered text: headings,
 * paragraphs, lists and tables, readable on a phone. The design pass comes
 * later. Links and images are shown as text, never loaded.
 *
 * Required in the design pass (Yasir, 2026-12-01, DECISION_LOG): the final
 * report shows a screenshot or a realistic illustration of a Google search
 * page that marks where the AI Overview ("ringkasan AI Google") appears, and
 * the same for the Google map ("peta Google").
 *
 * Spec 032 R-15: a released `fakta` report offers "Download PDF" (the server
 * PDF, as on the two-source report). The PDF is this same page printed: the
 * `@media print` styles in clinic-report.module.css lay it out on portrait
 * A4 (`clinicPdfRequest`), and the buttons are not printed.
 */
export default function ClinicReport({
  report,
  synthetic,
  onDownloadPdf,
}: {
  report: ClinicReportJson;
  synthetic: boolean;
  /** The server PDF; only a released `fakta` report has one. Without it
   * there is no PDF button. */
  onDownloadPdf?: DownloadPdf;
}) {
  const pdf = useReportPdf(onDownloadPdf);
  const pdfBar = (place: "top" | "end") =>
    onDownloadPdf ? (
      <div className={styles.pdfBar} data-clinic-pdf={place}>
        <PdfButton pdf={pdf} place={place} />
        <PdfFailed pdf={pdf} place={place} />
      </div>
    ) : null;
  return (
    <main lang="id" data-saved-report="ready" className={styles.page}>
      {pdfBar("top")}
      {synthetic ? (
        <p className={styles.notice}>
          Laporan uji dari data sintetis berlabel. Ini bukan bukti visibilitas
          klinik mana pun.
        </p>
      ) : null}
      <article className={styles.body}>
        {report.markdown.split(OVERVIEW_MARKER).map((part, i) => (
          <div key={i}>
            {i > 0 && report.overview ? (
              <OverviewMockup mock={report.overview} />
            ) : null}
            <Markdown
              remarkPlugins={[remarkGfm]}
              disallowedElements={["img", "a"]}
              unwrapDisallowed
              components={{
                h2: ({ children }) => (
                  <h2
                    data-new-page={
                      startsNewPage(textOf(children)) ? "" : undefined
                    }
                  >
                    {children}
                  </h2>
                ),
                th: ({ children }) => <th>{withBreaks(children)}</th>,
                td: ({ children }) => <td>{withBreaks(children)}</td>,
                table: ({ children }) => (
                  <div className={styles.tableWrap}>
                    <table>{children}</table>
                  </div>
                ),
              }}
            >
              {part}
            </Markdown>
          </div>
        ))}
      </article>
      {pdfBar("end")}
    </main>
  );
}
