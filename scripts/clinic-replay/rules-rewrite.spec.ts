/**
 * Rewrite of the rule library's Indonesian by GLM 5.3 FlashX (writer) and
 * GLM 5.3 Flash (reviewer), asked by Yasir on 2026-12-01: FlashX rewrites,
 * Flash reviews against the original, FlashX revises; code then checks the
 * placeholders, digits, colons, long dashes and judgement markers. Paid (a
 * few cents); runs only with CLINIC_REWRITE=1. Writes rules-rewrite.json.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import type { Fact } from "../../src/lib/clinic-report/facts";
import { WRITER_SYSTEM } from "../../src/lib/clinic-report/report-doc";
import { factFinder, RULES } from "../../src/lib/clinic-report/rules";
import { FIXTURES } from "./load";

const run = process.env.CLINIC_REWRITE === "1" ? describe : describe.skip;
const URL = "https://api.cheaperinference.com/v1/chat/completions";

let n = 1;
const f = (o: Partial<Fact>): Fact => ({
  id: `F${String(n++).padStart(2, "0")}`,
  subject: "Klinik A",
  source: "situs Anda",
  cohort: "semua",
  measure: "x",
  text: "",
  from: "",
  ...o,
});
const allFire = (): Fact[] => [
  f({ measure: "halaman dibaca", n: 0, of: 20, unit: "halaman" }),
  f({
    source: "daftar peta Google",
    cohort: "tanpa-nama",
    measure: "tampil",
    n: 50,
    of: 60,
    unit: "halaman",
  }),
  f({
    source: "daftar peta Google",
    cohort: "tanpa-nama",
    measure: "memuat",
    n: 1,
    of: 50,
    unit: "halaman",
  }),
  f({
    source: "daftar peta Google",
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
    value: "x",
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
  f({ measure: "jam buka tertulis", n: 20, value: "Senin–Jumat 08.00–21.00" }),
  f({
    measure: "jam buka tertulis",
    n: 2,
    value: "Senin - Jumat 09:00 AM - 20:00 PM",
  }),
  f({ measure: "data terstruktur klinik", value: "tidak ada" }),
  f({ measure: "teks hanya dengan JavaScript", n: 5 }),
  f({ measure: "logo mitra", n: 1, of: 9, unit: "logo" }),
  f({ source: "profil Google", measure: "rating", value: "tidak tersedia" }),
];

type Texts = Record<string, string>;

async function chat(
  model: string,
  system: string,
  user: string,
  effort?: string,
) {
  const r = await fetch(URL, {
    method: "POST",
    signal: AbortSignal.timeout(300_000),
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${process.env.CHEAPERINFERENCE_API_KEY}`,
    },
    body: JSON.stringify({
      model,
      max_tokens: 8_000,
      ...(effort ? { reasoning_effort: effort } : {}),
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  const b = (await r.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { cost?: number };
  };
  return {
    text: b.choices?.[0]?.message?.content ?? "",
    cost: Number(b.usage?.cost ?? 0),
  };
}

const json = (t: string): Texts | null => {
  try {
    return JSON.parse(
      t.replace(/^```(?:json)?\s*|\s*```\s*$/g, "").trim(),
    ) as Texts;
  } catch {
    const m = t.match(/\{[\s\S]*\}/);
    try {
      return m ? (JSON.parse(m[0]) as Texts) : null;
    } catch {
      return null;
    }
  }
};

const PLACEHOLDER = /\{[a-z]+(?:\.(?:n_halaman|v))?\}/g;
const bag = (t: string) => (t.match(PLACEHOLDER) ?? []).sort().join(" ");

/** Code checks on one rewritten field against its original. */
export function fieldProblems(
  key: string,
  before: string,
  after: string,
  strength: string,
): string[] {
  const p: string[] = [];
  if (!after.trim()) p.push("empty");
  if (bag(before) !== bag(after))
    p.push(`placeholders changed: ${bag(before)} -> ${bag(after)}`);
  if (/\d/.test(after.replace(PLACEHOLDER, "")))
    p.push("digit outside a placeholder");
  if (/—/.test(after) || / – /.test(after)) p.push("long dash");
  if (/[a-z]:\s+[a-z]/i.test(after.replace(PLACEHOLDER, "")))
    p.push("colon inside a sentence");
  if (
    key === "meaning" &&
    strength === "PENILAIAN" &&
    !/penilaian kami/i.test(after)
  )
    p.push("judgement marker lost");
  if (
    key === "meaning" &&
    strength === "DUGAAN" &&
    !/mungkin|kemungkinan|dugaan/i.test(after)
  )
    p.push("doubt marker lost");
  return p;
}

const WRITER = `${WRITER_SYSTEM.replace(/\n\nKeluarkan hanya teks bagian itu[\s\S]*$/, "")}

Tugas khusus ini: yang Anda tulis ulang adalah templat kalimat untuk banyak klinik sekaligus, bukan laporan satu klinik.
- Isian dalam kurung kurawal seperti {klinik}, {pesaing}, {area}, {own}, {comp}, {shown}, {a.v}, {a.n_halaman} WAJIB tetap ada, ditulis persis sama, dengan jumlah kemunculan yang sama. {own} dan sejenisnya nanti diganti angka seperti "1 dari 55 halaman", jadi kalimat di sekitarnya harus tetap benar dengan angka itu.
- Jangan menulis angka sama sekali.
- Bagian yang diawali "Menurut penilaian kami" tetap diawali begitu. Dugaan tetap memakai "mungkin" dan tetap menyebut yang melemahkannya.
- Kalimat harus benar untuk klinik mana pun yang memicu aturan ini.
Jawab dengan satu objek JSON saja, kunci yang sama dengan masukan.`;

