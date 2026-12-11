/**
 * The gold recipe ("emas"), PR 6a-1 of its port to the engine: one model
 * call of the recipe and its three roles, as the local runner has them
 * (`scripts/clinic-replay/resep-emas.ts` at 31c9d99). The investigator
 * (penyelidik) and the editor (penyunting) are the analyst model; the
 * writer (penulis) is the recipe's writer model (`providers.ts`).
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
