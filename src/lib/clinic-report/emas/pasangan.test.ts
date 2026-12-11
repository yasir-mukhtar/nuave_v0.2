// @vitest-environment node
// Ported from the runner's spec (`scripts/clinic-replay/resep-emas.spec.ts`
// at 31c9d99): CI runs them here.
import { describe, expect, it } from "vitest";

import { bacaPasangan, rapikanPenanda, terapkanPasangan } from "./pasangan";

describe("replacement pairs", () => {
  it("applies editor pairs loosely on spaces and quotation marks, and counts the ones that fail", () => {
    const r = terapkanPasangan(
      "ChatGPT menulis “Buka sampai 21.00” di dua jawaban.\nHarga  belum ada.",
      [
        {
          lama: 'menulis "Buka sampai 21.00" di',
          baru: 'menulis "Buka sampai 21.00" pada',
        },
        { lama: "Harga belum ada.", baru: "Harga belum tertulis." },
        { lama: "tidak ada di teks", baru: "x" },
        { lama: "a", baru: "b" },
      ],
    );
    expect(r.text).toBe(
      'ChatGPT menulis "Buka sampai 21.00" pada dua jawaban.\nHarga belum tertulis.',
    );
    expect(r).toMatchObject({ diterapkan: 2, longgar: 2 });
    expect(r.gagal).toEqual(["tidak ada di teks", "a"]);
  });

  it("an empty old text is a failed pair; a replacement with $ is taken as written", () => {
    const r = terapkanPasangan("Harga Rp5.000.000.", [
      { lama: "  ", baru: "x" },
      { lama: "Rp5.000.000", baru: "$& $1 Rp6.000.000" },
    ]);
    expect(r.gagal).toEqual([""]);
    expect(r.text).toBe("Harga $& $1 Rp6.000.000.");
  });

  it("reads dirty pairs as a real model writes them, for the correction and the editor", () => {
    const want = [{ lama: "di 2 dari 2 jawaban", baru: "di 1 dari 2 jawaban" }];
    const fenced =
      '```json\n{"ganti":[{"lama":"di 2 dari 2 jawaban","baru":"di 1 dari 2 jawaban"}]}\n```';
    expect(bacaPasangan(fenced)).toEqual(want);
    const curly =
      "Berikut perbaikannya:\n```\n{“ganti”:[{“lama”: “di 2 dari 2 jawaban”, “baru”: “di 1 dari 2 jawaban”},]}\n```";
    expect(bacaPasangan(curly)).toEqual(want);
    // Curly marks inside a value stay.
    expect(
      bacaPasangan(
        '{"ganti":[{"lama":"menulis “Buka” di","baru":"menulis “Buka sampai 21.00” di"}]}',
      ),
    ).toEqual([
      { lama: "menulis “Buka” di", baru: "menulis “Buka sampai 21.00” di" },
    ]);
    expect(bacaPasangan("Tidak ada yang perlu diganti.")).toBeNull();
    // A pair with double spaces and straight quotes applies to curly ones.
    const r = terapkanPasangan(
      "ChatGPT menulis “Buka sampai 21.00” di  dua jawaban.",
      [
        {
          lama: 'menulis "Buka sampai 21.00" di dua',
          baru: "menulis jam buka di dua",
        },
      ],
    );
    expect(r.text).toBe("ChatGPT menulis jam buka di dua jawaban.");
  });

  it("puts every table marker as code knows it, however the writer or a pair wrote it", () => {
    expect(
      rapikanPenanda(
        "A\n[[table: questions]]\nB [[Tabel: Merek]] [[tabel:situs]]\n[tabel:profil]\n\\[\\[tabel:pertanyaan\\]\\]\n[[tabel:lain]]",
      ),
    ).toBe(
      "A\n\n[[tabel:pertanyaan]]\n\nB\n\n[[tabel:merek]]\n\n[[tabel:situs]]\n\n[[tabel:profil]]\n\n[[tabel:pertanyaan]]\n\n[[tabel:lain]]",
    );
  });
});
