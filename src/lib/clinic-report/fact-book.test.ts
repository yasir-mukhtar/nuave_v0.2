import { describe, expect, it } from "vitest";

import type { Ask, ChatgptRaw, GoogleRaw, ReportQuestion } from "./count";
import { answerText } from "./answer-text";
import { buildFactBook } from "./fact-book";
import { renderRefs } from "./fact-refs";
import {
  cohortProblems,
  compactBook,
  compactProblems,
} from "./fact-book.test-helper";

const questions: ReportQuestion[] = [
  {
    code: "P2",
    text: "dokter gigi spesialis ortodonti di Depok",
    named: false,
  },
  { code: "N1", text: "Nirmala Dental Depok bagus nggak", named: true },
] as ReportQuestion[];

const gpt = (
  code: string,
  repeat: number,
  markdown: string,
  cards: string[] = [],
): Ask<ChatgptRaw> => ({
  code,
  repeat,
  result: {
    markdown,
    items: cards.length
      ? [
          {
            type: "chat_gpt_local_businesses",
            items: cards.map((title) => ({ title })),
          },
        ]
      : [],
  },
});

const chatgpt: Ask<ChatgptRaw>[] = [
  gpt(
    "P2",
    1,
    "**1. FDC Dental** lalu Klinik Gigi Nirmala. [nirmaladental.com](https://nirmaladental.com/a)",
  ),
  // Name only in a link label and the site address: not mentioned (R-02).
  gpt(
    "P2",
    2,
    "FDC Dental. Sumber: [Nirmala Dental](https://nirmaladental.com/) nirmaladental.com",
  ),
  // Name only in a map card: not mentioned, counted as a card.
  gpt("P2", 3, "FDC Dental saja.", ["Nirmala Dental Clinic"]),
  { code: "P2", repeat: 4, result: null },
  gpt("N1", 1, "Nirmala Dental punya rating bagus."),
];

const google: Ask<GoogleRaw>[] = [
  { code: "P2", repeat: 1, result: { items: [{ type: "organic" }] } },
  {
    code: "N1",
    repeat: 1,
    result: {
      items: [
        {
          type: "ai_overview",
          markdown: "Nirmala Dental Clinic Depok buka setiap hari.",
        },
      ],
    },
  },
];

const book = buildFactBook({
  questions,
  chatgpt,
  google,
  own: { brand: "Nirmala Dental", forms: ["\\bnirmala\\b"] },
  competitors: [{ brand: "FDC Dental Clinic", forms: ["\\bFDC\\b"] }],
});

describe("Spec 032 R-01 answer text", () => {
  it("drops links, site addresses and images, and keeps labels apart", () => {
    const t = answerText(
      "Lihat ![x](https://a.b/c.png) [Situs Nirmala](https://nirmaladental.com) atau nirmaladental.com/harga.",
    );
    expect(t.body).not.toMatch(/nirmala/i);
    expect(t.linkLabels).toBe("Situs Nirmala");
    expect(t.urls).toEqual(["https://nirmaladental.com"]);
  });
});

