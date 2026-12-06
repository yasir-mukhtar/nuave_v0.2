/**
 * Spec 032 R-03: the clinic's name forms.
 *
 * 1. Code harvests every phrase in the cleaned answers, map titles and the
 *    clinic's own pages that holds a distinctive word of the clinic's name
 *    ("nirmala"), with up to three words on each side. Site addresses are
 *    already gone (R-01), so "nirmaladental.com" is never a form.
 * 2. One model call classes each phrase: this clinic, another branch,
 *    another clinic, or not a name, and names the name inside it.
 * 3. Code builds the patterns from the "this clinic" names, escaped as
 *    literals and word-bounded. Where a name also sits inside a phrase of
 *    another class ("Nirmala Dental" in "Nirmala Dental Bogor"), the
 *    neighbouring word of that phrase is excluded. Code then checks every
 *    phrase against the result and lists what still disagrees.
 *
 * The classifier is passed in, so tests and the replay use a stored list.
 */
import { answerText } from "./answer-text";
import type { NameForms } from "./fact-book";

export const NAME_FORM_CLASSES = [
  "klinik_ini",
  "cabang_lain",
  "klinik_lain",
  "bukan_nama",
] as const;
export type NameFormClass = (typeof NAME_FORM_CLASSES)[number];

export type ClassifiedForm = {
  /** The harvested phrase. */
  form: string;
  class: NameFormClass;
  /** The name inside the phrase; the phrase itself when none was given. */
  name: string;
};

export type NameFormClassifier = (input: {
  clinicName: string;
  areaName: string;
  candidates: string[];
}) => Promise<{ classes: ClassifiedForm[]; costUsd: number; answer?: string }>;

export type NameFormsRecord = {
  tokens: string[];
  classes: ClassifiedForm[];
  own: NameForms;
  /** Phrases the patterns still class wrongly; shown on the review card. */
  conflicts: Array<{ form: string; class: NameFormClass; matched: boolean }>;
};

/** Words that do not tell one clinic from another. */
const GENERIC =
  /^(?:klinik|clinic|dental|dent|gigi|dokter|drg|house|care|center|centre|family|the|and|dan|of|rumah|sakit|rs|rsgm|praktek|praktik|estetika|spesialis)$/;

/** The distinctive words of a clinic's name, lower case. */
export function nameTokens(clinicName: string): string[] {
  return [
    ...new Set(
      clinicName
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((w) => w.length >= 3 && !GENERIC.test(w)),
    ),
  ];
}

