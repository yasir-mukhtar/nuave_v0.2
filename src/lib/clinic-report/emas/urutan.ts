/**
 * The gold recipe ("emas"), PR 6a-2 of its port to the engine: the whole
 * run as one pure sequence of calls and code steps, fed with the answers
 * (review 121, 287-N2). It is the local runner's `jalan`
 * (`scripts/clinic-replay/resep-emas.ts` at 31c9d99) without the calls
 * themselves, the spend book, the brake or the files:
 *
 * 1. the investigator's plan, then the sheet's parts (the findings three
 *    at a time, the comparison, the jobs, the recheck, the summary last),
 *    each answer trimmed, the asked full texts with the parts that take
 *    them;
 * 2. the sheet assembled by code (`susunLembar`), its counts checked, and
 *    ONE correction call only when a count is flagged (always in the
 *    rehearsal), with the parts joined by a blank line;
 * 3. the writer's five parts, each told the parts before it (trimmed, the
 *    ones with nothing more to write left out, joined by a blank line);
 * 4. the draft (`susunNaskah`), the editor on each half (`paruhSunting`),
 *    its pairs applied in turn;
 * 5. the assembly (`rakitLaporan`), READY (`belumSiap`, `statusLaporan`)
 *    and the fact checker's flags (`cekLaporan`), which never hold.
 *
 * `jawab` gives each call's answer: its text when it finished, null when
 * it failed for good (after its one technical retry), undefined when it
 * has not been made yet. The sequence stops at the first call with no
 * answer (`menunggu`: the next call to make) or at a failure that ends the
 * run (`berhenti`); a failed correction or editor call does not end it.
 * The engine (PR 6b) makes one call per cron step and feeds the saved
 * answers back in; the rehearsal (`kering`) feeds the stand-ins.
 */
import type { HasilCek, Tanda } from "../cek-fakta";
import { FAKTA_CALL_MS } from "../call-table";
import { bahanPenyelidik } from "./bahan";
import { harapKeluar, jatahKeluar, UKUR, type Jenis } from "./biaya";
import { cekLaporan } from "./cek";
import type { KasusEmas } from "./kasus";
import {
  koreksiLembar,
  lembarUntukPenulis,
  pilihanGambar,
  susunLembar,
  tandaLembar,
  type Gambar,
  type KoreksiLembar,
} from "./lembar";
import {
  jawabanPasanganSah,
  paruhSunting,
  susunNaskah,
  terapkanSuntingan,
  tulisanPenulis,
  type HasilSuntingan,
} from "./naskah";
import {
  CARA_PERAN,
  MODEL_PERAN,
  type Panggilan,
  type UPAYA_PENULIS,
} from "./panggilan";
import {
  BAGIAN_NASKAH,
  bagianLembar,
  MAKS_TEMUAN,
  panggilanPenulis,
  panggilanPenyelidik,
  panggilanPenyunting,
  PROMPT_RENCANA,
  promptKoreksi,
  promptLembar,
  rencanaSah,
  teksDiminta,
  temuanDiRencana,
  type IsiPanggilan,
} from "./prompt";
import { rakitLaporan, type LaporanEmas } from "./rakit";
import { belumSiap, statusLaporan, type StatusLaporan } from "./siap";

/** The rehearsal's stand-in answer, of the expected size (never a
 * report). */
export const pengganti = (label: string, chars: number) =>
  `(${label}: pengganti mode kering, kira-kira ${chars} karakter) `.padEnd(
    chars,
    "·",
  );

/** One call of the sequence, with what the engine needs to make it. */
export type LangkahPanggilan = {
  /** The call's step, role and texts. */
  panggilan: IsiPanggilan;
  /** Its kind, for the output allowance (`jatahKeluar`). */
  jenis: Jenis;
  /** Expected output tokens (never cut down to the allowance). */
  harap: number;
  /** The rehearsal's answer. */
  pengganti: string;
  /** A finished answer that cannot be used is a technical failure of the
   * call (tried once more, as any): a plan without its request line,
   * pairs that cannot be read. */
  sah?: (text: string) => boolean;
  /** Only called when something earlier asks for it (the correction). */
  bersyarat?: true;
};

/** What a call is sent with besides its texts (review 121, 287-N3): the
 * model and how its role is called, the output allowance, the time limit,
 * and whether the cached material is still warm. */
export type SetelanPanggilan = {
  model: string;
  klien: "analyst" | "chat";
  stream?: true;
  effort?: typeof UPAYA_PENULIS;
  maxTokens: number;
  timeoutMs: number;
  cacheWarm: boolean;
};

/**
 * A call ready to send, as the runner sizes it: the engine's time limit
 * (240 seconds) and the allowance that fits it after the input is read.
 * `cacheWarm`: an earlier call of this order wrote the material to the
 * cache less than 50 minutes ago (only a call with cached material reads
 * it).
 */
