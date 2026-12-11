// @vitest-environment node
// The call sequence (review 121, 287-N2) and the settings of a call
// (287-N3).
import { describe, expect, it } from "vitest";

import { FAKTA_CALL_MS } from "../call-table";
import { ANALYST_MODEL, RECIPE_WRITER_MODEL } from "../providers";
import {
  harapKeluar,
  jatahKeluar,
  perkiraanUsd,
  terburukUsd,
  UKUR,
} from "./biaya";
import { biayaGladi, panggilanGladi } from "./gladi.test-helper";
import { jawabanTiruan } from "./jawaban-tiruan.test-helper";
import { jawab, JAWAB, kasusContoh } from "./kasus-contoh.test-helper";
import { kasusDariBaris } from "./kasus";
import {
  barisSintetis,
  INTAKE_SINTETIS,
  ORDER_SINTETIS,
} from "./kasus-sintetis.test-helper";
import {
  akhirJawaban,
  CARA_PERAN,
  MODEL_PERAN,
  UPAYA_PENULIS,
} from "./panggilan";
import { lembarUntukPenulis } from "./lembar";
import { AturanHitungError } from "./rakit";
import { teksPrompt } from "./prompt";
import {
  sebabTolak,
  setelanPanggilan,
  urutanEmas,
  type JawabanMasuk,
  type LangkahPanggilan,
} from "./urutan";

const kasus = kasusContoh();
const sintetis = kasusDariBaris({
  orderId: ORDER_SINTETIS,
  intake: INTAKE_SINTETIS,
  baris: barisSintetis,
});
const langkah = (ls: LangkahPanggilan[]) => ls.map((l) => l.panggilan.langkah);

