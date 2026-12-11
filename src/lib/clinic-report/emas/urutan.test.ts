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
import { teksPrompt } from "./prompt";
import { setelanPanggilan, urutanEmas, type LangkahPanggilan } from "./urutan";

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
