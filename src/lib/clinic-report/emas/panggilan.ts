/**
 * The gold recipe ("emas"), PR 6a-1 of its port to the engine: one model
 * call of the recipe and its three roles, as the local runner has them
 * (`scripts/clinic-replay/resep-emas.ts` at 31c9d99). The investigator
 * (penyelidik) and the editor (penyunting) are the analyst model; the
 * writer (penulis) is the recipe's writer model (`providers.ts`).
 *
 * PR 6a-2 adds what is set per call besides its texts, so the engine (PR
 * 6b) can record it with each attempt (review 121, 287-N3): the model and
 * how each role is called (`MODEL_PERAN`, `CARA_PERAN`, the writer's
 * effort `UPAYA_PENULIS`), and how an answer ended (`akhirJawaban`). The
 * allowance and the time limit of a call are `setelanPanggilan`'s
 * (`urutan.ts`).
 */
import { ANALYST_MODEL, RECIPE_WRITER_MODEL } from "../providers";

export type Peran = "penyelidik" | "penulis" | "penyunting";

/** The model of each role, as the price table (`MODEL_PRICES`) keys it. */
export const MODEL_PERAN: Readonly<Record<Peran, string>> = {
  penyelidik: ANALYST_MODEL,
  penulis: RECIPE_WRITER_MODEL,
  penyunting: ANALYST_MODEL,
};

/** One model call of the recipe. */
export type Panggilan = {
  langkah: string;
  peran: Peran;
  system?: string;
  /** The investigator's material, kept in the provider's one-hour cache. */
  cached?: string;
  /** The cache was written by an earlier call of this run less than 50
   * minutes ago, so this call reads it at the cache price. */
  cacheWarm?: boolean;
  user: string;
  maxTokens: number;
  timeoutMs: number;
};

/** The writer's reasoning effort (the runner's `UPAYA_PENULIS`). Two
 * smoke tests on 8 December at "medium" spent the whole allowance
 * thinking and wrote nothing; "low" bounds the thinking so the answer fits
 * the 240-second call. */
export const UPAYA_PENULIS = "low" as const;

/**
 * How each role is called, as the runner's `modelNyata` calls the clients
 * (`providers.ts`): the investigator and the editor through the analyst
 * client, which always streams and thinks at its own default effort (the
 * runner passes neither), the material in the one-hour cache; the writer
 * through the chat client, streamed, at `UPAYA_PENULIS`. Every call has
 * the stage "report" and the purpose `resep-<langkah>`.
 */
export const CARA_PERAN: Readonly<
  Record<
    Peran,
    {
      klien: "analyst" | "chat";
      stream?: true;
      effort?: typeof UPAYA_PENULIS;
    }
  >
> = {
  penyelidik: { klien: "analyst" },
  penulis: { klien: "chat", stream: true, effort: UPAYA_PENULIS },
  penyunting: { klien: "analyst" },
};

/** A model answer, as the runner keeps it. */
export type Jawaban = {
  text: string;
  costUsd: number;
  cut?: boolean;
  ms?: number;
  /** What the provider reported: token counts (output includes thinking)
   * and why the answer stopped. Saved with the answer. */
  meta?: Record<string, unknown>;
};

/** How a finished answer ends. Anything else (no finish reason at all:
 * the stream was closed mid-answer) is not a finished answer. */
const AKHIR_WAJAR = /^(?:end_turn|stop|stop_sequence)$/;

/**
 * How an answer ended: `selesai` (a finish reason that means finished),
 * `terpotong` (the output allowance), `menolak` (a refusal), or `putus`:
 * the provider reported no proper end, for instance a stream closed
 * mid-answer with no finish reason. Only `selesai` is ever used or saved
 * as finished. An answer that carries no provider report at all (a fake
 * model in tests) is taken as finished. Taken whole from the runner
 * (`resep-emas.ts` at 31c9d99).
 */
export function akhirJawaban(
  answer: Pick<Jawaban, "cut" | "meta">,
): "selesai" | "terpotong" | "menolak" | "putus" {
  if (answer.cut) return "terpotong";
  if (answer.meta?.stop === "refusal") return "menolak";
  if (
    answer.meta !== undefined &&
    "stop" in answer.meta &&
    !AKHIR_WAJAR.test(String(answer.meta.stop ?? ""))
  )
    return "putus";
  return "selesai";
}
