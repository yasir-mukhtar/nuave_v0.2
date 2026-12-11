/**
 * The gold recipe ("emas"), PR 6a-2 of its port to the engine: the
 * replacement pairs the investigator (penyelidik) answers its one
 * correction with, and the editor (penyunting) answers each half of the
 * draft with (`{"ganti":[{"lama":…,"baru":…}]}`), read as a real model
 * writes them and applied by code; and the table markers, put back as code
 * knows them after a pair touched one.
 *
 * Taken whole from the local runner (`scripts/clinic-replay/resep-emas.ts`
 * at 31c9d99, step 2). The function bodies are the runner's, byte for
 * byte; `scripts/clinic-replay/emas-rakit.spec.ts` compares what they give
 * with the runner's own on the saved answers.
 */
import { readPairs } from "../recipe-report";

/** One replacement pair. */
export type Pasangan = { lama: string; baru: string };

/**
 * Replacement pairs from a model answer, read as a real model writes
 * them: inside a code fence, with curly quotation marks around keys and
 * values, with a trailing comma. Null when no list of pairs can be read.
 */
export function bacaPasangan(answer: string): Array<Pasangan> | null {
  const direct = readPairs(answer);
  if (direct) return direct;
  const body = /\{[\s\S]*\}/.exec(answer.replace(/```(?:json)?/gi, ""))?.[0];
  if (!body) return null;
  const fixed = body
    // Curly marks that delimit a key or a value, never the ones inside.
    .replace(/[“”](?=\s*[:,}\]])|(?<=[{[,:]\s*)[“”]/g, '"')
    .replace(/,(\s*[}\]])/g, "$1");
  return readPairs(fixed);
}

/** The table markers as code knows them, however a model wrote them:
 * spaced, capitalised, translated, in single brackets, escaped, or two
 * on one line. Each ends up alone on its line. */
export function rapikanPenanda(text: string): string {
  const NAMA: Record<string, string> = {
    pertanyaan: "pertanyaan",
    question: "pertanyaan",
    questions: "pertanyaan",
    merek: "merek",
    brand: "merek",
    brands: "merek",
    klinik: "merek",
    situs: "situs",
    site: "situs",
    sites: "situs",
    domain: "situs",
    profil: "profil",
    profile: "profil",
    profiles: "profil",
  };
  return text
    .replace(/\\([[\]])/g, "$1")
    .replace(
      /\[{1,2}\s*(?:tabel|table)\s*[: ]\s*([\p{L}]+)\s*\]{1,2}/giu,
      (m, nama: string) => {
        const known = NAMA[nama.toLowerCase()];
        return known ? `\n\n[[tabel:${known}]]\n\n` : m;
      },
    )
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n");
}

const longgar = (s: string) =>
  s
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\s+/g, "\\s+")
    .replace(/["“”„]/g, '["“”„]')
    .replace(/['‘’]/g, "['‘’]")
    .replace(/[-–—]/g, "[-–—]");

/** What applying a list of pairs did. */
export type HasilPasangan = {
  text: string;
  diterapkan: number;
  longgar: number;
  gagal: string[];
};

/**
 * Replacement pairs applied exactly once each. A pair whose old text is
 * not found to the letter is looked for again with spaces, quotation
 * marks and dashes read loosely; it still must stand in the text exactly
 * once. The rest are returned.
 */
export function terapkanPasangan(
  text: string,
  pairs: Array<Pasangan>,
): HasilPasangan {
  let out = text;
  let diterapkan = 0;
  let loose = 0;
  const gagal: string[] = [];
  for (const p of pairs) {
    const lama = (p.lama ?? "").trim();
    if (!lama) {
      gagal.push("");
      continue;
    }
    if (out.split(lama).length === 2) {
      out = out.replace(lama, () => p.baru);
      diterapkan += 1;
      continue;
    }
    const re = new RegExp(longgar(lama), "g");
    const hits = [...out.matchAll(re)];
    if (hits.length === 1) {
      out =
        out.slice(0, hits[0].index!) +
        p.baru +
        out.slice(hits[0].index! + hits[0][0].length);
      diterapkan += 1;
      loose += 1;
    } else gagal.push(lama.slice(0, 80));
  }
  return { text: out, diterapkan, longgar: loose, gagal };
}
