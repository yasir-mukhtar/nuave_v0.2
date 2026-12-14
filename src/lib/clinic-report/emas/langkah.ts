/**
 * The gold recipe ("emas"), PR 6b-1 of its port to the engine: one step of
 * the recipe's report half, as the runner calls it once per cron tick
 * (since PR 6b-2: `orders/runner.ts`, for an order whose stored recipe is
 * "emas" and whose state is reporting). Each step does exactly one of:
 *
 * - one code-only piece: pin the build and hash the investigator's
 *   material before the first call (`e-bahan`), or assemble the finished
 *   report (body and appendix as two records, READY and the fact
 *   checker's flags, which never hold);
 * - one model call: the next call of the sequence (`urutanEmas`, fed with
 *   the answers saved so far), made with the settings it is recorded with
 *   (`setelanPanggilan`: the role's model and client, the writer's effort
 *   "low" and stream, the allowance that fits 240 seconds, `jatahKeluar`,
 *   never `faktaMaxTokens`), its attempt and its one reservation written
 *   first (`percobaan.ts`), its answer saved before the step returns;
 * - or nothing but saying why the order waits for Yasir.
 *
 * What makes the order wait for Yasir ("menunggu Yasir"; the result
 * `failed`, which the runner turns into the queue for a release-queue
 * recipe, never a failure):
 *
 * - no build id (`emas_tanpa_build`), or a build other than the one pinned
 *   at admission and not approved by him (`emas_build_beda`);
 * - an attempt with no outcome (`emas_tak_pasti`): never sent again on its
 *   own; after his Lanjutkan it counts as a failed try, at its worst case;
 * - the case's own refusals: a record saved cut (`emas_bukti_terpotong`),
 *   a changed frozen case (`case_changed`), no name forms
 *   (`emas_tanpa_bentuk_nama`), a fact book under another counting rule
 *   (`emas_aturan_hitung`), an assembly with no appendix
 *   (`emas_tanpa_lampiran`), no freeze or start time (`emas_kasus`);
 * - a saved attempt made for other texts or settings than the call now
 *   due (`emas_sidik_beda`), or material that is not what was hashed
 *   before this build's first call (`emas_bahan_beda`): neither can
 *   happen under one build, and both are checked;
 * - a required call out of tries (`emas_gagal_teknis`): a known technical
 *   failure (an error or timeout, a cut, a refusal, a stream that never
 *   finished, an unreadable answer) gets one automatic retry on a later
 *   step, then waits; each Lanjutkan allows one more try. A correction or
 *   editor call out of tries does not stop the run: its warning goes with
 *   the report, as the runner's did;
 * - the USD 10 cap, checked before anything is written or sent
 *   (`emas_batas`; Lanjutkan never raises it, and nothing else does), or a
 *   ledger that refuses the order (`order_refused`). Since PR 6b-3 only a
 *   REQUIRED call waits at the cap: an extra step (the sheet's correction,
 *   an editor half) whose next try does not fit is skipped for good
 *   (`e-lewati`), the run goes on without it, and the report's summary
 *   says so (the founder's decision of 12 December 2026);
 * - a bill above the ceiling its attempt reserved (`emas_lewat_plafon`):
 *   booked whole, but the ceiling every later call relies on has been
 *   shown wrong, so the order waits until his Lanjutkan;
 * - a report READY holds (`report_held`: since 14 December 2026 only an
 *   empty writer's text or a missing appendix; format problems are
 *   warnings and the report stays SIAP DIBACA), or a body or appendix too long
 *   to save whole (`emas_terlalu_panjang`; flags too long are saved cut
 *   and marked, since they never hold a report); report records found
 *   before the assembly (`emas_laporan_campur`), or saved ones that do not
 *   hold together: four records, one build, the summary's hashes those of
 *   the body and appendix (`emas_laporan_beda`). A finished report that
 *   READY passes is `report_done`: it waits for review, as every gold
 *   recipe report does.
 *
 * The step never throws for a model call that failed: it records it and
 * returns, so the runner adds no retry of its own (Astra, point 4). Only a
 * D1 error (or a case with no questions or brand list) throws; an attempt
 * it leaves with no outcome is found by the next step and waits for
 * Yasir.
 *
 * The reason saved with a wait (`e-tunggu`) is shown to the founder on the
 * review card as "Catatan mesin". It is written for him (fix round 1 of
 * #292): it says "Anda", "versi mesin" for a build and "langkah berbayar"
 * for a paid call, and its amounts have two decimals, as the card's have.
 */
import { FAKTA_CALL_MS, FAKTA_TARGET_MS } from "../call-table";
import type { FrozenCase } from "../fakta-case";
import { FrozenCaseError } from "../fakta-case";
import type { ClinicIntake } from "../intake";
import {
  analystBoundUsd,
  BilledResponseError,
  CallNotSentError,
  chatBoundUsd,
  EmptyCutAnswerError,
  type CallerReserved,
  type ChatCall,
  type ClinicProviders,
} from "../providers";
import { getRecord, putRecord } from "../records";
import { RECIPE_LIMITS } from "../recipe-report";
import { sha256Hex } from "../../orders/link-secret";
import { withOrderSpend } from "../../spending/provider-spend";
import { orderSpentUsd, type SpendDb } from "../../spending/spend-ledger";
import { plafonUsd } from "./biaya";
import { perluJalanBaru, type PerluJalan } from "./gerbang";
import {
  BuktiTerpotongError,
  kasusDariBeku,
  TanpaBentukNamaError,
  type KasusEmas,
} from "./kasus";
import type { IsiPanggilan } from "./prompt";
import {
  ATURAN_HITUNG_KOTAK,
  AturanHitungError,
  TanpaLampiranError,
} from "./rakit";
import {
  adaCatatanLaporan,
  bacaCatatanEmas,
  bacaLaporan,
  BATAS_ORDER_EMAS_USD,
  biayaDicatat,
  COBA_OTOMATIS,
  idReservasi,
  itemCoba,
  itemLewati,
  JENIS_EMAS,
  kunciJawaban,
  lewatiLangkah,
  muatSatuBaris,
  pasangBuild,
  cekUntukSimpan,
  setelanTercatat,
  sidikTeks,
  simpanHasil,
  simpanLaporan,
  tandaiRagu,
  tulisPercobaan,
  type BodyCoba,
  type BodyHasil,
  type BodyLewati,
  type CatatanEmas,
  type JawabanTersimpan,
  type Percobaan,
  type SetelanTercatat,
} from "./percobaan";
import {
  langkahTambahan,
  sebabTolak,
  setelanPanggilan,
  urutanEmas,
  type HasilUrutan,
  type JawabanMasuk,
  type LangkahPanggilan,
} from "./urutan";

/** Astra's numbers (porting plan, point 4): one model call per cron step,
 * 240 seconds a call, 300 a step (the runner's `CLINIC_STEP_MS`), a lease
 * of 330 (the step and the runner's 30 seconds of slack), and a flag on a
 * call past 192 seconds (`FAKTA_TARGET_MS`), never a failure. */
