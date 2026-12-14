/**
 * The gold recipe ("emas"), PR 6b-1 of its port to the engine: what the
 * engine keeps in D1 for each model call of the recipe, so that a call is
 * paid for once and never sent again behind the founder's back (Astra on
 * the porting plan, points 3 and 4; review 121, 287-N3 and 287-N8).
 *
 * Every record is a row of `clinic_records`, written once and never
 * changed, so nothing here needs a migration:
 *
 * - `e-build`: the build the order was admitted under (`pasangBuild`).
 *   Every step compares the build it runs on with it. Another build makes
 *   the order wait for Yasir, unless he approved going on under that build
 *   (`e-build-setuju`, one record per approved build).
 * - `e-bahan` `<build>`: the investigator's material, hashed once under
 *   each build before its first call.
 * - `e-coba` `<langkah>#<n>`: one attempt at a call, written BEFORE the
 *   call is sent, in the same D1 batch as its one reservation in the spend
 *   ledger (the `provider_spend` row `e:<order>:<langkah>#<n>`). It holds
 *   the full SHA-256 of the texts, what the call is sent with besides them
 *   (model, client, effort, stream, allowance, time limit, cache), the
 *   build, the worst case reserved and the attempt's number.
 * - `e-hasil` `<langkah>#<n>`: what came back, saved before anything
 *   advances: the raw answer, whether it was cut and what the provider
 *   reported (finish reason and tokens), or the error; the cost booked
 *   (what was billed, or the worst case kept); the time; a flag past 192
 *   seconds.
 * - `e-ragu` `<langkah>#<n>`: an attempt found with no outcome. The worker
 *   died after the batch, perhaps after sending, so the provider may have
 *   billed: the reservation stays at the worst case, and the call is never
 *   sent again until Yasir presses Lanjutkan.
 * - `e-isi`, `e-lampiran`, `e-cek`, `e-laporan`: the finished report's
 *   body, appendix, flags and summary, written in one batch and each
 *   naming its build (`simpanLaporan`), checked whole when read back
 *   (`bacaLaporan`).
 * - `e-tunggu` `<time>`: why the order waits for Yasir, in words, and the
 *   call it waits on, when one: a Lanjutkan after it gives that call, and
 *   no other, one more try.
 * - `e-lewati` `<langkah>@<build>` (PR 6b-3): an extra step (the sheet's
 *   correction, an editor half) whose next try did not fit under the USD
 *   10 cap, so the run goes on without it. Written once; under that build
 *   the call is never opened again, whatever happens after.
 *
 * A saved answer is keyed by its step, its prompt's fingerprint, the
 * settings fixed for the call and the build (`kunciJawaban`), so no answer
 * is ever read under another build.
 */
import { sha256Hex } from "../../orders/link-secret";
import {
  classifyOrderRefusal,
  orderCallStatement,
  orderSpentUsd,
  settleOrderCallStatements,
  usdToUnits,
  type SpendDb,
} from "../../spending/spend-ledger";
import { MAX_RECORD_CHARS, putRecord, recordStatement } from "../records";
import type { Jawaban, Panggilan, Peran } from "./panggilan";
import type { SebabGagal, SetelanPanggilan } from "./urutan";

/** The founder's hard cap for a gold recipe test order (11 December
 * 2026): every paid call of the order together, its data steps included,
 * never above USD 10. Lanjutkan retries within it. On 12 December 2026 he
 * decided that there is no way to raise it at all: nothing here does, and
 * nothing is to be built that does (PR 6b-3).
 *
 * Where it is enforced (review 290-N2, closed by PR 6b-2):
 *
 * - the recipe's own calls are checked against it here, before sending and
 *   in the ledger insert (`capUnits`), counting everything the order has
 *   spent;
 * - every other paid call of the order (the data steps, the name
 *   classifier) is reserved in the same ledger against the order's hold
 *   (`orderCallStatement`), and that hold is the USD 10 reserved at intake
 *   (`route.ts`). It is never raised for this recipe: Lanjutkan's raise is
 *   written only for an order whose stored recipe is `fakta`
 *   (`resumeFromQueue` in release.ts), and a gold recipe order that waits
 *   at its cap keeps waiting. */