describe("Counting rule of 7 December 2026: a clinic name that is link text inside an answer sentence", () => {
  const ov = (markdown: string): Ask<GoogleRaw> => ({
    code: "N1",
    repeat: 1,
    result: { items: [{ type: "ai_overview", markdown }] },
  });
  const sendiri = (markdown: string) =>
    buildFactBook({
      questions,
      chatgpt: [],
      google: [ov(markdown)],
      own: { brand: "Nirmala Dental", forms: ["\\bnirmala\\b"] },
      competitors: [],
    }).facts["google.N1.sendiri"].x;
  // G-N1-3 of the AC-07 order, shortened.
  const kalimat =
    "Ulasannya [Awal sorotan] tergolong **sangat bagus** , dengan rating **4,8 dari 5** (berdasarkan 191 ulasan) [Akhir sorotan] di [Nirmala Dental Clinic](https://google.com/goto?url=x) yang berlokasi di Jl. Margonda No.492A, Depok.[[1]](https://www.google.com/searchviewer/10)";

  it("counts the name inside the sentence; the evidence text keeps its old reading", () => {
    expect(sendiri(kalimat)).toBe(1);
    const t = answerText(kalimat);
    expect(t.countBody).toMatch(/di\s+Nirmala Dental Clinic\s+yang berlokasi/);
    expect(t.body).not.toMatch(/nirmala/i);
  });

  it("does not count the same link in a sources list, a citation, a label line, or as an address", () => {
    const tanpa = kalimat.replace(
      "di [Nirmala Dental Clinic](https://google.com/goto?url=x) yang",
      "di klinik yang",
    );
    for (const md of [
      `${tanpa}\n\nSumber:\n- [Nirmala Dental Clinic](https://google.com/goto?url=x)`,
      `${tanpa}\n\nSumber tambahan:\n- [Nirmala Dental Clinic](https://google.com/goto?url=x) – tercantum menerima BPJS.`,
      `${tanpa}\n\nSumber: [Situs resmi Nirmala Dental](https://nirmaladental.com/).`,
      `${tanpa}\n\n- **Situs Resmi:** [Nirmala Dental Clinic](https://nirmaladental.com/)`,
      `${tanpa} ([Nirmala Dental Clinic](https://nirmaladental.com/))`,
      `${tanpa}\n\n[Website resmi Nirmala Dental](https://nirmaladental.com/) · [Ulasan](https://maps.google.com/)`,
      `${tanpa} Lihat ulasan pasien di [nirmala.example.com](https://nirmala.example.com/) juga.`,
    ]) {
      expect(sendiri(md), md).toBe(0);
      expect(answerText(md).countBody, md).not.toMatch(/nirmala/i);
    }
    // A citation after a full stop, and a "Label – note" item with no
    // sources line above it, do not count either.
    for (const md of [
      `${tanpa} Buka setiap hari. [Nirmala Dental](https://nirmaladental.com/)`,
      `${tanpa}\n\n- [Nirmala Dental](https://nirmaladental.com/) – tercantum menerima BPJS.`,
      `${tanpa}\n\n**Website:** [Nirmala Dental Clinic](https://nirmaladental.com/)`,
    ])
      expect(sendiri(md), md).toBe(0);
    // A short sentence counts: one word on each side is enough.
    for (const md of [
      `${tanpa} Kunjungi [Nirmala Dental](https://nirmaladental.com/) besok.`,
      `${tanpa} Lihat [Situs Nirmala](https://nirmaladental.com/) atau nirmaladental.com/harga.`,
    ])
      expect(sendiri(md), md).toBe(1);
    // A label inside a sentence that goes on after it counts too.
    expect(
      sendiri(
        `${tanpa}\n\nBerdasarkan informasi resmi [Nirmala Dental](https://nirmaladental.com/) dan mitra klinik, asuransinya banyak.`,
      ),
    ).toBe(1);
  });

  it("a label at the end of a sentence counts; a label after the full stop does not (Lampiran A)", () => {
    const tanpa = kalimat.replace(
      "di [Nirmala Dental Clinic](https://google.com/goto?url=x) yang",
      "di klinik yang",
    );
    expect(
      sendiri(
        `${tanpa} Klinik terbaik adalah [Nirmala Dental](https://nirmaladental.com/).`,
      ),
    ).toBe(1);
    expect(
      sendiri(
        `${tanpa} Klinik ini buka setiap hari. [Nirmala Dental](https://nirmaladental.com/)`,
      ),
    ).toBe(0);
  });

  it("an item under a sources line does not count, also after an item that is only a link", () => {
    const tanpa = kalimat.replace(
      "di [Nirmala Dental Clinic](https://google.com/goto?url=x) yang",
      "di klinik yang",
    );
    const item =
      "[Nirmala Dental Clinic](https://nirmaladental.com/) tercantum menerima BPJS.";
    // The item right under the sources line: the search finds the line.
    expect(sendiri(`${tanpa}\n\nSumber:\n- ${item}`)).toBe(0);
    // An item that is only a link stands between: "-", "+" or "1." is
    // left of it once the link is taken out, and the search goes on up.
    for (const md of [
      `${tanpa}\n\nSumber:\n- [Alodokter](https://alodokter.com/)\n- ${item}`,
      `${tanpa}\n\nSumber:\n+ [Alodokter](https://alodokter.com/)\n+ ${item}`,
      `${tanpa}\n\nReferensi:\n1. [Alodokter](https://alodokter.com/)\n2. ${item}`,
    ])
      expect(sendiri(md), md).toBe(0);
    // A "*" item loses its mark with the emphasis stars: it is still an
    // item under the sources line.
    for (const md of [
      `${tanpa}\n\nSumber:\n* ${item}`,
      `${tanpa}\n\nSumber:\n* [Alodokter](https://alodokter.com/)\n* ${item}`,
    ])
      expect(sendiri(md), md).toBe(0);
    // The same items with no sources line above them are sentences.
    for (const md of [
      `${tanpa}\n\n- [Alodokter](https://alodokter.com/)\n- ${item}`,
      `${tanpa}\n\n* [Alodokter](https://alodokter.com/)\n* ${item}`,
    ])
      expect(sendiri(md), md).toBe(1);
  });

  it("an item under a sources heading with no colon, or nested under a sources item, does not count (review 114 N4)", () => {
    const tanpa = kalimat.replace(
      "di [Nirmala Dental Clinic](https://google.com/goto?url=x) yang",
      "di klinik yang",
    );
    const item =
      "[Nirmala Dental Clinic](https://nirmaladental.com/) tercantum menerima BPJS.";
    for (const md of [
      // A heading or a bold line that is only a sources name.
      `${tanpa}\n\n### Sumber\n- ${item}`,
      `${tanpa}\n\n## Referensi tambahan\n\n1. [Alodokter](https://alodokter.com/)\n2. ${item}`,
      `${tanpa}\n\n**Sumber**\n- ${item}`,
      `${tanpa}\n\n__Sumber__\n* ${item}`,
      // Items nested under a sources item, at any depth.
      `${tanpa}\n\n- Sumber:\n  - ${item}`,
      `${tanpa}\n\n* **Sumber**\n  * [Alodokter](https://alodokter.com/)\n  * ${item}`,
      `${tanpa}\n\n1. Referensi:\n   - Klinik di Depok\n     - ${item}`,
    ])
      expect(sendiri(md), md).toBe(0);
    for (const md of [
      // A heading that is not a sources name, or a plain line with no
      // colon: the items are sentences.
      `${tanpa}\n\n### Rekomendasi klinik\n- ${item}`,
      `${tanpa}\n\n**Klinik pilihan**\n- ${item}`,
      `${tanpa}\n\nSitus klinik ini lengkap\n- ${item}`,
      // A heading that only starts with a sources word.
      `${tanpa}\n\n**Sumber** lain yang menyebut klinik ini\n- ${item}`,
      // Nested under an item that is not a sources item.
      `${tanpa}\n\n- Klinik pilihan:\n  - ${item}`,
      // An item at the same depth after a "Sumber:" item is not under it.
      `${tanpa}\n\n- Sumber: [Alodokter](https://alodokter.com/)\n- ${item}`,
      // A sources item earlier in the list is not this item's parent.
      `${tanpa}\n\n- Sumber:\n  - [Alodokter](https://alodokter.com/)\n- Klinik pilihan:\n  - ${item}`,
      // A new line that is not a sources line ends the sources list.
      `${tanpa}\n\nSumber:\n- [Alodokter](https://alodokter.com/)\n\nRekomendasi klinik:\n- ${item}`,
      `${tanpa}\n\n### Sumber\n- [Alodokter](https://alodokter.com/)\n\n### Pilihan lain\n- ${item}`,
    ])
      expect(sendiri(md), md).toBe(1);
  });
  it("a heading counts as a sources list only when it is a sources name, not any heading that starts with one (second review of PR #282)", () => {
    const tanpa = kalimat.replace(
      "di [Nirmala Dental Clinic](https://google.com/goto?url=x) yang",
      "di klinik yang",
    );
    const saran =
      "Kami menyarankan [Nirmala Dental](https://nirmaladental.com/) untuk konsultasi.";
    // A referral, not a list of sources: the recommendation counts.
    for (const md of [
      `${tanpa}\n\n### Rujukan ke dokter gigi\n- ${saran}`,
      `${tanpa}\n\n### Rujukan ke dokter gigi:\n- ${saran}`,
      `${tanpa}\n\n**Rujukan ke dokter gigi**\n- ${saran}`,
      `${tanpa}\n\nRujukan ke dokter gigi:\n- ${saran}`,
      `${tanpa}\n\n- Rujukan ke dokter gigi:\n  - ${saran}`,
      `${tanpa}\n\n### Rujukan dokter gigi spesialis\n- ${saran}`,
      `${tanpa}\n\n### Sumber nyeri gigi dan cara mengatasinya\n- ${saran}`,
    ])
      expect(sendiri(md), md).toBe(1);
    // A sources word alone, or with a short qualifier, with or without a
    // colon: the same item is a citation.
    for (const md of [
      `${tanpa}\n\n### Sumber\n- ${saran}`,
      `${tanpa}\n\n**Sumber**\n- ${saran}`,
      `${tanpa}\n\n### Sumber:\n- ${saran}`,
      `${tanpa}\n\n### Rujukan\n- ${saran}`,
      `${tanpa}\n\n### Sumber harga\n- ${saran}`,
      `${tanpa}\n\n**Sumber tambahan:**\n- ${saran}`,
      `${tanpa}\n\n## Referensi tambahan\n- ${saran}`,
      `${tanpa}\n\nWebsite harga resmi:\n- ${saran}`,
      `${tanpa}\n\n- Sumber:\n  - ${saran}`,
    ])
      expect(sendiri(md), md).toBe(0);
  });
});

