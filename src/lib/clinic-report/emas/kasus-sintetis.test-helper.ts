/**
 * Test-only: a small made-up order for the gold recipe's case, material
 * and prompts (`kasus.test.ts`, `bahan.test.ts`, `prompt.test.ts`), as the
 * records an order saves (the rows of `clinic_records`). No real clinic:
 * the names, sites and answers are invented. It holds what the material
 * has to handle:
 *
 * - questions with and without the clinic's name;
 * - a question whose every ask failed on both engines (T3), and one whose
 *   Google asks all failed (N2): "tidak terambil", never "tidak muncul";
 * - the clinic named in a sentence's link text (counted) and only in a
 *   sources line (`label_tautan`), and only in ChatGPT's cards;
 * - competitors, sites cited once and twice, a map with and without the
 *   clinic, AI Overviews that show and that do not;
 * - pages read: the clinic's own (one with no price for the service the
 *   owner named), a competitor's with a price, a long article cut at 5,000
 *   characters with the clinic's name and a price after the cut, a page
 *   that is almost only images, and one that failed to open;
 * - the clinic's profile with hours unlike its site's and a description
 *   without the service word, a competitor's, and one that failed;
 * - answers asked over two days (Jakarta time);
 * - two pages of the clinic's site saved in the same millisecond: their
 *   order in the material is the builder's (`urutSimpan`), never the order
 *   the rows come in (Astra on #287, point 1);
 * - the same order with no ChatGPT answer saved (`barisTanpaChatgpt`):
 *   its answers count as asked when the order started (`MULAI_SINTETIS`).
 */
import type { SpendDb } from "../../spending/spend-ledger";
import type { ChatgptRaw, GoogleRaw } from "../count";
import { caseFingerprint } from "../fakta-case";
import type { ClinicIntake } from "../intake";
import { putRecord } from "../records";
import { JENIS_KASUS, type BarisKasus, type JenisKasus } from "./kasus";

export const ORDER_SINTETIS = "5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e";

/** When the order started (`orders.started_at`). */
export const MULAI_SINTETIS = "2026-12-01T01:00:00.000Z";

export const INTAKE_SINTETIS: ClinicIntake = {
  pipeline: "clinic-v1",
  name: "Melati Dental",
  website: "https://melatidental.test/",
  area: { key: "depok", name: "Depok", googleLocationCode: 1007706 },
  recipe: "fakta",
  answers: {
    services: ["Behel"],
    decision: {
      choice: "Memasang iklan",
      note: "Perlu iklan Google untuk behel, atau cukup memperbarui halaman behel?",
    },
  },
};

const QUESTIONS = [
  { code: "T1", text: "klinik gigi bagus di Depok", named: false },
  { code: "T3", text: "klinik gigi buka malam di Depok", named: false },
  { code: "P1", text: "tempat pasang behel di Depok", named: false },
  { code: "N1", text: "ulasan Melati Dental Depok", named: true },
  { code: "N2", text: "harga behel di Melati Dental Depok", named: true },
];

const at = (day: number, h: number, m: number, s = 0) =>
  new Date(Date.UTC(2026, 11, day, h, m, s)).toISOString();

const chat = (
  markdown: string,
  extra: { cards?: string[]; sources?: string[] } = {},
): ChatgptRaw => ({
  markdown,
  items: [
    { type: "chat_gpt_text" },
    ...(extra.cards
      ? [
          {
            type: "chat_gpt_local_businesses",
            items: extra.cards.map((title) => ({
              title,
              rating: { value: 4.6, votes_count: 88 },
            })),
          },
        ]
      : []),
  ],
  sources: (extra.sources ?? []).map((url) => ({ url })),
});

const ringkasan = (markdown: string, refs: string[]) => ({
  type: "ai_overview",
  markdown,
  references: refs.map((url) => ({ url, title: url })),
});
const peta = (...titles: string[]) =>
  titles.map((title, i) => ({
    type: "local_pack",
    title,
    rank_group: i + 1,
  }));
const google = (...items: Array<Record<string, unknown>>): GoogleRaw => ({
  items,
});

