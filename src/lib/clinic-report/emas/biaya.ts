/**
 * The gold recipe ("emas"), PR 6a-1 of its port to the engine: the output
 * allowance of every call and what it may cost, taken whole from the local
 * runner (`scripts/clinic-replay/resep-emas.ts` at 31c9d99, step 3, and
 * `batasTerburuk` from `lanjut-lokal.ts` there). The constants are the
 * runner's.
 *
 * - `jatahKeluar`: the E5 engine's allowance for the kind of call, never
 *   more than can be written inside the 240-second call limit after the
 *   input is read, at the measured speed of the role.
 * - `terburukUsd`: the worst case the brake checks before a call is sent:
 *   every output token allowed, the input at 1.5 characters a token
 *   (`batasTerburuk`), a cold cache written at twice the input price.
 * - `perkiraanUsd`, `harapKeluar`, `bacaMs`, `tidakMuat`: the estimates
 *   the rehearsal fails on.
 *
 * Nothing here sends a call or books a cost; the engine's caller is PR 6b.
 */
import { callBoundUsd, FAKTA_CALL_MS, MODEL_PRICES } from "../call-table";
import { RECIPE_LIMITS } from "../recipe-report";
import { MODEL_PERAN as MODEL, type Panggilan, type Peran } from "./panggilan";

/**
 * The worst case of one call for the brake: every output token allowed,
 * and the input at 1.5 characters a token. The call table's bound
 * (`callBoundUsd`) reads 2 characters a token, but AC-07 measured 1.68 to
 * 1.94 for the analyst (the reader: 84,952 characters, 47,518 tokens), so
 * its "worst case" could be passed (review of PR #276, W1). 1.5 is below every
 * measured ratio, for every model here. The call table itself is left for
 * its own change (its gate numbers move with it).
 */
export function batasTerburuk(
  model: string,
  masuk: number,
  maxTokens: number,
): number {
  return callBoundUsd({
    model,
    inputChars: Math.ceil((masuk * 4) / 3),
    maxTokens,
  });
}

/** The E5 engine's output allowances (`RECIPE_LIMITS`), but for the plan. */
const JATAH = {
  // The E5 plan had 10,000 and the E5 fix 16,000. Thinking over the
  // whole material is not capped and has never been measured for these
  // two calls, so both get room for it: a plan cut before its request
  // line, or pairs cut mid-JSON, would be lost.
  rencana: 24_000,
  lembar: RECIPE_LIMITS.sheetPartTokens.b1,
  koreksi: 24_000,
  penulis: RECIPE_LIMITS.writerTokens,
  penyunting: RECIPE_LIMITS.editorTokens,
} as const;
export type Jenis = keyof typeof JATAH;

/**
 * What the paid calls of 5 to 8 December measured, and nothing kinder:
 *
 * - the investigator writes about 128 output tokens a second (thinking
 *   included): 19,927 tokens in 153 and 159 seconds on 8 December,
 *   18,289 in 145 and 26,746 in 213 on the M3 run;
 * - the writer is counted at 95 tokens a second, below every measured
 *   run (109 to 112), as the pessimistic figure;
 * - a call starts writing about 10 seconds after it is sent, plus the
 *   time to read what is not cached (the plan of 8 December, which wrote
 *   the whole cache, took 14 seconds in all).
 */
export const UKUR = {
  tokenPerDetik: { penyelidik: 128, penulis: 95, penyunting: 128 } as Record<
    Peran,
    number
  >,
  mulaiMs: 10_000,
  bacaTokenPerDetik: 8_000,
  /** Investigator and editor: output tokens (thinking included) for one
   * visible character, the higher of the two M3 calls (18,289 tokens for
   * the 17,000 characters of sections 1 to 7). */
  tokenPerKarakter: 1.07,
  /** Thinking a call does before its first word, whatever it writes. */
  pikirTetap: 3_000,
  /** Writer: 0.345 visible tokens a character (2.9 characters a token,
   * measured), times 1.7 for its reasoning (the M3 writer's two calls). */
  tokenPerKarakterPenulis: 0.6,
  /** Editor: the M3 editor wrote for 137 seconds, about 17,500 tokens,
   * for the whole report. */
  penyuntingSeluruh: 17_500,
} as const;

/** The rehearsal's limits. */
export const GLADI = {
  /** Expected output may fill at most this share of the allowance. */
  isi: 0.55,
  /** A call is expected to end within this. */
  harapMs: 150_000,
  /** An allowance written in full must end within the call's limit. */
  batasMs: FAKTA_CALL_MS,
  /** The provider keeps the cached material one hour from its last use;
   * a gap this long between two calls that read it is warned about. */
  tembolokMs: RECIPE_LIMITS.cacheWarmMs,
} as const;

const masuk = (p: Pick<Panggilan, "system" | "cached" | "user">) =>
  (p.system?.length ?? 0) + (p.cached?.length ?? 0) + p.user.length;
