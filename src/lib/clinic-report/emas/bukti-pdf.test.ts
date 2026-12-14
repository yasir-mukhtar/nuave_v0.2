// @vitest-environment node
/**
 * Gold recipe port, PR 7a, part D: both PDFs of a version, printed and
 * checked. The real review route and report route on a local SQLite D1,
 * and a stand-in for Browser Run that opens the print page as the real one
 * does: it sends the page's own request to the report route (the print
 * code and the document the page draws), draws the answer with the pages'
 * own components, and answers a real PDF (`cetak.test-helper.ts`). No
 * model or provider is called.
 *
 * PR 8 (the founder, 14 December 2026): the proof is printed with the
 * customer's own print settings (no bookmarks asked for), and a PDF passes
 * when a real PDF reader opens it whole with at least one page. What the
 * old check required of its bookmarks is a note. A printer that fails is
 * recorded. A download has its own record and never changes the proof.
 * The daily limit is counted per document print.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getCloudflareContext: vi.fn() }));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: mocks.getCloudflareContext,
}));

import { POST as reportPOST } from "../../../app/api/report/route";
import { sha256Hex } from "../../orders/link-secret";
import { issuePrintToken, PRINT_TOKEN_TTL_MS } from "../../orders/report-pdf";
import { putRecord } from "../records";
import { reportRecord } from "../release";
import {
  barisVersi,
  siapDitinjau,
  tidakTerbit,
  tulisUlang,
} from "./baca.test-helper";
import { bukaPdf } from "./buka-pdf";
import {
  catatanIsiPdf,
  JENIS_BUKTI,
  judulPertanyaan,
  tandaiKodeCetak,
  type BuktiPdf,
  type TandaCetak,
} from "./bukti-pdf";
import {
  PDF_PALSU_59,
  perambanTiruan,
  type Cetakan,
} from "./cetak.test-helper";
import { ASAL, bukaMesin, type Mesin } from "./mesin.test-helper";

vi.setConfig({ testTimeout: 60_000 });

let m: Mesin;
afterEach(() => m?.tutup());

/** A finished report whose card was opened: its id and frozen version. */
async function dibuka(
  ubah?: (c: Cetakan) => string[] | null,
  mode: "synthetic" | "live" = "synthetic",
) {
  const w = await siapDitinjau(mocks, mode);
  m = w.m;
  const peramban = perambanTiruan({ ubah });
  // What Browser Run was asked for, each print.
  const opsi: Array<Record<string, unknown>> = [];
  m.peramban.cetak = (o) => {
    opsi.push(o.pdfOptions as Record<string, unknown>);
    return peramban.cetak(o);
  };
  const versi = (await m.kartu(w.id))!.card.emas!.baca!.versi!;
  expect(versi).toMatch(/^[0-9a-f]{64}$/);
  return { id: w.id, versi, peramban, opsi };
}

/** The note on a PDF with no outline (PR 8). */
const TIDAK_DIPERIKSA =
  "Isi PDF ini tidak diperiksa karena PDF-nya tidak punya daftar isi. Bagian dan pertanyaannya tidak bisa dicocokkan.";

const unduhan = (id: string) =>
  m
    .rows<{ item: string; body: string }>(
      "SELECT item, body FROM clinic_records WHERE order_id = ? AND kind = ? ORDER BY rowid",
      id,
      JENIS_BUKTI.unduh,
    )
    .map((r) => ({ item: r.item, ...(JSON.parse(r.body) as BuktiPdf) }));

const bukti = (id: string) =>
  m
    .rows<{ item: string; body: string }>(
      "SELECT item, body FROM clinic_records WHERE order_id = ? AND kind = ? ORDER BY rowid",
      id,
      JENIS_BUKTI.bukti,
    )
    .map((r) => ({ item: r.item, ...(JSON.parse(r.body) as BuktiPdf) }));

const tanda = (id: string) =>
  m
    .rows<{ body: string }>(
      "SELECT body FROM clinic_records WHERE order_id = ? AND kind = ? ORDER BY rowid",
      id,
      JENIS_BUKTI.cetak,
    )
    .map((r) => JSON.parse(r.body) as TandaCetak);

