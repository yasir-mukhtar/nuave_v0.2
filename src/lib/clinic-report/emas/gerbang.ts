/**
 * The gold recipe ("emas"), PR 6b-3 of its port to the engine: what a full
 * run of the recipe needs of the order's USD 10, estimated from the order's
 * OWN material before the first paid recipe call (review 292-N2; the
 * founder's decision of 12 December 2026: the cap stays USD 10, nothing
 * raises it, and nothing may cost more).
 *
 * How it is reckoned, stage by stage:
 *
 * - the run is walked once in rehearsal (`urutanEmas` with `kering`): the
 *   investigator's calls carry this order's real material, byte for byte,
 *   and every answer not yet known is a stand-in of the expected size, so
 *   each call's texts have the size they are expected to have. Nothing is
 *   sent;
 * - each call's ceiling is the real one the engine reserves for it
 *   (`plafonUsd`, with the allowance the call is sent with);
 * - each call's expected bill: for the investigator and the editor, the
 *   estimate at the measured characters a token (`perkiraanUsd`, with the
 *   expected output, the cache written by the first call that carries the
 *   material and read by the later ones). For the writer, its ceiling: its
 *   provider sends no bill for a streamed answer, so the ledger keeps the
 *   ceiling. No margin is put on top: on the paid run of 8 December
 *   (Nirmala; peak USD 6.2965, largest bill USD 1.2390) this reckoning
 *   gives a peak of USD 6.44 and a retry of USD 1.35. IN SUM, the bills
 *   it expects before every investigator and editor call are not below
 *   what that run billed (`emas-gerbang.spec.ts` checks it on the
 *   export). Step by step it is not so: three investigator calls billed
 *   more than expected (the comparison by USD 0.11), and the sum holds
 *   because the first call is expected USD 0.11 dearer than it was. The
 *   thinnest point is before `cerita`, USD 0.02;
 * - the room a normal run needs is its peak: at each call, the expected
 *   bills of the calls before it plus that call's ceiling;
 * - plus one retry: the largest expected bill of one call (a failed try
 *   whose bill is known is booked at that bill, and its retry is the call
 *   the normal run already counts).
 *
 * Nothing here multiplies a budget by a ratio: a call's fixed parts (its
 * output allowance, the framing, the prompts) stay what they are, and only
 * what grows with the material grows.
 *
 * It is an ESTIMATE, and it is labelled so wherever it is shown. The spend
 * ledger stays the hard stop: every call is still reserved at its ceiling
 * against USD 10 before it is sent. What the estimate does not cover is
 * said in call-table.ts (`EMAS_GATE_ROWS`): a try that fails with no bill
 * keeps its whole ceiling.
 */
import { emasRunNeedUsd } from "../call-table";
import { FrozenCaseError, type FrozenCase } from "../fakta-case";
import { parseClinicIntake } from "../intake";
import { getRecord } from "../records";
import { orderRoomUsd, type SpendDb } from "../../spending/spend-ledger";
import { perkiraanUsd, plafonUsd } from "./biaya";
import {
  BuktiTerpotongError,
  kasusDariBeku,
  TanpaBentukNamaError,
  type KasusEmas,
} from "./kasus";
import { AturanHitungError, TanpaLampiranError } from "./rakit";
import { setelanPanggilan, urutanEmas, type LangkahPanggilan } from "./urutan";

/** One call of the estimated run. */
export type TahapPerkiraan = {
  langkah: string;
  peran: string;
  /** The real ceiling the engine would reserve for it. */
  plafonUsd: number;
  /** Its expected bill (for the writer: its ceiling, which stays held). */
  tagihanUsd: number;
  /** What is held when it is sent: the expected bills before it plus its
   * ceiling. */
  puncakUsd: number;
};

/** The estimate of one full run. */
export type PerkiraanJalan = {
  tahap: TahapPerkiraan[];
  /** The peak of a normal run, and the call it is reached at. */
  puncakUsd: number;
  puncakDi: string;
  /** One retry: the largest expected bill, and its call. */
  ulangUsd: number;
  ulangDi: string;
  /** What the order must have left before the first call: the peak plus
   * the retry. */
  needUsd: number;
  /** UTF-8 bytes of the investigator's material. */
  bahanBait: number;
};

const bulat = (usd: number) => Math.round(usd * 1_000_000) / 1_000_000;
const utf8 = new TextEncoder();

/**
 * The estimate from a list of calls in the order they are made. A call
 * that carries the material reads it from the cache once an earlier call
 * wrote it, as in a normal run.
 */
