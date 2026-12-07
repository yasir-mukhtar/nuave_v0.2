/**
 * Spec 032 R-06, R-07 (PR E4, Astra `84-astra-e4.md`): the writer (L3) and
 * the one reader (L5) of a `fakta` report.
 *
 * L3 gets ONLY the sheet that passed: every kept sentence with its number
 * (`T3.2`, `C1`, `K1`, and `A1` for code's own question counts), its
 * references and quotes as they stand, the limits of what each kind of
 * sentence may conclude, and the suggestions code lets be priorities. No
 * raw evidence. Every factual paragraph of the draft names its claim
 * numbers as `[[klaim:T3.1,T3.2]]`; code checks the draft against the sheet
 * (`periksaNaskah`) and strips the markers before assembly.
 *
 * L5 reads once: the draft, the writer's sheet, the fact dictionary, and,
 * per suggestion, passages code chose from its target (the closest lines,
 * and the first search hits that contradict it). It answers a verdict per
 * suggestion (`pertahankan` / `turunkan` / `buang`) with the deciding
 * evidence id and the exact passage, and R-07 replacement pairs. Code
 * checks that the passage stands in that target; a verdict whose passage
 * does not is rejected and shown. A verdict never makes a priority of a
 * suggestion code did not let be one.
 */
import { squash } from "./answer-text";
import type { SearchIndex } from "./evidence-table";
import { compactFacts, lookupFact, type FactBook } from "./fact-book";
import { berkasBaris } from "./fakta-berkas";
import {
  jsonObject,
  UnreadableSheetError,
  type HasilLembar,
  type KlaimLembar,
  type SaranHasil,
} from "./fakta-lembar";
import { periksa, statusProfil, uraiMasalah } from "./periksa";

// ------------------------------------------------------------ the sheet

/** One claim the writer may use, and what it stands on. */
export type KlaimPenulis = {
  id: string;
  teks: string;
  /** Reference keys (`chatgpt.P1.sendiri`, without `|x`/`|y`). */
  refs: string[];
  kutipan: Array<{ id: string; teks: string }>;
};

/** What L3 gets, and what code checks its draft against. */
export type MasukanNaskah = {
  /** The sheet text the writer reads. */
  text: string;
  klaim: Record<string, KlaimPenulis>;
  /** Suggestion numbers that are priorities, in order. */
  prioritas: number[];
  /** Every word of the claims and suggestions (for "kata baru"). */
  kosakata: string[];
  /** Claims of the sheet left out of the writer's input because code
   * found them false against the evidence table (a typed profile fetch
   * status: AC-07, "Profil Google SATU Dental gagal diambil"), with why. */
  dibuang?: Array<{ id: string; teks: string; alasan: string }>;
};

const REF_KEY = /\{\{(?!kutip:)([^{}|]+?)(?:\s*\|\s*[xy])?\s*\}\}/g;
const QUOTE = /\{\{kutip:([A-Z]-[A-Z0-9]+(?:-\d+)?):"([^"{}]*)"\}\}/g;
/** `[[klaim:T3.1, S2]]`: the claims a paragraph of the draft stands on. */
export const KLAIM_MARK = /\[\[klaim:([^\]\n]*)\]\]/g;

const refsOf = (t: string) => [
  ...new Set([...t.matchAll(REF_KEY)].map((m) => m[1].trim())),
];
const quotesOf = (t: string) =>
  [...t.matchAll(QUOTE)].map((m) => ({ id: m[1], teks: m[2] }));
const wordsOf = (t: string) =>
  t
    .replace(/\{\{[^]*?\}\}/g, " ")
    .replace(/\[\[[^\]]*\]\]/g, " ")
    .toLowerCase()
    .match(/\p{L}{5,}/gu) ?? [];

const LIMITS: Record<string, string> = {
  hitungan:
    "hitungan: jumlahnya hanya lewat rujukan; jumlah tidak membuktikan alasan",
  kutipan:
    "kutipan: menunjukkan apa yang tertulis di sumber itu, bukan alasan AI memilih klinik",
  ketiadaan:
    'ketiadaan: hanya "tidak tertulis sebagai teks di halaman yang kami baca", dengan dasar pencariannya',
  dugaan: "dugaan: tulis sebagai dugaan, bukan sebagai sebab yang terbukti",
};

/**
 * The writer's sheet from the structured sheet (PR E4): claims by number,
 * with their kind and limit, the priority suggestions with why code lets
 * them be priorities, and the others with why not.
 */