describe("the call sequence, fed with the answers", () => {
  it("stops at the first call with no answer yet: the next one to make", () => {
    const sudah = new Set(["rencana", "temuan-1"]);
    const h = urutanEmas({
      kasus,
      jawab: (l) =>
        sudah.has(l.panggilan.langkah) ? JAWAB[l.panggilan.langkah] : undefined,
    });
    expect(langkah(h.panggilan)).toEqual(["rencana", "temuan-1", "pembanding"]);
    expect(h.menunggu?.panggilan.langkah).toBe("pembanding");
    expect(h.berhenti).toBeNull();
    expect(h.lembar).toBeNull();
    // The call due is the very one a whole run sends at that place.
    const semua = urutanEmas({
      kasus,
      jawab: (l) => jawab()(l.panggilan.langkah),
    });
    expect(teksPrompt(h.menunggu!.panggilan)).toBe(
      teksPrompt(semua.panggilan[2].panggilan),
    );
  });

  it("a real request line sends the asked full texts with the findings and the summary only", () => {
    const j = jawabanTiruan(sintetis);
    const h = urutanEmas({
      kasus: sintetis,
      jawab: (l) => j[l.panggilan.langkah],
    });
    expect(j.rencana).toMatch(/^MINTA: C-N2-1, H-4$/m);
    const dengan = h.panggilan
      .filter((l) => l.panggilan.user.includes("=== C-N2-1 (teks utuh) ==="))
      .map((l) => l.panggilan.langkah);
    expect(dengan).toEqual(["temuan-1", "temuan-2", "cerita"]);
    for (const l of h.panggilan.filter((x) =>
      dengan.includes(x.panggilan.langkah),
    ))
      expect(l.panggilan.user).toContain("=== H-4 (teks utuh) ===");
    expect(h.status).toBe("SIAP DIBACA");
  });

  it("the parts are trimmed, joined by a blank line for the correction, and the writer is told the parts before it", () => {
    const j = jawabanTiruan(sintetis);
    const padded: Record<string, string> = {};
    for (const [k, v] of Object.entries(j)) padded[k] = `\n  ${v}  \n`;
    const h = urutanEmas({
      kasus: sintetis,
      jawab: (l) => padded[l.panggilan.langkah],
    });
    const lurus = urutanEmas({
      kasus: sintetis,
      jawab: (l) => j[l.panggilan.langkah],
    });
    // Trimmed answers make the same sheet, the same draft and the same
    // report as the plain ones.
    expect(h.lembar).toBe(lurus.lembar);
    expect(h.draf).toBe(lurus.draf);
    expect(h.laporan).toEqual(lurus.laporan);
    const koreksi = h.panggilan.find(
      (l) => l.panggilan.langkah === "koreksi-lembar",
    )!;
    expect(koreksi.bersyarat).toBe(true);
    expect(koreksi.panggilan.user).toContain(
      `${j["temuan-1"].trim()}\n\n${j["temuan-2"].trim()}\n\n${j.pembanding.trim()}`,
    );
    // naskah-3 says there is nothing more: naskah-4 and naskah-5 are told
    // naskah-1 and naskah-2 only, joined by a blank line.
    const n4 = h.panggilan.find((l) => l.panggilan.langkah === "naskah-4")!;
    expect(n4.panggilan.user).toContain(
      `=== BAGIAN YANG SUDAH DITULIS ===\n\n${j["naskah-1"].trim()}\n\n${j["naskah-2"].trim()}`,
    );
    expect(n4.panggilan.user).not.toContain("(tidak ada temuan lagi)");
    // The editor gets the two halves at section 4.
    expect(h.paruh).toHaveLength(2);
    expect(h.paruh![1].startsWith("## 4. ")).toBe(true);
  });

  it("a failed plan, sheet part or writer part ends the run; nothing after it is called", () => {
    for (const gagal of ["rencana", "pembanding", "naskah-3"]) {
      const h = urutanEmas({
        kasus,
        jawab: (l) =>
          l.panggilan.langkah === gagal ? null : jawab()(l.panggilan.langkah),
      });
      expect(h.berhenti, gagal).toBe(gagal);
      expect(h.menunggu).toBeNull();
      expect(langkah(h.panggilan).at(-1)).toBe(gagal);
      expect(h.laporan).toBeNull();
      expect(h.status).toBeNull();
    }
  });

  it("a failed correction never ends the run: the sheet goes on as written, flags and all", () => {
    const salah = JAWAB.cerita.replace("1 dari 2", "2 dari 2");
    const h = urutanEmas({
      kasus,
      jawab: (l) =>
        l.panggilan.langkah === "koreksi-lembar"
          ? null
          : jawab({ cerita: salah })(l.panggilan.langkah),
    });
    expect(h.berhenti).toBeNull();
    expect(h.koreksi).toEqual({
      tanda: 1,
      diterapkan: 0,
      gagal: [],
      jalan: false,
    });
    expect(h.lembar).toBe(h.lembarAwal);
    expect(h.status).toBe("SIAP DIBACA");
  });

  it("a failed editor half ends the editing, never the run: the report is assembled with what applied", () => {
    const pasangan =
      '{"ganti":[{"lama":"Halaman behel memuat jenis behel.","baru":"Halaman behel hanya memuat jenis behel."}]}';
    const kedua = urutanEmas({
      kasus,
      jawab: (l) =>
        l.panggilan.langkah === "sunting-2"
          ? null
          : jawab({ "sunting-1": pasangan })(l.panggilan.langkah),
    });
    expect(kedua.berhenti).toBeNull();
    expect(kedua.suntingan?.penyunting).toBe("separuh");
    expect(kedua.laporan?.isi).toContain(
      "Halaman behel hanya memuat jenis behel.",
    );
    expect(kedua.status).toBe("SIAP DIBACA");
    const pertama = urutanEmas({
      kasus,
      jawab: (l) =>
        l.panggilan.langkah === "sunting-1"
          ? null
          : jawab()(l.panggilan.langkah),
    });
    expect(langkah(pertama.panggilan).at(-1)).toBe("sunting-1");
    expect(pertama.suntingan?.penyunting).toBe("tidak jalan");
    expect(pertama.suntingan?.teks).toBe(pertama.draf);
    expect(pertama.status).toBe("SIAP DIBACA (TANPA PENYUNTING)");
  });

  it("the rehearsal: stand-ins, the correction always, two editor halves, and no report", () => {
    const h = urutanEmas({ kasus, kering: true, jawab: (l) => l.pengganti });
    expect(langkah(h.panggilan)).toEqual([
      "rencana",
      "temuan-1",
      "temuan-2",
      "temuan-3",
      "pembanding",
      "saran",
      "tutup",
      "cerita",
      "koreksi-lembar",
      "naskah-1",
      "naskah-2",
      "naskah-3",
      "naskah-4",
      "naskah-5",
      "sunting-1",
      "sunting-2",
    ]);
    expect(h.tandaLembar).toEqual([]);
    expect(h.panggilan[1].panggilan.user).toContain(
      "(teks utuh yang diminta: pengganti mode kering",
    );
    expect(h.laporan).toBeNull();
    expect(h.status).toBeNull();
    // A failed correction ends a rehearsal.
    const gagal = urutanEmas({
      kasus,
      kering: true,
      jawab: (l) =>
        l.panggilan.langkah === "koreksi-lembar" ? null : l.pengganti,
    });
    expect(gagal.berhenti).toBe("koreksi-lembar");
  });

  it("a draft with no section 4 heading is one half for the editor; only the rehearsal cuts it in two", () => {
    const tanpa4 = JAWAB["naskah-4"].replace(
      "## 4. Siapa yang disebut",
      "Siapa yang disebut:",
    );
    const h = urutanEmas({
      kasus,
      jawab: (l) => jawab({ "naskah-4": tanpa4 })(l.panggilan.langkah),
    });
    expect(h.paruh).toEqual([h.draf]);
    expect(langkah(h.panggilan).filter((l) => l.startsWith("sunting"))).toEqual(
      ["sunting-1"],
    );
    expect(h.panggilan.at(-1)?.panggilan.user).toContain(
      "LAPORAN, paruh 1 dari 1",
    );
    const g = urutanEmas({
      kasus,
      kering: true,
      jawab: (l) => (l.panggilan.langkah === "naskah-4" ? tanpa4 : l.pengganti),
    });
    expect(g.paruh).toHaveLength(2);
  });

  it("the editor is told when the owner asked for no decision (288-N4)", () => {
    const tanpa =
      "Pengelola klinik tidak menanyakan keputusan apa pun; jangan menambah bagian jawaban atas keputusan.";
    expect(kasus.intake.answers?.decision).toBeUndefined();
    const h = urutanEmas({ kasus, jawab: (l) => jawab()(l.panggilan.langkah) });
    const sunting = h.panggilan.filter((l) =>
      l.panggilan.langkah.startsWith("sunting-"),
    );
    expect(sunting).toHaveLength(2);
    for (const l of sunting) expect(l.panggilan.user).toContain(tanpa);
    // An owner who asked one: the editor is not told that.
    expect(INTAKE_SINTETIS.answers?.decision).toBeTruthy();
    const j = jawabanTiruan(sintetis);
    const s = urutanEmas({
      kasus: sintetis,
      jawab: (l) => j[l.panggilan.langkah],
    });
    const s1 = s.panggilan.find((l) => l.panggilan.langkah === "sunting-1")!;
    expect(s1.panggilan.user).not.toContain(tanpa);
  });

  it("a writer's part that says there is nothing more, however capitalised, is left out (288-N4)", () => {
    const h = urutanEmas({
      kasus,
      jawab: (l) =>
        jawab({ "naskah-3": "  (Tidak ada temuan lagi)  \n" })(
          l.panggilan.langkah,
        ),
    });
    const n4 = h.panggilan.find((l) => l.panggilan.langkah === "naskah-4")!;
    expect(n4.panggilan.user).not.toMatch(/tidak ada temuan lagi/i);
    expect(h.draf).not.toMatch(/tidak ada temuan lagi/i);
    expect(h.status).toBe("SIAP DIBACA");
  });

  it("a plan that outlines more findings than the run writes says so", () => {
    const sembilan = `**Kerangka temuan.**\n${Array.from({ length: 9 }, (_, i) => `Temuan ${i + 1}. Judul.`).join("\n")}\nMINTA: tidak ada`;
    const h = urutanEmas({
      kasus,
      jawab: (l) => (l.panggilan.langkah === "rencana" ? sembilan : undefined),
    });
    expect(h.peringatan).toEqual([
      "rencana memuat 9 temuan; yang ditulis hanya Temuan 1 sampai Temuan 8",
    ]);
    // A plan that asks for no full text gets none, never a stand-in: the
    // call due next is built with "(tidak ada)".
    expect(h.menunggu?.panggilan.langkah).toBe("temuan-1");
    expect(h.menunggu?.panggilan.user).toContain(
      "Teks utuh yang Anda minta:\n(tidak ada)\n\n",
    );
    expect(h.menunggu?.panggilan.user).not.toContain("pengganti mode kering");
  });

  it("each call carries how its answer is judged and sized", () => {
    const h = urutanEmas({ kasus, jawab: (l) => jawab()(l.panggilan.langkah) });
    const per = new Map(h.panggilan.map((l) => [l.panggilan.langkah, l]));
    expect(per.get("rencana")!.sah!("Temuan 1.\nMINTA: tidak ada")).toBe(true);
    expect(per.get("rencana")!.sah!("Temuan 1.")).toBe(false);
    expect(per.get("sunting-1")!.sah!("bukan JSON")).toBe(false);
    expect(per.get("naskah-1")!.sah).toBeUndefined();
    expect(per.get("rencana")!.harap).toBe(harapKeluar("penyelidik", 2_600));
    expect(per.get("naskah-1")!.harap).toBe(harapKeluar("penulis", 8_500));
    expect(per.get("sunting-1")!.harap).toBe(
      Math.round(UKUR.pikirTetap + UKUR.penyuntingSeluruh / 2),
    );
    expect(
      [...per.values()].map((l) => `${l.panggilan.langkah}:${l.jenis}`),
    ).toEqual([
      "rencana:rencana",
      "temuan-1:lembar",
      "pembanding:lembar",
      "saran:lembar",
      "tutup:lembar",
      "cerita:lembar",
      "naskah-1:penulis",
      "naskah-2:penulis",
      "naskah-3:penulis",
      "naskah-4:penulis",
      "naskah-5:penulis",
      "sunting-1:penyunting",
      "sunting-2:penyunting",
    ]);
  });
});