export const BATAS_ORDER_EMAS_USD = 10;

/** The founder's retry rule: a call gets one automatic technical retry,
 * on a later cron step; then the order waits for his Lanjutkan, and each
 * Lanjutkan allows one more try. */
export const COBA_OTOMATIS = 2;

/** The record kinds of the gold recipe's calls. */
export const JENIS_EMAS = {
  build: "e-build",
  buildSetuju: "e-build-setuju",
  bahan: "e-bahan",
  coba: "e-coba",
  hasil: "e-hasil",
  ragu: "e-ragu",
  tunggu: "e-tunggu",
  /** PR 6b-3: an extra step skipped because its next try did not fit
   * under the cap (`lewatiLangkah`). */
  lewati: "e-lewati",
  /** PR 6b-2: the room left covered the run, checked once per build (the
   * record's item) right before that build's first recipe call
   * (`gerbangEmas` in langkah.ts). */
  gerbang: "e-gerbang",
  isi: "e-isi",
  lampiran: "e-lampiran",
  cek: "e-cek",
  laporan: "e-laporan",
} as const;

/** What a call is sent with besides its texts, as recorded with each
 * attempt: `setelanPanggilan`'s settings. `stream` and `effort` are null
 * when the call does not set them (the analyst client streams every call
 * and thinks at its own effort). */
export type SetelanTercatat = {
  model: string;
  klien: "analyst" | "chat";
  stream: true | null;
  effort: string | null;
  maxTokens: number;
  timeoutMs: number;
  cacheWarm: boolean;
};

export function setelanTercatat(s: SetelanPanggilan): SetelanTercatat {
  return {
    model: s.model,
    klien: s.klien,
    stream: s.stream ?? null,
    effort: s.effort ?? null,
    maxTokens: s.maxTokens,
    timeoutMs: s.timeoutMs,
    cacheWarm: s.cacheWarm,
  };
}

/** The full SHA-256 of a call's texts, each and together (the together one
 * is `sidikPanggilan`'s, whole). */
export async function sidikTeks(
  p: Pick<Panggilan, "system" | "cached" | "user">,
): Promise<{
  semua: string;
  system: string | null;
  cached: string | null;
  user: string;
}> {
  return {
    semua: await sha256Hex(
      `${p.system ?? ""}\u0000${p.cached ?? ""}\u0000${p.user}`,
    ),
    system: p.system === undefined ? null : await sha256Hex(p.system),
    cached: p.cached === undefined ? null : await sha256Hex(p.cached),
    user: await sha256Hex(p.user),
  };
}

/**
 * The key a saved answer is read back by: the step, the prompt's
 * fingerprint, the settings fixed for the call under one build (model,
 * client, effort, stream, time limit) and the build. The allowance and the
 * cache warmth depend on when the call is made: they are recorded with
 * each attempt, and do not make a finished answer another one.
 */
export async function kunciJawaban(input: {
  langkah: string;
  sidik: string;
  build: string;
  setelan: Pick<
    SetelanTercatat,
    "model" | "klien" | "effort" | "stream" | "timeoutMs"
  >;
}): Promise<string> {
  const s = input.setelan;
  return sha256Hex(
    JSON.stringify({
      langkah: input.langkah,
      sidik: input.sidik,
      build: input.build,
      model: s.model,
      klien: s.klien,
      effort: s.effort,
      stream: s.stream,
      timeoutMs: s.timeoutMs,
    }),
  );
}

