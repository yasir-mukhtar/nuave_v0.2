// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { openFileD1 } from "../../spending/sqlite-d1.test-helper";
import { caseFingerprint, FrozenCaseError } from "../fakta-case";
import { MAX_RECORD_CHARS, putRecord } from "../records";
import { bahanPenyelidik } from "./bahan";
import {
  bodyTerpotong,
  BuktiTerpotongError,
  JENIS_KASUS,
  kasusDariBaris,
  kasusDariBeku,
  TanpaBentukNamaError,
  urutSimpan,
  type BarisKasus,
  type JenisKasus,
} from "./kasus";
import {
  BARIS_SINTETIS,
  barisSintetis,
  barisTanpaChatgpt,
  INTAKE_SINTETIS,
  MULAI_SINTETIS,
  ORDER_SINTETIS,
} from "./kasus-sintetis.test-helper";

// PR 6a-1 of the gold recipe port: one case, whether its records come from
// an export folder or from the engine's frozen case in D1. Synthetic order.

const dariBaris = (
  ubah: (jenis: JenisKasus, rows: BarisKasus[]) => BarisKasus[] = (_j, r) => r,
) =>
  kasusDariBaris({
    orderId: ORDER_SINTETIS,
    intake: INTAKE_SINTETIS,
    baris: (jenis) => ubah(jenis, barisSintetis(jenis)),
  });

/** A body as `putRecord` saves one too long for D1. */
const potong = (body: string) =>
  JSON.stringify({ cut: true, start: body.slice(0, 40) });

describe("the case from records", () => {
  it("reads every raw kind and computes the fact book and the search index again", () => {
    const k = dariBaris();
    expect(k.questions.map((q) => q.code)).toEqual([
      "T1",
      "T3",
      "P1",
      "N1",
      "N2",
    ]);
    expect(k.chatgpt).toHaveLength(10);
    expect(k.google).toHaveLength(10);
    expect(k.chatgpt.filter((a) => a.result === null)).toHaveLength(2);
    // A page listed with no saved read is a failed read.
    expect(k.pages.map((p) => p.markdown === null)).toEqual([
      false,
      false,
      false,
      false,
      false,
      true,
    ]);
    expect(k.profiles.map((p) => p.name)).toEqual([
      "Melati Dental",
      "Klinik Kenanga",
      "Senyum Sehat",
    ]);
    expect(k.siteMap).toHaveLength(4);
    expect(Object.keys(k.parsed).sort()).toEqual([
      "chatgpt-P1-1",
      "chatgpt-T1-1",
      "google-P1-1",
    ]);
    expect(k.book.facts["chatgpt.T3.tidak_terambil"]).toMatchObject({
      x: 2,
      y: 2,
    });
    expect(k.index.kind).toBe("search-index");
    // The first answer asked, the first page read, the days in Jakarta
    // time: 17:30 UTC on 1 December is 2 December there.
    expect(k.askedAt.toISOString()).toBe("2026-12-01T02:00:00.000Z");
    expect(k.readAt.toISOString()).toBe("2026-12-01T03:01:00.000Z");
    expect(k.hariTanya).toEqual(["1 Desember 2026", "2 Desember 2026"]);
  });

  it("counts with the stored name forms; an older export with none falls back to the brand step's pattern", () => {
    // Only from an export (the runner and the checker on older orders):
    // the engine's case refuses an order with no name forms record
    // (`kasusDariBeku`).
    const k = dariBaris();
    expect(k.bentukNamaDari).toBe("catatan bentuk nama");
    expect(k.own.forms).toHaveLength(2);
    const lama = dariBaris((jenis, rows) =>
      jenis === "name-forms" ? [] : rows,
    );
    expect(lama.nameForms).toBeNull();
    expect(lama.bentukNamaDari).toBe("pola merek");
    expect(lama.own).toEqual({
      brand: "Melati Dental",
      forms: ["melati\\s*dental"],
    });
  });

  it("asks for the raw kinds only: no report-half record, no stored fact book or pack", () => {
    const asked: string[] = [];
    kasusDariBaris({
      orderId: ORDER_SINTETIS,
      intake: INTAKE_SINTETIS,
      baris: (jenis) => {
        asked.push(jenis);
        return barisSintetis(jenis);
      },
    });
    expect([...new Set(asked)].sort()).toEqual([...JENIS_KASUS].sort());
    for (const kind of JENIS_KASUS)
      expect(kind).not.toMatch(
        /^(f-|r-|report|draft|fix|check|pack|units|fact-book|recipe-evidence)/,
      );
  });

  it("puts every kind in one order, whatever order the rows come in: saved time, then item, then body", () => {
    const t = "2026-12-01T02:00:00.000Z";
    const rows: BarisKasus[] = [
      { item: "T1-2", body: "b", created_at: t },
      { item: "T1-1", body: "z", created_at: t },
      { item: "T1-1", body: "a", created_at: t },
      { item: "T1-3", body: "c", created_at: "2026-12-01T01:59:59.999Z" },
    ];
    const want = [
      ["T1-3", "c"],
      ["T1-1", "a"],
      ["T1-1", "z"],
      ["T1-2", "b"],
    ];
    for (const given of [rows, [...rows].reverse()])
      expect(urutSimpan(given).map((r) => [r.item, r.body])).toEqual(want);
  });

  it("refuses an order with no questions or no brand list", () => {
    expect(() =>
      dariBaris((jenis, rows) => (jenis === "brands" ? [] : rows)),
    ).toThrow("tidak punya pertanyaan atau daftar merek");
  });
});

