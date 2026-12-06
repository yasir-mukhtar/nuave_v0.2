/**
 * Spec 032 R-04, R-05, R-08 (PR E1b, Astra `75-astra-angka.md`): the number
 * reader. Searching text and counting values are two jobs. `frasa` searches
 * words and exact text; prices and ratings are counted from the numbers
 * this module reads, once per evidence text, into structured mentions.
 *
 * A mention is one number or one range as a reader means it:
 *
 * - `harga`: a price in rupiah. A range's currency and multiplier apply to
 *   both ends: "Rp350.000–650.000" is [350000, 650000], "Rp2,1–4,2 juta" is
 *   [2100000, 4200000], "Rp5–13 juta" is [5000000, 13000000] (never five
 *   rupiah);
 * - `rating`: a rating on a scale (5 unless "/10" or "dari 10"); "4.9" and
 *   "4,9" are the same rating;
 * - `angka_lain`: anything else, with the reason (telepon, jam, tahun,
 *   persen, jumlah ulasan, nomor alamat, alamat situs, angka): never a price
 *   or a rating;
 * - `ambigu`: a number that could be a price or a rating but has no context
 *   that says which ("350.000" in a sentence with no price word, "4,9" with
 *   no rating word). `could` says what it could be. A count that such a
 *   mention could change is "belum dapat dipastikan" (`fact-book.ts`).
 *
 * The decimal point and the thousands dot are told apart by the digits and
 * the context, not by the spelling alone: one or two digits after a single
 * dot is a decimal ("4.9", "Rp1.5 juta"); groups of three after the first
 * are thousands ("Rp1.500.000"). "08.00" next to an hour is a time.
 *
 * Rules are by shape and context, never by case; the local gate
 * (`scripts/clinic-replay/numbers.spec.ts`) checks them against a reference
 * list made apart from this reader.
 */

export type NumberKind = "harga" | "rating" | "angka_lain" | "ambigu";

export type NumberMention = {
  /** The evidence (or search document) id the text belongs to. */
  id: string;
  kind: NumberKind;
  /** The value, or a range's two ends; `low === high` for one value. For a
   * price, in rupiah with the multiplier applied; for a rating, on its
   * scale. For `angka_lain`, the number as written (first and last). */
  low: number;
  high: number;
  range: boolean;
  /** Rating scale (5 or 10). */
  scale?: number;
  /** For `ambigu`: what it could be, with the values that reading gives. */
  could?: Array<"harga" | "rating">;
  /** A price written in words ("sejuta"): never counted, never makes a
   * count unsure, but holds a "tidak ada" for its value (`wordsCover`). */
  words?: boolean;
  /** For `ambigu` from a typo: other values it could be. */
  alts?: number[];
  /** For `angka_lain`: why it is not a price or a rating. */
  why?: string;
  /** A price in an "-an" form ("Rp2,9 jutaan", "Rp144 ribuan"): about this
   * much. Never counted as its value (Yasir's ruling, 6 Desember 2026), but
   * a "tidak ada" claim for a value in [low, low + step] is not sure
   * (`approxCovers`). */
  approx?: { step: number };
  /** Place in the text that was read, and the text itself. */
  start: number;
  end: number;
  text: string;
};

const MULTIPLIER: Record<string, number> = {
  rb: 1e3,
  ribu: 1e3,
  k: 1e3,
  jt: 1e6,
  juta: 1e6,
  miliar: 1e9,
  m: 1e9,
};

/**
 * One number as written: an optional currency ("Rp", "Rp.", "IDR", with
 * Markdown emphasis or a space before the digits), the digits, an optional
 * ",-" / ",00" tail, an optional multiplier word, and an optional "-an"
 * ("jutaan", "juta-an", "Rp350.000-an": about that much).
 */
const ATOM = new RegExp(
  String.raw`(?<cur>(?:rp|idr)\.?\s*[*_]*\s*)?` +
    String.raw`(?<num>\d{1,2}:[0-5]\d(?!\d)|\d+(?:[.,]\d+)*)` +
    String.raw`(?<tail>,-|,00(?!\d))?` +
    String.raw`(?:[*_]*\s{0,3}(?<mult>ribu|rb|juta|jt|miliar|k|m)(?<an>[-\s]?an)?(?![\p{L}\p{N}]))?` +
    String.raw`(?<an0>[-\s]an(?![\p{L}\p{N}]))?`,
  "yiu",
);