describe("Counting rule of 7 December 2026 on every count that reads it (review of PR #282)", () => {
  const FDC = { brand: "FDC Dental Clinic", forms: ["\\bFDC\\b"] };
  const factsOf = (input: {
    chatgpt?: Ask<ChatgptRaw>[];
    google?: Array<[string, string]>;
  }) =>
    buildFactBook({
      questions,
      chatgpt: input.chatgpt ?? [],
      google: (input.google ?? []).map(([code, markdown]) => ({
        code,
        repeat: 1,
        result: { items: [{ type: "ai_overview", markdown }] },
      })),
      own: { brand: "Nirmala Dental", forms: ["\\bnirmala\\b"] },
      competitors: [FDC],
    }).facts;

  it("counts a ChatGPT answer that names the clinic only as link text in a sentence", () => {
    const f = factsOf({
      chatgpt: [
        gpt(
          "P2",
          1,
          "Untuk ortodonti, coba [Nirmala Dental](https://nirmaladental.com/) di Margonda yang buka sampai malam.",
        ),
      ],
    });
    expect(f["chatgpt.P2.sendiri"]).toMatchObject({ x: 1, ids: ["C-P2-1"] });
    expect(f["chatgpt.P2.label_tautan"].x).toBe(0);
    expect(f["chatgpt.tanpa_nama.sendiri"].x).toBe(1);
  });

  it("counts a competitor named only as link text in a sentence, on both engines", () => {
    const md =
      "Pilihan lain adalah [FDC Dental](https://fdc.co.id/) yang punya banyak cabang di Depok.";
    const f = factsOf({ chatgpt: [gpt("P2", 1, md)], google: [["N1", md]] });
    expect(f["chatgpt.P2.merek:FDC Dental Clinic"]).toMatchObject({
      x: 1,
      ids: ["C-P2-1"],
    });
    expect(f["google.N1.merek:FDC Dental Clinic"]).toMatchObject({
      x: 1,
      ids: ["G-N1-1"],
    });
    // The same link as a source does not count.
    const sumber =
      "Ada beberapa klinik gigi di Depok.\n\nSumber: [FDC Dental](https://fdc.co.id/)";
    const g = factsOf({
      chatgpt: [gpt("P2", 1, sumber)],
      google: [["N1", sumber]],
    });
    expect(g["chatgpt.P2.merek:FDC Dental Clinic"].x).toBe(0);
    expect(g["google.N1.merek:FDC Dental Clinic"].x).toBe(0);
  });

  it("reads who is named first in the same text: a competitor's link in a sentence comes first", () => {
    const f = factsOf({
      chatgpt: [
        gpt(
          "P2",
          1,
          "Klinik pilihan pertama adalah [FDC Dental](https://fdc.co.id/) di Margonda, lalu Nirmala Dental untuk perawatan behel.",
        ),
      ],
    });
    expect(f["chatgpt.P2.pertama:FDC Dental Clinic"]).toMatchObject({
      x: 1,
      ids: ["C-P2-1"],
    });
    expect(f["chatgpt.P2.pertama:sendiri"].x).toBe(0);
    expect(f["chatgpt.P2.sendiri"].x).toBe(1);
  });

  it("does not count a link with only one other word in its sentence part (Lampiran A's example)", () => {
    for (const md of [
      "Kunjungi [Nirmala Dental](https://nirmaladental.com/).",
      "Ada banyak klinik gigi di Depok. Kunjungi [Nirmala Dental](https://nirmaladental.com/).",
      "[Nirmala Dental](https://nirmaladental.com/) saja.",
    ]) {
      const f = factsOf({ chatgpt: [gpt("P2", 1, md)], google: [["N1", md]] });
      expect(f["chatgpt.P2.sendiri"].x, md).toBe(0);
      expect(f["chatgpt.P2.label_tautan"].x, md).toBe(1);
      expect(f["google.N1.sendiri"].x, md).toBe(0);
      expect(answerText(md).countBody, md).not.toMatch(/nirmala/i);
    }
    // Two words around it are enough.
    const dua =
      "Silakan kunjungi [Nirmala Dental](https://nirmaladental.com/).";
    expect(factsOf({ google: [["N1", dua]] })["google.N1.sendiri"].x).toBe(1);
  });

  it("ends a sentence part at a bracket: a link in brackets inside a sentence is a citation", () => {
    for (const md of [
      "Klinik gigi di Margonda buka sampai malam ([Nirmala Dental](https://nirmaladental.com/)) dan menerima BPJS.",
      "Banyak klinik menerima BPJS (lihat [Nirmala Dental](https://nirmaladental.com/)) di wilayah Depok.",
    ]) {
      const f = factsOf({ chatgpt: [gpt("P2", 1, md)], google: [["N1", md]] });
      expect(f["chatgpt.P2.sendiri"].x, md).toBe(0);
      expect(f["google.N1.sendiri"].x, md).toBe(0);
    }
  });
});

