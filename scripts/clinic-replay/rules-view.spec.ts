/**
 * Spec 030 R-06 / AC-01: the rule library's Indonesian (templates with
 * placeholders) and the rules-only answer of each saved order, as JSON for
 * the founder's one-time review page. Offline; CLINIC_REPLAY=1.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "vitest";

import type { Fact } from "../../src/lib/clinic-report/facts";
import {
  factFinder,
  jobParagraph,
  nominate,
  ruleAnswer,
  RULES,
} from "../../src/lib/clinic-report/rules";
import { fillSlots } from "../../src/lib/clinic-report/slots";
import { FIXTURES, savedOrderIds } from "./load";
import { replayInputs } from "./replay.spec";

const run = process.env.CLINIC_REPLAY === "1" ? describe : describe.skip;

let n = 1;
const f = (o: Partial<Fact>): Fact => ({
  id: `F${String(n++).padStart(2, "0")}`,
  subject: "Klinik A",
  source: "website Anda",
  cohort: "semua",
  measure: "x",
  text: "",
  from: "",
  ...o,
});
const weak = (): Fact[] => [
  f({ measure: "halaman dibaca", n: 0, of: 20, unit: "halaman" }),
  f({
    source: "peta Google",
    cohort: "tanpa-nama",
    measure: "tampil",
    n: 50,
    of: 60,
    unit: "halaman",
  }),
  f({
    source: "peta Google",
    cohort: "tanpa-nama",
    measure: "memuat",
    n: 1,
    of: 50,
    unit: "halaman",
  }),
  f({
    source: "peta Google",
    cohort: "tanpa-nama",
    measure: "memuat",
    subject: "Pesaing",
    n: 40,
    of: 50,
    unit: "halaman",
  }),
  f({
    source: "ChatGPT",
    cohort: "tanpa-nama",
    measure: "menyebut",
    n: 5,
    of: 70,
    unit: "jawaban",
  }),
  f({
    source: "ChatGPT",
    cohort: "tanpa-nama",
    measure: "menyebut",
    subject: "Pesaing",
    n: 40,
    of: 70,
    unit: "jawaban",
  }),
  f({
    source: "ChatGPT",
    cohort: "tanpa-nama",
    measure: "halaman situs dikutip",
    n: 3,
    value: "[halaman]",
  }),
  f({
    source: "ringkasan AI Google",
    cohort: "tanpa-nama",
    measure: "tampil",
    group: "Harga",
    n: 14,
    of: 15,
    unit: "halaman",
    value: "0",
  }),
  f({ measure: "halaman harga", n: 0 }),
  f({
    measure: "jam buka tertulis",
    n: 20,
    value: "Senin–Jumat 08.00–21.00",
    pages: ["/"],
  }),
  f({
    measure: "jam buka tertulis",
    n: 2,
    pages: ["/a", "/b"],
    value: "Senin - Jumat 09:00 AM - 20:00 PM",
  }),
  f({ measure: "data terstruktur klinik", value: "tidak ada" }),
  f({ measure: "teks hanya dengan JavaScript", n: 5 }),
  f({ measure: "logo mitra", n: 1, of: 9, unit: "logo" }),
  f({
    source: "profil bisnis di Google",
    measure: "rating",
    value: "tidak tersedia",
  }),
];

const marker = (t: string) =>
  t.replace(
    /\{([a-z]+)(?:\.(n_halaman|n|of|v|di))?\}/g,
    (_w, k: string, p?: string) =>
      ["klinik", "area", "pesaing", "kelompok", "halaman"].includes(k)
        ? `[${k}]`
        : p === "v"
          ? "[tulisan di situs]"
          : p === "di"
            ? "di [halaman-halamannya]"
            : p
              ? "[jumlah]"
              : "[X dari Y]",
  );

run("rules view", () => {
  it("writes the library and the rules-only answers", () => {
    n = 1;
    const facts = weak();
    const input = {
      facts,
      find: factFinder(facts),
      clinic: "Klinik A",
      ownBrand: "Klinik A",
      area: "Depok",
    };
    const library = RULES.map((r) => {
      const x = r.nominate(input);
      return (
        x && {
          id: r.id,
          about: r.about,
          strength: x.strength,
          title: marker(x.title),
          meaning: marker(x.meaning),
          why: marker(x.why),
          jobs: x.jobs.map((j) => ({
            title: marker(j.title),
            what: marker(j.what),
            where: marker(j.where),
            done: marker(j.done_when),
            text: marker(jobParagraph(j)),
          })),
        }
      );
    }).filter(Boolean);
    const clinics = savedOrderIds().map((id) => {
      const { order, facts } = replayInputs(id);
      const noms = nominate({
        facts,
        find: factFinder(facts),
        clinic: order.clinic,
        ownBrand: order.ownBrand,
        area: order.area,
      });
      const a = ruleAnswer(noms, { klinik: order.ownBrand, area: order.area });
      const map = new Map(facts.map((x) => [x.id, x]));
      const fill = (t: string) => fillSlots(t, map);
      return {
        clinic: order.clinic,
        rules: noms.map((x) => x.rule),
        priority: a.priority ? fill(a.priority.why) : null,
        jobs: a.jobs.map((j) => ({
          title: fill(j.title),
          what: fill(j.what),
          where: fill(j.where),
          done: fill(j.done_when),
          text: fill(jobParagraph(j)),
        })),
        findings: a.findings.map((x) => ({
          title: fill(x.title),
          strength: x.strength,
          meaning: fill(x.meaning),
        })),
      };
    });
    writeFileSync(
      process.env.RULES_VIEW_OUT ?? join(FIXTURES, "rules-view.json"),
      JSON.stringify({ library, clinics }, null, 1),
    );
  });
});
