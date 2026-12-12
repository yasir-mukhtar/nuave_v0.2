// @vitest-environment node
/**
 * PR 6b-1, fix round (Astra on #290, point 4): the finished report's four
 * records (body, appendix, flags, summary) are written in one D1 batch,
 * each naming its build, and checked whole wherever they are read back;
 * records that do not hold together make the order wait. The fact
 * checker's flags never hold a report: flags too long for one row are
 * saved cut and marked so. A body too long still waits, uncut.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { MAX_RECORD_CHARS } from "../records";
import { jawabanTiruan } from "./jawaban-tiruan.test-helper";
import { INTAKE_SINTETIS, ORDER_SINTETIS } from "./kasus-sintetis.test-helper";
import { dunia, type Dunia } from "./langkah.test-helper";
import { BATAS_BAIT_BARIS, JENIS_EMAS } from "./percobaan";

const J = jawabanTiruan({ intake: INTAKE_SINTETIS });

const besar = vi.hoisted(() => ({
  isi: false,
  cek: false,
  isiMultibait: false,
  cekMultibait: false,
}));

/** Flags in a script of three bytes a character: under the string-unit
 * check, over D1's limit in bytes (Astra on #290, third look, point 6). */
const TANDA_MULTIBAIT = Array.from({ length: 2_000 }, (_, i) => ({
  jenis: "contoh",
  kalimat: `${i} ${"漢".repeat(400)}`,
}));
const bait = (s: string) => new TextEncoder().encode(s).length;
/** D1 refuses a row over 2,000,000 bytes: the test database does too. */
const BATAS_D1 = 2_000_000;
function batasD1<T extends Dunia["db"]>(db: T): T {
  return {
    ...db,
    prepare(sql: string) {
      const st = db.prepare(sql);
      return {
        bind(...v: unknown[]) {
          const b = st.bind(...v);
          if (!v.some((x) => typeof x === "string" && bait(x) > BATAS_D1))
            return b;
          const gagal = () => {
            throw new Error("D1_ERROR: string or blob too big: SQLITE_TOOBIG");
          };
          return { ...b, run: async () => gagal(), runSync: gagal };
        },
      };
    },
    batch: db.batch.bind(db),
  } as T;
}

vi.mock("./rakit", async (asli) => {
  const m = await asli<typeof import("./rakit")>();
  return {
    ...m,
    rakitLaporan: (...a: Parameters<typeof m.rakitLaporan>) => {
      const r = m.rakitLaporan(...a);
      return besar.isi
        ? { ...r, isi: `${r.isi}\n\n${"x".repeat(1_600_000)}` }
        : besar.isiMultibait
          ? { ...r, isi: `${r.isi}\n\n${"漢".repeat(700_000)}` }
          : r;
    },
  };
});
vi.mock("./cek", async (asli) => {
  const m = await asli<typeof import("./cek")>();
  return {
    ...m,
    cekLaporan: (...a: Parameters<typeof m.cekLaporan>) => {
      // A body padded to 1.6 million characters is never read by the
      // checker here: its flags are beside the point of that test.
      if (besar.isi || besar.isiMultibait)
        return {
          tanda: [],
          takTercek: [],
          ketiadaanTakTercek: [],
          ringkas: {},
        } as unknown as ReturnType<typeof m.cekLaporan>;
      const r = m.cekLaporan(...a);
      if (besar.cekMultibait)
        return { ...r, tanda: TANDA_MULTIBAIT } as unknown as typeof r;
      if (!besar.cek) return r;
      const tanda = Array.from({ length: 20_000 }, (_, i) => ({
        ...(r.tanda[0] ?? {}),
        kalimat: `kalimat ${i} ${"y".repeat(100)}`,
      }));
      return { ...r, tanda } as typeof r;
    },
  };
});

let w: Dunia;
afterEach(() => {
  besar.isi = false;
  besar.cek = false;
  besar.isiMultibait = false;
  besar.cekMultibait = false;
  w?.tutup();
});

