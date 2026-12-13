/**
 * The gold recipe ("emas"), PR 6a-2 of its port to the engine: the report
 * assembled by code from the edited draft (`rakitLaporan`), in the
 * founder's shape of 8 and 10 December 2026 ("kotak-depan" of
 * `fakta-rakit.ts`): the code tables, the AI Overview mock-up, the line
 * "Audit <tanggal>", the box "Cara kerja audit ini" before section 1, the
 * footnotes at the end of the body, and the one appendix.
 *
 * The appendix is its own text (`lampiran.ts`): the founder decided it is
 * a separate file. `laporanUtuh` joins the two as the runner wrote
 * `laporan.md`.
 *
 * Taken whole from the local runner (`scripts/clinic-replay/resep-emas.ts`
 * at 31c9d99, step 6). The function bodies are the runner's, byte for
 * byte, but for the case type's name, the split of the appendix, the
 * notes of the draft's own footnotes put first (as `jalan` does), and one
 * guard: the box's counting sentences are written for the counting rule
 * of 7 December (`ATURAN_HITUNG_KOTAK`), so a fact book counted under
 * another rule is refused (review 116, 285-N1).
 *
 * Both refusals, that rule and an assembly with no appendix of code's,
 * are named errors (`AturanHitungError`, `TanpaLampiranError`), and the
 * call sequence checks both before its first call (`pastikanBisaDirakit`;
 * review 122, 288-N2), never after every paid one. The case the engine's
 * assembly takes is built in one place (`kasusRakit`) for both.
 */
import { countingRuleOf, type FactBook } from "../fact-book";
import {
  KEPALA_TABEL,
  LAMPIRAN_PENULIS,
  kakiSesudahRakit,
  overviewOf,
  pisahCatatanKaki,
  rakit,
  type KasusRakit,
} from "../fakta-rakit";
import {
  OVERVIEW_MARKER,
  placeOverview,
  type OverviewMock,
} from "../recipe-report";
import { indonesianDate } from "../report-steps";
import type { KasusEmas } from "./kasus";
import { pisahLampiran, type IsiDanLampiran } from "./lampiran";
import { jamSenin, pilihRingkasan } from "./lembar";
import { rapikanPenanda } from "./pasangan";
import { catatanTigaHal, tutupTigaHal } from "./tiga-hal";

/** A table the writer wrote where code owns the table: one whose head
 * has a ChatGPT column and whose rows hold a question, brand counts, or
 * site counts. The recheck table and the profile table are the report's
 * own and are never one. Code's tables (their exact heads) are not. */
export function tabelPenulis(
  teks: string,
  kasus: KasusEmas,
): Array<{ dari: number; sampai: number; nama: string }> {
  const lines = teks.split("\n");
  const out: Array<{ dari: number; sampai: number; nama: string }> = [];
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].trimStart().startsWith("|")) continue;
    let j = i;
    while (j + 1 < lines.length && lines[j + 1].trimStart().startsWith("|"))
      j += 1;
    const head = lines[i].replace(/<br\s*\/?>/gi, " ");
    const rows = lines.slice(i + 1, j + 1).join("\n");
    const code = Object.values(KEPALA).some((k) => head.trim() === k);
    const hitung = /\d+ dari \d+|tidak muncul/.test(rows);
    let nama = "";
    if (!code && /rating/i.test(head) && /ulasan/i.test(head)) nama = "profil";
    else if (!code && /ChatGPT/i.test(head) && hitung) {
      if (kasus.questions.some((q) => rows.includes(q.text)))
        nama = "pertanyaan";
      else if (/^\s*\|\s*(?:\*\*)?(?:situs|domain)/i.test(head)) nama = "situs";
      else if (/^\s*\|\s*(?:\*\*)?(?:merek|klinik|nama)/i.test(head))
        nama = "merek";
    }
    if (nama) out.push({ dari: i, sampai: j, nama });
    i = j;
  }
  return out;
}

/** The text without the tables code owns: code's table is the one the
 * report shows. */
