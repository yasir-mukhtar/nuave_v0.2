// @vitest-environment node
import { describe, expect, it } from "vitest";

import { htmlImageTexts } from "../answer-text";
import { textFromHtml } from "../site-facts";
import { bidangObjek, halamanSitus } from "./halaman";

// PR 9 of the gold recipe port: a crawled page is read without making its
// HTML, and gives exactly what JSON.parse and htmlImageTexts gave.

/** The page as the case read it before PR 9. */
function lama(body: string) {
  const p = JSON.parse(body) as {
    url: string;
    plain?: string | null;
    rendered?: string | null;
  };
  const url = p.url;
  const text = p.rendered ?? (p.plain ? textFromHtml(p.plain) : "");
  return {
    url,
    text,
    ...(text.trim() ? { gambarTeks: htmlImageTexts(p.plain ?? null) } : {}),
  };
}

const sama = (body: string) =>
  expect(JSON.stringify(halamanSitus(body))).toBe(JSON.stringify(lama(body)));

const rekam = (plain: unknown, rendered: unknown = "Teks halaman.") =>
  JSON.stringify({ url: "https://melatidental.test/a", plain, rendered });

describe("a crawled page read without its HTML", () => {
  it("finds every image's alt and title texts, as htmlImageTexts does", () => {
    const html =
      '<p>Behel</p><img src="a.jpg" alt="Behel metal &amp; keramik"><IMG title=\'Promo "Desember"\' alt="">' +
      '<img\nsrc=x alt = "baris\tbaru">\n<img src="tanpa-teks.png"><imgx alt="bukan gambar"><img alt="\\\\garis\\" miring">';
    const body = rekam(html);
    sama(body);
    expect(halamanSitus(body).gambarTeks).toEqual(htmlImageTexts(html));
    expect(halamanSitus(body).gambarTeks?.images).toBe(5);
  });

  it("never keeps the HTML", () => {
    const h = halamanSitus(rekam('<img alt="satu">'.repeat(3)));
    expect(Object.keys(h).sort()).toEqual(["gambarTeks", "text", "url"]);
    expect(JSON.stringify(h)).not.toContain("<img");
  });

  it("reads no tag past the end of the HTML, nor in another field", () => {
    // The HTML is cut in the middle of a tag (the crawl keeps 400,000
    // characters), and the rendered text names a tag with a ">".
    sama(
      rekam('<img alt="ada"><img alt="terpotong', 'Kode <img alt="x"> di teks'),
    );
    sama(rekam("<img", "> di teks"));
    sama(rekam("<p>tanpa gambar</p>", '<img alt="hanya di teks">'));
  });

  it("is exact with every escape JSON.stringify writes", () => {
    const html = `<img alt="\u0001kontrol\u001f" title="😀 senyum"><img alt="${"\ud800"}setengah"><img alt='tab\there'\r\n>`;
    sama(rekam(html));
  });

  it("falls back to JSON.parse for an escape that could hide a tag", () => {
    // Valid JSON that JSON.stringify never writes: < is "<".
    const body =
      '{"url":"u","plain":"\\u003cimg alt=\\"tersembunyi\\"> <img alt=\\"biasa\\">","rendered":"t"}';
    sama(body);
    expect(halamanSitus(body).gambarTeks?.images).toBe(2);
    // An escaped backslash before a "u" is no escape.
    sama('{"url":"u","plain":"\\\\u003c <img alt=\\"x\\">","rendered":"t"}');
  });

  it("takes the text from the HTML when there is no rendered text, and reads images only for a page with text", () => {
    sama(rekam("<h1>Judul</h1><img alt='gambar'>", null));
    sama(rekam("<img alt='gambar'>", null));
    sama(rekam("", null));
    sama(rekam(null, null));
    sama(rekam(null, "teks"));
    sama(rekam("<img alt='x'>", "   "));
    sama(JSON.stringify({ url: "u", rendered: "teks" }));
    sama(JSON.stringify({ url: "u", plain: "<img alt='x'>" }));
  });

  it("reads a key written twice as JSON.parse does, and any spacing", () => {
    sama(
      '{"url":"a","plain":"<img alt=\\"lama\\">","rendered":"t","plain":"<img alt=\\"baru\\">"}',
    );
    sama(
      ' {\n  "url" : "a" ,\r\n\t"rendered": "t",  "plain" :"<img alt=\\"x\\">" ,"lain":[1,-2.5e+3,{"a":[true,false,null]}]\n} ',
    );
  });

  it("throws what JSON.parse throws, for a body that is not JSON", () => {
    for (const body of [
      '{"url":"a","plain":"<img alt=\\"x\\">"',
      '{"url":"a","plain":"<img \u0001"}',
      '{"url":"a","plain":"\\x"}',
      '{"url":01}',
      "",
    ])
      expect(() => halamanSitus(body)).toThrow(SyntaxError);
    // Not an object: read as it was read before, and fails the same way.
    expect(() => halamanSitus("null")).toThrow(TypeError);
  });

  it("checks the JSON grammar as JSON.parse does", () => {
    const cases = [
      "{}",
      '{"a":"b"}',
      '{"a":[1,2,{"b":null}],"c":-0.5E-7}',
      '{"a":1,}',
      '{"a" 1}',
      '{"a":[1,]}',
      '{"a":tru}',
      '{"a":1}x',
      '{"a":"\\u12G4"}',
      '{"a":-}',
      '{"a":1.}',
      '{"a":.5}',
      '{"a":"\t"}',
      "[1]",
      '"x"',
    ];
    for (const c of cases) {
      let ok = true;
      try {
        const v = JSON.parse(c);
        ok = typeof v === "object" && v !== null && !Array.isArray(v);
      } catch {
        ok = false;
      }
      expect(bidangObjek(c) !== null, c).toBe(ok);
    }
  });

  it("gives the same page as before on many made-up records", () => {
    let seed = 7;
    const acak = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed % n;
    };
    const potongan = [
      "<img",
      " alt=",
      ' title="',
      "'",
      '"',
      ">",
      "\\",
      "\n",
      "\t",
      "&amp;",
      "&#39;",
      "IMG",
      "<p>",
      "teks biasa",
      "\u0007",
      "\ud83d",
      "\ude00",
      "é",
      "=",
      " ",
    ];
    for (let i = 0; i < 400; i++) {
      const html = Array.from(
        { length: 5 + acak(40) },
        () => potongan[acak(potongan.length)],
      ).join("");
      sama(rekam(acak(5) === 0 ? null : html, acak(4) === 0 ? null : html));
    }
  });
});
