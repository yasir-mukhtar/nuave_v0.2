// @vitest-environment node
/**
 * Gold recipe port, PR 7a, part A: the version of a finished gold recipe
 * report. On the engine of `mesin.test-helper.ts` (the real test entry, the
 * real runner, a local SQLite D1, synthetic stand-ins), then on its four
 * final records rewritten by hand. No model or provider is called.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getCloudflareContext: vi.fn() }));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: mocks.getCloudflareContext,
}));

import { sha256Hex } from "../../orders/link-secret";
import { JUDUL_LAMPIRAN } from "../fakta-rakit";
import { parseClinicIntake } from "../intake";
import { OVERVIEW_MARKER } from "../recipe-report";
import {
  barisVersi,
  catatanLaporan,
  siapDitinjau,
  tulisUlang,
} from "./baca.test-helper";
import { isLampiranV2, isLaporanV2 } from "./dokumen";
import type { Mesin } from "./mesin.test-helper";
import { BATAS_BAIT_BARIS, baitBaris } from "./percobaan";
import { kutipanGambar } from "./rakit";
import {
  bacaanEmas,
  barisPertanyaan,
  bekukanVersi,
  dokumenDitahan,
  dokumenVersi,
  hitungVersi,
  STATUS_SIAP,
} from "./versi";

vi.setConfig({ testTimeout: 60_000 });

let m: Mesin;
afterEach(() => m?.tutup());

async function siap() {
  const w = await siapDitinjau(mocks);
  m = w.m;
  expect((await m.order(w.id))!.release_reason).toBe("report_done");
  return w.id;
}

async function bekukan(id: string) {
  const o = (await m.order(id))!;
  return bekukanVersi(m.db, {
    orderId: id,
    intake: parseClinicIntake(o.intake_json)!,
    startedAt: o.started_at ?? null,
    now: m.now(),
  });
}

async function versi(id: string): Promise<string> {
  const h = await bekukan(id);
  if (!h.ok) throw new Error(h.masalah.join(" "));
  return h.versi.versi;
}

const bodyVersi = (id: string, v: string) =>
  m.record<{
    title: string;
    markdown: string;
    overview: { query: string; paragraphs: string[] } | null;
    pertanyaan: string[];
  }>(id, "e-versi", v)!;

describe("hitungVersi", () => {
  const dasar = {
    title: "Judul",
    markdown: `# Judul\n\n${OVERVIEW_MARKER}\n\n## 1. Jawaban singkat`,
    overview: { query: "q", paragraphs: ["satu", "dua"], highlight: "K" },
    lampiranSha: "a".repeat(64),
  };

  it("is a full SHA-256, the same for the same four things", async () => {
    const v = await hitungVersi(dasar);
    expect(v).toMatch(/^[0-9a-f]{64}$/);
    expect(await hitungVersi(structuredClone(dasar))).toBe(v);
  });

  it.each([
    ["only the title", { title: "Judul lain" }],
    ["only the body", { markdown: `${dasar.markdown}\n` }],
    ["only the appendix", { lampiranSha: "b".repeat(64) }],
    [
      "only the mock-up's question",
      { overview: { ...dasar.overview, query: "r" } },
    ],
    [
      "only the mock-up's text",
      { overview: { ...dasar.overview, paragraphs: ["satu", "tiga"] } },
    ],
    [
      "only the mock-up's highlight",
      { overview: { ...dasar.overview, highlight: "L" } },
    ],
    ["no mock-up", { overview: null }],
  ])("%s changed: another version", async (_nama, ubah) => {
    expect(await hitungVersi({ ...dasar, ...ubah })).not.toBe(
      await hitungVersi(dasar),
    );
  });
});

describe("freezing the version of a finished report", () => {
  it("builds it from the four records once: the body with the marker, the mock-up's object from the frozen answer, the appendix in a row of its own", async () => {
    const id = await siap();
    const l = catatanLaporan(m, id);
    expect(await bacaanEmas(m.db, id)).toMatchObject({
      kind: "siap",
      versi: null,
      masalah: [],
    });
    const sebelum = m.jejak().records;
    const h = await bekukan(id);
    if (!h.ok) throw new Error(h.masalah.join(" "));
    expect(h.baru).toBe(true);
    const v = h.versi;
    expect(v.versi).toMatch(/^[0-9a-f]{64}$/);
    expect(STATUS_SIAP).toContain(v.status);
    // Three rows: the report, the appendix, and which version these
    // records were frozen as.
    expect(m.jejak().records).toBe(sebelum + 3);
    expect(barisVersi(m, id)).toEqual({
      versi: [v.versi],
      lampiran: [v.versi],
    });
    // The report document: the saved pick resolved to its object, and the
    // saved body with the quoted block swapped for the marker.
    expect(isLaporanV2(v.laporan)).toBe(true);
    expect(v.gambar).toMatchObject({ pasang: true, catatan: null });
    expect(v.gambar.id).toBe(
      (l.laporan as unknown as { gambar: { id: string } }).gambar.id,
    );
    expect(v.laporan.markdown.split(OVERVIEW_MARKER)).toHaveLength(2);
    expect(
      v.laporan.markdown.replace(OVERVIEW_MARKER, () =>
        kutipanGambar(v.laporan.overview!),
      ),
    ).toBe(l.isi.teks);
    expect(l.isi.teks).toContain("> **Ringkasan AI Google**");
    expect(v.laporan.markdown).not.toContain("> **Ringkasan AI Google**");
    // The body holds no appendix; the appendix is the saved one, whole.
    expect(v.laporan.markdown).not.toContain(JUDUL_LAMPIRAN);
    expect(v.laporan.appendix.sha256).toBe(await sha256Hex(l.lampiran.teks));
    const lampiran = await dokumenVersi(m.db, {
      orderId: id,
      versi: v.versi,
      dokumen: "lampiran",
    });
    expect(isLampiranV2(lampiran)).toBe(true);
    expect(lampiran).toMatchObject({
      version: v.versi,
      title: l.isi.judul,
      markdown: l.lampiran.teks,
    });
    expect(
      await dokumenVersi(m.db, {
        orderId: id,
        versi: v.versi,
        dokumen: "laporan",
      }),
    ).toEqual(v.laporan);
    // The version is the hash of exactly those four things.
    expect(
      await hitungVersi({
        ...v.laporan,
        lampiranSha: v.laporan.appendix.sha256,
      }),
    ).toBe(v.versi);
    // The order's questions, which the appendix lists, ride along.
    expect(v.pertanyaan).toHaveLength(18);
    for (const q of v.pertanyaan)
      expect(l.lampiran.teks).toContain(`${barisPertanyaan(q)}\n`);

    // Frozen once: a second freeze resolves and writes nothing.
    m.majukan(60_000);
    const lagi = await bekukan(id);
    expect(lagi).toMatchObject({ ok: true, baru: false });
    expect(lagi.ok && lagi.versi).toEqual(v);
    expect(m.jejak().records).toBe(sebelum + 3);
    // Another version is never answered as this one.
    expect(
      await dokumenVersi(m.db, {
        orderId: id,
        versi: "0".repeat(64),
        dokumen: "laporan",
      }),
    ).toBeNull();
  });

  it("the flags are no part of it: other flags, the same version", async () => {
    const id = await siap();
    const v = await versi(id);
    await tulisUlang(m, id, (l) => {
      l.cek = {
        ...l.cek,
        dipotong: true,
        cek: { jumlah: { tanda: 99 }, tanda: [{ kalimat: "lain" }] },
      };
      (l.laporan as Record<string, unknown>).tanda = 99;
      (l.laporan as Record<string, unknown>).cekDipotong = true;
    });
    expect(await versi(id)).toBe(v);
    expect(barisVersi(m, id).versi).toEqual([v]);
  });

  it("only the appendix changed: another version, and the first stays as it was", async () => {
    const id = await siap();
    const v1 = await versi(id);
    const isi1 = bodyVersi(id, v1);
    await tulisUlang(m, id, (l) => {
      l.lampiran.teks = `${l.lampiran.teks}\nSatu baris lagi di lampiran.\n`;
    });
    const v2 = await versi(id);
    expect(v2).not.toBe(v1);
    expect(barisVersi(m, id)).toEqual({ versi: [v1, v2], lampiran: [v1, v2] });
    // The body, the title and the mock-up are the same in both.
    const isi2 = bodyVersi(id, v2);
    expect(isi2.markdown).toBe(isi1.markdown);
    expect(isi2.title).toBe(isi1.title);
    expect(isi2.overview).toEqual(isi1.overview);
    // The first version's rows are untouched, but it is no longer the
    // order's version: nothing of it is read.
    expect(bodyVersi(id, v1)).toEqual(isi1);
    for (const dokumen of ["laporan", "lampiran"] as const) {
      expect(
        await dokumenVersi(m.db, { orderId: id, versi: v1, dokumen }),
      ).toBeNull();
      expect(
        await dokumenVersi(m.db, { orderId: id, versi: v2, dokumen }),
      ).not.toBeNull();
    }
  });

  it("only the title changed: another version", async () => {
    const id = await siap();
    const v1 = await versi(id);
    await tulisUlang(m, id, (l) => {
      l.isi.judul = `${l.isi.judul} (judul lain)`;
    });
    const v2 = await versi(id);
    expect(v2).not.toBe(v1);
    expect(bodyVersi(id, v2).markdown).toBe(bodyVersi(id, v1).markdown);
    expect(bodyVersi(id, v2).overview).toEqual(bodyVersi(id, v1).overview);
    expect(bodyVersi(id, v2).title).toMatch(/\(judul lain\)$/);
  });

  it("only the mock-up's pick changed: another version, and a pick the body does not quote leaves the body as saved", async () => {
    const id = await siap();
    const v1 = await versi(id);
    const pilihan = (
      catatanLaporan(m, id).laporan as unknown as { gambar: { id: string } }
    ).gambar.id;
    // Another AI Overview that showed: the same question, the next round.
    const lain = pilihan.replace(/-(\d+)$/, (_m, n) => `-${Number(n) + 1}`);
    expect(lain).not.toBe(pilihan);
    await tulisUlang(m, id, (l) => {
      (l.laporan as unknown as { gambar: { id: string } }).gambar.id = lain;
    });
    const h = await bekukan(id);
    if (!h.ok) throw new Error(h.masalah.join(" "));
    expect(h.versi.versi).not.toBe(v1);
    // That answer's text is not the block the body quotes, so no object is
    // installed: the body keeps its quoted block, and the report is still
    // a version (the mock-up never holds a report).
    expect(h.versi.gambar).toMatchObject({ id: lain, pasang: false });
    expect(h.versi.gambar.catatan).toMatch(/tidak ditemukan di isi laporan/);
    expect(h.versi.laporan.overview).toBeNull();
    expect(h.versi.laporan.markdown).toBe(catatanLaporan(m, id).isi.teks);
    expect(h.versi.laporan.markdown).not.toContain(OVERVIEW_MARKER);
  });

  it("no pick, or a pick that is no AI Overview: a version without the mock-up's object", async () => {
    const id = await siap();
    await tulisUlang(m, id, (l) => {
      (l.laporan as unknown as { gambar: { id: string | null } }).gambar.id =
        null;
    });
    const tanpa = await bekukan(id);
    expect(tanpa).toMatchObject({
      ok: true,
      versi: { gambar: { id: null, pasang: false, catatan: null } },
    });
    await tulisUlang(m, id, (l) => {
      (l.laporan as unknown as { gambar: { id: string | null } }).gambar.id =
        "C-T1-1";
    });
    const bukan = await bekukan(id);
    expect(bukan).toMatchObject({
      ok: true,
      versi: {
        gambar: {
          id: "C-T1-1",
          pasang: false,
          catatan: "jawaban yang dipilih bukan Ringkasan AI Google",
        },
        laporan: { overview: null },
      },
    });
    // The same title, body and appendix with no mock-up's object: the
    // same content, so the same version, kept in one pair of rows.
    expect(bukan.ok && tanpa.ok && bukan.versi.versi).toBe(
      tanpa.ok && tanpa.versi.versi,
    );
    expect(barisVersi(m, id).versi).toHaveLength(1);
  });
});

describe("records that do not belong together give no report", () => {
  it.each([
    [
      "the flags record is another build's",
      (l: ReturnType<typeof catatanLaporan>) => {
        l.cek.build = "b".repeat(40);
      },
      {},
      /^catatan laporan berasal dari versi mesin yang berbeda$/,
    ],
    [
      "the appendix is another build's",
      (l: ReturnType<typeof catatanLaporan>) => {
        l.lampiran.build = "b".repeat(40);
      },
      {},
      /^catatan laporan berasal dari versi mesin yang berbeda$/,
    ],
    [
      "the body is not the one the summary hashed",
      (l: ReturnType<typeof catatanLaporan>) => {
        l.isi.teks = `${l.isi.teks}\nSatu kalimat yang diselipkan.`;
      },
      { shaLama: true },
      /^isi laporan berubah sesudah dirakit$/,
    ],
    [
      "the appendix is not the one the summary hashed",
      (l: ReturnType<typeof catatanLaporan>) => {
        l.lampiran.teks = `${l.lampiran.teks}\nSatu baris yang diselipkan.`;
      },
      { shaLama: true },
      /^lampiran berubah sesudah dirakit$/,
    ],
  ] as const)("%s", async (_nama, ubah, opsi, alasan) => {
    const id = await siap();
    await tulisUlang(m, id, ubah, opsi);
    const b = await bacaanEmas(m.db, id);
    expect(b.kind).toBe("tidak_cocok");
    expect(b.kind === "tidak_cocok" && b.alasan).toMatch(alasan);
    const h = await bekukan(id);
    expect(h.ok).toBe(false);
    expect(barisVersi(m, id)).toEqual({ versi: [], lampiran: [] });
    // The card says so, and offers nothing to read.
    const card = (await m.kartu(id))!.card;
    expect(card.emas).toMatchObject({ baca: null });
    expect(card.emas!.tidakCocok).toMatch(alasan);
    expect(barisVersi(m, id)).toEqual({ versi: [], lampiran: [] });
    for (const dokumen of ["laporan", "lampiran"])
      expect((await m.kartu(id, "baca", { dokumen }))!.result).toBe(
        "belum_ada",
      );
  });

  it("a record is missing: no report", async () => {
    const id = await siap();
    m.rows(
      "DELETE FROM clinic_records WHERE order_id = ? AND kind = 'e-lampiran'",
      id,
    );
    expect(await bacaanEmas(m.db, id)).toMatchObject({
      kind: "tidak_cocok",
      // A plain sentence: no record kind and no field name (293-N7).
      alasan: "sebagian catatan laporan hilang",
    });
    expect((await bekukan(id)).ok).toBe(false);
    expect((await m.kartu(id))!.card.emas).toMatchObject({ baca: null });
  });

  it("a version frozen for other records is not this report's version", async () => {
    const id = await siap();
    const v1 = await versi(id);
    // The body changes (with its hash): the frozen row no longer belongs.
    await tulisUlang(m, id, (l) => {
      l.isi.teks = `${l.isi.teks}\n\nSatu paragraf lagi.`;
    });
    expect(await bacaanEmas(m.db, id)).toMatchObject({
      kind: "siap",
      versi: null,
    });
    expect(
      await dokumenVersi(m.db, { orderId: id, versi: v1, dokumen: "laporan" }),
    ).toBeNull();
  });

  it("a frozen row changed by hand is never used", async () => {
    const id = await siap();
    const v = await versi(id);
    const row = bodyVersi(id, v);
    m.rows(
      "UPDATE clinic_records SET body = ? WHERE order_id = ? AND kind = 'e-versi'",
      JSON.stringify({ ...row, markdown: `${row.markdown}\nDitambah.` }),
      id,
    );
    expect(await bacaanEmas(m.db, id)).toMatchObject({
      kind: "siap",
      versi: null,
      masalah: [
        "Versi yang tersimpan tidak utuh (isi versi itu berubah sesudah dibekukan).",
      ],
    });
    expect((await bekukan(id)).ok).toBe(false);
    expect(
      await dokumenVersi(m.db, { orderId: id, versi: v, dokumen: "laporan" }),
    ).toBeNull();
  });

  it("a frozen version whose appendix row is gone is no version: the card says so, and neither document is read", async () => {
    const id = await siap();
    const v = await versi(id);
    m.rows(
      "DELETE FROM clinic_records WHERE order_id = ? AND kind = 'e-versi-lampiran'",
      id,
    );
    expect(await bacaanEmas(m.db, id)).toMatchObject({
      kind: "siap",
      versi: null,
      masalah: [
        "Versi yang tersimpan tidak utuh (lampiran versi itu hilang atau berubah).",
      ],
    });
    for (const dokumen of ["laporan", "lampiran"] as const)
      expect(
        await dokumenVersi(m.db, { orderId: id, versi: v, dokumen }),
      ).toBeNull();
    // Nothing is frozen over it, and the card shows no version.
    expect((await bekukan(id)).ok).toBe(false);
    const b = (await m.kartu(id))!.card.emas!.baca!;
    expect(b.versi).toBeNull();
    expect(b.masalahVersi).toEqual([
      "Versi yang tersimpan tidak utuh (lampiran versi itu hilang atau berubah).",
    ]);
    // The same when the row is there with another appendix's hash.
    m.rows(
      "INSERT INTO clinic_records (order_id, kind, item, body, cost_usd, ms, created_at) VALUES (?, 'e-versi-lampiran', ?, ?, 0, 0, ?)",
      id,
      v,
      JSON.stringify({ versi: v, sha256: "0".repeat(64), teks: "x" }),
      m.now().toISOString(),
    );
    expect(await bacaanEmas(m.db, id)).toMatchObject({
      kind: "siap",
      versi: null,
    });
  });

  it("the mock-up's quoted block found twice in the body: no object is installed, and the body stays as saved", async () => {
    const id = await siap();
    const l = await tulisUlang(m, id, (x) => {
      const blok = /^> \*\*Ringkasan AI Google\*\*.*(?:\n>.*)*/m.exec(
        x.isi.teks,
      )![0];
      x.isi.teks = `${x.isi.teks}\n\n${blok}`;
    });
    const h = await bekukan(id);
    if (!h.ok) throw new Error(h.masalah.join(" "));
    expect(h.versi.gambar).toMatchObject({
      pasang: false,
      catatan: "kutipan jawaban itu ada lebih dari sekali di isi laporan",
    });
    expect(h.versi.laporan.overview).toBeNull();
    expect(h.versi.laporan.markdown).toBe(l.isi.teks);
    expect(h.versi.laporan.markdown).not.toContain(OVERVIEW_MARKER);
    // The card says the mock-up was left as text.
    expect(
      (await m.kartu(id))!.card.emas!.baca!.peringatan.join(" "),
    ).toContain(
      "Gambar tiruan Ringkasan AI Google tidak dipasang (kutipan jawaban itu ada lebih dari sekali di isi laporan).",
    );
  });

  it("an appendix row changed by hand is never served", async () => {
    const id = await siap();
    const v = await versi(id);
    const row = m.record<{ versi: string; sha256: string; teks: string }>(
      id,
      "e-versi-lampiran",
      v,
    )!;
    m.rows(
      "UPDATE clinic_records SET body = ? WHERE order_id = ? AND kind = 'e-versi-lampiran'",
      JSON.stringify({ ...row, teks: `${row.teks}\nDitambah.` }),
      id,
    );
    expect(
      await dokumenVersi(m.db, { orderId: id, versi: v, dokumen: "lampiran" }),
    ).toBeNull();
    // The report document of that version is still whole.
    expect(
      await dokumenVersi(m.db, { orderId: id, versi: v, dokumen: "laporan" }),
    ).not.toBeNull();
  });
});