function buangTabelPenulis(
  teks: string,
  kasus: KasusEmas,
): { teks: string; catatan: string[] } {
  const found = tabelPenulis(teks, kasus);
  if (!found.length) return { teks, catatan: [] };
  const lines = teks.split("\n");
  for (const t of [...found].reverse())
    lines.splice(t.dari, t.sampai - t.dari + 1);
  return {
    teks: lines.join("\n").replace(/\n{3,}/g, "\n\n"),
    catatan: found.map(
      (t) =>
        `tabel ${t.nama} buatan penulis (${t.sampai - t.dari + 1} baris) dibuang: tabel kode yang dipakai`,
    ),
  };
}

/** The heads of code's tables in this recipe's report (shape
 * "kotak-depan"), and of the profile table, which is the recipe's own. */
export const KEPALA = {
  ...KEPALA_TABEL["kotak-depan"],
  profil: "| Klinik | Rating | Jumlah ulasan | Jam buka Senin |",
} as const;
export type NamaTabel = keyof typeof KEPALA;
const NAMA_TABEL = Object.keys(KEPALA) as NamaTabel[];

/** Where a table goes when the writer dropped its marker: the question
 * table closes section 2, the brand and site tables close section 4. */
const SISIP = { pertanyaan: 3, merek: 5, situs: 5, profil: 5 } as const;

/** The Google profiles that were asked for, as the report's table. */
export function tabelProfil(k: KasusEmas): string {
  return [
    KEPALA.profil,
    "|---|---|---|---|",
    ...k.profiles.map((p) => {
      if (!p.profile) return `| ${p.name} | gagal diambil | - | - |`;
      const r = p.profile.rating as
        { value?: number; votes_count?: number } | undefined;
      return `| ${p.name} | ${r?.value !== undefined ? String(r.value).replace(".", ",") : "-"} | ${r?.votes_count ?? "-"} | ${jamSenin(p.profile) ?? "-"} |`;
    }),
  ].join("\n");
}

/**
 * The counting rule the box "Cara kerja audit ini" is written for: the
 * rule of 7 December 2026 (`COUNTING_RULE` 2 in fact-book.ts), under which
 * a name in link text inside an answer sentence counts. The box's
 * counting sentences are the founder's words (`kotakCaraKerja`); they are
 * left as he wrote them until he approves new ones (review 116, 285-N1).
 * On 11 December 2026 he approved new words for the label sentence:
 * "sesudah kalimat selesai" in place of "di akhir kalimat", since a link
 * at the end of a sentence counts under this rule.
 * A book counted under rule 1 never sits next to them.
 */
export const ATURAN_HITUNG_KOTAK = 2;

/** A fact book counted under a rule the box is not written for: no
 * report is assembled next to it. */
export class AturanHitungError extends Error {
  constructor(readonly aturan: number) {
    super(
      `Buku fakta dihitung dengan aturan hitung ${aturan}, bukan ${ATURAN_HITUNG_KOTAK}: kalimat cara menghitung di kotak "Cara kerja audit ini" tidak berlaku untuknya. Laporan tidak dirakit.`,
    );
    this.name = "AturanHitungError";
  }
}

/** A fact book the box may stand next to, or a refusal. Every gold recipe
 * case counts its own book (`kasusDariBaris`, `factBookFor`), so this
 * holds by construction; a stored or older book would not. */
export function pastikanAturanHitung(book: Pick<FactBook, "countingRule">) {
  const aturan = countingRuleOf(book);
  if (aturan !== ATURAN_HITUNG_KOTAK) throw new AturanHitungError(aturan);
}

/** The assembly of "kotak-depan" did not end with code's appendix: a
 * change in `fakta-rakit.ts`, never a report to pass on. */
export class TanpaLampiranError extends Error {
  constructor() {
    super(
      "Rakitan kotak-depan tidak berakhir dengan lampiran kode: laporan tidak dirakit.",
    );
    this.name = "TanpaLampiranError";
  }
}

/** The case as the engine's assembly (`fakta-rakit.ts`) takes it, in the
 * shape "kotak-depan". */
function kasusRakit(kasus: KasusEmas): KasusRakit {
  return {
    clinic: kasus.intake.name,
    area: kasus.intake.area.name,
    questions: kasus.questions,
    jawaban: { chatgpt: kasus.chatgpt, google: kasus.google },
    nameForms: kasus.nameForms,
    askedOn: indonesianDate(kasus.askedAt),
    bentuk: "kotak-depan",
    layanan: kasus.intake.answers?.services ?? [],
    hariTanya: kasus.hariTanya,
  };
}

