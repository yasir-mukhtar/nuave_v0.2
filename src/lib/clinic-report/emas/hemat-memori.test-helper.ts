/**
 * Test-only (gold recipe port, PR 9): a synthetic order whose crawled site
 * is large, as NV-ZQB3UF's was (100 pages, 22.5 million characters), and
 * the one thing `hemat-memori.test.ts` runs in a child process with a
 * small V8 heap: the gold recipe's case built from the frozen records in
 * D1 (`kasusDariBeku`). No real clinic, no model, nothing paid.
 */
import { openFileD1 } from "../../spending/sqlite-d1.test-helper";
import type { SpendDb } from "../../spending/spend-ledger";
import type { BarisKasus, JenisKasus } from "./kasus";
import { kasusDariBeku } from "./kasus";
import {
  INTAKE_SINTETIS,
  MULAI_SINTETIS,
  ORDER_SINTETIS,
} from "./kasus-sintetis.test-helper";

/** One crawled page of `chars` characters of HTML. Its text has a dash
 * (U+2014), so V8 holds it at two bytes a character, as most of
 * NV-ZQB3UF's pages were held. */
export function halamanBesar(i: number, chars: number): BarisKasus {
  const potong = `<div class="isi">Perawatan gigi — behel, implan dan veneer di klinik kami.</div><img src="/f/${i}.jpg" alt="Foto ruang perawatan ${i}">`;
  const plain = potong.repeat(Math.ceil(chars / potong.length)).slice(0, chars);
  return {
    item: `besar-${String(i).padStart(3, "0")}`,
    body: JSON.stringify({
      url: `https://melatidental.test/halaman-${i}`,
      plain,
      rendered: `Halaman ${i} — perawatan gigi, behel, implan.`,
    }),
    created_at: `2026-12-01T01:02:${String(i % 60).padStart(2, "0")}.000Z`,
  };
}

/** `ubah` for `simpanBeku`/`dunia`: the synthetic site plus `n` large
 * pages. */
export const situsBesar =
  (n: number, chars: number) =>
  (jenis: JenisKasus, rows: BarisKasus[]): BarisKasus[] =>
    jenis === "page"
      ? [
          ...rows,
          ...Array.from({ length: n }, (_, i) => halamanBesar(i, chars)),
        ]
      : rows;

/** The child process: builds the case from the D1 file and says how many
 * documents its search index holds. */
export async function bangunKasusAnak(path: string): Promise<string> {
  const d1 = openFileD1(path, { migrate: false });
  try {
    const db: SpendDb = d1.db;
    const k = await kasusDariBeku(db, {
      orderId: ORDER_SINTETIS,
      intake: INTAKE_SINTETIS,
      startedAt: MULAI_SINTETIS,
    });
    return `KASUS ${k.index.docs.filter((d) => d.kind === "situs").length}`;
  } finally {
    d1.close();
  }
}