export function naskahInput(hasil: HasilLembar, book: FactBook): MasukanNaskah {
  const klaim: Record<string, KlaimPenulis> = {};
  const add = (id: string, teks: string) =>
    (klaim[id] = { id, teks, refs: refsOf(teks), kutipan: quotesOf(teks) });
  const o: string[] = [];
  const line = (k: KlaimLembar) => {
    add(k.id, k.teks);
    const what = k.dasar?.length
      ? `${k.jenis}; dasar Temuan ${k.dasar.join(", ")}`
      : k.jenis;
    return `[${k.id}] (${what}) ${k.teks}`;
  };
  // Code's own claim: how many questions were asked (when the book has it).
  const a1 =
    "Kami mengajukan {{chatgpt.tanpa_nama.pertanyaan_sendiri|y}} pertanyaan yang tidak menyebut nama klinik dan {{chatgpt.bernama.pertanyaan_sendiri|y}} pertanyaan yang menyebut nama klinik.";
  if (refsOf(a1).every((k) => lookupFact(book, k))) {
    o.push("## Klaim dasar dari kode", "");
    add("A1", a1);
    o.push(`[A1] (hitungan) ${a1}`, "");
  }
  // A claim code proves false is never handed to the writer (Fable, PR
  // #277 R1): the stored L1 sheet carries the false SATU status, and a
  // writer that copies it holds the report. The L1 prompts do not change.
  const dibuang: NonNullable<MasukanNaskah["dibuang"]> = [];
  const klaimList = (hasil.klaim ?? []).filter((k) => {
    const salah = statusProfil(k.teks, book);
    if (!salah.length) return true;
    dibuang.push({
      id: k.id,
      teks: k.teks,
      alasan: salah.map(uraiMasalah).join("; "),
    });
    return false;
  });
  const story = klaimList.filter((k) => /^C\d/.test(k.id));
  const answer = klaimList.filter((k) => /^K\d/.test(k.id));
  if (story.length) o.push("## Cerita utama", "", ...story.map(line), "");
  if (answer.length)
    o.push("## Jawaban atas keputusan pemilik", "", ...answer.map(line), "");
  const findings = [
    ...new Set(
      klaimList.filter((k) => k.temuan !== null).map((k) => k.temuan!),
    ),
  ];
  for (const n of findings) {
    const judul = hasil.judulTemuan?.[n] ?? "";
    o.push(`## Temuan ${n}.${judul ? ` ${judul}` : ""}`, "");
    o.push(...klaimList.filter((k) => k.temuan === n).map(line), "");
  }
  const ranked = hasil.saran
    .filter((s) => s.prioritas !== null)
    .sort((a, b) => a.prioritas! - b.prioritas!);
  const open = hasil.saran.filter(
    (s) => s.prioritas === null && s.status !== "ditolak" && !s.gabungKe,
  );
  const unranked = open.filter((s) => s.berkas);
  const observed = open.filter((s) => s.pengamatan);
  const rest = open.filter((s) => !s.berkas && !s.pengamatan);
  const saranLines = (s: SaranHasil) => {
    if (s.berkas) {
      // A bundle's claim holds every reference and quote of the bundle:
      // its paragraph may cite any of them, and nothing else.
      const lines = berkasBaris(s.berkas, book);
      add(`S${s.nomor}`, lines.join("\n"));
      return [`- Sasaran: ${s.sasaran}`, ...lines];
    }
    add(`S${s.nomor}`, s.keadaan.teks);
    return [
      `- Sasaran: ${s.sasaran}`,
      `- Keadaan sekarang: ${s.keadaan.teks}`,
      `- Perubahan: ${s.perubahan}`,
      `- Dasar: ${s.temuan.map((n) => `Temuan ${n}`).join(", ")}`,
    ];
  };
  const why = (s: SaranHasil, prefix: string) =>
    s.alasan.filter((a) => a.startsWith(prefix)).map((a) => `- ${a}`);
  o.push("## Saran prioritas", "");
  if (!ranked.length)
    o.push(
      '(tidak ada. Tulis di bagian 6 satu paragraf tanpa angka: belum ada kekurangan yang terbukti dari data kami. Bila ada "Pengamatan" di bawah, tulis sesudahnya. Bagian 1 tetap menjawab keputusan pemilik.)',
      "",
    );
  for (const s of ranked)
    o.push(
      `[S${s.nomor}] Prioritas ${s.prioritas}.${s.berkas ? " (berkas kode)" : ""}`,
      ...saranLines(s),
      ...(s.berkas
        ? []
        : [`- Yang terbukti kode: ${s.kelayakan?.terbukti ?? ""}`]),
      ...why(s, "Alasan penyelidik"),
      ...(why(s, "Alasan penyelidik").length
        ? []
        : [`- Mengapa prioritas: ${s.kelayakan?.alasan ?? ""}`]),
      "",
    );
  if (observed.length) {
    o.push(
      "## Pengamatan (paling banyak dua, tidak terbukti kode)",
      "",
      'Tulis sesudah semua Hal di bagian 6, masing-masing di bawah judul "### Pengamatan: <judul>", sebagai pengamatan ("di halaman ini kami tidak melihat …"), bukan sebagai Hal.',
      "",
    );
    for (const s of observed)
      o.push(
        `[S${s.nomor}] Pengamatan.`,
        ...saranLines(s),
        ...(s.pembanding ? [`- Pembanding: ${s.pembanding}`] : []),
        `- Mengapa pengamatan: ${s.kelayakan?.alasan ?? ""}`,
        "",
      );
  }
  if (unranked.length) {
    o.push(
      "## Kekurangan terbukti yang bukan prioritas",
      "",
      "Tulis di bagian 7 sebagai daftar pendek: apa kekurangannya dan mengapa belum didahulukan. Jangan menulisnya sebagai Hal.",
      "",
    );
    for (const s of unranked)
      o.push(
        `[S${s.nomor}] (berkas kode)`,
        ...saranLines(s),
        ...s.alasan.map((a) => `- ${a}`),
        "",
      );
  }
  if (rest.length) {
    o.push(
      "## Saran yang bukan prioritas",
      "",
      'Kode menulis bagian "Hal yang perlu Anda periksa" untuk saran ini. Jangan menulisnya sebagai Hal.',
      "",
    );
    for (const s of rest)
      o.push(
        `[S${s.nomor}]${s.kelayakan?.calon ? " (calon prioritas, bukti kata)" : ""}`,
        ...saranLines(s),
        `- Mengapa bukan prioritas: ${s.kelayakan?.alasan ?? s.alasan.join(" ")}`,
        "",
      );
  }
  o.push(
    "## Batas kesimpulan",
    "",
    ...Object.values(LIMITS).map((l) => `- ${l}`),
    "",
  );
  const kosakata = [
    ...new Set(
      [
        ...Object.values(klaim).map((k) => k.teks),
        ...hasil.saran.flatMap((s) => [s.sasaran, s.perubahan]),
        ...Object.values(hasil.judulTemuan ?? {}),
      ].flatMap(wordsOf),
    ),
  ];
  return {
    text: o.join("\n").trim() + "\n",
    klaim,
    prioritas: ranked.map((s) => s.nomor),
    kosakata,
    ...(dibuang.length ? { dibuang } : {}),
  };
}

// ------------------------------------------------------------ the check

/** A paragraph of a draft: its section heading and its text. */
type Paragraf = { heading: string; text: string };