/**
 * What `rakitLaporan` refuses that no answer can change, checked before
 * any call is made: the fact book's counting rule, and an assembly of
 * this case that ends with code's appendix. The appendix is code's alone
 * (every question and answer per round, after the rule), whatever the
 * draft, so an empty draft shows it; one assembly costs some 20 ms.
 */
export function pastikanBisaDirakit(kasus: KasusEmas): void {
  pastikanAturanHitung(kasus.book);
  if (
    !pisahLampiran(rakit("", kasus.book, kasusRakit(kasus)).markdown).lampiran
  )
    throw new TanpaLampiranError();
}

/**
 * The AI Overview mock-up as the assembled body holds it: a quoted block,
 * so the Markdown shows it; straight quotes, as the box and the writing
 * rules have them (review 111 K10). The report page of PR 7a shows the
 * mock-up itself in its place (`emas/versi.ts` finds this very block in
 * the saved body).
 */
export function kutipanGambar(overview: OverviewMock): string {
  return [
    `> **Ringkasan AI Google** untuk pencarian "${overview.query}"`,
    ">",
    ...overview.paragraphs.flatMap((p) => [
      ...p.split("\n").map((l) => `> ${l}`),
      ">",
    ]),
  ]
    .join("\n")
    .replace(/\n>$/, "");
}

/**
 * The mock-up object of the saved pick (`e-laporan`'s `gambar.id`), read
 * from the case as the assembly read it (`rakit`, `overviewOf`): the same
 * answer, the same paragraphs, the same name forms. Null when the pick is
 * no AI Overview that showed.
 */
export function gambarTiruan(
  kasus: KasusEmas,
  id: string | null,
): OverviewMock | null {
  return id ? overviewOf(id, kasus.book, kasusRakit(kasus)) : null;
}

/** The assembled report: its body and its appendix as two texts, and
 * what code did to put it together. */
export type LaporanEmas = IsiDanLampiran & {
  title: string;
  catatanRakit: string[];
  /** Code added the closing line of section 1 (`tutupTigaHal`). */
  tutupDitambah: boolean;
  /** The length of the writer's own box text the assembly took out
   * (`belumSiap` holds one longer than code's box). */
  kotakDibuang: number;
  /** The section of each box heading the writer left inside one; the
   * assembly took out the heading only (`belumSiap` holds them). */
  kotakDiBagian: string[];
};

/** The assembly (`fakta-rakit.ts`, shape "kotak-depan"): code tables, the
 * AI Overview mock-up, the line "Audit <tanggal>", the box "Cara kerja
 * audit ini" before section 1, the footnotes at the end of the body, and
 * the one appendix. A table whose marker the writer dropped is put in by
 * section, whatever table the writer wrote itself. */
