"use client";

import type { Element, ElementContent, Root, RootContent } from "hast";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  PdfButton,
  PdfFailed,
  useReportPdf,
} from "@/app/audit/report/ReportPdfButton";
import type { DownloadPdf } from "@/app/audit/report/report-pdf";
import type { OverviewMock } from "@/lib/clinic-report/recipe-report";
import {
  OVERVIEW_MARKER,
  OverviewMockup,
  textOf,
  withBreaks,
} from "./ClinicReport";
import styles from "./clinic-report.module.css";

/**
 * Gold recipe port, PR 7a (plan section 4): the pages of a gold recipe
 * ("emas") report, as two documents: the report (`ClinicReportV2`) and its
 * appendix (`ClinicAppendix`). They draw the report kind `clinic-v2` only;
 * every report saved as `clinic-v1` keeps its own component and its own
 * styles (`ClinicReport`), unchanged.
 *
 * What is new for this shape:
 *
 * - "Cara kerja audit ini", up to the next H2, sits in a shaded, bordered
 *   aside;
 * - the one date line under the H1 is small and grey;
 * - footnotes are labelled "Catatan kaki", with no back arrow; links stay
 *   switched off, so an address is plain text that wraps;
 * - the mock-up is drawn at its marker from the version's own object;
 * - the report holds no appendix: each page points to the other.
 *
 * Each document is ONE Markdown text (never split at the marker), so a
 * footnote mark anywhere finds its text at the end.
 */

/** The heading of code's box, as `JUDUL_KOTAK` (fakta-rakit.ts) has it
 * without its "## ". Kept here so the page does not load the engine; a
 * test holds the two together. */
export const JUDUL_KOTAK_HALAMAN = "Cara kerja audit ini";

/** The one date line under the title ("Audit 5 Desember 2026"), as the
 * assembly writes it (`barisTanggal` in fakta-rakit.ts). */
export const BARIS_TANGGAL_HALAMAN =
  /^(?:Audit|Diperiksa|Tanggal audit)\b[^\n]{0,80}\b\d{4}\b[^\n]{0,40}$/i;

/** How the appendix opens one question's answers (`appendixB`). */
const AWAL_PERTANYAAN = "Pertanyaan:";

const isElement = (node: RootContent | ElementContent): node is Element =>
  node.type === "element";

function hastText(node: RootContent | ElementContent): string {
  if (node.type === "text") return node.value;
  return isElement(node) ? node.children.map(hastText).join("") : "";
}

/** The report's shape, marked on the tree: the date line, the box and the
 * mock-up's own paragraph. */
export function rehypeLaporan() {
  return (tree: Root) => {
    const kids = tree.children;
    const h1 = kids.findIndex((n) => isElement(n) && n.tagName === "h1");
    const h2 = kids.findIndex(
      (n, i) => i > h1 && isElement(n) && n.tagName === "h2",
    );
    if (h1 >= 0) {
      const date = kids
        .slice(h1 + 1, h2 < 0 ? undefined : h2)
        .find(
          (n) =>
            isElement(n) &&
            n.tagName === "p" &&
            BARIS_TANGGAL_HALAMAN.test(hastText(n).trim()),
        );
      if (date && isElement(date))
        date.properties = { ...date.properties, "data-audit-date": "" };
    }
    const from = kids.findIndex(
      (n) =>
        isElement(n) &&
        n.tagName === "h2" &&
        hastText(n).trim() === JUDUL_KOTAK_HALAMAN,
    );
    if (from >= 0) {
      // The box ends at the next H2, or at the footnotes when no H2
      // follows.
      const next = kids.findIndex(
        (n, i) =>
          i > from &&
          isElement(n) &&
          (n.tagName === "h2" || n.tagName === "section"),
      );
      const to = next < 0 ? kids.length : next;
      kids.splice(from, to - from, {
        type: "element",
        tagName: "aside",
        properties: { "data-front-box": "" },
        children: kids.slice(from, to) as ElementContent[],
      });
    }
  };
}

/** The appendix's shape: each question's line becomes a heading, so the
 * reader can jump to it and the PDF's bookmarks list every question (the
 * proof print reads them, `masalahPdf`). */
export function rehypeLampiran() {
  return (tree: Root) => {
    for (const n of tree.children) {
      if (!isElement(n) || n.tagName !== "p") continue;
      const first = n.children[0];
      if (
        first &&
        isElement(first) &&
        first.tagName === "strong" &&
        hastText(first).trim() === AWAL_PERTANYAAN
      ) {
        n.tagName = "h5";
        n.properties = { ...n.properties, "data-question": "" };
      }
    }
  };
}

/** Footnotes in the report's own words: the label is a heading the reader
 * sees, and the back link (which would be left as a lone arrow, since
 * links are switched off) has no content. */
const FOOTNOTES = {
  footnoteLabel: "Catatan kaki",
  footnoteLabelTagName: "h2",
  footnoteLabelProperties: {},
  footnoteBackContent: () => [],
  footnoteBackLabel: "Kembali ke teks",
};

/** How a page leads to the other document: a link that carries the same
 * link secret (the customer's pages), or a callback (the founder's
 * preview, which has no link at all). Absent on the printed page. */