/** Breaks a phrase never crosses: sentence marks, brackets, Markdown. */
const SEGMENT = /[.,;:!?()[\]{}|"“”*#>\n\r\t•·–—]+|\s-\s/;
const WORDS_AROUND = 3;
/** At most this many phrases go to the one classifier call. */
export const MAX_CANDIDATES = 400;

const squashKey = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

/**
 * Every phrase holding a token at the start of a word, with up to three
 * words each side inside its segment; deduplicated without regard to case
 * or spacing, in order of first appearance. At most `MAX_CANDIDATES` are
 * kept; `dropped` counts the distinct phrases past the cap, so a cut list
 * is never taken as whole without saying so (Spec 032 PR E1).
 */
export function harvestNameFormsCounted(
  texts: string[],
  tokens: string[],
): { candidates: string[]; dropped: number } {
  if (!tokens.length) return { candidates: [], dropped: 0 };
  const seen = new Set<string>();
  const out: string[] = [];
  let dropped = 0;
  for (const raw of texts) {
    const body = answerText(raw).body;
    for (const segment of body.split(SEGMENT)) {
      const words = segment.split(/\s+/).filter(Boolean);
      words.forEach((word, i) => {
        const lower = word.toLowerCase().replace(/^[^\p{L}\p{N}]+/u, "");
        if (!tokens.some((t) => lower.startsWith(t))) return;
        const phrase = words
          .slice(Math.max(0, i - WORDS_AROUND), i + WORDS_AROUND + 1)
          .join(" ")
          .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
        const key = squashKey(phrase);
        if (!key || seen.has(key)) return;
        seen.add(key);
        if (out.length >= MAX_CANDIDATES) dropped += 1;
        else out.push(phrase);
      });
    }
  }
  return { candidates: out, dropped };
}

/** The phrases of `harvestNameFormsCounted`, without the count. */
export function harvestNameForms(texts: string[], tokens: string[]): string[] {
  return harvestNameFormsCounted(texts, tokens).candidates;
}

export function nameFormPrompt(input: {
  clinicName: string;
  areaName: string;
  candidates: string[];
}): { system: string; user: string } {
  return {
    system:
      "Kamu menggolongkan sebutan nama klinik gigi. Jawab hanya dengan JSON.",
    user: [
      `Klinik yang kami periksa: ${input.clinicName} (${input.areaName}).`,
      "",
      "Di bawah ini potongan teks dari jawaban ChatGPT, Google, dan situs klinik yang memuat kata dari nama klinik itu.",
      "Untuk setiap potongan, tentukan golongannya:",
      `- klinik_ini: menyebut ${input.clinicName} di ${input.areaName} (termasuk ejaan lain, misalnya "Klinik Gigi ..." atau tanpa kata "Dental");`,
      "- cabang_lain: cabang lain dari jaringan yang sama di tempat lain;",
      "- klinik_lain: klinik atau usaha lain yang kebetulan memakai kata yang sama;",
      "- bukan_nama: bukan nama klinik (nama jalan, orang, kata biasa).",
      'Tulis juga "nama": bagian potongan yang merupakan nama itu saja, disalin persis dari potongannya.',
      "",
      'Format: {"bentuk":[{"no":1,"golongan":"klinik_ini","nama":"Klinik Gigi Contoh"}]}',
      "",
      "Potongan:",
      ...input.candidates.map((c, i) => `${i + 1}\t${c}`),
    ].join("\n"),
  };
}

/**
 * True when `name` holds a distinctive token at the start of one of its
 * words ("Klinik Gigi Nirmala" for "nirmala"; not "Klinik Gigi", not "a").
 * A name without one would count every clinic that shares the generic
 * words as this clinic (Fable, PR #259).
 */
export function holdsToken(name: string, tokens: string[]): boolean {
  return name
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .some((w) => w && tokens.some((t) => w.startsWith(t)));
}

/** The name the classifier gave, taken only when it is copied from the
 * phrase and holds a distinctive token; otherwise the whole phrase. */
export function nameInPhrase(
  form: string,
  given: unknown,
  tokens: string[],
): string {
  if (typeof given !== "string") return form;
  const name = given.replace(/\s+/g, " ").trim();
  if (!name || !holdsToken(name, tokens)) return form;
  const at = form
    .replace(/\s+/g, " ")
    .toLowerCase()
    .indexOf(name.toLowerCase());
  if (at < 0) return form;
  return form.replace(/\s+/g, " ").substr(at, name.length);
}

/** A classifier answer, read strictly: every candidate needs a known class.
 * Null when it cannot be read. A name without a distinctive token is
 * replaced by the whole phrase (`nameInPhrase`). */
export function readNameFormAnswer(
  text: string,
  candidates: string[],
  tokens: string[],
): ClassifiedForm[] | null {
  const m = /\{[\s\S]*\}/.exec(text);
  if (!m) return null;
  let list: unknown;
  try {
    list = (JSON.parse(m[0]) as { bentuk?: unknown }).bentuk;
  } catch {
    return null;
  }
  if (!Array.isArray(list)) return null;
  const byNumber = new Map<number, { golongan?: unknown; nama?: unknown }>();
  for (const item of list) {
    const no = Number((item as { no?: unknown })?.no);
    if (Number.isInteger(no)) byNumber.set(no, item as never);
  }
  const out: ClassifiedForm[] = [];
  for (const [i, form] of candidates.entries()) {
    const item = byNumber.get(i + 1);
    const cls = item?.golongan;
    if (!(NAME_FORM_CLASSES as readonly unknown[]).includes(cls)) return null;
    out.push({
      form,
      class: cls as NameFormClass,
      name: nameInPhrase(form, item?.nama, tokens),
    });
  }
  return out;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Word edges that know accented letters ("Élan Dental"); `\b` only knows
 * ASCII. Patterns using them are compiled with the `u` flag (NAME_FLAGS). */
const WORD_START = "(?<![\\p{L}\\p{N}_])";
const WORD_END = "(?![\\p{L}\\p{N}_])";

/** The flags every name form pattern is compiled with. */
export const NAME_FLAGS = "iu";

/** A literal phrase as a pattern: spacing loose, word-bounded. */
export function literalPattern(phrase: string): string {
  const words = phrase.trim().split(/\s+/).map(escape).join("\\s+");
  const start = /^[\p{L}\p{N}_]/u.test(phrase.trim()) ? WORD_START : "";
  const end = /[\p{L}\p{N}_]$/u.test(phrase.trim()) ? WORD_END : "";
  return `${start}${words}${end}`;
}

/** Where `name` sits inside `phrase` as whole words, and the text of the
 * phrase before and after it there. */
function placesIn(phrase: string, name: string) {
  const re = new RegExp(literalPattern(name), `g${NAME_FLAGS}`);
  const out: Array<{ before: string; after: string }> = [];
  for (const m of phrase.matchAll(re))
    out.push({
      before: phrase.slice(0, m.index).trim(),
      after: phrase.slice(m.index + m[0].length).trim(),
    });
  return out;
}

/**
 * The clinic's name forms from the classed phrases. The clinic's name as
 * entered is always one of them.
 */
export function buildNameForms(input: {
  clinicName: string;
  tokens: string[];
  classes: ClassifiedForm[];
}): NameFormsRecord {
  // The same check as when the answer is read, for a classifier passed in
  // (tests, the replay): a name without a distinctive token is the phrase.
  const classes = input.classes.map((c) => ({
    ...c,
    name: nameInPhrase(c.form, c.name, input.tokens),
  }));
  const ownNames = [
    ...new Map(
      [
        input.clinicName,
        ...classes.filter((c) => c.class === "klinik_ini").map((c) => c.name),
      ]
        .map((n) => n.replace(/\s+/g, " ").trim())
        .filter(Boolean)
        .map((n) => [n.toLowerCase(), n] as const),
    ).values(),
  ];
  const others = classes.filter((c) => c.class !== "klinik_ini");
  const forms = ownNames.map((name) => {
    const guards: string[] = [];
    // The other phrase's own name tells it apart ("Nirmala Dental Bogor"
    // keeps "Dental Bogor" after "Nirmala"); its surrounding words do not.
    for (const other of others)
      for (const place of placesIn(other.name, name)) {
        if (place.after) guards.push(`(?!\\s+${literalPattern(place.after)})`);
        else if (place.before)
          guards.push(`(?<!${literalPattern(place.before)}\\s+)`);
      }
    const unique = [...new Set(guards)];
    const behind = unique.filter((g) => g.startsWith("(?<!")).join("");
    const ahead = unique.filter((g) => g.startsWith("(?!")).join("");
    return `${behind}${literalPattern(name)}${ahead}`;
  });
  const matcher = (list: string[]) =>
    new RegExp(list.map((f) => `(?:${f})`).join("|"), NAME_FLAGS);
  // Every phrase of this clinic must be found; one that is not gets its
  // own literal pattern.
  for (const c of classes)
    if (c.class === "klinik_ini" && !matcher(forms).test(c.form))
      forms.push(literalPattern(c.form));
  const own = matcher(forms);
  const conflicts = classes
    .map((c) => ({ form: c.form, class: c.class, matched: own.test(c.form) }))
    .filter((c) => c.matched !== (c.class === "klinik_ini"));
  return {
    tokens: input.tokens,
    classes,
    own: { brand: input.clinicName, forms: [...new Set(forms)] },
    conflicts,
  };
}
