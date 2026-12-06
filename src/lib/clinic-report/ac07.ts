/**
 * Spec 032 AC-07 (PR E5c; Astra, `89-astra-e5.md` point 4): two offline
 * tools for the paid AC-07 test, both read the order's saved records only
 * (the export of `scripts/clinic-replay/export.sh`, or the replay's own) and
 * never call a model or a data provider:
 *
 * - `ac07Sample` (`npm run clinic:ac07-sample`): 20 distinct facts of the
 *   report, drawn with a seed recorded before the order was made, as a
 *   checklist for an independent reader to check against the raw data (fact
 *   key, the value the report shows, where it stands, evidence ids), plus
 *   the basis of the main suggestion. PR AC-07 sample (Fable, PR #270 2b):
 *   the population is the facts the report's sentences name and the
 *   "x dari y" cells of its three code-made tables, never the rest of the
 *   fact book; 12 come from the sentences (all, when fewer), the rest from
 *   the cells;
 * - `ac07Measure` (`npm run clinic:ac07-measure`): per model call its sizes,
 *   tokens, time against the 192-second target, cut or timeout, and cost;
 *   the share of known references in the FIRST try of each L1 part; the
 *   recorded cost against the cost ledger (`provider_spend`, when exported);
 *   and the totals against the gate and the USD 10 order limit.
 */
import {
  FAKTA_TARGET_MS,
  faktaGateRows,
  faktaReportNeedUsd,
  faktaStoredOrderNeedUsd,
} from "./call-table";
import { lookupFact, type FactBook } from "./fact-book";
import { renderRefs } from "./fact-refs";
import {
  bagianTexts,
  knownRefs,
  parseBagian,
  parseSintesis,
  sintesisTexts,
} from "./fakta-lembar";
import { SPEND_UNITS_PER_USD } from "../spending/spend-ledger";
import { selTabel, type KasusRakit, type SelTabel } from "./fakta-rakit";
import { sentences, type FaktaSavedReport } from "./fakta-report";

/** One `clinic_records` row as `export.sh` writes it. */
export type RecordRow = {
  kind: string;
  item: string;
  body: string;
  cost_usd: number;
  ms: number;
  created_at: string;
};

/** AC-07's order limit (R-10, R-13). */
export const AC07_LIMIT_USD = 10;
/** How many facts the reader checks. */
export const AC07_SAMPLE_SIZE = 20;

/* ------------------------------- the sample ------------------------------- */

/** A small seeded generator (mulberry32): the same seed draws the same
 * facts on any machine. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `items` in the order a generator gives (Fisher–Yates). */