describe("what stops a version", () => {
  it("a report READY held has no version, and can still be read as saved", async () => {
    const id = await siap();
    await tulisUlang(m, id, (l) => {
      l.laporan.status = "TERHENTI";
      (l.laporan as Record<string, unknown>).kurang = ["bagian 7 tidak ada"];
    });
    const b = await bacaanEmas(m.db, id);
    expect(b.kind).toBe("ditahan");
    expect(await bekukan(id)).toEqual({
      ok: false,
      masalah: ["Laporan ini ditahan mesin, jadi tidak dibekukan."],
    });
    expect(barisVersi(m, id)).toEqual({ versi: [], lampiran: [] });
    if (b.kind !== "ditahan") return;
    const l = catatanLaporan(m, id);
    expect(dokumenDitahan(b.rakitan, "laporan")).toMatchObject({
      kind: "clinic-v2",
      version: null,
      title: l.isi.judul,
      markdown: l.isi.teks,
      overview: null,
    });
    expect(dokumenDitahan(b.rakitan, "lampiran")).toMatchObject({
      kind: "clinic-v2-lampiran",
      version: null,
      markdown: l.lampiran.teks,
    });
  });

  it("both READY statuses are frozen; any other status is not", async () => {
    const id = await siap();
    await tulisUlang(m, id, (l) => {
      l.laporan.status = "SIAP DIBACA (TANPA PENYUNTING)";
    });
    expect(await bekukan(id)).toMatchObject({
      ok: true,
      versi: { status: "SIAP DIBACA (TANPA PENYUNTING)" },
    });
    await tulisUlang(m, id, (l) => {
      l.laporan.status = "SIAP";
      l.isi.judul = "lain";
    });
    expect((await bacaanEmas(m.db, id)).kind).toBe("ditahan");
    expect((await bekukan(id)).ok).toBe(false);
  });

  it("an appendix that lacks a question, a body that holds the appendix's heading, an appendix without its heading", async () => {
    const id = await siap();
    const l0 = catatanLaporan(m, id);
    const q = /^\*\*Pertanyaan:\*\* (.+)$/m.exec(l0.lampiran.teks)![1];
    await tulisUlang(m, id, (l) => {
      l.lampiran.teks = l.lampiran.teks
        .split(`${barisPertanyaan(q)}\n`)
        .join("**Pertanyaan:** pertanyaan lain\n");
    });
    expect(await bekukan(id)).toEqual({
      ok: false,
      masalah: [`Lampiran tidak memuat 1 dari 18 pertanyaan, misalnya "${q}".`],
    });
    await tulisUlang(m, id, (l) => {
      l.lampiran.teks = l0.lampiran.teks;
      l.isi.teks = `${l0.isi.teks}\n\n${JUDUL_LAMPIRAN}\n\nTeks.`;
    });
    expect(await bekukan(id)).toEqual({
      ok: false,
      masalah: ["Isi laporan masih memuat judul lampiran."],
    });
    await tulisUlang(m, id, (l) => {
      l.isi.teks = l0.isi.teks;
      l.lampiran.teks = `Pembuka.\n\n${l0.lampiran.teks}`;
    });
    expect(await bekukan(id)).toEqual({
      ok: false,
      masalah: ["Lampiran tidak diawali judul lampiran dari mesin."],
    });
    expect(barisVersi(m, id)).toEqual({ versi: [], lampiran: [] });
    // The card shows why, and nothing is frozen by opening it.
    const card = (await m.kartu(id))!.card;
    expect(card.emas!.baca).toMatchObject({
      siap: true,
      versi: null,
      masalahVersi: ["Lampiran tidak diawali judul lampiran dari mesin."],
    });
    expect(barisVersi(m, id)).toEqual({ versi: [], lampiran: [] });
    // With no questions record, the appendix cannot be checked.
    await tulisUlang(m, id, (l) => {
      l.lampiran.teks = l0.lampiran.teks;
    });
    m.rows(
      "DELETE FROM clinic_records WHERE order_id = ? AND kind = 'questions'",
      id,
    );
    expect(await bekukan(id)).toEqual({
      ok: false,
      masalah: ["Daftar pertanyaan pesanan ini tidak ditemukan."],
    });
  });
});

