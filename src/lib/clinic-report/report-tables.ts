/**
 * Spec 029 R-16: the report's tables, made by code from the counts. The
 * writer never copies a table; it places a marker `{{TABEL:ID}}`, and the
 * checker sees the same tables as its source. Every number here comes from
 * `countFacts`, the site facts, the search volumes or the business profiles.
 */
import type { CountedFacts, ReportQuestion } from "./count";

export type ReportTable = { id: string; title: string; markdown: string };

const row = (cells: Array<string | number>) => `| ${cells.join(" | ")} |`;
const of = (n: number, total: number, unit: string) =>
  `${n} dari ${total} ${unit}`;

export type ProfileRow = {
  name: string;
  own: boolean;
  rating: number | null;
  reviews: number | null;
};

export function readProfile(
  name: string,
  own: boolean,
  profile: Record<string, unknown> | null,
): ProfileRow {
  const rating = (profile?.rating ?? null) as {
    value?: unknown;
    votes_count?: unknown;
  } | null;
  return {
    name,
    own,
    rating: typeof rating?.value === "number" ? rating.value : null,
    reviews:
      typeof rating?.votes_count === "number" ? rating.votes_count : null,
  };
}

const decimal = (n: number) => String(n).replace(".", ",");

export function reportTables(input: {
  clinic: string;
  /** The clinic's brand as the analyst named it: the counts' key. */
  ownBrand?: string;
  facts: CountedFacts;
  questions: ReportQuestion[];
  searchVolume: Array<{ keyword: string; volume: number | null }>;
  profiles: ProfileRow[];
}): ReportTable[] {
  const { facts, clinic } = input;
  const c = facts.chatgpt;
  const g = facts.google;
  const tables: ReportTable[] = [];

  // TB1: unnamed questions by decision step, both sources.
  const groups = Object.keys(c.byGroup).filter(
    (k) => c.byGroup[k].questions > 0,
  );
  tables.push({
    id: "TB1",
    title: "Hasil per kelompok pertanyaan",
    markdown: [
      row([
        "Kelompok pertanyaan",
        `ChatGPT menyebut ${clinic}`,
        "Google: ringkasan AI tampil",
        `Google: ringkasan AI menyebut ${clinic}`,
      ]),
      row(["---", "---", "---", "---"]),
      ...groups.map((k) => {
        const cg = c.byGroup[k];
        const gg = g.byGroup[k];
        return row([
          `${k} (${cg.questions} pertanyaan)`,
          of(cg.mentions, cg.answers, "jawaban"),
          of(gg?.aiShown ?? 0, gg?.answers ?? 0, "halaman"),
          gg?.aiMentions ?? 0,
        ]);
      }),
      row([
        "**Semua pertanyaan tanpa nama**",
        `**${of(c.unnamedMentions, c.unnamedAnswers, "jawaban")}**`,
        `**${of(g.aiShownUnnamed, g.unnamedPages, "halaman")}**`,
        `**${g.aiMentionsUnnamed}**`,
      ]),
      row([
        `Pertanyaan yang menyebut nama ${clinic}`,
        of(c.namedMentions, c.namedAnswers, "jawaban"),
        of(g.aiShownNamed, g.pages - g.unnamedPages, "halaman"),
        g.aiMentionsNamed,
      ]),
    ].join("\n"),
  });

  // TB2: the brands named most for unnamed questions, the clinic's own
  // row (found by its brand name, which keys the counts) always included.
  const own = input.ownBrand ?? clinic;
  const map = new Map(g.brandsMap);
  const brands = c.brandsUnnamed.slice(0, 8);
  if (!brands.some(([b]) => b === own))
    brands.push([own, new Map(c.brandsUnnamed).get(own) ?? 0]);
  tables.push({
    id: "TB2",
    title: "Klinik yang paling sering disebut",
    markdown: [
      row([
        "Merek",
        `Jawaban ChatGPT yang menyebut (dari ${c.unnamedAnswers})`,
        `Masuk peta Google (dari ${g.mapShownUnnamed})`,
      ]),
      row(["---", "--:", "--:"]),
      ...brands.map(([b, n]) =>
        b === own
          ? row([`**${b}**`, `**${n}**`, `**${map.get(b) ?? 0}**`])
          : row([b, n, map.get(b) ?? 0]),
      ),
    ].join("\n"),
  });

  // TB4: every question, both sources.
  tables.push({
    id: "TB4",
    title: "Hasil per pertanyaan",
    markdown: [
      row([
        "Kode",
        "Pertanyaan",
        `ChatGPT menyebut ${clinic}`,
        `Google: ringkasan AI tampil / menyebut ${clinic}`,
      ]),
      row(["---", "---", "---", "---"]),
      ...input.questions.map((q) => {
        const r = facts.byQuestion[q.code];
        return row([
          q.code,
          q.text,
          of(r?.chatgptMentions ?? 0, r?.chatgptAnswers ?? 0, ""),
          `${of(r?.aiShown ?? 0, r?.googlePages ?? 0, "")}/ ${r?.aiMentions ?? 0}`,
        ]).replace(/ {2,}/g, " ");
      }),
    ].join("\n"),
  });

  // TB5: monthly Google searches in the area.
  if (input.searchVolume.length)
    tables.push({
      id: "TB5",
      title: "Pencarian di Google per bulan",
      markdown: [
        row(["Kata yang dicari", "Rata-rata pencarian per bulan"]),
        row(["---", "--:"]),
        ...input.searchVolume.map((s) =>
          row([s.keyword, s.volume === null ? "tidak ada data" : s.volume]),
        ),
      ].join("\n"),
    });

  // TB6: Google business profile ratings.
  const rated = input.profiles.filter((p) => p.rating !== null);
  if (rated.length)
    tables.push({
      id: "TB6",
      title: "Rating di profil bisnis Google",
      markdown: [
        row(["Klinik", "Rating", "Jumlah ulasan"]),
        row(["---", "--:", "--:"]),
        ...rated.map((p) => {
          const cells = [
            p.name,
            decimal(p.rating!),
            p.reviews ?? "tidak ada data",
          ];
          return p.own ? row(cells.map((x) => `**${x}**`)) : row(cells);
        }),
      ].join("\n"),
    });

  return tables;
}

/** Tables as the checker reads them (`### Tabel TB1` and the table). */
export function tablesForChecker(tables: ReportTable[]): string {
  return tables.map((t) => `### Tabel ${t.id}\n${t.markdown}`).join("\n\n");
}
