import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { GOLD_EXAMPLE, SHEET_FRAME, WRITING_RULES } from "./recipe-texts";

describe("recipe texts (Spec 031)", () => {
  it.each([
    [
      "WRITING_RULES",
      WRITING_RULES,
      ".agents/skills/laporan-klinik/aturan-tulis.md",
    ],
    [
      "GOLD_EXAMPLE",
      GOLD_EXAMPLE,
      "docs/content/report/acuan-bahasa/contoh-emas.md",
    ],
    [
      "SHEET_FRAME",
      SHEET_FRAME,
      "experiments/laporan-konsultan/m2-penyelidik/kerangka-lembar.md",
    ],
  ])(
    "%s matches its source file (run node scripts/recipe-texts.mjs)",
    (_, text, path) => {
      expect(text).toBe(readFileSync(path, "utf8"));
    },
  );
});
