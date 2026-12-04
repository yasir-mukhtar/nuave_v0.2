// Spec 031: copies the texts the E5 recipe sends to the models into
// src/lib/clinic-report/recipe-texts.ts. The skill stays the single source:
// recipe-texts.test.ts fails when the copy and the files differ.
// Run: node scripts/recipe-texts.mjs
import { readFileSync, writeFileSync } from "node:fs";

export const SOURCES = {
  WRITING_RULES: ".agents/skills/laporan-klinik/aturan-tulis.md",
  GOLD_EXAMPLE: "docs/content/report/acuan-bahasa/contoh-emas.md",
  SHEET_FRAME: "experiments/laporan-konsultan/m2-penyelidik/kerangka-lembar.md",
};

export function render(read = (p) => readFileSync(p, "utf8")) {
  const lines = [
    "/**",
    " * Spec 031: the texts the E5 recipe sends to the models, copied from their",
    " * source files by `node scripts/recipe-texts.mjs`. Do not edit here; edit",
    " * the source and run the script (recipe-texts.test.ts checks they match).",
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
