/**
 * Spec 032 R-05 (PR E4, Astra `84-astra-e4.md` point 3): opening hours read
 * from a quote, so code can MEASURE a mismatch between two of the clinic's
 * own sources ("Senin–Jumat 08.00–21.00" on the site, "Senin 09.00–20.00"
 * on the Google profile). This is the one narrow way a suggestion without a
 * search may still be a priority: two different sources of the same clinic
 * give two different hours for the same day.
 */

const DAYS: Record<string, number> = {
  senin: 1,
  selasa: 2,
  rabu: 3,
  kamis: 4,
  jumat: 5,
  "jum'at": 5,
  sabtu: 6,
  minggu: 7,
  ahad: 7,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
  sunday: 7,
};

export const DAY_NAME = [
  "",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
  "Minggu",
];

const DAY =
  "senin|selasa|rabu|kamis|jum'?at|sabtu|minggu|ahad|monday|tuesday|wednesday|thursday|friday|saturday|sunday";
const TO = "\\s*(?:–|-|—|sampai|hingga|s\\.?\\s?d\\.?)\\s*";
/** "Senin–Jumat", "Senin sampai Jumat", or one day. */
const DAY_EXPR = new RegExp(`\\b(${DAY})\\b(?:${TO}\\b(${DAY})\\b)?`, "gi");
/** "08.00–21.00", "8:00 - 21:00". */
const HOURS = new RegExp(
  `\\b(\\d{1,2})[.:](\\d{2})${TO}(\\d{1,2})[.:](\\d{2})\\b`,
  "g",
);

export type Jam = { buka: number; tutup: number };

const hm = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, "0")}.${String(m % 60).padStart(2, "0")}`;
export const jamText = (j: Jam) => `${hm(j.buka)}–${hm(j.tutup)}`;

/**
 * The opening hours a text gives, by day (1 = Senin … 7 = Minggu). A time
 * range belongs to the day expressions just before it ("Senin–Jumat
 * 08.00–21.00 · Sabtu 08.00–18.00"). Text with no day before a time range
 * gives nothing for it.
 */
export function bacaJam(text: string): Map<number, Jam> {
  const plain = text.replace(/[*_`]/g, "");
  type Tok =
    | { at: number; kind: "day"; days: number[] }
    | { at: number; kind: "hours"; jam: Jam };
  const toks: Tok[] = [];
  for (const m of plain.matchAll(DAY_EXPR)) {
    const a = DAYS[m[1].toLowerCase()];
    const b = m[2] ? DAYS[m[2].toLowerCase()] : a;
    const days: number[] = [];
    if (a && b)
      for (let d = a; ; d = (d % 7) + 1) {
        days.push(d);
        if (d === b || days.length > 7) break;
      }
    toks.push({ at: m.index ?? 0, kind: "day", days });
  }
  for (const m of plain.matchAll(HOURS)) {
    const buka = Number(m[1]) * 60 + Number(m[2]);
    const tutup = Number(m[3]) * 60 + Number(m[4]);
    if (buka >= 24 * 60 || tutup > 24 * 60 || Number(m[2]) > 59) continue;
    toks.push({ at: m.index ?? 0, kind: "hours", jam: { buka, tutup } });
  }
  toks.sort((x, y) => x.at - y.at);
  const out = new Map<number, Jam>();
  let pending: number[] = [];
  for (const t of toks) {
    if (t.kind === "day") pending.push(...t.days);
    else {
      for (const d of pending) if (!out.has(d)) out.set(d, t.jam);
      pending = [];
    }
  }
  return out;
}

export type SelisihJam = {
  hari: string;
  a: { id: string; jam: string };
  b: { id: string; jam: string };
};

/** The first day two quotes from two DIFFERENT sources give different
 * hours for; null when they agree or share no day. */
export function selisihJam(
  a: { id: string; teks: string },
  b: { id: string; teks: string },
): SelisihJam | null {
  if (a.id === b.id) return null;
  const ja = bacaJam(a.teks);
  const jb = bacaJam(b.teks);
  for (const [d, x] of [...ja].sort((p, q) => p[0] - q[0])) {
    const y = jb.get(d);
    if (!y || (y.buka === x.buka && y.tutup === x.tutup)) continue;
    return {
      hari: DAY_NAME[d],
      a: { id: a.id, jam: jamText(x) },
      b: { id: b.id, jam: jamText(y) },
    };
  }
  return null;
}