export const WAKTU_EMAS = {
  panggilanMs: FAKTA_CALL_MS,
  langkahMs: 300_000,
  sewaMs: 330_000,
  targetMs: FAKTA_TARGET_MS,
  /** What a step keeps for its D1 work around the call. */
  sisaMs: 15_000,
} as const;

/** Why the order waits for Yasir (`release_reason`). */
export type KodeTunggu =
  | "emas_tanpa_build"
  | "emas_build_beda"
  | "emas_tak_pasti"
  | "emas_bukti_terpotong"
  | "case_changed"
  | "emas_tanpa_bentuk_nama"
  | "emas_aturan_hitung"
  | "emas_tanpa_lampiran"
  | "emas_kasus"
  | "emas_sidik_beda"
  | "emas_bahan_beda"
  | "emas_gagal_teknis"
  | "emas_batas"
  | "emas_lewat_plafon"
  | "emas_terlalu_panjang"
  | "emas_laporan_campur"
  | "emas_laporan_beda"
  | "order_refused"
  | "report_held"
  /** PR 6b-2: the room left before the first recipe call cannot cover a
   * normal run plus one retry (`gerbangEmas`). */
  | "budget_short";

export type HasilLangkahEmas =
  /** One piece was done (or there was no time left in this step for the
   * next call): the next step goes on. */
  | { kind: "progress"; did: string }
  /** The report is assembled, READY passed: it waits for review. */
  | { kind: "report_done" }
  /** The order waits for Yasir ("menunggu Yasir"), with why. */
  | { kind: "failed"; code: KodeTunggu; alasan: string };

export type DepsEmas = {
  db: SpendDb;
  now: () => Date;
  /** The analyst and chat clients (fakes in tests; live: they reserve
   * nothing for these calls, `CallerReserved`). */
  klien: Pick<ClinicProviders, "analyst" | "chat">;
  /** The commit this code was built from (`buildId()`); null: unknown. */
  build: string | null;
};

type Pesanan = {
  mode: string;
  started_at: string | null;
  release_status: string | null;
  release_resumed_at: string | null;
};

/** The provider each client books its calls under, as the clients do. */
const PENYEDIA = { analyst: "anthropic", chat: "cheaper-inference" } as const;

/**
 * One step of a gold recipe order's report half: one code-only piece, or
 * one model call, or the reason it waits for Yasir. The order must be
 * reporting, with its case frozen and its name forms saved (the fakta case
 * steps, `fakta-case.ts`, which PR 6b-2 runs before this).
 */
export async function langkahEmas(
  deps: DepsEmas,
  input: { orderId: string; intake: ClinicIntake },
): Promise<HasilLangkahEmas> {
  const { db } = deps;
  const { orderId } = input;
  const mulai = deps.now().getTime();
  const order = await db
    .prepare(
      `SELECT mode, started_at, release_status, release_resumed_at
       FROM orders WHERE id = ?1`,
    )
    .bind(orderId)
    .first<Pesanan>();
  if (!order) throw new Error(`Pesanan ${orderId} tidak ada.`);
  // An order that waits is the founder's: nothing runs.
  if (order.release_status !== null)
    return { kind: "progress", did: "e-menunggu" };
  const live = order.mode === "live";
  const tunggu: Tunggu = (code, alasan, langkah, lain) =>
    catatTunggu(deps, orderId, { code, alasan, langkah, lain });

  const c = await bacaCatatanEmas(db, orderId);
  // A report assembled once is never made again: checked whole, it waits
  // for review, or (READY held it) for Yasir.
  if (c.laporan) return laporanSelesai(await bacaLaporan(db, orderId), tunggu);

  // 1. The build: pinned at admission, checked before every step.
  const beda = await bedaBuild(deps, orderId, c);
  if (beda) return tunggu(beda.code, beda.alasan, null, beda.lain);
  const build = deps.build!;

  // 2. An attempt with no outcome: the call may have been sent and billed.
  // It is never sent again on its own.
  const resumed = order.release_resumed_at;
  const lanjut = lanjutanTerakhir(c, resumed);
  for (const list of c.percobaan.values())
    for (const p of list)
      if (!p.hasil && !p.raguAt) {
        const now = deps.now();
        await tandaiRagu(db, { orderId, p, now });
        p.raguAt = now.toISOString();
      }
  const ragu = [...c.percobaan.values()]
    .flat()
    .filter((p) => !p.hasil && p.raguAt && !(resumed && resumed > p.raguAt));
  if (ragu.length)
    return tunggu(
      "emas_tak_pasti",
      `Langkah ${ragu.map(sebutCoba).join(", ")} tercatat tanpa hasil. Prosesnya berhenti, mungkin sesudah permintaannya terkirim. Biayanya dihitung penuh, dan langkah itu tidak dijalankan lagi sampai Anda menekan Lanjutkan.`,
      ragu.at(-1)!.coba.langkah,
    );
  // A bill above its attempt's ceiling: the order waits until a Lanjutkan
  // after it (the step that saved it said so; this holds if that was lost).
  const lewat = [...c.percobaan.values()]
    .flat()
    .filter(
      (p) =>
        p.hasil?.lewatPlafon && !(resumed && p.hasilAt && resumed > p.hasilAt),
    );
  if (lewat.length) {
    const p = lewat.at(-1)!;
    return tunggu(
      "emas_lewat_plafon",
      alasanLewatPlafon(sebutCoba(p), p.hasil!.biayaUsd, p.coba.terburukUsd),
      null,
      { tagihanUsd: p.hasil!.biayaUsd, plafonUsd: p.coba.terburukUsd },
    );
  }

  // 3. The case, with its own refusals.
  if (
    !order.started_at ||
    !(await getRecord<FrozenCase>(db, orderId, "case-frozen"))
  )
    return tunggu(
      "emas_kasus",
      "Data beku atau waktu mulai pesanan ini tidak ditemukan, jadi laporan tidak disusun.",
    );
  let kasus: KasusEmas;
  let h: HasilUrutan;
  /** The saved answer or failure each call was fed, for the check below. */
  const dipakai = new Map<string, Percobaan[]>();
  try {
    kasus = await kasusDariBeku(db, {
      orderId,
      intake: input.intake,
      startedAt: order.started_at,
    });
    h = urutanEmas({
      kasus,
      jawab: (l) => {
        // PR 6b-3: an extra step skipped for the cap under this build has
        // failed for good. It is never opened again: not by a restart, not
        // by a Lanjutkan.
        const lewat = langkahTambahan(l)
          ? c.lewati.get(itemLewati(l.panggilan.langkah, build))
          : undefined;
        if (lewat) return { gagal: alasanLewati(lewat) };
        const list = (c.percobaan.get(l.panggilan.langkah) ?? []).filter(
          (p) => p.coba.build === build,
        );
        if (list.length) dipakai.set(l.panggilan.langkah, list);
        return jawabanUntuk(l, list, lanjut);
      },
    });
  } catch (error) {
    const named = tungguGalat(error);
    if (named) return tunggu(named.code, named.alasan);
    throw error;
  }

  // 4. Every saved attempt fed in was made for this very call: its texts
  // and its fixed settings (the key holds both, and the build).
  for (const l of h.panggilan) {
    const list = dipakai.get(l.panggilan.langkah);
    if (!list) continue;
    const kunci = await kunciUntuk(l, build);
    const lain = list.find((p) => p.coba.kunci !== kunci.kunci);
    if (lain)
      return tunggu(
        "emas_sidik_beda",
        `Jawaban atau percobaan tersimpan untuk langkah ${sebutCoba(lain)} dibuat dengan teks atau setelan yang berbeda dari langkah itu sekarang, jadi tidak dipakai.`,
      );
  }

  // 5. The investigator's material, hashed once under this build before
  // its first call (a code-only step), and the same at every step after.
  const bahan = h.panggilan[0]?.panggilan.cached ?? "";
  const bahanSha = await sha256Hex(bahan);
  const tercatat = c.bahan.get(build);
  if (!tercatat) {
    await putRecord(db, {
      orderId,
      kind: JENIS_EMAS.bahan,
      item: build,
      body: { sha256: bahanSha, chars: bahan.length },
      now: deps.now(),
    });
    return { kind: "progress", did: JENIS_EMAS.bahan };
  }
  if (tercatat.sha256 !== bahanSha)
    return tunggu(
      "emas_bahan_beda",
      "Bahan penyelidik berbeda dari bahan yang dicatat sebelum langkah berbayar pertama, jadi langkah berikutnya tidak dijalankan.",
    );

  // 6. Where the sequence is.
  if (h.berhenti !== null) {
    const g = h.gagal.at(-1);
    return tunggu(
      "emas_gagal_teknis",
      g?.alasan ?? `${h.berhenti}: gangguan teknis`,
      h.berhenti,
    );
  }
  if (h.menunggu)
    return panggil(deps, {
      orderId,
      live,
      l: h.menunggu,
      c,
      build,
      mulai,
      tunggu,
    });

  // 7. Every answer is in: the assembly, READY and the flags (code only).
  return rakitDanSimpan(deps, { orderId, h, build, bahanSha, tunggu });
}