export function rakitLaporan(
  kasus: KasusEmas,
  finalText: string,
  /** The mock-up's answer (`pilihanGambar`); default code's pick. */
  gambarId: string | null = pilihRingkasan(kasus),
  /** What code did to the writer's footnotes when it joined the parts
   * into the draft (`susunNaskah`): these notes come first, as the runner
   * puts them. */
  catatanNaskah: string[] = [],
): LaporanEmas {
  pastikanAturanHitung(kasus.book);
  const kr = kasusRakit(kasus);
  const catatan: string[] = [];
  // Footnotes are taken out whole before anything is cut, and go back at
  // the end before the engine's assembly, which ends the body with them.
  const kaki = pisahCatatanKaki(finalText);
  catatan.push(...kaki.catatan);
  // The writer may not write an appendix, nor the gold example's section
  // 8 ("Cara kerja dan batasnya"): anything from one on is code's. A box
  // "Cara kerja audit ini" the writer wrote elsewhere is taken out by the
  // assembly, which puts code's in.
  // An appendix heading in any of its forms (`LAMPIRAN_PENULIS`).
  const delapan = /^#{1,4}[ \t]*8\.[ \t]/m;
  const lampiranPenulis = LAMPIRAN_PENULIS.exec(kaki.teks);
  if (delapan.test(kaki.teks))
    catatan.push(
      'penulis menulis bagian 8: dibuang, kotak "Cara kerja audit ini" dan lampiran dari kode yang dipakai',
    );
  if (lampiranPenulis)
    catatan.push(
      `penulis menulis lampiran sendiri ("${lampiranPenulis[0].trim()}"): dibuang, lampiran dari kode yang dipakai`,
    );
  const ekor = [kaki.teks.search(delapan), lampiranPenulis?.index ?? -1]
    .filter((i) => i >= 0)
    .sort((a, b) => a - b)[0];
  const bersih = buangTabelPenulis(
    (ekor === undefined ? kaki.teks : kaki.teks.slice(0, ekor)).trimEnd(),
    kasus,
  );
  catatan.push(...bersih.catatan);
  // A footnote whose only mark was cut with the tail or a table goes too.
  const sisaKaki = kakiSesudahRakit(bersih.teks, kaki.definisi, kaki.dirujuk);
  catatan.push(...sisaKaki.catatan);
  let teks = sisaKaki.teks;
  teks = rapikanPenanda(teks);
  for (const nama of NAMA_TABEL) {
    const marker = `[[tabel:${nama}]]`;
    const n = teks.split(marker).length - 1;
    if (n === 1) continue;
    if (n > 1) {
      // Only the first stays.
      const at = teks.indexOf(marker) + marker.length;
      teks = teks.slice(0, at) + teks.slice(at).split(marker).join("");
      catatan.push(
        `penanda tabel ${nama} tertulis ${n} kali: hanya yang pertama dipakai`,
      );
      continue;
    }
    const at = teks.search(new RegExp(`^##\\s+${SISIP[nama]}\\.`, "m"));
    teks =
      at >= 0
        ? `${teks.slice(0, at)}${marker}\n\n${teks.slice(at)}`
        : `${teks}\n\n${marker}`;
    catatan.push(
      `penanda tabel ${nama} tidak disalin penulis: kode memasang tabelnya ${at >= 0 ? `sebelum bagian ${SISIP[nama]}` : "di akhir naskah"}`,
    );
  }
  // The profile table is this recipe's own: put in here, before the
  // engine's assembly (which knows the other three).
  teks = teks.replace("[[tabel:profil]]", tabelProfil(kasus));
  // Section 1 closes with the three jobs of section 6, in order; when
  // the writer did not name all three there, code copies their titles.
  const tutup = tutupTigaHal(teks);
  teks = tutup.teks;
  if (tutup.ditambah)
    catatan.push(
      "bagian 1 tidak menyebut ketiga hal: kode menambah satu baris penutup yang menyalin judul Hal 1, 2, dan 3 dari bagian 6, sesuai prioritasnya",
    );
  catatan.push(
    ...catatanTigaHal(teks).map((c) => `catatan untuk pembaca: ${c}`),
  );
  // The mock-up shows the chosen answer, after the paragraph that
  // explains the AI Overview, as the engine places it.
  const id = gambarId;
  let body = placeOverview(teks);
  if (!body.includes(OVERVIEW_MARKER))
    catatan.push(
      "paragraf penjelasan Ringkasan AI Google tidak ditemukan: gambar tiruan tidak dipasang",
    );
  body = body.replace(
    OVERVIEW_MARKER,
    id ? `[[ringkasan-ai-google:${id}]]` : "",
  );
  if (sisaKaki.definisi.length)
    body = `${body.trimEnd()}\n\n${sisaKaki.definisi.join("\n")}`;
  const r = rakit(body, kasus.book, kr);
  // The mock-up as a quoted block, so the Markdown and the page show it
  // (`kutipanGambar`).
  const mock = r.overview ? kutipanGambar(r.overview) : "";
  // The appendix as its own text (the founder, 10 and 11 December 2026).
  // "kotak-depan" always ends with it; a joined text without it would be
  // a change in `fakta-rakit.ts`, never a report to pass on.
  const { isi, lampiran } = pisahLampiran(
    r.markdown.replace(OVERVIEW_MARKER, mock),
  );
  if (!lampiran) throw new TanpaLampiranError();
  return {
    title: r.title,
    isi,
    lampiran,
    tutupDitambah: tutup.ditambah,
    kotakDibuang: r.kotakDibuang,
    kotakDiBagian: r.kotakDiBagian,
    catatanRakit: [
      ...catatanNaskah,
      ...new Set([
        ...catatan,
        ...r.catatan,
        ...r.problems.map((p) =>
          p.kind === "section"
            ? `bagian wajib tidak ada: ${p.name}`
            : JSON.stringify(p),
        ),
      ]),
    ],
  };
}