/** What may stand between the two ends of a range. */
const RANGE_SEP =
  /^[*_]*[ \t ]*(?:[–—-]|s\.?\s?d\.?|s\/d|sampai(?:\s+dengan)?|hingga|sd)[ \t ]*(?:[*_]+[ \t ]*)?/iu;

/** A site address, a domain, or a query token ("?x=1"). */
const URL =
  /(?:https?:\/\/|www\.)\S+|\b(?!(?:rp|idr)\.?\d)[\w-]*[a-z][\w-]*(?:\.[\w-]+)*\.(?:com|id|net|org|co|clinic|io)\b(?:\/\S*)?|\S*[?&]\w+=\S*/giu;

const PHONE =
  /(?<![\d.,])(?:\+\s?62|\b62(?=8\d)|\(0\d{1,3}\)|\b0\d)(?:[\s.\-]?\d){6,13}(?![\d])/gu;

const PRICE_WORDS =
  /\b(?:rp|idr|rupiah|biaya|harga|tarif|bayar|pembayaran|paket|promo|diskon|cicilan|budget|bujet|anggaran|termurah|murah|mahal|ongkos|kisaran|estimasi|mulai(?!\s+(?:pukul|jam))|cuma|hanya|kena|ditagih|dp)(?:nya)?\b|\/\s*(?:gigi|rahang|sesi|kunjungan|tindakan|bulan|unit)\b/iu;
const RATING_BEFORE =
  /(?:\b(?:rating|bintang|skor|nilai)\b|⭐|★)[^\n\d]{0,20}$/iu;
const RATING_AFTER =
  /^\s*(?:(?:\/|dari)\s*(?:5|10)(?![\d.,]\d)|bintang|★|⭐|\(\s*[±~]?\s*[\d.,]+\s*[kK]?\+?\s*(?:ulasan|review)?\s*\)|·\s*[±~]?\s*[\d.,]+|[^\n]{0,25}\b(?:ulasan|review)\b)/iu;
/** Words right after a number that make it a count of things, unless its
 * clause also says price (then it is `ambigu`). */
const COUNT_AFTER =
  /^\s*\+?\s*(?:google\s+)?(?:ulasan|review|reviews|penilaian|pasien|orang|pengunjung|penduduk|pengikut|followers|kali|views)\b/iu;
const UNIT_AFTER =
  /^\s*(?:%|persen\b|cm\b|mm\b|ml\b|kg\b|gram\b|jam\b|menit\b|detik\b|hari\b|minggu\b|bulan\b|tahun\b|kali\b|x\b|sesi\b|tahap\b|klinik\b|dokter\b|gigi\b|cabang\b|km\b|m\b|meter\b|lantai\b)/iu;

type Atom = {
  start: number;
  end: number;
  cur: boolean;
  digits: string;
  mult: number;
  multWord: string;
  /** The value of the digits alone, read as written. */
  value: number;
  /** "4.9", "2,1": one separator with one or two digits after it. */
  decimal: boolean;
  /** "350.000", "1.250.000": groups of three. */
  grouped: boolean;
  /** "08.00", "21:30": a clock time shape. */
  clock: boolean;
  /** Digits in no known shape ("7.500.00"), or a decimal of zeros before a
   * multiplier ("15.00K"): a typo, read but never sure. */
  odd: boolean;
  /** For a typo: the other reading, with the last group made whole
   * ("7.500.00" is 750000 or 7500000). */
  alt?: number;
  /** "-an" in any spelling ("jutaan", "juta-an", "350.000-an"). */
  an: boolean;
};