/** One attempt, as written before its call is sent. */
export type BodyCoba = {
  langkah: string;
  peran: Peran;
  nomor: number;
  build: string;
  kunci: string;
  /** The full SHA-256 of the texts: together and each. */
  sidik: string;
  sidikTeks: { system: string | null; cached: string | null; user: string };
  /** Characters sent. */
  masuk: number;
  /** The call reads the investigator's material from the cache. */
  tembolok: boolean;
  setelan: SetelanTercatat;
  /** The worst case reserved for it: the ceiling of what it can bill
   * (`plafonUsd`), and since PR 8 never below the client's own bound
   * (the larger of the two, `dasarPlafon`). */
  terburukUsd: number;
  /** PR 8 (294-N1): how `terburukUsd` was made: the engine's ceiling, the
   * client's own bound, and the measured token count of the cached
   * prefix the ceiling used (null: none could be used, so the prefix was
   * counted by its bytes). Absent on an attempt from before PR 8. */
  dasarPlafon?: {
    plafonUsd: number;
    klienUsd: number;
    tokenPrefiks: number | null;
    /** The ceiling with the prefix counted by its bytes, as before PR 8
     * (equal to `plafonUsd` when no count was used): what the measured
     * count freed. */
    plafonBaitUsd: number;
  };
  /** Its row in the spend ledger; null for a synthetic order, which
   * writes none. */
  reservasi: string | null;
};

/** An answer as the provider gave it, saved whole with its finish
 * metadata, so it is judged the same way read back as fresh. */
export type JawabanTersimpan = Pick<Jawaban, "text" | "cut" | "meta">;

/** One attempt's outcome. */
export type BodyHasil = {
  langkah: string;
  nomor: number;
  build: string;
  kunci: string;
  /** Null: no answer came back (`galat` says why). */
  jawaban: JawabanTersimpan | null;
  /** Why the answer cannot be used (`sebabTolak`), "gagal" with no
   * answer; null: usable. */
  sebab: SebabGagal | null;
  galat: string | null;
  /** The call's own time limit ended it. */
  waktuHabis: boolean;
  /** Booked: what the provider billed (`dariTagihan`); 0 for a call that
   * provably never left the Worker (`belumTerkirim`); else the worst case,
   * kept, whether or not an answer came back. */
  biayaUsd: number;
  /** `biayaUsd` is what the provider billed: the reservation is settled to
   * it. Never true for a worst case kept (review 290-N6). */
  dariTagihan: boolean;
  /** The call was refused before any request left the Worker (no key, a
   * reservation the ledger did not show): its reservation is released to
   * 0. Still a failed try. */
  belumTerkirim: boolean;
  /** The provider billed more than the ceiling the attempt reserved: the
   * bill is booked whole, and the order waits (`emas_lewat_plafon`,
   * review 290b-N1). */
  lewatPlafon: boolean;
  ms: number;
  /** Past `FAKTA_TARGET_MS` (192 seconds): flagged, never failed. */
  lewatTarget: boolean;
  /** PR 8 (294-N1): the tokens of the cached prefix (the system text and
   * the material) as this call's bill reported them, read from the cache
   * and written to it; null when the bill named none (no answer came
   * back, or a client that reports none). Saved WITH the outcome, in the
   * same batch as the settled charge, so a later ceiling can use it
   * (`tokenBahanTerukur` in langkah.ts). */
  tembolok?: { baca: number | null; tulis: number | null } | null;
};

/** An attempt with its outcome, or its uncertain mark, as read back. */
export type Percobaan = {
  item: string;
  coba: BodyCoba;
  cobaAt: string;
  hasil: BodyHasil | null;
  hasilAt: string | null;
  /** Where the outcome stands in the database's insertion order (its
   * rowid): which answer was saved first (review 290b-N4). */
  hasilUrut: number | null;
  /** When it was found with no outcome; null when it was not. */
  raguAt: string | null;
};