const catatan = (w: Dunia) =>
  w
    .rows<{ kind: string }>(
      "SELECT kind FROM clinic_records WHERE order_id = ? AND kind IN ('e-isi', 'e-lampiran', 'e-cek', 'e-laporan') ORDER BY kind",
      ORDER_SINTETIS,
    )
    .map((r) => r.kind);

async function sampaiRakit(w: Dunia) {
  w.jawab = (l) => ({ text: J[l] });
  const steps = await w.jalankan();
  return steps.at(-1)!;
}

describe("the report's four records", () => {
  it("a saved appendix that no longer matches the summary makes the order wait", async () => {
    w = dunia();
    await w.siapkan();
    expect(await sampaiRakit(w)).toMatchObject({ kind: "report_done" });
    w.d1.query(
      "UPDATE clinic_records SET body = json_set(body, '$.teks', 'lain') WHERE order_id = ? AND kind = 'e-lampiran'",
      ORDER_SINTETIS,
    );
    expect(await w.langkah()).toMatchObject({
      kind: "failed",
      code: "emas_laporan_beda",
      alasan:
        "Catatan laporan yang tersimpan tidak cocok satu sama lain (lampiran tidak cocok dengan lampiranSha), jadi laporan itu tidak dipakai.",
    });
  });

  it("a saved body that no longer matches the summary makes the order wait (290b-N3)", async () => {
    w = dunia();
    await w.siapkan();
    expect(await sampaiRakit(w)).toMatchObject({ kind: "report_done" });
    w.d1.query(
      "UPDATE clinic_records SET body = json_set(body, '$.teks', 'lain') WHERE order_id = ? AND kind = 'e-isi'",
      ORDER_SINTETIS,
    );
    expect(await w.langkah()).toMatchObject({
      kind: "failed",
      code: "emas_laporan_beda",
      alasan:
        "Catatan laporan yang tersimpan tidak cocok satu sama lain (isi laporan tidak cocok dengan isiSha), jadi laporan itu tidak dipakai.",
    });
  });

  it("records of two builds make the order wait", async () => {
    w = dunia();
    await w.siapkan();
    await sampaiRakit(w);
    w.d1.query(
      `UPDATE clinic_records SET body = json_set(body, '$.build', '${"b".repeat(40)}') WHERE order_id = ? AND kind = 'e-isi'`,
      ORDER_SINTETIS,
    );
    const r = await w.langkah();
    expect(r).toMatchObject({ code: "emas_laporan_beda" });
    expect(r.kind === "failed" && r.alasan).toMatch(/versi mesin yang berbeda/);
  });

  it("a record of an earlier assembly found before the summary: nothing is written over it or beside it", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l) => ({ text: J[l] });
    // Every call made; the assembly has not run yet.
    for (let i = 0; i < 16; i++) await w.langkah();
    expect(catatan(w)).toEqual([]);
    w.d1.query(
      `INSERT INTO clinic_records (order_id, kind, item, body, cost_usd, ms, created_at)
       VALUES (?, 'e-isi', '', '{"build":"lama","teks":"isi lama"}', 0, 0, '2026-12-02T03:00:00.000Z')`,
      ORDER_SINTETIS,
    );
    expect(await w.langkah()).toMatchObject({
      kind: "failed",
      code: "emas_laporan_campur",
    });
    expect(catatan(w)).toEqual(["e-isi"]);
  });

  it("the four are one write: when one fails, none is saved", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l) => ({ text: J[l] });
    for (let i = 0; i < 16; i++) await w.langkah();
    let sekali = true;
    const db = {
      prepare(sql: string) {
        const st = w.db.prepare(sql);
        return {
          bind(...v: unknown[]) {
            const b = st.bind(...v);
            if (!sekali || v[1] !== JENIS_EMAS.laporan) return b;
            sekali = false;
            const gagal = () => {
              throw new Error("D1 tidak tersedia");
            };
            return { ...b, run: async () => gagal(), runSync: gagal };
          },
        };
      },
      batch: w.db.batch.bind(w.db),
    };
    await expect(w.langkah({ ...w.deps(), db })).rejects.toThrow(
      "D1 tidak tersedia",
    );
    expect(catatan(w)).toEqual([]);
    expect(await w.langkah()).toMatchObject({ kind: "report_done" });
    expect(catatan(w)).toEqual(["e-cek", "e-isi", "e-lampiran", "e-laporan"]);
  });

  it("flags too long for one row never hold a valid report: saved cut, marked, with their counts", async () => {
    w = dunia();
    await w.siapkan();
    besar.cek = true;
    expect(await sampaiRakit(w)).toMatchObject({ kind: "report_done" });
    const cek = w.record<{
      dipotong: boolean;
      cek: { jumlah: { tanda: number }; tanda: unknown[] };
    }>(JENIS_EMAS.cek)!;
    expect(cek.dipotong).toBe(true);
    expect(cek.cek.jumlah.tanda).toBe(20_000);
    expect(cek.cek.tanda.length).toBeGreaterThan(0);
    expect(cek.cek.tanda.length).toBeLessThan(20_000);
    expect(
      w.record<{ cekDipotong: boolean; tanda: number }>(JENIS_EMAS.laporan),
    ).toMatchObject({ cekDipotong: true, tanda: 20_000 });
  });

  it("a body too long for one row waits, and is never saved cut", async () => {
    w = dunia();
    await w.siapkan();
    besar.isi = true;
    expect(await sampaiRakit(w)).toMatchObject({
      kind: "failed",
      code: "emas_terlalu_panjang",
    });
    expect(catatan(w)).toEqual([]);
  }, 30_000);
});