describe("sizes near the row limit, in UTF-8 bytes", () => {
  const kata = (bait: number) => "kata ".repeat(Math.ceil(bait / 5));
  /** The body's text padded so its own record (`e-isi`) takes exactly
   * `bait` bytes. */
  function isiSebesar(l: ReturnType<typeof catatanLaporan>, bait: number) {
    // Two line breaks, each two bytes once serialized.
    const kurang = bait - baitBaris(l.isi) - 4;
    return `${l.isi.teks}\n\n${kata(kurang).slice(0, kurang)}`;
  }

  it("a body whose own record just fits but whose version row does not: no version, said on the card", async () => {
    const id = await siap();
    const l = await tulisUlang(m, id, (x) => {
      x.isi.teks = isiSebesar(x, BATAS_BAIT_BARIS);
    });
    // The step would have saved this body: its record fits to the byte.
    expect(baitBaris(l.isi)).toBe(BATAS_BAIT_BARIS);
    expect(await bekukan(id)).toEqual({
      ok: false,
      masalah: [
        "Isi laporan terlalu panjang untuk disimpan utuh sebagai satu versi.",
      ],
    });
    expect(barisVersi(m, id)).toEqual({ versi: [], lampiran: [] });
    expect((await m.kartu(id))!.card.emas!.baca).toMatchObject({
      versi: null,
      masalahVersi: [
        "Isi laporan terlalu panjang untuk disimpan utuh sebagai satu versi.",
      ],
    });
  });

  it("a body and an appendix that each nearly fill a row: frozen in two rows, each whole", async () => {
    const id = await siap();
    const l = await tulisUlang(m, id, (x) => {
      x.isi.teks = isiSebesar(x, BATAS_BAIT_BARIS - 12_000);
      const sisa =
        BATAS_BAIT_BARIS -
        baitBaris({
          versi: "0".repeat(64),
          sha256: "0".repeat(64),
          teks: x.lampiran.teks,
        });
      x.lampiran.teks = `${x.lampiran.teks}${kata(sisa).slice(0, sisa)}`;
    });
    const h = await bekukan(id);
    if (!h.ok) throw new Error(h.masalah.join(" "));
    const v = h.versi.versi;
    const baris = (kind: string) =>
      m.rows<{ bait: number }>(
        "SELECT LENGTH(CAST(body AS BLOB)) AS bait FROM clinic_records WHERE order_id = ? AND kind = ? AND item = ?",
        id,
        kind,
        v,
      )[0].bait;
    // Each row is within the limit, and near it; together they would not
    // fit one row.
    expect(baris("e-versi-lampiran")).toBe(BATAS_BAIT_BARIS);
    expect(baris("e-versi")).toBeLessThanOrEqual(BATAS_BAIT_BARIS);
    expect(baris("e-versi")).toBeGreaterThan(BATAS_BAIT_BARIS - 12_000);
    expect(baris("e-versi") + baris("e-versi-lampiran")).toBeGreaterThan(
      2_000_000,
    );
    // Both are read back whole.
    const lampiran = await dokumenVersi(m.db, {
      orderId: id,
      versi: v,
      dokumen: "lampiran",
    });
    expect(lampiran?.markdown).toBe(l.lampiran.teks);
    expect(h.versi.laporan.markdown.length).toBeGreaterThan(1_400_000);
    // One byte more in the appendix: it no longer fits its row.
    await tulisUlang(m, id, (x) => {
      x.lampiran.teks = `${x.lampiran.teks}a`;
    });
    expect(await bekukan(id)).toEqual({
      ok: false,
      masalah: [
        "Lampiran terlalu panjang untuk disimpan utuh sebagai satu versi.",
      ],
    });
  });

  it("bytes, not characters: a text short in characters and long in bytes is refused", async () => {
    const id = await siap();
    await tulisUlang(m, id, (x) => {
      // 400,000 characters of four bytes each: 1.6 million bytes.
      x.lampiran.teks = `${x.lampiran.teks}${"😀".repeat(400_000)}`;
    });
    const l = catatanLaporan(m, id);
    expect(l.lampiran.teks.length).toBeLessThan(BATAS_BAIT_BARIS);
    expect(await bekukan(id)).toEqual({
      ok: false,
      masalah: [
        "Lampiran terlalu panjang untuk disimpan utuh sebagai satu versi.",
      ],
    });
  });
});
