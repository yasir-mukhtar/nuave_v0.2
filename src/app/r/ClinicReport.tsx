import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import styles from "./clinic-report.module.css";

export type ClinicReportJson = {
  kind: "clinic-v1";
  title: string;
  markdown: string;
};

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
 */
export default function ClinicReport({
  report,
  synthetic,
}: {
  report: ClinicReportJson;
  synthetic: boolean;
}) {
  return (
    <main lang="id" data-saved-report="ready" className={styles.page}>
      {synthetic ? (
        <p className={styles.notice}>
          Laporan uji dari data sintetis berlabel. Ini bukan bukti visibilitas
          klinik mana pun.
        </p>
      ) : null}
      <article className={styles.body}>
        <Markdown
          remarkPlugins={[remarkGfm]}
          disallowedElements={["img", "a"]}
          unwrapDisallowed
          components={{
            table: ({ children }) => (
              <div className={styles.tableWrap}>
                <table>{children}</table>
              </div>
            ),
          }}
        >
          {report.markdown}
        </Markdown>
      </article>
    </main>
  );
}
