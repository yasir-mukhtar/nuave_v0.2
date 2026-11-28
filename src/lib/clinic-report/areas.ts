/**
 * Spec 029 R-02: the areas a clinic can choose, each with its Google
 * location code (DataForSEO, checked 2026-11-28). The code is used for
 * Google results and for search volume. ChatGPT is asked from Indonesia.
 */
export type ClinicArea = {
  /** Stable key, saved with the order. */
  key: string;
  /** As shown to the clinic and written in questions. */
  name: string;
  googleLocationCode: number;
};

export const CLINIC_AREAS: readonly ClinicArea[] = [
  { key: "jakarta-pusat", name: "Jakarta Pusat", googleLocationCode: 9072594 },
  {
    key: "jakarta-selatan",
    name: "Jakarta Selatan",
    googleLocationCode: 9072592,
  },
  { key: "jakarta-barat", name: "Jakarta Barat", googleLocationCode: 9072596 },
  { key: "jakarta-timur", name: "Jakarta Timur", googleLocationCode: 9072593 },
  { key: "jakarta-utara", name: "Jakarta Utara", googleLocationCode: 9072595 },
  { key: "bogor", name: "Bogor", googleLocationCode: 1007702 },
  { key: "depok", name: "Depok", googleLocationCode: 1007706 },
  { key: "tangerang", name: "Tangerang", googleLocationCode: 1007710 },
  {
    key: "tangerang-selatan",
    name: "Tangerang Selatan",
    googleLocationCode: 9056654,
  },
  { key: "bekasi", name: "Bekasi", googleLocationCode: 1007701 },
];

export function clinicArea(key: unknown): ClinicArea | null {
  return CLINIC_AREAS.find((a) => a.key === key) ?? null;
}