/** A print page's request, sent straight to the report route. */
async function buka(token: string, doc?: unknown) {
  return reportPOST(
    new Request(`${ASAL}/api/report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        print_token: token,
        ...(doc === undefined ? {} : { doc }),
      }),
    }),
  );
}

/** The one answer of every refusal. */
async function netral(r: Response) {
  expect(r.status).toBe(404);
  expect(await r.json()).toEqual({
    error: "Laporan ini tidak tersedia.",
    code: "REPORT_UNAVAILABLE",
  });
}

/** A fresh print code, marked as the proof printer marks it. */
async function kode(id: string, t: Partial<TandaCetak> & { versi: string }) {
  const token = await issuePrintToken(m.db, {
    orderId: id,
    now: m.now(),
    hash: sha256Hex,
  });
  await tandaiKodeCetak(m.db, {
    orderId: id,
    tokenHash: await sha256Hex(token),
    tanda: { dokumen: "laporan", guna: "bukti", ...t },
    now: m.now(),
  });
  return token;
}

describe("the proof print of a version", () => {
  it.each(["synthetic", "live"] as const)(
    "%s: prints and opens both documents, each with its own print code and its own proof record",
    async (mode) => {
      const { id, versi, peramban, opsi } = await dibuka(undefined, mode);
      const r = (await m.kartu(id, "bukti", { version: versi }))!;
      expect(r.result).toBe("bukti_lolos");
      // PR 8: the customer's own print settings, no bookmarks asked for.
      expect(opsi).toHaveLength(2);
      for (const o of opsi) {
        expect(o).not.toHaveProperty("tagged");
        expect(o).not.toHaveProperty("outline");
      }
      // Two pages were printed, one per document, each with its own code.
      expect(m.cetak).toHaveLength(2);
      const [laporan, lampiran] = m.cetak.map((u) => new URL(u));
      expect(laporan.pathname).toBe("/r/print/laporan");
      expect(lampiran.pathname).toBe("/r/print/lampiran");
      expect(laporan.origin).toBe(ASAL);
      expect(laporan.hash).toMatch(/^#[A-Za-z0-9_-]{43}$/);
      expect(lampiran.hash).toMatch(/^#[A-Za-z0-9_-]{43}$/);
      expect(laporan.hash).not.toBe(lampiran.hash);
      // Each code was marked for this order, this version, its document.
      expect(tanda(id)).toEqual([
        { versi, dokumen: "laporan", guna: "bukti" },
        { versi, dokumen: "lampiran", guna: "bukti" },
      ]);
      // Each page drew its own document of that version.
      expect(peramban.cetakan.map((c) => c.report)).toMatchObject([
        { kind: "clinic-v2", version: versi },
        { kind: "clinic-v2-lampiran", version: versi },
      ]);
      // The report: sections 1 to 7, the box, the footnotes, no appendix.
      const judulLaporan = peramban.cetakan[0].judul;
      for (let n = 1; n <= 7; n++)
        expect(judulLaporan.some((t) => t.startsWith(`${n}. `))).toBe(true);
      expect(judulLaporan).toContain("Cara kerja audit ini");
      expect(judulLaporan).toContain("Catatan kaki");
      expect(judulLaporan.some((t) => /^Lampiran/.test(t))).toBe(false);
      // The appendix: every question is a heading, five rounds, two
      // sources.
      expect(
        peramban.cetakan[1].judul.filter((t) => t.startsWith("Pertanyaan: ")),
      ).toHaveLength(180);
      // Two proof records, one per print, by version and document, both
      // passed.
      expect(bukti(id).map((b) => b.item)).toEqual([
        expect.stringMatching(
          new RegExp(`^${versi} laporan 20\\S+Z [0-9a-f]{8}$`),
        ),
        expect.stringMatching(
          new RegExp(`^${versi} lampiran 20\\S+Z [0-9a-f]{8}$`),
        ),
      ]);
      expect(bukti(id)).toMatchObject([
        {
          versi,
          dokumen: "laporan",
          ok: true,
          problems: [],
          opens: true,
          gagalCetak: false,
          catatan: [TIDAK_DIPERIKSA],
          judul: 0,
        },
        {
          versi,
          dokumen: "lampiran",
          ok: true,
          problems: [],
          opens: true,
          gagalCetak: false,
          catatan: [TIDAK_DIPERIKSA],
          judul: 0,
        },
      ]);
      expect(r.card.emas!.baca!.pdf).toMatchObject({
        laporan: {
          ok: true,
          problems: [],
          pages: 3,
          catatan: [TIDAK_DIPERIKSA],
          gagalCetak: false,
        },
        lampiran: { ok: true, problems: [], pages: 3, gagalCetak: false },
      });
      // Nothing failed: "Kirim tanpa PDF" is not offered.
      expect(r.card.emas!.baca!.tanpaPdf).toEqual({
        dipilih: false,
        at: null,
        boleh: false,
      });
      // Both codes are spent, and nothing was published.
      expect(
        m.rows(
          "SELECT token_hash FROM report_print_tokens WHERE order_id = ?",
          id,
        ),
      ).toEqual([]);
      await tidakTerbit(m, id);
      expect(r.card).toMatchObject({ canSend: false, version: null });

      // Both passed: asking again prints nothing more.
      expect((await m.kartu(id, "bukti", { version: versi }))!.result).toBe(
        "bukti_lolos",
      );
      expect(m.cetak).toHaveLength(2);
      expect(bukti(id)).toHaveLength(2);
    },
  );

  it("needs the version the card showed, a frozen version, and a printer", async () => {
    const { id, versi } = await dibuka();
    for (const v of [undefined, "", "0".repeat(64)]) {
      expect((await m.kartu(id, "bukti", { version: v }))!.result).toBe(
        "versi_berubah",
      );
      expect(
        (await m.kartu(id, "unduh", { dokumen: "laporan", version: v }))!
          .result,
      ).toBe("versi_berubah");
    }
    expect(
      (await m.kartu(id, "unduh", { dokumen: "cek", version: versi }))!.result,
    ).toBe("belum_ada");
    expect(m.cetak).toEqual([]);
    // No Browser Run on this server. A download says so and records
    // nothing. A proof print is a printer failure, recorded for each
    // document, so "Kirim tanpa PDF" is offered (review 296-N1).
    mocks.getCloudflareContext.mockImplementation(() => ({
      env: {
        SPEND_DB: m.db,
        REVIEW_CALLER_RATE_LIMITER: { limit: async () => ({ success: true }) },
      },
    }));
    expect(
      (await m.kartu(id, "unduh", { dokumen: "laporan", version: versi }))!
        .result,
    ).toBe("cetak_tidak_tersedia");
    expect(unduhan(id)).toEqual([]);
    expect((await m.kartu(id, "bukti", { version: versi }))!.result).toBe(
      "cetak_gagal",
    );
    expect(
      bukti(id).map((b) => [b.dokumen, b.ok, b.gagalCetak, b.galat]),
    ).toEqual([
      [
        "laporan",
        false,
        true,
        "Error: Pencetak PDF tidak tersedia di server ini.",
      ],
      [
        "lampiran",
        false,
        true,
        "Error: Pencetak PDF tidak tersedia di server ini.",
      ],
    ]);
    expect(tanda(id)).toEqual([]);
    expect(m.cetak).toEqual([]);
    expect((await m.kartu(id))!.card.emas!.baca!.tanpaPdf).toEqual({
      dipilih: false,
      at: null,
      boleh: true,
    });
  });
});

describe("a print code opens one document of one version, once", () => {
  it("the right code opens its document; used again, it opens nothing", async () => {
    const { id, versi } = await dibuka();
    for (const dokumen of ["laporan", "lampiran"] as const) {
      const token = await kode(id, { versi, dokumen });
      const r = await buka(token, dokumen);
      expect(r.status).toBe(200);
      const body = (await r.json()) as { report: { kind: string } };
      expect(body.report).toMatchObject({
        kind: dokumen === "laporan" ? "clinic-v2" : "clinic-v2-lampiran",
        version: versi,
      });
      expect(body).toMatchObject({ context: null, observations: [] });
      await netral(await buka(token, dokumen));
      await netral(await buka(token, dokumen));
    }
  });

  it("swapped between the two documents: each opens nothing, and is spent by the try", async () => {
    const { id, versi } = await dibuka();
    const laporan = await kode(id, { versi, dokumen: "laporan" });
    const lampiran = await kode(id, { versi, dokumen: "lampiran" });
    await netral(await buka(laporan, "lampiran"));
    await netral(await buka(lampiran, "laporan"));
    // Both were spent by the wrong page: the right page is too late.
    await netral(await buka(laporan, "laporan"));
    await netral(await buka(lampiran, "lampiran"));
  });

  it("stale: past its minute, it opens nothing", async () => {
    const { id, versi } = await dibuka();
    const token = await kode(id, { versi, dokumen: "laporan" });
    m.majukan(PRINT_TOKEN_TTL_MS + 1_000);
    await netral(await buka(token, "laporan"));
  });

  it("for another version: one never frozen, or one the records no longer have", async () => {
    const { id, versi } = await dibuka();
    await netral(
      await buka(await kode(id, { versi: "0".repeat(64) }), "laporan"),
    );
    // A code made for the version on the card; then the appendix changes,
    // and the order's version with it.
    const lama = await kode(id, { versi, dokumen: "lampiran" });
    const lamaLaporan = await kode(id, { versi, dokumen: "laporan" });
    await tulisUlang(m, id, (l) => {
      l.lampiran.teks = `${l.lampiran.teks}\nSatu baris lagi.\n`;
    });
    const baru = (await m.kartu(id))!.card.emas!.baca!.versi!;
    expect(baru).not.toBe(versi);
    expect(barisVersi(m, id).versi).toEqual([versi, baru]);
    await netral(await buka(lama, "lampiran"));
    await netral(await buka(lamaLaporan, "laporan"));
    // A code for the new version opens the new appendix.
    const r = await buka(
      await kode(id, { versi: baru, dokumen: "lampiran" }),
      "lampiran",
    );
    expect(r.status).toBe(200);
    expect(
      ((await r.json()) as { report: { markdown: string } }).report.markdown,
    ).toContain("Satu baris lagi.");
  });

  it("with no mark, an unknown purpose, or a document that does not exist: nothing", async () => {
    const { id, versi } = await dibuka();
    const polos = await issuePrintToken(m.db, {
      orderId: id,
      now: m.now(),
      hash: sha256Hex,
    });
    await netral(await buka(polos, "laporan"));
    await netral(
      await buka(
        await kode(id, { versi, guna: "lain" as TandaCetak["guna"] }),
        "laporan",
      ),
    );
    const token = await kode(id, { versi });
    for (const doc of ["cek", "", 7, null, "LAPORAN"])
      await netral(await buka(token, doc));
    // A `doc` that names no document is refused before the code is read,
    // so the code still opens its own document afterwards.
    expect((await buka(token, "laporan")).status).toBe(200);
  });

  it("sent as the old print page sends it (no document): never the report, also when a released report is on the order's row", async () => {
    const { id, versi } = await dibuka();
    await netral(await buka(await kode(id, { versi })));
    // Forged: a released pair on the row, as Kirim would leave it, and a
    // fakta report with a fakta proof mark for the same code.
    const laporan = m.record<Record<string, unknown>>(id, "e-versi", versi)!;
    m.rows(
      `UPDATE orders SET report_json = ?, release_version = ?, link_hash = 'h',
         link_expires_at = '2099-01-01T00:00:00.000Z', link_off = 0
       WHERE id = ?`,
      JSON.stringify({
        kind: "clinic-v2",
        version: versi,
        title: laporan.title,
        markdown: laporan.markdown,
        overview: laporan.overview,
        appendix: { sha256: laporan.lampiranSha },
      }),
      versi,
      id,
    );
    await putRecord(m.db, {
      orderId: id,
      kind: "report",
      body: { title: "Palsu", markdown: "# Palsu" },
      now: m.now(),
    });
    // A proof code of this order, with no document: nothing, though the
    // released report is right there.
    const token = await kode(id, { versi });
    await putRecord(m.db, {
      orderId: id,
      kind: "proof-print",
      item: await sha256Hex(token),
      // The mark names the forged report's very version: on a fakta
      // order this code would open that report.
      body: { version: (await reportRecord(m.db, id))!.version },
      now: m.now(),
    });
    await netral(await buka(token));
    // A plain code of this order, with no mark at all: nothing either.
    const polos = await issuePrintToken(m.db, {
      orderId: id,
      now: m.now(),
      hash: sha256Hex,
    });
    await netral(await buka(polos));
    // A proof code still opens the frozen version, never the row's report.
    const r = await buka(await kode(id, { versi }), "laporan");
    expect(r.status).toBe(200);
  });
});

describe("a code sent with a document opens a gold recipe document or nothing", () => {
  it("a fakta proof code opens its report without `doc`, and nothing with it", async () => {
    m = bukaMesin(mocks);
    const response = await m.pesan({ recipe: "fakta" });
    const id = ((await response.json()) as { order_id: string }).order_id;
    await putRecord(m.db, {
      orderId: id,
      kind: "report",
      body: { title: "Laporan fakta", markdown: "# Laporan fakta" },
      now: m.now(),
    });
    const version = (await reportRecord(m.db, id))!.version;
    const kodeFakta = async () => {
      const token = await issuePrintToken(m.db, {
        orderId: id,
        now: m.now(),
        hash: sha256Hex,
      });
      await putRecord(m.db, {
        orderId: id,
        kind: "proof-print",
        item: await sha256Hex(token),
        body: { version },
        now: m.now(),
      });
      return token;
    };
    // As the old print page sends it: the fakta proof report.
    const tanpa = await buka(await kodeFakta());
    expect(tanpa.status).toBe(200);
    expect(
      ((await tanpa.json()) as { report: { kind: string } }).report,
    ).toMatchObject({ kind: "clinic-v1", title: "Laporan fakta" });
    // The same kind of code with a document named: nothing, and the code
    // is spent by the try.
    for (const doc of ["laporan", "lampiran"]) {
      const token = await kodeFakta();
      await netral(await buka(token, doc));
      await netral(await buka(token));
    }
  });
});

describe("the checks of the new shape (PR 8: the PDF opens; its content is a note)", () => {
  const tanpa = (awal: string) => (c: Cetakan) =>
    c.judul.filter((t) => !t.startsWith(awal));

  it("a report PDF whose outline lacks a section, or holds an appendix, still passes: it opens; the content is a note", async () => {
    const { id, versi } = await dibuka((c) =>
      c.url.includes("/r/print/laporan")
        ? [...tanpa("3. ")(c), "Lampiran. Pertanyaan dan jawaban lengkap"]
        : c.judul,
    );
    const r = (await m.kartu(id, "bukti", { version: versi }))!;
    expect(r.result).toBe("bukti_lolos");
    expect(r.card.emas!.baca!.pdf).toMatchObject({
      laporan: {
        ok: true,
        problems: [],
        catatan: [
          "Bagian 3 tidak ada di daftar isi PDF laporan.",
          "Daftar isi PDF laporan memuat lampiran.",
        ],
      },
      lampiran: { ok: true, problems: [], catatan: [] },
    });
    // Every print has a row of its own.
    expect(bukti(id).map((b) => b.item)).toEqual([
      expect.stringMatching(new RegExp(`^${versi} laporan 20`)),
      expect.stringMatching(new RegExp(`^${versi} lampiran 20`)),
    ]);
  });

  it("an appendix PDF whose outline does not list every question still passes, with a note", async () => {
    const { id, versi } = await dibuka((c) => {
      if (!c.url.includes("/r/print/lampiran")) return c.judul;
      const pertama = c.judul.find((t) => t.startsWith("Pertanyaan: "))!;
      return c.judul.filter((t) => t !== pertama);
    });
    const r = (await m.kartu(id, "bukti", { version: versi }))!;
    expect(r.result).toBe("bukti_lolos");
    expect(r.card.emas!.baca!.pdf!.laporan).toMatchObject({ ok: true });
    expect(r.card.emas!.baca!.pdf!.lampiran).toMatchObject({
      ok: true,
      problems: [],
      catatan: [
        expect.stringMatching(
          /^Daftar isi PDF lampiran tidak memuat 1 dari 18 pertanyaan, misalnya "/,
        ),
      ],
    });
  });

  it("the 59-byte stand-in the old check took for a PDF does not pass, and 'Kirim tanpa PDF' is offered", async () => {
    const { id, versi } = await dibuka();
    const asli = m.peramban.cetak!;
    m.peramban.cetak = async (o) => {
      await asli(o);
      return new Response(PDF_PALSU_59.slice().buffer, {
        headers: { "Content-Type": "application/pdf" },
      });
    };
    const r = (await m.kartu(id, "bukti", { version: versi }))!;
    expect(r.result).toBe("bukti_gagal");
    expect(r.card.emas!.baca!.pdf).toMatchObject({
      laporan: { ok: false, problems: ["PDF tidak bisa dibuka."], pages: 0 },
      lampiran: { ok: false, problems: ["PDF tidak bisa dibuka."], pages: 0 },
    });
    expect(bukti(id).map((b) => b.opens)).toEqual([false, false]);
    expect(r.card.emas!.baca!.tanpaPdf).toMatchObject({
      dipilih: false,
      boleh: true,
    });
    expect(r.card.emas!.kirim!.kurang).toEqual(
      expect.arrayContaining([
        "Cetakan terakhir PDF laporan tidak bisa dibuka.",
        "Cetakan terakhir PDF lampiran tidak bisa dibuka.",
      ]),
    );
  });

  it("bytes that are no PDF do not pass; printing again replaces the failed proof by the one that passed", async () => {
    let rusak = true;
    const { id, versi } = await dibuka((c) => (rusak ? null : c.judul));
    const gagal = (await m.kartu(id, "bukti", { version: versi }))!;
    expect(gagal.result).toBe("bukti_gagal");
    expect(gagal.card.emas!.baca!.pdf).toMatchObject({
      laporan: { ok: false, problems: ["PDF tidak bisa dibuka."] },
      lampiran: { ok: false, problems: ["PDF tidak bisa dibuka."] },
    });
    expect(m.cetak).toHaveLength(2);
    rusak = false;
    const lolos = (await m.kartu(id, "bukti", { version: versi }))!;
    expect(lolos.result).toBe("bukti_lolos");
    expect(m.cetak).toHaveLength(4);
    expect(lolos.card.emas!.baca!.pdf).toMatchObject({
      laporan: { ok: true },
      lampiran: { ok: true },
    });
    // Four codes were made in all, each its own.
    expect(new Set(m.cetak.map((u) => new URL(u).hash)).size).toBe(4);
    await tidakTerbit(m, id);
  });

  it("a page Browser Run could not print is recorded as a proof that did not open, and offers 'Kirim tanpa PDF'", async () => {
    const { id, versi } = await dibuka();
    m.peramban.cetak = async () => new Response("down", { status: 500 });
    const r = (await m.kartu(id, "bukti", { version: versi }))!;
    expect(r.result).toBe("cetak_gagal");
    expect(bukti(id)).toMatchObject([
      {
        dokumen: "laporan",
        ok: false,
        opens: false,
        gagalCetak: true,
        problems: ["PDF tidak bisa dicetak."],
        galat: "Error: Browser Run answered 500",
        pages: 0,
      },
      { dokumen: "lampiran", ok: false, opens: false, gagalCetak: true },
    ]);
    const k = (await m.kartu(id))!.card.emas!;
    expect(k.baca!.pdf).toMatchObject({
      laporan: { ok: false, gagalCetak: true },
      lampiran: { ok: false, gagalCetak: true },
    });
    expect(k.baca!.tanpaPdf).toMatchObject({ dipilih: false, boleh: true });
    expect(k.kirim!.kurang).toEqual(
      expect.arrayContaining([
        "PDF laporan versi ini gagal dicetak pada percobaan terakhir.",
        "PDF lampiran versi ini gagal dicetak pada percobaan terakhir.",
      ]),
    );
    await tidakTerbit(m, id);
  });

  it("catatanIsiPdf: what the outline is checked for, as notes", () => {
    const bagian = [1, 2, 3, 4, 5, 6, 7].map((n) => `${n}. Bagian`);
    const q = ["klinik gigi di Depok", 'harga "behel" & kawat <gigi>'];
    // No outline: not checked, said plainly.
    for (const d of ["laporan", "lampiran"] as const)
      expect(catatanIsiPdf(d, null, q)).toEqual([TIDAK_DIPERIKSA]);
    expect(catatanIsiPdf("laporan", ["Judul", ...bagian], q)).toEqual([]);
    expect(catatanIsiPdf("laporan", bagian.slice(0, 5), q)).toEqual([
      "Bagian 6 tidak ada di daftar isi PDF laporan.",
      "Bagian 7 tidak ada di daftar isi PDF laporan.",
    ]);
    // "Temuan 1." or "Hal 2." is no section.
    expect(
      catatanIsiPdf("laporan", ["Temuan 1. X", "Hal 2. Y"], q),
    ).toHaveLength(7);
    expect(
      catatanIsiPdf("laporan", [...bagian, "Lampiran B. Jawaban"], q),
    ).toEqual(["Daftar isi PDF laporan memuat lampiran."]);
    const lampiran = [
      "Lampiran. Pertanyaan dan jawaban lengkap, per putaran",
      ...q.map(judulPertanyaan),
    ];
    expect(catatanIsiPdf("lampiran", lampiran, q)).toEqual([]);
    expect(catatanIsiPdf("lampiran", lampiran.slice(0, 2), q)).toEqual([
      'Daftar isi PDF lampiran tidak memuat 1 dari 2 pertanyaan, misalnya "harga "behel" & kawat <gigi>".',
    ]);
    expect(catatanIsiPdf("lampiran", lampiran.slice(1), q)).toEqual([
      "Judul lampiran tidak ada di daftar isi PDF lampiran.",
    ]);
    expect(catatanIsiPdf("lampiran", lampiran, [])).toEqual([
      "Daftar pertanyaan pesanan ini tidak ditemukan.",
    ]);
    // Lampiran A and B are a fakta report's: not looked for here.
    expect(catatanIsiPdf("laporan", bagian, q).join(" ")).not.toMatch(
      /Lampiran [AB]/,
    );
  });
});

describe("the founder downloads both proof PDFs", () => {
  it("each download prints its document again with a new code, answers the file under its own name, and records it apart: a download is no proof (PR 8)", async () => {
    const { id, versi } = await dibuka();
    const laporan = await m.tinjau(id, "unduh", {
      dokumen: "laporan",
      version: versi,
    });
    expect(laporan.status).toBe(200);
    expect(laporan.headers.get("Content-Type")).toBe("application/pdf");
    expect(laporan.headers.get("Content-Disposition")).toBe(
      "attachment; filename=\"Laporan-Nuave.pdf\"; filename*=UTF-8''Laporan-Nuave-Nirmala-Dental.pdf",
    );
    expect(laporan.headers.get("cache-control")).toBe("no-store");
    const bytes = new Uint8Array(await laporan.arrayBuffer());
    expect(await bukaPdf(bytes)).toMatchObject({ terbuka: true, halaman: 3 });
    const lampiran = await m.tinjau(id, "unduh", {
      dokumen: "lampiran",
      version: versi,
    });
    expect(lampiran.headers.get("Content-Disposition")).toBe(
      "attachment; filename=\"Lampiran-Nuave.pdf\"; filename*=UTF-8''Lampiran-Nuave-Nirmala-Dental.pdf",
    );
    expect(
      (await bukaPdf(new Uint8Array(await lampiran.arrayBuffer()))).terbuka,
    ).toBe(true);
    expect(m.cetak.map((u) => new URL(u).pathname)).toEqual([
      "/r/print/laporan",
      "/r/print/lampiran",
    ]);
    // A download is no proof: the proofs are still to be printed, and each
    // download has its own record.
    const k = (await m.kartu(id))!.card.emas!.baca!;
    expect(k.pdf).toEqual({ laporan: null, lampiran: null });
    expect(k.unduhGagal).toEqual({ laporan: null, lampiran: null });
    expect(bukti(id)).toEqual([]);
    expect(unduhan(id).map((u) => [u.dokumen, u.ok])).toEqual([
      ["laporan", true],
      ["lampiran", true],
    ]);
    // A second download prints again, with another code.
    await m.tinjau(id, "unduh", { dokumen: "laporan", version: versi });
    expect(m.cetak).toHaveLength(3);
    expect(new Set(m.cetak.map((u) => new URL(u).hash)).size).toBe(3);
    expect(unduhan(id)).toHaveLength(3);
    await tidakTerbit(m, id);
  });

  it("a download that does not open hands over no file and never withdraws the proof; the card shows it until a later download opens", async () => {
    let rusak = false;
    const { id, versi } = await dibuka((c) => (rusak ? null : c.judul));
    expect((await m.kartu(id, "bukti", { version: versi }))!.result).toBe(
      "bukti_lolos",
    );
    rusak = true;
    const r = await m.tinjau(id, "unduh", {
      dokumen: "laporan",
      version: versi,
    });
    expect(r.headers.get("Content-Type")).toContain("application/json");
    expect(r.headers.get("Content-Disposition")).toBeNull();
    const body = (await r.json()) as {
      result: string;
      card: { emas: { baca: Record<string, unknown> } };
    };
    expect(body.result).toBe("unduh_tidak_terbuka");
    // The proof is untouched; the failed download is shown beside it.
    expect(bukti(id).map((b) => [b.dokumen, b.ok])).toEqual([
      ["laporan", true],
      ["lampiran", true],
    ]);
    const k = (await m.kartu(id))!.card.emas!;
    expect(k.baca!.pdf).toMatchObject({
      laporan: { ok: true },
      lampiran: { ok: true },
    });
    expect(k.baca!.unduhGagal).toEqual({
      laporan: { printedAt: expect.any(String), gagalCetak: false },
      lampiran: null,
    });
    // A failed download does not offer "Kirim tanpa PDF": it is no proof.
    expect(k.baca!.tanpaPdf.boleh).toBe(false);
    // Kirim's list says nothing about the PDFs.
    expect(k.kirim!.kurang.join(" ")).not.toMatch(/PDF/);
    // A printer that fails on a download: recorded, shown, no proof
    // changed.
    const asli = m.peramban.cetak!;
    m.peramban.cetak = async () => new Response("down", { status: 503 });
    const gagal = await m.tinjau(id, "unduh", {
      dokumen: "lampiran",
      version: versi,
    });
    expect(((await gagal.json()) as { result: string }).result).toBe(
      "cetak_gagal",
    );
    expect((await m.kartu(id))!.card.emas!.baca!.unduhGagal).toEqual({
      laporan: { printedAt: expect.any(String), gagalCetak: false },
      lampiran: { printedAt: expect.any(String), gagalCetak: true },
    });
    m.peramban.cetak = asli;
    // A download that opens is handed over and clears the note.
    rusak = false;
    const lagi = await m.tinjau(id, "unduh", {
      dokumen: "laporan",
      version: versi,
    });
    expect(lagi.headers.get("Content-Type")).toBe("application/pdf");
    expect(
      (await m.kartu(id))!.card.emas!.baca!.unduhGagal!.laporan,
    ).toBeNull();
    // A row PR 7a saved for a print that passed (its item has no time) is
    // read as a print like any other: the latest row is the proof.
    m.rows(
      "DELETE FROM clinic_records WHERE order_id = ? AND kind = 'e-bukti-pdf' AND substr(item, 1, 73) = ?",
      id,
      `${versi} laporan `,
    );
    expect((await m.kartu(id))!.card.emas!.baca!.pdf!.laporan).toBeNull();
    await putRecord(m.db, {
      orderId: id,
      kind: JENIS_BUKTI.bukti,
      item: `${versi} laporan`,
      body: {
        versi,
        dokumen: "laporan",
        ok: true,
        problems: [],
        opens: true,
        pages: 3,
        bytes: 1,
        judul: 9,
        printedAt: m.now().toISOString(),
      } satisfies BuktiPdf,
      now: m.now(),
    });
    expect((await m.kartu(id))!.card.emas!.baca!.pdf!.laporan).toMatchObject({
      ok: true,
      pages: 3,
      catatan: [],
      gagalCetak: false,
    });
  });

  it("at most 20 prints of one order a day, downloads included; the next day prints again", async () => {
    const { id, versi } = await dibuka();
    // Both proofs printed and passed (2 prints), then 18 downloads.
    expect((await m.kartu(id, "bukti", { version: versi }))!.result).toBe(
      "bukti_lolos",
    );
    for (let i = 0; i < 18; i++) {
      const r = await m.tinjau(id, "unduh", {
        dokumen: "laporan",
        version: versi,
      });
      expect(r.headers.get("Content-Type")).toBe("application/pdf");
    }
    expect(m.cetak).toHaveLength(20);
    expect(tanda(id)).toHaveLength(20);
    // The 21st: refused before any code is made or any page is printed.
    const r = await m.tinjau(id, "unduh", {
      dokumen: "lampiran",
      version: versi,
    });
    expect(r.headers.get("Content-Type")).toContain("application/json");
    expect(((await r.json()) as { result: string }).result).toBe("cetak_batas");
    // Proofs that passed need no print: at the limit, the answer is still
    // that both passed.
    expect((await m.kartu(id, "bukti", { version: versi }))!.result).toBe(
      "bukti_lolos",
    );
    // A proof that failed would need one: refused.
    m.rows(
      "DELETE FROM clinic_records WHERE order_id = ? AND kind = 'e-bukti-pdf' AND substr(item, 1, 74) = ?",
      id,
      `${versi} lampiran `,
    );
    const b = (await m.kartu(id, "bukti", { version: versi }))!;
    expect(b.result).toBe("cetak_batas");
    expect(b.card.emas!.baca!.pdf!.lampiran).toBeNull();
    expect(m.cetak).toHaveLength(20);
    expect(tanda(id)).toHaveLength(20);
    // Reading on the card is no print, and stays open.
    expect(
      (await m.kartu(id, "baca", { dokumen: "laporan", version: versi }))!
        .result,
    ).not.toBe("cetak_batas");
    // The next UTC day: prints again (the appendix only).
    m.majukan(24 * 3_600_000);
    expect((await m.kartu(id, "bukti", { version: versi }))!.result).toBe(
      "bukti_lolos",
    );
    expect(m.cetak).toHaveLength(21);
    await tidakTerbit(m, id);
  });

  it("the limit is counted per document print: one click at 19 prints one document and stops at 20 (review of PR 7b, gap 8)", async () => {
    const { id, versi } = await dibuka();
    for (let i = 0; i < 19; i++)
      await m.tinjau(id, "unduh", { dokumen: "laporan", version: versi });
    expect(tanda(id)).toHaveLength(19);
    const b = (await m.kartu(id, "bukti", { version: versi }))!;
    expect(b.result).toBe("cetak_batas");
    // The report was printed (the 20th), the appendix was not.
    expect(tanda(id)).toHaveLength(20);
    expect(m.cetak).toHaveLength(20);
    expect(b.card.emas!.baca!.pdf).toMatchObject({
      laporan: { ok: true },
      lampiran: null,
    });
    // A proof that passed is not printed again, and costs no print: the
    // next day one click prints only the appendix.
    m.majukan(24 * 3_600_000);
    expect((await m.kartu(id, "bukti", { version: versi }))!.result).toBe(
      "bukti_lolos",
    );
    expect(m.cetak.slice(20).map((u) => new URL(u).pathname)).toEqual([
      "/r/print/lampiran",
    ]);
  });

  it("bytes that are no PDF are not handed over", async () => {
    const { id, versi } = await dibuka(() => null);
    const r = await m.tinjau(id, "unduh", {
      dokumen: "laporan",
      version: versi,
    });
    expect(r.headers.get("Content-Type")).toContain("application/json");
    expect(((await r.json()) as { result: string }).result).toBe(
      "unduh_tidak_terbuka",
    );
  });
});
