import {
  cekFakta,
  rata,
  type HasilCek,
  type KasusCek,
} from "../../src/lib/clinic-report/cek-fakta";
import { holdsPhrase } from "../../src/lib/clinic-report/evidence-table";
import type { CasePack, EvidenceStore } from "./case-pack";
import {
  FINDING_BLOCK_KINDS,
  type BarChartBlock,
  type CardReportJson,
  type FindingCard,
  type QuoteBlock,
  type ReadyCopyBox,
} from "./prompts";

export type ViolationCode =
  | "skema"
  | "kutipan-id-tidak-valid"
  | "kutipan-tidak-harfiah"
  | "kutipan-sorot-tidak-cocok"
  | "mark-tidak-seimbang"
  | "angka-contoh-tanpa-mark"
  | "angka-grafik-tidak-bersumber"
  | "angka-rupiah-tidak-bersumber"
  | "cek-fakta"
  | "gaya-em-dash"
  | "gaya-titik-dua"
  | "gaya-jembatan"
  | "gaya-kamus-istilah"
  | "kode-pertanyaan-tidak-valid";

export interface CardViolation {
  cardId: string;
  code: ViolationCode;
  message: string;
}

export interface ValidationResult {
  ok: boolean;
  violations: CardViolation[];
  failedCardIds: string[];
  hasilCek: HasilCek;
}

const STYLE_FORBIDDEN: ReadonlyArray<{ label: string; re: RegExp }> = [
  { label: "situs direktori / direktori bisnis", re: /\b(?:situs direktori|direktori bisnis)\b/i },
  { label: "admin situs", re: /\badmin situs\b/i },
  { label: "situs milik klinik (pakai website klinik/Anda)", re: /\b(?:situs Anda|situs klinik|situs resmi)\b/i },
  { label: "penafian medis / medical disclaimer", re: /\b(?:penafian medis|medical disclaimer)\b/i },
  { label: "mitra bayar / mitra cicilan", re: /\b(?:mitra bayar|mitra cicilan)\b/i },
  { label: "skenario pencarian / kueri", re: /\b(?:skenario pencarian|kueri tanpa nama|kueri bernama)\b/i },
  { label: "putuskan pemasangan iklan", re: /\bputuskan pemasangan iklan\b/i },
  { label: "disebut di 0/1 dari ... jawaban", re: /\b(?:disebut di [01] dari \d+|0 dari \d+ jawaban)\b/i },
  { label: "label kaku Hal 1/2/3", re: /\bHal [123]\b/ },
  {
    label: "pemanis khas AI",
    re: /\b(?:menyalin dengan setia|muncul sempurna|secara konsisten merekomendasikan|dengan alasan yang lugas)\b/i,
  },
  {
    label: "kalimat kaku pelemah dugaan",
    re: /\b(?:ada bukti yang melemahkan dugaan|bukti pelemah|pelemahnya|dua pelemah)\b/i,
  },
  {
    label: "catatan teknis mesin",
    re: /\b(?:tidak kami baca|isi tabel (?:di atas|itu),? untuk dibaca)\b/i,
  },
  { label: "unggahan / dasbor", re: /\b(?:unggahan|dasbor)\b/i },
];

const BRIDGE_RE =
  /\b(?:(?:Bagian|Bab|Kartu)\s+(?:sebelumnya|ini|berikutnya)\s+(?:membahas|menunjukkan|melihat|menjelaskan|mengulas)|Pada bagian\s+(?:sebelumnya|ini))\b/i;

const RP_RE =
  /Rp\s?(\d{1,3}(?:\.\d{3})+|\d+(?:[.,]\d+)?)\s*(juta|jt|ribu|rb)?\b/gi;