const prefix = (p: Pick<Panggilan, "system" | "cached">) =>
  p.cached ? (p.system?.length ?? 0) + p.cached.length : 0;

/** Characters a token, measured on this order's own calls: the
 * investigator 1.85 (the plan of 8 December wrote 243,872 cached
 * characters for USD 1.08 in all), the editor 1.75 and the writer 2.9
 * (AC-07). The brake's worst case reads 1.5 for all of them. */
const CHARS_PER_TOKEN: Record<Peran, number> = {
  penyelidik: 1.85,
  penulis: 2.9,
  penyunting: 1.75,
};

/** Time before the first output token: the start, and reading what is
 * not served from the cache. */
export function bacaMs(
  p: Pick<Panggilan, "peran" | "system" | "cached" | "user" | "cacheWarm">,
): number {
  const cached = p.cacheWarm ? prefix(p) : 0;
  const tokens = (masuk(p) - cached) / CHARS_PER_TOKEN[p.peran];
  return UKUR.mulaiMs + Math.ceil((tokens / UKUR.bacaTokenPerDetik) * 1000);
}

/**
 * The output allowance of a call: the E5 engine's own for that kind of
 * call, and never more than can be written inside the 240-second limit
 * after the input is read, at the measured speed.
 */
export function jatahKeluar(
  jenis: Jenis,
  p: Pick<Panggilan, "peran" | "system" | "cached" | "user" | "cacheWarm">,
): number {
  const ms = GLADI.batasMs - bacaMs(p);
  const fits =
    ms > 0 ? Math.floor((ms / 1000) * UKUR.tokenPerDetik[p.peran]) : 0;
  return Math.max(1, Math.min(JATAH[jenis], fits));
}

/** Expected output tokens of a call that writes `chars` visible
 * characters. Never cut down to an allowance. */
export function harapKeluar(peran: Peran, chars: number): number {
  return peran === "penulis"
    ? Math.round(chars * UKUR.tokenPerKarakterPenulis)
    : Math.round(UKUR.pikirTetap + chars * UKUR.tokenPerKarakter);
}

/** Does a call fit? The reasons it does not, in words; empty when it
 * does. `harap` is the expected output, whatever the allowance. */
export function tidakMuat(input: {
  langkah: string;
  peran: Peran;
  harap: number;
  maxTokens: number;
  bacaMs: number;
}): string[] {
  const speed = UKUR.tokenPerDetik[input.peran];
  const out: string[] = [];
  if (input.harap > input.maxTokens * GLADI.isi)
    out.push(
      `${input.langkah}: keluaran yang diharapkan ${input.harap} token melebihi ${Math.round(GLADI.isi * 100)}% dari batas ${input.maxTokens} token`,
    );
  const harapMs = input.bacaMs + (input.harap / speed) * 1000;
  if (harapMs > GLADI.harapMs)
    out.push(
      `${input.langkah}: diharapkan ${Math.round(harapMs / 1000)} detik, di atas ${GLADI.harapMs / 1000} detik`,
    );
  const penuhMs = input.bacaMs + (input.maxTokens / speed) * 1000;
  if (penuhMs > GLADI.batasMs)
    out.push(
      `${input.langkah}: batas ${input.maxTokens} token butuh ${Math.round(penuhMs / 1000)} detik, di atas batas waktu ${GLADI.batasMs / 1000} detik`,
    );
  return out;
}

/** The same verdict on an answer that was really paid for: one that was
 * cut, or filled more of its allowance than the rehearsal allows, would
 * not fit. */
export function tidakMuatNyata(row: {
  langkah: string;
  maxTokens: number;
  keluar: number;
  cut: boolean;
}): string[] {
  const out: string[] = [];
  if (row.cut)
    out.push(
      `${row.langkah}: jawaban terpotong pada batas ${row.maxTokens} token (tidak selesai)`,
    );
  if (row.keluar > row.maxTokens * GLADI.isi)
    out.push(
      `${row.langkah}: keluaran nyata ${row.keluar} token melebihi ${Math.round(GLADI.isi * 100)}% dari batas ${row.maxTokens} token`,
    );
  return out;
}

/** A cached text is written at twice the input price and read at a
 * twentieth of it (the bound reads it at a tenth, as the engine does). */
export const CACHE = { tulis: 2, baca: 0.05, bacaBatas: 0.1 };

/** The estimated cost of a call that writes `keluar` output tokens. */
export function perkiraanUsd(p: Panggilan, keluar: number): number {
  const price = MODEL_PRICES[MODEL[p.peran]];
  const cpt = CHARS_PER_TOKEN[p.peran];
  const pre = prefix(p);
  const tokens =
    (masuk(p) - pre) / cpt +
    (pre / cpt) * (p.cacheWarm ? CACHE.baca : CACHE.tulis);
  return (tokens * price.inputPerM + keluar * price.outputPerM) / 1_000_000;
}