describe("an answer that cannot be used is a failure of its call, as in the runner (288-N1)", () => {
  // The runner at 31c9d99 checks a fresh answer and a saved one alike
  // before it uses either (`resep-emas.ts` :2591 and :2693): only a
  // finished answer (`akhirJawaban`) its step can read (`sah`). One that
  // fails both tries is null, so these are its outcomes.
  const tanpaMinta = JAWAB.rencana.replace(/\nMINTA:.*$/m, "");
  const takTerbaca =
    "Saya sudah membaca naskah ini dan tidak ada yang perlu diganti.";
  const pasangan =
    '{"ganti":[{"lama":"Halaman behel memuat jenis behel.","baru":"Halaman behel hanya memuat jenis behel."}]}';
  const gagal = (h: ReturnType<typeof urutanEmas>) =>
    h.gagal.map((g) => [g.panggilan.panggilan.langkah, g.sebab, g.alasan]);

  it("a plan with no request line ends the run at the plan: nothing after it is called", () => {
    expect(JAWAB.rencana).toMatch(/^MINTA: C-T1-1$/m);
    const h = urutanEmas({
      kasus,
      jawab: (l) => jawab({ rencana: tanpaMinta })(l.panggilan.langkah),
    });
    expect(langkah(h.panggilan)).toEqual(["rencana"]);
    expect(h.berhenti).toBe("rencana");
    expect(h.menunggu).toBeNull();
    expect(h.rencana).toBeNull();
    expect(h.laporan).toBeNull();
    expect(h.status).toBeNull();
    expect(gagal(h)).toEqual([
      [
        "rencana",
        "tidak terbaca",
        "rencana: gangguan teknis (jawaban tidak terbaca)",
      ],
    ]);
  });

  it("an unreadable correction is not applied: the sheet goes on as written, and the writer is called next", () => {
    const j = jawabanTiruan(sintetis);
    const dengan = (koreksi: string | null) =>
      urutanEmas({
        kasus: sintetis,
        jawab: (l) =>
          l.panggilan.langkah === "koreksi-lembar"
            ? koreksi
            : j[l.panggilan.langkah],
      });
    const h = dengan(
      "Tidak ada yang perlu diganti; semua hitungan sudah benar.",
    );
    expect(h.berhenti).toBeNull();
    expect(h.koreksi).toEqual({
      tanda: h.tandaLembar!.length,
      diterapkan: 0,
      gagal: [],
      jalan: false,
    });
    expect(h.tandaLembar!.length).toBeGreaterThan(0);
    // Not even tidied: the sheet is the one code assembled.
    expect(h.lembar).toBe(h.lembarAwal);
    expect(dengan('{"ganti":[]}').lembar).not.toBe(h.lembarAwal);
    const i = langkah(h.panggilan).indexOf("koreksi-lembar");
    expect(langkah(h.panggilan)[i + 1]).toBe("naskah-1");
    expect(h.panggilan[i + 1].panggilan.user).toContain(
      lembarUntukPenulis(h.lembarAwal!),
    );
    expect(gagal(h)).toEqual([
      [
        "koreksi-lembar",
        "tidak terbaca",
        "koreksi-lembar: gangguan teknis (jawaban tidak terbaca)",
      ],
    ]);
    // The same run as a correction that failed with no answer.
    const nol = dengan(null);
    expect(h.lembar).toBe(nol.lembar);
    expect(h.draf).toBe(nol.draf);
    expect(h.laporan).toEqual(nol.laporan);
    expect(h.status).toBe(nol.status);
  });

  it("an unreadable first editor half ends the editing there: half 2 is never called, and the report has no editing", () => {
    const h = urutanEmas({
      kasus,
      jawab: (l) => jawab({ "sunting-1": takTerbaca })(l.panggilan.langkah),
    });
    expect(langkah(h.panggilan).at(-1)).toBe("sunting-1");
    expect(h.berhenti).toBeNull();
    expect(h.suntingan?.penyunting).toBe("tidak jalan");
    expect(h.suntingan?.teks).toBe(h.draf);
    expect(h.status).toBe("SIAP DIBACA (TANPA PENYUNTING)");
    expect(gagal(h)).toEqual([
      [
        "sunting-1",
        "tidak terbaca",
        "sunting-1: gangguan teknis (jawaban tidak terbaca)",
      ],
    ]);
  });

  it("an unreadable second half: the report keeps the first half's pairs only", () => {
    const h = urutanEmas({
      kasus,
      jawab: (l) =>
        jawab({
          "sunting-1": pasangan,
          "sunting-2": '```json\n{"ganti": [\n  {"lama": "a", "baru": \n```',
        })(l.panggilan.langkah),
    });
    expect(h.berhenti).toBeNull();
    expect(h.suntingan?.penyunting).toBe("separuh");
    expect(h.suntingan?.pasangan.diterapkan).toBe(1);
    expect(h.laporan?.isi).toContain("Halaman behel hanya memuat jenis behel.");
    expect(h.status).toBe("SIAP DIBACA");
    expect(gagal(h).map((g) => g.slice(0, 2))).toEqual([
      ["sunting-2", "tidak terbaca"],
    ]);
  });

  it("an answer cut at the allowance, a refusal or a stream that never finished is never used, even when it reads well", () => {
    const tanpaTanda = (langkah: string, jawaban: JawabanMasuk) =>
      urutanEmas({
        kasus,
        jawab: (l) =>
          l.panggilan.langkah === langkah
            ? jawaban
            : jawab()(l.panggilan.langkah),
      });
    // A plan cut after its request line.
    const plan = tanpaTanda("rencana", { text: JAWAB.rencana, cut: true });
    expect(langkah(plan.panggilan)).toEqual(["rencana"]);
    expect(plan.berhenti).toBe("rencana");
    expect(gagal(plan)).toEqual([
      [
        "rencana",
        "terpotong",
        `rencana: gangguan teknis (jawaban terpotong pada batas keluaran (teks ${JAWAB.rencana.length} karakter tersimpan))`,
      ],
    ]);
    // A sheet part, a writer part: the run ends there.
    const saran = tanpaTanda("saran", {
      text: JAWAB.saran,
      meta: { stop: "refusal" },
    });
    expect(langkah(saran.panggilan).at(-1)).toBe("saran");
    expect(saran.berhenti).toBe("saran");
    expect(gagal(saran)).toEqual([
      [
        "saran",
        "menolak",
        "saran: gangguan teknis (model menolak menjawab (refusal))",
      ],
    ]);
    const n2 = tanpaTanda("naskah-2", {
      text: JAWAB["naskah-2"],
      meta: { stop: null },
    });
    expect(langkah(n2.panggilan).at(-1)).toBe("naskah-2");
    expect(n2.berhenti).toBe("naskah-2");
    expect(gagal(n2).map((g) => g.slice(0, 2))).toEqual([
      ["naskah-2", "putus"],
    ]);
    expect(n2.draf).toBeNull();
    // An editor half that was cut: no editing, as a half that failed.
    const s1 = tanpaTanda("sunting-1", {
      text: JAWAB["sunting-2"],
      cut: true,
      meta: { stop: "max_tokens" },
    });
    expect(langkah(s1.panggilan).at(-1)).toBe("sunting-1");
    expect(s1.suntingan?.penyunting).toBe("tidak jalan");
    expect(s1.status).toBe("SIAP DIBACA (TANPA PENYUNTING)");
    // A finished answer as the provider gave it is the same as its text.
    const selesai = tanpaTanda("naskah-2", {
      text: JAWAB["naskah-2"],
      meta: { stop: "end_turn", outputTokens: 9 },
    });
    expect(selesai.gagal).toEqual([]);
    expect(selesai.laporan).toEqual(
      urutanEmas({ kasus, jawab: (l) => jawab()(l.panggilan.langkah) }).laporan,
    );
  });

  it("names the call that failed and why, so the engine can make it again (its one retry) or stop and wait", () => {
    const pertama = urutanEmas({
      kasus,
      jawab: (l) =>
        l.panggilan.langkah === "naskah-2"
          ? { text: "## 3.", cut: true }
          : jawab()(l.panggilan.langkah),
    });
    expect(pertama.berhenti).toBe("naskah-2");
    expect(pertama.gagal).toHaveLength(1);
    expect(pertama.gagal[0].panggilan).toBe(pertama.panggilan.at(-1));
    // The engine makes it again: until the new answer is in, that very
    // call is the one due.
    const ulang = urutanEmas({
      kasus,
      jawab: (l) =>
        l.panggilan.langkah === "naskah-2"
          ? undefined
          : jawab()(l.panggilan.langkah),
    });
    expect(ulang.berhenti).toBeNull();
    expect(ulang.gagal).toEqual([]);
    expect(teksPrompt(ulang.menunggu!.panggilan)).toBe(
      teksPrompt(pertama.gagal[0].panggilan.panggilan),
    );
    // Its tries used, the engine gives its own reason line; a bare null
    // has the sequence's.
    const habis = urutanEmas({
      kasus,
      jawab: (l) =>
        l.panggilan.langkah === "naskah-2"
          ? { gagal: "naskah-2: gangguan teknis 2 kali (jawaban terpotong)" }
          : jawab()(l.panggilan.langkah),
    });
    expect(gagal(habis)).toEqual([
      [
        "naskah-2",
        "gagal",
        "naskah-2: gangguan teknis 2 kali (jawaban terpotong)",
      ],
    ]);
    const nol = urutanEmas({
      kasus,
      jawab: (l) =>
        l.panggilan.langkah === "naskah-2"
          ? null
          : jawab()(l.panggilan.langkah),
    });
    expect(gagal(nol)).toEqual([
      ["naskah-2", "gagal", "naskah-2: gangguan teknis"],
    ]);
  });

  it("judges one answer for its call as the sequence does (`sebabTolak`), so each try can be recorded with why it failed", () => {
    const h = urutanEmas({ kasus, jawab: (l) => jawab()(l.panggilan.langkah) });
    const per = new Map(h.panggilan.map((l) => [l.panggilan.langkah, l]));
    const rencana = per.get("rencana")!;
    const naskah1 = per.get("naskah-1")!;
    const sunting1 = per.get("sunting-1")!;
    expect(sebabTolak(rencana, JAWAB.rencana)).toBeNull();
    expect(sebabTolak(rencana, tanpaMinta)).toBe("tidak terbaca");
    expect(sebabTolak(rencana, { text: JAWAB.rencana, cut: true })).toBe(
      "terpotong",
    );
    expect(sebabTolak(sunting1, takTerbaca)).toBe("tidak terbaca");
    expect(sebabTolak(sunting1, pasangan)).toBeNull();
    // A writer part has no reading check: any finished text is used.
    expect(sebabTolak(naskah1, takTerbaca)).toBeNull();
    expect(
      sebabTolak(naskah1, { text: takTerbaca, meta: { stop: "refusal" } }),
    ).toBe("menolak");
    expect(sebabTolak(naskah1, { text: "", meta: { stop: null } })).toBe(
      "putus",
    );
  });

  it("the rehearsal's stand-ins are all usable answers", () => {
    const h = urutanEmas({ kasus, kering: true, jawab: (l) => l.pengganti });
    expect(h.gagal).toEqual([]);
    for (const l of h.panggilan)
      expect(sebabTolak(l, l.pengganti), l.panggilan.langkah).toBeNull();
  });
});

