/**
 * Spec 029 R-01: what a new-pipeline order saves as its intake. The marker
 * `pipeline` sends the order to the clinic steps; orders without it run the
 * current flow unchanged (AC-04).
 */
import { clinicArea, type ClinicArea } from "./areas";

export const CLINIC_PIPELINE = "clinic-v1";

export type ClinicIntake = {
  pipeline: typeof CLINIC_PIPELINE;
  /** The clinic's name as entered. */
  name: string;
  /** The normalized site address the order was made from. */
  website: string;
  area: ClinicArea;
  /** Spec 031: "e5" makes the report the E5 way; absent keeps Spec 030. */
  recipe?: "e5";
  /** Spec 031 ISIAN part A, when the customer answered it. */
  answers?: IntakeAnswers;
};

/** Spec 031 ISIAN A1: the services a customer can pick (at most two). */
export const INTAKE_SERVICES = [
  "Scaling",
  "Behel",
  "Implan",
  "Veneer",
  "Bleaching",
  "Gigi anak",
  "Cabut gigi bungsu",
] as const;

/** Spec 031 ISIAN A2: what the customer is weighing. */
export const INTAKE_DECISIONS = [
  "Membuat promo atau diskon",
  "Memasang iklan",
  "Memperbarui halaman layanan di situs",
  "Mendaftar di marketplace kesehatan",
  "Mengumpulkan ulasan Google",
] as const;

export type IntakeAnswers = {
  /** At most two, from `INTAKE_SERVICES`. */
  services: string[];
  decision?: { choice: string; note?: string };
};

/** Spec 031 ISIAN: the answers as given, kept only when valid. A note
 * longer than 300 characters is cut; one that looks like personal or
 * medical data is dropped (the caller checks it). */
export function readIntakeAnswers(value: unknown): IntakeAnswers | undefined {
  const v = value as { services?: unknown; decision?: unknown } | null;
  if (!v || typeof v !== "object") return undefined;
  const services = Array.isArray(v.services)
    ? [
        ...new Set(
          v.services.filter((s): s is string =>
            (INTAKE_SERVICES as readonly string[]).includes(s as string),
          ),
        ),
      ].slice(0, 2)
    : [];
  const d = v.decision as { choice?: unknown; note?: unknown } | undefined;
  const decision =
    d &&
    typeof d.choice === "string" &&
    (INTAKE_DECISIONS as readonly string[]).includes(d.choice)
      ? {
          choice: d.choice,
          ...(typeof d.note === "string" && d.note.trim()
            ? { note: d.note.trim().slice(0, 300) }
            : {}),
        }
      : undefined;
  if (!services.length && !decision) return undefined;
  return { services, ...(decision ? { decision } : {}) };
}

/** The answers as the lines the investigator reads (not evidence). */
export function intakeAnswersText(
  answers: IntakeAnswers | undefined,
  area: string,
): string {
  if (!answers) return "";
  const lines = ["Bagian A (formulir pesanan):"];
  lines.push(
    answers.services.length
      ? `- Layanan yang ingin lebih sering ditemukan calon pasien di ${area}: ${answers.services.join(", ")}.`
      : "- Layanan yang ingin didorong: belum ada prioritas.",
  );
  if (answers.decision)
    lines.push(
      `- Yang sedang dipertimbangkan: ${answers.decision.choice}.${answers.decision.note ? ` Catatan: "${answers.decision.note}"` : ""}`,
    );
  return lines.join("\n");
}

export function clinicIntakeJson(input: {
  name: string;
  website: string;
  area: ClinicArea;
  recipe?: "e5";
  answers?: IntakeAnswers;
}): string {
  const intake: ClinicIntake = { pipeline: CLINIC_PIPELINE, ...input };
  return JSON.stringify(intake);
}

/** The order's clinic intake, or null for any other order. */
export function parseClinicIntake(
  intakeJson: string | null | undefined,
): ClinicIntake | null {
  if (!intakeJson) return null;
  let value: unknown;
  try {
    value = JSON.parse(intakeJson);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  if (v.pipeline !== CLINIC_PIPELINE) return null;
  const area = clinicArea((v.area as { key?: unknown } | undefined)?.key);
  if (
    !area ||
    typeof v.name !== "string" ||
    !v.name.trim() ||
    typeof v.website !== "string" ||
    !v.website
  )
    return null;
  return {
    pipeline: CLINIC_PIPELINE,
    name: v.name,
    website: v.website,
    area,
    ...(v.recipe === "e5" ? { recipe: "e5" as const } : {}),
    ...(readIntakeAnswers(v.answers)
      ? { answers: readIntakeAnswers(v.answers) }
      : {}),
  };
}

export function isClinicOrder(order: { intake_json?: string | null }): boolean {
  return parseClinicIntake(order.intake_json) !== null;
}
