/**
 * Spec 030 R-01, R-02: the fact catalog. Every counted observation of a
 * clinic order gets a stable id and its fields, and code renders its
 * Indonesian sentence. No model writes a number: model text refers to a
 * fact by its slot (`slots.ts`), and code fills it from here.
 */
import type { CountedFacts, ReportQuestion } from "./count";
import { pageKey, type SiteFacts } from "./site-facts";

export type FactSource =
  | "ChatGPT"
  | "ringkasan AI Google"
  | "peta Google"
  | "hasil biasa Google"
  | "website Anda"
  | "profil bisnis di Google"
  | "volume pencarian Google"
  | "metode";

/** Unnamed: questions without the clinic's name; named: with it. */
export type Cohort = "tanpa-nama" | "bernama" | "semua";

export type Fact = {
  id: string;
  subject: string;
  source: FactSource;
  cohort: Cohort;
  /** The question group (Tempat, Harga, ...) or question code, if any. */
  group?: string;
  question?: string;
  measure: string;
  /** A count "n dari of unit". */
  n?: number;
  of?: number;
  unit?: string;
  /** Any other value (a rating, a volume, a version of the opening hours). */
  value?: string;
  /** Example pages of the site where the fact was seen, as paths ("/",
   * "/tim/detail/dokter-kevin"); at most three. */
  pages?: string[];
  /** The sentence code renders for this fact. */
  text: string;
  /** Where it comes from, for the audit and the checker. */
  from: string;
};

/** Indonesian number: thousands with a dot, decimals with a comma. */
export function idNumber(n: number): string {
  const [whole, frac] = String(n).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return frac ? `${grouped},${frac}` : grouped;
}

export const countText = (n: number, of: number, unit: string) =>
  `${idNumber(n)} dari ${idNumber(of)} ${unit}`;

export type ProfileFact = {
  name: string;
  own: boolean;
  rating: number | null;
  reviews: number | null;
};

export type LogoRead = {
  nama: string;
  jenis: string;
  yakin: boolean;
};

export type FactInputs = {
  clinic: string;
  /** The clinic's brand name as grouped in the counts. */
  ownBrand: string;
  area: string;
  date: string;
  questions: ReportQuestion[];
  facts: CountedFacts;
  site: SiteFacts & { unread?: string[] };
  profiles: ProfileFact[];
  searchVolume: Array<{ keyword: string; volume: number | null }>;
  logos: LogoRead[] | null;
  /** The addresses of the pages read, to name a page by its path. */
  pageUrls?: string[];
  /** How many top brands get their own facts. */
  topBrands?: number;
};

const UNNAMED = "pertanyaan yang tidak menyebut nama klinik tertentu";

/** A page's path as the owner sees it in the address bar ("/" for home). */
function pagePath(url: string): string {
  try {
    const p = decodeURI(new URL(url).pathname).replace(/\/+$/, "");
    return p || "/";
  } catch {
    return url;
  }
}

/** "di beranda dan halaman /harga", or with the count when the examples
 * are only some of the pages: "di 73 halaman, misalnya di beranda dan
 * halaman /blog". */
export function pagesPhrase(n: number, pages: string[]): string {
  // "halaman" once, before the first path: "halaman /tim/a dan /tim/b".
  const paths = pages.filter((p) => p !== "/");
  const items = [
    ...(pages.includes("/") ? ["beranda"] : []),
    ...paths.map((p, i) => (i === 0 ? `halaman ${p}` : p)),
  ];
  const list =
    items.length > 1
      ? `${items.slice(0, -1).join(", ")} dan ${items[items.length - 1]}`
      : (items[0] ?? "");
  return n <= pages.length
    ? `di ${list}`
    : `di ${idNumber(n)} halaman, misalnya di ${list}`;
}
const NAMED = "pertanyaan yang menyebut nama klinik";