describe("Counting rule of 7 December 2026 on a long list (review of PR #282)", () => {
  it("reads 5,000 list-item links in one pass, with and without a sources line above them", () => {
    const list = Array.from(
      { length: 5000 },
      (_, i) =>
        `- [Layanan ${i} Nirmala](https://nirmaladental.com/l/${i}) tersedia setiap hari`,
    ).join("\n");
    const t0 = performance.now();
    const items = answerText(list);
    const sources = answerText(`Jawaban singkat.\n\nSumber:\n${list}`);
    const ms = performance.now() - t0;
    // Each item is a sentence; under a sources line none counts.
    expect(items.countBody.match(/Nirmala/g)?.length).toBe(5000);
    expect(sources.countBody).not.toMatch(/Nirmala/);
    // Splitting the text above every link took about 7.6 s for one list
    // of 5,000; one pass takes tens of milliseconds. The bound is loose
    // so a slow machine still passes.
    expect(ms).toBeLessThan(2000);
  }, 60_000);
});

describe("Spec 032 R-02, R-04 fact book", () => {
  it("counts the body only; cards and link labels apart; failed answers out", () => {
    expect(book.facts["chatgpt.P2.sendiri"]).toMatchObject({
      x: 1,
      y: 3,
      ids: ["C-P2-1"],
    });
    expect(book.facts["chatgpt.P2.kartu_sendiri"]).toMatchObject({
      x: 1,
      ids: ["C-P2-3"],
    });
    expect(book.facts["chatgpt.P2.label_tautan"]).toMatchObject({
      x: 1,
      ids: ["C-P2-2"],
    });
    expect(book.facts["chatgpt.P2.merek:FDC Dental Clinic"]).toMatchObject({
      x: 3,
      y: 3,
    });
    expect(book.facts["chatgpt.P2.pertama:FDC Dental Clinic"]).toMatchObject({
      x: 3,
    });
    expect(book.facts["chatgpt.P2.situs:nirmaladental.com"]).toMatchObject({
      x: 2,
    });
  });

  it("gives an AI Overview that did not show a zero denominator", () => {
    expect(book.facts["google.P2.muncul"]).toMatchObject({ x: 0, y: 1 });
    expect(book.facts["google.P2.sendiri"]).toMatchObject({ x: 0, y: 0 });
    expect(book.facts["google.bernama.sendiri"]).toMatchObject({ x: 1, y: 1 });
  });

  it("sums cohorts", () => {
    expect(book.facts["chatgpt.tanpa_nama.sendiri"]).toMatchObject({
      x: 1,
      y: 3,
    });
    expect(
      book.facts["chatgpt.tanpa_nama.merek:FDC Dental Clinic"],
    ).toMatchObject({ x: 3, y: 3 });
    expect(book.facts["chatgpt.tanpa_nama.pertanyaan_sendiri"]).toMatchObject({
      x: 1,
      y: 1,
    });
  });
});