describe("a correction or an editor that did not run is said, as the runner says it (288-N3)", () => {
  // The runner's two warnings at 31c9d99 (`resep-emas.ts` :2810 and
  // :2890), word for word; the reason in the middle is the failed call's
  // line, the engine's when it gives one.
  const salah = JAWAB.cerita.replace("1 dari 2", "2 dari 2");
  const pasangan =
    '{"ganti":[{"lama":"Halaman behel memuat jenis behel.","baru":"Halaman behel hanya memuat jenis behel."}]}';
  const dengan = (ubah: Record<string, JawabanMasuk | null>) =>
    urutanEmas({
      kasus,
      jawab: (l) =>
        l.panggilan.langkah in ubah
          ? ubah[l.panggilan.langkah]
          : jawab({ cerita: salah, "sunting-1": pasangan })(
              l.panggilan.langkah,
            ),
    });

  it("a correction that did not run: the sheet as written, its flags still on it", () => {
    const h = dengan({ "koreksi-lembar": null });
    expect(h.koreksi?.jalan).toBe(false);
    expect(h.peringatan).toEqual([
      "KOREKSI LEMBAR TIDAK JALAN: koreksi-lembar: gangguan teknis. Lembar asli dipakai; 1 tanda hitungan pemeriksa kode tetap ada di lembar.",
    ]);
    // The engine's reason line, when it gives one, is the runner's.
    const mesin = dengan({
      "koreksi-lembar": {
        gagal: "koreksi-lembar: gangguan teknis 2 kali (jawaban tidak terbaca)",
      },
    });
    expect(mesin.peringatan).toEqual([
      "KOREKSI LEMBAR TIDAK JALAN: koreksi-lembar: gangguan teknis 2 kali (jawaban tidak terbaca). Lembar asli dipakai; 1 tanda hitungan pemeriksa kode tetap ada di lembar.",
    ]);
    // A correction that ran says nothing, even when no pair applied.
    expect(dengan({}).koreksi?.jalan).toBe(true);
    expect(dengan({}).peringatan).toEqual([]);
  });

  it("an editor that did not run, or ran on one half only, even when the report is still ready to read", () => {
    const tidak = dengan({
      "sunting-1": "Tidak ada yang perlu diganti.",
    });
    expect(tidak.suntingan?.penyunting).toBe("tidak jalan");
    expect(tidak.peringatan).toEqual([
      "PENYUNTING TIDAK JALAN: sunting-1: gangguan teknis (jawaban tidak terbaca). Laporan dirakit dari naskah tanpa suntingan.",
    ]);
    const separuh = dengan({ "sunting-2": null });
    expect(separuh.suntingan?.penyunting).toBe("separuh");
    expect(separuh.status).toBe("SIAP DIBACA");
    expect(separuh.peringatan).toEqual([
      "PENYUNTING HANYA SEPARUH: sunting-2: gangguan teknis. Laporan dirakit dari naskah dengan suntingan paruh pertama saja.",
    ]);
    expect(dengan({}).suntingan?.penyunting).toBe("selesai");
  });

  it("in the order the runner says them, after a plan longer than the run writes", () => {
    const sembilan = `**Kerangka temuan.**\n${Array.from({ length: 9 }, (_, i) => `Temuan ${i + 1}. Judul.`).join("\n")}\nMINTA: tidak ada`;
    const h = dengan({
      rencana: sembilan,
      "temuan-2":
        "### Temuan 4. Contoh\n\n- Halaman behel memuat jenis behel [H-1].",
      "temuan-3":
        "### Temuan 7. Contoh\n\n- Halaman behel memuat jenis behel [H-1].",
      "koreksi-lembar": { text: '{"ganti":[]}', cut: true },
      "sunting-1": null,
    });
    expect(h.peringatan).toEqual([
      "rencana memuat 9 temuan; yang ditulis hanya Temuan 1 sampai Temuan 8",
      "KOREKSI LEMBAR TIDAK JALAN: koreksi-lembar: gangguan teknis (jawaban terpotong pada batas keluaran (teks 12 karakter tersimpan)). Lembar asli dipakai; 1 tanda hitungan pemeriksa kode tetap ada di lembar.",
      "PENYUNTING TIDAK JALAN: sunting-1: gangguan teknis. Laporan dirakit dari naskah tanpa suntingan.",
    ]);
  });

  it("a rehearsal whose correction or editor fails ends there, and says nothing more", () => {
    for (const gagal of ["koreksi-lembar", "sunting-1"]) {
      const h = urutanEmas({
        kasus,
        kering: true,
        jawab: (l) => (l.panggilan.langkah === gagal ? null : l.pengganti),
      });
      expect(h.berhenti).toBe(gagal);
      expect(h.peringatan).toEqual([]);
    }
  });
});