function shuffled<T>(items: T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The first `n` of `items` in a seeded order (Fisher–Yates). */
export function seededPick<T>(items: T[], seed: number, n: number): T[] {
  return shuffled(items, seeded(seed)).slice(0, n);
}

/** One fact the final report names, where it first stands. */
export type FaktaDiLaporan = {
  key: string;
  /** The value as the report prints it. */
  nilai: string;
  /** The sentence as the report prints it. */
  kalimat: string;
  /** The report section (its last "#" heading) it stands under. */
  bagian: string;
  /** Evidence ids behind the fact. */
  ids: string[];
  /** Their sources as the report labels them. */
  sumber: Array<{ id: string; sumber: string }>;
  /** The fact as stored: numerator and denominator. */
  x: number;
  y: number;
  /** False for a cell of a code-made table (no sentence of the report
   * names it by reference): then `tabel` says where it stands. */
  diKalimat: boolean;
  tabel?: { nama: SelTabel["tabel"]; baris: string; kolom: string };
};

/** The report tables' names as the report heads them. */
const NAMA_TABEL: Record<SelTabel["tabel"], string> = {
  pertanyaan: "Hasil pertanyaan demi pertanyaan",
  merek: "Merek yang disebut untuk pertanyaan tanpa nama",
  situs: "Situs yang dikutip ChatGPT",
};

/** How many of the 20 come from the report's sentences (Fable, PR #270
 * 2b): the rest come from the code-made tables' cells. */
export const AC07_FROM_SENTENCES = 12;

const REF = /\{\{(?!kutip:)([^{}|]+?)(?:\s*\|\s*[xy])?\s*\}\}/g;
const squash = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * Every distinct fact the final text names by reference (`{{key}}`), in
 * order, with the first sentence it stands in, filled the way the report
 * fills it. Code-made tables carry no references and are not listed.
 */
export function factsInReport(
  finalText: string,
  book: FactBook,
): FaktaDiLaporan[] {
  const out: FaktaDiLaporan[] = [];
  const seen = new Set<string>();
  let bagian = "";
  for (const line of finalText.split("\n")) {
    const h = /^#{1,3}\s+(.+)$/.exec(line);
    if (h) bagian = h[1].trim();
    for (const s of sentences(line)) {
      for (const m of s.matchAll(REF)) {
        const key = m[1].trim();
        if (seen.has(key)) continue;
        const f = lookupFact(book, key);
        if (!f) continue;
        seen.add(key);
        out.push({
          key,
          nilai: squash(renderRefs(m[0], book).text),
          kalimat: squash(renderRefs(s, book).text),
          bagian,
          ids: f.ids,
          sumber: f.ids.map((id) => ({
            id,
            sumber: book.evidence[id]?.label ?? "bukti tidak dikenal",
          })),
          x: f.x,
          y: f.y,
          diKalimat: true,
        });
      }
    }
  }
  return out;
}

/**
 * Every distinct "x dari y" cell of the code-made tables the final text
 * places (`[[tabel:…]]`), in the report's order, as sample rows. A fact the
 * sentences already name, or an earlier cell already shows, is not listed
 * again.
 */
export function factsInTables(
  finalText: string,
  book: FactBook,
  kasus: Pick<KasusRakit, "clinic" | "questions">,
  named: ReadonlySet<string> = new Set(),
): FaktaDiLaporan[] {
  const placed = (["pertanyaan", "merek", "situs"] as const).filter((t) =>
    finalText.includes(`[[tabel:${t}]]`),
  );
  const seen = new Set(named);
  const out: FaktaDiLaporan[] = [];
  for (const c of selTabel(book, kasus, placed)) {
    if (seen.has(c.key)) continue;
    seen.add(c.key);
    out.push({
      key: c.key,
      nilai: c.nilai,
      kalimat: "",
      bagian: "",
      ids: c.fact.ids,
      sumber: c.fact.ids.map((id) => ({
        id,
        sumber: book.evidence[id]?.label ?? "bukti tidak dikenal",
      })),
      x: c.fact.x,
      y: c.fact.y,
      diKalimat: false,
      tabel: { nama: c.tabel, baris: c.baris, kolom: c.kolom },
    });
  }
  return out;
}

/** A stored time in milliseconds: ISO, or SQLite's "YYYY-MM-DD HH:MM:SS"
 * (UTC). */
function waktu(at: string): number {
  const iso = /^\d{4}-\d\d-\d\d \d/.test(at) ? `${at.replace(" ", "T")}Z` : at;
  return Date.parse(iso);
}

/** Where a sample row stands in the report. */
function tempat(f: FaktaDiLaporan): string {
  return f.tabel
    ? `tabel "${NAMA_TABEL[f.tabel.nama]}", baris "${f.tabel.baris}", kolom "${f.tabel.kolom}"`
    : `kalimat (bagian "${f.bagian}"): ${f.kalimat}`;
}

/** The main suggestion (the report's first "Hal") and what stands behind
 * it, from R-08's saved result and the investigator's sheet. */
export function dasarSaranUtama(report: FaktaSavedReport) {
  const utama = report.periksa.saran[0] ?? null;
  const lembar =
    report.periksa.lembar?.saran.find((s) => s.prioritas === 1) ?? null;
  return { utama, lembar };
}

const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");

/** The AC-07 checklist, as Markdown. */
export function ac07Sample(input: {
  orderId: string;
  seed: number;
  report: FaktaSavedReport;
  finalText: string;
  book: FactBook;
  /** The clinic and the frozen questions the tables print. */
  kasus: Pick<KasusRakit, "clinic" | "questions">;
  /** When the seed was recorded (`clinic:ac07-seed`) and when the order
   * was made: the seed must come first. */
  seedTercatat?: string;
  pesananDibuat?: string | null;
  n?: number;
}): {
  markdown: string;
  picked: FaktaDiLaporan[];
  /** Distinct facts in the report's sentences. */
  total: number;
  /** Distinct further facts in the tables' "x dari y" cells. */
  totalTabel: number;
} {
  const n = input.n ?? AC07_SAMPLE_SIZE;
  const all = factsInReport(input.finalText, input.book);
  const named = new Set(all.map((f) => f.key));
  const cells = factsInTables(input.finalText, input.book, input.kasus, named);
  // One seed, one generator: the sentences' facts are shuffled first, then
  // the cells. Up to 12 come from the sentences, the rest from the cells;
  // when the cells run out, further sentence facts fill in. Never padded
  // from outside the report.
  const random = seeded(input.seed);
  const s = shuffled(all, random);
  const t = shuffled(cells, random);
  const fromS = Math.min(s.length, AC07_FROM_SENTENCES);
  const fromT = Math.min(t.length, n - fromS);
  const extraS = Math.min(s.length - fromS, n - fromS - fromT);
  const order = new Map(
    [...all, ...cells].map((f, i) => [`${f.diKalimat}:${f.key}`, i]),
  );
  const rank = (f: FaktaDiLaporan) => order.get(`${f.diKalimat}:${f.key}`)!;
  const picked = [
    ...s.slice(0, fromS + extraS).sort((a, b) => rank(a) - rank(b)),
    ...t.slice(0, fromT).sort((a, b) => rank(a) - rank(b)),
  ];
  const population = all.length + cells.length;
  const before =
    input.seedTercatat && input.pesananDibuat
      ? waktu(input.seedTercatat) < waktu(input.pesananDibuat)
      : null;
  const { utama, lembar } = dasarSaranUtama(input.report);
  const lines = [
    `# AC-07: ${picked.length} fakta acak untuk pembaca independen`,
    "",
    `- Pesanan: ${input.orderId}`,
    `- Angka awal undian (seed): ${input.seed}`,
    `- Seed dicatat: ${input.seedTercatat ?? "tidak tercatat"}; pesanan dibuat: ${input.pesananDibuat ?? "tidak diketahui (rekaman tanpa order.json, misalnya putar ulang; untuk AC-07 periksa dari ekspor pesanan)"}${before === null ? "" : before ? "; seed dicatat sebelum pesanan dibuat" : "; SEED DICATAT SESUDAH PESANAN DIBUAT: sampel ini tidak sah untuk AC-07"}`,
    `- Populasi: ${population} fakta berbeda di laporan = ${all.length} yang disebut kalimat laporan + ${cells.length} sel "x dari y" lain di tabel buatan kode (${(["pertanyaan", "merek", "situs"] as const).map((k) => `${NAMA_TABEL[k]} ${cells.filter((c) => c.tabel?.nama === k).length}`).join(", ")}). Buku fakta di luar laporan tidak ikut.`,
    `- Diundi: ${fromS + extraS} dari kalimat${extraS ? ` (${AC07_FROM_SENTENCES} ditambah ${extraS} karena sel tabel kurang)` : ""}, ${fromT} dari sel tabel.`,
    ...(population < n
      ? [
          `- **Populasi hanya ${population}, kurang dari ${n}.** Semua fakta laporan diambil, tidak ditambah dari luar laporan. Sebut ini di laporan AC-07.`,
        ]
      : []),
    `- Judul laporan: ${input.report.title}`,
    "",
    "Cara memeriksa: untuk tiap baris, buka bukti mentah (jawaban ChatGPT, jawaban Google, halaman, atau profil) lewat nomor buktinya, hitung sendiri, lalu tulis cocok atau selisihnya. Syarat AC-07: nol selisih.",
    "",
    "| No. | Kunci fakta | Nilai di laporan | x / y tersimpan | Tempat di laporan | Bukti | Cocok? |",
    "|---:|---|---|---|---|---|---|",
    ...picked.map(
      (f, i) =>
        `| ${i + 1} | \`${f.key}\` | ${cell(f.nilai)} | ${f.x} / ${f.y} | ${cell(tempat(f))} | ${f.ids.length ? f.ids.join(", ") : `(nol: periksa ke-${f.y} jawaban yang dihitung untuk kunci ini)`} | |`,
    ),
    "",
    "## Sumber bukti yang dipakai",
    "",
    ...[
      ...new Map(
        picked.flatMap((f) => f.sumber).map((s) => [s.id, s.sumber]),
      ).entries(),
    ]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([id, sumber]) => `- ${id}: ${sumber}`),
    "",
    "## Dasar saran utama",
    "",
  ];
  if (!utama) lines.push('Laporan ini tidak punya saran utama ("Hal").');
  else {
    lines.push(
      `- Saran utama: ${utama.judul}`,
      `- Temuan yang disebut: ${utama.temuan.length ? utama.temuan.map((t) => `Temuan ${t}`).join(", ") : "tidak ada"}`,
      ...(utama.rujukan.length
        ? [
            "- Fakta yang dirujuk:",
            ...utama.rujukan.map(
              (r) =>
                `  - \`${r.key}\`: ${r.nilai}; bukti ${r.ids.join(", ") || "-"}`,
            ),
          ]
        : ["- Fakta yang dirujuk: tidak ada"]),
      ...(utama.kutipan.length
        ? [
            "- Kutipan:",
            ...utama.kutipan.map(
              (k) => `  - ${k.id} (${k.sumber}): "${k.teks}"`,
            ),
          ]
        : ["- Kutipan: tidak ada"]),
      `- Bukti lain yang dikutip kalimat temuannya: ${(utama.bukti ?? []).map((b) => `${b.id} (${b.sumber})`).join("; ") || "tidak ada"}`,
      ...(utama.dasarDibuang.length
        ? [
            "- Kalimat temuan yang dibuang kode (bukan dasar):",
            ...utama.dasarDibuang.map((d) => `  - ${d}`),
          ]
        : []),
    );
  }
  if (lembar)
    lines.push(
      "",
      `Di lembar penyelidik: saran ${lembar.nomor} (prioritas 1, ${lembar.status}), sasaran "${lembar.sasaran}", temuan ${lembar.temuan.join(", ") || "-"}.`,
      ...lembar.keadaan.kutipan.map(
        (k) => `- keadaan sekarang, kutipan ${k.id}: "${k.teks}"`,
      ),
      ...lembar.keadaan.cari.map(
        (c) =>
          `- keadaan sekarang, cari "${c.frasa}" di ${c.tempat}: ${c.ditemukan.length ? `ditemukan di ${c.ditemukan.map((f) => f.id).join(", ")}` : "tidak ditemukan"}`,
      ),
    );
  lines.push("");
  return {
    markdown: lines.join("\n"),
    picked,
    total: all.length,
    totalTabel: cells.length,
  };
}

