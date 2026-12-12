/**
 * Test-only: a gold recipe order in a local SQLite D1, reporting, with its
 * case frozen (the synthetic "Melati Dental" order of
 * `kasus-sintetis.test-helper.ts`, no real clinic), fake analyst and chat
 * clients that answer by step, and a loop that runs `langkahEmas` one step
 * at a time, as the cron would. No model is called and nothing is paid.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { openFileD1 } from "../../spending/sqlite-d1.test-helper";
import { usdToUnits } from "../../spending/spend-ledger";
import { clinicIntakeJson } from "../intake";
import { claimCallerReserved, type ClinicProviders } from "../providers";
import {
  INTAKE_SINTETIS,
  MULAI_SINTETIS,
  ORDER_SINTETIS,
  simpanBeku,
} from "./kasus-sintetis.test-helper";
import type { BarisKasus, JenisKasus } from "./kasus";
import { langkahEmas, type DepsEmas, type HasilLangkahEmas } from "./langkah";

export const BUILD_A = "a".repeat(40);
/** One step's result, with the calls it made. */
export type Langkah = HasilLangkahEmas & { calls: number };
export const BUILD_B = "b".repeat(40);

/** What a fake client answers for one try of one step. */
export type Respon = {
  text?: string;
  cut?: boolean;
  /** The provider's finish reason; null: none (a stream closed mid-answer).
   * Default: the role client's ordinary end. */
  stop?: string | null;
  /** What the provider billed. Default: USD 0.05 for the analyst, 0.01
   * for the chat client (the 8 December penulis calls were about 0.01 to
   * 0.02 each), both under every ceiling. */
  costUsd?: number;
  /** No bill came back with the answer (the cost is the caller's bound). */
  tanpaTagihan?: true;
  /** Thrown instead of answering (after `ms`). */
  lempar?: unknown;
  /** How long the call takes on the test clock (default 30 seconds). */
  ms?: number;
  /** Never answers: the worker dies with the call in flight. */
  gantung?: true;
};

/** One call a fake client received. */
export type Dikirim = {
  klien: "analyst" | "chat";
  langkah: string;
  ke: number;
  call: Record<string, unknown> & {
    system?: string;
    cached?: string;
    user: string;
    maxTokens: number;
    timeoutMs?: number;
    reserved?: { id: string; boundUsd: number };
  };
};