function readDigits(
  digits: string,
  cur: boolean,
): {
  value: number;
  decimal: boolean;
  grouped: boolean;
  odd?: boolean;
  alt?: number;
} {
  // "09:00": a clock time; its value is the hour.
  const clock = /^(\d{1,2}):(\d{2})$/.exec(digits);
  if (clock) return { value: Number(clock[1]), decimal: false, grouped: false };
  const dot = /^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/;
  const comma = /^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/;
  if (dot.test(digits)) {
    const [whole, frac] = digits.split(",");
    return {
      value: Number(`${whole.replace(/\./g, "")}${frac ? `.${frac}` : ""}`),
      decimal: false,
      grouped: true,
    };
  }
  // "Rp269,000": an English thousands comma, only after a currency.
  if (cur && comma.test(digits)) {
    const [whole, frac] = digits.split(".");
    return {
      value: Number(`${whole.replace(/,/g, "")}${frac ? `.${frac}` : ""}`),
      decimal: false,
      grouped: true,
    };
  }
  const one = /^(\d+)[.,](\d+)$/.exec(digits);
  if (one)
    return {
      value: Number(`${one[1]}.${one[2]}`),
      decimal: true,
      grouped: false,
    };
  const groups = digits.split(/[.,]/);
  const padded =
    groups.length > 1 && groups.slice(1).every((g) => g.length <= 3)
      ? Number(
          [
            ...groups.slice(0, -1),
            groups[groups.length - 1].padEnd(3, "0"),
          ].join(""),
        )
      : undefined;
  return {
    value: Number(digits.replace(/[.,]/g, "")),
    decimal: false,
    grouped: false,
    odd: groups.length > 1,
    alt: padded,
  };
}

function atomAt(text: string, from: number): Atom | null {
  ATOM.lastIndex = from;
  const m = ATOM.exec(text);
  if (!m) return null;
  const g = m.groups!;
  const cur = !!g.cur;
  // "k" and "m" are multipliers only after a currency ("Rp350k"); otherwise
  // "2.6K" is a count of reviews and "3 m" a length.
  let multWord = (g.mult ?? "").toLowerCase();
  let end = m.index + m[0].length;
  if (multWord === "m" && !cur) {
    end = m.index + g.num.length + (g.tail ?? "").length;
    multWord = "";
  }
  const { value, decimal, grouped, odd, alt } = readDigits(g.num, cur);
  return {
    start: m.index,
    end,
    cur,
    digits: g.num,
    mult: multWord ? MULTIPLIER[multWord] : 1,
    multWord,
    value,
    decimal,
    grouped,
    an: (!!g.an && !!multWord) || !!g.an0,
    odd: !!odd || (decimal && /[.,]00+$/.test(g.num) && !!multWord),
    alt,
    clock: !cur && !multWord && /^(?:[01]?\d|2[0-4])[.:][0-5]\d$/.test(g.num),
  };
}

/** The line a place is on; for a Markdown table row, with the table's
 * header line too (a "Harga" column makes its cells prices). */
function lineAround(text: string, at: number): string {
  const start = text.lastIndexOf("\n", at - 1) + 1;
  const endRaw = text.indexOf("\n", at);
  const line = text.slice(start, endRaw === -1 ? text.length : endRaw);
  if (!line.trimStart().startsWith("|")) return line;
  // Walk up to the first row of this table; its first three lines (the
  // header, the separator, and a header written as the first row) say what
  // the columns hold.
  let head = start;
  let cursor = start;
  while (cursor > 0) {
    const prevStart = text.lastIndexOf("\n", cursor - 2) + 1;
    const prev = text.slice(prevStart, cursor - 1);
    if (!prev.trimStart().startsWith("|")) break;
    head = prevStart;
    cursor = prevStart;
  }
  let headEnd = head;
  for (let k = 0; k < 3 && headEnd !== -1 && headEnd < start; k++)
    headEnd = text.indexOf("\n", headEnd + 1);
  const header = text.slice(
    head,
    headEnd === -1 ? start : Math.min(headEnd, start),
  );
  return `${header}\n${line}`;
}

const eq = (a: number, b: number) => Math.abs(a - b) < 1e-6;