/** The named refusals of the case and the assembly, as reasons to wait. */
function tungguGalat(
  error: unknown,
): { code: KodeTunggu; alasan: string } | null {
  if (error instanceof BuktiTerpotongError) {
    const t = error.terpotong;
    return {
      code: "emas_bukti_terpotong",
      alasan: `Ada ${t.length} catatan data yang tersimpan terpotong karena terlalu panjang (${t
        .slice(0, 5)
        .map((x) => `${x.jenis}${x.item ? ` ${x.item}` : ""}`)
        .join(
          ", ",
        )}${t.length > 5 ? ", …" : ""}). Laporan tidak disusun dari bukti yang tidak utuh.`,
    };
  }
  if (error instanceof FrozenCaseError)
    return {
      code: "case_changed",
      alasan: `Data pesanan berubah sesudah dibekukan (${error.kind}), jadi laporan tidak disusun.`,
    };
  if (error instanceof TanpaBentukNamaError)
    return {
      code: "emas_tanpa_bentuk_nama",
      alasan:
        "Pesanan ini belum punya daftar bentuk nama klinik, jadi laporan tidak disusun.",
    };
  if (error instanceof AturanHitungError)
    return {
      code: "emas_aturan_hitung",
      alasan: `Buku fakta pesanan ini dihitung dengan aturan hitung ${error.aturan}, bukan ${ATURAN_HITUNG_KOTAK}. Kalimat cara menghitung di kotak "Cara kerja audit ini" tidak berlaku untuknya, jadi laporan tidak dirakit.`,
    };
  if (error instanceof TanpaLampiranError)
    return {
      code: "emas_tanpa_lampiran",
      alasan:
        "Rakitan laporan tidak berakhir dengan lampiran pertanyaan dan jawaban, jadi laporan tidak dirakit.",
    };
  return null;
}

/** An amount in a saved note, with two decimals as the review card writes
 * them. Two notes compare amounts (what is left with what is needed; a
 * bill with its ceiling), so the smaller one is rounded down and the
 * larger one up: the note never shows two equal numbers for amounts that
 * differ. */
const sen = (usd: number) => Math.round(usd * 1e6) / 1e4;
const usdTurun = (usd: number) => (Math.floor(sen(usd)) / 100).toFixed(2);
const usdNaik = (usd: number) => (Math.ceil(sen(usd)) / 100).toFixed(2);

/** Why a skipped extra step gave no answer, as the run's own line names
 * it (the review card composes its own sentence from the summary). */
const alasanLewati = (w: BodyLewati) =>
  `${w.langkah}: dilewati karena tidak muat lagi di batas USD ${w.batasUsd.toFixed(2)} (bisa memakan sampai USD ${usdNaik(w.terburukUsd)}, sedangkan pesanan sudah memakai USD ${usdNaik(w.terpakaiUsd)})`;

/** A step and its try, as a note names them: "rencana (percobaan 2)". */
const sebutCoba = (p: Pick<Percobaan, "coba">) =>
  `${p.coba.langkah} (percobaan ${p.coba.nomor})`;

/** A build as a note names it: a commit id's first seven characters (the
 * local stand-in is shown whole). The full ids are saved beside the note. */
const ringkasVersi = (build: string) =>
  build.length === 40 ? build.slice(0, 7) : build;

/** Records a wait for Yasir, and says so. */
type Tunggu = (
  code: KodeTunggu,
  alasan: string,
  /** The call the order waits on, when one. */
  langkah?: string | null,
  /** More to save with the wait: the two builds of `emas_build_beda`, and
   * the exact amounts a note rounds. */
  lain?: Record<string, unknown>,
) => Promise<HasilLangkahEmas>;

/** A wait for Yasir, saved in words (`e-tunggu`) for the review card. */
async function catatTunggu(
  deps: Pick<DepsEmas, "db" | "now">,
  orderId: string,
  t: {
    code: KodeTunggu;
    alasan: string;
    langkah?: string | null;
    lain?: Record<string, unknown>;
  },
): Promise<Extract<HasilLangkahEmas, { kind: "failed" }>> {
  const now = deps.now();
  await putRecord(deps.db, {
    orderId,
    kind: JENIS_EMAS.tunggu,
    item: now.toISOString(),
    body: {
      code: t.code,
      alasan: t.alasan,
      ...(t.langkah ? { langkah: t.langkah } : {}),
      ...(t.lain ?? {}),
    },
    now,
  });
  return { kind: "failed", code: t.code, alasan: t.alasan };
}

/** The two builds of an `emas_build_beda` wait, as saved with it: the one
 * the order was admitted under and the one that was running. The review
 * card shows them, and an approval must name the second exactly. */
export type BuildMenunggu = { asal: string; berjalan: string };

/**
 * The build pin (`e-build`), checked before every step of a gold recipe
 * order: no build id, or a build other than the one pinned at admission
 * and not approved by Yasir, makes the order wait. A pin that admission
 * did not write is written here, once. Null: this build may go on.
 */