export function buildFactCatalog(input: FactInputs): Fact[] {
  const out: Fact[] = [];
  const add = (f: Omit<Fact, "id">) =>
    out.push({ id: `F${String(out.length + 1).padStart(2, "0")}`, ...f });
  const { facts, ownBrand } = input;
  const c = facts.chatgpt;
  const g = facts.google;
  const top = input.topBrands ?? 6;
  const unnamedQ = input.questions.filter((q) => !q.named).length;
  const namedQ = input.questions.length - unnamedQ;

  // Method.
  add({
    subject: input.clinic,
    source: "metode",
    cohort: "semua",
    measure: "pertanyaan",
    n: unnamedQ,
    of: input.questions.length,
    unit: "pertanyaan",
    text: `Kami memakai ${idNumber(input.questions.length)} pertanyaan: ${idNumber(unnamedQ)} tidak menyebut nama klinik tertentu dan ${idNumber(namedQ)} menyebut nama ${input.clinic}. Tiap pertanyaan ditanyakan 5 kali ke ChatGPT dan dicari 5 kali di Google pada ${input.date}.`,
    from: "questions",
  });
  add({
    subject: input.clinic,
    source: "metode",
    cohort: "semua",
    measure: "data terkumpul",
    value: `${c.answers}/${g.pages}`,
    text: `Terkumpul ${idNumber(c.answers)} jawaban ChatGPT dan hasil ${idNumber(g.pages)} pencarian Google. ChatGPT ditanya dari Indonesia, Google dicari dari ${input.area} dengan tampilan ponsel.`,
    from: "counts.chatgpt.answers, counts.google.pages",
  });

  // ChatGPT, unnamed questions.
  add({
    subject: ownBrand,
    source: "ChatGPT",
    cohort: "tanpa-nama",
    measure: "menyebut",
    n: c.unnamedMentions,
    of: c.unnamedAnswers,
    unit: "jawaban",
    text: `Untuk ${UNNAMED}, ChatGPT menyebut ${ownBrand} di ${countText(c.unnamedMentions, c.unnamedAnswers, "jawaban")}.`,
    from: "counts.chatgpt.unnamedMentions",
  });
  add({
    subject: ownBrand,
    source: "ChatGPT",
    cohort: "tanpa-nama",
    measure: "pertanyaan dengan sebutan",
    n: c.unnamedQuestionsMentioned,
    of: c.unnamedQuestions,
    unit: "pertanyaan",
    text: `ChatGPT menyebut ${ownBrand} setidaknya sekali pada ${countText(c.unnamedQuestionsMentioned, c.unnamedQuestions, "pertanyaan")} yang tidak menyebut nama klinik tertentu.`,
    from: "counts.chatgpt.unnamedQuestionsMentioned",
  });
  add({
    subject: ownBrand,
    source: "ChatGPT",
    cohort: "tanpa-nama",
    measure: "mengutip situs",
    n: c.unnamedCiteOwnSite,
    of: c.unnamedAnswers,
    unit: "jawaban",
    text: `Untuk ${UNNAMED}, ChatGPT mengutip website Anda di ${countText(c.unnamedCiteOwnSite, c.unnamedAnswers, "jawaban")}.`,
    from: "counts.chatgpt.unnamedCiteOwnSite",
  });
  for (const [group, row] of Object.entries(c.byGroup)) {
    if (!row.questions) continue;
    add({
      subject: ownBrand,
      source: "ChatGPT",
      cohort: "tanpa-nama",
      group,
      measure: "menyebut",
      n: row.mentions,
      of: row.answers,
      unit: "jawaban",
      text: `Untuk pertanyaan kelompok ${group.toLowerCase()}, ChatGPT menyebut ${ownBrand} di ${countText(row.mentions, row.answers, "jawaban")}.`,
      from: `counts.chatgpt.byGroup.${group}`,
    });
  }
  for (const [brand, n] of c.brandsUnnamed.slice(0, top + 1)) {
    if (brand === ownBrand) continue;
    add({
      subject: brand,
      source: "ChatGPT",
      cohort: "tanpa-nama",
      measure: "menyebut",
      n,
      of: c.unnamedAnswers,
      unit: "jawaban",
      text: `Untuk ${UNNAMED}, ChatGPT menyebut ${brand} di ${countText(n, c.unnamedAnswers, "jawaban")}.`,
      from: "counts.chatgpt.brandsUnnamed",
    });
  }
  for (const [url, n] of c.ownPagesCitedUnnamed.slice(0, 5)) {
    add({
      subject: ownBrand,
      source: "ChatGPT",
      cohort: "tanpa-nama",
      measure: "halaman situs dikutip",
      n,
      value: url,
      text: `Halaman ${url} dikutip ChatGPT ${idNumber(n)} kali untuk ${UNNAMED}.`,
      from: "counts.chatgpt.ownPagesCitedUnnamed",
    });
  }

  // ChatGPT, named questions.
  add({
    subject: ownBrand,
    source: "ChatGPT",
    cohort: "bernama",
    measure: "menyebut",
    n: c.namedMentions,
    of: c.namedAnswers,
    unit: "jawaban",
    text: `Untuk ${NAMED}, ChatGPT menyebut ${ownBrand} di ${countText(c.namedMentions, c.namedAnswers, "jawaban")}.`,
    from: "counts.chatgpt.namedMentions",
  });
  add({
    subject: ownBrand,
    source: "ChatGPT",
    cohort: "bernama",
    measure: "mengutip situs",
    n: c.namedCiteOwnSite,
    of: c.namedAnswers,
    unit: "jawaban",
    text: `Untuk ${NAMED}, ChatGPT mengutip website Anda di ${countText(c.namedCiteOwnSite, c.namedAnswers, "jawaban")}.`,
    from: "counts.chatgpt.namedCiteOwnSite",
  });

  // Google, unnamed questions.
  add({
    subject: ownBrand,
    source: "ringkasan AI Google",
    cohort: "tanpa-nama",
    measure: "tampil",
    n: g.aiShownUnnamed,
    of: g.unnamedPages,
    unit: "pencarian",
    text: `Untuk ${UNNAMED}, ringkasan AI Google tampil di ${countText(g.aiShownUnnamed, g.unnamedPages, "pencarian")}.`,
    from: "counts.google.aiShownUnnamed",
  });
  add({
    subject: ownBrand,
    source: "ringkasan AI Google",
    cohort: "tanpa-nama",
    measure: "menyebut",
    n: g.aiMentionsUnnamed,
    of: g.aiShownUnnamed,
    unit: "pencarian",
    text: `Dari pencarian yang menampilkan ringkasan AI Google untuk ${UNNAMED}, ringkasan itu menyebut ${ownBrand} di ${countText(g.aiMentionsUnnamed, g.aiShownUnnamed, "pencarian")}.`,
    from: "counts.google.aiMentionsUnnamed",
  });
  add({
    subject: ownBrand,
    source: "peta Google",
    cohort: "tanpa-nama",
    measure: "tampil",
    n: g.mapShownUnnamed,
    of: g.unnamedPages,
    unit: "pencarian",
    text: `Untuk ${UNNAMED}, Google menampilkan peta berisi beberapa klinik di ${countText(g.mapShownUnnamed, g.unnamedPages, "pencarian")}.`,
    from: "counts.google.mapShownUnnamed",
  });
  add({
    subject: ownBrand,
    source: "peta Google",
    cohort: "tanpa-nama",
    measure: "memuat",
    n: g.mapMentionsUnnamed,
    of: g.mapShownUnnamed,
    unit: "pencarian",
    text: `Dari pencarian yang menampilkan peta Google untuk ${UNNAMED}, peta itu memuat ${ownBrand} di ${countText(g.mapMentionsUnnamed, g.mapShownUnnamed, "pencarian")}.`,
    from: "counts.google.mapMentionsUnnamed",
  });
  add({
    subject: ownBrand,
    source: "hasil biasa Google",
    cohort: "tanpa-nama",
    measure: "situs di 10 besar",
    n: g.ownSiteTop10Unnamed,
    of: g.unnamedPages,
    unit: "pencarian",
    text: `Untuk ${UNNAMED}, website Anda muncul di 10 besar hasil biasa Google pada ${countText(g.ownSiteTop10Unnamed, g.unnamedPages, "pencarian")}.`,
    from: "counts.google.ownSiteTop10Unnamed",
  });
  for (const [group, row] of Object.entries(g.byGroup)) {
    if (!row.questions) continue;
    add({
      subject: ownBrand,
      source: "ringkasan AI Google",
      cohort: "tanpa-nama",
      group,
      measure: "tampil",
      n: row.aiShown,
      of: row.answers,
      unit: "pencarian",
      /** Pages of the group whose AI Overview names the clinic. */
      value: String(row.aiMentions),
      text: `Untuk pertanyaan kelompok ${group.toLowerCase()}, ringkasan AI Google tampil di ${countText(row.aiShown, row.answers, "pencarian")} dan menyebut ${ownBrand} di ${idNumber(row.aiMentions)} pencarian.`,
      from: `counts.google.byGroup.${group}`,
    });
  }
  for (const [brand, n] of g.brandsMap.slice(0, top + 1)) {
    if (brand === ownBrand) continue;
    add({
      subject: brand,
      source: "peta Google",
      cohort: "tanpa-nama",
      measure: "memuat",
      n,
      of: g.mapShownUnnamed,
      unit: "pencarian",
      text: `Peta Google memuat ${brand} di ${countText(n, g.mapShownUnnamed, "pencarian")} yang menampilkan peta itu untuk ${UNNAMED}.`,
      from: "counts.google.brandsMap",
    });
  }
  for (const [brand, n] of g.brandsAi.slice(0, top + 1)) {
    if (brand === ownBrand) continue;
    add({
      subject: brand,
      source: "ringkasan AI Google",
      cohort: "tanpa-nama",
      measure: "menyebut",
      n,
      of: g.aiShownUnnamed,
      unit: "pencarian",
      text: `Ringkasan AI Google menyebut ${brand} di ${countText(n, g.aiShownUnnamed, "pencarian")} yang menampilkan ringkasan itu untuk ${UNNAMED}.`,
      from: "counts.google.brandsAi",
    });
  }

  // Google, named questions.
  const namedPages = g.pages - g.unnamedPages;
  add({
    subject: ownBrand,
    source: "ringkasan AI Google",
    cohort: "bernama",
    measure: "tampil",
    n: g.aiShownNamed,
    of: namedPages,
    unit: "pencarian",
    text: `Untuk ${NAMED}, ringkasan AI Google tampil di ${countText(g.aiShownNamed, namedPages, "pencarian")} dan menyebut ${ownBrand} di ${idNumber(g.aiMentionsNamed)} pencarian.`,
    from: "counts.google.aiShownNamed, aiMentionsNamed",
  });

  // Per question.
  for (const q of input.questions) {
    const row = facts.byQuestion[q.code];
    if (!row) continue;
    add({
      subject: ownBrand,
      source: "ChatGPT",
      cohort: q.named ? "bernama" : "tanpa-nama",
      question: q.code,
      measure: "menyebut",
      n: row.chatgptMentions,
      of: row.chatgptAnswers,
      unit: "jawaban",
      text: `Untuk pertanyaan "${q.text}", ChatGPT menyebut ${ownBrand} di ${countText(row.chatgptMentions, row.chatgptAnswers, "jawaban")}.`,
      from: `counts.byQuestion.${q.code}`,
    });
    add({
      subject: ownBrand,
      source: "ringkasan AI Google",
      cohort: q.named ? "bernama" : "tanpa-nama",
      question: q.code,
      measure: "tampil dan menyebut",
      n: row.aiShown,
      of: row.googlePages,
      unit: "pencarian",
      text: `Untuk pertanyaan "${q.text}", ringkasan AI Google tampil di ${countText(row.aiShown, row.googlePages, "pencarian")} dan menyebut ${ownBrand} di ${idNumber(row.aiMentions)} pencarian; peta Google memuat ${ownBrand} di ${idNumber(row.mapMentions)} pencarian.`,
      from: `counts.byQuestion.${q.code}`,
    });
  }

  // The site.
  const site = input.site;
  add({
    subject: ownBrand,
    source: "website Anda",
    cohort: "semua",
    measure: "halaman dibaca",
    n: site.articles,
    of: site.pages,
    unit: "halaman",
    text: `Kami membaca ${idNumber(site.pages)} halaman website Anda; ${idNumber(site.articles)} di antaranya artikel.`,
    from: "site-facts.pages, articles",
  });
  add({
    subject: ownBrand,
    source: "website Anda",
    cohort: "semua",
    measure: "halaman harga",
    n: site.pricePages.length,
    text: site.pricePages.length
      ? `Website Anda punya ${idNumber(site.pricePages.length)} halaman yang judul atau alamatnya menyebut harga atau biaya.`
      : "Di halaman yang kami baca, tidak ada halaman yang judul atau alamatnya menyebut harga atau biaya.",
    from: "site-facts.pricePages",
  });
  const versions = site.openingHourVersions;
  add({
    subject: ownBrand,
    source: "website Anda",
    cohort: "semua",
    measure: "versi jam buka",
    n: versions.length,
    text: versions.length
      ? `Kami menemukan jam buka tertulis dalam ${idNumber(versions.length)} bentuk tulisan di website Anda. Sebagian bisa berupa jadwal dokter atau jam cabang.`
      : "Di halaman yang kami baca, kami tidak menemukan jam buka yang tertulis lengkap dengan hari dan jamnya.",
    from: "site-facts.openingHourVersions",
  });
  const urlOf = new Map(
    (input.pageUrls ?? []).map((u) => [pageKey(u), u] as const),
  );
  versions.slice(0, 6).forEach(([text, count, keys]) => {
    const paths = (keys ?? []).map((k) => urlOf.get(k)).filter(Boolean);
    const pages =
      paths.length && paths.length === (keys ?? []).length
        ? paths.map((u) => pagePath(u!))
        : undefined;
    add({
      subject: ownBrand,
      source: "website Anda",
      cohort: "semua",
      measure: "jam buka tertulis",
      n: count,
      value: text,
      pages,
      text: pages
        ? `Website Anda menulis "${text}" ${pagesPhrase(count, pages)}.`
        : `Website Anda menulis "${text}" di ${idNumber(count)} halaman.`,
      from: "site-facts.openingHourVersions",
    });
  });
  add({
    subject: ownBrand,
    source: "website Anda",
    cohort: "semua",
    measure: "data terstruktur klinik",
    value: site.structuredClinic ? "ada" : "tidak ada",
    text: site.structuredClinic
      ? "Di halaman website Anda yang kami baca, ada schema markup yang menjelaskan klinik itu sendiri."
      : "Di halaman website Anda yang kami baca, kami tidak menemukan schema markup yang menjelaskan klinik itu sendiri.",
    from: "site-facts.structuredClinic",
  });
  const jsPages = Object.keys(site.onlyWithJavaScript);
  add({
    subject: ownBrand,
    source: "website Anda",
    cohort: "semua",
    measure: "teks hanya dengan JavaScript",
    n: jsPages.length,
    text: jsPages.length
      ? `Pada ${idNumber(jsPages.length)} halaman website Anda, sebagian teks baru tampil setelah JavaScript berjalan.`
      : "Kami tidak menemukan halaman yang teksnya baru tampil setelah JavaScript berjalan.",
    from: "site-facts.onlyWithJavaScript",
  });
  for (const [page, series] of Object.entries(site.partnerLogos).slice(0, 1)) {
    add({
      subject: ownBrand,
      source: "website Anda",
      cohort: "semua",
      measure: "logo mitra",
      n: series.meaningfulAlt,
      of: series.count,
      unit: "logo",
      value: page,
      text: `Di bagian rekanan atau asuransi website Anda ada ${idNumber(series.count)} logo; ${idNumber(series.meaningfulAlt)} di antaranya punya teks pengganti yang bermakna.`,
      from: "site-facts.partnerLogos",
    });
  }
  const absent = Object.entries(site.wordsOnSite)
    .filter(([, on]) => !on)
    .map(([w]) => w);
  if (absent.length)
    add({
      subject: ownBrand,
      source: "website Anda",
      cohort: "semua",
      measure: "kata tidak ditemukan",
      value: absent.join(", "),
      text: `Kata ${absent.map((w) => `"${w}"`).join(", ")} tidak kami temukan di halaman website Anda yang kami baca.`,
      from: "site-facts.wordsOnSite",
    });
  if (input.logos?.length) {
    const sure = input.logos.filter(
      (l) => l.yakin && l.nama !== "tidak terbaca",
    );
    add({
      subject: ownBrand,
      source: "website Anda",
      cohort: "semua",
      measure: "logo terbaca",
      n: sure.length,
      of: input.logos.length,
      unit: "logo",
      value: sure.map((l) => l.nama).join(", "),
      text: `Model komputer membaca ${countText(sure.length, input.logos.length, "logo")} dengan yakin: ${sure.map((l) => l.nama).join(", ")}. Nama ini perlu Anda pastikan.`,
      from: "logos.read",
    });
  }

  // Profiles and search volume.
  for (const p of input.profiles) {
    add({
      subject: p.name,
      source: "profil bisnis di Google",
      cohort: "semua",
      measure: "rating",
      value:
        p.rating === null
          ? "tidak tersedia"
          : `${idNumber(p.rating)} dengan ${idNumber(p.reviews ?? 0)} ulasan`,
      text:
        p.rating === null
          ? `Data kami tidak memuat rating profil bisnis ${p.name} di Google.`
          : `Profil bisnis ${p.name} di Google punya rating ${idNumber(p.rating)} dengan ${idNumber(p.reviews ?? 0)} ulasan.`,
      from: "profiles",
    });
  }
  for (const row of input.searchVolume) {
    add({
      subject: row.keyword,
      source: "volume pencarian Google",
      cohort: "semua",
      measure: "pencarian per bulan",
      value: row.volume === null ? "tidak tersedia" : String(row.volume),
      text:
        row.volume === null
          ? `Volume pencarian Google untuk "${row.keyword}" tidak tersedia.`
          : `Rata-rata pencarian Google per bulan untuk "${row.keyword}" di ${input.area} adalah ${idNumber(row.volume)}.`,
      from: "search-volume",
    });
  }
  return out;
}
