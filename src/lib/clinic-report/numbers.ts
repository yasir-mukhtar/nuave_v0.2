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
 * ",-" / ",00" tail, and an optional multiplier word.
 */
const ATOM = new RegExp(
  String.raw`(?<cur>(?:rp|idr)\.?\s*[*_]*\s*)?` +
    String.raw`(?<num>\d+(?:[.,]\d+)*)` +
    String.raw`(?<tail>,-|,00(?!\d))?` +
    String.raw`(?:[*_]*\s{0,3}(?<mult>ribu|rb|juta|jt|miliar|k|m)(?<an>an)?(?![\p{L}\p{N}]))?`,
  "yiu",
);

/** What may stand between the two ends of a range. */
const RANGE_SEP =
  /^[*_]*[ \t ]*(?:[–—-]|s\.?\s?d\.?|s\/d|sampai(?:\s+dengan)?|hingga|sd)[ \t ]*(?:[*_]+[ \t ]*)?/iu;

const PHONE =
  /(?<![\d.,])(?:\+\s?62|\(0\d{1,3}\)|\b0\d)(?:[\s.\-]?\d){6,13}(?![\d])/gu;

const PRICE_WORDS =
  /\b(?:rp|idr|rupiah|biaya|harga|tarif|bayar|pembayaran|paket|promo|diskon|cicilan|budget|bujet|anggaran|termurah|murah|mahal|ongkos|kisaran|estimasi|mulai(?!\s+(?:pukul|jam))|dp)(?:nya)?\b|\/\s*(?:gigi|rahang|sesi|kunjungan|tindakan|bulan|unit)\b/iu;
const RATING_BEFORE =
  /(?:\b(?:rating|bintang|skor|nilai)\b|⭐|★)[^\n\d]{0,20}$/iu;
const RATING_AFTER =
  /^\s*(?:(?:\/|dari)\s*(?:5|10)(?![\d.,]\d)|bintang|★|⭐|\(\s*[±~]?\s*[\d.,]+\s*[kK]?\+?\s*(?:ulasan|review)?\s*\)|·\s*[±~]?\s*[\d.,]+|[^\n]{0,25}\b(?:ulasan|review)\b)/iu;
/** Words that make a number a count of things, not a price. */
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
  /** "-an" after the multiplier ("jutaan", "ribuan"). */
  an: boolean;
};

function readDigits(
  digits: string,
  cur: boolean,
): { value: number; decimal: boolean; grouped: boolean; odd?: boolean } {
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
  return {
    value: Number(digits.replace(/[.,]/g, "")),
    decimal: false,
    grouped: false,
    odd: /[.,]/.test(digits),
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
  const { value, decimal, grouped, odd } = readDigits(g.num, cur);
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
    an: !!g.an && !!multWord,
    odd: !!odd || (decimal && /[.,]00+$/.test(g.num) && !!multWord),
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

/** The whitespace-delimited word a place is in (to see a site address). */
function wordAround(text: string, start: number, end: number): string {
  let a = start;
  while (a > 0 && !/\s/.test(text[a - 1])) a--;
  let b = end;
  while (b < text.length && !/\s/.test(text[b])) b++;
  return text.slice(a, b);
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
  const inPhone = (i: number) => phones.find(([a, b]) => i >= a && i < b);
  /** Where the last rating ended: a number just after it is its count. */
  let ratingEnd = -1;
  let i = 0;
  while (i < text.length) {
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
  return out.map((m) => ({ ...m, text: text.slice(m.start, m.end) }));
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
  const sentence = text
    .slice(0, end + 80)
    .split(/(?<=[.!?])\s+|\n/)
    .slice(-3)
    .join(" ");
  const base = { id, range: !!b, end };
  const lain = (why: string): Classified => ({
    ...base,
    kind: "angka_lain",
    low: a.value,
    high: b ? b.value : a.value,
    why,
  });

  // Inside a site address or a code ("kota-1781626", "No.297", "A1", "1E").
  const word = wordAround(text, a.start, end);
  if (/:\/\/|www\.|\.(?:com|id|net|org|co)\b|\/\w+\//i.test(word) && !a.cur)
    return lain("alamat situs");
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
  if (
    (COUNT_AFTER.test(after) ||
      (/\b(?:ulasan|review|reviews|penilaian)\s*[:=]?\s*[±~]?\s*$/iu.test(
        before,
      ) &&
        !(a.decimal && a.value <= 5)) ||
      // "Ulasan sangat banyak, sekitar 19 ribu.": a count in a sentence
      // about reviews with no price word.
      (/\b(?:ulasan|review)\b[^.\n]*$/iu.test(before) &&
        (a.grouped || a.mult > 1 || a.value >= 10) &&
        !PRICE_WORDS.test(sentence))) &&
    !a.cur &&
    !(b && b.cur)
  )
    return lain("jumlah");

  const cur = a.cur || !!b?.cur;
  const anyMult = a.mult > 1 || (b?.mult ?? 1) > 1;

  // A typo in the digits: a price it may be, but not which.
  if (a.odd || b?.odd) {
    if (cur || anyMult || PRICE_WORDS.test(line))
      return {
        ...base,
        kind: "ambigu",
        low: a.value * a.mult,
        high: (b ?? a).value * (b ?? a).mult,
        could: ["harga"],
      };
    return lain("angka");
  }

  // Prices: a currency on either end, or a multiplier word.
  if (cur || anyMult) {
    const ends = priceEnds(a, b);
    const priceContext = cur || PRICE_WORDS.test(line);
    if (ends.sure && priceContext) {
      const last = b ?? a;
      if (!last.an)
        return { ...base, kind: "harga", low: ends.low, high: ends.high };
      // "Rp2,9 jutaan": about this much, give or take its last digit.
      const frac = last.decimal ? /[.,](\d+)$/.exec(last.digits) : null;
      const step = 10 ** (frac ? -frac[1].length : 0) * last.mult;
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

  if (UNIT_AFTER.test(after)) return lain("satuan");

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
    if (PRICE_WORDS.test(line)) return { ...base, kind: "harga", low, high };
    return { ...base, kind: "ambigu", low, high, could: ["harga"] };
  }

  // Years.
  if (
    /^(?:19|20)\d{2}$/.test(a.digits) &&
    (!b || /^(?:19|20)\d{2}$/.test(b.digits))
  )
    return lain("tahun");

  // A plain number of 1,000 or more on a price line, written without dots.
  if (/^\d{4,}$/.test(a.digits) && a.value >= 1000 && PRICE_WORDS.test(line))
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
  if (m.approx) return false;
  return eq(m.low, value) || eq(m.high, value)
    ? m.kind === kind || (m.kind === "ambigu" && !!m.could?.includes(kind))
    : false;
}

/** True when an "-an" price ("Rp2,9 jutaan") could be about this value:
 * it lies in [end, end + step] of either end. Such a mention never counts,
 * but it makes a "tidak ada" claim for the value unsure. */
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
