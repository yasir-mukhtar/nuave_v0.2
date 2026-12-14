// @vitest-environment node
/**
 * PR 8 of the gold recipe port: a printed PDF counts as "opens" only when a
 * real PDF reader loads the whole file and finds at least one page
 * (`bukaPdf`). The old structural look (`inspectPdf`, kept for the fakta
 * proof) took a 59-byte stand-in for a PDF of one page.
 */
import { describe, expect, it } from "vitest";

import { inspectPdf } from "../proof-pdf";
import { bukaPdf } from "./buka-pdf";
import { PDF_PALSU_59, pdfTiruan } from "./cetak.test-helper";

describe("bukaPdf: a real PDF reader decides whether a PDF opens", () => {
  it("the 59-byte stand-in of Astra's critique no longer counts as open", async () => {
    expect(PDF_PALSU_59.length).toBe(59);
    // What the old look said of it, and still says (the fakta proof).
    expect(inspectPdf(PDF_PALSU_59)).toMatchObject({ opens: true, pages: 1 });
    // The reader refuses it.
    const b = await bukaPdf(PDF_PALSU_59);
    expect(b).toMatchObject({ terbuka: false, halaman: 0, judul: null });
    expect(b.galat).toBeTruthy();
  });

  it("a whole PDF opens, with its pages and its outline when it has one", async () => {
    expect(await bukaPdf(pdfTiruan(["1. Satu", "2. Dua"], 4))).toEqual({
      terbuka: true,
      halaman: 4,
      judul: ["1. Satu", "2. Dua"],
      galat: null,
    });
    // No outline (the customer's print settings write none).
    expect(await bukaPdf(pdfTiruan(null, 2))).toEqual({
      terbuka: true,
      halaman: 2,
      judul: null,
      galat: null,
    });
    // A title in another script, UTF-16 as Chromium writes it.
    expect((await bukaPdf(pdfTiruan(["Pertanyaan: “klinik”"]))).judul).toEqual([
      "Pertanyaan: “klinik”",
    ]);
  });

  it("refuses what is not a whole PDF with at least one page", async () => {
    const utuh = pdfTiruan(["1. Satu"], 3);
    const coba = async (bytes: Uint8Array) => (await bukaPdf(bytes)).terbuka;
    expect(await coba(utuh)).toBe(true);
    // Nothing, an error page, another file.
    expect(await coba(new Uint8Array(0))).toBe(false);
    expect(await coba(new TextEncoder().encode("not a pdf"))).toBe(false);
    expect(
      await coba(
        new TextEncoder().encode(
          "TimeoutError: Waiting for selector failed: 20000ms exceeded",
        ),
      ),
    ).toBe(false);
    // Cut short: the end marker is gone, or the middle is.
    expect(await coba(utuh.slice(0, utuh.length - 20))).toBe(false);
    expect(await coba(utuh.slice(0, Math.floor(utuh.length / 2)))).toBe(false);
    // The header broken.
    const kepala = utuh.slice();
    kepala[1] = 0x58;
    expect(await coba(kepala)).toBe(false);
    // A PDF with no page.
    const kosong = await bukaPdf(pdfTiruan(null, 0));
    expect(kosong).toMatchObject({ terbuka: false, halaman: 0 });
    expect(kosong.galat).toBe("PDF tanpa halaman");
  });
});