export function setelanPanggilan(
  l: Pick<LangkahPanggilan, "panggilan" | "jenis">,
  cacheWarm: boolean,
): Panggilan & SetelanPanggilan {
  const p = l.panggilan;
  const sized = { ...p, cacheWarm: !!p.cached && cacheWarm };
  return {
    ...sized,
    model: MODEL_PERAN[p.peran],
    ...CARA_PERAN[p.peran],
    timeoutMs: FAKTA_CALL_MS,
    maxTokens: jatahKeluar(l.jenis, sized),
  };
}

/** Where the run is, and what each stage gave so far. */
export type HasilUrutan = {
  /** Every call reached, in order: the ones answered, then the one due. */
  panggilan: LangkahPanggilan[];
  /** The next call to make; null when none is due. */
  menunggu: LangkahPanggilan | null;
  /** The step whose failure ended the run; null when it did not end so. */
  berhenti: string | null;
  /** What the run says on the side (a plan longer than the run writes). */
  peringatan: string[];
  rencana: string | null;
  gambar: Gambar | null;
  /** The sheet as code assembled it, before the correction. */
  lembarAwal: string | null;
  /** The code checker's count flags on that sheet. */
  tandaLembar: Tanda[] | null;
  /** Null: no correction call (no flag), or not reached. */
  koreksi: KoreksiLembar | null;
  lembar: string | null;
  /** The sheet as the writer reads it. */
  lembarPenulis: string | null;
  draf: string | null;
  /** What code did to the writer's footnotes when it joined the parts. */
  catatanNaskah: string[];
  /** The halves of the draft the editor is given. */
  paruh: string[] | null;
  suntingan: HasilSuntingan | null;
  laporan: LaporanEmas | null;
  /** What READY found missing. */
  kurang: string[] | null;
  status: StatusLaporan | null;
  alasan: string[];
  /** The fact checker's flags: never applied, never a hold. */
  cek: HasilCek | null;
};