async function bedaBuild(
  deps: Pick<DepsEmas, "db" | "now" | "build">,
  orderId: string,
  c: CatatanEmas,
): Promise<{
  code: "emas_tanpa_build" | "emas_build_beda";
  alasan: string;
  lain?: { build: BuildMenunggu };
} | null> {
  if (!deps.build)
    return {
      code: "emas_tanpa_build",
      alasan:
        "Mesin yang berjalan tidak punya nomor versi. Resep emas tidak menjalankan langkah berbayar tanpa versi mesin yang tercatat.",
    };
  if (!c.build) {
    await pasangBuild(deps.db, {
      orderId,
      build: deps.build,
      now: deps.now(),
    });
    c.build = { build: deps.build, at: deps.now().toISOString() };
  }
  if (c.build.build !== deps.build && !c.buildSetuju.has(deps.build))
    return {
      code: "emas_build_beda",
      alasan: `Pesanan ini diterima di versi mesin ${ringkasVersi(c.build.build)}, tetapi mesin sekarang berjalan di versi ${ringkasVersi(deps.build)}. Pesanan hanya berlanjut di versi asalnya, atau di versi baru yang Anda setujui.`,
      lain: { build: { asal: c.build.build, berjalan: deps.build } },
    };
  return null;
}

/**
 * Gold recipe port, PR 6b-2 (Astra's critique of 12 December, point 2): the
 * build pin is checked before a gold recipe order's paid data work too, not
 * only before its report steps. The runner calls this before every data
 * step. Null: the step may run. Otherwise the order waits for Yasir, with
 * the reason saved (`e-tunggu`), and nothing of the data step has run.
 */
export async function cekBuildSebelumData(
  deps: Pick<DepsEmas, "db" | "now" | "build">,
  input: { orderId: string },
): Promise<Extract<HasilLangkahEmas, { kind: "failed" }> | null> {
  const c = await bacaCatatanEmas(deps.db, input.orderId);
  const beda = await bedaBuild(deps, input.orderId, c);
  return beda
    ? catatTunggu(deps, input.orderId, {
        code: beda.code,
        alasan: beda.alasan,
        lain: beda.lain,
      })
    : null;
}

/**
 * Gold recipe port, PR 6b-2: the gate right before the first paid recipe
 * call of a build. The runner calls it at each report step until it has
 * passed once under the build that runs. What is left of the order's USD 10
 * (its hold less everything its calls hold: data steps, name classifier,
 * and every recipe call of an earlier build) must cover a normal run plus
 * one retry. Since PR 6b-3 that need is estimated from the order's OWN
 * material, stage by stage (`perkiraanJalan` in gerbang.ts: each call's
 * real ceiling on the expected bills before it, plus the largest expected
 * bill once more); the fixed numbers of one clinic (`emasRunNeedUsd`,
 * call-table.ts) stand in only when the material cannot be read. It is an
 * estimate and is saved as one; the ledger stays the hard stop.
 *
 * The result belongs to a build (`e-gerbang`, by build; Astra on #292):
 * under a replacement build the founder approved, every recipe call is made
 * and paid again, so the gate is asked again before that build's first
 * call, with what is left then. A pass under an earlier build says nothing
 * for it.
 *
 * Enough room: the numbers are saved, once for the build, and the run may
 * start. Too little: the order waits for Yasir (`budget_short`) before any
 * recipe call of this build, with the numbers in the saved reason; that is
 * a wait at the cap, which Lanjutkan does not lift. An order with no hold
 * (synthetic) passes.
 *
 * Nothing is asked where no call can follow: a report already assembled
 * (it only waits for review), or a build that may not run (no build id, or
 * one neither pinned nor approved: `langkahEmas` says so, and the gate is
 * asked once that build is approved).
 */
export async function gerbangEmas(
  deps: Pick<DepsEmas, "db" | "now" | "build">,
  input: { orderId: string },
): Promise<Extract<HasilLangkahEmas, { kind: "failed" }> | null> {
  const { db, build } = deps;
  const c = await bacaCatatanEmas(db, input.orderId);
  if (c.laporan) return null;
  if (!build) return null;
  const baru = !!c.build && c.build.build !== build;
  if (baru && !c.buildSetuju.has(build)) return null;
  if (await getRecord(db, input.orderId, JENIS_EMAS.gerbang, build))
    return null;
  const perlu = await perluJalanBaru(db, input.orderId);
  const { needUsd, roomUsd } = perlu;
  const angka = {
    needUsd,
    roomUsd,
    build,
    dariBahan: perlu.dariBahan,
    ...(perlu.perkiraan
      ? {
          puncakUsd: perlu.perkiraan.puncakUsd,
          puncakDi: perlu.perkiraan.puncakDi,
          ulangUsd: perlu.perkiraan.ulangUsd,
          ulangDi: perlu.perkiraan.ulangDi,
          bahanBait: perlu.perkiraan.bahanBait,
        }
      : {}),
  };
  if (roomUsd !== null && roomUsd < needUsd)
    return catatTunggu(deps, input.orderId, {
      code: "budget_short",
      alasan: `${baru ? "Di versi mesin yang baru, semua langkah berbayar dijalankan lagi dari awal. " : ""}${alasanGerbangResep(perlu, roomUsd)}`,
      lain: angka,
    });
  await putRecord(db, {
    orderId: input.orderId,
    kind: JENIS_EMAS.gerbang,
    item: build,
    body: {
      ...angka,
      // The estimate stage by stage, for whoever checks it later.
      tahap: perlu.perkiraan?.tahap ?? null,
    },
    now: deps.now(),
  });
  return null;
}

/** What the gate before a build's first recipe call says when it refuses:
 * the estimate from the order's own material, in plain numbers, labelled
 * an estimate. When the material could not be read, the fixed numbers of
 * the gate at the freeze stand in (`alasanGerbang`). */
function alasanGerbangResep(perlu: PerluJalan, roomUsd: number): string {
  const p = perlu.perkiraan;
  if (!p)
    return alasanGerbang({ needUsd: perlu.needUsd, roomUsd, tahap: "resep" });
  // Review 294-N7: only the need and what is left, so the note's numbers
  // are the two it compares. The peak and the retry are saved beside it.
  return `Dihitung dari bahan pesanan ini sendiri, menyusun laporan diperkirakan butuh USD ${usdNaik(p.needUsd)}, yaitu satu kali jalan normal dan satu kali ulang. Sisa batas biaya pesanan ini USD ${usdTurun(roomUsd)}. Karena itu, tidak ada langkah berbayar resep yang dijalankan. Angka kebutuhan itu perkiraan. Yang menjaga batas USD ${BATAS_ORDER_EMAS_USD.toFixed(2)} tetap pencatat biaya.`;
}

/** What a budget gate's wait says, with its two numbers: the gate at the
 * case freeze (`beku`: the name classifier, a normal run and one retry) or
 * the one before a build's first recipe call (`resep`). */
