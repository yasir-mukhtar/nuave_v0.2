// Spec 031 M4.1: build the engine's evidence pack from a saved order and the
// M3 files, so it can be compared with the Python pack (bukti.py).
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import {
  buildRecipeEvidence,
  type ParsedClinic,
} from "../../../src/lib/clinic-report/recipe-evidence";

const [fx, parseDir, pageDirs, intakePath, out] = process.argv.slice(2);
const L = (k: string) =>
  JSON.parse(readFileSync(`${fx}/${k}.json`, "utf8"))[0].results;
const order = L("order")[0];
const intake = JSON.parse(order.intake_json);
const brands = JSON.parse(L("brands")[0].body);
const questions = JSON.parse(L("questions")[0].body).questions.map(
  (q: { code: string; text: string }) => ({
    ...q,
    named: q.code.startsWith("N"),
  }),
);
const asks = (k: string) =>
  L(k).map((r: { item: string; body: string }) => {
    const [code, rep] = r.item.split("-");
    return {
      code,
      repeat: Number(rep),
      result: JSON.parse(r.body).result ?? null,
    };
  });
const parsed: Record<string, ParsedClinic[] | null> = {};
for (const f of readdirSync(parseDir)) {
  const d = JSON.parse(readFileSync(`${parseDir}/${f}`, "utf8"));
  parsed[f.replace(".json", "")] = d.parsed?.klinik ?? null;
}
const pages = pageDirs.split(",").flatMap((d) =>
  readdirSync(d)
    .filter((f) => f.endsWith(".json") && f !== "pilihan.json")
    .sort()
    .map((f) => {
      const p = JSON.parse(readFileSync(`${d}/${f}`, "utf8"));
      return { url: p.url, markdown: p.markdown ?? null };
    }),
);
const pack = buildRecipeEvidence({
  clinicName: intake.name,
  area: intake.area.name,
  website: intake.website,
  askedOn: order.created_at.slice(0, 10),
  readOn: "2026-12-04",
  ownPattern: brands.own,
  brands: brands.brands,
  questions,
  chatgpt: asks("ask-chatgpt"),
  google: asks("ask-google"),
  parsed,
  pages,
  profiles: JSON.parse(L("profiles")[0].body),
  siteMap: JSON.parse(L("site-map")[0].body).pages,
  intake: readFileSync(intakePath, "utf8"),
});
writeFileSync(out, pack.markdown);
console.log(
  pack.markdown.length,
  "karakter;",
  Object.keys(pack.full).length,
  "teks utuh",
);