/** The worst case the brake checks: every output token allowed, the
 * input at 1.5 characters a token (`batasTerburuk`), a cold cache
 * written at twice the price. */
export function terburukUsd(p: Panggilan): number {
  const pre = prefix(p);
  const chars =
    masuk(p) -
    pre +
    Math.ceil(pre * (p.cacheWarm ? CACHE.bacaBatas : CACHE.tulis));
  return batasTerburuk(MODEL[p.peran], chars, p.maxTokens);
}

/** The message framing a call may add to the texts it sends, in tokens
 * (roles, the system blocks, the cache marker, the thinking scaffold): a
 * margin far above what framing takes, counted at the cache-write price. */
export const TOKEN_BINGKAI = 4_096;

/**
 * Astra on #290 (third look), point 1: the penulis model's published list
 * price, the most its provider charges for it. Read on 12 December 2026
 * from the provider's public models page, the entry for that model; the
 * provider's own price there is lower still (USD 0.034485 and 0.077616 a
 * million). The same page gives the call table's other row of that
 * provider exactly as read from the catalogue on 30 November, so page and
 * catalogue agree.
 *
 * The call table prices the penulis at a row above this on input and on
 * output (`call-table.ts`, Spec 031), so the ceiling priced at that row
 * bounds what a penulis call can bill. A test fails if the row ever falls
 * below this price, or the cache-write multiplier the ceiling assumes
 * below the published one.
 */
export const HARGA_DAFTAR_PENULIS = {
  dibaca: "2026-12-12",
  sumber: "https://cheaperinference.com/models",
  inputPerM: 0.15,
  outputPerM: 0.5,
  cacheWriteInputMultiplier: 1,
} as const;

const utf8 = new TextEncoder();
const bita = (s: string | undefined) => (s ? utf8.encode(s).length : 0);

/**
 * PR 6b-1, fix round (Astra on #290, point 1): what the engine reserves
 * for a call, and checks against the USD 10 cap before sending. It is a
 * ceiling, not an estimate: 1.5 characters a token (`terburukUsd`) is a
 * measured ratio, and token-dense text (other scripts, emoji, long digit
 * runs) can make more tokens than that.
 *
 * - Input: every UTF-8 byte sent, at one token a byte at most (a
 *   byte-level tokenizer never makes more tokens than bytes), plus
 *   `TOKEN_BINGKAI` for the framing. The cached prefix (the system text
 *   and the material) and the framing are priced as written to the
 *   one-hour cache, at twice the input price, whatever the cache's
 *   warmth; the rest at the input price.
 * - Output: every token the allowance permits. The allowance bounds the
 *   whole output, thinking included, for both clients: the analyst API
 *   counts thinking toward `max_tokens`, and the writer's provider stopped
 *   a paid call at exactly its allowance with its reasoning tokens
 *   inside it (the AC-07 order, 10,000 of 10,000, finish "length").
 *
 * PR 8 (294-N1): `terukur`, the token count of the cached prefix as the
 * provider billed it for an earlier call of this order whose model, build,
 * system text and material were byte for byte these (`tokenBahanTerukur`
 * in langkah.ts). The same bytes under the same model are the same tokens,
 * so that count replaces the prefix's bytes; everything else is as above,
 * the prefix still at the cache-write price whatever the cache's warmth.
 * A count that is missing, zero or not a whole number is not used: the
 * bytes are. The caller reserves the larger of this and the client's own
 * bound (`batasKlienUsd` in langkah.ts).
 *
 * The prices are the call table's (`MODEL_PRICES`). The analyst's row is
 * its published price; the penulis's is above its published list price
 * (`HARGA_DAFTAR_PENULIS`). The runner's own worst case (`batasTerburuk`,
 * `terburukUsd`) is unchanged: the rehearsal and its byte proofs use it.
 */
export function plafonUsd(
  p: Pick<Panggilan, "peran" | "system" | "cached" | "user" | "maxTokens">,
  terukur?: { tokenPrefiks: number } | null,
): number {
  const price = MODEL_PRICES[MODEL[p.peran]];
  if (!price) throw new Error(`Tidak ada harga untuk peran ${p.peran}.`);
  const t = terukur?.tokenPrefiks;
  const diukur = typeof t === "number" && Number.isInteger(t) && t > 0;
  const prefiks = p.cached ? (diukur ? t : bita(p.system) + bita(p.cached)) : 0;
  const biasa = (p.cached ? 0 : bita(p.system)) + bita(p.user);
  const masuk = biasa + (prefiks + TOKEN_BINGKAI) * CACHE.tulis;
  const usd = (masuk * price.inputPerM + p.maxTokens * price.outputPerM) / 1e6;
  return Math.ceil(usd * 1_000_000) / 1_000_000;
}