function alasanGerbang(g: {
  needUsd: number;
  roomUsd: number;
  tahap: "beku" | "resep";
}): string {
  const butuh =
    g.tahap === "beku"
      ? "penggolongan bentuk nama, satu kali jalan normal, dan satu kali ulang"
      : "satu kali jalan normal dan satu kali ulang";
  return `Sisa batas biaya pesanan ini USD ${usdTurun(g.roomUsd)}. Menyusun laporan butuh USD ${usdNaik(g.needUsd)}, yaitu ${butuh}. Karena itu, tidak ada langkah berbayar resep yang dijalankan.`;
}

/**
 * Review 292-N8: a gold recipe order that stopped at the budget gate of the
 * case freeze (`fakta-case.ts`, which saves its numbers as
 * `report-budget-short` and returns `budget_short`) gets its reason in
 * words too, with those numbers, so the review card shows them. The runner
 * calls this when a data step of a gold recipe order ends so.
 */
export async function catatGerbangBeku(
  deps: Pick<DepsEmas, "db" | "now">,
  input: { orderId: string },
): Promise<void> {
  const row = await deps.db
    .prepare(
      `SELECT body FROM clinic_records
       WHERE order_id = ?1 AND kind = 'report-budget-short'
       ORDER BY item DESC LIMIT 1`,
    )
    .bind(input.orderId)
    .first<{ body: string }>();
  if (!row) return;
  const b = JSON.parse(row.body) as { needUsd?: unknown; roomUsd?: unknown };
  if (typeof b.needUsd !== "number" || typeof b.roomUsd !== "number") return;
  await catatTunggu(deps, input.orderId, {
    code: "budget_short",
    alasan: alasanGerbang({
      needUsd: b.needUsd,
      roomUsd: b.roomUsd,
      tahap: "beku",
    }),
    lain: { needUsd: b.needUsd, roomUsd: b.roomUsd },
  });
}

/** Why a bill above its ceiling makes the order wait (290b-N1). */
function alasanLewatPlafon(
  langkah: string,
  tagihanUsd: number,
  plafonUsd: number,
): string {
  return `Penyedia menagih USD ${usdNaik(tagihanUsd)} untuk langkah ${langkah}, di atas batas atas USD ${usdTurun(plafonUsd)} yang dicadangkan untuknya. Tagihan itu dicatat utuh. Batas atas yang diandalkan setiap langkah berikutnya terbukti keliru, jadi pesanan hanya berlanjut sesudah Anda menekan Lanjutkan.`;
}

/** Yasir's last Lanjutkan, and the last wait the step recorded before it
 * (when it was, and the call it waited on, when one). A hold the runner
 * placed itself (`clinic_step_failed`, `deadline`) records no wait of the
 * step's, so its Lanjutkan is read against an older one. */
export type Lanjutan = {
  at: string;
  langkah: string | null;
  tungguAt: string | null;
} | null;

function lanjutanTerakhir(c: CatatanEmas, resumedAt: string | null): Lanjutan {
  if (!resumedAt) return null;
  const sebelum = c.tunggu.filter((t) => t.at < resumedAt).at(-1);
  return {
    at: resumedAt,
    langkah: sebelum?.langkah ?? null,
    tungguAt: sebelum?.at ?? null,
  };
}

/**
 * What the sequence is fed for one call, from its attempts under this
 * build: the answer it can use that was saved first (the database's
 * insertion order, never the attempt's number: a late answer of an
 * uncertain attempt, saved after its retry was used, must not change the
 * answer the order already went on with; review 290b-N4), with its finish
 * metadata, judged as the sequence judges it (`sebabTolak`); else nothing
 * while a try is left (the call is due); else the last failure: its answer
 * as it came back, so the sequence names why (cut, refused, ...), or the
 * engine's reason line when nothing came back.
 */
export function jawabanUntuk(
  l: LangkahPanggilan,
  list: Percobaan[],
  lanjut: Lanjutan,
): JawabanMasuk | undefined {
  const pakai = list
    .filter((p) => p.hasil?.jawaban && sebabTolak(l, p.hasil.jawaban) === null)
    .sort((a, b) => (a.hasilUrut ?? 0) - (b.hasilUrut ?? 0))[0];
  if (pakai) return pakai.hasil!.jawaban!;
  const gagal = list.filter((p) => p.hasil || p.raguAt);
  if (!bolehCobaLagi(gagal, l.panggilan.langkah, lanjut)) {
    const last = gagal.at(-1)!;
    if (last.hasil?.jawaban) return last.hasil.jawaban;
    return {
      gagal: `${l.panggilan.langkah}: gangguan teknis ${gagal.length} kali (${last.hasil?.galat ?? "tidak pasti terkirim; biaya dianggap batas terburuk"})`,
    };
  }
  return undefined;
}

/** A call may be tried again: fewer than two failed tries; or Yasir
 * pressed Lanjutkan after its last one, answering a wait on this very call
 * that came after that last failure. A correction or editor call whose
 * failure stood (the run went on without it) is never opened again: not
 * by a Lanjutkan for another call, nor by one for a hold the runner placed
 * itself, which is read against an older wait (review 290-N1). */
export function bolehCobaLagi(
  gagal: Percobaan[],
  langkah: string,
  lanjut: Lanjutan,
): boolean {
  if (gagal.length < COBA_OTOMATIS) return true;
  const last = gagal.at(-1)!;
  const at = last.hasilAt ?? last.raguAt ?? "";
  return (
    !!lanjut &&
    lanjut.at > at &&
    lanjut.langkah === langkah &&
    !!lanjut.tungguAt &&
    lanjut.tungguAt >= at
  );
}

/** The fixed settings of a call and its key (`kunciJawaban`). */
async function kunciUntuk(l: LangkahPanggilan, build: string) {
  const sidik = await sidikTeks(l.panggilan);
  const s = setelanTercatat(setelanPanggilan(l, false));
  return {
    sidik,
    kunci: await kunciJawaban({
      langkah: l.panggilan.langkah,
      sidik: sidik.semua,
      build,
      setelan: s,
    }),
  };
}

/** The material in the provider's cache is warm: a call of this build
 * that read it came back less than 50 minutes ago (the runner's rule). */
function cacheHangat(c: CatatanEmas, build: string, now: Date): boolean {
  let last = "";
  for (const list of c.percobaan.values())
    for (const p of list)
      if (
        p.coba.build === build &&
        p.coba.tembolok &&
        p.hasil?.jawaban &&
        p.hasilAt &&
        p.hasilAt > last
      )
        last = p.hasilAt;
  return !!last && now.getTime() - Date.parse(last) < RECIPE_LIMITS.cacheWarmMs;
}

/** What came back from a client: the answer, its cost, whether that cost
 * is what the provider billed, and (PR 8) the cached prefix's tokens as
 * the bill named them. */
type Terima = JawabanTersimpan & {
  costUsd: number;
  costBilled: boolean;
  tembolok: { baca: number | null; tulis: number | null } | null;
};

/** A token count from a bill: a whole number of at least zero, or null. */
const hitungToken = (v: unknown): number | null =>
  typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null;