/** Read every number in a text, in order. */
export function readNumbers(id: string, text: string): NumberMention[] {
  const out: NumberMention[] = [];
  // Phone numbers first: their digit groups are never prices.
  const phones: Array<[number, number]> = [];
  for (const m of text.matchAll(PHONE)) {
    const digits = m[0].replace(/\D/g, "");
    if (digits.length >= 8 && digits.length <= 15)
      phones.push([m.index!, m.index! + m[0].length]);
  }
  // For each place in a span, where the span starts and ends (+1; 0 = none):
  // one pass instead of a search per character.
  const spanAt = (spans: Array<[number, number]>) => {
    const ends = new Int32Array(text.length + 1);
    const starts = new Int32Array(text.length + 1);
    for (const [a, b] of spans)
      for (let k = a; k < b; k++) {
        ends[k] = b + 1;
        starts[k] = a;
      }
    return (i: number): [number, number] | undefined =>
      ends[i] ? [starts[i], ends[i] - 1] : undefined;
  };
  const inPhone = spanAt(phones);
  // Site addresses and paths are never read: their digits are not numbers.
  const urls: Array<[number, number]> = [];
  for (const m of text.matchAll(URL)) {
    // "Rp300.000.Id card": a price glued to a word is not a domain.
    if (/^(?:rp|idr)\.?\s*\d/i.test(m[0])) continue;
    urls.push([m.index!, m.index! + m[0].length]);
  }
  const inUrl = spanAt(urls);
  /** Where the last rating ended: a number just after it is its count. */
  let ratingEnd = -1;
  let i = 0;
  while (i < text.length) {
    const url = inUrl(i);
    if (url) {
      i = url[1];
      continue;
    }
    const phone = inPhone(i);
    if (phone) {
      const [a, b] = phone;
      out.push(other(id, text, a, b, "telepon"));
      i = b;
      continue;
    }
    const ch = text[i];
    const isStart =
      /\d/.test(ch) ||
      (/[ri]/i.test(ch) &&
        /^(?:rp|idr)\.?\s*[*_]*\s*\d/i.test(text.slice(i, i + 12)) &&
        (!/[\p{L}\p{N}]/u.test(text[i - 1] ?? "") ||
          (/^(?:Rp|IDR)/.test(text.slice(i, i + 3)) &&
            /\p{Ll}/u.test(text[i - 1] ?? ""))));
    if (!isStart) {
      i += 1;
      continue;
    }
    // A digit in the middle of a word or number is not a new number.
    if (
      /\d/.test(ch) &&
      /[\p{N}.,]/u.test(text[i - 1] ?? "") &&
      /\d/.test(text[i - 2] ?? "")
    ) {
      i += 1;
      continue;
    }
    const first = atomAt(text, i);
    if (!first) {
      i += 1;
      continue;
    }
    // A range: a second number after a range sign or word.
    let second: Atom | null = null;
    const sep = RANGE_SEP.exec(text.slice(first.end, first.end + 20));
    if (sep && !inPhone(first.end + sep[0].length)) {
      const cand = atomAt(text, first.end + sep[0].length);
      // "Rp5–13 juta", "08.00–20.00", "4,9–5,0", "2020–2024": the kind is
      // decided for the range as a whole.
      if (cand) second = cand;
    }
    const end = second ? second.end : first.end;
    const mention = classify(id, text, first, second, ratingEnd);
    out.push({
      ...mention,
      start: first.start,
      end: mention.end ?? end,
      text: "",
    });
    if (mention.kind === "rating") ratingEnd = mention.end ?? end;
    i = mention.end ?? end;
  }
  out.push(...numberWords(id, text));
  out.sort((x, y) => x.start - y.start);
  return out.map((m) => ({ ...m, text: text.slice(m.start, m.end) }));
}

const UNIT_WORD: Record<string, number> = {
  satu: 1,
  dua: 2,
  tiga: 3,
  empat: 4,
  lima: 5,
  enam: 6,
  tujuh: 7,
  delapan: 8,
  sembilan: 9,
};
const NUMBER_WORDS =
  /\b(?:(?:se|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas|seratus|setengah)(?:\s*(?:belas|puluh|ratus))?\s*)+(?:ribu|juta|miliar)\b|\bse(?:ribu|juta)\b/giu;

/**
 * Prices written in words ("sejuta", "dua ratus lima puluh ribu",
 * "setengah juta"). The reader does not count them (a known limit,
 * Spec 032), but records them as `words` so a "tidak ada" claim about a
 * value they could be is held (`wordsCover`).
 */
function numberWords(id: string, text: string): NumberMention[] {
  const out: NumberMention[] = [];
  for (const m of text.matchAll(NUMBER_WORDS)) {
    const words =
      m[0]
        .toLowerCase()
        .match(
          /se(?=ribu|juta|ratus|puluh|belas)|setengah|sepuluh|sebelas|seratus|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|belas|puluh|ratus|ribu|juta|miliar/g,
        ) ?? [];
    let total = 0;
    let unit = 0;
    for (const w of words) {
      if (w === "se") unit = 1;
      else if (w === "setengah") unit = 0.5;
      else if (w === "sepuluh") total += 10;
      else if (w === "sebelas") total += 11;
      else if (w === "seratus") total += 100;
      else if (w === "belas" || w === "puluh" || w === "ratus") {
        total += w === "belas" ? 10 + unit : unit * (w === "puluh" ? 10 : 100);
        unit = 0;
      } else if (w in UNIT_WORD) {
        total += unit;
        unit = UNIT_WORD[w];
      }
    }
    total += unit;
    const mult = MULTIPLIER[words[words.length - 1] ?? ""] ?? 1;
    const value = total * mult;
    if (!value) continue;
    out.push({
      id,
      kind: "ambigu",
      low: value,
      high: value,
      range: false,
      could: ["harga"],
      words: true,
      start: m.index!,
      end: m.index! + m[0].length,
      text: m[0],
    });
  }
  return out;
}