function parseRupiahValue(amountStr: string, unit?: string): number | null {
  const u = (unit ?? "").toLowerCase();
  if (u === "juta" || u === "jt") {
    const n = Number(amountStr.replace(/\./g, "").replace(",", "."));
    return Number.isFinite(n) ? Math.round(n * 1_000_000) : null;
  }
  if (u === "ribu" || u === "rb") {
    const n = Number(amountStr.replace(/\./g, "").replace(",", "."));
    return Number.isFinite(n) ? Math.round(n * 1_000) : null;
  }
  const digits = amountStr.replace(/\./g, "");
  if (!/^\d+$/.test(digits)) return null;
  const n = Number(digits);
  return Number.isFinite(n) ? n : null;
}

function collectEvidenceNumbers(
  pack: CasePack,
  store: EvidenceStore,
  cekKasus: KasusCek,
): { rupiahValues: Set<number>; rawNumbers: Set<number>; allEvidenceText: string } {
  const rupiahValues = new Set<number>();
  const rawNumbers = new Set<number>();
  const texts: string[] = [];

  for (const item of Object.values(store)) {
    if (item.status === "terambil" && item.text) texts.push(item.text);
  }
  for (const row of Object.values(cekKasus.book.evidence)) {
    if (row.status === "terambil" && row.text) texts.push(row.text);
  }
  for (const doc of cekKasus.index.docs) {
    if (doc.text) texts.push(doc.text);
  }
  for (const extra of cekKasus.teksLain ?? []) {
    if (extra.text) texts.push(extra.text);
  }

  for (const b of pack.brands) {
    rawNumbers.add(b.chatgptUnnamed);
    rawNumbers.add(b.chatgptUnnamedDenom);
    rawNumbers.add(b.chatgptQuestions);
    rawNumbers.add(b.googleUnnamed);
    rawNumbers.add(b.googleUnnamedDenom);
  }
  for (const p of pack.profiles) {
    if (typeof p.reviews === "number") rawNumbers.add(p.reviews);
    if (typeof p.rating === "number") rawNumbers.add(p.rating);
  }

  const allEvidenceText = texts.join("\n");
  for (const m of allEvidenceText.matchAll(RP_RE)) {
    const v = parseRupiahValue(m[1], m[2]);
    if (v !== null && v >= 1_000) {
      rupiahValues.add(v);
      rawNumbers.add(v);
    }
  }
  // Also allow plain formatted thousands/integers appearing in evidence
  for (const m of allEvidenceText.matchAll(/\b\d{1,3}(?:\.\d{3})+\b|\b\d+\b/g)) {
    const n = Number(m[0].replace(/\./g, ""));
    if (Number.isFinite(n)) rawNumbers.add(n);
  }
  return { rupiahValues, rawNumbers, allEvidenceText };
}

/** Strips quoted spans ("..." / “...”) so original source quotes are not penalized for colons/wording. */
function stripInlineQuotes(text: string): string {
  return text.replace(/“[^”\n]*”|"[^"\n]*"/g, " ");
}

/** Removes <mark>...</mark> example spans completely when checking factual numbers. */
export function stripMarkSpans(text: string): string {
  return text.replace(/<mark>[\s\S]*?<\/mark>/gi, " contoh ");
}

export function hasBalancedMarkTags(text: string): boolean {
  // Reject any HTML tag other than <mark> or </mark>
  const tags = text.match(/<[^>]+>/g) ?? [];
  let depth = 0;
  for (const tag of tags) {
    if (/^<mark>$/i.test(tag)) {
      depth += 1;
      if (depth > 1) return false;
    } else if (/^<\/mark>$/i.test(tag)) {
      depth -= 1;
      if (depth < 0) return false;
    } else {
      return false;
    }
  }
  return depth === 0;
}