/** Everything the gold recipe saved for one order, read in one query. */
export type CatatanEmas = {
  build: { build: string; at: string } | null;
  buildSetuju: Set<string>;
  /** The material's hash under each build (`e-bahan`, by build). */
  bahan: Map<string, { sha256: string; chars: number }>;
  /** Every attempt of every build, by step, in number order. */
  percobaan: Map<string, Percobaan[]>;
  /** The finished report's status (`e-laporan`); null: not assembled. */
  laporan: { status: string } | null;
  /** Every time the order was made to wait (`e-tunggu`), oldest first,
   * with the call it waited on, when one. */
  tunggu: Array<{ at: string; code: string; langkah: string | null }>;
  /** The extra steps skipped for the cap (`e-lewati`), by `itemLewati`. */
  lewati: Map<string, BodyLewati>;
};

/** An extra step skipped because its next try did not fit under the cap
 * (the founder's decision of 12 December 2026). */
export type BodyLewati = {
  langkah: string;
  build: string;
  /** The try that was not made (1: the step never ran). */
  nomor: number;
  /** The ceiling that try would have reserved. */
  terburukUsd: number;
  /** What the order's calls held then. */
  terpakaiUsd: number;
  batasUsd: number;
};

/** The item of a skipped step under a build. */
export const itemLewati = (langkah: string, build: string) =>
  `${langkah}@${build}`;

/** An extra step is skipped for the cap: written once (a second write for
 * the same step and build changes nothing), and read by every later step,
 * so the call is never opened again under that build. The charges of the
 * tries already made stay in the ledger as they are. */
export async function lewatiLangkah(
  db: SpendDb,
  input: { orderId: string; lewati: BodyLewati; now: Date },
): Promise<void> {
  await putRecord(db, {
    orderId: input.orderId,
    kind: JENIS_EMAS.lewati,
    item: itemLewati(input.lewati.langkah, input.lewati.build),
    body: input.lewati,
    now: input.now,
  });
}

export async function bacaCatatanEmas(
  db: SpendDb,
  orderId: string,
): Promise<CatatanEmas> {
  const kinds = [
    JENIS_EMAS.build,
    JENIS_EMAS.buildSetuju,
    JENIS_EMAS.bahan,
    JENIS_EMAS.coba,
    JENIS_EMAS.hasil,
    JENIS_EMAS.ragu,
    JENIS_EMAS.laporan,
    JENIS_EMAS.tunggu,
    JENIS_EMAS.lewati,
  ];
  const { results } = await db
    .prepare(
      `SELECT kind, item, body, created_at, rowid AS urut FROM clinic_records
       WHERE order_id = ?1 AND kind IN (${kinds.map((_, i) => `?${i + 2}`).join(", ")})`,
    )
    .bind(orderId, ...kinds)
    .all<{
      kind: string;
      item: string;
      body: string;
      created_at: string;
      urut: number;
    }>();
  const c: CatatanEmas = {
    build: null,
    buildSetuju: new Set(),
    bahan: new Map(),
    percobaan: new Map(),
    laporan: null,
    tunggu: [],
    lewati: new Map(),
  };
  const hasil = new Map<
    string,
    { body: BodyHasil; at: string; urut: number }
  >();
  const ragu = new Map<string, string>();
  const coba: Array<{ item: string; body: BodyCoba; at: string }> = [];
  for (const r of results) {
    if (r.kind === JENIS_EMAS.build)
      c.build = { build: JSON.parse(r.body).build, at: r.created_at };
    else if (r.kind === JENIS_EMAS.buildSetuju) c.buildSetuju.add(r.item);
    else if (r.kind === JENIS_EMAS.bahan)
      c.bahan.set(r.item, JSON.parse(r.body));
    else if (r.kind === JENIS_EMAS.laporan)
      c.laporan = { status: JSON.parse(r.body).status };
    else if (r.kind === JENIS_EMAS.coba)
      coba.push({ item: r.item, body: JSON.parse(r.body), at: r.created_at });
    else if (r.kind === JENIS_EMAS.hasil)
      hasil.set(r.item, {
        body: JSON.parse(r.body),
        at: r.created_at,
        urut: Number(r.urut),
      });
    else if (r.kind === JENIS_EMAS.ragu) ragu.set(r.item, r.created_at);
    else if (r.kind === JENIS_EMAS.lewati)
      c.lewati.set(r.item, JSON.parse(r.body) as BodyLewati);
    else if (r.kind === JENIS_EMAS.tunggu) {
      const b = JSON.parse(r.body) as { code: string; langkah?: string };
      c.tunggu.push({ at: r.item, code: b.code, langkah: b.langkah ?? null });
    }
  }
  c.tunggu.sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : 0));
  for (const a of coba.sort((x, y) => x.body.nomor - y.body.nomor)) {
    const list = c.percobaan.get(a.body.langkah) ?? [];
    list.push({
      item: a.item,
      coba: a.body,
      cobaAt: a.at,
      hasil: hasil.get(a.item)?.body ?? null,
      hasilAt: hasil.get(a.item)?.at ?? null,
      hasilUrut: hasil.get(a.item)?.urut ?? null,
      raguAt: ragu.get(a.item) ?? null,
    });
    c.percobaan.set(a.body.langkah, list);
  }
  return c;
}