/* ------------------------------ the measure ------------------------------- */

type CallBody = {
  langkah: string;
  percobaan?: number;
  masuk?: number;
  keluar?: number;
  text?: string;
  model?: string;
  tokenMasuk?: number | null;
  tokenKeluar?: number | null;
  maxTokens?: number;
  cut?: number;
  waktuHabis?: number;
  terputus?: number;
  taksiran?: number;
  belumTerkirim?: number;
  lewatTarget?: number | boolean;
  error?: string;
};

/** One model call or failed try, as the measure prints it. */
export type Ukuran = {
  /** When it was recorded. */
  at: string;
  tahap: string;
  langkah: string;
  percobaan: number | null;
  hasil:
    | "tersimpan"
    | "terpotong"
    | "waktu habis"
    | "proses berhenti"
    | "tidak terkirim"
    | "gagal";
  masuk: number | null;
  keluar: number | null;
  tokenMasuk: number | null;
  tokenKeluar: number | null;
  ms: number;
  /** Share of the 192-second target, in percent. */
  persenTarget: number;
  lewatTarget: boolean;
  costUsd: number;
  taksiran: boolean;
};

const TAHAP_OF: Record<string, string> = {
  "f-l1-call": "L1",
  "f-l1-gagal": "L1",
  "f-l3-call": "L3",
  "f-l3-gagal": "L3",
  "f-l5-call": "L5",
  "f-l5-gagal": "L5",
};