/** A test order and its world. `mode` synthetic writes no ledger row. */
export function dunia(
  opsi: {
    mode?: "live" | "synthetic";
    holdUsd?: number;
    ubah?: (jenis: JenisKasus, rows: BarisKasus[]) => BarisKasus[];
  } = {},
) {
  const dir = mkdtempSync(join(tmpdir(), "nuave-emas-langkah-"));
  const d1 = openFileD1(join(dir, "emas.sqlite"));
  let jam = new Date("2026-12-02T03:00:00.000Z");
  let tertutup = false;
  let tandaGantung: ((d: Dikirim) => void) | null = null;
  const w = {
    d1,
    db: d1.db,
    orderId: ORDER_SINTETIS,
    now: () => jam,
    majukan: (ms: number) => {
      jam = new Date(jam.getTime() + ms);
    },
    dikirim: [] as Dikirim[],
    /** The answer of each try; default: a short finished text. */
    jawab: (langkah: string, ke: number): Respon => {
      void ke;
      return { text: `jawaban ${langkah}` };
    },
    /** Runs when a call is received, before it answers. */
    sebelum: (d: Dikirim): void => {
      void d;
    },
    build: BUILD_A as string | null,
    async siapkan(): Promise<void> {
      await simpanBeku(d1.db, opsi.ubah);
      const mode = opsi.mode ?? "live";
      await d1.db
        .prepare(
          `INSERT INTO orders
             (id, order_number, payment_kind, email, business_name, website,
              mode, environment, state, created_at, expires_at, started_at,
              deadline_at, intake_json)
           VALUES (?1, 'NV-EMAS1', 'test', 'uji@contoh.test', ?2, ?3, ?4,
                   'production', 'reporting', ?5, ?6, ?5, ?6, ?7)`,
        )
        .bind(
          ORDER_SINTETIS,
          INTAKE_SINTETIS.name,
          INTAKE_SINTETIS.website,
          mode,
          MULAI_SINTETIS,
          "2026-12-31T00:00:00.000Z",
          clinicIntakeJson({
            name: INTAKE_SINTETIS.name,
            website: INTAKE_SINTETIS.website,
            area: INTAKE_SINTETIS.area,
            answers: INTAKE_SINTETIS.answers,
          }),
        )
        .run();
      if (mode === "live")
        await d1.db
          .prepare(
            `INSERT INTO provider_spend (id, day, status, provider, stage,
               reserved_units, held_units, created_at, kind, order_id, test)
             VALUES ('hold-emas', '2026-12-01', 'reserved', 'nuave', 'order_hold',
                     ?1, ?1, ?2, 'order_hold', ?3, 1)`,
          )
          .bind(usdToUnits(opsi.holdUsd ?? 10), MULAI_SINTETIS, ORDER_SINTETIS)
          .run();
    },
    /** Tries of each step so far, over every client made. */
    tries: new Map<string, number>(),
    klien(): Pick<ClinicProviders, "analyst" | "chat"> {
      const tries = w.tries;
      const jalan = async (
        klien: "analyst" | "chat",
        call: Dikirim["call"] & { purpose: string },
      ) => {
        const langkah = call.purpose.replace(/^resep-/, "");
        // As the live clients do: a caller's reservation is claimed, in
        // the ledger's sight, before anything is sent.
        if (call.reserved)
          await claimCallerReserved(
            call.reserved,
            klien === "analyst" ? "anthropic" : "cheaper-inference",
            0,
          );
        const ke = (tries.get(langkah) ?? 0) + 1;
        tries.set(langkah, ke);
        const d: Dikirim = { klien, langkah, ke, call };
        w.dikirim.push(d);
        w.sebelum(d);
        const r = w.jawab(langkah, ke);
        if (r.gantung) {
          tandaGantung?.(d);
          tandaGantung = null;
          return new Promise<never>(() => {});
        }
        w.majukan(r.ms ?? 30_000);
        if (r.lempar !== undefined) throw r.lempar;
        return {
          text: r.text ?? "",
          costUsd: r.tanpaTagihan
            ? (call.reserved?.boundUsd ?? 0)
            : (r.costUsd ?? (klien === "chat" ? 0.01 : 0.05)),
          // As the live clients say it for a caller holding its row.
          ...(call.reserved ? { costBilled: !r.tanpaTagihan } : {}),
          cut: r.cut ?? false,
          meta: {
            model: "palsu",
            inputTokens: 1_000,
            outputTokens: 500,
            stop:
              r.stop === undefined
                ? klien === "analyst"
                  ? "end_turn"
                  : "stop"
                : r.stop,
          },
        };
      };
      return {
        analyst: (call) => jalan("analyst", call as never),
        chat: (call) => jalan("chat", call as never),
      };
    },
    deps(): DepsEmas {
      return { db: d1.db, now: w.now, klien: w.klien(), build: w.build };
    },
    /** One step, as one cron tick; the clock moves a minute after it. */
    async langkah(deps: DepsEmas = w.deps()): Promise<Langkah> {
      const before = w.dikirim.length;
      const r = await langkahEmas(deps, {
        orderId: ORDER_SINTETIS,
        intake: INTAKE_SINTETIS,
      });
      w.majukan(61_000);
      return { ...r, calls: w.dikirim.length - before };
    },
    /**
     * One step whose call never answers: resolves once the client has
     * received that call, so the step is parked on it for good and touches
     * the database no more. It waits for the call itself, never for a fixed
     * time, so a slow machine cannot end the test (and close the database)
     * while the step is still on its way to the send.
     */
    async langkahGantung(): Promise<Dikirim> {
      const sampai = new Promise<Dikirim>((r) => {
        tandaGantung = r;
      });
      const step = w.langkah();
      // A step that ends before any call hangs is a test error; report it.
      return Promise.race([
        sampai,
        step.then((r) => {
          throw new Error(
            `langkah selesai tanpa panggilan gantung: ${JSON.stringify(r)}`,
          );
        }),
      ]);
    },
    /** Steps until one is not progress (or `max`). */
    async jalankan(max = 60): Promise<Langkah[]> {
      const out: Langkah[] = [];
      for (let i = 0; i < max; i++) {
        const r = await w.langkah();
        out.push(r);
        if (r.kind !== "progress") break;
      }
      return out;
    },
    rows<T = Record<string, unknown>>(
      sql: string,
      ...v: Array<string | number>
    ): T[] {
      return d1.query<T>(sql, ...v);
    },
    record<T>(kind: string, item = ""): T | null {
      const r = d1.query<{ body: string }>(
        "SELECT body FROM clinic_records WHERE order_id = ? AND kind = ? AND item = ?",
        ORDER_SINTETIS,
        kind,
        item,
      )[0];
      return r ? (JSON.parse(r.body) as T) : null;
    },
    tutup(): void {
      if (tertutup) return;
      tertutup = true;
      d1.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
  return w;
}

export type Dunia = ReturnType<typeof dunia>;