describe("Spec 032 R-05, R-08 references", () => {
  const problems = (t: string) =>
    renderRefs(t, book).problems.map((p) => p.kind);

  it("fills counts and quotes", () => {
    const r = renderRefs(
      'ChatGPT menyebut Nirmala di {{chatgpt.P2.sendiri}} jawaban. {{kutip:C-N1-1:"rating bagus"}}',
      book,
    );
    expect(r.problems).toEqual([]);
    expect(r.text).toContain("1 dari 3 jawaban");
    expect(r.text).toContain(
      '"rating bagus" (ChatGPT, untuk “Nirmala Dental Depok bagus nggak”)',
    );
  });

  it("holds unknown keys, zero denominators, wrong quote sources and typed counts", () => {
    expect(problems("{{chatgpt.X9.sendiri}}")).toEqual(["unknown"]);
    expect(problems("Google {{google.P2.sendiri}}")).toEqual(["zero"]);
    expect(problems('{{kutip:C-P2-3:"rating bagus"}}')).toEqual(["quote"]);
    expect(problems("disebut di 4 dari 5 jawaban")).toEqual(["typed"]);
    expect(problems("disebut di tiga dari lima jawaban")).toEqual(["typed"]);
    expect(problems("disebut di 9 jawaban")).toEqual(["typed"]);
    expect(problems("rating 4,8 dari 5 dari 191 ulasan")).toEqual([]);
  });

  it("checks absolute words against their own reference in the same clause", () => {
    expect(
      problems(
        "ChatGPT selalu menyebut FDC, {{chatgpt.P2.merek:FDC Dental Clinic}}.",
      ),
    ).toEqual([]);
    expect(
      problems("ChatGPT selalu menyebut Nirmala, {{chatgpt.P2.sendiri}}."),
    ).toEqual(["absolute"]);
    expect(problems("Klinik selalu disebut.")).toEqual(["absolute"]);
    expect(
      problems(
        "Klinik selalu disebut. {{chatgpt.P2.merek:FDC Dental Clinic}} jawaban.",
      ),
    ).toEqual(["absolute"]);
    expect(
      problems(
        "Klinik selalu disebut, {{chatgpt.P2.merek:FDC Dental Clinic}} jawaban memuat harga.",
      ),
    ).toEqual(["absolute"]);
    expect(
      problems(
        "FDC selalu disebut ({{chatgpt.P2.merek:FDC Dental Clinic}}), Nirmala tidak pernah di kartu ({{chatgpt.N1.kartu_sendiri}}).",
      ),
    ).toEqual([]);
    // Only {{kutip:…}} quotes are exempt; plain quotation marks exempt nothing.
    expect(
      problems(
        'Ia menulis {{kutip:C-N1-1:"Nirmala Dental punya rating bagus"}}.',
      ),
    ).toEqual([]);
    expect(
      problems('Klinik "selalu disebut di 4 dari 5 jawaban" menurut kami.'),
    ).toEqual(["typed", "absolute"]);
  });

  it("holds every typed count, including words above ten and odd spacing", () => {
    for (const t of [
      "tujuh puluh jawaban",
      "empat belas pertanyaan",
      "sebelas kali",
      "lima belas dari 70",
      "3 dari\n5",
      "3  dari 5",
      "**3** dari 5",
      "{{chatgpt.P2.sendiri|x}} dari 70",
    ])
      expect(problems(t), t).toContain("typed");
  });

  it("holds malformed references and too-short quotes", () => {
    for (const t of [
      '{{kutip:C-P12-3:"apa saja yang ada"}}',
      '{{kutip:C-P2-1:"dia bilang "halo" lagi"}}',
      "{{chatgpt.P2.sendiri|X}}",
      "{{chatgpt.P2.sendiri",
      '{{kutip:C-N1-1:""}}',
      '{{kutip:C-N1-1:"r"}}',
    ])
      expect(problems(t).length, t).toBeGreaterThan(0);
    expect(problems("{{chatgpt.P2.sendiri | x}}")).toEqual([]);
  });
});

