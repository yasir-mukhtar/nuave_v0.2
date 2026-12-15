import { randomInt } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { assertGitIgnored, defaultCacheRoot } from "./prepare";
import type { R2Client } from "./r2";

export interface BlindCandidate {
  sourceLabel: string;
  r2Key: string;
}

export interface BlindMapEntry {
  code: string;
  sourceLabel: string;
  r2Key: string;
}

/** Strips any model/run metadata header lines so Yasir reads blind without hints. */
export function normalizeForBlindRead(markdown: string): string {
  const lines = markdown.split("\n");
  let start = 0;
  while (start < lines.length && lines[start].trim().startsWith("> Catatan penyusunan:")) {
    start += 1;
    while (start < lines.length && !lines[start].trim()) start += 1;
  }
  return `${lines.slice(start).join("\n").trim()}\n`;
}

/**
 * Packages candidates into `.clinic-fixtures/poc-cache/tinjau-buta/<batchName>/`
 * (strictly inside the gitignored cache folder) and uploads `blind-map.json` to R2.
 */
export async function createBlindPackage(input: {
  r2: R2Client;
  batchName: string;
  candidates: readonly BlindCandidate[];
  cacheRoot?: string;
  skipGitCheck?: boolean;
  startCodeChar?: string;
}): Promise<{ outDir: string; mapKey: string; mapping: BlindMapEntry[] }> {
  if (!input.skipGitCheck) assertGitIgnored(".clinic-fixtures/poc-cache");
  const cacheRoot = input.cacheRoot ?? defaultCacheRoot();
  const outDir = join(cacheRoot, "tinjau-buta", input.batchName);
  mkdirSync(outDir, { recursive: true });

  const shuffled = [...input.candidates];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const baseCode = (input.startCodeChar ?? "A").charCodeAt(0);
  const mapping: BlindMapEntry[] = [];

  for (let i = 0; i < shuffled.length; i++) {
    const c = shuffled[i];
    const res = await input.r2.get(c.r2Key);
    if (res.status !== 200 || res.body === null) {
      throw new Error(
        `Naskah kandidat tidak ditemukan di R2: ${c.r2Key} (HTTP ${res.status}).`,
      );
    }
    const letter = String.fromCharCode(baseCode + i);
    const code = `Naskah-${letter}`;
    const cleaned = normalizeForBlindRead(res.body);
    writeFileSync(join(outDir, `${code}.md`), cleaned, "utf8");
    mapping.push({ code, sourceLabel: c.sourceLabel, r2Key: c.r2Key });
  }

  const mapKey = `blind/${input.batchName}/blind-map.json`;
  const mapJson = JSON.stringify(
    { batchName: input.batchName, createdAt: new Date().toISOString(), mapping },
    null,
    2,
  );
  const put = await input.r2.put(mapKey, mapJson, {
    contentType: "application/json",
  });
  if (put.status < 200 || put.status >= 300) {
    throw new Error(`Gagal mengunggah blind-map.json ke R2 (HTTP ${put.status}).`);
  }

  return { outDir, mapKey, mapping };
}
