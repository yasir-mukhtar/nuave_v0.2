import { describe, expect, it } from "vitest";

import { countFacts, withoutImages } from "./count";
import { loadEstetika } from "./estetika-fixture";

// Spec 029 AC-01: the same 27 numbers `uji-hitung.py` checks, verified by
// four checking layers for the Estetika report (2026-11-27).
describe("countFacts on the saved Estetika data", () => {
  const e = loadEstetika();
  const { facts } = countFacts(
    e.clinic,
    e.brands,
    e.questions,
    e.chatgpt,
    e.google,
  );
  const c = facts.chatgpt;
  const g = facts.google;
  const brand = (t: Array<[string, number]>, name: string) =>
    new Map(t).get(name);

  it.each([
    ["ChatGPT unnamed answers that name Estetika", c.unnamedMentions, 13],
    ["ChatGPT unnamed answers", c.unnamedAnswers, 42],
    [
      "unnamed questions that name Estetika at least once",
      c.unnamedQuestionsMentioned,
      7,
    ],
    ["named answers that name Estetika", c.namedMentions, 8],
    ["named answers citing the site", c.namedCiteOwnSite, 7],
    ["unnamed answers citing the site", c.unnamedCiteOwnSite, 4],
    ["group Tempat", c.byGroup["Tempat"].mentions, 2],
    ["group Perawatan", c.byGroup["Perawatan"].mentions, 4],
    ["group Harga", c.byGroup["Harga"].mentions, 2],
    [
      "group Asuransi",
      c.byGroup["Asuransi, akreditasi, dan cicilan"].mentions,
      5,
    ],
    ["brand FDC", brand(c.brandsUnnamed, "FDC Dental Clinic"), 14],
    ["brand Orange", brand(c.brandsUnnamed, "Orange Dental"), 14],
    ["brand OMDC", brand(c.brandsUnnamed, "OMDC"), 12],
    ["brand YARSI", brand(c.brandsUnnamed, "RSGM YARSI"), 11],
    ["brand Satu Dental", brand(c.brandsUnnamed, "Satu Dental"), 9],
    ["AI Overview shown, unnamed", g.aiShownUnnamed, 4],
    ["AI Overview names Estetika, unnamed", g.aiMentionsUnnamed, 0],
    ["AI Overview names Estetika, named", g.aiMentionsNamed, 12],
    ["map pack shown, unnamed", g.mapShownUnnamed, 39],
    ["map pack names Estetika", g.mapMentionsUnnamed, 1],
    ["map packs with 4 clinics", g.mapSizes["4"], 5],
    ["site in top 10, unnamed", g.ownSiteTop10Unnamed, 0],
    ["Instagram in top 10, unnamed", g.instagramTop10Unnamed.length, 2],
    ["map FDC", brand(g.brandsMap, "FDC Dental Clinic"), 33],
    ["map Audy", brand(g.brandsMap, "Audy Dental"), 24],
    ["AI OMDC", brand(g.brandsAi, "OMDC"), 3],
    ["AI Ocean", brand(g.brandsAi, "Ocean Dental"), 3],
  ])("%s", (_label, actual, expected) => {
    expect(actual).toBe(expected);
  });
});

describe("withoutImages", () => {
  it("drops image captions but keeps the text around them", () => {
    expect(withoutImages("a ![Estetika Dental](https://x/y.png) b")).toBe(
      "a  b",
    );
  });
});

// Spec 031 D1: a name shown only in ChatGPT's local-business cards counts as
// a card mention, not a text mention (Orange, "promo scaling", answer 4).
describe("text and card mentions", () => {
  const clinic = {
    name: "Orange Dental House",
    brandPattern: "orange dental",
    domain: "orangedentalhouse.com",
  };
  const q = [
    {
      code: "L2",
      text: "klinik gigi Depok yang ada promo scaling",
      named: false,
    },
  ];
  const card = {
    type: "chat_gpt_local_businesses",
    items: [{ title: "Klinik Gigi Orange Dental Sawangan" }],
  };
  const asks = [
    {
      code: "L2",
      repeat: 1,
      result: { markdown: "Orange Dental Depok, Rp249.000.", items: [] },
    },
    {
      code: "L2",
      repeat: 2,
      result: { markdown: "Klinik lain saja.", items: [card] },
    },
    {
      code: "L2",
      repeat: 3,
      result: { markdown: "![Orange Dental](x.png) Klinik lain.", items: [] },
    },
  ];
  const { facts } = countFacts(clinic, [], q, asks as never, []);
  const row = facts.byQuestion.L2;

  it("keeps the combined count as before", () => {
    expect(row.chatgptMentions).toBe(2);
  });
  it("counts text and cards apart, and ignores image captions", () => {
    expect(row.chatgptTextMentions).toBe(1);
    expect(row.chatgptCardMentions).toBe(1);
  });
});