describe("Spec 032 R-03, R-04 edge cases", () => {
  it("has zero-valued facts for known brands and sites", () => {
    expect(book.facts["chatgpt.N1.merek:FDC Dental Clinic"]).toMatchObject({
      x: 0,
      y: 1,
    });
    expect(book.facts["chatgpt.N1.situs:nirmaladental.com"]).toMatchObject({
      x: 0,
      y: 1,
    });
  });

  it("refuses an empty name form list", () => {
    expect(() =>
      buildFactBook({
        questions,
        chatgpt,
        google,
        own: { brand: "x", forms: [] },
        competitors: [],
      }),
    ).toThrow();
  });

  it("sums every cohort total from its cells, first-named included (Astra, PR D)", () => {
    expect(cohortProblems(book, questions)).toEqual([]);
    // FDC is first in all three P2 answers: the cohort says so, never 0.
    const fdc = book.facts["chatgpt.tanpa_nama.pertama:FDC Dental Clinic"];
    expect([fdc.x, fdc.y]).toEqual([3, 3]);
    expect(book.facts["chatgpt.P2.pertama:FDC Dental Clinic"].x).toBe(3);
  });

  it("reads the compact dictionary exactly like the full book, and leaves what is not computed unknown", () => {
    expect(compactProblems(book)).toEqual([]);
    const slim = compactBook(book);
    expect(
      renderRefs("{{chatgpt.N1.merek:FDC Dental Clinic}}", slim).text,
    ).toBe("0 dari 1");
    // Google's first-named is not computed: unknown, never 0.
    expect(
      renderRefs("{{google.N1.pertama:FDC Dental Clinic}}", slim).problems,
    ).toEqual([
      { kind: "unknown", key: "google.N1.pertama:FDC Dental Clinic" },
    ]);
  });

  it("has the new vocabulary: map, not taken, ids on shown and questions", () => {
    const withMap = buildFactBook({
      questions,
      chatgpt,
      google: [
        ...google,
        {
          code: "P2",
          repeat: 2,
          result: {
            items: [
              { type: "local_pack", title: "FDC Dental" },
              { type: "local_pack", title: "Nirmala Dental Clinic" },
            ],
          },
        },
        { code: "P2", repeat: 3, result: null },
      ],
      own: { brand: "Nirmala Dental", forms: [String.raw`\bnirmala\b`] },
      competitors: [
        { brand: "FDC Dental Clinic", forms: [String.raw`\bFDC\b`] },
      ],
    }).facts;
    expect(withMap["google.P2.peta"]).toEqual({ x: 1, y: 2, ids: ["G-P2-2"] });
    expect(withMap["google.P2.peta_sendiri"]).toEqual({
      x: 1,
      y: 1,
      ids: ["G-P2-2"],
    });
    expect(withMap["google.P2.tidak_terambil"]).toEqual({
      x: 1,
      y: 3,
      ids: ["G-P2-3"],
    });
    expect(withMap["chatgpt.P2.tidak_terambil"]).toEqual({
      x: 1,
      y: 4,
      ids: ["C-P2-4"],
    });
    expect(withMap["google.N1.muncul"]).toEqual({
      x: 1,
      y: 1,
      ids: ["G-N1-1"],
    });
    expect(withMap["chatgpt.tanpa_nama.pertanyaan_sendiri"].ids).toEqual([
      "C-P2-1",
    ]);
    expect(withMap["chatgpt.tanpa_nama.kartu_sendiri"].x).toBe(1);
    expect(withMap["chatgpt.bernama.label_tautan"]).toBeDefined();
  });
});