describe("a row's size is its UTF-8 bytes (Astra on #290, third look, point 6)", () => {
  it("multibyte flags under the string-unit check but over the byte limit are saved cut and marked; the four records are written", async () => {
    const utuh = JSON.stringify({
      build: "b",
      dipotong: false,
      cek: { tanda: TANDA_MULTIBAIT },
    });
    // Under the old check in string units, over D1's limit in bytes.
    expect(utuh.length).toBeLessThan(MAX_RECORD_CHARS);
    expect(bait(utuh)).toBeGreaterThan(BATAS_D1);
    w = dunia();
    await w.siapkan();
    const deps = w.deps;
    w.deps = () => ({ ...deps(), db: batasD1(w.db) });
    besar.cekMultibait = true;
    expect(await sampaiRakit(w)).toMatchObject({ kind: "report_done" });
    expect(catatan(w)).toEqual(["e-cek", "e-isi", "e-lampiran", "e-laporan"]);
    const [row] = w.rows<{ body: string }>(
      "SELECT body FROM clinic_records WHERE order_id = ? AND kind = 'e-cek'",
      ORDER_SINTETIS,
    );
    expect(bait(row.body)).toBeLessThanOrEqual(BATAS_BAIT_BARIS);
    const cek = JSON.parse(row.body) as {
      dipotong: boolean;
      cek: { jumlah: { tanda: number }; tanda: unknown[] };
    };
    expect(cek.dipotong).toBe(true);
    expect(cek.cek.jumlah.tanda).toBe(2_000);
    expect(cek.cek.tanda.length).toBeGreaterThan(0);
    expect(cek.cek.tanda.length).toBeLessThan(2_000);
    expect(
      w.record<{ cekDipotong: boolean; tanda: number }>(JENIS_EMAS.laporan),
    ).toMatchObject({ cekDipotong: true, tanda: 2_000 });
  });

  it("a multibyte body under the string-unit check but over the byte limit waits, uncut, and nothing is written", async () => {
    w = dunia();
    await w.siapkan();
    const deps = w.deps;
    w.deps = () => ({ ...deps(), db: batasD1(w.db) });
    besar.isiMultibait = true;
    expect(await sampaiRakit(w)).toMatchObject({
      kind: "failed",
      code: "emas_terlalu_panjang",
    });
    expect(catatan(w)).toEqual([]);
  }, 30_000);
});