function checkYasirStyle(
  cardId: string,
  text: string,
  violations: CardViolation[],
  pbgCounter: { count: number },
): void {
  if (!text.trim()) return;
  const prose = stripInlineQuotes(text.replace(/<\/?mark>/gi, ""));

  if (prose.includes("—") || prose.includes("--")) {
    violations.push({
      cardId,
      code: "gaya-em-dash",
      message: `Tanda pisah panjang (—) atau hubung ganda (--) dilarang pada teks: "${text.slice(0, 90)}"`,
    });
  }

  // Colon forbidden mid-sentence (only allowed at very end introducing a list)
  const colonMid = /:[^\S\n]*\S/.test(prose.replace(/https?:\/\//gi, ""));
  if (colonMid) {
    violations.push({
      cardId,
      code: "gaya-titik-dua",
      message: `Titik dua (:) di tengah kalimat dilarang di luar kutipan sumber: "${text.slice(0, 90)}"`,
    });
  }

  if (BRIDGE_RE.test(prose)) {
    violations.push({
      cardId,
      code: "gaya-jembatan",
      message: `Kalimat jembatan mekanis antarbagian dilarang: "${text.slice(0, 90)}"`,
    });
  }

  for (const rule of STYLE_FORBIDDEN) {
    if (rule.re.test(prose)) {
      violations.push({
        cardId,
        code: "gaya-kamus-istilah",
        message: `Istilah terlarang (${rule.label}) ditemukan pada: "${text.slice(0, 90)}"`,
      });
    }
  }

  // "Profil Bisnis Google" allowed at most once across the whole report and only inside parentheses
  const pbgMatches = prose.match(/Profil Bisnis Google/gi) ?? [];
  for (let i = 0; i < pbgMatches.length; i++) {
    pbgCounter.count += 1;
    const inParens = /\(Profil Bisnis Google\)/i.test(prose);
    if (!inParens || pbgCounter.count > 1) {
      violations.push({
        cardId,
        code: "gaya-kamus-istilah",
        message:
          'Istilah "Profil Bisnis Google" hanya boleh muncul sekali dalam tanda kurung; gunakan "profil Google Maps klinik".',
      });
    }
  }
}

function checkRupiahInText(
  cardId: string,
  text: string,
  evidenceNums: { rupiahValues: Set<number> },
  violations: CardViolation[],
): void {
  const outsideMark = stripMarkSpans(text);
  for (const m of outsideMark.matchAll(RP_RE)) {
    const val = parseRupiahValue(m[1], m[2]);
    if (val === null || val < 1_000) continue;
    if (!evidenceNums.rupiahValues.has(val)) {
      violations.push({
        cardId,
        code: "angka-rupiah-tidak-bersumber",
        message: `Nominal ${m[0]} di luar <mark> tidak ditemukan pada bukti audit.`,
      });
    }
  }
}

function matchesEvidenceVerbatim(
  buktiId: string,
  quoteText: string,
  store: EvidenceStore,
  cekKasus: KasusCek,
): boolean {
  const item = store[buktiId];
  const rawRow = cekKasus.book.evidence[buktiId];
  const candidates = [item?.text ?? "", rawRow?.text ?? ""].filter(Boolean);
  const normQuote = rata(quoteText);
  if (!normQuote) return false;
  for (const src of candidates) {
    if (rata(src).includes(normQuote)) return true;
  }
  if (rawRow && rawRow.status === "terambil") {
    try {
      if (holdsPhrase(rawRow, quoteText)) return true;
    } catch {
      // Fall back to normalized substring result above
    }
  }
  return false;
}

function checkQuoteBlock(
  cardId: string,
  q: QuoteBlock,
  store: EvidenceStore,
  cekKasus: KasusCek,
  violations: CardViolation[],
): void {
  if (!q || typeof q.buktiId !== "string" || typeof q.kutipan !== "string" || !q.kutipan.trim()) {
    violations.push({
      cardId,
      code: "skema",
      message: "Objek kutipan wajib memuat buktiId dan teks kutipan non-kosong.",
    });
    return;
  }
  const item = store[q.buktiId];
  if (!item || item.status !== "terambil") {
    violations.push({
      cardId,
      code: "kutipan-id-tidak-valid",
      message: `ID bukti "${q.buktiId}" tidak ditemukan atau gagal terambil.`,
    });
    return;
  }
  if (!matchesEvidenceVerbatim(q.buktiId, q.kutipan, store, cekKasus)) {
    violations.push({
      cardId,
      code: "kutipan-tidak-harfiah",
      message: `Kutipan tidak cocok harfiah dengan bukti ${q.buktiId}: "${q.kutipan.slice(0, 90)}"`,
    });
  }
  if (q.sorot && !rata(q.kutipan).includes(rata(q.sorot))) {
    violations.push({
      cardId,
      code: "kutipan-sorot-tidak-cocok",
      message: `Sorotan "${q.sorot}" bukan bagian dari kutipan bukti ${q.buktiId}.`,
    });
  }
}

function checkBarChart(
  cardId: string,
  chart: BarChartBlock,
  evidenceNums: { rupiahValues: Set<number>; rawNumbers: Set<number> },
  violations: CardViolation[],
): void {
  if (!chart || !Array.isArray(chart.item) || chart.item.length < 2) {
    violations.push({
      cardId,
      code: "skema",
      message: "Grafik batang wajib memiliki minimal 2 item.",
    });
    return;
  }
  for (const it of chart.item) {
    if (typeof it.nilai !== "number" || !Number.isFinite(it.nilai) || it.nilai <= 0) {
      violations.push({
        cardId,
        code: "skema",
        message: `Nilai grafik batang untuk "${it.nama}" harus angka positif.`,
      });
      continue;
    }
    const ok =
      chart.satuan === "rp"
        ? evidenceNums.rupiahValues.has(Math.round(it.nilai))
        : evidenceNums.rawNumbers.has(Math.round(it.nilai));
    if (!ok) {
      violations.push({
        cardId,
        code: "angka-grafik-tidak-bersumber",
        message: `Nilai grafik batang ${it.nilai} (${it.nama}) tidak ditemukan pada bukti audit.`,
      });
    }
  }
}

function checkReadyCopyBox(
  cardId: string,
  box: ReadyCopyBox,
  evidenceNums: { rupiahValues: Set<number>; rawNumbers: Set<number>; allEvidenceText: string },
  violations: CardViolation[],
): void {
  if (!hasBalancedMarkTags(box.teks)) {
    violations.push({
      cardId,
      code: "mark-tidak-seimbang",
      message: `Tag <mark> pada kotak "${box.label}" tidak seimbang atau memuat tag HTML lain.`,
    });
    return;
  }
  const hasMark = /<mark>[\s\S]*?<\/mark>/i.test(box.teks);
  const outside = stripMarkSpans(box.teks);

  // In ready-to-use copy boxes, EVERY price (Rp...), percentage, or cycle duration outside <mark> must be flagged
  // so clinic owners never mistake an example tariff/promo for an audited fact.
  for (const m of outside.matchAll(RP_RE)) {
    violations.push({
      cardId,
      code: "angka-contoh-tanpa-mark",
      message: `Angka contoh "${m[0]}" pada kotak "${box.label}" wajib dibungkus <mark>...</mark>.`,
    });
  }

  const exampleQuantRe = /\b(?:\d+\s?%|\d+\s+(?:bulan|minggu|hari|tahun))\b/gi;
  for (const m of outside.matchAll(exampleQuantRe)) {
    violations.push({
      cardId,
      code: "angka-contoh-tanpa-mark",
      message: `Angka contoh "${m[0]}" pada kotak "${box.label}" wajib dibungkus <mark>...</mark>.`,
    });
  }

  // Years outside <mark> (e.g. "sejak tahun 2005") are rejected unless backed by evidence
  const normEv = rata(evidenceNums.allEvidenceText);
  for (const m of outside.matchAll(/\b(?:19|20)\d{2}\b/g)) {
    if (!normEv.includes(m[0])) {
      violations.push({
        cardId,
        code: "angka-contoh-tanpa-mark",
        message: `Tahun contoh "${m[0]}" pada kotak "${box.label}" tidak ada di bukti dan wajib dibungkus <mark>...</mark>.`,
      });
    }
  }

  if (box.punyaContohAngka && !hasMark) {
    violations.push({
      cardId,
      code: "angka-contoh-tanpa-mark",
      message: `Kotak "${box.label}" ditandai punyaContohAngka tetapi tidak memuat <mark>...</mark>.`,
    });
  }
}

function checkCardProseWithCekFakta(
  cardId: string,
  proseLines: readonly string[],
  cekKasus: KasusCek,
  violations: CardViolation[],
): HasilCek {
  // Map Yasir's "website" vocabulary to "situs" ONLY on the temporary copy passed to cekFakta,
  // because cekFakta's source detector recognizes "situs" for own-page attribution.
  const sanitized = proseLines
    .map((l) => stripMarkSpans(l).replace(/\bwebsite\b/gi, "situs").trim())
    .filter(Boolean)
    .join("\n\n");
  const hasil = cekFakta({ laporan: sanitized, kasus: cekKasus });
  const filteredTanda = hasil.tanda.filter((t) => {
    // Allow cross-source comparison sentences (e.g. comparing Google post/website hours vs Google Maps profile hours)
    // ONLY when cekFakta confirms the value actually exists in the audit evidence ("(ada di: ...)").
    if (
      t.jenis === "nilai-tidak-ada" &&
      t.alasan.includes("(ada di:") &&
      /\bprofil Google\b/i.test(t.kalimat) &&
      /\b(?:postingan|situs|Google membaca|Ringkasan AI|ChatGPT)\b/i.test(t.kalimat)
    ) {
      return false;
    }
    return true;
  });
  for (const t of filteredTanda) {
    violations.push({
      cardId,
      code: "cek-fakta",
      message: `[${t.jenis}] ${t.alasan} (${t.kalimat.slice(0, 90)})`,
    });
  }
  return { ...hasil, tanda: filteredTanda };
}

function validateFindingCard(input: {
  cardId: string;
  card: FindingCard;
  store: EvidenceStore;
  cekKasus: KasusCek;
  evidenceNums: { rupiahValues: Set<number>; rawNumbers: Set<number>; allEvidenceText: string };
  violations: CardViolation[];
  pbgCounter: { count: number };
  proseCollector: string[];
}): void {
  const { cardId, card, store, cekKasus, evidenceNums, violations, pbgCounter, proseCollector } =
    input;
  const validSet = new Set<string>(FINDING_BLOCK_KINDS);
  if (!card || !validSet.has(card.blok) || !card.labelKartu?.trim() || !card.judul?.trim()) {
    violations.push({
      cardId,
      code: "skema",
      message: `Kartu temuan ${cardId} tidak memiliki blok/labelKartu/judul yang valid.`,
    });
    return;
  }

  const addProse = (s?: string) => {
    if (!s?.trim()) return;
    checkYasirStyle(cardId, s, violations, pbgCounter);
    checkRupiahInText(cardId, s, evidenceNums, violations);
    proseCollector.push(s);
  };

  addProse(card.labelKartu);
  addProse(card.judul);
  addProse(card.kesimpulanBawah);

  if (card.blok === "kutipan_jejak") {
    checkQuoteBlock(cardId, card.kutipan, store, cekKasus, violations);
    addProse(card.kutipan?.labelSumber);
    addProse(card.kutipan?.catatan);
    addProse(card.pengantar);
    if (!Array.isArray(card.jejak) || !card.jejak.length) {
      violations.push({ cardId, code: "skema", message: "Blok kutipan_jejak wajib punya jejak." });
    } else {
      for (const step of card.jejak) {
        addProse(step.waktu);
        addProse(step.teks);
      }
    }
    if (card.bandingHarga) {
      addProse(card.bandingHarga.judul);
      checkBarChart(cardId, card.bandingHarga, evidenceNums, violations);
    }
  } else if (card.blok === "ubin_dan_batang") {
    if (card.catatanUbin) {
      addProse(card.catatanUbin.bernama);
      addProse(card.catatanUbin.chatgptUmum);
      addProse(card.catatanUbin.googleUmum);
      addProse(card.catatanUbin.konteksTabel);
    }
    addProse(card.grafik?.judul);
    checkBarChart(cardId, card.grafik, evidenceNums, violations);
    for (const p of card.paragraf ?? []) addProse(p);
  } else if (card.blok === "duel_data") {
    if (!card.kiri?.nilaiUtama || !card.kanan?.nilaiUtama) {
      violations.push({ cardId, code: "skema", message: "Blok duel_data wajib punya kiri dan kanan." });
    } else {
      addProse(card.kiri.label);
      addProse(card.kiri.keterangan);
      addProse(card.kanan.label);
      addProse(card.kanan.keterangan);
    }
    checkQuoteBlock(cardId, card.kutipan, store, cekKasus, violations);
    addProse(card.kutipan?.labelSumber);
    addProse(card.kutipan?.catatan);
    for (const p of card.paragraf ?? []) addProse(p);
  } else if (card.blok === "kutipan_dan_banding") {
    checkQuoteBlock(cardId, card.kutipanBesar, store, cekKasus, violations);
    addProse(card.kutipanBesar?.labelSumber);
    for (const u of card.ukuran ?? []) {
      addProse(u.judul);
      addProse(u.keterangan);
    }
    for (const row of card.tabelBanding?.baris ?? []) {
      addProse(row.teksWebsite);
      addProse(row.teksAi);
      if (row.buktiWebsiteId) {
        for (const qm of row.teksWebsite.matchAll(/“([^”\n]{10,})”|"([^"\n]{10,})"/g)) {
          const qt = qm[1] ?? qm[2] ?? "";
          checkQuoteBlock(
            cardId,
            { buktiId: row.buktiWebsiteId, labelSumber: row.klinik, kutipan: qt },
            store,
            cekKasus,
            violations,
          );
        }
      }
      if (row.buktiAiId) {
        for (const qm of row.teksAi.matchAll(/“([^”\n]{10,})”|"([^"\n]{10,})"/g)) {
          const qt = qm[1] ?? qm[2] ?? "";
          checkQuoteBlock(
            cardId,
            { buktiId: row.buktiAiId, labelSumber: row.klinik, kutipan: qt },
            store,
            cekKasus,
            violations,
          );
        }
      }
    }
    for (const p of card.paragraf ?? []) addProse(p);
    if (card.modalKuat) {
      addProse(card.modalKuat.label);
      addProse(card.modalKuat.teks);
    }
  } else if (card.blok === "kutipan_dan_narasi") {
    checkQuoteBlock(cardId, card.kutipan, store, cekKasus, violations);
    addProse(card.kutipan?.labelSumber);
    addProse(card.kutipan?.catatan);
    for (const p of card.paragraf ?? []) addProse(p);
    for (const pt of card.poin ?? []) addProse(pt);
  } else if (card.blok === "banding_batang") {
    addProse(card.grafik?.judul);
    checkBarChart(cardId, card.grafik, evidenceNums, violations);
    for (const p of card.paragraf ?? []) addProse(p);
    if (card.modalKuat) {
      addProse(card.modalKuat.label);
      addProse(card.modalKuat.teks);
    }
  }
}