function paragraphs(draft: string): {
  paras: Paragraf[];
  headings: string[];
} {
  const paras: Paragraf[] = [];
  const headings: string[] = [];
  let heading = "";
  let buf: string[] = [];
  const flush = () => {
    if (buf.join("").trim()) paras.push({ heading, text: buf.join("\n") });
    buf = [];
  };
  for (const l of draft.split("\n")) {
    if (/^#{1,4}\s/.test(l)) {
      flush();
      heading = l.replace(/^#+\s*/, "").trim();
      headings.push(l);
    } else if (!l.trim()) flush();
    else buf.push(l);
  }
  flush();
  return { paras, headings };
}

/** The text of one `##` section of a draft (empty when it has none). */
function sectionText(draft: string, heading: RegExp): string {
  const out: string[] = [];
  let inside = false;
  for (const l of draft.split("\n")) {
    if (/^##\s/.test(l)) inside = heading.test(l);
    else if (inside) out.push(l);
  }
  return out.join("\n");
}

/** The sentences of a paragraph, never cut inside `{{…}}`. */
function sentencesIn(text: string): string[] {
  const mask = text.replace(/\{\{[^]*?\}\}/g, (m) => "\u0000".repeat(m.length));
  const out: string[] = [];
  let start = 0;
  for (const m of mask.matchAll(/[.!?](?=\s|$)/g)) {
    const end = (m.index ?? 0) + 1;
    out.push(text.slice(start, end));
    start = end;
  }
  out.push(text.slice(start));
  return out.map((s) => s.trim()).filter(Boolean);
}

const idsIn = (text: string) =>
  [...text.matchAll(KLAIM_MARK)].flatMap((m) =>
    m[1]
      .split(/[,;\s]+/)
      .map((x) => x.trim())
      .filter(Boolean),
  );

export type HasilNaskah = {
  /** Problems that hold the draft (a rewrite, then the queue: R-06). */
  masalah: string[];
  /** The problems against the sheet only (the rest are `periksa`'s, which
   * the assembly check lists again by itself). */
  lembar: string[];
  /** Factual paragraphs that use words found nowhere in the sheet: code
   * cannot judge their meaning ("dikutip" → "menyebabkan" with the same
   * reference), so the reader (L5) and the card get them. */
  kataBaru: Array<{ paragraf: string; kata: string[] }>;
  /** Sentences with no reference, in a paragraph that names claims, whose
   * words are mostly not in the sheet: flagged for the reader and the card,
   * never held (a writer's own warm sentence often reads like this). */
  kalimatBaru?: string[];
};

const short = (s: string) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > 160 ? `${t.slice(0, 157)}…` : t;
};

/**
 * R-06 (PR E4): the draft against the sheet the writer got. Held: a
 * reference not in the sheet, a valid reference of another claim than the
 * ones the paragraph names (a swapped key), a quote moved to another source
 * or not in the named claims, a factual paragraph (a reference, a quote or
 * a digit) without a claim number, a claim number the sheet does not have,
 * a suggestion written as "Hal" that is not a priority, and whatever
 * `periksa` holds at L3 (typed counts, unknown keys, quotes not in their
 * evidence, absolute words).
 */
export function periksaNaskah(
  draft: string,
  input: MasukanNaskah,
  book: FactBook,
): HasilNaskah {
  const masalah: string[] = [];
  const kataBaru: HasilNaskah["kataBaru"] = [];
  const kalimatBaru: string[] = [];
  const all = Object.values(input.klaim);
  const owners = (key: string) =>
    all.filter((k) => k.refs.includes(key)).map((k) => k.id);
  const vocab = new Set(input.kosakata);
  const { paras, headings } = paragraphs(draft);
  for (const h of headings)
    if (/\{\{/.test(h))
      masalah.push(
        `Judul memuat rujukan atau kutipan; pindahkan ke paragraf bernomor klaim: "${short(h)}"`,
      );
  const halSaran = new Map<string, string[]>();
  for (const p of paras) {
    const ids = idsIn(p.text);
    const plain = p.text.replace(KLAIM_MARK, " ");
    const outside = plain.replace(/\[\[[^\]]*\]\]/g, " ");
    const factual = /\{\{/.test(outside) || /\d/.test(outside);
    const where = short(plain);
    if (/^Hal\s+\d+\./.test(p.heading))
      halSaran.set(p.heading, [
        ...(halSaran.get(p.heading) ?? []),
        ...ids.filter((i) => /^S\d+$/.test(i)),
      ]);
    if (factual && !ids.length) {
      masalah.push(`Paragraf faktual tanpa nomor klaim: "${where}"`);
      continue;
    }
    const unknown = ids.filter((i) => !input.klaim[i]);
    for (const i of unknown)
      masalah.push(`Klaim ${i} tidak ada di lembar: "${where}"`);
    const named = ids.map((i) => input.klaim[i]).filter(Boolean);
    const allowed = new Set(named.flatMap((k) => k.refs));
    for (const key of refsOf(outside)) {
      if (allowed.has(key)) continue;
      const own = owners(key);
      masalah.push(
        own.length
          ? `Rujukan ${key} milik klaim ${own.join(", ")}, bukan klaim yang disebut paragraf ini (${ids.join(", ") || "tidak ada"}): "${where}"`
          : `Rujukan ${key} tidak ada di lembar: "${where}"`,
      );
    }
    for (const q of quotesOf(outside)) {
      const t = squash(q.teks);
      const inNamed = named.some((k) =>
        k.kutipan.some((x) => x.id === q.id && squash(x.teks).includes(t)),
      );
      if (inNamed) continue;
      const moved = all.flatMap((k) =>
        k.kutipan
          .filter((x) => x.id !== q.id && squash(x.teks).includes(t))
          .map((x) => ({ id: `${x.id} (klaim ${k.id})` })),
      );
      const other = all.filter((k) =>
        k.kutipan.some((x) => x.id === q.id && squash(x.teks).includes(t)),
      );
      masalah.push(
        moved.length
          ? `Kutipan dipindah ke sumber lain: lembar ${moved[0].id}, naskah ${q.id} ("${short(q.teks)}")`
          : other.length
            ? `Kutipan ${q.id} milik klaim ${other.map((k) => k.id).join(", ")}, bukan klaim yang disebut paragraf ini: "${short(q.teks)}"`
            : `Kutipan ${q.id} tidak ada di lembar: "${short(q.teks)}"`,
      );
    }
    // Every sentence (Fable, PR #267 vi-b): in a paragraph that names
    // claims, a sentence with no reference or quote must still stand on the
    // sheet: one with a number, or one whose words are mostly not in the
    // sheet, is held. Words not in the sheet go to the reader and the card.
    const fresh = new Set<string>();
    for (const s of sentencesIn(outside)) {
      const words = [...new Set(wordsOf(s))];
      const notInSheet = words.filter((w) => !vocab.has(w));
      notInSheet.forEach((w) => fresh.add(w));
      if (!ids.length || /\{\{/.test(s)) continue;
      // Held: a number with no reference. Words not in the sheet are only
      // flagged for the reader and the card (Fable, PR #267 round 2: as a
      // hold it stopped 10 of 16 faithful sentences and caught 1 of 4
      // made-up ones).
      if (/\d/.test(s))
        masalah.push(
          `Kalimat dengan angka tanpa rujukan atau kutipan: "${short(s)}"`,
        );
      else if (words.length >= 3 && notInSheet.length * 2 >= words.length)
        kalimatBaru.push(short(s));
    }
    if (fresh.size)
      kataBaru.push({
        paragraf: `${ids.length ? "" : "[tanpa nomor klaim] "}${where}`,
        kata: [...fresh],
      });
  }
  // F2 (Fable, PR #267): every priority is written as a Hal, and the draft
  // answers the owner's decision when the sheet has an answer.
  const halDitulis = new Set(
    [...halSaran.values()].flat().map((s) => Number(s.slice(1))),
  );
  for (const n of input.prioritas)
    if (!halDitulis.has(n))
      masalah.push(`Saran prioritas S${n} tidak ditulis sebagai "### Hal".`);
  // The summary (section 1) carries the same selection as section 6: every
  // priority, and no other suggestion.
  const inOne = new Set(
    idsIn(sectionText(draft, /^##\s+(?:1\.|Jawaban singkat)/)).filter((i) =>
      /^S\d+$/.test(i),
    ),
  );
  for (const n of input.prioritas)
    if (!inOne.has(`S${n}`))
      masalah.push(
        `Bagian 1 tidak menyebut saran prioritas S${n} ([[klaim:S${n}]]): ringkasan dan bagian 6 memakai pilihan yang sama.`,
      );
  for (const id of inOne)
    if (!input.prioritas.includes(Number(id.slice(1))))
      masalah.push(
        `Bagian 1 menyebut ${id}, yang bukan saran prioritas: ringkasan dan bagian 6 memakai pilihan yang sama.`,
      );
  const kIds = Object.keys(input.klaim).filter((k) => /^K\d+$/.test(k));
  const named = new Set(paras.flatMap((p) => idsIn(p.text)));
  if (kIds.length && !kIds.some((k) => named.has(k)))
    masalah.push(
      `Naskah tidak menjawab keputusan pemilik: tidak ada paragraf yang menyebut ${kIds.join(", ")}.`,
    );
  for (const [heading, ss] of halSaran) {
    const n = [...new Set(ss.map((s) => Number(s.slice(1))))];
    if (!n.length)
      masalah.push(`${heading} tidak menyebut nomor saran ([[klaim:S…]]).`);
    for (const x of n)
      if (!input.prioritas.includes(x))
        masalah.push(
          `Saran S${x} bukan prioritas di lembar, tetapi ditulis sebagai "${heading}".`,
        );
  }
  const dariPeriksa = periksa({
    tahap: "L3",
    text: draft.replace(KLAIM_MARK, ""),
    book,
  }).problems.map(
    (p) => `${uraiMasalah(p)}${p.where ? ` [${short(p.where)}]` : ""}`,
  );
  return {
    masalah: [...new Set([...masalah, ...dariPeriksa])],
    lembar: [...new Set(masalah)],
    kataBaru,
    kalimatBaru,
  };
}

/** The draft without the claim markers (before assembly). */
export function hapusKlaim(text: string): string {
  return text
    .replace(/[ \t]*\[\[klaim:[^\]\n]*\]\]/g, "")
    .replace(/[ \t]+$/gm, "");
}

/** A draft must at least be a report: a technical failure otherwise. */
export function parseNaskah(text: string): string {
  if (!/^#{1,2}\s+\S/m.test(text))
    throw new UnreadableSheetError("naskah tanpa judul bagian");
  return text;
}

export const L3_SYSTEM = `Anda penulis laporan AI visibility Nuave untuk pemilik klinik gigi, dalam bahasa Indonesia yang jelas dan hangat. Anda menulis dari lembar klaim yang sudah diperiksa kode, bukan dari bukti mentah.

Aturan:
- Pakai hanya klaim di lembar. Setiap paragraf yang memuat rujukan {{…}}, kutipan {{kutip:…}}, atau angka diakhiri nomor klaimnya: [[klaim:T3.1,T3.2]]. Paragraf tanpa angka dan tanpa kutipan boleh tanpa nomor.
- Salin rujukan dan kutipan persis seperti di klaim yang Anda sebut. Jangan memindahkan kutipan ke sumber lain, jangan mengetik jumlah ("3 dari 5", "lima jawaban"), dan jangan memakai rujukan dari klaim yang tidak Anda sebut.
- Ikuti batas kesimpulan setiap jenis klaim. Dugaan tetap dugaan.
- Setiap saran prioritas ditulis sebagai "### Hal N." dengan [[klaim:S…]] saran itu; saran yang bukan prioritas tidak pernah. Kode sendiri menambahkan bagian "Hal yang perlu Anda periksa" untuk saran yang bukan prioritas; jangan menulisnya.
- Saran berkas kode: kode sudah membuktikan kekurangannya dan menyiapkan bahannya. Anda yang menulis sarannya. Mulai dari pasien: kutip pertanyaannya utuh dalam tanda petik. Sebut pesaing yang lebih sering disebut, dengan rujukannya. Pilih paling banyak dua kutipan dari berkas. Lalu tulis pekerjaan yang bisa diteruskan ke tim, dan cara memeriksanya sesudah selesai. Harga dan jam hanya lewat kutipan atau rujukan dari berkas. Hal yang hanya diketahui klinik (harga sebenarnya, jam yang benar) dikatakan terus terang.
- Bagian 1 menyebut saran prioritas yang sama dengan bagian 6, dalam urutan yang sama, masing-masing dengan [[klaim:S…]]. Jangan menyebut saran lain di bagian 1.
- Pengamatan (bila ada di lembar) ditulis sesudah semua Hal di bagian 6, di bawah "### Pengamatan: <judul>", paling banyak dua, sebagai pengamatan, bukan Hal. Kekurangan terbukti yang bukan prioritas ditulis di bagian 7 sebagai daftar pendek dengan [[klaim:S…]].
- Bila tidak ada saran prioritas, bagian 6 berisi satu paragraf tanpa angka: belum ada kekurangan yang terbukti dari data kami. Bagian 1 selalu menjawab keputusan pemilik dengan klaim K….
- Jangan menulis kode pertanyaan (misalnya A2 atau N3); tulis pertanyaannya.
- Setiap kalimat di paragraf bernomor klaim harus berdiri di atas klaim itu. Jangan menambah fakta, angka, atau nama yang tidak ada di lembar.

Susunan laporan (judul bagian persis):
# AI Visibility Report · <klinik> · <area>
## <satu kalimat cerita utama, tanpa angka>
## 1. Jawaban singkat
## 2. Posisi klinik Anda
### Klinik yang kami periksa
### Hasil pertanyaan demi pertanyaan
[[tabel:pertanyaan]]
## 3. Mengapa hasilnya seperti ini
### Temuan N. <judul>
## 4. Siapa yang disebut, dan apa bedanya dengan klinik Anda
[[tabel:merek]]
[[tabel:situs]]
## 5. Apa kata Ringkasan AI Google tentang klinik Anda
[[ringkasan-ai-google:G-…]] (satu nomor jawaban Google dari klaim)
## 6. Bagaimana meningkatkan posisi klinik Anda di mata AI
### Hal N. <saran prioritas>
### Pengamatan: <judul> (bila ada)
## 7. Hal-hal yang belum menjadi prioritas
Lampiran dibuat kode. Jawab hanya dengan naskah Markdown.`;

export function naskahPrompt(input: {
  clinic: string;
  area: string;
  sheet: MasukanNaskah;
}): string {
  return [
    `Klinik: ${input.clinic}, ${input.area}.`,
    "",
    "=== LEMBAR KLAIM ===",
    input.sheet.text.trim(),
    "",
    "Tulis naskah laporan.",
  ].join("\n");
}

/** The one rewrite (R-06): the draft and what code held, by paragraph. */
export function naskahUlangPrompt(input: {
  clinic: string;
  area: string;
  sheet: MasukanNaskah;
  draft: string;
  masalah: string[];
}): string {
  return [
    naskahPrompt(input),
    "",
    "=== NASKAH ANDA ===",
    input.draft.trim(),
    "",
    "=== YANG DITAHAN KODE ===",
    ...input.masalah.map((m) => `- ${m}`),
    "",
    "Tulis ulang naskah utuh sekali. Yang masih gagal sesudah ini masuk antrean pemeriksaan pemilik.",
  ].join("\n");
}

// ------------------------------------------------------------ the reader

export type Putusan = "pertahankan" | "turunkan" | "buang";

/** One verdict as the reader wrote it (PR E4 round 2: several evidence
 * items, and a short reason). */
export type PutusanL5 = {
  nomor: number;
  putusan: Putusan;
  /** The deciding evidence: ids and exact passages from them. */
  bukti: Array<{ id: string; petikan: string }>;
  /** The reader's own short reason. */
  alasan: string;
  /** What the clinic still needs to do (empty: nothing). */
  perlu_dilakukan: string;
  /** Fields the reader left out or gave the wrong type (rejected). */
  kurang?: string[];
};

export type JawabanL5 = {
  saran: PutusanL5[];
  pasangan: Array<{ lama: string; baru: string; kurang?: string[] }>;
};

/**
 * The reader's JSON. Not JSON, or no `saran` / `pasangan` list: a technical
 * failure (tried again). A verdict or pair with a missing or wrongly typed
 * field is kept with what is missing (`kurang`), so code rejects it and the
 * card says why: never silently filled with "" or 0. `bukti` is a list of
 * {"id", "petikan"}; the older single "bukti" + "petikan" is read as one.
 */
export function parsePembaca(text: string): JawabanL5 {
  const o = (jsonObject(text) ?? {}) as Record<string, unknown>;
  if (!Array.isArray(o.saran) || !Array.isArray(o.pasangan))
    throw new UnreadableSheetError(
      'jawaban tanpa daftar "saran" dan "pasangan"',
    );
  const rec = (x: unknown) =>
    x && typeof x === "object" ? (x as Record<string, unknown>) : {};
  const str = (x: unknown) => (typeof x === "string" ? x : "");
  const filled = (x: unknown) => typeof x === "string" && !!x.trim();
  return {
    saran: o.saran.map((x) => {
      const v = rec(x);
      const kurang: string[] = [];
      if (!Number.isInteger(v.nomor) || (v.nomor as number) <= 0)
        kurang.push("nomor");
      if (!filled(v.putusan)) kurang.push("putusan");
      let bukti: PutusanL5["bukti"] = [];
      if (Array.isArray(v.bukti)) {
        bukti = v.bukti.map((b) => ({
          id: str(rec(b).id).trim(),
          petikan: str(rec(b).petikan),
        }));
        if (
          !bukti.length ||
          v.bukti.some((b) => !filled(rec(b).id) || !filled(rec(b).petikan))
        )
          kurang.push("bukti");
      } else if (filled(v.bukti) && filled(v.petikan))
        bukti = [{ id: str(v.bukti).trim(), petikan: str(v.petikan) }];
      else kurang.push("bukti");
      if (typeof v.perlu_dilakukan !== "string") kurang.push("perlu_dilakukan");
      if (v.alasan !== undefined && typeof v.alasan !== "string")
        kurang.push("alasan");
      return {
        nomor: Number.isInteger(v.nomor) ? (v.nomor as number) : 0,
        putusan: str(v.putusan).trim().toLowerCase() as Putusan,
        bukti,
        alasan: str(v.alasan),
        perlu_dilakukan: str(v.perlu_dilakukan),
        ...(kurang.length ? { kurang } : {}),
      };
    }),
    pasangan: o.pasangan.map((x) => {
      const v = rec(x);
      const kurang = [
        ...(filled(v.lama) ? [] : ["lama"]),
        ...(typeof v.baru === "string" ? [] : ["baru"]),
      ];
      return {
        lama: str(v.lama),
        baru: str(v.baru),
        ...(kurang.length ? { kurang } : {}),
      };
    }),
  };
}

/** The complete pairs, and the incomplete ones as undone with why. */
export function pasanganLengkap(j: JawabanL5): {
  pairs: Array<{ lama: string; baru: string }>;
  rusak: Array<{ lama: string; baru: string; alasan: string[] }>;
} {
  return {
    pairs: j.pasangan
      .filter((p) => !p.kurang?.length)
      .map(({ lama, baru }) => ({ lama, baru })),
    rusak: j.pasangan
      .filter((p) => p.kurang?.length)
      .map(({ lama, baru, kurang }) => ({
        lama,
        baru,
        alasan: [`Kolom tidak ada atau kosong: ${kurang!.join(", ")}.`],
      })),
  };
}

/** A passage code puts in front of the reader, from a suggestion's target. */
export type PotonganL5 = { id: string; teks: string; asal: string };

/** Per suggestion, the passages code chose (Astra, point 1): the first
 * search hits in the target or elsewhere on the clinic's site (these
 * contradict the suggestion), the first answer's trace, the quotes of the
 * state now, and the target lines closest to the change. Similarity only
 * ranks these passages; it never decides anything. */
export function potonganSaran(s: SaranHasil): PotonganL5[] {
  const out: PotonganL5[] = [];
  const push = (id: string, teks: string, asal: string) => {
    if (out.some((p) => p.id === id && p.teks === teks)) return;
    out.push({ id, teks: short(teks), asal });
  };
  for (const c of s.keadaan.cari) {
    for (const f of c.ditemukan.slice(0, 3))
      push(f.id, f.teks, `ditemukan kode di sasaran saat mencari "${c.frasa}"`);
    for (const f of (c.diSitus ?? []).slice(0, 2))
      push(
        f.id,
        f.teks,
        `ditemukan kode di bagian lain situs atau profil saat mencari "${c.frasa}"`,
      );
  }
  for (const k of s.keadaan.kutipan)
    push(k.id, k.teks, "kutipan keadaan sekarang");
  for (const d of s.dekat ?? [])
    push(d.id, d.teks, "potongan sasaran terdekat");
  return out.slice(0, 8);
}

export const L5_SYSTEM = `Anda pembaca akhir laporan AI visibility Nuave untuk klinik gigi. Anda membaca sekali. Kode sudah memeriksa angka, rujukan, dan kutipan; tugas Anda hal yang tidak bisa dicek kode.

1. Untuk setiap saran di bagian SARAN DAN POTONGAN SASARAN, baca potongannya dan putuskan: "pertahankan" (pekerjaan itu memang belum dilakukan klinik), "turunkan" (belum pasti perlu, atau sudah sebagian dilakukan), atau "buang" (klinik sudah melakukannya, atau saran tidak didukung temuan). Sebut bukti yang menentukan: satu atau beberapa nomor bukti, masing-masing dengan petikan persis dari bukti itu (kode memeriksa setiap petikan ada di sasaran saran). Tulis alasan singkat dan apa yang masih perlu dilakukan klinik. "pertahankan" tidak menjadikan saran yang bukan prioritas, termasuk calon prioritas berbukti kata, menjadi prioritas.
2. Tulis pasangan ganti teks untuk naskah: generalisasi, dugaan yang ditulis sebagai fakta atau sebab, perbandingan antarangka yang tidak berlaku ("juga", "sama persis"), dan jawaban atas keputusan pemilik yang melampaui klaim. "lama" disalin persis dari naskah, sekali muncul. Pertahankan rujukan, kutipan, dan [[klaim:…]]. Jangan menambah kalimat baru tanpa klaim.
3. Untuk setiap kalimat dengan rujukan {{…}}, cocokkan subjek kalimat dengan arti kuncinya di kamus fakta: mesinnya (chatgpt, google, atau jawaban untuk keduanya), pertanyaannya (kode sesudah mesin; tanpa kode berarti semua pertanyaan), dan yang diukur (sendiri: jawaban yang menyebut klinik ini; merek:X: jawaban yang menyebut X; situs:host: jawaban yang merujuk situs itu; harga:N: jawaban yang memuat angka itu, siapa pun yang dibicarakan). Bila subjek kalimat tidak sama dengan arti kuncinya, misalnya hitungan semua pertanyaan ditulis sebagai hitungan satu pertanyaan, atau "jawaban yang memuat angka Rp12.000.000" ditulis sebagai "harga behel klinik ini", tulis pasangan ganti teks yang membetulkan subjeknya atau menghapus kalimat itu. Jangan mengganti rujukan dengan angka.

Jawab hanya dengan JSON: {"saran": [{"nomor", "putusan", "bukti": [{"id", "petikan"}], "alasan", "perlu_dilakukan"}], "pasangan": [{"lama", "baru"}]}.`;

export function pembacaPrompt(input: {
  draft: string;
  sheet: MasukanNaskah;
  book: FactBook;
  saran: SaranHasil[];
  kataBaru: HasilNaskah["kataBaru"];
  kalimatBaru?: string[];
}): string {
  const saran = input.saran.filter(
    (s) => s.status !== "ditolak" && !s.gabungKe,
  );
  const kalimat = input.kalimatBaru ?? [];
  return [
    "=== NASKAH ===",
    input.draft.trim(),
    "",
    "=== LEMBAR KLAIM PENULIS ===",
    input.sheet.text.trim(),
    "",
    "=== KAMUS FAKTA ===",
    JSON.stringify(compactFacts(input.book)),
    "",
    "=== SARAN DAN POTONGAN SASARAN (dipilih kode) ===",
    ...saran.flatMap((s) => [
      `S${s.nomor}. ${s.sasaran} (sasaran: ${(s.sasaranBukti ?? []).join(", ")})`,
      s.berkas
        ? `- Kekurangan yang terbukti kode (berkas kode): ${s.perubahan}`
        : `- Perubahan: ${s.perubahan}`,
      `- Keadaan sekarang${s.berkas ? "" : " menurut penyelidik"}: ${s.keadaan.tampil}`,
      `- Prioritas: ${s.prioritas ? `ya, ${s.prioritas}` : s.kelayakan?.calon ? "calon prioritas, bukti kata" : "tidak"} (${s.kelayakan?.alasan ?? ""})`,
      ...(s.jejak ?? []).map((j) => `- Pencarian jawaban pertama: ${j}`),
      ...potonganSaran(s).map((p) => `- ${p.id} (${p.asal}): "${p.teks}"`),
      "",
    ]),
    ...(input.kataBaru.length
      ? [
          "=== KATA NASKAH YANG TIDAK ADA DI LEMBAR (periksa maknanya) ===",
          ...input.kataBaru.map(
            (k) => `- ${k.kata.join(", ")}: "${k.paragraf}"`,
          ),
          "",
        ]
      : []),
    ...(kalimat.length
      ? [
          "=== KALIMAT TANPA RUJUKAN YANG SEBAGIAN BESAR KATANYA TIDAK ADA DI LEMBAR (bisa karangan; ganti atau hapus bila tidak didukung klaim) ===",
          ...kalimat.map((k) => `- "${k}"`),
          "",
        ]
      : []),
    "Tulis putusan per saran dan pasangan ganti teks.",
  ].join("\n");
}

/** A verdict as the card shows it: applied, or why not; each evidence item
 * with whether its passage stands in the target. */
export type PutusanTampil = PutusanL5 & {
  diterapkan: boolean;
  catatan: string;
  /** Per evidence item: in the target's text, only in its image alt or
   * title text, or not there (with why). */
  periksaBukti?: Array<{
    id: string;
    petikan: string;
    ada: boolean;
    dariGambar?: true;
    catatan?: string;
  }>;
  /** Some passage stands only in the target's image alt or title text. */
  dariGambar?: true;
};

/** Does this passage stand in the suggestion's target (its text, or its
 * images' alt and title text, which is legitimate evidence)? */
function periksaPetikan(
  b: { id: string; petikan: string },
  s: SaranHasil,
  index: SearchIndex,
): NonNullable<PutusanTampil["periksaBukti"]>[number] {
  const ids = s.sasaranIds ?? [];
  if (!ids.includes(b.id))
    return {
      ...b,
      ada: false,
      catatan: `bukti ${b.id || "(kosong)"} bukan bagian dari sasaran saran ini (${(s.sasaranBukti ?? []).join(", ")})`,
    };
  const want = squash(b.petikan);
  if (want.length < 8)
    return {
      ...b,
      ada: false,
      catatan: "petikan terlalu pendek (kurang dari 8 huruf) untuk dicocokkan",
    };
  const docs = index.docs.filter((d) => d.id === b.id);
  if (docs.some((d) => squash(d.text).includes(want)))
    return { ...b, ada: true };
  if (docs.some((d) => squash(d.gambar?.teks ?? "").includes(want)))
    return { ...b, ada: true, dariGambar: true };
  return { ...b, ada: false, catatan: `petikan tidak ada di ${b.id}` };
}

/**
 * Applies the reader's verdicts to the suggestions (a copy). Every passage
 * must stand in the suggestion's own target; a verdict with one passage
 * that does not is rejected whole and shown item by item. `turunkan` and
 * `buang` move a priority out (the ranks close up); `pertahankan` never
 * makes a priority of a suggestion code did not let be one, a word-evidence
 * candidate included.
 */
export function terapkanPutusan(
  saran: SaranHasil[],
  putusan: PutusanL5[],
  index: SearchIndex,
): {
  saran: SaranHasil[];
  putusan: PutusanTampil[];
  turun: number[];
  dibuang: number[];
} {
  const out = saran.map((s) => ({ ...s, alasan: [...s.alasan] }));
  const shown: PutusanTampil[] = [];
  const turun: number[] = [];
  const dibuang: number[] = [];
  const seen = new Set<number>();
  for (const v of putusan) {
    const s = out.find((x) => x.nomor === v.nomor);
    const reject = (catatan: string, extra: Partial<PutusanTampil> = {}) =>
      shown.push({ ...v, ...extra, diterapkan: false, catatan });
    if (v.kurang?.length) {
      reject(`Ditolak: kolom tidak ada atau kosong: ${v.kurang.join(", ")}.`);
      continue;
    }
    if (!s) {
      reject(`Saran S${v.nomor} tidak ada di lembar.`);
      continue;
    }
    if (seen.has(v.nomor)) {
      reject(`Putusan kedua untuk S${v.nomor}; hanya yang pertama dipakai.`);
      continue;
    }
    seen.add(v.nomor);
    if (!["pertahankan", "turunkan", "buang"].includes(v.putusan)) {
      reject(
        `Putusan "${v.putusan}" tidak dikenal (pertahankan, turunkan, atau buang).`,
      );
      continue;
    }
    const checked = v.bukti.map((b) => periksaPetikan(b, s, index));
    const alt = checked.some((c) => c.dariGambar)
      ? { dariGambar: true as const }
      : {};
    const bad = checked.filter((c) => !c.ada);
    if (bad.length) {
      reject(`Ditolak: ${bad.map((c) => c.catatan).join("; ")}.`, {
        periksaBukti: checked,
        ...alt,
      });
      continue;
    }
    const first = v.bukti[0];
    if (v.putusan === "pertahankan") {
      shown.push({
        ...v,
        ...alt,
        periksaBukti: checked,
        diterapkan: !!s.kelayakan?.layak,
        catatan: s.kelayakan?.layak
          ? "Diterima: petikan ada di sasaran."
          : `Petikan ada di sasaran, tetapi pertahankan tidak menjadikan saran ini prioritas: ${s.kelayakan?.alasan ?? ""}`,
      });
      continue;
    }
    const was = s.prioritas;
    s.prioritas = null;
    s.alasan.push(
      `${v.putusan === "buang" ? "Dibuang" : "Diturunkan"} pembaca (${first.id}: "${short(first.petikan)}")${v.alasan.trim() ? `: ${v.alasan.trim()}` : ""}${v.perlu_dilakukan.trim() ? `; yang masih perlu: ${v.perlu_dilakukan.trim()}` : ""}.`,
    );
    if (was !== null) turun.push(s.nomor);
    if (v.putusan === "buang") dibuang.push(s.nomor);
    shown.push({
      ...v,
      ...alt,
      periksaBukti: checked,
      diterapkan: true,
      catatan:
        was !== null
          ? `Diterima: keluar dari prioritas ${was}.`
          : "Diterima: saran ini memang bukan prioritas.",
    });
  }
  // The ranks close up.
  out
    .filter((s) => s.prioritas !== null)
    .sort((a, b) => a.prioritas! - b.prioritas!)
    .forEach((s, i) => (s.prioritas = i + 1));
  return { saran: out, putusan: shown, turun, dibuang };
}

/**
 * The "Hal" blocks of suggestions the reader moved out of the priorities
 * are removed by code (their marker names the suggestion), and the rest
 * renumbered, so the report never shows a suggestion code no longer ranks.
 */
export function hapusHal(
  draft: string,
  turun: number[],
): { text: string; dihapus: string[] } {
  if (!turun.length) return { text: draft, dihapus: [] };
  const lines = draft.split("\n");
  const out: string[] = [];
  const dihapus: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const h = /^###\s+Hal\s+\d+\.\s*(.*)$/.exec(lines[i]);
    if (!h) {
      out.push(lines[i]);
      continue;
    }
    let j = i + 1;
    while (j < lines.length && !/^#{1,3}\s/.test(lines[j])) j++;
    const block = lines.slice(i, j).join("\n");
    const ss = idsIn(block)
      .filter((x) => /^S\d+$/.test(x))
      .map((x) => Number(x.slice(1)));
    if (ss.some((n) => turun.includes(n))) {
      dihapus.push(lines[i].replace(/^#+\s*/, ""));
      i = j - 1;
      continue;
    }
    out.push(lines[i]);
  }
  let n = 0;
  const text = out
    .join("\n")
    .replace(/^(###\s+Hal\s+)\d+\./gm, (_m, p: string) => `${p}${++n}.`);
  return { text, dihapus };
}

// ------------------------------------------------------- code-made parts

/** Where a suggestion's target is, in the owner's words. */
function tempatSaran(s: SaranHasil, book: FactBook): string {
  return (s.sasaranBukti ?? [])
    .map((x) =>
      x === "situs"
        ? "situs Anda"
        : x === "profil"
          ? "profil Google Anda"
          : (book.evidence[x]?.label ?? x),
    )
    .join(" dan ");
}

/** Up to two target passages the report may quote: whole lines that stand
 * in the evidence text (code checks them like any quote), never image alt
 * text and never a cut line. */
function petikanSasaran(s: SaranHasil, book: FactBook): string[] {
  return (s.dekat ?? [])
    .filter(
      (d) =>
        !d.gambar &&
        !d.teks.endsWith("…") &&
        squash(d.teks).length >= 8 &&
        !/["{}]/.test(d.teks) &&
        squash(book.evidence[d.id]?.text ?? "").includes(squash(d.teks)),
    )
    .slice(0, 2)
    .map((d) => `{{kutip:${d.id}:"${d.teks}"}}`);
}

/**
 * F2 (Fable, PR #267; Astra 87): the suggestions that are not priorities,
 * written by code as "Hal yang perlu Anda periksa": the page, the closest
 * passages we read, what to check, and why it is not a main suggestion.
 * A suggestion the reader threw out ("buang", with a passage from the
 * target) is left out. Empty when there is nothing to check.
 */
export function bagianPeriksa(
  saran: SaranHasil[],
  book: FactBook,
  dibuang: number[] = [],
): string {
  // Bundles are proven (the writer writes them), a suggestion that joined
  // a bundle is written through it, and observations are the writer's.
  const items = saran.filter(
    (s) =>
      s.prioritas === null &&
      s.status !== "ditolak" &&
      !s.berkas &&
      !s.gabungKe &&
      !s.pengamatan &&
      !dibuang.includes(s.nomor),
  );
  if (!items.length) return "";
  const o = [
    "## Hal yang perlu Anda periksa",
    "",
    "Hal di bawah ini belum menjadi saran utama. Untuk tiap hal, kami tulis apa yang sudah kami cari dan apa yang masih perlu Anda pastikan.",
    "",
  ];
  for (const s of items) {
    const petikan = petikanSasaran(s, book);
    o.push(
      `### ${s.sasaran}`,
      "",
      `- Halaman: ${tempatSaran(s, book) || s.sasaran}`,
      `- Yang perlu diperiksa: ${s.perubahan}`,
      ...(petikan.length
        ? [`- Bagian terdekat yang kami baca: ${petikan.join("; ")}`]
        : []),
      ...dicariDanSisa(s),
      "",
    );
  }
  return o.join("\n").trim();
}

/** What code searched for a suggestion, and what only the clinic can
 * confirm: never "we could not be sure" without saying what was looked
 * at. */
function dicariDanSisa(s: SaranHasil): string[] {
  const cari = s.keadaan.cari;
  const unsure = [...new Set(cari.flatMap((c) => c.belumPasti))];
  const searched = cari.map(
    (c) =>
      `${/^\s*(harga|rating|jam)\s*:\s*\*\s*$/i.test(c.frasa) ? `${c.frasa.split(":")[0].trim()} apa pun` : `"${c.frasa}"`} di ${c.tempat}`,
  );
  const kata = s.kelayakan?.calon && s.bukti?.kata ? s.bukti.kata.kata : [];
  const lines: string[] = [];
  if (kata.length)
    lines.push(
      `- Yang sudah kami cari: kata ${kata.map((w) => `"${w}"`).join(", ")} di situs dan profil Google Anda, dan tidak menemukannya.`,
    );
  else if (searched.length)
    lines.push(
      `- Yang sudah kami cari: ${searched.join("; ")}. ${
        cari.some((c) => c.ditemukan.length)
          ? "Sebagian ditemukan."
          : "Tidak ditemukan sebagai teks."
      }`,
    );
  else lines.push(`- Yang kami baca di sana: ${s.keadaan.tampil}`);
  if (unsure.length)
    lines.push(
      `- Yang belum bisa kami baca: ${unsure.slice(0, 2).join("; ")}.`,
    );
  // What only the clinic can confirm, for THIS item: the words it looked
  // for, and where (Fable, PR #277: never one fixed closing line).
  const phrases = [
    ...new Set(
      cari
        .filter((c) => !c.ditemukan.length)
        .map((c) =>
          /^\s*(harga|rating|jam)\s*:\s*\*\s*$/i.test(c.frasa)
            ? `${c.frasa.split(":")[0].trim()}`
            : `"${c.frasa}"`,
        ),
    ),
  ];
  const where = [...new Set(cari.map((c) => c.tempat))].join(" dan ");
  if (kata.length)
    lines.push(
      `- Yang masih perlu Anda pastikan: apakah ${kata.map((w) => `"${w}"`).join(", ")} sudah Anda tulis dengan kata lain.`,
    );
  else if (phrases.length && where)
    lines.push(
      `- Yang masih perlu Anda pastikan: apakah ${phrases.join(", ")} sudah ada di ${where} dengan kata lain.`,
    );
  return lines;
}

/** A code-made "Hal" for a word-evidence candidate Yasir approved. */
function halDisetujui(s: SaranHasil): string[] {
  return [`### Hal 0. ${s.sasaran}`, "", `${s.perubahan}`, ""];
}

/** The suggestion numbers section 1 of a draft names (`[[klaim:S…]]`). */
export function saranDiBagianSatu(draft: string): number[] {
  return [
    ...new Set(
      idsIn(sectionText(draft, /^##\s+(?:1\.|Jawaban singkat)/))
        .filter((i) => /^S\d+$/.test(i))
        .map((i) => Number(i.slice(1))),
    ),
  ];
}

/**
 * Fable, PR #277 B3: the bundles the reader moved out of the priorities
 * stay in the report, in section 7, with the reader's reason. Code writes
 * only what code proved and what the reader said; no evidence ids.
 */
export function bagianTurun(
  saran: SaranHasil[],
  turun: number[],
  putusan: Array<{ nomor: number; alasan: string; diterapkan: boolean }>,
): string {
  const items = saran.filter((s) => s.berkas && turun.includes(s.nomor));
  if (!items.length) return "";
  const plain = (t: string) =>
    t
      .replace(/\b[HPCGS]-[A-Z0-9-]+\s*\(([^)]*)\)/g, "$1")
      .replace(/\b[HPCGS]-[A-Z0-9]+(?:-\d+)?\b/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();
  return items
    .flatMap((s) => {
      const why = putusan.find((v) => v.nomor === s.nomor && v.diterapkan);
      return [
        `### ${s.sasaran}`,
        "",
        `- Kekurangan yang terbukti: ${plain(s.berkas!.inti)}.`,
        ...(why?.alasan.trim()
          ? [`- Mengapa belum didahulukan: ${why.alasan.trim()}`]
          : []),
        "",
      ];
    })
    .join("\n")
    .trim();
}

/**
 * The code-made parts of the report: the approved candidates as "Hal" at
 * the end of section 6, then "Hal yang perlu Anda periksa" before section
 * 7 (or at the end), and the bundles the reader moved out at the end of
 * section 7. The "Hal" are renumbered in order. An approved observation
 * is the writer's own "### Pengamatan: …" block, made a Hal in place, never
 * written a second time (Fable, PR #277 B4).
 */
export function sisipkanBagianKode(
  text: string,
  input: { disetujui: SaranHasil[]; periksa: string; turun?: string },
): string {
  const lines = text.split("\n");
  const findHeading = (re: RegExp, from = 0) =>
    lines.findIndex((l, i) => i >= from && re.test(l));
  const extra: SaranHasil[] = [];
  for (const s of input.disetujui) {
    let done = false;
    if (s.pengamatan)
      for (let i = 0; i < lines.length && !done; i++) {
        const h = /^###\s+Pengamatan:\s*(.*)$/.exec(lines[i]);
        if (!h) continue;
        let j = i + 1;
        while (j < lines.length && !/^#{1,3}\s/.test(lines[j])) j++;
        const ids = idsIn(lines.slice(i, j).join("\n"));
        if (!ids.includes(`S${s.nomor}`)) continue;
        lines[i] = `### Hal 0. ${h[1].trim() || s.sasaran}`;
        done = true;
      }
    if (!done) extra.push(s);
  }
  if (extra.length) {
    const six = findHeading(/^##\s+6\./);
    const next =
      six >= 0 ? findHeading(/^##\s/, six + 1) : findHeading(/^##\s+7\./);
    const at = next >= 0 ? next : lines.length;
    lines.splice(at, 0, ...extra.flatMap(halDisetujui));
  }
  // Fable, PR #267 round 2: section 6 never stands as an empty heading
  // (the reader moved every priority out after L3 wrote it).
  const six = findHeading(/^##\s+6\./);
  if (six >= 0) {
    const next = findHeading(/^##\s/, six + 1);
    const body = lines.slice(six + 1, next >= 0 ? next : lines.length);
    if (!body.some((l) => l.trim()))
      lines.splice(
        six + 1,
        0,
        "",
        input.periksa
          ? 'Belum ada saran utama yang bisa kami buktikan dari teks yang kami baca. Periksa "Hal yang perlu Anda periksa" di bawah.'
          : "Belum ada saran utama yang bisa kami buktikan dari teks yang kami baca.",
        "",
      );
  }
  if (input.periksa) {
    const seven = findHeading(/^##\s+7\./);
    const at = seven >= 0 ? seven : lines.length;
    lines.splice(at, 0, ...input.periksa.split("\n"), "");
  }
  if (input.turun) {
    let seven = findHeading(/^##\s+7\./);
    if (seven < 0) {
      lines.push("", "## 7. Hal-hal yang belum menjadi prioritas", "");
      seven = lines.length - 2;
    }
    const next = findHeading(/^##\s/, seven + 1);
    const at = next >= 0 ? next : lines.length;
    lines.splice(at, 0, "", ...input.turun.split("\n"), "");
  }
  let n = 0;
  return lines
    .join("\n")
    .replace(/^(###\s+Hal\s+)\d+\./gm, (_m, p: string) => `${p}${++n}.`)
    .replace(/\n{3,}/g, "\n\n");
}
