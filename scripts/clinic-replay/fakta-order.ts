/**
 * Spec 032 R-12 (PR E2, E3): a saved order's raw data
 * (`.clinic-fixtures/<id>/`, never in Git) as a `fakta` test order in a
 * fresh local database, taken to its fact book by the same function the
 * engine runs, and the sample model answers stored with the tests
 * (`contoh/<order>/`). Shared by the replay (`fakta-replay.spec.ts`) and
 * the L1 local gate (`lembar.spec.ts`). No provider and no model is called.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import {
  faktaCaseStep,
  RAW_DATA_KINDS,
} from "../../src/lib/clinic-report/fakta-case";
import type { FaktaModels } from "../../src/lib/clinic-report/fakta-report";
import {
  parseClinicIntake,
  type ClinicIntake,
} from "../../src/lib/clinic-report/intake";
import type { NameFormClassifier } from "../../src/lib/clinic-report/name-forms";
import type { ClinicProviders } from "../../src/lib/clinic-report/providers";
import { approveOrder, createOrder } from "../../src/lib/orders/store";
import { openFileD1 } from "../../src/lib/spending/sqlite-d1.test-helper";
import { FIXTURES } from "./load";

export const CONTOH = resolve(process.cwd(), "scripts/clinic-replay/contoh");

/** A sample folder: `pesanan.json` names the order it answers for. */
export type Sample = { dir: string; id: string; nomor: string };

export function samples(): Sample[] {
  if (!existsSync(CONTOH)) return [];
  return readdirSync(CONTOH)
    .map((name) => join(CONTOH, name))
    .filter((dir) => existsSync(join(dir, "pesanan.json")))
    .map((dir) => ({
      dir,
      ...(JSON.parse(readFileSync(join(dir, "pesanan.json"), "utf8")) as {
        id: string;
        nomor: string;
      }),
    }));
}

type Row = {
  item: string;
  body: string;
  cost_usd: number;
  ms: number;
  created_at: string;
};
export function rows(id: string, kind: string): Row[] {
  const file = join(FIXTURES, id, `${kind}.json`);
  return existsSync(file)
    ? (JSON.parse(readFileSync(file, "utf8"))[0].results as Row[])
    : [];
}

/**
 * The sample answers of one order, as the model steps and the name form
 * classifier. Each call is counted. L1 (PR E3) reads `l1-<langkah>.json`
 * (`l1-rencana.json`, `l1-bagian-1.json` … `l1-sintesis.json`); a return
 * with no sample file answers "no change". `override` replaces any L1 file
 * by name (the negative samples).
 */
export function sampleModels(s: Sample, override: Record<string, string> = {}) {
  const calls: string[] = [];
  const sizes: Array<{ langkah: string; masuk: number; keluar: number }> = [];
  const read = (name: string) => readFileSync(join(s.dir, name), "utf8");
  const models: FaktaModels = {
    penyelidik: async ({ langkah, system, user }) => {
      const name = override[langkah] ?? `l1-${langkah}.json`;
      const file = name.startsWith("/") ? name : join(s.dir, name);
      let text: string;
      if (existsSync(file)) {
        text = readFileSync(file, "utf8");
        calls.push(`L1 ${langkah} ${name.split("/").pop()}`);
      } else if (langkah.startsWith("koreksi-")) {
        text = '{"kalimat": {}, "saran": {}}';
        calls.push(`L1 ${langkah} (tanpa berkas: tidak ada koreksi)`);
      } else throw new Error(`Tidak ada jawaban contoh ${name}.`);
      sizes.push({
        langkah,
        masuk: system.length + user.length,
        keluar: text.length,
      });
      return { text, costUsd: 0 };
    },
    // PR E4: L3 reads `naskah.md` (its one rewrite `naskah-ulang.md`, when
    // there is one), L5 `pembaca.json`; `override` replaces either by
    // step name ("naskah", "naskah-ulang", "pembaca"), or gives the text
    // itself with a leading "=" (the negative samples).
    naskah: async ({ langkah, system, user }) => {
      const text = answer(langkah, `${langkah}.md`, "L3");
      prompts[langkah] = `${system}\n\n${user}`;
      sizes.push({
        langkah,
        masuk: system.length + user.length,
        keluar: text.length,
      });
      return { text, costUsd: 0 };
    },
    pembaca: async ({ langkah, system, user }) => {
      const text = answer(langkah, "pembaca.json", "L5");
      prompts[langkah] = `${system}\n\n${user}`;
      sizes.push({
        langkah,
        masuk: system.length + user.length,
        keluar: text.length,
      });
      return { text, costUsd: 0 };
    },
  };
  const prompts: Record<string, string> = {};
  function answer(langkah: string, file: string, tahap: string): string {
    const o = override[langkah];
    if (o?.startsWith("=")) {
      calls.push(`${tahap} ${langkah} (contoh dalam tes)`);
      return o.slice(1);
    }
    const name = o ?? file;
    const path = name.startsWith("/") ? name : join(s.dir, name);
    if (!existsSync(path)) throw new Error(`Tidak ada jawaban contoh ${name}.`);
    calls.push(`${tahap} ${name.split("/").pop()}`);
    return readFileSync(path, "utf8");
  }
  const rule = JSON.parse(read("bentuk-nama.json")) as {
    klinik_ini: string;
  };
  const classify: NameFormClassifier = async ({ candidates }) => {
    calls.push("R-03 bentuk-nama.json");
    const re = new RegExp(rule.klinik_ini, "iu");
    return {
      classes: candidates.map((form) => {
        const m = re.exec(form);
        return m
          ? { form, class: "klinik_ini" as const, name: m[0] }
          : { form, class: "bukan_nama" as const, name: form };
      }),
      costUsd: 0,
    };
  };
  return { models, classify, calls, sizes, prompts };
}