describe("a case whose report can never be assembled is refused before the first call (288-N2)", () => {
  it("a fact book counted under a rule other than the box's: no call is asked for, nor rehearsed", () => {
    for (const countingRule of [undefined, 1, 3]) {
      const lama = { ...kasus, book: { ...kasus.book, countingRule } };
      for (const kering of [false, true]) {
        const ditanya: string[] = [];
        expect(() =>
          urutanEmas({
            kasus: lama,
            kering,
            jawab: (l) => {
              ditanya.push(l.panggilan.langkah);
              return kering ? l.pengganti : jawab()(l.panggilan.langkah);
            },
          }),
        ).toThrow(AturanHitungError);
        expect(ditanya, `${countingRule} ${kering}`).toEqual([]);
      }
    }
  });
});

describe("what a call is sent with besides its texts (287-N3)", () => {
  const h = urutanEmas({ kasus, jawab: (l) => jawab()(l.panggilan.langkah) });
  const per = new Map(h.panggilan.map((l) => [l.panggilan.langkah, l]));

  it("the model and how each role is called: the writer streamed at low effort", () => {
    expect(MODEL_PERAN).toEqual({
      penyelidik: ANALYST_MODEL,
      penulis: RECIPE_WRITER_MODEL,
      penyunting: ANALYST_MODEL,
    });
    expect(UPAYA_PENULIS).toBe("low");
    const n1 = setelanPanggilan(per.get("naskah-1")!, true);
    expect(n1).toMatchObject({
      model: RECIPE_WRITER_MODEL,
      klien: "chat",
      stream: true,
      effort: "low",
      cacheWarm: false,
      timeoutMs: FAKTA_CALL_MS,
    });
    const r = setelanPanggilan(per.get("rencana")!, false);
    expect(r).toMatchObject({
      model: ANALYST_MODEL,
      klien: "analyst",
      cacheWarm: false,
      timeoutMs: 240_000,
    });
    expect(r).not.toHaveProperty("effort");
    expect(r).not.toHaveProperty("stream");
    expect(CARA_PERAN.penyunting).toEqual({ klien: "analyst" });
  });

  it("the allowance fits the 240-second call after the input is read; a warm cache reads faster", () => {
    for (const l of h.panggilan) {
      for (const warm of [false, true]) {
        const s = setelanPanggilan(l, warm);
        expect(s.maxTokens, l.panggilan.langkah).toBe(
          jatahKeluar(l.jenis, { ...l.panggilan, cacheWarm: s.cacheWarm }),
        );
        // Only a call with cached material reads the cache.
        expect(s.cacheWarm).toBe(warm && !!l.panggilan.cached);
        expect(s.user).toBe(l.panggilan.user);
      }
    }
  });

  it("the sequence sizes each call as the runner's rehearsal did (its biaya.json, pinned in biaya.test.ts)", () => {
    const g = urutanEmas({
      kasus: sintetis,
      kering: true,
      jawab: (l) => l.pengganti,
    });
    let hangat = false;
    const sized = g.panggilan.map((l) => {
      const s = setelanPanggilan(l, hangat);
      if (l.panggilan.cached) hangat = true;
      return {
        langkah: l.panggilan.langkah,
        maxTokens: s.maxTokens,
        harap: l.harap,
        perkiraanUsd: perkiraanUsd(s, l.harap),
        terburukUsd: terburukUsd(s),
      };
    });
    expect(sized).toHaveLength(16);
    expect(sized).toEqual(biayaGladi(panggilanGladi(sintetis)));
  });

  it("how an answer ended: only a finished one is used", () => {
    expect(akhirJawaban({})).toBe("selesai");
    expect(akhirJawaban({ meta: { stop: "end_turn" } })).toBe("selesai");
    expect(akhirJawaban({ meta: { stop: "stop" } })).toBe("selesai");
    expect(akhirJawaban({ meta: { stop: "stop_sequence" } })).toBe("selesai");
    expect(akhirJawaban({ cut: true, meta: { stop: "end_turn" } })).toBe(
      "terpotong",
    );
    expect(akhirJawaban({ meta: { stop: "refusal" } })).toBe("menolak");
    expect(akhirJawaban({ meta: { stop: null } })).toBe("putus");
    expect(akhirJawaban({ meta: { stop: "max_tokens" } })).toBe("putus");
    // A report with no stop at all (a fake model) is taken as finished.
    expect(akhirJawaban({ meta: { outputTokens: 3 } })).toBe("selesai");
  });
});
