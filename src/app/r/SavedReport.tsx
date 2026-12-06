"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AuditNotice } from "@/components/product/AuditNotice";
import { Button } from "@/components/ui/button";
import ReportView from "@/app/audit/ReportView";
import { CorrectionNotice } from "@/app/audit/report/CorrectionNotice";
import ClinicReport, {
  isClinicReport,
  type ClinicReportJson,
} from "./ClinicReport";
import { downloadReportPdf } from "@/app/audit/report/report-pdf";
import { buildReportPresentation } from "@/lib/audit/report-presentation";
import {
  savedReportEvidence,
  type SavedReportData,
} from "@/lib/audit/customer-evidence-export";

// Spec 024 F-04: the designed PDF body, loaded only by the print page, so the
// private report page does not carry it.
const DesignedReport = dynamic(() => import("./print/DesignedReport"));

type View =
  | { kind: "loading" }
  | { kind: "ready"; data: SavedReportData }
  /** Spec 029: a new-pipeline clinic report. */
  | {
      kind: "clinic";
      report: ClinicReportJson;
      synthetic: boolean;
      /** Spec 032 R-15: a released `fakta` report has a server PDF. */
      pdf: boolean;
    }
  | { kind: "unavailable" }
  | { kind: "later" };

/**
 * Spec 016 R-24/R-26: the private report page. It reads the secret from the
 * URL fragment, POSTs it in a body to the report-data route, and shows the same
 * report, PDF and JSON buttons as before. Nothing is kept in the browser.
 *
 * Spec 021 Part P: "Download PDF" asks the server for the PDF with the same
 * secret. `via="print"` is the page Browser Run opens (`/r/print`): its
 * fragment is a single-use print code, never the link secret.
 */
export default function SavedReport({
  via = "link",
  designed = false,
}: {
  via?: "link" | "print";
  /** Spec 024: the print page's designed body (always, since L-07). A report
   * saved before Spec 018 keeps today's print (AC-F9). */
  designed?: boolean;
}) {
  const [view, setView] = useState<View>({ kind: "loading" });
  const secret = useRef("");
  const downloadPdf = useCallback(() => downloadReportPdf(secret.current), []);

  // Bumped by the retry button to read the page's fragment again.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function open() {
      // A missing or odd fragment is sent as it is: the server answers with the
      // same "not available" it gives for any wrong secret.
      const code = window.location.hash.replace(/^#/, "");
      if (via === "link") secret.current = code;
      try {
        const response = await fetch("/api/report", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            via === "link" ? { secret: code } : { print_token: code },
          ),
          cache: "no-store",
          referrerPolicy: "no-referrer",
          signal: controller.signal,
        });
        if (response.status === 404) {
          setView({ kind: "unavailable" });
          return;
        }
        if (!response.ok) {
          setView({ kind: "later" });
          return;
        }
        const data = (await response.json()) as SavedReportData & {
          pdf?: unknown;
        };
        if (isClinicReport(data?.report)) {
          setView({
            kind: "clinic",
            report: data.report,
            synthetic: data.synthetic === true,
            pdf: data.pdf === true,
          });
          return;
        }
        if (
          !data?.report ||
          !data.context ||
          !Array.isArray(data.observations)
        ) {
          setView({ kind: "later" });
          return;
        }
        setView({ kind: "ready", data });
      } catch {
        if (!controller.signal.aborted) setView({ kind: "later" });
      }
    }
    void open();
    return () => controller.abort();
  }, [attempt, via]);

  if (view.kind === "clinic")
    return (
      <ClinicReport
        report={view.report}
        synthetic={view.synthetic}
        onDownloadPdf={via === "link" && view.pdf ? downloadPdf : undefined}
      />
    );

  if (view.kind === "ready") {
    const { data } = view;
    // G-01: a report the web page would show as unavailable (its saved
    // evidence does not check out) keeps today's print, which falls back
    // the same way.
    if (
      designed &&
      via === "print" &&
      data.report.two_source &&
      buildReportPresentation(data.report, data.observations).status === "ready"
    )
      return <DesignedReport data={data} />;
    const downloadJson = () => {
      const evidence = savedReportEvidence(data);
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(evidence, null, 2)], {
          type: "application/json",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "nuave-audit-evidence.json";
      link.click();
      URL.revokeObjectURL(url);
    };
    const synthetic = data.synthetic ? (
      <AuditNotice tone="info" title="Audit uji — jawaban sintetis">
        Laporan ini dihasilkan dari jawaban sintetis berlabel untuk menguji
        alurnya. Ini bukan bukti visibilitas {data.context.identity.name}.
      </AuditNotice>
    ) : null;
    // Spec 026 C-03: a corrected report's one line, after the synthetic
    // notice when both show (as on the PDF's cover).
    const correction = data.correction ? (
      <CorrectionNotice correction={data.correction} />
    ) : null;
    return (
      <main lang="id" data-saved-report="ready">
        <ReportView
          report={data.report}
          brief={data.context}
          observations={data.observations}
          onDownloadJson={downloadJson}
          onDownloadPdf={via === "link" ? downloadPdf : undefined}
          // Spec 021 C-03: no logo requests for a synthetic report or in the
          // copy Browser Run prints.
          showLogos={via === "link" && !data.synthetic}
          previewNotice={
            synthetic && correction ? (
              <div className="grid gap-3">
                {synthetic}
                {correction}
              </div>
            ) : (
              (synthetic ?? correction)
            )
          }
        />
      </main>
    );
  }

  if (view.kind === "loading") {
    return (
      <main
        lang="id"
        className="mx-auto max-w-3xl px-5 py-14"
        data-saved-report="loading"
      >
        <p role="status" className="type-copy">
          Membuka laporan…
        </p>
      </main>
    );
  }

  if (view.kind === "later") {
    return (
      <main
        lang="id"
        className="mx-auto grid max-w-3xl gap-4 px-5 py-14"
        data-saved-report="later"
      >
        <h1 className="type-heading-lg">Laporan belum bisa dibuka sekarang.</h1>
        <p className="type-copy">Coba lagi dalam beberapa saat.</p>
        <Button
          className="w-fit"
          onClick={() => {
            setView({ kind: "loading" });
            setAttempt((value) => value + 1);
          }}
        >
          Coba lagi
        </Button>
      </main>
    );
  }

  // The not-available page: no business name, no reason (R-27).
  return (
    <main
      lang="id"
      className="mx-auto max-w-3xl px-5 py-14"
      data-saved-report="unavailable"
    >
      <h1 className="type-heading-lg">Laporan ini tidak tersedia.</h1>
    </main>
  );
}
