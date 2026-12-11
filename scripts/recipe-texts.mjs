// Copies the texts the gold recipe ("emas") sends to the models (the
// writing rules, the gold example and the sheet frame) into
// src/lib/clinic-report/recipe-texts.ts. The source files stay the single
// source: recipe-texts.test.ts fails when the copy and the files differ.
// Since PR 5 of the gold recipe port (#286) these are the new rules, read
// by the gold recipe only (`emas/prompt.ts`). An E5 order keeps its own
// frozen copy (`recipe-texts-e5.ts`), which this script never writes.
// Run: node scripts/recipe-texts.mjs, then format the file (npx prettier).
import { readFileSync, writeFileSync } from "node:fs";

export const SOURCES = {
  WRITING_RULES: ".agents/skills/laporan-klinik/aturan-tulis.md",
  GOLD_EXAMPLE: "docs/content/report/acuan-bahasa/contoh-emas.md",
  SHEET_FRAME: "experiments/laporan-konsultan/m2-penyelidik/kerangka-lembar.md",
};

export function render(read = (p) => readFileSync(p, "utf8")) {
  const lines = [
    "/**",
    ' * The texts the gold recipe ("emas", `emas/prompt.ts`) sends to the',
    " * models, copied from their source files by `node scripts/recipe-texts.mjs`.",
    " * These are the new rules. An E5 order keeps its own frozen copy",
    " * (`recipe-texts-e5.ts`, PR 5 of the gold recipe port, #286) and never",
    " * reads these. Do not edit here; edit the source and run the script",
    " * (recipe-texts.test.ts checks they match).",
    " */",
  ];
  for (const [name, path] of Object.entries(SOURCES))
    lines.push(
      "",
      `/** From \`${path}\`. */`,
      `export const ${name} = ${JSON.stringify(read(path))};`,
    );
  return lines.join("\n") + "\n";
}

if (import.meta.url === `file://${process.argv[1]}`)
  writeFileSync("src/lib/clinic-report/recipe-texts.ts", render());
