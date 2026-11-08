import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Spec 024 F-10, AC-F10 (verifier finding on 54a7170): `next build` puts
// every CSS module of the /r routes into their stylesheets, even one whose
// component is not shown. An unnamed @page there would change today's print
// (A4 portrait). The designed pages use a named page only.

function cssFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return cssFiles(path);
    return entry.name.endsWith(".css") ? [path] : [];
  });
}

/** `@page` rules with no page name (`@page {` or `@page :first {`). */
export function unnamedPageRules(css: string): string[] {
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "");
  return [...stripped.matchAll(/@page\s*([^{]*)\{/g)]
    .filter((m) => !/^[A-Za-z_-][\w-]*/.test(m[1]!.trim()))
    .map((m) => m[0]);
}

describe("no unnamed @page rule under src/app/r", () => {
  it("finds an unnamed rule and accepts a named one", () => {
    expect(unnamedPageRules("@page { size: A4 }")).toHaveLength(1);
    expect(unnamedPageRules("@page :first { margin: 0 }")).toHaveLength(1);
    expect(unnamedPageRules("@page designed { size: 1440px 810px }")).toEqual(
      [],
    );
    expect(unnamedPageRules("/* @page { } */")).toEqual([]);
  });

  it("every CSS file of the /r routes names its pages", () => {
    const root = join(process.cwd(), "src/app/r");
    const files = cssFiles(root);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files)
      expect(unnamedPageRules(readFileSync(file, "utf8")), file).toEqual([]);
  });

  it("the designed pages use the named page", () => {
    const css = readFileSync(
      join(process.cwd(), "src/app/r/print/designed.module.css"),
      "utf8",
    );
    expect(css).toMatch(/@page designed\s*\{[^}]*size:\s*1440px 810px/);
    expect(css).toMatch(/\.page\s*\{[^}]*page:\s*designed;/);
  });
});
