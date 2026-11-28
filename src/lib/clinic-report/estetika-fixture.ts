/**
 * Test-only loader for the saved Estetika data: the raw answers, pages and
 * site captures behind the report verified in four layers (2026-11-27).
 * The data stays where the experiment saved it, next to the Python
 * originals, so both are checked against the same files.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type {
  Ask,
  BrandPattern,
  ChatgptRaw,
  ClinicIdentity,
  GoogleRaw,
  ReportQuestion,
} from "./count";

export const ESTETIKA_DIR = join(
  process.cwd(),
  "experiments/report-format-baru/jalur/uji-estetika",
);

function json<T>(path: string): T {
  return JSON.parse(readFileSync(join(ESTETIKA_DIR, path), "utf8")) as T;
}

function asks<T>(folder: string): Ask<T>[] {
  const dir = join(ESTETIKA_DIR, "mentah", folder);
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => {
      const r = JSON.parse(readFileSync(join(dir, f), "utf8")) as {
        kode: string;
        ulang: number;
        hasil: T | null;
      };
      return { code: r.kode, repeat: r.ulang, result: r.hasil };
    });
}

export function loadEstetika() {
  const k = json<{
    nama: string;
    merek_regex: string;
    domain: string;
    instagram?: string;
    kata_dicek?: string[];
  }>("klinik.json");
  const clinic: ClinicIdentity = {
    name: k.nama,
    brandPattern: k.merek_regex,
    domain: k.domain,
    instagram: k.instagram,
  };
  const brands = json<Array<{ merek: string; regex: string }>>(
    "merek.json",
  ).map((m): BrandPattern => ({ brand: m.merek, pattern: m.regex }));
  const questions = json<Array<{ kode: string; q: string; bernama: boolean }>>(
    "pertanyaan.json",
  ).map((q): ReportQuestion => ({ code: q.kode, text: q.q, named: q.bernama }));
  return {
    clinic,
    brands,
    questions,
    wordsToCheck: k.kata_dicek ?? [],
    chatgpt: asks<ChatgptRaw>("chatgpt"),
    google: asks<GoogleRaw>("google"),
  };
}

/** Saved site pages: plain HTML (no JavaScript) and text after JavaScript. */
export function loadEstetikaSite() {
  const plainDir = join(ESTETIKA_DIR, "mentah/situs/tanpa-js");
  const jsDir = join(ESTETIKA_DIR, "mentah/situs/dengan-js");
  const plain = readdirSync(plainDir)
    .filter((f) => f.endsWith(".html"))
    .sort()
    .map((f) => ({
      key: f.slice(0, -5),
      html: readFileSync(join(plainDir, f), "utf8"),
    }));
  const withJs = readdirSync(jsDir)
    .filter((f) => f.endsWith(".txt"))
    .map((f) => ({
      key: f.slice(0, -4),
      text: readFileSync(join(jsDir, f), "utf8"),
    }));
  return { plain, withJs };
}