function other(
  id: string,
  text: string,
  start: number,
  end: number,
  why: string,
): NumberMention {
  const v = Number(text.slice(start, end).replace(/\D/g, ""));
  return {
    id,
    kind: "angka_lain",
    low: v,
    high: v,
    range: false,
    why,
    start,
    end,
    text: text.slice(start, end),
  };
}

type Classified = Omit<NumberMention, "start" | "text"> & { end?: number };

function classify(
  id: string,
  text: string,
  a: Atom,
  b: Atom | null,
  ratingEnd: number,
): Classified {
  const end = b ? b.end : a.end;
  const before = text.slice(Math.max(0, a.start - 30), a.start);
  const after = text.slice(end, end + 40);
  const line = lineAround(text, a.start);
  // The clause: the part of the line between sentence ends, with a
  // table's header for a table row.
  const lineStart = text.lastIndexOf("\n", a.start - 1) + 1;
  const lineEndRaw = text.indexOf("\n", end);
  const lineEnd = lineEndRaw === -1 ? text.length : lineEndRaw;
  const cutBefore = text
    .slice(lineStart, a.start)
    .search(/[.!?;]\s(?=[^.!?;]*$)/);
  const cutAfter = text.slice(end, lineEnd).search(/[.!?;](?:\s|$)/);
  const rawLine = text.slice(lineStart, lineEnd);
  const tableHead = line === rawLine ? "" : line.slice(0, -rawLine.length);
  const clause =
    tableHead +
    text.slice(
      cutBefore === -1 ? lineStart : lineStart + cutBefore + 1,
      cutAfter === -1 ? lineEnd : end + cutAfter,
    );
  // "K" without a currency is not a price signal by itself ("500K+
  // Followers", "2.6K" reviews); ribu, rb, juta, jt are.
  const wordMult = (x: Atom | null) =>
    !!x && x.mult > 1 && (x.cur || (x.multWord !== "k" && x.multWord !== "m"));
  const priceSignal =
    a.cur || !!b?.cur || wordMult(a) || wordMult(b) || PRICE_WORDS.test(clause);
  /** A rupiah amount needs 1,000 or more, digit groups, or a multiplier. */
  const couldPay =
    a.grouped || a.value >= 1000 || a.mult > 1 || (b?.mult ?? 1) > 1;
  const base = { id, range: !!b, end };
  const lain = (why: string): Classified => ({
    ...base,
    kind: "angka_lain",
    low: a.value,
    high: b ? b.value : a.value,
    why,
  });

  // A code ("kota-1781626", "No.297", "A1", "1E", "eRp5Ep87"). Site
  // addresses are never read (`readNumbers`).
  if (/^\p{L}/u.test(text.slice(a.end, a.end + 1)) && a.cur && !a.multWord)
    return lain("kode");
  if (
    /\p{L}[-_]?$/u.test(text.slice(Math.max(0, a.start - 2), a.start)) &&
    !a.cur
  )
    return lain("kode");
  if (
    /\b(?:no|nomor|nomer|kav|kavling|blok|lt|lantai|rt|rw|ruko)\.?\s*$/i.test(
      before,
    ) &&
    !a.cur
  )
    return lain("nomor alamat");
  if (!a.cur && !a.multWord && /^\p{L}/u.test(text.slice(a.end, a.end + 1)))
    // "2.6K" after a rating is a count of reviews; "1E", "5G" are codes.
    return lain(
      /^[kK](?![\p{L}])/u.test(text.slice(a.end)) ? "jumlah" : "kode",
    );

  // A star label of a rating spread: "5★ 75% 4★ 18%".
  if (!a.cur && !b && /^\s*[★⭐]\s*\d+(?:[.,]\d+)?\s*%/u.test(after))
    return lain("label bintang");

  // A list number: "1. Hasil ulasan", "## 2) Biaya".
  if (
    !a.cur &&
    !b &&
    /^\s*(?:#+\s*|[-*>]\s*)?(?:\*\*)?$/u.test(
      text.slice(text.lastIndexOf("\n", a.start - 1) + 1, a.start),
    ) &&
    /^[.)]\s/u.test(text.slice(a.end, a.end + 2))
  )
    return lain("nomor daftar");

  // "Rating 4.50", "rating 4.30/5", "4.50 dari 5": a clock shape of 5 or
  // less is a sure rating only with the rating word right before it or
  // "/5" / "dari 5" right after it (Fable, PR #263 round 4). With a
  // leading zero ("02.00"), or after "buka", "tutup", "sampai", "pukul",
  // "jam", it is always a time. Otherwise, in a clause about ratings, it is
  // ambigu; elsewhere a time.
  if (a.clock && !b && Number(a.digits.replace(":", ".")) <= 5) {
    const v = Number(a.digits.replace(":", "."));
    const timeWord =
      /^0/.test(a.digits) ||
      /\b(?:buka|tutup|sampai|hingga|pukul|jam)\s*(?:\*\*)?\s*$/iu.test(before);
    const scale = /^\s*(?:\/|dari)\s*(5|10)(?![\d.,]\d)(?:[.,]0)?/iu.exec(
      after,
    );
    const wordRight =
      /(?:\b(?:rating|bintang|skor|nilai)(?:\s+google)?\s*[:=]?|⭐|★)\s*(?:\*\*)?\s*$/iu.test(
        before,
      );
    if (!timeWord && (wordRight || scale))
      return {
        ...base,
        kind: "rating",
        low: v,
        high: v,
        scale: scale ? Number(scale[1]) : 5,
        end: scale ? end + scale[0].length : end,
      };
    if (!timeWord && /\b(?:rating|bintang|skor)\b|★|⭐/iu.test(clause))
      return { ...base, kind: "ambigu", low: v, high: v, could: ["rating"] };
  }

  // Times: "08.00", "08.00–20.00", "pukul 9".
  if (a.clock || (b && b.clock)) return lain("jam");
  if (/\b(?:pukul|jam)\s*$/i.test(before) && !a.cur && !a.mult)
    return lain("jam");

  // A number right after a rating is its count of reviews: "5,0 (19.284)".
  if (
    ratingEnd >= 0 &&
    /^[\s★⭐*]*(?:\/\s*)?[(·,;|–-]?\s*[±~]?\s*$/u.test(
      text.slice(ratingEnd, a.start),
    ) &&
    !a.cur
  )
    return lain("jumlah ulasan");

  if (/^\s*(?:%|persen\b)/iu.test(after) && !b) return lain("persen");
  if (b && /^\s*(?:%|persen\b)/iu.test(after)) return lain("persen");
  const cur = a.cur || !!b?.cur;
  const anyMult = a.mult > 1 || (b?.mult ?? 1) > 1;

  // A count word directly attached: "19.282 ulasan", "23.487+ pasien",
  // "Ulasan: 19.282". With a price signal in the clause ("Biaya 350.000
  // pasien umum", "19 ribu+ ulasan") it is unsure, so `ambigu`.
  const countWord =
    COUNT_AFTER.test(after) ||
    (/\b(?:ulasan|review|reviews|penilaian)\s*[:=]\s*[±~]?\s*$/iu.test(
      before,
    ) &&
      !(a.decimal && a.value <= 5));
  if (countWord && !cur) {
    if (!priceSignal || !couldPay) return lain("jumlah");
    const ends = priceEnds(a, b);
    return {
      ...base,
      kind: "ambigu",
      low: ends.low,
      high: ends.high,
      could: ["harga"],
    };
  }

  // A typo in the digits: a price it may be, but not which, under either
  // reading ("7.500.00": 750000 or 7500000).
  if (a.odd || b?.odd) {
    if (priceSignal) {
      const alts = [a, b]
        .filter((x): x is Atom => !!x && x.alt !== undefined)
        .map((x) => x.alt! * x.mult);
      return {
        ...base,
        kind: "ambigu",
        low: a.value * a.mult,
        high: (b ?? a).value * (b ?? a).mult,
        could: ["harga"],
        ...(alts.length ? { alts } : {}),
      };
    }
    return lain("angka");
  }

  // Prices: a currency on either end, or a multiplier word.
  if (cur || anyMult) {
    const ends = priceEnds(a, b);
    const priceContext = cur || PRICE_WORDS.test(clause);
    if (ends.sure && priceContext) {
      const last = b ?? a;
      if (!last.an)
        return { ...base, kind: "harga", low: ends.low, high: ends.high };
      // "Rp2,9 jutaan", "Rp350.000-an": about this much, give or take
      // the place of its last non-zero digit.
      const v = Math.round(ends.high);
      const zeros = v > 0 ? /0*$/.exec(String(v))![0].length : 0;
      const step = 10 ** zeros;
      return {
        ...base,
        kind: "harga",
        low: ends.low,
        high: ends.high,
        approx: { step },
      };
    }
    return {
      ...base,
      kind: "ambigu",
      low: ends.low,
      high: ends.high,
      could: ["harga"],
    };
  }

  // Ratings: a small decimal or 1–5 with a rating word or scale near it.
  const ratingContext =
    RATING_BEFORE.test(text.slice(Math.max(0, a.start - 30), a.start)) ||
    RATING_AFTER.test(after);
  const scaleMatch = /^\s*(?:\/|dari)\s*(5|10)(?![\d.,]\d)(?:[.,]0)?/iu.exec(
    after,
  );
  const scale = scaleMatch ? Number(scaleMatch[1]) : 5;
  const ratingEndAt = scaleMatch ? end + scaleMatch[0].length : end;
  const smallEnough = (v: number) => v > 0 && v <= scale;
  const rateable =
    smallEnough(a.value) &&
    (!b || smallEnough(b.value)) &&
    !a.grouped &&
    !(b?.grouped ?? false) &&
    (a.decimal || /^\d{1,2}$/.test(a.digits)) &&
    (!b || b.decimal || /^\d{1,2}$/.test(b.digits));
  const ratingWord =
    RATING_BEFORE.test(before) ||
    /^\s*(?:\/\s*(?:5|10)\b|bintang|★|⭐)/iu.test(after);
  if (rateable && ratingContext && (a.decimal || b?.decimal || ratingWord))
    return {
      ...base,
      kind: "rating",
      low: a.value,
      high: b ? b.value : a.value,
      scale,
      end: ratingEndAt,
    };

  // "4.900" with a rating word: 4,9 or 4.900.
  if (
    ratingContext &&
    a.grouped &&
    !b &&
    /^\d\.\d{3}$/.test(a.digits) &&
    a.value / 1000 <= 5
  )
    return {
      ...base,
      kind: "ambigu",
      low: a.value,
      high: a.value,
      could: ["harga", "rating"],
    };

  // A unit word ("24 jam", "2 kali"). A number a rupiah amount could be
  // (1,000 or more, or in groups) on a clause that says price is unsure.
  if (
    /^(?:19|20)\d{2}$/.test(a.digits) &&
    (!b || /^(?:19|20)\d{2}$/.test(b.digits))
  )
    return lain("tahun");
  // "Rating turun dari 4,9 ke 4,7 tahun ini": in a clause about ratings, a
  // small decimal before a unit word may still be a rating.
  if (
    a.decimal &&
    a.value > 0 &&
    a.value <= 5 &&
    /\b(?:rating|bintang|skor)\b|★|⭐/iu.test(clause)
  )
    return {
      ...base,
      kind: "ambigu",
      low: a.value,
      high: b ? b.value : a.value,
      could: ["rating"],
    };
  if (UNIT_AFTER.test(after)) {
    if (priceSignal && couldPay)
      return {
        ...base,
        kind: "ambigu",
        low: a.value,
        high: b ? b.value : a.value,
        could: ["harga"],
      };
    return lain("satuan");
  }

  // A small decimal with no context, or "3 dari 5" with no rating word,
  // could be a rating.
  if (
    (rateable && ratingContext) ||
    (a.decimal &&
      smallEnough(a.value) &&
      (!b || (b.decimal && smallEnough(b.value))))
  )
    return {
      ...base,
      kind: "ambigu",
      low: a.value,
      high: b ? b.value : a.value,
      could: ["rating"],
    };

  // Grouped thousands with no currency: a price only where the line says so.
  const big = a.grouped || (b?.grouped ?? false);
  if (big) {
    const low = a.value;
    const high = b ? b.value : a.value;
    if (priceSignal) return { ...base, kind: "harga", low, high };
    return { ...base, kind: "ambigu", low, high, could: ["harga"] };
  }

  // Years.
  if (
    /^(?:19|20)\d{2}$/.test(a.digits) &&
    (!b || /^(?:19|20)\d{2}$/.test(b.digits))
  )
    return lain("tahun");

  // A plain number of 1,000 or more on a price line, written without dots.
  if (/^\d{4,}$/.test(a.digits) && a.value >= 1000 && priceSignal)
    return {
      ...base,
      kind: "ambigu",
      low: a.value,
      high: b ? b.value : a.value,
      could: ["harga"],
    };

  return lain("angka");
}

