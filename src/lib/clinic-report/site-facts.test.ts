import { describe, expect, it } from "vitest";

import { loadEstetika, loadEstetikaSite } from "./estetika-fixture";
import { siteFacts, unescapeHtml } from "./site-facts";

// Spec 029 AC-01: the same 13 site facts `uji-situs.py` checks, verified for
// the Estetika report (2026-11-27).
describe("siteFacts on the saved Estetika pages", () => {
  const { plain, withJs } = loadEstetikaSite();
  const d = siteFacts(plain, withJs, loadEstetika().wordsToCheck);
  const hours = d.openingHourVersions.map((v) => v[0]);

  it.each([
    ["articles", d.articles, 23],
    ["no price page", d.pricePages, []],
    ["articles with rupiah prices", Object.keys(d.rupiahSentences).length, 3],
    ["versions of the opening hours", hours.length, 3],
    ["contact page says 20.00", hours.some((h) => h.includes("20.00")), true],
    [
      "Sunday by appointment",
      hours.some((h) => h.includes("Perjanjian")),
      true,
    ],
    [
      "doctor schedule only with JavaScript",
      "estetikadental_com_jadwal_dokter_" in d.onlyWithJavaScript,
      true,
    ],
    [
      "no other page flagged for JavaScript",
      Object.keys(d.onlyWithJavaScript).length,
      1,
    ],
    ["insurance logos", d.partnerLogos["estetikadental_com_"]?.count, 19],
    [
      "logos with meaningful alt text",
      d.partnerLogos["estetikadental_com_"]?.meaningfulAlt,
      0,
    ],
    [
      "structured clinic hours",
      d.structuredClinic?.["openingHours"],
      ["Mo,Tu,We,Th,Fr,Sa 09:00-21:00"],
    ],
    ["word cicilan absent", d.wordsOnSite["cicilan"], false],
    ["word HDmall absent", d.wordsOnSite["HDmall"], false],
  ])("%s", (_label, actual, expected) => {
    expect(actual).toEqual(expected);
  });
});

describe("unescapeHtml", () => {
  it("decodes numeric and named entities like Python's html.unescape", () => {
    expect(
      unescapeHtml("Senin &ndash; Jum&#39;at &amp; Sabtu&nbsp;09.00"),
    ).toBe("Senin – Jum'at & Sabtu 09.00");
  });
});