/** The item of attempt `nomor` of a step. */
export const itemCoba = (langkah: string, nomor: number) =>
  `${langkah}#${nomor}`;

/** The spend ledger row of one attempt: named after it, so it is reserved
 * for once. */
export const idReservasi = (orderId: string, item: string) =>
  `e:${orderId}:${item}`;

/** The build the order was admitted under: written once, before any call
 * (at admission; the first step writes it when admission did not). */
export async function pasangBuild(
  db: SpendDb,
  input: { orderId: string; build: string; now: Date },
): Promise<void> {
  await putRecord(db, {
    orderId: input.orderId,
    kind: JENIS_EMAS.build,
    body: { build: input.build },
    now: input.now,
  });
}

/** Yasir approved going on under another build (his explicit choice).
 * Saved answers stay with the build that made them: under the new build
 * every call is made again. This is the plain record. The review card's
 * button writes it through `approveBuildFromQueue` (release.ts, PR 6b-2),
 * which binds the approval to the waiting order and the build he was
 * shown, so a stale or repeated click approves nothing. */
export async function setujuiBuild(
  db: SpendDb,
  input: { orderId: string; build: string; now: Date },
): Promise<void> {
  await putRecord(db, {
    orderId: input.orderId,
    kind: JENIS_EMAS.buildSetuju,
    item: input.build,
    body: { build: input.build },
    now: input.now,
  });
}

/** The cost booked for a call that came back: what the provider reported,
 * or the call's worst case when that is not a finite number of at least
 * zero (a NaN in the book would switch the cap off). Taken whole from the
 * runner (`resep-emas.ts` at 31c9d99). */
export function biayaDicatat(costUsd: unknown, terburukUsd: number): number {
  return typeof costUsd === "number" && Number.isFinite(costUsd) && costUsd >= 0
    ? costUsd
    : terburukUsd;
}

/**
 * Astra on #290 (third look), point 6: D1 limits a row in bytes (2,000,000),
 * not in string units, so the engine measures a body's serialized UTF-8
 * bytes against `MAX_RECORD_CHARS` taken as bytes. That keeps well below
 * D1's limit for any text, and never above what the shared `putRecord`
 * keeps uncut: a text's UTF-8 bytes are never fewer than its string units.
 */
export const BATAS_BAIT_BARIS = MAX_RECORD_CHARS;

const utf8 = new TextEncoder();

/** The bytes a body takes in its row, serialized as it is saved. */
export function baitBaris(body: unknown): number {
  return utf8.encode(JSON.stringify(body)).length;
}

/** A body too long for one D1 row is refused, never saved cut
 * (`putRecord` would put a stand-in that holds only its start). Measured
 * in UTF-8 bytes (`BATAS_BAIT_BARIS`). */
