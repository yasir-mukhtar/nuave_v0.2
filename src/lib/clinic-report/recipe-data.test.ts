import { describe, expect, it } from "vitest";

import { parseJobs, readParse } from "./recipe-data";

describe("readParse", () => {
  it("reads the clinic list and marks quotes found in the answer", () => {
    const answer = "**Orange Dental** Rp249.000, harga pasti.";
    const parsed = readParse(
      'Ini JSON: {"klinik":[{"nama":"Orange","urutan":1,"peran":"rekomendasi_utama","kutipan":"Orange Dental Rp249.000"},{"nama":"X","urutan":2,"peran":"dalam_daftar","kutipan":"tidak ada"}]}',
      answer,
    );
    expect(parsed?.map((k) => k.kutipan_cocok)).toEqual([true, false]);
  });
  it("returns null for an answer with no clinic list", () => {
    expect(readParse("maaf", "x")).toBeNull();
    expect(readParse('{"lain": 1}', "x")).toBeNull();
  });
});

describe("parseJobs", () => {
  it("parses ChatGPT answers and Google AI Overviews that have text", () => {
    const jobs = parseJobs({
      questions: [{ code: "H1", text: "biaya scaling", named: false }],
      chatgpt: [
        { code: "H1", repeat: 1, result: { markdown: "jawaban" } },
        { code: "H1", repeat: 2, result: null },
      ],
      google: [
        {
          code: "H1",
          repeat: 1,
          result: { items: [{ type: "ai_overview", markdown: "ringkasan" }] },
        },
        { code: "H1", repeat: 2, result: { items: [{ type: "organic" }] } },
      ],
    });
    expect(jobs.map((j) => j.key)).toEqual(["chatgpt-H1-1", "google-H1-1"]);
  });
});