const CHATGPT: Array<[string, number, ChatgptRaw | null, string]> = [
  [
    "T1",
    1,
    chat(
      "Beberapa pilihan klinik gigi di Depok:\n\n1. **Klinik Kenanga** di Margonda, buka setiap hari.\n2. **Melati Dental** di Beji, dikenal ramah untuk keluarga.\n\nSumber: [kenangadental.test](https://kenangadental.test/)",
      {
        cards: ["Klinik Kenanga", "Melati Dental"],
        sources: [
          "https://kenangadental.test/",
          "https://direktori.test/depok",
        ],
      },
    ),
    at(1, 2, 0),
  ],
  [
    "T1",
    2,
    chat(
      "Klinik Kenanga dan Senyum Sehat sering direkomendasikan untuk perawatan rutin di Depok.",
      { cards: ["Melati Dental"], sources: ["https://direktori.test/depok"] },
    ),
    at(1, 2, 1),
  ],
  ["T3", 1, null, at(1, 2, 2)],
  ["T3", 2, null, at(1, 2, 3)],
  [
    "P1",
    1,
    chat(
      "Untuk pasang behel di Depok, Klinik Kenanga menulis harga behel metal mulai Rp6.000.000 dan menerima cicilan.",
      { sources: ["https://kenangadental.test/behel"] },
    ),
    at(1, 2, 4),
  ],
  [
    "P1",
    2,
    chat(
      "Klinik Kenanga dan Senyum Sehat melayani pasang behel. Biaya behel di Depok umumnya Rp5.000.000 sampai Rp15.000.000.",
    ),
    at(1, 2, 5),
  ],
  [
    "N1",
    1,
    chat(
      "Ulasan pasien tentang [Melati Dental](https://melatidental.test/) di Depok umumnya baik: dokternya sabar dan ruangannya bersih.",
      { sources: ["https://melatidental.test/"] },
    ),
    at(1, 2, 6),
  ],
  [
    "N1",
    2,
    chat(
      "Pasien menilai klinik ini nyaman dan dokternya teliti.\n\nSumber: [Melati Dental](https://melatidental.test/)",
      { sources: ["https://melatidental.test/"] },
    ),
    at(1, 2, 7),
  ],
  [
    "N2",
    1,
    chat(
      "Harga behel di Melati Dental sekitar Rp7.500.000 menurut artikel berita lokal.",
      { sources: ["https://beritadepok.test/artikel/klinik-gigi-depok"] },
    ),
    at(1, 2, 8),
  ],
  [
    "N2",
    2,
    chat("Melati Dental tidak menulis harga behel di situsnya."),
    at(1, 2, 9),
  ],
];

const GOOGLE: Array<[string, number, GoogleRaw | null, string]> = [
  [
    "T1",
    1,
    google(
      ringkasan(
        "Klinik Kenanga dan Senyum Sehat adalah klinik gigi yang sering dipilih di Depok.",
        ["https://kenangadental.test/", "https://direktori.test/depok"],
      ),
      ...peta("Klinik Kenanga", "Melati Dental"),
    ),
    at(1, 2, 30),
  ],
  ["T1", 2, google(...peta("Klinik Kenanga")), at(1, 2, 31)],
  ["T3", 1, null, at(1, 2, 32)],
  ["T3", 2, null, at(1, 2, 33)],
  [
    "P1",
    1,
    google(
      ringkasan(
        "Pasang behel di Depok bisa di Melati Dental atau Klinik Kenanga. Harga behel metal mulai sekitar Rp6.000.000.",
        [
          "https://kenangadental.test/behel",
          "https://melatidental.test/pasang-behel",
        ],
      ),
    ),
    at(1, 2, 34),
  ],
  [
    "P1",
    2,
    google(
      ringkasan("Klinik Kenanga melayani behel metal dan keramik.", [
        "https://kenangadental.test/behel",
      ]),
      ...peta("Klinik Kenanga", "Senyum Sehat"),
    ),
    at(1, 2, 35),
  ],
  [
    "N1",
    1,
    google(
      ringkasan(
        "Melati Dental di Beji, Depok, mendapat rating 4,7 dari pasiennya.",
        ["https://direktori.test/melati-dental"],
      ),
      ...peta("Melati Dental"),
    ),
    at(1, 17, 30),
  ],
  ["N1", 2, google(...peta("Melati Dental")), at(1, 17, 31)],
  ["N2", 1, null, at(1, 17, 32)],
  ["N2", 2, null, at(1, 17, 33)],
];

const kata =
  "Kami melayani perawatan gigi keluarga dengan dokter yang sabar dan ruang periksa yang bersih. ";

