import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  PLAYBOOK_LINES,
  REPORT_PLAYBOOK,
  WRITER_PLAYBOOK,
  playbookLines,
} from "./report-playbook";
import { PLAYBOOK_ITEMS } from "./types";

const file = readFileSync(
  join(process.cwd(), "docs/content/report/PLAYBOOK.md"),
  "utf8",
);

describe("report playbook (Spec 021 B-02)", () => {
  it("is the approved Markdown file, byte for byte", () => {
    expect(REPORT_PLAYBOOK).toBe(file);
    expect(REPORT_PLAYBOOK).toContain("Status: **Approved**");
  });
});

/** The Markdown's "Report tags" table, parsed: one row per item. */
function tagRows(markdown: string) {
  const start = markdown.indexOf("<!-- report-tags:start -->");
  const end = markdown.indexOf("<!-- report-tags:end -->");
  return markdown
    .slice(start, end)
    .split("\n")
    .filter((line) => /^\| \d \|/.test(line))
    .map((line) => {
      const cells = line
        .slice(1, -1)
        .split(" | ")
        .map((cell) => cell.trim());
      return {
        item: Number(cells[0]),
        by: cells[1],
        time: cells[2],
        check: cells[3],
        basis: cells[4],
        refs: cells[5]!.split(",").map((ref) => ref.trim()),
      };
    });
}

/** The playbook's link references ("[g-ai]: https://…"). */
function references(markdown: string): Map<string, string> {
  return new Map(
    [...markdown.matchAll(/^\[([a-z-]+)\]: (\S+)$/gm)].map((m) => [
      m[1]!,
      m[2]!,
    ]),
  );
}

/** The sources the playbook marks as not read directly: a "Sources" entry
 * read through search results only, or one that could not be opened. */
function notReadDirectly(markdown: string): Set<string> {
  const sources = markdown.slice(markdown.indexOf("## Sources"));
  const entries = sources.split(/\n- /).slice(1);
  return new Set(
    entries
      .filter((entry) =>
        /search\s+results\s+only|could\s+not\s+be\s+opened/i.test(entry),
      )
      .flatMap((entry) =>
        [...entry.matchAll(/\]\[([a-z-]+)\]/g)].map((m) => m[1]!),
      ),
  );
}

describe("Spec 025 A-10, A-11: the playbook tags (Appendix A)", () => {
  const rows = tagRows(file);
  const refs = references(file);
  const unread = notReadDirectly(file);

  it("has one row per item, 1 to 9", () => {
    expect(rows.map((row) => row.item)).toEqual([...PLAYBOOK_ITEMS]);
  });

  it("equals the typed table, line for line (AC-A8)", () => {
    for (const row of rows) {
      const lines = PLAYBOOK_LINES[row.item as 1];
      expect(lines.by).toBe(row.by);
      expect(lines.time).toBe(row.time);
      expect(lines.check).toBe(row.check);
      expect(lines.basis).toBe(row.basis);
      expect(lines.links.map((link) => link.url ?? null)).toEqual(
        row.refs.map((ref) => (unread.has(ref) ? null : refs.get(ref))),
      );
    }
  });

  it("links no OpenAI page or Permenkes while the playbook marks them unread (AC-A9)", () => {
    expect(unread).toEqual(
      new Set(["oa-search", "oa-ent", "oa-pub", "permenkes"]),
    );
    for (const item of PLAYBOOK_ITEMS)
      for (const link of PLAYBOOK_LINES[item].links) {
        if (link.url) expect(link.url).not.toMatch(/openai\.com|peraturan/);
        else expect(link.label).toMatch(/^OpenAI|Permenkes/);
      }
  });

  it("gives item 6 its Appendix A lines exactly (AC-A8)", () => {
    expect(playbookLines(6)).toEqual(PLAYBOOK_LINES[6]);
    expect(playbookLines(6)?.by).toBe("Vendor web atau tim IT");
    expect(playbookLines(0)).toBeNull();
    expect(playbookLines(10)).toBeNull();
    expect(playbookLines(undefined)).toBeNull();
  });

  it("is never read by the writer (Q-2 as decided, 2026-11-08)", () => {
    expect(WRITER_PLAYBOOK).not.toContain("Report tags");
    expect(WRITER_PLAYBOOK).not.toContain("Biasanya oleh");
    expect(WRITER_PLAYBOOK).not.toContain(PLAYBOOK_LINES[1].by);
    expect(WRITER_PLAYBOOK).toContain("## What a clinic can do");
    expect(WRITER_PLAYBOOK).toContain("## Sources");
    expect(WRITER_PLAYBOOK.length).toBeLessThan(REPORT_PLAYBOOK.length);
  });
});