export function muatSatuBaris(body: unknown): boolean {
  return baitBaris(body) <= BATAS_BAIT_BARIS;
}

export type TulisPercobaan =
  | { ok: true }
  /** The ledger refused it: `uang` when the money would pass the order's
   * hold or the gold recipe's cap, `pesanan` when the order may not make
   * the call at all (not reporting, waiting, past its deadline). */
  | { ok: false; sebab: "uang" | "pesanan"; terpakaiUsd: number };

/**
 * One attempt and its one reservation, as one D1 batch, before the call is
 * sent: both are written, or neither. A live order reserves the worst case
 * against its hold and the gold recipe's cap (`orderCallStatement`); the
 * attempt is written only when that row was. A synthetic order writes the
 * attempt alone. An attempt or a reservation already on record for it
 * throws, and nothing more is written.
 */
export async function tulisPercobaan(
  db: SpendDb,
  input: {
    orderId: string;
    live: boolean;
    provider: string;
    coba: BodyCoba;
    now: Date;
  },
): Promise<TulisPercobaan> {
  const item = itemCoba(input.coba.langkah, input.coba.nomor);
  const at = input.now.toISOString();
  const coba = (guard: string, values: unknown[]) =>
    db
      .prepare(
        `INSERT INTO clinic_records
           (order_id, kind, item, body, cost_usd, ms, created_at)
         SELECT ?1, ?2, ?3, ?4, 0, 0, ?5 ${guard}`,
      )
      .bind(
        input.orderId,
        JENIS_EMAS.coba,
        item,
        JSON.stringify(input.coba),
        at,
        ...values,
      );
  if (!input.live) {
    const [r] = await db.batch([coba("", [])]);
    if (r?.meta?.changes !== 1)
      throw new Error(`Percobaan ${item} tidak tertulis.`);
    return { ok: true };
  }
  const id = idReservasi(input.orderId, item);
  const units = usdToUnits(input.coba.terburukUsd);
  const [reservasi, percobaan] = await db.batch([
    orderCallStatement(db, {
      id,
      orderId: input.orderId,
      provider: input.provider,
      stage: "report",
      states: ["reporting"],
      units,
      at: input.now,
      capUnits: usdToUnits(BATAS_ORDER_EMAS_USD),
    }),
    coba(
      `WHERE EXISTS (SELECT 1 FROM provider_spend
                     WHERE id = ?6 AND kind = 'order_call' AND created_at = ?5)`,
      [id],
    ),
  ]);
  if (reservasi?.meta?.changes === 1 && percobaan?.meta?.changes === 1)
    return { ok: true };
  if (reservasi?.meta?.changes !== 0)
    throw new Error(`Percobaan ${item} dan cadangannya tidak tertulis utuh.`);
  // An attempt is numbered after those on record, under the order's
  // lease: one already reserved for is a fault, never a second booking.
  if (
    await db
      .prepare(`SELECT 1 AS ada FROM provider_spend WHERE id = ?1`)
      .bind(id)
      .first()
  )
    throw new Error(`Percobaan ${item} sudah punya cadangan.`);
  const kode = await classifyOrderRefusal(
    db,
    input.orderId,
    ["reporting"],
    input.now,
  );
  if (kode === "unavailable")
    throw new Error("Buku pengeluaran tidak bisa dibaca.");
  return {
    ok: false,
    sebab: kode === "order_limit" ? "uang" : "pesanan",
    terpakaiUsd: await orderSpentUsd(db, input.orderId),
  };
}

/**
 * What came back, saved before anything advances, and for a live order
 * its reservation settled when the cost is known: to what the provider
 * billed (`dariTagihan`), or to 0 for a call that provably never left the
 * Worker (`belumTerkirim`). Both in ONE D1 batch (fix round, Astra on #290
 * point 3), so a saved answer never stands beside a charge still at its
 * worst case, nor a settled charge without its answer. If the batch fails,
 * neither is written: the attempt has no outcome, and the next step waits
 * for Yasir with the whole reservation kept. Any other outcome (an error
 * after sending, an answer with no bill) keeps the worst case.
 */