/** The pages read for the recipe, in `recipe-pages` order (`H-1`…). */
const HALAMAN: Array<[string, string | null]> = [
  [
    "https://melatidental.test",
    `# Melati Dental Depok\n\n${kata.repeat(4)}\n\nSenin–Jumat 08.00–21.00 · Sabtu 08.00–18.00\n\nJadwal dokter bisa dilihat di halaman tim. Kami menerima asuransi swasta.`,
  ],
  [
    "https://melatidental.test/pasang-behel",
    `# Pasang Behel di Melati Dental\n\n${kata.repeat(6)}\n\n- **Behel Metal**\n- **Behel Keramik**\n\nCek Harga Pasang Behel lewat WhatsApp.`,
  ],
  [
    "https://kenangadental.test/behel",
    `# Behel di Klinik Kenanga\n\nPerawatan behel metal\nRp 6.000.000 – Rp 12.000.000\n\nTersedia cicilan 0% dan garansi braket satu tahun.\n\n${kata.repeat(5)}`,
  ],
  [
    "https://beritadepok.test/artikel/klinik-gigi-depok",
    `# Lima klinik gigi di Depok\n\n${"Warga Depok kini punya banyak pilihan klinik gigi, dari yang kecil sampai yang besar, dengan layanan yang makin lengkap. ".repeat(48)}\n\nDi Beji, Melati Dental menawarkan perawatan gigi dengan biaya mulai Rp7.500.000, menurut pengelolanya.\n\n${"Pembaca bisa membandingkan jam buka dan lokasi sebelum datang. ".repeat(6)}`,
  ],
  [
    "https://melatidental.test/galeri",
    [
      "![Promo behel Rp 5.000.000 untuk pasien baru bulan Desember](https://melatidental.test/gambar/promo-behel-desember-2026-pasien-baru.jpg)",
      "![Tim dokter Melati Dental di ruang periksa Beji](https://melatidental.test/gambar/tim-dokter-melati-dental-ruang-periksa-beji.jpg)",
      "![Ruang tunggu klinik yang terang dan bersih](https://melatidental.test/gambar/ruang-tunggu-klinik-terang-dan-bersih-2026.jpg)",
      "Galeri foto klinik",
    ].join("\n\n"),
  ],
  ["https://melatidental.test/promo", null],
];

const PROFIL = [
  {
    name: "Melati Dental",
    own: true,
    profile: {
      title: "Melati Dental Depok",
      address: "Jl. Kenari No. 7, Beji, Depok",
      category: "Klinik Gigi",
      description:
        "Melati Dental Depok adalah klinik gigi keluarga untuk perawatan gigi dan mulut sejak 2015.",
      rating: { value: 4.7, votes_count: 120 },
      work_time: jam(9, 20),
    },
  },
  {
    name: "Klinik Kenanga",
    own: false,
    profile: {
      title: "Klinik Kenanga Margonda",
      category: "Klinik Gigi",
      description: "Klinik Kenanga melayani pasang behel dan cicilan.",
      rating: { value: 4.9, votes_count: 845 },
      work_time: jam(8, 22),
    },
  },
  { name: "Senyum Sehat", own: false, profile: null },
];

function jam(open: number, close: number) {
  const day = [
    { open: { hour: open, minute: 0 }, close: { hour: close, minute: 0 } },
  ];
  return {
    work_hours: {
      timetable: {
        monday: day,
        tuesday: day,
        wednesday: day,
        thursday: day,
        friday: day,
        saturday: [
          { open: { hour: 8, minute: 0 }, close: { hour: 18, minute: 0 } },
        ],
        sunday: null,
      },
    },
  };
}

const MEREK = {
  own: "melati\\s*dental",
  brands: [
    { brand: "Melati Dental", pattern: "melati\\s*dental" },
    { brand: "Klinik Kenanga", pattern: "\\bkenanga\\b" },
    { brand: "Senyum Sehat", pattern: "senyum\\s*sehat" },
  ],
};

const BENTUK_NAMA = {
  tokens: ["melati"],
  classes: [
    { form: "Melati Dental", class: "klinik_ini", name: "Melati Dental" },
    {
      form: "Melati Dental Depok",
      class: "klinik_ini",
      name: "Melati Dental Depok",
    },
  ],
  own: {
    brand: "Melati Dental",
    forms: [
      "(?<![\\p{L}\\p{N}_])Melati\\s+Dental(?![\\p{L}\\p{N}_])",
      "(?<![\\p{L}\\p{N}_])Melati\\s+Dental\\s+Depok(?![\\p{L}\\p{N}_])",
    ],
  },
  conflicts: [],
};