/** The whole run, as far as the answers given take it. */
export function urutanEmas(input: {
  kasus: KasusEmas;
  jawab: (l: LangkahPanggilan) => string | null | undefined;
  /** The rehearsal: the full texts the plan asks for are a stand-in when
   * it asks for none, the correction is always called, a draft with no
   * section 4 heading is cut in the middle for the editor, and the run
   * ends before the assembly (a rehearsal is never a report). */
  kering?: boolean;
}): HasilUrutan {
  const { kasus } = input;
  const kering = !!input.kering;
  const bahan = bahanPenyelidik(kasus);
  const h: HasilUrutan = {
    panggilan: [],
    menunggu: null,
    berhenti: null,
    peringatan: [],
    rencana: null,
    gambar: null,
    lembarAwal: null,
    tandaLembar: null,
    koreksi: null,
    lembar: null,
    lembarPenulis: null,
    draf: null,
    catatanNaskah: [],
    paruh: null,
    suntingan: null,
    laporan: null,
    kurang: null,
    status: null,
    alasan: [],
    cek: null,
  };
  /** The answer of one call, or why the sequence stops before it: "due"
   * (no answer yet) or "failed" (null). */
  const tanya = (
    l: LangkahPanggilan,
  ): { text: string } | { stop: "menunggu" | "gagal" } => {
    h.panggilan.push(l);
    const text = input.jawab(l);
    if (text === undefined) {
      h.menunggu = l;
      return { stop: "menunggu" };
    }
    if (text === null) return { stop: "gagal" };
    return { text };
  };
  const penyelidik = (langkah: string, user: string) =>
    panggilanPenyelidik(langkah, bahan.cached, user);
  const henti = (langkah: string, stop: "menunggu" | "gagal") => {
    if (stop === "gagal") h.berhenti = langkah;
    return h;
  };

  // 1. The investigator: the plan, then only what needs judgment.
  const rencana = tanya({
    panggilan: penyelidik("rencana", PROMPT_RENCANA),
    jenis: "rencana",
    harap: harapKeluar("penyelidik", 2_600),
    // The rehearsal sizes the run for the most findings a plan may hold.
    pengganti: `${pengganti("rencana", 2_300)}\nKerangka temuan: ${Array.from({ length: MAKS_TEMUAN }, (_, i) => `Temuan ${i + 1}`).join(", ")}\nMINTA: (pengganti)`,
    sah: rencanaSah,
  });
  if ("stop" in rencana) return henti("rencana", rencana.stop);
  const plan = rencana.text;
  h.rencana = plan;
  if (temuanDiRencana(plan) > MAKS_TEMUAN)
    h.peringatan.push(
      `rencana memuat ${temuanDiRencana(plan)} temuan; yang ditulis hanya Temuan 1 sampai Temuan ${MAKS_TEMUAN}`,
    );
  const diminta =
    kering && !/MINTA:\s*[CGH]-/.test(plan)
      ? pengganti("teks utuh yang diminta", 24_000)
      : teksDiminta(plan, bahan.pack.full);
  const parts: string[] = [];
  for (const b of bagianLembar(plan)) {
    const r = tanya({
      panggilan: penyelidik(
        b.langkah,
        promptLembar({
          plan,
          diminta: b.teksUtuh ? diminta : null,
          sebelumnya: parts,
          tugas: b.tugas,
        }),
      ),
      jenis: "lembar",
      harap: harapKeluar("penyelidik", b.kira),
      pengganti:
        b.langkah === "cerita"
          ? `Judul laporan: ${pengganti("judul", 120)}\n\n## 2. Cerita utama\n\n${pengganti(b.langkah, b.kira)}`
          : pengganti(b.langkah, b.kira),
    });
    if ("stop" in r) return henti(b.langkah, r.stop);
    parts.push(r.text.trim());
  }

  // 2. The sheet; code checks its counts, and flags go back once.
  h.gambar = pilihanGambar(kasus, parts);
  h.lembarAwal = susunLembar(kasus, parts, h.gambar);
  h.tandaLembar = tandaLembar(kasus, h.lembarAwal);
  let lembar = h.lembarAwal;
  if (h.tandaLembar.length || kering) {
    const r = tanya({
      panggilan: penyelidik(
        "koreksi-lembar",
        promptKoreksi({ bagian: parts.join("\n\n"), tanda: h.tandaLembar }),
      ),
      jenis: "koreksi",
      harap: harapKeluar("penyelidik", 2_000),
      pengganti: '{"ganti":[]}',
      sah: jawabanPasanganSah,
      bersyarat: true,
    });
    if ("stop" in r && (r.stop === "menunggu" || kering))
      return henti("koreksi-lembar", r.stop);
    // A step that only flags never ends the run: on a failed correction
    // the sheet as the investigator wrote it goes on.
    const k = koreksiLembar(lembar, h.tandaLembar, "stop" in r ? null : r.text);
    lembar = k.lembar;
    h.koreksi = k.koreksi;
  }
  h.lembar = lembar;
  const writerSheet = lembarUntukPenulis(lembar);
  h.lembarPenulis = writerSheet;

  // 3. The writer: small calls, one draft.
  const jawabanPenulis: string[] = [];
  for (const b of BAGIAN_NASKAH) {
    const r = tanya({
      panggilan: panggilanPenulis(
        b.langkah,
        writerSheet,
        b.tugas,
        tulisanPenulis(jawabanPenulis).join("\n\n"),
      ),
      jenis: "penulis",
      harap: harapKeluar("penulis", b.kira),
      pengganti: pengganti(b.langkah, b.kira),
    });
    if ("stop" in r) return henti(b.langkah, r.stop);
    jawabanPenulis.push(r.text);
  }
  const naskah = susunNaskah(jawabanPenulis);
  h.draf = naskah.draf;
  h.catatanNaskah = naskah.catatan;

  // 4. The editor, one half at a time; a failed half ends the editing,
  // never the run.
  const halves = paruhSunting(naskah.draf, kering);
  h.paruh = halves;
  const jawabanSunting: Array<string | null> = [];
  for (let i = 0; i < halves.length; i++) {
    const r = tanya({
      panggilan: panggilanPenyunting({
        writerSheet,
        draft: naskah.draf,
        bagian: halves[i],
        ke: i + 1,
        dari: halves.length,
        hasDecision: !!kasus.intake.answers?.decision,
      }),
      jenis: "penyunting",
      harap: Math.round(
        UKUR.pikirTetap + UKUR.penyuntingSeluruh / halves.length,
      ),
      pengganti: '{"ganti":[]}',
      sah: jawabanPasanganSah,
    });
    if ("stop" in r && (r.stop === "menunggu" || kering))
      return henti(`sunting-${i + 1}`, r.stop);
    jawabanSunting.push("stop" in r ? null : r.text);
    if ("stop" in r) break;
  }
  h.suntingan = terapkanSuntingan(naskah.draf, jawabanSunting);
  if (kering) return h;

  // 5. Assembly by code, READY, and the checker apart.
  h.laporan = rakitLaporan(
    kasus,
    h.suntingan.teks,
    h.gambar.id,
    naskah.catatan,
  );
  h.kurang = belumSiap(kasus, h.laporan);
  const akhir = statusLaporan({
    kurang: h.kurang,
    pasanganDiterapkan: h.suntingan.pasangan.diterapkan,
  });
  h.status = akhir.status;
  h.alasan = akhir.alasan;
  h.cek = cekLaporan(kasus, h.laporan);
  return h;
}