/** Providers that refuse every call: the replay makes none. */
export function noProviders(counter: string[]): ClinicProviders {
  return new Proxy({} as ClinicProviders, {
    get(_t, key) {
      return () => {
        counter.push(String(key));
        throw new Error("no provider call in the replay");
      };
    },
  });
}

/**
 * The saved order as a `fakta` test order in its report half, taken to its
 * fact book by `faktaCaseStep`. Returns the database and a clock that
 * moves one minute a step.
 */
export async function faktaOrderToBook(
  s: Sample,
  classify: NameFormClassifier,
) {
  const d1 = openFileD1(
    join(tmpdir(), `nuave-fakta-${Date.now()}-${Math.random()}.sqlite`),
  );
  const db = d1.db;
  let clock = new Date();
  const now = () => clock;
  const tick = () => (clock = new Date(clock.getTime() + 61_000));
  const saved = JSON.parse(
    readFileSync(join(FIXTURES, s.id, "order.json"), "utf8"),
  )[0].results[0] as { intake_json: string; website: string };
  const intake: ClinicIntake = {
    ...parseClinicIntake(saved.intake_json)!,
    recipe: "fakta" as const,
  };
  const { orderId } = await createOrder(db, {
    email: "pemilik@nuave.test",
    businessName: intake.name,
    website: saved.website,
    mode: "synthetic",
    environment: "production",
    paymentKind: "test",
    limitUsd: 10,
    dailyLimitUsd: 50,
    now: clock,
  });
  await approveOrder(db, {
    orderId,
    environment: "production",
    mode: "synthetic",
    intakeJson: JSON.stringify(intake),
    businessName: intake.name,
    promptIds: [],
    now: clock,
  });
  for (const kind of [...RAW_DATA_KINDS, "brands"])
    for (const r of rows(s.id, kind))
      await db
        .prepare(
          `INSERT INTO clinic_records (order_id, kind, item, body, cost_usd, ms, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
        )
        .bind(orderId, kind, r.item, r.body, 0, 0, r.created_at)
        .run();
  await db
    .prepare("UPDATE orders SET state = 'reporting' WHERE id = ?1")
    .bind(orderId)
    .run();
  const providerCalls: string[] = [];
  const steps: string[] = [];
  for (let i = 0; i < 20; i++) {
    const r = await faktaCaseStep(
      { db, now, providers: noProviders(providerCalls), classify },
      { orderId, intake },
    );
    tick();
    if (!r) break;
    if (r.failed) throw new Error(`case step ${r.did}: ${r.failed}`);
    steps.push(r.did);
  }
  return {
    d1,
    db,
    orderId,
    intake,
    now,
    tick,
    steps,
    providerCalls,
    clockNow: () => clock,
  };
}