export async function simpanHasil(
  db: SpendDb,
  input: {
    orderId: string;
    live: boolean;
    hasil: BodyHasil;
    now: Date;
  },
): Promise<void> {
  const item = itemCoba(input.hasil.langkah, input.hasil.nomor);
  const settle =
    input.hasil.dariTagihan || input.hasil.belumTerkirim
      ? input.hasil.biayaUsd
      : null;
  await db.batch([
    recordStatement(db, {
      orderId: input.orderId,
      kind: JENIS_EMAS.hasil,
      item,
      body: input.hasil,
      costUsd: input.hasil.biayaUsd,
      ms: input.hasil.ms,
      now: input.now,
    }),
    ...(input.live && settle !== null
      ? settleOrderCallStatements(db, {
          id: idReservasi(input.orderId, item),
          orderId: input.orderId,
          actualUsd: settle,
          now: input.now,
        })
      : []),
  ]);
}

/** An attempt found with no outcome: marked once. Its reservation is left
 * as it is, at the worst case. */
export async function tandaiRagu(
  db: SpendDb,
  input: { orderId: string; p: Percobaan; now: Date },
): Promise<void> {
  await putRecord(db, {
    orderId: input.orderId,
    kind: JENIS_EMAS.ragu,
    item: input.p.item,
    body: {
      langkah: input.p.coba.langkah,
      nomor: input.p.coba.nomor,
      terburukUsd: input.p.coba.terburukUsd,
      catatan:
        "percobaan tanpa hasil: proses berhenti sesudah percobaan dicatat, mungkin sesudah terkirim; biaya dianggap batas terburuk",
    },
    costUsd: input.p.coba.terburukUsd,
    now: input.now,
  });
}

/** The four records of a finished report, as saved. */
export type LaporanTersimpan = {
  isi: { build: string; judul: string; teks: string };
  lampiran: { build: string; teks: string };
  cek: { build: string; dipotong: boolean; cek: unknown };
  laporan: {
    build: string;
    isiSha: string;
    lampiranSha: string;
    status: string;
    alasan: string[];
  } & Record<string, unknown>;
};

const JENIS_LAPORAN = [
  JENIS_EMAS.isi,
  JENIS_EMAS.lampiran,
  JENIS_EMAS.cek,
  JENIS_EMAS.laporan,
] as const;

/**
 * The finished report's four records, in ONE D1 batch (fix round, Astra
 * on #290 point 4): the body, the appendix, the fact checker's flags and
 * last the summary, each naming the build that assembled it. Plain inserts:
 * one already on record makes the whole batch throw, and nothing is
 * written, so two builds can never mix their records. Every body must fit
 * one row in UTF-8 bytes (`muatSatuBaris`): the caller checks first, and
 * never saves one cut.
 */
export async function simpanLaporan(
  db: SpendDb,
  input: { orderId: string; laporan: LaporanTersimpan; now: Date },
): Promise<void> {
  const at = input.now.toISOString();
  const bodies: Record<(typeof JENIS_LAPORAN)[number], unknown> = {
    [JENIS_EMAS.isi]: input.laporan.isi,
    [JENIS_EMAS.lampiran]: input.laporan.lampiran,
    [JENIS_EMAS.cek]: input.laporan.cek,
    [JENIS_EMAS.laporan]: input.laporan.laporan,
  };
  await db.batch(
    JENIS_LAPORAN.map((kind) => {
      const body = JSON.stringify(bodies[kind]);
      if (utf8.encode(body).length > BATAS_BAIT_BARIS)
        throw new Error(`${kind} terlalu panjang untuk satu baris D1.`);
      return db
        .prepare(
          `INSERT INTO clinic_records
             (order_id, kind, item, body, cost_usd, ms, created_at)
           VALUES (?1, ?2, '', ?3, 0, 0, ?4)`,
        )
        .bind(input.orderId, kind, body, at);
    }),
  );
}