/**
 * PR 8 (294-N1): the token count of a call's cached prefix (the system text
 * and the material), as the provider billed it for an earlier call of this
 * order: read from the cache plus written to it. Only from an attempt of
 * THIS build, with this very model, and with the same SHA-256 of the
 * system text and of the material: the same bytes under the same model are
 * the same tokens. The largest such count, so two that differ never lower
 * the ceiling. Null: the call has no material, or no such count is on
 * record (none came back, it was zero, or anything differs): the ceiling
 * then counts the prefix's bytes, as before.
 */
export function tokenBahanTerukur(
  c: Pick<CatatanEmas, "percobaan">,
  input: {
    build: string;
    model: string;
    sidik: { system: string | null; cached: string | null };
  },
): number | null {
  if (input.sidik.cached === null) return null;
  let terbesar: number | null = null;
  for (const list of c.percobaan.values())
    for (const p of list) {
      if (
        p.coba.build !== input.build ||
        p.coba.setelan?.model !== input.model ||
        p.coba.sidikTeks?.system !== input.sidik.system ||
        p.coba.sidikTeks?.cached !== input.sidik.cached
      )
        continue;
      const t = p.hasil?.tembolok;
      const baca = hitungToken(t?.baca);
      const tulis = hitungToken(t?.tulis);
      if (baca === null && tulis === null) continue;
      const jumlah = (baca ?? 0) + (tulis ?? 0);
      if (jumlah > 0 && (terbesar === null || jumlah > terbesar))
        terbesar = jumlah;
    }
  return terbesar;
}

/** What one call is sent to its client with, as `kirim` sends it: the
 * texts, the settings and the reservation. Built in one place, so the
 * client's own bound the engine reckons (`batasKlienUsd`) is reckoned on
 * exactly what the client gets. */
function argumenAnalyst(
  p: Pick<IsiPanggilan, "langkah" | "system" | "cached" | "user">,
  s: Pick<SetelanTercatat, "maxTokens" | "timeoutMs" | "cacheWarm">,
) {
  return {
    system: p.system ?? "",
    user: p.user,
    maxTokens: s.maxTokens,
    stage: "report" as const,
    purpose: `resep-${p.langkah}`,
    ...(p.cached ? { cached: p.cached, cacheWarm: s.cacheWarm } : {}),
    timeoutMs: s.timeoutMs,
  };
}

function argumenChat(
  p: Pick<IsiPanggilan, "langkah" | "user">,
  s: Pick<
    SetelanTercatat,
    "model" | "maxTokens" | "timeoutMs" | "effort" | "stream"
  >,
): ChatCall {
  return {
    model: s.model as ChatCall["model"],
    user: p.user,
    maxTokens: s.maxTokens,
    stage: "report",
    purpose: `resep-${p.langkah}`,
    ...(s.effort ? { effort: s.effort as ChatCall["effort"] } : {}),
    stream: s.stream === true,
    timeoutMs: s.timeoutMs,
  };
}

/**
 * PR 8 (Astra's critique of the first fix, gap 1): the client's own bound
 * for the call, reckoned by the client's own code (`analystBoundUsd`,
 * `chatBoundUsd`) on what the client will get. The client refuses a
 * reservation below it (`claimCallerReserved`), so the engine reserves
 * the larger of this and its ceiling.
 */
export function batasKlienUsd(
  p: Pick<IsiPanggilan, "langkah" | "system" | "cached" | "user">,
  s: SetelanTercatat,
): number {
  return s.klien === "analyst"
    ? analystBoundUsd(argumenAnalyst(p, s))
    : chatBoundUsd(argumenChat(p, s));
}

/** Error names that mean the call's time limit ended it. */
const NAMA_WAKTU_HABIS = new Set([
  "TimeoutError",
  "AbortError",
  "APIUserAbortError",
  "APIConnectionTimeoutError",
]);

/**
 * The call due, made once: the time it needs must fit this step; the
 * worst case must fit the USD 10 cap; the attempt and its one reservation
 * are written; the call goes through the role's client with the recorded
 * settings; what came back is saved, and the reservation settled to what
 * was billed (a call that did not come back keeps its worst case).
 */
