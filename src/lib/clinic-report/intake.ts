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
};

export function clinicIntakeJson(input: {
  name: string;
  website: string;
  area: ClinicArea;
  recipe?: "e5";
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
  };
}

export function isClinicOrder(order: { intake_json?: string | null }): boolean {
  return parseClinicIntake(order.intake_json) !== null;
}
