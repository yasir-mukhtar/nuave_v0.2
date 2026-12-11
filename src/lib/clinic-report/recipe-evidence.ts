/**
 * Spec 031 D2, D2b, D3: the evidence for the E5 recipe, built by code from an
 * order's saved records. Ports of the M2/M3 experiment scripts
 * (`experiments/laporan-konsultan/m2-penyelidik/bukti.py`, `pilih_halaman.py`,
 * `halaman_sendiri.py`), plus two checks from the M3 second reader:
 * - prices named in AI answers that also appear on a page we read;
 * - an own Google profile we could not fetch while AI quotes its rating.
 *
 * Every answer and page gets an evidence number (C-H1-3, G-H1-3, H-4). The
 * pack is what the investigator reads; `full` holds each numbered text whole,
 * for the investigator's follow-up request and for the sheet checker.
 */
import type { Ask, ChatgptRaw, GoogleRaw, ReportQuestion } from "./count";

/** One clinic in a parsed answer (GLM, Spec 031 D2). */
export type ParsedClinic = {
  nama: string;
  urutan: number;
  peran: string;
  kutipan?: string;
  /** Set by code: the quote's first 50 characters are in the answer. */
  kutipan_cocok?: boolean;
};

export type ReadPage = { url: string; markdown: string | null };

export type ProfileRow = {
  name: string;
  own: boolean;
  profile: Record<string, unknown> | null;
};

export type EvidenceInput = {
  clinicName: string;
  area: string;
  website: string;
  askedOn: string;
  readOn: string;
  ownPattern: string;
  brands: Array<{ brand: string; pattern: string }>;
  questions: ReportQuestion[];
  chatgpt: Ask<ChatgptRaw>[];
  google: Ask<GoogleRaw>[];
  /** Keyed "chatgpt-H1-1" or "google-H1-1". */
  parsed: Record<string, ParsedClinic[] | null>;
  /** Own pages first, then competitor pages, in reading order. */
  pages: ReadPage[];
  profiles: ProfileRow[];
  siteMap: string[];
  /** The customer's intake, as plain lines (not evidence). */
  intake: string;
};

export type EvidencePack = { markdown: string; full: Record<string, string> };

/** The pack with each numbered text's length before it was cut to
 * `FULL_CHARS`, so a reader of `full` can tell a cut text from a whole one
 * (the gold recipe's asked texts, `emas/prompt.ts`). */
export type MeasuredEvidencePack = EvidencePack & {
  fullLength: Record<string, number>;
};

/** Questions in the order the pack and the report list them. */
export const QUESTION_ORDER = [
  "T1",
  "T2",
  "T3",
  "P1",
  "P2",
  "P3",
  "H1",
  "H2",
  "H3",
  "A1",
  "A2",
  "A3",
  "L1",
  "L2",
  "N1",
  "N2",
  "N3",
  "N4",
];

/** Spec 031 D2: the GLM prompt that parses one AI answer. */
export const PARSE_SYSTEM = `Kamu mengurai satu jawaban AI (ChatGPT atau ringkasan AI Google) tentang klinik gigi. Keluarkan HANYA JSON:
{"klinik":[{"nama":"...","urutan":1,"peran":"rekomendasi_utama|dalam_daftar|contoh_harga|disebut_lain","atribut":{"harga":"...","rating":"...","lokasi":"...","jam":"...","keunggulan":"..."},"kutipan":"..."}],"saran_penutup":"..."}
Aturan: urutan = urutan kemunculan di teks (1 = pertama). peran "rekomendasi_utama" hanya bila teks jelas menyarankan klinik itu sebagai pilihan teratas atau terbaik. "kutipan" = potongan PERSIS (maks 160 karakter) dari teks tentang klinik itu. Atribut diisi hanya bila tertulis; jangan menebak. Maksimal 10 klinik. Abaikan klinik yang hanya muncul di tautan.`;

const IMAGE = /!\[[^\]]*\]\([^)]*\)/g;