// `records.ts`: a body longer than D1 keeps is saved as
// {"cut":true,"start":…}. Read as whole, a cut answer would count as a
// failed one, a cut page as one that failed to open: the numbers would
// change with no trace.
describe("a record saved cut is never read as whole", () => {
  it("knows the stand-in `putRecord` writes, and nothing else", () => {
    expect(bodyTerpotong(potong("x".repeat(100)))).toBe(true);
    expect(bodyTerpotong(JSON.stringify({ result: { markdown: "a" } }))).toBe(
      false,
    );
    // A real body that happens to carry the same keys and more.
    expect(
      bodyTerpotong(JSON.stringify({ cut: true, start: "a", url: "b" })),
    ).toBe(false);
    expect(bodyTerpotong('{"cut":true,"start":')).toBe(false);
  });

  // Every kind the case reads, one record each: the last row of the kind
  // (for most, its only one). Review 121, 287-N4: a cut `recipe-pages`
  // would silently drop every read page, a cut `site-map` empty the map.
  it.each(
    JENIS_KASUS.map((kind): [JenisKasus, string] => [
      kind,
      barisSintetis(kind).at(-1)!.item,
    ]),
  )("refuses the case when a %s record is cut, naming it", (kind, item) => {
    const call = () =>
      dariBaris((jenis, rows) =>
        jenis === kind
          ? rows.map((r) =>
              r.item === item ? { ...r, body: potong(r.body) } : r,
            )
          : rows,
      );
    expect(call).toThrow(BuktiTerpotongError);
    try {
      call();
    } catch (e) {
      expect((e as BuktiTerpotongError).terpotong).toEqual([
        { jenis: kind, item },
      ]);
      expect((e as Error).message).toContain(kind);
    }
  });

  it("checks every kind it reads", () => {
    for (const kind of JENIS_KASUS) expect(BARIS_SINTETIS).toHaveProperty(kind);
  });
});

// Review 121, 287-N4 and 287-N8: an order with no ChatGPT answer saved
// counts its answers as asked when the order started, never "now".
describe("an order with no ChatGPT answer", () => {
  it("is asked when the order started; its days are Google's", () => {
    const k = kasusDariBaris({
      orderId: ORDER_SINTETIS,
      intake: INTAKE_SINTETIS,
      startedAt: MULAI_SINTETIS,
      baris: barisTanpaChatgpt,
    });
    expect(k.chatgpt).toEqual([]);
    expect(k.google).toHaveLength(10);
    expect(k.askedAt.toISOString()).toBe(MULAI_SINTETIS);
    expect(k.hariTanya).toEqual(["1 Desember 2026", "2 Desember 2026"]);
    expect(bahanPenyelidik(k).cached).toContain(
      "- Jawaban ChatGPT dan Google diambil: 2026-12-01\n",
    );
  });
});