export type OtherDocument = { href: string } | { onOpen: () => void };

function OtherLink({
  other,
  children,
}: {
  other: OtherDocument;
  children: React.ReactNode;
}) {
  return "href" in other ? (
    <a className={styles.otherLink} href={other.href} rel="noreferrer">
      {children}
    </a>
  ) : (
    <button type="button" className={styles.otherLink} onClick={other.onOpen}>
      {children}
    </button>
  );
}

const table = {
  th: ({ children }: { children?: React.ReactNode }) => (
    <th>{withBreaks(children)}</th>
  ),
  td: ({ children }: { children?: React.ReactNode }) => (
    <td>{withBreaks(children)}</td>
  ),
  table: ({ children }: { children?: React.ReactNode }) => (
    <div className={styles.tableWrap}>
      <table>{children}</table>
    </div>
  ),
};

function Frame({
  doc,
  synthetic,
  onDownloadPdf,
  nav,
  children,
}: {
  doc: "laporan" | "lampiran";
  synthetic: boolean;
  onDownloadPdf?: DownloadPdf;
  nav: (place: "top" | "end") => React.ReactNode;
  children: React.ReactNode;
}) {
  const pdf = useReportPdf(onDownloadPdf);
  const bar = (place: "top" | "end") => {
    const link = nav(place);
    if (!link && !onDownloadPdf) return null;
    return (
      <div className={styles.docBar} data-clinic-bar={place}>
        <div className={styles.docNav}>{link}</div>
        {onDownloadPdf ? (
          <div className={styles.docPdf} data-clinic-pdf={place}>
            <PdfButton pdf={pdf} place={place} />
            <PdfFailed pdf={pdf} place={place} />
          </div>
        ) : null}
      </div>
    );
  };
  return (
    <main
      lang="id"
      data-saved-report="ready"
      data-clinic-doc={doc}
      className={`${styles.page} ${styles.v2}`}
    >
      {bar("top")}
      {synthetic ? (
        <p className={styles.notice}>
          Laporan uji dari data sintetis berlabel. Ini bukan bukti visibilitas
          klinik mana pun.
        </p>
      ) : null}
      {children}
      {bar("end")}
    </main>
  );
}

/** The report document of a gold recipe report. */
export default function ClinicReportV2({
  report,
  synthetic,
  onDownloadPdf,
  appendix,
}: {
  report: { markdown: string; overview: OverviewMock | null };
  synthetic: boolean;
  /** The server PDF of the report; without it there is no PDF button. */
  onDownloadPdf?: DownloadPdf;
  /** How the reader opens the appendix. */
  appendix?: OtherDocument;
}) {
  return (
    <Frame
      doc="laporan"
      synthetic={synthetic}
      onDownloadPdf={onDownloadPdf}
      nav={(place) =>
        appendix ? (
          <p>
            {place === "top"
              ? "Semua pertanyaan dan jawaban AI ada di lampiran. "
              : "Jawaban AI selengkapnya ada di lampiran. "}
            <OtherLink other={appendix}>Buka lampiran</OtherLink>
          </p>
        ) : null
      }
    >
      <article className={styles.body}>
        <Markdown
          remarkPlugins={[remarkGfm]}
          rehypePlugins={[rehypeLaporan]}
          remarkRehypeOptions={FOOTNOTES}
          disallowedElements={["img", "a"]}
          unwrapDisallowed
          components={{
            ...table,
            p: ({ children, node: _node, ...rest }) => {
              void _node;
              return textOf(children).trim() === OVERVIEW_MARKER ? (
                report.overview ? (
                  <OverviewMockup mock={report.overview} />
                ) : null
              ) : (
                <p {...rest}>{children}</p>
              );
            },
          }}
        >
          {report.markdown}
        </Markdown>
      </article>
    </Frame>
  );
}

/** The appendix document of a gold recipe report: every question and
 * answer, as its own page and its own file. */
export function ClinicAppendix({
  appendix,
  synthetic,
  onDownloadPdf,
  report,
}: {
  appendix: { title: string; markdown: string };
  synthetic: boolean;
  /** The server PDF of the appendix. */
  onDownloadPdf?: DownloadPdf;
  /** How the reader goes back to the report. */
  report?: OtherDocument;
}) {
  return (
    <Frame
      doc="lampiran"
      synthetic={synthetic}
      onDownloadPdf={onDownloadPdf}
      nav={() =>
        report ? (
          <p>
            <OtherLink other={report}>Kembali ke laporan</OtherLink>
          </p>
        ) : null
      }
    >
      <article className={styles.body}>
        <p className={styles.appendixOf}>
          Lampiran untuk laporan
          <br />
          <span>{appendix.title}</span>
        </p>
        <Markdown
          remarkPlugins={[remarkGfm]}
          rehypePlugins={[rehypeLampiran]}
          remarkRehypeOptions={FOOTNOTES}
          disallowedElements={["img", "a"]}
          unwrapDisallowed
          components={table}
        >
          {appendix.markdown}
        </Markdown>
      </article>
    </Frame>
  );
}