const REVIEWER = `Anda penyunting bahasa Indonesia untuk laporan Nuave bagi pemilik klinik gigi. Anda membandingkan templat asli dengan tulisan ulang. Isian dalam kurung kurawal diganti kode dengan nama atau angka (misalnya "1 dari 55 halaman").

Periksa setiap kunci:
1. Makna sama? Tidak ada fakta, sebab, saran, atau janji yang ditambah; tidak ada batas yang hilang (misalnya "pertanyaan yang tidak menyebut nama klinik"); kekuatan klaim sama (penilaian tetap "Menurut penilaian kami", dugaan tetap dengan "mungkin" dan hal yang melemahkannya).
2. Isian kurung kurawal utuh dan kalimatnya tetap benar setelah diisi.
3. Bahasa luwes, satu pesan per kalimat, kalimat saling menyambung, tanpa titik dua di tengah kalimat, tanpa tanda pisah panjang, sapa "Anda", sebut Nuave "kami", tidak kaku dan tidak terdengar terjemahan.
4. Benar untuk klinik mana pun.

Jawab dengan JSON saja: {"masalah":[{"kunci":"...","masalah":"...","usul":"..."}],"catatan_umum":"..."}. Kalau tidak ada masalah, "masalah" berisi daftar kosong.`;

run("rule library rewrite (FlashX + Flash)", () => {
  it("rewrites, reviews and revises every rule", async () => {
    n = 1;
    const facts = allFire();
    const input = {
      facts,
      find: factFinder(facts),
      clinic: "Klinik A",
      ownBrand: "Klinik A",
      area: "Depok",
    };
    const out: unknown[] = [];
    const seenJobs = new Set<string>();
    let cost = 0;
    type Prepared = {
      rule: (typeof RULES)[number];
      nom: NonNullable<ReturnType<(typeof RULES)[number]["nominate"]>>;
      original: Texts;
    };
    const prepared: Prepared[] = [];
    for (const rule of RULES) {
      // The strength rule fires only for a clinic ChatGPT names often.
      const strong = facts.map((x) =>
        x.source === "ChatGPT" &&
        x.subject === "Klinik A" &&
        x.measure === "menyebut"
          ? { ...x, n: 50 }
          : x,
      );
      const nom =
        rule.nominate(input) ??
        rule.nominate({ ...input, facts: strong, find: factFinder(strong) });
      if (!nom) continue;
      const original: Texts = { title: nom.title, meaning: nom.meaning };
      if (nom.why) original.why = nom.why;
      for (const j of nom.jobs) {
        if (seenJobs.has(j.key)) continue;
        seenJobs.add(j.key);
        original[`job.${j.key}.title`] = j.title;
        original[`job.${j.key}.what`] = j.what;
        original[`job.${j.key}.where`] = j.where;
        original[`job.${j.key}.done_when`] = j.done_when;
      }
      prepared.push({ rule, nom, original });
    }
    // The rules are written at once, each saved as soon as it is done.
    const one = async ({ rule, nom, original }: Prepared) => {
      const context = `Aturan "${rule.id}" (kekuatan ${nom.strength}). Terpicu bila: ${rule.about}`;
      const draft = await chat(
        "glm-5.3-flashx",
        WRITER,
        `${context}\n\nTulis ulang semua kunci berikut:\n${JSON.stringify(original, null, 1)}`,
      );
      const d = json(draft.text) ?? {};
      const review = await chat(
        "glm-5.3-flash",
        REVIEWER,
        `${context}\n\nASLI:\n${JSON.stringify(original, null, 1)}\n\nTULISAN ULANG:\n${JSON.stringify(d, null, 1)}`,
        "medium",
      );
      const rv = json(review.text) as unknown as {
        masalah?: Array<{ kunci: string; masalah: string; usul: string }>;
        catatan_umum?: string;
      } | null;
      const final = rv?.masalah?.length
        ? (json(
            (
              await chat(
                "glm-5.3-flashx",
                WRITER,
                `${context}\n\nTEMPLAT ASLI:\n${JSON.stringify(original, null, 1)}\n\nTULISAN ULANG ANDA:\n${JSON.stringify(d, null, 1)}\n\nCATATAN PENYUNTING:\n${JSON.stringify(rv, null, 1)}\n\nPerbaiki tulisan ulang Anda sesuai catatan yang benar. Keluarkan semua kunci.`,
              ).then((r) => ((cost += r.cost), r))
            ).text,
          ) ?? d)
        : d;
      cost += draft.cost + review.cost;
      const checks = Object.fromEntries(
        Object.keys(original).map((k) => [
          k,
          fieldProblems(
            k.split(".").pop()!,
            original[k],
            final[k] ?? "",
            nom.strength,
          ),
        ]),
      );
      out.push({
        rule: rule.id,
        strength: nom.strength,
        about: rule.about,
        original,
        draft: d,
        review: rv,
        final,
        checks,
      });
      console.log(
        `${rule.id}: review ${rv?.masalah?.length ?? "?"} notes; code problems ${Object.values(checks).flat().length}`,
      );
      writeFileSync(
        join(FIXTURES, `rules-rewrite-${rule.id}.json`),
        JSON.stringify(out.at(-1), null, 1),
      );
    };
    await Promise.all(prepared.map(one));
    writeFileSync(
      join(FIXTURES, "rules-rewrite.json"),
      JSON.stringify({ cost, rules: out }, null, 1),
    );
    console.log(`cost USD ${cost.toFixed(4)}`);
    expect(out.length).toBeGreaterThan(5);
  }, 1_500_000);
});