export function validateCardReport(input: {
  report: CardReportJson;
  pack: CasePack;
  store: EvidenceStore;
  cekKasus: KasusCek;
}): ValidationResult {
  const { report, pack, store, cekKasus } = input;
  const violations: CardViolation[] = [];
  const evidenceNums = collectEvidenceNumbers(pack, store, cekKasus);
  const pbgCounter = { count: 0 };
  const perCardProse = new Map<string, string[]>();

  const pushProse = (cardId: string, text?: string) => {
    if (!text?.trim()) return;
    checkYasirStyle(cardId, text, violations, pbgCounter);
    checkRupiahInText(cardId, text, evidenceNums, violations);
    const list = perCardProse.get(cardId) ?? [];
    list.push(text);
    perCardProse.set(cardId, list);
  };

  // 1. Sampul
  if (!report.sampul?.judul?.trim() || !report.sampul?.ringkasan?.trim()) {
    violations.push({ cardId: "sampul", code: "skema", message: "Sampul wajib memuat judul dan ringkasan." });
  } else {
    pushProse("sampul", report.sampul.judul);
    pushProse("sampul", report.sampul.ringkasan);
    if (report.sampul.keputusan) {
      pushProse("sampul", report.sampul.keputusan.jawaban);
      pushProse("sampul", report.sampul.keputusan.alasan);
    }
  }

  // 2. Temuan
  if (!Array.isArray(report.temuan) || report.temuan.length === 0) {
    violations.push({ cardId: "temuan:0", code: "skema", message: "Laporan wajib memiliki minimal 1 kartu temuan." });
  } else {
    report.temuan.forEach((card, idx) => {
      const cardId = `temuan:${idx}`;
      const proseCollector: string[] = [];
      validateFindingCard({
        cardId,
        card,
        store,
        cekKasus,
        evidenceNums,
        violations,
        pbgCounter,
        proseCollector,
      });
      perCardProse.set(cardId, proseCollector);
    });
  }

  // 3. Akurasi
  if (!report.akurasi?.judul?.trim() || !Array.isArray(report.akurasi.baris) || !report.akurasi.baris.length) {
    violations.push({ cardId: "akurasi", code: "skema", message: "Kartu akurasi wajib punya judul dan minimal 1 baris." });
  } else {
    pushProse("akurasi", report.akurasi.judul);
    for (const row of report.akurasi.baris) {
      pushProse("akurasi", row.infoAi);
      pushProse("akurasi", row.faktaKlinik);
      pushProse("akurasi", row.labelStatus);
    }
  }

  // 4. Prioritas
  if (!report.prioritas?.judul?.trim() || !Array.isArray(report.prioritas.langkah) || report.prioritas.langkah.length !== 3) {
    violations.push({ cardId: "prioritas", code: "skema", message: "Kartu prioritas wajib memuat tepat 3 langkah." });
  } else {
    pushProse("prioritas", report.prioritas.judul);
    for (const step of report.prioritas.langkah) {
      pushProse("prioritas", step.judul);
      for (const tg of step.tag ?? []) pushProse("prioritas", tg);
      for (const p of step.paragraf ?? []) pushProse("prioritas", p);
      if (step.kutipanPesaing) {
        checkQuoteBlock("prioritas", step.kutipanPesaing, store, cekKasus, violations);
        pushProse("prioritas", step.kutipanPesaing.labelSumber);
      }
      for (const p of step.paragrafSetelahKutipan ?? []) pushProse("prioritas", p);
      if (step.kotakSiapPakai) {
        pushProse("prioritas", step.kotakSiapPakai.label);
        checkYasirStyle("prioritas", step.kotakSiapPakai.teks, violations, pbgCounter);
        checkReadyCopyBox("prioritas", step.kotakSiapPakai, evidenceNums, violations);
      }
      for (const p of step.paragrafPenutup ?? []) pushProse("prioritas", p);
    }
  }

  // 5. Ditunda
  if (!report.ditunda?.judul?.trim() || !Array.isArray(report.ditunda.butir) || !report.ditunda.butir.length) {
    violations.push({ cardId: "ditunda", code: "skema", message: "Kartu ditunda wajib punya judul dan minimal 1 butir." });
  } else {
    pushProse("ditunda", report.ditunda.judul);
    for (const b of report.ditunda.butir) {
      pushProse("ditunda", b.judul);
      pushProse("ditunda", b.penjelasan);
    }
  }

  // 6. Cek Ulang
  const validCodes = new Set(pack.questions.map((q) => q.code));
  if (
    !report.cekUlang?.judul?.trim() ||
    !Array.isArray(report.cekUlang.baris) ||
    !report.cekUlang.baris.length
  ) {
    violations.push({ cardId: "cekUlang", code: "skema", message: "Kartu cekUlang wajib punya judul dan baris pertanyaan." });
  } else {
    pushProse("cekUlang", report.cekUlang.judul);
    for (const step of report.cekUlang.linimasa ?? []) {
      checkYasirStyle("cekUlang", step.waktu, violations, pbgCounter);
      checkYasirStyle("cekUlang", step.teks, violations, pbgCounter);
      checkRupiahInText("cekUlang", step.teks, evidenceNums, violations);
    }
    for (const row of report.cekUlang.baris) {
      if (!validCodes.has(row.kodePertanyaan)) {
        violations.push({
          cardId: "cekUlang",
          code: "kode-pertanyaan-tidak-valid",
          message: `kodePertanyaan "${row.kodePertanyaan}" tidak ada pada daftar pertanyaan audit.`,
        });
      }
      pushProse("cekUlang", row.jawabanSaatIni);
      checkYasirStyle("cekUlang", row.tandaBerhasil, violations, pbgCounter);
      checkRupiahInText("cekUlang", row.tandaBerhasil, evidenceNums, violations);
    }
  }

  // 7. Run cekFakta per card on all non-example narrative prose
  const combinedHasil: HasilCek = {
    tanda: [],
    takTercek: [],
    ketiadaanTakTercek: [],
    ringkas: {
      kalimat: 0,
      hitungan: 0,
      hitunganLewatCatatan: 0,
      hitunganCocok: 0,
      kutipan: 0,
      kutipanCocok: 0,
      nilai: 0,
      nilaiCocok: 0,
      ketiadaan: 0,
      alamat: 0,
      alamatCocok: 0,
    },
  };

  for (const [cardId, lines] of perCardProse) {
    if (!lines.length) continue;
    const h = checkCardProseWithCekFakta(cardId, lines, cekKasus, violations);
    combinedHasil.tanda.push(...h.tanda);
    combinedHasil.takTercek.push(...h.takTercek);
    combinedHasil.ketiadaanTakTercek.push(...h.ketiadaanTakTercek);
    combinedHasil.ringkas.kalimat += h.ringkas.kalimat;
    combinedHasil.ringkas.hitungan += h.ringkas.hitungan;
    combinedHasil.ringkas.hitunganLewatCatatan += h.ringkas.hitunganLewatCatatan;
    combinedHasil.ringkas.hitunganCocok += h.ringkas.hitunganCocok;
    combinedHasil.ringkas.kutipan += h.ringkas.kutipan;
    combinedHasil.ringkas.kutipanCocok += h.ringkas.kutipanCocok;
    combinedHasil.ringkas.nilai += h.ringkas.nilai;
    combinedHasil.ringkas.nilaiCocok += h.ringkas.nilaiCocok;
    combinedHasil.ringkas.ketiadaan += h.ringkas.ketiadaan;
    combinedHasil.ringkas.alamat += h.ringkas.alamat;
    combinedHasil.ringkas.alamatCocok += h.ringkas.alamatCocok;
  }

  const failedCardIds = [...new Set(violations.map((v) => v.cardId))];
  return {
    ok: violations.length === 0,
    violations,
    failedCardIds,
    hasilCek: combinedHasil,
  };
}

/** Merges a single repair patch (keyed by cardId) back into a copy of the report. */
export function applyRepairPatch(
  report: CardReportJson,
  patch: Record<string, unknown>,
): CardReportJson {
  const next: CardReportJson = JSON.parse(JSON.stringify(report)) as CardReportJson;
  for (const [key, val] of Object.entries(patch)) {
    if (!val || typeof val !== "object") continue;
    if (key === "sampul") next.sampul = val as CardReportJson["sampul"];
    else if (key === "akurasi") next.akurasi = val as CardReportJson["akurasi"];
    else if (key === "prioritas") next.prioritas = val as CardReportJson["prioritas"];
    else if (key === "ditunda") next.ditunda = val as CardReportJson["ditunda"];
    else if (key === "cekUlang") next.cekUlang = val as CardReportJson["cekUlang"];
    else if (key.startsWith("temuan:")) {
      const idx = Number(key.slice("temuan:".length));
      if (Number.isInteger(idx) && idx >= 0 && idx < next.temuan.length) {
        next.temuan[idx] = val as FindingCard;
      }
    }
  }
  return next;
}