/** Any of the four report records already on record (a report assembled,
 * or the remains of an assembly saved before the four were one batch). */
export async function adaCatatanLaporan(
  db: SpendDb,
  orderId: string,
): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT kind FROM clinic_records
       WHERE order_id = ?1 AND item = '' AND kind IN (?2, ?3, ?4, ?5)
       ORDER BY kind`,
    )
    .bind(orderId, ...JENIS_LAPORAN)
    .all<{ kind: string }>();
  return results.map((r) => r.kind);
}

/**
 * The finished report as saved, checked whole wherever it is read back:
 * all four records, one build in every one, and the summary's hashes
 * those of the body and the appendix saved beside it. Otherwise why not,
 * in words.
 */
export async function bacaLaporan(
  db: SpendDb,
  orderId: string,
): Promise<
  { ok: true; laporan: LaporanTersimpan } | { ok: false; alasan: string }
> {
  const { results } = await db
    .prepare(
      `SELECT kind, body FROM clinic_records
       WHERE order_id = ?1 AND item = '' AND kind IN (?2, ?3, ?4, ?5)`,
    )
    .bind(orderId, ...JENIS_LAPORAN)
    .all<{ kind: string; body: string }>();
  const by = new Map(results.map((r) => [r.kind, r.body]));
  const hilang = JENIS_LAPORAN.filter((k) => !by.has(k));
  if (hilang.length)
    return {
      ok: false,
      alasan: `catatan laporan tidak lengkap: ${hilang.join(", ")} tidak ada`,
    };
  const l: LaporanTersimpan = {
    isi: JSON.parse(by.get(JENIS_EMAS.isi)!),
    lampiran: JSON.parse(by.get(JENIS_EMAS.lampiran)!),
    cek: JSON.parse(by.get(JENIS_EMAS.cek)!),
    laporan: JSON.parse(by.get(JENIS_EMAS.laporan)!),
  };
  const builds = new Set([
    l.isi.build,
    l.lampiran.build,
    l.cek.build,
    l.laporan.build,
  ]);
  if (builds.size !== 1 || builds.has(undefined as unknown as string))
    return {
      ok: false,
      alasan: `catatan laporan dari versi mesin yang berbeda: ${[...builds].join(", ")}`,
    };
  if ((await sha256Hex(l.isi.teks)) !== l.laporan.isiSha)
    return { ok: false, alasan: "isi laporan tidak cocok dengan isiSha" };
  if ((await sha256Hex(l.lampiran.teks)) !== l.laporan.lampiranSha)
    return { ok: false, alasan: "lampiran tidak cocok dengan lampiranSha" };
  return { ok: true, laporan: l };
}

/**
 * The fact checker's flags as saved. They never hold a report, so flags
 * too long for one row are saved cut and marked so: their counts, the
 * summary, and as many flags as fit.
 */
export function cekUntukSimpan(
  build: string,
  cek: {
    tanda: unknown[];
    takTercek: unknown[];
    ketiadaanTakTercek: unknown[];
    ringkas: unknown;
  },
): LaporanTersimpan["cek"] {
  const utuh = { build, dipotong: false, cek };
  if (muatSatuBaris(utuh)) return utuh;
  const potong = (n: number) => ({
    build,
    dipotong: true,
    cek: {
      jumlah: {
        tanda: cek.tanda.length,
        takTercek: cek.takTercek.length,
        ketiadaanTakTercek: cek.ketiadaanTakTercek.length,
      },
      ringkas: cek.ringkas,
      tanda: cek.tanda.slice(0, n),
    },
  });
  let n = cek.tanda.length;
  while (n > 0 && !muatSatuBaris(potong(n))) n = Math.floor(n / 2);
  return potong(n);
}