function hasilOf(kind: string, b: CallBody): Ukuran["hasil"] {
  if (kind.endsWith("-call")) return "tersimpan";
  if (b.belumTerkirim) return "tidak terkirim";
  if (b.waktuHabis) return "waktu habis";
  if (b.terputus) return "proses berhenti";
  if (b.cut) return "terpotong";
  return "gagal";
}

/** Every model call of the order's report half (and of its data half on a
 * stored order: the brand grouping and the name-form classifier), in the
 * order they were made. */
export function ukuranPanggilan(rows: RecordRow[]): Ukuran[] {
  const out: Ukuran[] = [];
  for (const r of rows) {
    const pct = (ms: number) => Math.round((ms / FAKTA_TARGET_MS) * 1000) / 10;
    if (TAHAP_OF[r.kind]) {
      const b = JSON.parse(r.body) as CallBody;
      const hasil = hasilOf(r.kind, b);
      out.push({
        at: r.created_at,
        tahap: TAHAP_OF[r.kind],
        langkah: b.langkah,
        percobaan: b.percobaan ?? null,
        hasil,
        masuk: b.masuk ?? null,
        keluar: b.keluar ?? (b.text !== undefined ? b.text.length : null),
        tokenMasuk: b.tokenMasuk ?? null,
        tokenKeluar: b.tokenKeluar ?? null,
        ms: r.ms,
        persenTarget: pct(r.ms),
        lewatTarget: r.ms > FAKTA_TARGET_MS || !!b.lewatTarget,
        costUsd: r.cost_usd,
        taksiran: !!b.taksiran,
      });
    } else if (
      r.kind === "brands-try" ||
      r.kind === "name-forms" ||
      r.kind === "name-forms-try"
    ) {
      out.push({
        at: r.created_at,
        tahap: r.kind === "brands-try" ? "data" : "R-03",
        langkah: r.kind === "brands-try" ? "analyst brands" : "bentuk nama",
        percobaan:
          r.kind === "brands-try" ? Number(r.item.split("#")[0]) || null : null,
        hasil: r.kind === "name-forms-try" ? "gagal" : "tersimpan",
        masuk: null,
        keluar: null,
        tokenMasuk: null,
        tokenKeluar: null,
        ms: r.ms,
        persenTarget: pct(r.ms),
        lewatTarget: r.ms > FAKTA_TARGET_MS,
        costUsd: r.cost_usd,
        taksiran: false,
      });
    }
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

/** One L1 part's first answer as the measure counts it. */
export type RujukanPertama = {
  bagian: string;
  total: number;
  dikenal: number;
  /** Set when the part's first try was not a saved answer (other than a
   * cut that split it): then it is not counted, and this says why. */
  tidakDihitung?: string;
};

/**
 * The share of known references in each L1 part's first answer and in the
 * synthesis's. Only the FIRST try of a step counts (Fable, PR #270 2d
 * note 1): when it failed, a later saved try is not taken for it, and the
 * part is listed as not counted. A part whose first try was cut counts its
 * two halves' first tries together.
 */
export function rujukanPertama(
  rows: RecordRow[],
  book: FactBook,
): RujukanPertama[] {
  const tries = rows
    .filter((r) => r.kind === "f-l1-call" || r.kind === "f-l1-gagal")
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((r) => ({
      saved: r.kind === "f-l1-call",
      body: JSON.parse(r.body) as CallBody & { text?: string },
    }));
  const first = (langkah: string) =>
    tries.find((t) => t.body.langkah === langkah);
  const why = (t: ReturnType<typeof first>, langkah: string) =>
    !t
      ? `${langkah}: tidak ada percobaan`
      : `${langkah}: percobaan pertama ${hasilOf("f-l1-gagal", t.body)}`;
  const count = (
    bagian: string,
    steps: string[],
    texts: (text: string) => string[],
  ): RujukanPertama => {
    const firsts = steps.map((s) => ({ s, t: first(s) }));
    const bad = firsts.filter(({ t }) => !t?.saved);
    if (bad.length)
      return {
        bagian,
        total: 0,
        dikenal: 0,
        tidakDihitung: bad.map(({ s, t }) => why(t, s)).join("; "),
      };
    return {
      bagian,
      ...knownRefs(
        firsts.flatMap(({ t }) => texts(t!.body.text ?? "")),
        book,
      ),
    };
  };
  const partTexts = (text: string) => bagianTexts(parseBagian(text));
  const out: RujukanPertama[] = [];
  for (let n = 1; n <= 4; n++) {
    const whole = first(`bagian-${n}`);
    if (!whole) continue;
    out.push(
      !whole.saved && whole.body.cut
        ? count(
            `bagian-${n} (dua paruh)`,
            [`bagian-${n}a`, `bagian-${n}b`],
            partTexts,
          )
        : count(`bagian-${n}`, [`bagian-${n}`], partTexts),
    );
  }
  if (first("sintesis"))
    out.push(
      count("sintesis", ["sintesis"], (text) =>
        sintesisTexts(parseSintesis(text)),
      ),
    );
  return out;
}

/** One `provider_spend` row of the order, as `export.sh` writes it
 * (`provider_spend.json`). Money in units: USD 1 = 100,000,000. */
export type SpendRow = {
  kind: string;
  status: string;
  provider: string;
  stage: string;
  reserved_units: number;
  held_units: number;
};

/** Recorded model cost against the cost ledger, per ledger stage. */
function bandingBukuBiaya(calls: Ukuran[], spend: SpendRow[]): string[] {
  const orderCalls = spend.filter((r) => r.kind === "order_call");
  const ledger = (stage: string, status: string) =>
    orderCalls
      .filter((r) => r.stage === stage && r.status === status)
      .reduce((s, r) => s + r.held_units, 0) / SPEND_UNITS_PER_USD;
  const recorded = (tahap: string[]) =>
    calls
      .filter((c) => tahap.includes(c.tahap))
      .reduce((s, c) => s + c.costUsd, 0);
  const rowsOut = [
    {
      stage: "report",
      label: "report (L1, L3, L5)",
      rec: recorded(["L1", "L3", "L5"]),
    },
    {
      stage: "observation",
      label: "observation (analis merek, bentuk nama, dan penyedia data)",
      rec: recorded(["data", "R-03"]),
    },
  ].map((r) => ({
    ...r,
    settled: ledger(r.stage, "settled"),
    held: ledger(r.stage, "reserved"),
  }));
  const other = orderCalls.filter(
    (r) => r.stage !== "report" && r.stage !== "observation",
  ).length;
  return [
    "| Tahap di buku biaya | Biaya di catatan pesanan (USD) | provider_spend selesai (USD) | provider_spend masih ditahan (USD) | Selisih selesai − catatan (USD) |",
    "|---|---:|---:|---:|---:|",
    ...rowsOut.map(
      (r) =>
        `| ${r.label} | ${usd(r.rec)} | ${usd(r.settled)} | ${usd(r.held)} | ${usd(r.settled - r.rec)} |`,
    ),
    "",
    '- Untuk "report", selisih selesai − catatan seharusnya dekat nol. Bila tidak, sebut di laporan AC-07: catatan pesanan atau buku biaya ada yang meleset.',
    '- "observation" di buku biaya juga memuat panggilan penyedia data (ChatGPT, Google, halaman, profil) yang tidak ada di tabel panggilan di atas, jadi selisihnya wajar.',
    '- "Masih ditahan" adalah reservasi yang belum diselesaikan (misalnya panggilan yang putus waktu). Ia tetap dihitung terhadap batas pesanan.',
    ...(other
      ? [`- ${other} baris provider_spend lain dengan tahap tak dikenal.`]
      : []),
  ];
}

const usd = (n: number) => n.toFixed(4);
const num = (n: number | null) => (n === null ? "-" : n.toLocaleString("id"));

/** The AC-07 measure, as Markdown. `stored`: the order came from stored
 * data (R-13), so its brand grouping counts against the gate too. */
export function ac07Measure(input: {
  orderId: string;
  rows: RecordRow[];
  book: FactBook | null;
  stored?: boolean;
  /** The order's `provider_spend` rows (`provider_spend.json` of
   * `export.sh`); null when the records have none (a replay). */
  spend?: SpendRow[] | null;
}): { markdown: string; calls: Ukuran[]; totalUsd: number } {
  const calls = ukuranPanggilan(input.rows);
  const totalUsd = calls.reduce((s, c) => s + c.costUsd, 0);
  const lewat = calls.filter((c) => c.lewatTarget);
  const allRefs = input.book ? rujukanPertama(input.rows, input.book) : [];
  const refs = allRefs.filter((r) => !r.tidakDihitung);
  const skipped = allRefs.filter((r) => r.tidakDihitung);
  const all = refs.reduce(
    (a, r) => ({ total: a.total + r.total, dikenal: a.dikenal + r.dikenal }),
    { total: 0, dikenal: 0 },
  );
  const share = (r: { total: number; dikenal: number }) =>
    r.total ? `${Math.round((r.dikenal / r.total) * 1000) / 10}%` : "-";
  const gate = input.stored ? faktaStoredOrderNeedUsd() : faktaReportNeedUsd();
  const gateOf = new Map(faktaGateRows().map((g) => [g.step, g.usd]));
  const lines = [
    `# AC-07: ukuran panggilan pesanan ${input.orderId}`,
    "",
    `Sasaran waktu tiap panggilan: ${FAKTA_TARGET_MS / 1000} detik (80% dari batas 240 detik), diukur dari permintaan dikirim sampai jawaban lengkap.`,
    "",
    "| No. | Tahap | Langkah | Percobaan | Hasil | Masuk (karakter) | Keluar (karakter) | Token masuk | Token keluar | Detik | % dari 192 dtk | Biaya USD | Taksiran tabel USD |",
    "|---:|---|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|",
    ...calls.map((c, i) => {
      const est = gateOf.get(`f-${c.tahap.toLowerCase()}-${c.langkah}`);
      return `| ${i + 1} | ${c.tahap} | ${c.langkah} | ${c.percobaan ?? "-"} | ${c.hasil}${c.lewatTarget ? " (lewat 192 dtk)" : ""} | ${num(c.masuk)} | ${num(c.keluar)} | ${num(c.tokenMasuk)} | ${num(c.tokenKeluar)} | ${(c.ms / 1000).toFixed(1)} | ${c.persenTarget}% | ${usd(c.costUsd)}${c.taksiran ? " (taksiran)" : ""} | ${est === undefined ? "-" : usd(est)} |`;
    }),
    "",
    "## Rujukan dikenal pada jawaban pertama L1",
    "",
    ...(input.book
      ? [
          "| Bagian | Rujukan | Dikenal | Bagian dikenal |",
          "|---|---:|---:|---:|",
          ...refs.map(
            (r) => `| ${r.bagian} | ${r.total} | ${r.dikenal} | ${share(r)} |`,
          ),
          ...skipped.map((r) => `| ${r.bagian} | - | - | tidak dihitung |`),
          `| **Semua** | ${all.total} | ${all.dikenal} | ${share(all)} |`,
          "",
          "Hanya percobaan PERTAMA tiap langkah yang dihitung. Jawaban dari percobaan kedua atau sesudah Lanjutkan tidak pernah dianggap jawaban pertama. Bagian yang percobaan pertamanya terpotong dihitung dari percobaan pertama kedua paruhnya.",
          ...(skipped.length
            ? [
                "",
                "Tidak dihitung, karena percobaan pertamanya tidak tersimpan:",
                ...skipped.map((r) => `- ${r.bagian}: ${r.tidakDihitung}`),
              ]
            : []),
          "",
          `Syarat AC-07: ≥95%. Hasil: ${share(all)}, ${
            skipped.length
              ? `belum bisa dinyatakan lulus: ${skipped.length} langkah tanpa jawaban pertama yang tersimpan (sebut di laporan AC-07)`
              : all.total && all.dikenal / all.total >= 0.95
                ? "lulus"
                : "belum lulus"
          }.`,
        ]
      : ["Buku fakta tidak ada di rekaman, jadi tidak dihitung."]),
    "",
    "## Biaya tercatat dibanding buku biaya (provider_spend)",
    "",
    ...(input.spend
      ? bandingBukuBiaya(calls, input.spend)
      : [
          "provider_spend tidak ada di rekaman ini, jadi tidak dibandingkan. Putar ulang tidak punya buku biaya. Untuk AC-07 sungguhan, `export.sh` menulis `provider_spend.json` (hanya baca) di samping rekaman pesanan.",
        ]),
    "",
    "## Jumlah",
    "",
    `- Panggilan dan percobaan: ${calls.length}; terpotong ${calls.filter((c) => c.hasil === "terpotong").length}; waktu habis ${calls.filter((c) => c.hasil === "waktu habis").length}; proses berhenti ${calls.filter((c) => c.hasil === "proses berhenti").length}`,
    `- Lewat 192 detik: ${lewat.length}${lewat.length ? ` (${lewat.map((c) => `${c.tahap} ${c.langkah}`).join(", ")}); AC-07 tidak lulus untuk syarat waktu` : ""}`,
    `- Panggilan terlama: ${calls.length ? `${(Math.max(...calls.map((c) => c.ms)) / 1000).toFixed(1)} detik` : "-"}`,
    `- Biaya tercatat: USD ${usd(totalUsd)}${calls.some((c) => c.taksiran) ? " (termasuk taksiran untuk panggilan yang biayanya belum diketahui)" : ""}`,
    `- Gerbang ${input.stored ? "pesanan dari data tersimpan (analis merek + paruh laporan)" : "paruh laporan"}: USD ${usd(gate)}; biaya tercatat ${totalUsd <= gate ? "di bawah" : "DI ATAS"} gerbang`,
    `- Batas pesanan AC-07: USD ${AC07_LIMIT_USD}; sisa USD ${usd(AC07_LIMIT_USD - totalUsd)}`,
    "",
  ];
  return { markdown: lines.join("\n"), calls, totalUsd };
}
