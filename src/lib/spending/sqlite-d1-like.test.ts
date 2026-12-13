// @vitest-environment node
/**
 * The test database's LIKE with D1's limit (`d1Like`, opt-in through
 * `openFileD1(..., { d1LikeLimit: true })`). D1 refuses a LIKE pattern
 * longer than 50 bytes with "LIKE or GLOB pattern too complex"; plain
 * SQLite, which the offline tests run on, does not. A query that matches a
 * 64-character version with LIKE therefore passes every offline test and
 * fails on the deployed database (gold recipe port, PR 7b).
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  D1_LIKE_PATTERN_BYTES,
  d1Like,
  openFileD1,
} from "./sqlite-d1.test-helper";

let dir: string | null = null;
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = null;
});

function buka(d1LikeLimit: boolean) {
  dir = mkdtempSync(join(tmpdir(), "nuave-d1-like-"));
  return openFileD1(join(dir, "x.sqlite"), { migrate: false, d1LikeLimit });
}

describe("d1Like", () => {
  it("matches as SQLite's LIKE does", () => {
    expect(d1Like("a%", "abc")).toBe(1);
    expect(d1Like("a%", "bca")).toBe(0);
    expect(d1Like("%c", "ab\nc")).toBe(1);
    expect(d1Like("a_c", "abc")).toBe(1);
    expect(d1Like("a_c", "abbc")).toBe(0);
    // ASCII letters without case; anything else as written.
    expect(d1Like("ABC", "abc")).toBe(1);
    expect(d1Like("é", "É")).toBe(0);
    // Characters a pattern language would read are plain here.
    expect(d1Like("r-l_-%check%", "r-l3-x.check(1)")).toBe(1);
    expect(d1Like("a.c", "abc")).toBe(0);
    expect(d1Like("a[b]%", "a[b]c")).toBe(1);
    // ESCAPE.
    expect(d1Like("50\\%", "50%", "\\")).toBe(1);
    expect(d1Like("50\\%", "500", "\\")).toBe(0);
    expect(d1Like(null, "a")).toBeNull();
    expect(d1Like("a", null)).toBeNull();
    expect(d1Like("1%", 123)).toBe(1);
  });

  it("refuses a pattern over 50 bytes, and takes one of exactly 50", () => {
    expect(D1_LIKE_PATTERN_BYTES).toBe(50);
    expect(d1Like(`${"a".repeat(49)}%`, "a".repeat(60))).toBe(1);
    expect(() => d1Like(`${"a".repeat(50)}%`, "a".repeat(60))).toThrow(
      "LIKE or GLOB pattern too complex",
    );
    // Bytes, not characters.
    expect(() => d1Like(`${"é".repeat(25)}%`, "x")).toThrow(
      "LIKE or GLOB pattern too complex",
    );
  });
});

describe("openFileD1 with d1LikeLimit", () => {
  const VERSI = "a".repeat(64);

  it("the LIKE operator refuses a 64-character version as a pattern prefix, bound or built in SQL", async () => {
    const d1 = buka(true);
    try {
      await expect(
        d1.db.prepare("SELECT 'x' LIKE ?1 AS cocok").bind(`${VERSI} %`).first(),
      ).rejects.toThrow("LIKE or GLOB pattern too complex");
      await expect(
        d1.db
          .prepare("SELECT 'x' LIKE ?1 || ' %' AS cocok")
          .bind(VERSI)
          .first(),
      ).rejects.toThrow("LIKE or GLOB pattern too complex");
      // A short pattern works as ever.
      expect(
        await d1.db
          .prepare("SELECT 'abc def' LIKE ?1 AS cocok")
          .bind("ABC %")
          .first(),
      ).toEqual({ cocok: 1 });
      // The same rows by a key range, which D1 takes.
      expect(
        await d1.db
          .prepare(
            `SELECT (?2 = ?1 OR (?2 > ?1 || ' ' AND ?2 < ?1 || '!')) AS cocok`,
          )
          .bind(VERSI, `${VERSI} 000001`)
          .first(),
      ).toEqual({ cocok: 1 });
    } finally {
      d1.close();
    }
  });

  it("without the option the database is plain SQLite", async () => {
    const d1 = buka(false);
    try {
      expect(
        await d1.db
          .prepare("SELECT ?2 LIKE ?1 AS cocok")
          .bind(`${VERSI} %`, `${VERSI} x`)
          .first(),
      ).toEqual({ cocok: 1 });
    } finally {
      d1.close();
    }
  });
});