const PARSE: Array<[string, unknown[] | null]> = [
  [
    "chatgpt-T1-1",
    [
      {
        nama: "Klinik Kenanga",
        urutan: 1,
        peran: "dalam_daftar",
        kutipan: "Klinik Kenanga di Margonda, buka setiap hari.",
      },
      {
        nama: "Melati Dental",
        urutan: 2,
        peran: "dalam_daftar",
        kutipan: "Melati Dental di Beji, dikenal ramah untuk keluarga.",
      },
    ],
  ],
  [
    "chatgpt-P1-1",
    [
      {
        nama: "Klinik Kenanga",
        urutan: 1,
        peran: "contoh_harga",
        kutipan:
          "Klinik Kenanga menulis harga behel metal mulai Rp6.000.000 dan menerima cicilan.",
      },
    ],
  ],
  ["google-P1-1", null],
];

const SITUS_DIRAYAP = [
  {
    url: "https://melatidental.test/",
    rendered: `Melati Dental Depok\n${kata.repeat(3)}\nSenin–Jumat 08.00–21.00`,
    plain: "<html><body><h1>Melati Dental Depok</h1></body></html>",
  },
  {
    url: "https://melatidental.test/pasang-behel",
    rendered: null,
    plain: `<html><body><h1>Pasang Behel</h1><p>${kata}</p><p>Cek Harga Pasang Behel</p></body></html>`,
  },
];

const baris = (item: string, body: unknown, created_at: string) => ({
  item,
  body: JSON.stringify(body),
  created_at,
});

/** The records of the order, per kind, in the order they were saved. */
export const BARIS_SINTETIS: Partial<Record<JenisKasus, BarisKasus[]>> = {
  questions: [baris("", { questions: QUESTIONS }, at(1, 1, 50))],
  "ask-chatgpt": CHATGPT.map(([code, n, result, t]) =>
    baris(`${code}-${n}`, { result }, t),
  ),
  "ask-google": GOOGLE.map(([code, n, result, t]) =>
    baris(`${code}-${n}`, { result }, t),
  ),
  // Both pages saved in the same millisecond.
  page: SITUS_DIRAYAP.map((p, i) =>
    baris(String(i + 1).padStart(3, "0"), p, at(1, 1, 40)),
  ),
  "site-map": [
    baris(
      "",
      {
        links: 4,
        pages: [
          "https://melatidental.test/",
          "https://melatidental.test/pasang-behel",
          "https://melatidental.test/galeri",
          "https://melatidental.test/promo",
        ],
      },
      at(1, 1, 39),
    ),
  ],
  profiles: [baris("", PROFIL, at(1, 1, 45))],
  brands: [baris("", MEREK, at(1, 1, 55))],
  "name-forms": [baris("", BENTUK_NAMA, at(1, 18, 0))],
  "recipe-pages": [
    baris("", { urls: HALAMAN.map(([url]) => url) }, at(1, 3, 0)),
  ],
  "recipe-page": HALAMAN.filter(([, md]) => md !== null).map(([url, md], i) =>
    baris(url, { url, markdown: md }, at(1, 3, 1, i)),
  ),
  "recipe-parse": PARSE.map(([item, parsed], i) =>
    baris(item, { parsed }, at(1, 3, 10, i)),
  ),
};

/** The rows of one kind, as `kasusDariBaris` reads them. */
export const barisSintetis = (jenis: JenisKasus): BarisKasus[] =>
  BARIS_SINTETIS[jenis] ?? [];

/** The same order with no ChatGPT answer saved (nor its parsed names). */
export const barisTanpaChatgpt = (jenis: JenisKasus): BarisKasus[] =>
  jenis === "ask-chatgpt"
    ? []
    : jenis === "recipe-parse"
      ? barisSintetis(jenis).filter((r) => !r.item.startsWith("chatgpt-"))
      : barisSintetis(jenis);

/** The records saved in a local D1 as the data steps save them, then
 * frozen as the engine freezes them (`caseFingerprint`). `ubah` changes
 * the rows of a kind before they are saved. */
export async function simpanBeku(
  db: SpendDb,
  ubah: (jenis: JenisKasus, rows: BarisKasus[]) => BarisKasus[] = (_j, r) => r,
  now = new Date("2026-12-02T00:00:00.000Z"),
) {
  for (const kind of JENIS_KASUS)
    for (const r of ubah(kind, barisSintetis(kind)))
      await db
        .prepare(
          `INSERT INTO clinic_records
             (order_id, kind, item, body, cost_usd, ms, created_at)
           VALUES (?1, ?2, ?3, ?4, 0, 0, ?5)`,
        )
        .bind(ORDER_SINTETIS, kind, r.item, r.body, r.created_at)
        .run();
  await putRecord(db, {
    orderId: ORDER_SINTETIS,
    kind: "case-frozen",
    body: await caseFingerprint(db, ORDER_SINTETIS, now),
    now,
  });
}
