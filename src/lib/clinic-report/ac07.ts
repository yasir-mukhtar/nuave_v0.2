/**
 * Spec 032 AC-07 (PR E5c; Astra, `89-astra-e5.md` point 4): two offline
 * tools for the paid AC-07 test, both read the order's saved records only
 * (the export of `scripts/clinic-replay/export.sh`, or the replay's own) and
 * never call a model or a data provider:
 *
 * - `ac07Sample` (`npm run clinic:ac07-sample`): 20 distinct facts drawn
 *   from those the final report names, with a stored seed, as a checklist
 *   for an independent reader to check against the raw data (fact key, the
 *   value the report shows, the sentence it stands in, evidence ids), plus
 *   the basis of the main suggestion;
 * - `ac07Measure` (`npm run clinic:ac07-measure`): per model call its sizes,
 *   tokens, time against the 192-second target, cut or timeout, and cost;
 *   the share of known references in the first answer of each L1 part; and
 *   the totals against the gate and the USD 10 order limit.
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

/** The first `n` of `items` in a seeded order (Fisher–Yates). */
export function seededPick<T>(items: T[], seed: number, n: number): T[] {
  const out = [...items];
  const random = seeded(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.slice(0, n);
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
  /** False for a fact drawn from the rest of the fact book (no sentence
   * of the report names it by reference). */
  diKalimat: boolean;
};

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

/** A stored fact of the book (with a denominator) as a sample row. */
function bookFact(key: string, book: FactBook): FaktaDiLaporan {
  const f = book.facts[key];
  return {
    key,
    nilai: squash(renderRefs(`{{${key}}}`, book).text),
    kalimat: "",
    bagian: "",
    ids: f.ids,
    sumber: f.ids.map((id) => ({
      id,
      sumber: book.evidence[id]?.label ?? "bukti tidak dikenal",
    })),
    x: f.x,
    y: f.y,
    diKalimat: false,
  };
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
  n?: number;
}): { markdown: string; picked: FaktaDiLaporan[]; total: number } {
  const n = input.n ?? AC07_SAMPLE_SIZE;
  const all = factsInReport(input.finalText, input.book);
  const order = new Map(all.map((f, i) => [f.key, i]));
  const picked = seededPick(all, input.seed, n).sort(
    (a, b) => order.get(a.key)! - order.get(b.key)!,
  );
  // Fewer facts in the report's sentences than the sample needs: the rest
  // is drawn, with the same seed, from the other stored facts of the book
  // that have a denominator (the code-made tables and appendices print
  // from the same book).
  const named = new Set(all.map((f) => f.key));
  const tambahan =
    picked.length < n
      ? seededPick(
          Object.keys(input.book.facts)
            .filter((k) => !named.has(k) && input.book.facts[k].y > 0)
            .sort(),
          input.seed,
          n - picked.length,
        )
          .sort()
          .map((k) => bookFact(k, input.book))
      : [];
  picked.push(...tambahan);
  const { utama, lembar } = dasarSaranUtama(input.report);
  const lines = [
    `# AC-07: 20 fakta acak untuk pembaca independen`,
    "",
    `- Pesanan: ${input.orderId}`,
    `- Angka awal undian (seed): ${input.seed}`,
    `- Fakta berbeda yang disebut kalimat laporan: ${all.length}; diundi dari situ ${picked.length - tambahan.length}${tambahan.length ? `; ${tambahan.length} sisanya diundi dari fakta lain di buku fakta (ditandai "tabel/buku")` : ""}`,
    `- Judul laporan: ${input.report.title}`,
    "",
    "Cara memeriksa: untuk tiap baris, buka bukti mentah (jawaban ChatGPT, jawaban Google, halaman, atau profil) lewat nomor buktinya, hitung sendiri, lalu tulis cocok atau selisihnya. Syarat AC-07: nol selisih.",
    "",
    "| No. | Kunci fakta | Nilai di laporan | x / y tersimpan | Kalimat di laporan | Bagian | Bukti | Cocok? |",
    "|---:|---|---|---|---|---|---|---|",
    ...picked.map(
      (f, i) =>
        `| ${i + 1} | \`${f.key}\` | ${cell(f.nilai)} | ${f.x} / ${f.y} | ${f.diKalimat ? cell(f.kalimat) : "tabel/buku: tidak disebut di kalimat laporan"} | ${f.diKalimat ? cell(f.bagian) : "-"} | ${f.ids.length ? f.ids.join(", ") : `(nol: periksa ke-${f.y} jawaban yang dihitung untuk kunci ini)`} | |`,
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
  return { markdown: lines.join("\n"), picked, total: all.length };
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

/** The share of known references in each L1 part's first saved answer (a
 * split part: its two halves together) and in the synthesis's. */
export function rujukanPertama(
  rows: RecordRow[],
  book: FactBook,
): Array<{ bagian: string; total: number; dikenal: number }> {
  const saved = rows
    .filter((r) => r.kind === "f-l1-call")
    .map((r) => JSON.parse(r.body) as CallBody & { text: string });
  const first = (langkah: string) => saved.find((b) => b.langkah === langkah);
  const out: Array<{ bagian: string; total: number; dikenal: number }> = [];
  for (let n = 1; n <= 4; n++) {
    const parts = first(`bagian-${n}`)
      ? [first(`bagian-${n}`)!]
      : [first(`bagian-${n}a`), first(`bagian-${n}b`)].filter(
          (b): b is CallBody & { text: string } => !!b,
        );
    if (!parts.length) continue;
    const texts = parts.flatMap((p) => bagianTexts(parseBagian(p.text)));
    out.push({
      bagian: parts.length > 1 ? `bagian-${n} (dua paruh)` : `bagian-${n}`,
      ...knownRefs(texts, book),
    });
  }
  const s = first("sintesis");
  if (s)
    out.push({
      bagian: "sintesis",
      ...knownRefs(sintesisTexts(parseSintesis(s.text)), book),
    });
  return out;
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
}): { markdown: string; calls: Ukuran[]; totalUsd: number } {
  const calls = ukuranPanggilan(input.rows);
  const totalUsd = calls.reduce((s, c) => s + c.costUsd, 0);
  const lewat = calls.filter((c) => c.lewatTarget);
  const refs = input.book ? rujukanPertama(input.rows, input.book) : [];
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
          `| **Semua** | ${all.total} | ${all.dikenal} | ${share(all)} |`,
          "",
          `Syarat AC-07: ≥95%. Hasil: ${share(all)}, ${all.total && all.dikenal / all.total >= 0.95 ? "lulus" : "belum lulus"}.`,
        ]
      : ["Buku fakta tidak ada di rekaman, jadi tidak dihitung."]),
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
