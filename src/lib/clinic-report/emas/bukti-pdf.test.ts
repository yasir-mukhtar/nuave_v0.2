// @vitest-environment node
/**
 * Gold recipe port, PR 7a, part D: both PDFs of a version, printed and
 * checked. The real review route and report route on a local SQLite D1,
 * and a stand-in for Browser Run that opens the print page as the real one
 * does: it sends the page's own request to the report route (the print
 * code and the document the page draws), draws the answer with the pages'
 * own components, and answers a PDF whose bookmarks are that page's
 * headings (`cetak.test-helper.ts`). No model or provider is called.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getCloudflareContext: vi.fn() }));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: mocks.getCloudflareContext,
}));

import { POST as reportPOST } from "../../../app/api/report/route";
import { sha256Hex } from "../../orders/link-secret";
import { issuePrintToken, PRINT_TOKEN_TTL_MS } from "../../orders/report-pdf";
import { inspectPdf } from "../proof-pdf";
import { putRecord } from "../records";
import { reportRecord } from "../release";
import {
  barisVersi,
  siapDitinjau,
  tidakTerbit,
  tulisUlang,
} from "./baca.test-helper";
import {
  JENIS_BUKTI,
  judulPertanyaan,
  masalahPdf,
  tandaiKodeCetak,
  type BuktiPdf,
  type TandaCetak,
} from "./bukti-pdf";
import { pdfTiruan, perambanTiruan, type Cetakan } from "./cetak.test-helper";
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
  m.peramban.cetak = peramban.cetak;
  const versi = (await m.kartu(w.id))!.card.emas!.baca!.versi!;
  expect(versi).toMatch(/^[0-9a-f]{64}$/);
  return { id: w.id, versi, peramban };
}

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
      const { id, versi, peramban } = await dibuka(undefined, mode);
      const r = (await m.kartu(id, "bukti", { version: versi }))!;
      expect(r.result).toBe("bukti_lolos");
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
        },
        {
          versi,
          dokumen: "lampiran",
          ok: true,
          problems: [],
          opens: true,
        },
      ]);
      expect(r.card.emas!.baca!.pdf).toMatchObject({
        laporan: { ok: true, problems: [], pages: 3 },
        lampiran: { ok: true, problems: [], pages: 3 },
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
    // No Browser Run on this server: said so, and nothing recorded.
    mocks.getCloudflareContext.mockImplementation(() => ({
      env: {
        SPEND_DB: m.db,
        REVIEW_CALLER_RATE_LIMITER: { limit: async () => ({ success: true }) },
      },
    }));
    expect((await m.kartu(id, "bukti", { version: versi }))!.result).toBe(
      "cetak_tidak_tersedia",
    );
    expect(
      (await m.kartu(id, "unduh", { dokumen: "laporan", version: versi }))!
        .result,
    ).toBe("cetak_tidak_tersedia");
    expect(bukti(id)).toEqual([]);
    expect(tanda(id)).toEqual([]);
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

describe("the checks of the new shape", () => {
  const tanpa = (awal: string) => (c: Cetakan) =>
    c.judul.filter((t) => !t.startsWith(awal));

  it("a report PDF that lacks a section, or holds an appendix, does not pass; the appendix's own proof is not touched", async () => {
    const { id, versi } = await dibuka((c) =>
      c.url.includes("/r/print/laporan")
        ? [...tanpa("3. ")(c), "Lampiran. Pertanyaan dan jawaban lengkap"]
        : c.judul,
    );
    const r = (await m.kartu(id, "bukti", { version: versi }))!;
    expect(r.result).toBe("bukti_gagal");
    expect(r.card.emas!.baca!.pdf).toMatchObject({
      laporan: {
        ok: false,
        problems: [
          "Bagian 3 tidak ada di PDF laporan.",
          "PDF laporan memuat lampiran.",
        ],
      },
      lampiran: { ok: true, problems: [] },
    });
    // Every print has a row of its own, so a failure never blocks a
    // retry.
    expect(bukti(id).map((b) => b.item)).toEqual([
      expect.stringMatching(new RegExp(`^${versi} laporan 20`)),
      expect.stringMatching(new RegExp(`^${versi} lampiran 20`)),
    ]);
  });

  it("an appendix PDF that does not list every question does not pass", async () => {
    const { id, versi } = await dibuka((c) => {
      if (!c.url.includes("/r/print/lampiran")) return c.judul;
      const pertama = c.judul.find((t) => t.startsWith("Pertanyaan: "))!;
      return c.judul.filter((t) => t !== pertama);
    });
    const r = (await m.kartu(id, "bukti", { version: versi }))!;
    expect(r.result).toBe("bukti_gagal");
    expect(r.card.emas!.baca!.pdf!.laporan).toMatchObject({ ok: true });
    expect(r.card.emas!.baca!.pdf!.lampiran).toMatchObject({
      ok: false,
      problems: [
        expect.stringMatching(
          /^PDF lampiran tidak memuat 1 dari 18 pertanyaan, misalnya "/,
        ),
      ],
    });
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

  it("a page Browser Run could not print records nothing", async () => {
    const { id, versi } = await dibuka();
    m.peramban.cetak = async () => new Response("down", { status: 500 });
    expect((await m.kartu(id, "bukti", { version: versi }))!.result).toBe(
      "cetak_gagal",
    );
    expect(bukti(id)).toEqual([]);
    expect((await m.kartu(id))!.card.emas!.baca!.pdf).toEqual({
      laporan: null,
      lampiran: null,
    });
  });

  it("masalahPdf: what each document must hold", () => {
    const buka = (judul: string[]) => inspectPdf(pdfTiruan(judul));
    const bagian = [1, 2, 3, 4, 5, 6, 7].map((n) => `${n}. Bagian`);
    const q = ["klinik gigi di Depok", 'harga "behel" & kawat <gigi>'];
    expect(masalahPdf("laporan", buka(["Judul", ...bagian]), q)).toEqual([]);
    expect(masalahPdf("laporan", buka(bagian.slice(0, 5)), q)).toEqual([
      "Bagian 6 tidak ada di PDF laporan.",
      "Bagian 7 tidak ada di PDF laporan.",
    ]);
    // "Temuan 1." or "Hal 2." is no section.
    expect(
      masalahPdf("laporan", buka(["Temuan 1. X", "Hal 2. Y"]), q),
    ).toHaveLength(7);
    expect(
      masalahPdf("laporan", buka([...bagian, "Lampiran B. Jawaban"]), q),
    ).toEqual(["PDF laporan memuat lampiran."]);
    const lampiran = [
      "Lampiran. Pertanyaan dan jawaban lengkap, per putaran",
      ...q.map(judulPertanyaan),
    ];
    expect(masalahPdf("lampiran", buka(lampiran), q)).toEqual([]);
    expect(masalahPdf("lampiran", buka(lampiran.slice(0, 2)), q)).toEqual([
      'PDF lampiran tidak memuat 1 dari 2 pertanyaan, misalnya "harga "behel" & kawat <gigi>".',
    ]);
    expect(masalahPdf("lampiran", buka(lampiran.slice(1)), q)).toEqual([
      "Judul lampiran tidak ada di PDF lampiran.",
    ]);
    expect(masalahPdf("lampiran", buka(lampiran), [])).toEqual([
      "Daftar pertanyaan pesanan ini tidak ditemukan.",
    ]);
    // Lampiran A and B are a fakta report's: not looked for here.
    expect(masalahPdf("laporan", buka(bagian), q).join(" ")).not.toMatch(
      /Lampiran [AB]/,
    );
    const rusak = inspectPdf(new TextEncoder().encode("not a pdf"));
    for (const d of ["laporan", "lampiran"] as const)
      expect(masalahPdf(d, rusak, q)).toEqual(["PDF tidak bisa dibuka."]);
  });
});

describe("the founder downloads both proof PDFs", () => {
  it("each download prints its document again with a new code, answers the file under its own name, and records its proof", async () => {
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
    expect(inspectPdf(bytes).opens).toBe(true);
    expect(inspectPdf(bytes).outline).toContain("1. Jawaban singkat");
    const lampiran = await m.tinjau(id, "unduh", {
      dokumen: "lampiran",
      version: versi,
    });
    expect(lampiran.headers.get("Content-Disposition")).toBe(
      "attachment; filename=\"Lampiran-Nuave.pdf\"; filename*=UTF-8''Lampiran-Nuave-Nirmala-Dental.pdf",
    );
    expect(
      inspectPdf(new Uint8Array(await lampiran.arrayBuffer())).outline.filter(
        (t) => t.startsWith("Pertanyaan: "),
      ),
    ).toHaveLength(180);
    expect(m.cetak.map((u) => new URL(u).pathname)).toEqual([
      "/r/print/laporan",
      "/r/print/lampiran",
    ]);
    // The downloads are proof prints: their results are on the card.
    expect((await m.kartu(id))!.card.emas!.baca!.pdf).toMatchObject({
      laporan: { ok: true },
      lampiran: { ok: true },
    });
    // A second download prints again, with another code, and is recorded
    // as a print of its own (PR 7b: the proof is the latest print).
    await m.tinjau(id, "unduh", { dokumen: "laporan", version: versi });
    expect(m.cetak).toHaveLength(3);
    expect(new Set(m.cetak.map((u) => new URL(u).hash)).size).toBe(3);
    expect(bukti(id).map((b) => [b.dokumen, b.ok])).toEqual([
      ["laporan", true],
      ["lampiran", true],
      ["laporan", true],
    ]);
    await tidakTerbit(m, id);
  });

  it("a download whose own print fails its checks hands over no file, says what failed, and withdraws the earlier pass: the proof is the latest print", async () => {
    let kurang = false;
    const { id, versi } = await dibuka((c) =>
      kurang ? c.judul.filter((t) => !t.startsWith("7. ")) : c.judul,
    );
    expect((await m.kartu(id, "bukti", { version: versi }))!.result).toBe(
      "bukti_lolos",
    );
    kurang = true;
    const r = await m.tinjau(id, "unduh", {
      dokumen: "laporan",
      version: versi,
    });
    expect(r.headers.get("Content-Type")).toContain("application/json");
    expect(r.headers.get("Content-Disposition")).toBeNull();
    const body = (await r.json()) as {
      result: string;
      masalah: string[];
      card: unknown;
    };
    expect(body.result).toBe("unduh_tidak_lolos");
    expect(body.masalah.length).toBeGreaterThan(0);
    expect(body.masalah.join(" ")).not.toMatch(/e-cek|isiSha|lampiranSha/);
    expect(body.card).toBeTruthy();
    expect(body.masalah).toEqual(["Bagian 7 tidak ada di PDF laporan."]);
    // PR 7b (settles review 293-N8): the failed print is on record beside
    // the earlier one, and it is the proof from now on. The card says
    // the report's PDF did not pass; the appendix's proof is untouched.
    expect(bukti(id).filter((b) => b.dokumen === "laporan")).toMatchObject([
      { ok: true, problems: [] },
      { ok: false, problems: body.masalah },
    ]);
    expect((await m.kartu(id))!.card.emas!.baca!.pdf).toMatchObject({
      laporan: { ok: false, problems: body.masalah },
      lampiran: { ok: true },
    });
    // "Cetak dan periksa" prints the failed document again, and only it.
    const dicetak = m.cetak.length;
    expect((await m.kartu(id, "bukti", { version: versi }))!.result).toBe(
      "bukti_gagal",
    );
    expect(m.cetak.slice(dicetak).map((u) => new URL(u).pathname)).toEqual([
      "/r/print/laporan",
    ]);
    // A print that passes is handed over again, and is the proof again.
    kurang = false;
    const lagi = await m.tinjau(id, "unduh", {
      dokumen: "laporan",
      version: versi,
    });
    expect(lagi.headers.get("Content-Type")).toBe("application/pdf");
    expect((await m.kartu(id))!.card.emas!.baca!.pdf).toMatchObject({
      laporan: { ok: true, problems: [] },
      lampiran: { ok: true },
    });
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
    });
  });

  it("at most 20 proof prints of one order a day, downloads included; the next day prints again", async () => {
    const { id, versi } = await dibuka();
    for (let i = 0; i < 20; i++) {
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
    // The next UTC day: prints again.
    m.majukan(24 * 3_600_000);
    expect((await m.kartu(id, "bukti", { version: versi }))!.result).toBe(
      "bukti_lolos",
    );
    expect(m.cetak).toHaveLength(21);
    await tidakTerbit(m, id);
  });

  it("bytes that are no PDF are not handed over", async () => {
    const { id, versi } = await dibuka(() => null);
    const r = await m.tinjau(id, "unduh", {
      dokumen: "laporan",
      version: versi,
    });
    expect(r.headers.get("Content-Type")).toContain("application/json");
    expect(((await r.json()) as { result: string }).result).toBe("cetak_gagal");
  });
});
