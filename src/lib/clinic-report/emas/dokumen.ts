/**
 * The gold recipe ("emas"), PR 7a of its port to the engine: the two
 * documents of a gold recipe report as the pages read them, the report and
 * its appendix. The founder decided on 10 and 11 December 2026 that the
 * appendix is a separate file, free, on the same link as the report.
 *
 * This file holds types and plain checks only, so the report pages (client
 * code) can import it without the engine.
 */
import type { OverviewMock } from "../recipe-report";

/** The two documents of one version. */
export type DokumenEmas = "laporan" | "lampiran";
export const DOKUMEN_EMAS: readonly DokumenEmas[] = ["laporan", "lampiran"];

export function dokumenEmas(value: unknown): DokumenEmas | null {
  return value === "laporan" || value === "lampiran" ? value : null;
}

/** The report kind of a gold recipe report. A new kind, so every report
 * saved as `clinic-v1` (fakta, E5, the rules pipeline) is read and drawn
 * exactly as before. */
export const KIND_LAPORAN_V2 = "clinic-v2";
export const KIND_LAMPIRAN_V2 = "clinic-v2-lampiran";

/**
 * The report document. `markdown` is the body alone: it holds no appendix,
 * and the marker `[[ringkasan-ai-google]]` where the mock-up goes.
 * `version` is the full SHA-256 over the title, the body, the mock-up
 * object and the appendix's SHA-256 (`hitungVersi`), so the report names
 * the one appendix that belongs to it.
 */
export type LaporanV2 = {
  kind: typeof KIND_LAPORAN_V2;
  version: string;
  title: string;
  markdown: string;
  overview: OverviewMock | null;
  appendix: { sha256: string };
};

/** The appendix document of the same version. `title` is the report's. */
export type LampiranV2 = {
  kind: typeof KIND_LAMPIRAN_V2;
  version: string;
  title: string;
  markdown: string;
};

const HEX64 = /^[0-9a-f]{64}$/;

function isOverview(value: unknown): value is OverviewMock {
  const o = value as Partial<OverviewMock> | null;
  return (
    !!o &&
    typeof o === "object" &&
    typeof o.query === "string" &&
    typeof o.highlight === "string" &&
    Array.isArray(o.paragraphs) &&
    o.paragraphs.every((p) => typeof p === "string")
  );
}

export function isLaporanV2(value: unknown): value is LaporanV2 {
  const r = value as Partial<LaporanV2> | null;
  return (
    !!r &&
    typeof r === "object" &&
    r.kind === KIND_LAPORAN_V2 &&
    typeof r.version === "string" &&
    HEX64.test(r.version) &&
    typeof r.title === "string" &&
    typeof r.markdown === "string" &&
    (r.overview === null || isOverview(r.overview)) &&
    typeof r.appendix?.sha256 === "string" &&
    HEX64.test(r.appendix.sha256)
  );
}

export function isLampiranV2(value: unknown): value is LampiranV2 {
  const r = value as Partial<LampiranV2> | null;
  return (
    !!r &&
    typeof r === "object" &&
    r.kind === KIND_LAMPIRAN_V2 &&
    typeof r.version === "string" &&
    HEX64.test(r.version) &&
    typeof r.title === "string" &&
    typeof r.markdown === "string"
  );
}
