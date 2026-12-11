// @vitest-environment node
// The draft from the writer's parts, and the editor's pairs. The footnote
// tests are ported from the runner's spec
// (`scripts/clinic-replay/resep-emas.spec.ts` at 31c9d99): CI runs them
// here, on the spec's own made-up order.
import { describe, expect, it } from "vitest";

import {
  jawabanPasanganSah,
  paruhSunting,
  susunNaskah,
  terapkanSuntingan,
  tulisanPenulis,
} from "./naskah";

describe("the draft", () => {
  it("joins the writer's parts trimmed, without one that has nothing more to write", () => {
    const parts = [
      "  # Judul\n\nSatu.  \n",
      "(tidak ada temuan lagi)",
      "\nDua.",
    ];
    expect(tulisanPenulis(parts)).toEqual(["# Judul\n\nSatu.", "Dua."]);
    // However it is capitalised or spaced (288-N4).
    expect(
      tulisanPenulis([
        "Satu.",
        "  (Tidak ada temuan lagi)  \n",
        "(TIDAK ADA TEMUAN LAGI)",
      ]),
    ).toEqual(["Satu."]);
    expect(susunNaskah(parts)).toEqual({
      draf: "# Judul\n\nSatu.\n\nDua.\n",
      catatan: [],
    });
  });

  it("binds each part's footnotes in that part, numbered once over the draft", () => {
    const r = susunNaskah([
      "Satu.[^1]\n\n[^1]: https://a.test/",
      "Dua.[^1] Tiga.[^2]\n\n[^1]: https://b.test/",
    ]);
    expect(r.draf).toContain("Satu.[^1]");
    expect(r.draf).toContain("Dua.[^2]");
    expect(r.draf).toContain("[^1]: https://a.test/");
    expect(r.draf).toContain("[^2]: https://b.test/");
    expect(r.draf).not.toContain("Tiga.[^");
    expect(r.catatan).toEqual([
      "1 rujukan catatan kaki tanpa isi di bagian tulisannya sendiri dibuang ([^2])",
    ]);
  });
});

describe("the editor's pairs", () => {
  const draf =
    "## 1. Satu\n\nTeks satu.\n\n## 3. Tiga\n\nTeks tiga.\n\n## 4. Empat\n\nTeks empat.\n";

  it("two halves at section 4; in the rehearsal a draft with no such heading is cut in the middle", () => {
    expect(paruhSunting(draf)).toEqual([
      "## 1. Satu\n\nTeks satu.\n\n## 3. Tiga\n\nTeks tiga.\n\n",
      "## 4. Empat\n\nTeks empat.\n",
    ]);
    expect(paruhSunting(draf, true)).toEqual(paruhSunting(draf));
    expect(paruhSunting("abcd")).toEqual(["abcd"]);
    expect(paruhSunting("abcd", true)).toEqual(["ab", "cd"]);
  });

  it("applies each half's pairs to the whole draft in turn", () => {
    const r = terapkanSuntingan(draf, [
      '{"ganti":[{"lama":"Teks satu.","baru":"Teks pertama."},{"lama":"tidak ada","baru":"x"}]}',
      '```json\n{"ganti":[{"lama":"Teks  empat.","baru":"Teks keempat."},]}\n```',
    ]);
    expect(r.teks).toBe(
      "## 1. Satu\n\nTeks pertama.\n\n## 3. Tiga\n\nTeks tiga.\n\n## 4. Empat\n\nTeks keempat.\n",
    );
    expect(r.pasangan).toEqual({
      diterapkan: 2,
      longgar: 1,
      gagal: ["tidak ada"],
    });
    expect(r.penyunting).toBe("selesai");
  });

  it("a half whose call failed ends the editing; the draft goes on with the pairs that did apply", () => {
    const satu = '{"ganti":[{"lama":"Teks satu.","baru":"Teks pertama."}]}';
    const separuh = terapkanSuntingan(draf, [satu, null]);
    expect(separuh.penyunting).toBe("separuh");
    expect(separuh.teks).toContain("Teks pertama.");
    expect(separuh.pasangan.diterapkan).toBe(1);
    const tidak = terapkanSuntingan(draf, [null, satu]);
    expect(tidak).toEqual({
      teks: draf,
      pasangan: { diterapkan: 0, longgar: 0, gagal: [] },
      penyunting: "tidak jalan",
    });
  });

  it("an answer that cannot be read as pairs is a failed call", () => {
    expect(jawabanPasanganSah('{"ganti":[]}')).toBe(true);
    expect(jawabanPasanganSah("Maaf, saya tidak bisa.")).toBe(false);
    // Read, but holding no pair: nothing is applied.
    expect(terapkanSuntingan(draf, ['{"ganti":[]}']).teks).toBe(draf);
  });
});