/** Answer or page text without images, footnote links and link targets. */
export function cleanText(markdown: string | null | undefined): string {
  let t = (markdown ?? "").replace(IMAGE, "");
  t = t.replace(/\[\[(\d+)\]\]\([^)]*\)/g, "");
  t = t.replace(/\)\[/g, ") · [");
  t = t.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
  t = t.replace(/\\([:.\-!#*_()])/g, "$1");
  return t.replace(/\[Awal sorotan\]|\[Akhir sorotan\]/g, "");
}

export function normalUrl(url: string | null | undefined): string {
  return (url ?? "")
    .replace(/\?.*$/, "")
    .replace(/:\/\/www\./, "://")
    .replace(/\/+$/, "");
}

const SKIP_COMPETITOR =
  /google\.|youtube\.|facebook\.|instagram\.|tiktok\.|wikipedia\.|alodokter\.|hdmall\.|caribisnis\.|idalamat\.|calina\.|halodoc\.|imdent\.|mediasehat\.|hellosehat\.|lynk\.id/;

function sourcesOf(raw: ChatgptRaw | null): string[] {
  const urls = new Set<string>();
  for (const s of raw?.sources ?? []) if (s.url) urls.add(normalUrl(s.url));
  return [...urls].filter(Boolean);
}

const askKey = (a: { code: string; repeat: number }) => `${a.code}-${a.repeat}`;

/**
 * D3: competitor pages. For each unnamed question, the two competitor pages
 * cited most often; then up to `limit` distinct pages, ranked by how many
 * questions cite them, then answers, then address (so the pick is stable).
 */
export function chooseCompetitorPages(
  chatgpt: Ask<ChatgptRaw>[],
  ownDomain: string,
  limit = 8,
): string[] {
  const byQuestion = new Map<string, Map<string, number>>();
  for (const a of chatgpt) {
    if (a.code.startsWith("N")) continue;
    const counts = byQuestion.get(a.code) ?? new Map<string, number>();
    for (const u of sourcesOf(a.result)) {
      if (u.includes(ownDomain) || SKIP_COMPETITOR.test(u)) continue;
      counts.set(u, (counts.get(u) ?? 0) + 1);
    }
    byQuestion.set(a.code, counts);
  }
  const score = new Map<string, [number, number]>();
  for (const counts of byQuestion.values()) {
    const top = [...counts]
      .sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1))
      .slice(0, 2);
    for (const [u, n] of top) {
      const s = score.get(u) ?? [0, 0];
      score.set(u, [s[0] + 1, s[1] + n]);
    }
  }
  return [...score]
    .sort(
      (x, y) =>
        y[1][0] - x[1][0] || y[1][1] - x[1][1] || (x[0] < y[0] ? -1 : 1),
    )
    .slice(0, limit)
    .map(([u]) => u);
}

const PRICE = /Rp\s?(?:\d{1,3}(?:\.\d{3})+|\d{4,})/g;

/**
 * D3: the clinic's own pages cited by AI (up to 8), its pages with prices
 * from the site reading (up to 4, those naming the area first), and the
 * third-party pages cited for questions that name the clinic (up to 3).
 */
export function chooseOwnPages(
  chatgpt: Ask<ChatgptRaw>[],
  ownDomain: string,
  sitePages: Array<{ url: string; text?: string | null }>,
  area: string,
): string[] {
  const cited = new Map<string, number>();
  const named = new Map<string, number>();
  for (const a of chatgpt)
    for (const u of sourcesOf(a.result)) {
      if (u.includes(ownDomain)) cited.set(u, (cited.get(u) ?? 0) + 1);
      else if (
        a.code.startsWith("N") &&
        !/google\.|youtube\.|facebook\.|instagram\./.test(u)
      )
        named.set(u, (named.get(u) ?? 0) + 1);
    }
  const rank = (m: Map<string, number>) =>
    [...m]
      .sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1))
      .map(([u]) => u);
  const pages = rank(cited).slice(0, 8);
  const lowerArea = area.toLowerCase();
  const priced = sitePages
    .map((p) => {
      const text = p.text ?? "";
      return {
        url: normalUrl(p.url),
        inArea: text.toLowerCase().includes(lowerArea) ? 1 : 0,
        prices: (text.match(PRICE) ?? []).length,
      };
    })
    .filter((p) => p.prices >= 2 && !pages.includes(p.url))
    .sort(
      (x, y) =>
        y.inArea - x.inArea || y.prices - x.prices || (x.url < y.url ? 1 : -1),
    );
  for (const p of priced.slice(0, 4)) pages.push(p.url);
  for (const u of rank(named).slice(0, 3))
    if (!pages.includes(u)) pages.push(u);
  return pages;
}

