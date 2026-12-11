// @vitest-environment node
/**
 * PR 6a-1 of the gold recipe port: every prompt the engine's module
 * (`src/lib/clinic-report/emas/`) builds equals, byte for byte, the prompt
 * the local runner (`resep-emas.ts` at 31c9d99) built from the same
 * inputs, on the exported orders in `.clinic-fixtures/` (never in Git).
 *
 * The reference is the runner's dry rehearsal at 31c9d99 for the order:
 * the latest `<export>/resep-emas/<time>-kering/` whose `biaya.json` names
 * that commit (`npm run clinic:resep-emas -- <order id>` on 31c9d99, no
 * model called). Each of its 16 prompt files is compared with the one this
 * module builds from:
 *
 * - the case built from the export folder (`muatKasus`), and
 * - the case built from the engine's frozen case in D1 (`kasusDariBeku`):
 *   the export's data records in a fresh local database, frozen as the
 *   engine freezes them (`caseFingerprint`).
 *
 * The answers are the runner's dry stand-ins, fed to the module's own
 * sequence (`urutanEmas`). Since PR 6a-2 the module also assembles the
 * writer's sheet and the checker's flags on the sheet; they are compared
 * with the ones the runner's prompts hold. With real answers (a real
 * request line, a flagged sheet), the sequence is compared stage by stage
 * in `emas-rakit.spec.ts`.
 *
 *   CLINIC_REPLAY=1 npx vitest run --config vitest.live-provider.config.ts \
 *     scripts/clinic-replay/emas-prompt.spec.ts
 *
 * `CLINIC_EMAS_SINTETIS_KE=<folder>` writes the synthetic case of
 * `src/lib/clinic-report/emas/prompt.test.ts` as an export folder there, so
 * its pinned hashes can be made again with the runner at 31c9d99.
 */
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { bahanPenyelidik } from "../../src/lib/clinic-report/emas/bahan";
import {
  berkasPrompt,
  masukanDariPrompt,
  masukanGladi,
  panggilanGladi,
} from "../../src/lib/clinic-report/emas/gladi.test-helper";
import {
  JENIS_KASUS,
  kasusDariBeku,
} from "../../src/lib/clinic-report/emas/kasus";
import {
  BARIS_SINTETIS,
  INTAKE_SINTETIS,
  ORDER_SINTETIS,
} from "../../src/lib/clinic-report/emas/kasus-sintetis.test-helper";
import { caseFingerprint } from "../../src/lib/clinic-report/fakta-case";
import { putRecord } from "../../src/lib/clinic-report/records";
import { openFileD1 } from "../../src/lib/spending/sqlite-d1.test-helper";
import { bacaJenis, muatKasus } from "./kasus-ekspor";
import { FIXTURES } from "./load";

/** The runner's commit whose rehearsal is the reference. */
const KOMIT_PELARI = "31c9d99745072c5e58ccde181625fe42afb2cdee";
/** Nirmala (AC-07) and Orange (a thin case: no services, no pages read). */
const PESANAN = [
  "70bd8f53feca367a204fbf4fa5c35ef9",
  "849d94f1f2c5860f402aeaaf3abad841",
];

const run = process.env.CLINIC_REPLAY === "1" ? describe : describe.skip;

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** The latest dry rehearsal of the runner at `KOMIT_PELARI`, or null. */
function gladiAcuan(id: string): string | null {
  const dir = join(FIXTURES, id, "resep-emas");
  if (!existsSync(dir)) return null;
  const found = readdirSync(dir)
    .filter((d) => d.endsWith("-kering"))
    .sort()
    .reverse()
    .find((d) => {
      const f = join(dir, d, "biaya.json");
      return (
        existsSync(f) &&
        (JSON.parse(readFileSync(f, "utf8")) as { commit?: string }).commit ===
          KOMIT_PELARI
      );
    });
  return found ? join(dir, found) : null;
}

/** The export's data records in a fresh local D1, frozen as the engine
 * freezes them; the case read back through the fingerprint. */
async function kasusDariEksporBeku(dir: string, id: string) {
  const tmp = mkdtempSync(join(tmpdir(), "nuave-emas-beku-"));
  const d1 = openFileD1(join(tmp, "beku.sqlite"));
  try {
    const order = bacaJenis(dir, "order")[0] as unknown as {
      intake_json: string;
      started_at?: string;
    };
    for (const kind of JENIS_KASUS)
      for (const r of bacaJenis(dir, kind))
        await d1.db
          .prepare(
            `INSERT INTO clinic_records
               (order_id, kind, item, body, cost_usd, ms, created_at)
             VALUES (?1, ?2, ?3, ?4, 0, 0, ?5)`,
          )
          .bind(id, kind, r.item, r.body, r.created_at)
          .run();
    const now = new Date("2026-12-11T00:00:00.000Z");
    await putRecord(d1.db, {
      orderId: id,
      kind: "case-frozen",
      body: await caseFingerprint(d1.db, id, now),
      now,
    });
    return await kasusDariBeku(d1.db, {
      orderId: id,
      intake: muatKasus(dir, id).intake,
      startedAt: order.started_at,
    });
  } finally {
    d1.close();
    rmSync(tmp, { recursive: true, force: true });
  }
}