export function perkiraanDariPanggilan(
  panggilan: ReadonlyArray<
    Pick<LangkahPanggilan, "panggilan" | "jenis" | "harap">
  >,
): PerkiraanJalan {
  let hangat = false;
  let terpakai = 0;
  const tahap: TahapPerkiraan[] = [];
  for (const l of panggilan) {
    const call = setelanPanggilan(l, hangat);
    if (l.panggilan.cached) hangat = true;
    const plafon = plafonUsd(call);
    const tagihan =
      l.panggilan.peran === "penulis"
        ? plafon
        : Math.min(plafon, bulat(perkiraanUsd(call, l.harap)));
    tahap.push({
      langkah: l.panggilan.langkah,
      peran: l.panggilan.peran,
      plafonUsd: plafon,
      tagihanUsd: tagihan,
      puncakUsd: bulat(terpakai + plafon),
    });
    terpakai += tagihan;
  }
  const puncak = tahap.reduce((a, t) => (t.puncakUsd > a.puncakUsd ? t : a));
  const ulang = tahap.reduce((a, t) => (t.tagihanUsd > a.tagihanUsd ? t : a));
  return {
    tahap,
    puncakUsd: puncak.puncakUsd,
    puncakDi: puncak.langkah,
    ulangUsd: ulang.tagihanUsd,
    ulangDi: ulang.langkah,
    needUsd: bulat(puncak.puncakUsd + ulang.tagihanUsd),
    bahanBait: utf8.encode(panggilan[0]?.panggilan.cached ?? "").length,
  };
}

/** The calls of a full run in rehearsal: this order's material, and a
 * stand-in of the expected size for every answer. The sheet's correction
 * is always counted, and the editor reads both halves. Throws what the
 * case or the assembly would refuse (`urutanEmas`). */
export function panggilanGladi(kasus: KasusEmas): LangkahPanggilan[] {
  const h = urutanEmas({ kasus, kering: true, jawab: (l) => l.pengganti });
  if (h.menunggu || h.berhenti || !h.suntingan)
    throw new Error("Gladi perkiraan biaya tidak sampai penyunting.");
  return h.panggilan;
}

/** The estimate of a full run on this case's own material. */
export function perkiraanJalan(kasus: KasusEmas): PerkiraanJalan {
  return perkiraanDariPanggilan(panggilanGladi(kasus));
}

/** What a full new run needs, for an order by its id, and what the order
 * has left. */
export type PerluJalan = {
  needUsd: number;
  /** Null: the order has no hold (a synthetic order). */
  roomUsd: number | null;
  /** The need is the estimate from the order's own material. False: the
   * material cannot be read yet (the case is not frozen, or the case is
   * refused by name), so the need is the fixed number of the gate at the
   * freeze (`emasRunNeedUsd`). Any other error throws. */
  dariBahan: boolean;
  /** Null: the order has no hold, so nothing is refused. */
  cukup: boolean | null;
  perkiraan: PerkiraanJalan | null;
};

/**
 * What a full new run of the recipe needs for this order, and what it has
 * left (its hold less everything its calls hold). Used where every paid
 * step would be made again: before the founder approves a new build
 * (292b-N1). Read only.
 */
export async function perluJalanBaru(
  db: SpendDb,
  orderId: string,
): Promise<PerluJalan> {
  const row = await db
    .prepare(`SELECT intake_json, started_at FROM orders WHERE id = ?1`)
    .bind(orderId)
    .first<{ intake_json: string | null; started_at: string | null }>();
  const intake = row ? parseClinicIntake(row.intake_json) : null;
  let perkiraan: PerkiraanJalan | null = null;
  // The fixed number stands in only where there is no material to read
  // yet: the case is not frozen (the order is still in its data steps), or
  // the case or the assembly refuses it by name (no name forms, a changed
  // or cut record, another counting rule, no appendix); the step says why
  // such a case cannot run. Review 294-N4: nothing else falls back. A
  // database or read error throws, so the gate is asked again at the next
  // run and an approval gets an error, never a yes on the fixed number.
  if (
    intake &&
    row?.started_at &&
    (await getRecord<FrozenCase>(db, orderId, "case-frozen"))
  ) {
    try {
      perkiraan = perkiraanJalan(
        await kasusDariBeku(db, {
          orderId,
          intake,
          startedAt: row.started_at,
        }),
      );
    } catch (error) {
      if (!(
        error instanceof FrozenCaseError ||
        error instanceof BuktiTerpotongError ||
        error instanceof TanpaBentukNamaError ||
        error instanceof AturanHitungError ||
        error instanceof TanpaLampiranError
      ))
        throw error;
    }
  }
  const needUsd = perkiraan ? perkiraan.needUsd : emasRunNeedUsd();
  const roomUsd = await orderRoomUsd(db, orderId);
  return {
    needUsd,
    roomUsd,
    dariBahan: !!perkiraan,
    cukup: roomUsd === null ? null : roomUsd >= needUsd,
    perkiraan,
  };
}