/** A read page that holds nothing usable (missing, empty, not found). */
export function pageFailed(markdown: string | null): boolean {
  if (!markdown || markdown.length < 400) return true;
  return /page not found|404|tidak ditemukan|sudah tidak ada/i.test(
    markdown.slice(0, 400),
  );
}

/** "Rp12.000.000", "Rp 12.000.000" and "Rp12000000" all become "12000000". */
const priceKey = (p: string) => p.replace(/\D/g, "");

/**
 * The M3 second reader's first finding: a price an AI answer names that a
 * page we read also names. Listed so the investigator never writes "we do
 * not know where this number comes from" when the source is in the pack.
 */
export function sharedPrices(
  answers: Array<{ id: string; text: string }>,
  pages: Array<{ id: string; text: string }>,
  limit = 40,
): Array<{ price: string; answers: string[]; pages: string[] }> {
  const onPages = new Map<string, Set<string>>();
  for (const p of pages)
    for (const m of p.text.match(PRICE) ?? []) {
      const k = priceKey(m);
      if (k.length < 5) continue;
      (onPages.get(k) ?? onPages.set(k, new Set()).get(k)!).add(p.id);
    }
  const found = new Map<string, { price: string; answers: Set<string> }>();
  for (const a of answers)
    for (const m of a.text.match(PRICE) ?? []) {
      const k = priceKey(m);
      if (!onPages.has(k)) continue;
      const f = found.get(k) ?? {
        price: m.replace(/\s/g, ""),
        answers: new Set<string>(),
      };
      f.answers.add(a.id);
      found.set(k, f);
    }
  return [...found]
    .map(([k, f]) => ({
      price: f.price,
      answers: [...f.answers].sort(),
      pages: [...onPages.get(k)!].sort(),
    }))
    .sort(
      (x, y) =>
        y.answers.length - x.answers.length || (x.price < y.price ? -1 : 1),
    )
    .slice(0, limit);
}

const of = (n: number, d: number) => `${n} dari ${d}`;

function hours(profile: Record<string, unknown>): string | null {
  const t = (
    profile.work_time as
      { work_hours?: { timetable?: Record<string, unknown> } } | undefined
  )?.work_hours?.timetable?.monday as
    | Array<{
        open?: { hour?: number; minute?: number };
        close?: { hour?: number; minute?: number };
      }>
    | undefined;
  const slot = t?.[0];
  if (!slot?.open || !slot.close) return null;
  const hm = (x: { hour?: number; minute?: number }) =>
    `${String(x.hour ?? 0).padStart(2, "0")}.${String(x.minute ?? 0).padStart(2, "0")}`;
  return `${hm(slot.open)}–${hm(slot.close)}`;
}

/** Each full text kept in the evidence record, at most (the investigator's
 * follow-up reads up to this much). Keeps the record far below the 1.5
 * million character limit of `putRecord`. */
export const FULL_CHARS = 12_000;

/** D2: the evidence pack and the numbered full texts, as E5 saves them
 * (`recipe-evidence`). */
export function buildRecipeEvidence(input: EvidenceInput): EvidencePack {
  const { markdown, full } = buildMeasuredRecipeEvidence(input);
  return { markdown, full };
}