async function panggil(
  deps: DepsEmas,
  input: {
    orderId: string;
    live: boolean;
    l: LangkahPanggilan;
    c: CatatanEmas;
    build: string;
    mulai: number;
    tunggu: Tunggu;
  },
): Promise<HasilLangkahEmas> {
  const { db } = deps;
  const { orderId, l, build, tunggu } = input;
  const p = l.panggilan;
  // One call per step, and only when it can end inside the step.
  if (
    deps.now().getTime() -
      input.mulai +
      WAKTU_EMAS.panggilanMs +
      WAKTU_EMAS.sisaMs >
    WAKTU_EMAS.langkahMs
  )
    return { kind: "progress", did: "e-tunda" };
  const call = setelanPanggilan(l, cacheHangat(input.c, build, deps.now()));
  const setelan = setelanTercatat(call);
  const kunci = await kunciUntuk(l, build);
  // The ceiling of what the call can bill (`plafonUsd`): every byte a
  // token, the cache written cold, every output token allowed. PR 8
  // (294-N1): the cached prefix at the token count an earlier bill of
  // this order reported for these very bytes, under this model and build,
  // when there is one; and never below the client's own bound, which the
  // client would otherwise refuse.
  const tokenPrefiks = tokenBahanTerukur(input.c, {
    build,
    model: setelan.model,
    sidik: kunci.sidik,
  });
  const plafonBaitUsd = plafonUsd(call);
  const dasarPlafon = {
    plafonUsd:
      tokenPrefiks === null ? plafonBaitUsd : plafonUsd(call, { tokenPrefiks }),
    klienUsd: batasKlienUsd(p, setelan),
    tokenPrefiks,
    plafonBaitUsd,
  };
  const terburuk = Math.max(dasarPlafon.plafonUsd, dasarPlafon.klienUsd);
  // PR 6b-3 (the founder, 12 December 2026): an extra step whose next try
  // does not fit under the cap is skipped, never a dead end. Recorded once;
  // the tries already made keep their charges; the run goes on without the
  // step, as it does when such a step is out of tries. A required call
  // still waits at the cap.
  const lewati = async (terpakaiUsd: number): Promise<HasilLangkahEmas> => {
    await lewatiLangkah(db, {
      orderId,
      lewati: {
        langkah: p.langkah,
        build,
        nomor:
          (input.c.percobaan.get(p.langkah) ?? []).filter(
            (x) => x.coba.build === build,
          ).length + 1,
        terburukUsd: terburuk,
        terpakaiUsd,
        batasUsd: BATAS_ORDER_EMAS_USD,
      },
      now: deps.now(),
    });
    return { kind: "progress", did: `${JENIS_EMAS.lewati} ${p.langkah}` };
  };
  // The cap, before anything is written or sent.
  if (input.live) {
    const terpakai = await orderSpentUsd(db, orderId);
    if (terpakai + terburuk > BATAS_ORDER_EMAS_USD && langkahTambahan(l))
      return lewati(terpakai);
    if (terpakai + terburuk > BATAS_ORDER_EMAS_USD)
      return tunggu(
        "emas_batas",
        `Langkah ${p.langkah} bisa memakan biaya sampai USD ${usdNaik(terburuk)}, sedangkan pesanan ini sudah memakai USD ${usdNaik(terpakai)}. Jumlahnya melewati batas USD ${BATAS_ORDER_EMAS_USD.toFixed(2)}, jadi langkah itu tidak dijalankan.`,
        p.langkah,
        // The note rounds; the amounts themselves are saved beside it.
        { terburukUsd: terburuk, terpakaiUsd: terpakai },
      );
  }
  const nomor = (input.c.percobaan.get(p.langkah)?.length ?? 0) + 1;
  const item = itemCoba(p.langkah, nomor);
  const coba: BodyCoba = {
    langkah: p.langkah,
    peran: p.peran,
    nomor,
    build,
    kunci: kunci.kunci,
    sidik: kunci.sidik.semua,
    sidikTeks: {
      system: kunci.sidik.system,
      cached: kunci.sidik.cached,
      user: kunci.sidik.user,
    },
    masuk: (p.system?.length ?? 0) + (p.cached?.length ?? 0) + p.user.length,
    tembolok: !!p.cached,
    setelan,
    terburukUsd: terburuk,
    dasarPlafon,
    reservasi: input.live ? idReservasi(orderId, item) : null,
  };
  const tertulis = await tulisPercobaan(db, {
    orderId,
    live: input.live,
    provider: PENYEDIA[setelan.klien],
    coba,
    now: deps.now(),
  });
  if (!tertulis.ok && tertulis.sebab === "uang" && langkahTambahan(l))
    return lewati(tertulis.terpakaiUsd);
  if (!tertulis.ok)
    return tertulis.sebab === "uang"
      ? tunggu(
          "emas_batas",
          `Pencatat biaya menolak cadangan USD ${usdNaik(terburuk)} untuk langkah ${p.langkah}. Pesanan ini sudah memakai USD ${usdNaik(tertulis.terpakaiUsd)} dari batas USD ${BATAS_ORDER_EMAS_USD.toFixed(2)}, jadi langkah itu tidak dijalankan.`,
          p.langkah,
          { terburukUsd: terburuk, terpakaiUsd: tertulis.terpakaiUsd },
        )
      : tunggu(
          "order_refused",
          `Pencatat biaya menolak langkah ${p.langkah}. Pesanan ini tidak sedang menyusun laporan, sedang menunggu, atau sudah lewat tenggat.`,
          p.langkah,
        );

  // The call. Nothing it throws leaves this step.
  const started = deps.now().getTime();
  let jawaban: Terima | null = null;
  let galat: unknown = null;
  try {
    // Inside the order's scope, so the client can claim the attempt's
    // reservation in the ledger before it sends (`claimCallerReserved`).
    jawaban = await withOrderSpend({ db, orderId, now: deps.now }, () =>
      kirim(
        deps.klien,
        { ...p, ...call },
        setelan,
        coba.reservasi ? { id: coba.reservasi, boundUsd: terburuk } : null,
      ),
    );
  } catch (error) {
    galat = error;
  }
  const ms = deps.now().getTime() - started;
  // A stream that broke after its bill was read carries what broke it.
  const sebabAsli =
    galat instanceof BilledResponseError && galat.cause instanceof Error
      ? galat.cause
      : galat;
  const waktuHabis =
    !jawaban &&
    sebabAsli instanceof Error &&
    (NAMA_WAKTU_HABIS.has(sebabAsli.name) || ms >= setelan.timeoutMs - 1_000);
  // Nothing left the Worker: the reservation is released to 0.
  const belumTerkirim = galat instanceof CallNotSentError;
  // A cost the client knows: with the answer, or with an unusable response
  // whose bill it had read (Astra on #290, third look, point 5).
  const tagihan: { costUsd: number; costBilled: boolean } | null =
    jawaban ??
    (galat instanceof BilledResponseError
      ? { costUsd: galat.costUsd, costBilled: galat.costBilled }
      : null);
  // Only what the provider billed is called billed; a cost with no bill
  // keeps the worst case (review 290-N6).
  const dariTagihan =
    !!tagihan &&
    tagihan.costBilled &&
    biayaDicatat(tagihan.costUsd, terburuk) === tagihan.costUsd;
  // A bill above the ceiling is booked whole, and flagged (290b-N1).
  const lewatPlafon = dariTagihan && tagihan!.costUsd > terburuk;
  let saved: JawabanTersimpan | null = jawaban
    ? { text: jawaban.text, cut: jawaban.cut, meta: jawaban.meta }
    : null;
  let teksGalat = galat
    ? galat instanceof Error
      ? `${galat.name}: ${galat.message}`.slice(0, 300)
      : String(galat).slice(0, 300)
    : null;
  const hasil = (): BodyHasil => ({
    langkah: p.langkah,
    nomor,
    build,
    kunci: kunci.kunci,
    jawaban: saved,
    sebab: saved ? sebabTolak(l, saved) : "gagal",
    galat: teksGalat,
    waktuHabis,
    biayaUsd: dariTagihan ? tagihan!.costUsd : belumTerkirim ? 0 : terburuk,
    dariTagihan,
    belumTerkirim,
    lewatPlafon,
    ms,
    lewatTarget: ms > WAKTU_EMAS.targetMs,
    tembolok: jawaban?.tembolok ?? null,
  });
  let body = hasil();
  if (!muatSatuBaris(body)) {
    // Never saved cut: a failed try, its cost booked all the same.
    teksGalat = `jawaban terlalu panjang untuk satu baris D1 (${saved?.text.length ?? 0} karakter); tidak disimpan`;
    saved = null;
    body = { ...hasil(), jawaban: null, sebab: "gagal" };
  }
  await simpanHasil(db, {
    orderId,
    live: input.live,
    hasil: body,
    now: deps.now(),
  });
  if (body.lewatPlafon)
    return tunggu(
      "emas_lewat_plafon",
      alasanLewatPlafon(sebutCoba({ coba }), body.biayaUsd, terburuk),
      null,
      { tagihanUsd: body.biayaUsd, plafonUsd: terburuk },
    );
  return {
    kind: "progress",
    did: `${JENIS_EMAS.hasil} ${item}${body.sebab ? ` (${body.sebab})` : ""}${body.lewatTarget ? " lewat 192 detik" : ""}`,
  };
}

/**
 * One call through its role's client, as the runner's `modelNyata` makes
 * it (`resep-emas.ts` at 31c9d99): the investigator and the editor through
 * the analyst client, the material in the one-hour cache; the writer
 * through the chat client, streamed, at the writer's effort. A live
 * order's client reserves nothing: it claims the attempt's own ledger row,
 * then sends (`claimCallerReserved`). Every answer
 * carries what the provider reported, with `stop` always there (null when
 * the provider gave none), so a stream that closed with no finish reason
 * is seen as one, fresh or read back.
 */