describe("the case from the frozen case in D1", () => {
  let dir: string;
  let d1: ReturnType<typeof openFileD1>;
  const now = new Date("2026-12-02T00:00:00.000Z");

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "nuave-emas-kasus-"));
    d1 = openFileD1(join(dir, "kasus.sqlite"));
  });
  afterEach(() => {
    d1.close();
    rmSync(dir, { recursive: true, force: true });
  });

  /** The records saved as the data steps save them; the order given here
   * is not the order they were saved in. */
  async function simpan(
    lewati: (jenis: JenisKasus, r: BarisKasus) => boolean = () => false,
  ) {
    for (const kind of [...JENIS_KASUS].reverse())
      for (const r of [...barisSintetis(kind)].reverse())
        if (!lewati(kind, r))
          await d1.db
            .prepare(
              `INSERT INTO clinic_records
                 (order_id, kind, item, body, cost_usd, ms, created_at)
               VALUES (?1, ?2, ?3, ?4, 0, 0, ?5)`,
            )
            .bind(ORDER_SINTETIS, kind, r.item, r.body, r.created_at)
            .run();
  }
  const bekukan = async () =>
    putRecord(d1.db, {
      orderId: ORDER_SINTETIS,
      kind: "case-frozen",
      body: await caseFingerprint(d1.db, ORDER_SINTETIS, now),
      now,
    });
  const baca = (startedAt = MULAI_SINTETIS) =>
    kasusDariBeku(d1.db, {
      orderId: ORDER_SINTETIS,
      intake: INTAKE_SINTETIS,
      startedAt,
    });

  // Review 121, 287-N8 (b) and (c): the engine's case needs the order's
  // start and its name forms record, never a silent stand-in.
  it("needs the order's start: with no ChatGPT answer saved, its answers count as asked then", async () => {
    await simpan(
      (kind, r) =>
        kind === "ask-chatgpt" ||
        (kind === "recipe-parse" && r.item.startsWith("chatgpt-")),
    );
    await bekukan();
    const k = await baca();
    expect(k.chatgpt).toEqual([]);
    expect(k.askedAt.toISOString()).toBe(MULAI_SINTETIS);
    expect(k).toEqual(
      kasusDariBaris({
        orderId: ORDER_SINTETIS,
        intake: INTAKE_SINTETIS,
        startedAt: MULAI_SINTETIS,
        baris: barisTanpaChatgpt,
      }),
    );
    await expect(baca("")).rejects.toThrow("tidak punya waktu mulai");
    await expect(baca("bukan waktu")).rejects.toThrow(
      "tidak punya waktu mulai",
    );
    // @ts-expect-error The start is required: no case without it.
    const tanpa: Parameters<typeof kasusDariBeku>[1] = {
      orderId: ORDER_SINTETIS,
      intake: INTAKE_SINTETIS,
    };
    await expect(kasusDariBeku(d1.db, tanpa)).rejects.toThrow(
      "tidak punya waktu mulai",
    );
  });

  it("refuses an order with no name forms record: it never counts with the brand step's pattern", async () => {
    await simpan((kind) => kind === "name-forms");
    await bekukan();
    await expect(baca()).rejects.toThrow(TanpaBentukNamaError);
    await expect(baca()).rejects.toThrow("catatan bentuk nama (name-forms)");
  });

  it("gives the same case as the records do, in the order they were saved", async () => {
    await simpan();
    await bekukan();
    const beku = await baca();
    const baris = dariBaris();
    expect(beku.chatgpt).toEqual(baris.chatgpt);
    expect(beku.google).toEqual(baris.google);
    expect(beku.pages).toEqual(baris.pages);
    expect(beku.book.facts).toEqual(baris.book.facts);
    expect(beku.hariTanya).toEqual(baris.hariTanya);
    expect(beku.askedAt).toEqual(baris.askedAt);
    expect(beku.readAt).toEqual(baris.readAt);
    expect(bahanPenyelidik(beku).cached).toBe(bahanPenyelidik(baris).cached);
  });

  it("refuses a case that was never frozen, and one that changed after the freeze", async () => {
    await simpan();
    await expect(baca()).rejects.toThrow("belum punya kasus beku");
    await bekukan();
    await d1.db
      .prepare(
        `UPDATE clinic_records SET body = ?1
         WHERE order_id = ?2 AND kind = 'ask-google' AND item = 'P1-1'`,
      )
      .bind(JSON.stringify({ result: null }), ORDER_SINTETIS)
      .run();
    await expect(baca()).rejects.toThrow(FrozenCaseError);
  });

  // Review 121, 287-N1: a kind the freeze did not list reads as empty.
  // Saved after the freeze, it must stop the case, never be read as
  // empty.
  it("refuses a case where a kind was first saved after the freeze", async () => {
    await simpan((kind) => kind === "recipe-parse");
    await bekukan();
    // As frozen: no clinic names per answer, and the case holds.
    expect((await baca()).parsed).toEqual({});
    for (const r of barisSintetis("recipe-parse"))
      await putRecord(d1.db, {
        orderId: ORDER_SINTETIS,
        kind: "recipe-parse",
        item: r.item,
        body: JSON.parse(r.body),
        now: new Date("2026-12-02T01:00:00.000Z"),
      });
    await expect(baca()).rejects.toThrow(FrozenCaseError);
    await expect(baca()).rejects.toThrow("(recipe-parse)");
  });

  it("refuses a case whose record `putRecord` saved cut, before anything is built", async () => {
    // A page read past what D1 keeps: `putRecord` saves only its start.
    await simpan(
      (kind, r) => kind === "recipe-page" && r.item.endsWith("/pasang-behel"),
    );
    await putRecord(d1.db, {
      orderId: ORDER_SINTETIS,
      kind: "recipe-page",
      item: "https://melatidental.test/pasang-behel",
      body: {
        url: "https://melatidental.test/pasang-behel",
        markdown: "Behel ".repeat(Math.ceil(MAX_RECORD_CHARS / 6) + 10),
      },
      now: new Date("2026-12-01T03:01:01.000Z"),
    });
    await bekukan();
    await expect(baca()).rejects.toThrow(BuktiTerpotongError);
    await expect(baca()).rejects.toThrow(
      "recipe-page https://melatidental.test/pasang-behel",
    );
  });
});