/** D2, with each full text's length before the cut (`fullLength`). */
export function buildMeasuredRecipeEvidence(
  input: EvidenceInput,
): MeasuredEvidencePack {
  const own = new RegExp(input.ownPattern, "i");
  const text = new Map<string, string>();
  const cards = new Map<string, string[]>();
  const sources = new Map<string, string[]>();
  const overview = new Map<string, string | null>();
  const mapPack = new Map<string, string[]>();
  const full: Record<string, string> = {};
  const fullLength: Record<string, number> = {};
  const keep = (id: string, whole: string) => {
    full[id] = whole.slice(0, FULL_CHARS);
    fullLength[id] = whole.length;
  };
  for (const a of input.chatgpt) {
    const key = askKey(a);
    const md = cleanText(a.result?.markdown);
    text.set(key, md);
    cards.set(
      key,
      (a.result?.items ?? [])
        .filter((i) => i.type === "chat_gpt_local_businesses")
        .flatMap((i) => i.items ?? [])
        .map((e) => e.title ?? "")
        .filter(Boolean),
    );
    sources.set(key, sourcesOf(a.result).sort());
    keep(`C-${key}`, md);
  }
  for (const a of input.google) {
    const key = askKey(a);
    const items = a.result?.items ?? [];
    const ai = items.find((i) => i.type === "ai_overview");
    const md = ai ? cleanText(ai.markdown) : null;
    overview.set(key, md);
    mapPack.set(
      key,
      items
        .filter((i) => i.type === "local_pack")
        .map((i) => i.title ?? "")
        .filter(Boolean),
    );
    if (md) keep(`G-${key}`, md);
  }
  const questionText = new Map(input.questions.map((q) => [q.code, q.text]));
  const keysFor = (m: Map<string, unknown>, code: string) =>
    [...m.keys()]
      .filter((k) => k.split("-")[0] === code)
      .sort((x, y) => Number(x.split("-")[1]) - Number(y.split("-")[1]));
  const codes = QUESTION_ORDER.filter((c) => questionText.has(c));
  const out: string[] = [];

  out.push(`# Paket bukti: ${input.clinicName}, wilayah ${input.area}\n`);
  out.push(
    `- Situs: ${input.website}\n- Jawaban ChatGPT dan Google diambil: ${input.askedOn}\n- Halaman dibaca: ${input.readOn}\n- Pola nama klinik: \`${input.ownPattern}\`\n- Nomor bukti: C-<kode>-<putaran> untuk jawaban ChatGPT, G-<kode>-<putaran> untuk Ringkasan AI Google, H-<n> untuk halaman. Teks utuh bisa diminta lewat nomornya.\n`,
  );
  out.push(
    `## Masukan dari pengelola klinik (bukan bukti)\n\n${input.intake.trim() || "(tidak ada)"}\n`,
  );

  // Counts per question.
  out.push(
    "## Hitungan per pertanyaan (kode)\n\n'Teks' = nama klinik ada di teks jawaban. 'Kartu' = muncul di daftar kartu klinik yang ditampilkan ChatGPT di samping jawaban. Ringkasan AI Google: disebut dari berapa kali muncul. Peta: berapa kali klinik ada di peta Google dari berapa kali peta tampil.\n",
  );
  out.push(
    "| Kode | Pertanyaan | ChatGPT teks | ChatGPT kartu | Ringkasan AI Google | Peta Google |\n|---|---|---|---|---|---|",
  );
  const total = { t: 0, n: 0, gs: 0, gm: 0, ms: 0, mm: 0, q: 0 };
  for (const c of codes) {
    const ks = keysFor(text, c);
    const t = ks.filter((k) => own.test(text.get(k)!)).length;
    const kd = ks.filter((k) => cards.get(k)!.some((x) => own.test(x))).length;
    const gk = keysFor(overview, c);
    const gs = gk.filter((k) => overview.get(k));
    const gm = gs.filter((k) => own.test(overview.get(k)!)).length;
    const ms = gk.filter((k) => mapPack.get(k)!.length);
    const mm = ms.filter((k) =>
      mapPack.get(k)!.some((x) => own.test(x)),
    ).length;
    out.push(
      `| ${c} | ${questionText.get(c)} | ${of(t, ks.length)} | ${of(kd, ks.length)} | ${gs.length ? of(gm, gs.length) : "tidak muncul"} | ${of(mm, ms.length)} |`,
    );
    if (!c.startsWith("N")) {
      total.t += t;
      total.n += ks.length;
      total.gs += gs.length;
      total.gm += gm;
      total.ms += ms.length;
      total.mm += mm;
      total.q += t > 0 ? 1 : 0;
    }
  }
  const unnamedQuestions = codes.filter((c) => !c.startsWith("N")).length;
  out.push(
    `\nTotal pertanyaan tanpa nama: disebut di teks ${of(total.t, total.n)} jawaban ChatGPT; ${of(total.q, unnamedQuestions)} pertanyaan memunculkan klinik; Ringkasan AI Google menyebut klinik ${of(total.gm, total.gs)} kali muncul; peta Google ${of(total.mm, total.ms)}.\n`,
  );

  // Brands.
  const unnamed = (k: string) => !k.startsWith("N");
  const brandRows = input.brands.map((b) => {
    const re = new RegExp(b.pattern, "i");
    const ks = [...text.keys()].filter(
      (k) => unnamed(k) && re.test(text.get(k)!),
    );
    const gs = [...overview.keys()].filter(
      (k) => unnamed(k) && overview.get(k) && re.test(overview.get(k)!),
    );
    return {
      brand: b.brand,
      n: ks.length,
      q: new Set(ks.map((k) => k.split("-")[0])).size,
      g: gs.length,
    };
  });
  brandRows.sort(
    (x, y) =>
      y.n - x.n || y.q - x.q || y.g - x.g || (x.brand < y.brand ? 1 : -1),
  );
  out.push(
    `## Merek yang disebut (pertanyaan tanpa nama, kode)\n\n| Merek | Jawaban ChatGPT (dari ${total.n}) | Pertanyaan (dari ${unnamedQuestions}) | Ringkasan AI Google (dari ${total.gs}) |\n|---|--:|--:|--:|`,
  );
  for (const r of brandRows.slice(0, 12))
    out.push(`| ${r.brand} | ${r.n} | ${r.q} | ${r.g} |`);
  const domains = new Map<string, number>();
  for (const [k, us] of sources) {
    if (!unnamed(k)) continue;
    for (const d of new Set(
      us.map((u) => u.replace(/^https?:\/\//, "").split("/")[0]),
    ))
      domains.set(d, (domains.get(d) ?? 0) + 1);
  }
  out.push(
    `\nSitus yang dikutip ChatGPT (jawaban tanpa nama yang mengutipnya, dari ${total.n}): ` +
      [...domains]
        .sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1))
        .slice(0, 12)
        .map(([d, n]) => `${d} ${n}`)
        .join(", ") +
      "\n",
  );

  // Profiles (D2b).
  const profileLines = input.profiles.map((p) => {
    const r = p.profile?.rating as
      { value?: number; votes_count?: number } | undefined;
    if (!p.profile || !r) return `- ${p.name}: tidak ditemukan`;
    const h = hours(p.profile);
    return `- ${p.name}: rating ${r.value} dari ${r.votes_count} ulasan${h ? `, buka Senin ${h}` : ""}`;
  });
  const ownProfile = input.profiles.find((p) => p.own)?.profile;
  const quotedRating = [
    ...text,
    ...([...overview].filter(([, v]) => v) as Array<[string, string]>),
  ].some(
    ([k, v]) => k.startsWith("N") && own.test(v) && /ulasan|rating/i.test(v),
  );
  const ownNote = ownProfile
    ? ""
    : quotedRating
      ? "- Profil Google klinik ini ada (AI mengutip rating dan ulasannya), tetapi tidak berhasil kami ambil. Jangan menyarankan klinik membuat atau mengklaim profil; cukup sarankan memeriksa isinya."
      : "- Profil Google cabang klinik ini tidak ditemukan. Jangan menulis rating atau ulasan klinik ini kecuali dikutip dari jawaban AI.";
  out.push(
    "## Profil Google (kode)\n\n" +
      profileLines.join("\n") +
      (ownNote ? "\n" + ownNote : "") +
      "\n",
  );

  // Per question.
  out.push("## Bukti per pertanyaan\n");
  for (const c of codes) {
    out.push(`### ${c}. ${questionText.get(c)}\n`);
    for (const k of keysFor(text, c)) {
      const p = input.parsed[`chatgpt-${k}`] ?? [];
      const names =
        p
          .slice(0, 8)
          .map((x) => `${x.urutan}. ${x.nama} (${x.peran})`)
          .join("; ") || "(urai gagal, minta teks utuh)";
      let line = `- **C-${k}** klinik: ${names}`;
      const ownQuote = p.find(
        (x) => own.test(x.nama ?? "") && x.kutipan_cocok,
      )?.kutipan;
      if (ownQuote)
        line += `\n  - tentang klinik ini: "${ownQuote.slice(0, 220)}"`;
      const first = p[0];
      if (
        first &&
        first.kutipan_cocok &&
        first.kutipan &&
        !own.test(first.nama ?? "")
      )
        line += `\n  - klinik pertama: "${first.kutipan.slice(0, 180)}"`;
      const cs = cards.get(k)!;
      if (cs.length) line += `\n  - kartu klinik: ${cs.join(", ")}`;
      line += `\n  - situs dikutip: ${sources
        .get(k)!
        .slice(0, 10)
        .map((u) => u.replace(/^https?:\/\//, ""))
        .join(", ")}`;
      out.push(line);
    }
    for (const k of keysFor(overview, c)) {
      const md = overview.get(k);
      if (!md) continue;
      const p = input.parsed[`google-${k}`] ?? [];
      const names =
        p
          .slice(0, 8)
          .map((x) => `${x.urutan}. ${x.nama}`)
          .join("; ") || "(lihat teks utuh)";
      const m = own.exec(md);
      let sentence = "";
      if (m) {
        const start = md.lastIndexOf("\n", m.index) + 1;
        const end = md.indexOf("\n", m.index + m[0].length);
        sentence = `\n  - tentang klinik ini: "${md
          .slice(start, end > 0 ? end : undefined)
          .trim()
          .slice(0, 240)}"`;
      }
      out.push(`- **G-${k}** Ringkasan AI Google: ${names}${sentence}`);
    }
    out.push("");
  }

  // Pages.
  out.push("## Halaman yang dibaca\n");
  const pageTexts: Array<{ id: string; text: string }> = [];
  input.pages.forEach((page, i) => {
    const id = `H-${i + 1}`;
    const md = cleanText(page.markdown).replace(/\n\s*\n+/g, "\n");
    // The whole page is searched for prices below; the saved text is cut, so
    // the evidence record stays well under the record limit.
    keep(id, md);
    if (pageFailed(page.markdown)) {
      out.push(
        `### ${id} ${page.url}\n\nGagal dibuka atau kosong (halaman tidak ditemukan).\n`,
      );
      return;
    }
    pageTexts.push({ id, text: md });
    out.push(`### ${id} ${page.url}\n\n${md.slice(0, 5000)}\n`);
  });

  // Prices shared by answers and pages (M3 second reader).
  const answers = Object.entries(full)
    .filter(([id]) => !id.startsWith("H-"))
    .map(([id, t]) => ({ id, text: t }));
  const shared = sharedPrices(answers, pageTexts);
  out.push(
    "## Harga di jawaban AI yang juga tertulis di halaman yang dibaca (kode)\n\n" +
      (shared.length
        ? shared
            .map(
              (s) =>
                `- ${s.price}: jawaban ${s.answers.join(", ")}; halaman ${s.pages.join(", ")}`,
            )
            .join("\n")
        : "(tidak ada)") +
      "\n",
  );

  out.push(
    "## Peta situs klinik (daftar halaman)\n\n" +
      input.siteMap
        .map((u) => u.replace(/^https?:\/\/[^/]+/, "") || "/")
        .join(", ") +
      "\n",
  );
  return { markdown: out.join("\n"), full, fullLength };
}