async function kirim(
  klien: DepsEmas["klien"],
  p: IsiPanggilan & {
    maxTokens: number;
    timeoutMs: number;
    cacheWarm: boolean;
  },
  s: SetelanTercatat,
  /** The attempt's own ledger row (a live order); null: none. */
  cadangan: CallerReserved | null,
): Promise<Terima> {
  const reserved = cadangan ? { reserved: cadangan } : {};
  if (s.klien === "analyst") {
    const r = await klien.analyst({ ...argumenAnalyst(p, s), ...reserved });
    return {
      text: r.text,
      costUsd: r.costUsd,
      costBilled: r.costBilled === true,
      cut: r.cut,
      meta: { ...r.meta, stop: r.meta?.stop ?? null },
      tembolok: r.tembolok
        ? {
            baca: hitungToken(r.tembolok.baca),
            tulis: hitungToken(r.tembolok.tulis),
          }
        : null,
    };
  }
  try {
    const r = await klien.chat({ ...argumenChat(p, s), ...reserved });
    return {
      text: r.text,
      costUsd: r.costUsd,
      costBilled: r.costBilled === true,
      cut: !!r.cut,
      meta: { ...r.meta, stop: r.meta?.stop ?? null },
      tembolok: null,
    };
  } catch (error) {
    // Thinking used the whole allowance: a cut answer, billed.
    if (error instanceof EmptyCutAnswerError)
      return {
        text: "",
        costUsd: error.costUsd,
        costBilled: error.costBilled === true,
        cut: true,
        meta: { ...error.meta },
        tembolok: null,
      };
    throw error;
  }
}

/** A saved report, checked whole (`bacaLaporan`): waits when its records
 * do not hold together, or when READY held it; else it waits for review. */
function laporanSelesai(
  v: Awaited<ReturnType<typeof bacaLaporan>>,
  tunggu: Tunggu,
): Promise<HasilLangkahEmas> | HasilLangkahEmas {
  if (!v.ok)
    return tunggu(
      "emas_laporan_beda",
      `Catatan laporan yang tersimpan tidak cocok satu sama lain (${v.alasan}), jadi laporan itu tidak dipakai.`,
    );
  if (v.laporan.laporan.status === "TERHENTI")
    return tunggu("report_held", v.laporan.laporan.alasan.join("; "));
  return { kind: "report_done" };
}

/**
 * The finished run, saved in one D1 batch (`simpanLaporan`): the report's
 * body and its appendix as two records, the fact checker's flags (never a
 * hold: saved cut and marked when too long), and the summary the review
 * card reads (status, what READY found, the warnings of a correction or
 * editor that did not run, each call's cost and time, the hashes of the
 * body and the appendix), each naming the build. Then read back and
 * checked whole, as anywhere else. A report READY holds waits for Yasir
 * as `report_held`; one it passes is `report_done`.
 */
async function rakitDanSimpan(
  deps: DepsEmas,
  input: {
    orderId: string;
    h: HasilUrutan;
    build: string;
    bahanSha: string;
    tunggu: Tunggu;
  },
): Promise<HasilLangkahEmas> {
  const { db } = deps;
  const { orderId, h, build } = input;
  if (!h.laporan || !h.status || !h.suntingan || !h.cek)
    throw new Error("Urutan selesai tanpa laporan.");
  const isi = { build, judul: h.laporan.title, teks: h.laporan.isi };
  const lampiran = { build, teks: h.laporan.lampiran };
  if (![isi, lampiran].every(muatSatuBaris))
    return input.tunggu(
      "emas_terlalu_panjang",
      "Isi laporan atau lampirannya terlalu panjang untuk disimpan utuh, jadi tidak disimpan terpotong.",
    );
  const cek = cekUntukSimpan(build, h.cek);
  const c = await bacaCatatanEmas(db, orderId);
  const panggilan = h.panggilan.map((l) => {
    const list = (c.percobaan.get(l.panggilan.langkah) ?? []).filter(
      (p) => p.coba.build === build,
    );
    return {
      langkah: l.panggilan.langkah,
      percobaan: list.length,
      biayaUsd: list.reduce(
        (s, p) => s + (p.hasil?.biayaUsd ?? p.coba.terburukUsd),
        0,
      ),
      ms: list.map((p) => p.hasil?.ms ?? null),
      lewatTarget: list.some((p) => p.hasil?.lewatTarget),
    };
  });
  const laporan = {
    build,
    bahanSha: input.bahanSha,
    isiSha: await sha256Hex(isi.teks),
    lampiranSha: await sha256Hex(lampiran.teks),
    status: h.status,
    kurang: h.kurang,
    // What holds the report (the founder, 14 December 2026: only an empty
    // writer's text or a missing appendix); `kurang` holds the warnings.
    tahan: h.tahan,
    alasan: h.alasan,
    peringatan: h.peringatan,
    catatanRakit: h.laporan.catatanRakit,
    gambar: h.gambar,
    koreksiJalan: h.koreksi ? h.koreksi.jalan : null,
    penyunting: h.suntingan.penyunting,
    // PR 6b-3: the extra steps this run skipped because their next try did
    // not fit under the cap, and how many counts code had flagged on the
    // sheet (they stay uncorrected when the correction did not run).
    dilewatiBiaya: h.panggilan
      .map((l) => c.lewati.get(itemLewati(l.panggilan.langkah, build)))
      .filter((w): w is BodyLewati => !!w)
      .map((w) => ({
        langkah: w.langkah,
        nomor: w.nomor,
        terburukUsd: w.terburukUsd,
        terpakaiUsd: w.terpakaiUsd,
      })),
    tandaLembar: h.tandaLembar ? h.tandaLembar.length : null,
    // PR 7a, for the review card's warnings: the pairs the editor and the
    // correction gave that were applied, and those not found in the text.
    pasanganSunting: {
      diterapkan: h.suntingan.pasangan.diterapkan,
      takDitemukan: h.suntingan.pasangan.gagal.length,
    },
    pasanganKoreksi: h.koreksi?.jalan
      ? {
          diterapkan: h.koreksi.diterapkan,
          takDitemukan: h.koreksi.gagal.length,
        }
      : null,
    tanda: h.cek.tanda.length,
    cekDipotong: cek.dipotong,
    panggilan,
  };
  if (!muatSatuBaris(laporan))
    return input.tunggu(
      "emas_terlalu_panjang",
      "Ringkasan laporan terlalu panjang untuk disimpan utuh, jadi tidak disimpan terpotong.",
    );
  const ada = await adaCatatanLaporan(db, orderId);
  if (ada.length)
    return input.tunggu(
      "emas_laporan_campur",
      `Catatan laporan sudah ada sebelum laporan dirakit (${ada.join(", ")}). Catatan itu tidak ditimpa dan tidak dicampur.`,
    );
  await simpanLaporan(db, {
    orderId,
    laporan: { isi, lampiran, cek, laporan },
    now: deps.now(),
  });
  return laporanSelesai(await bacaLaporan(db, orderId), input.tunggu);
}