/** The two ends of a price, with the currency and multiplier shared by
 * both. `sure` is false when the shared multiplier cannot be decided
 * ("Rp800–1,2 juta"). */
function priceEnds(
  a: Atom,
  b: Atom | null,
): { low: number; high: number; sure: boolean } {
  if (!b) return { low: a.value * a.mult, high: a.value * a.mult, sure: true };
  let lowMult = a.mult;
  let highMult = b.mult;
  let sure = true;
  if (lowMult === 1 && highMult > 1) {
    // "Rp5–13 juta": the first end shares the multiplier, unless it is
    // already a full amount ("Rp500.000–1,5 juta").
    if (a.grouped || a.value >= 1000) lowMult = 1;
    else if (a.value <= b.value) lowMult = highMult;
    else sure = false;
  } else if (highMult === 1 && lowMult > 1) {
    if (b.grouped || b.value >= 1000) highMult = 1;
    else highMult = lowMult;
  }
  const low = a.value * lowMult;
  const high = b.value * highMult;
  if (low > high) sure = false;
  return { low, high, sure };
}

/** True when a mention is (or could be) this price or rating, alone or as
 * a range end. A value strictly inside a range is not a mention of it. */
export function namesValue(
  m: NumberMention,
  kind: "harga" | "rating",
  value: number,
): boolean {
  if (m.approx || m.words) return false;
  return eq(m.low, value) ||
    eq(m.high, value) ||
    (m.alts ?? []).some((v) => eq(v, value))
    ? m.kind === kind || (m.kind === "ambigu" && !!m.could?.includes(kind))
    : false;
}