run("PR 6a-1: the module's prompts equal the runner's at 31c9d99", () => {
  for (const id of PESANAN) {
    const dir = join(FIXTURES, id);
    describe.runIf(existsSync(join(dir, "order.json")))(id, () => {
      it("every prompt, from the export folder and from the frozen case in D1", async () => {
        const acuan = gladiAcuan(id);
        expect(
          acuan,
          `tidak ada gladi pelari pada ${KOMIT_PELARI.slice(0, 7)} di ${dir}/resep-emas (jalankan npm run clinic:resep-emas -- ${id} pada commit itu)`,
        ).not.toBeNull();
        const files = readdirSync(join(acuan!, "prompt")).sort();
        const baca = (f: string) =>
          readFileSync(join(acuan!, "prompt", f), "utf8");
        const masukan = masukanDariPrompt({
          koreksi: baca(files.find((f) => f.endsWith("-koreksi-lembar.txt"))!),
          naskahPertama: baca(files.find((f) => f.endsWith("-naskah-1.txt"))!),
        });
        const ekspor = muatKasus(dir, id);
        const beku = await kasusDariEksporBeku(dir, id);
        // One case, whichever way it is read.
        expect(bahanPenyelidik(beku).cached).toBe(
          bahanPenyelidik(ekspor).cached,
        );
        expect(beku.hariTanya).toEqual(ekspor.hariTanya);
        expect(beku.askedAt.toISOString()).toBe(ekspor.askedAt.toISOString());
        expect(beku.readAt.toISOString()).toBe(ekspor.readAt.toISOString());
        for (const [asal, kasus] of [
          ["ekspor", ekspor],
          ["beku", beku],
        ] as const) {
          // PR 6a-2: the module assembles the sheet and its flags itself;
          // they are the ones the runner's prompts hold.
          expect(masukanGladi(kasus)).toEqual(masukan);
          const built = berkasPrompt(panggilanGladi(kasus));
          expect(built.map((b) => b.nama)).toEqual(files);
          const rows = built.map((b) => {
            const ref = baca(b.nama);
            return {
              nama: b.nama,
              sama: ref === b.teks,
              bita: Buffer.byteLength(b.teks),
              sha256: sha(b.teks).slice(0, 16),
              acuan: sha(ref).slice(0, 16),
            };
          });
          console.log(
            `${id.slice(0, 8)} ${asal} (acuan ${acuan!.split("/").pop()}):\n${rows
              .map(
                (r) =>
                  `  ${r.nama.padEnd(24)} ${r.sama ? "SAMA " : "BEDA "} ${String(r.bita).padStart(7)} bita  ${r.sha256}${r.sama ? "" : ` (acuan ${r.acuan})`}`,
              )
              .join("\n")}`,
          );
          for (const r of rows)
            expect(r.sama, `${asal} ${r.nama} berbeda dari acuan`).toBe(true);
        }
      }, 120_000);
    });
  }
});

describe.runIf(!!process.env.CLINIC_EMAS_SINTETIS_KE)(
  "the synthetic case as an export folder",
  () => {
    it("writes it", () => {
      const dir = join(process.env.CLINIC_EMAS_SINTETIS_KE!, ORDER_SINTETIS);
      mkdirSync(dir, { recursive: true });
      const wrap = (rows: unknown[]) =>
        `${JSON.stringify([{ results: rows, success: true }], null, 1)}\n`;
      writeFileSync(
        join(dir, "order.json"),
        wrap([
          {
            id: ORDER_SINTETIS,
            business_name: INTAKE_SINTETIS.name,
            website: INTAKE_SINTETIS.website,
            mode: "synthetic",
            state: "reporting",
            created_at: "2026-12-01T01:00:00.000Z",
            started_at: "2026-12-01T01:00:00.000Z",
            intake_json: JSON.stringify(INTAKE_SINTETIS),
          },
        ]),
      );
      for (const kind of JENIS_KASUS) {
        const rows = BARIS_SINTETIS[kind] ?? [];
        if (rows.length)
          writeFileSync(
            join(dir, `${kind}.json`),
            wrap(
              rows.map((r) => ({
                kind,
                ...r,
                cost_usd: 0,
                ms: 0,
              })),
            ),
          );
      }
      expect(muatKasus(dir, ORDER_SINTETIS).orderId).toBe(ORDER_SINTETIS);
    });
  },
);