/** True when an "-an" price ("Rp2,9 jutaan") could be about this value:
 * it lies in [end, end + step] of either end. Such a mention never counts,
 * but it makes a "tidak ada" claim for the value unsure. */
export function wordsCover(m: NumberMention, value: number): boolean {
  return !!m.words && eq(m.low, value);
}

export function approxCovers(m: NumberMention, value: number): boolean {
  if (!m.approx || m.kind !== "harga") return false;
  const { step } = m.approx;
  return [m.low, m.high].some(
    (v) => value >= v - 1e-6 && value <= v + step + 1e-6,
  );
}

/**
 * The value a fact key or search asks for: `harga:650000`,
 * `harga:Rp650.000`, `harga:4,2 juta`, `rating:4,9`, `rating:4.9`. One
 * value only (a range is not a value); undefined when the text does not
 * read as exactly one price or rating.
 */
export function readValue(
  kind: "harga" | "rating",
  raw: string,
): number | undefined {
  const t = raw.trim();
  if (!t) return undefined;
  const probe =
    kind === "harga" ? (/^(?:rp|idr)/i.test(t) ? t : `Rp${t}`) : `rating ${t}`;
  const ms = readNumbers("", probe);
  if (ms.length !== 1) return undefined;
  const [m] = ms;
  if (m.kind !== kind || m.range) return undefined;
  // The whole text must be that one number.
  const rest = probe.slice(0, m.start).trim();
  const tail = probe.slice(m.end).trim();
  if (kind === "harga" && rest) return undefined;
  if (kind === "rating" && rest.toLowerCase() !== "rating") return undefined;
  if (tail && !/^[.,]?$/.test(tail)) return undefined;
  return m.low;
}

/** Numbers in a phrase that are (or could be) a price or a rating: such a
 * phrase belongs in `harga:` or `rating:`, not `frasa:`. */
export function valuesInPhrase(phrase: string): NumberMention[] {
  return readNumbers("", phrase).filter(
    (m) => m.kind === "harga" || m.kind === "rating" || m.kind === "ambigu",
  );
}
