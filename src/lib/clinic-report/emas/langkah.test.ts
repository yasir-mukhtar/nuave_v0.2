// @vitest-environment node
/**
 * PR 6b-1 of the gold recipe port: the recipe's report half as steps
 * (`langkahEmas`), each with its attempt, its one reservation and its saved
 * answer in a local SQLite D1, with fake clients (no model, no payment).
 * The order is the synthetic one ("Melati Dental", no real clinic) and
 * the answers are the made-up ones of `jawaban-tiruan.test-helper.ts`.
 */
import { createHash } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";

import { CLINIC_STEP_MS, LEASE_SLACK_MS } from "../../orders/runner";
import { SPEND_UNITS_PER_USD, usdToUnits } from "../../spending/spend-ledger";
import { faktaMaxTokens } from "../call-table";
import {
  BilledResponseError,
  CallNotSentError,
  EmptyCutAnswerError,
} from "../providers";
import { resumeFromQueue, queueForFounder } from "../release";
import { plafonUsd, terburukUsd } from "./biaya";
import { jalurBayar } from "./jalur.test-helper";
import { jawabanTiruan } from "./jawaban-tiruan.test-helper";
import { kasusDariBeku } from "./kasus";
import {
  INTAKE_SINTETIS,
  MULAI_SINTETIS,
  ORDER_SINTETIS,
} from "./kasus-sintetis.test-helper";
import { jawabanUntuk, WAKTU_EMAS } from "./langkah";
import {
  BUILD_A,
  BUILD_B,
  dunia,
  type Dikirim,
  type Dunia,
} from "./langkah.test-helper";
import { MODEL_PERAN, UPAYA_PENULIS } from "./panggilan";
import {
  BATAS_ORDER_EMAS_USD,
  JENIS_EMAS,
  kunciJawaban,
  setujuiBuild,
  simpanHasil,
  tulisPercobaan,
  type BodyCoba,
  type BodyHasil,
  type Percobaan,
} from "./percobaan";
import { rencanaSah, teksPrompt } from "./prompt";
import { rakitLaporan } from "./rakit";
import { urutanEmas } from "./urutan";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const J = jawabanTiruan({ intake: INTAKE_SINTETIS });

/** A made-up finding, in the sheet's shape. */
const temuan = (n: number, judul: string, fakta: string) =>
  `### Temuan ${n}. ${judul}\n\n**Yang kami lihat.**\n\n- ${fakta}\n\n**Penilaian kami.** Dugaan kami, ini ikut menentukan jawaban AI.\n\n**Artinya bagi klinik Anda.** Calon pasien tidak menemukan hal ini.`;

/** The answers with a plan of seven findings: three findings calls, so
 * the run makes all sixteen calls (as Nirmala's did). */
const J16: Record<string, string> = {
  ...J,
  rencana: J.rencana.replace(
    "Temuan 4. ChatGPT jarang menyebut",
    "Temuan 4. Ulasan Google jarang menyebut behel.\nTemuan 5. Jam buka berbeda di situs dan profil.\nTemuan 6. Halaman galeri tanpa teks.\nTemuan 7. ChatGPT jarang menyebut",
  ),
  "temuan-2": [
    temuan(
      4,
      "Ulasan Google jarang menyebut behel",
      "Ulasan di profil Google tidak menyebut behel [Profil Google, kode].",
    ),
    temuan(
      5,
      "Jam buka berbeda di situs dan profil",
      "Situs dan profil Google menulis jam buka yang berbeda [H-1].",
    ),
    temuan(
      6,
      "Halaman galeri tanpa teks",
      "Halaman galeri hampir hanya gambar [H-5].",
    ),
  ].join("\n\n"),
  "temuan-3": J["temuan-2"].replace("### Temuan 4.", "### Temuan 7."),
};

let w: Dunia;
afterEach(() => w?.tutup());

/** The texts of a call as a fake client received them. */
const teks = (d: Dikirim) =>
  teksPrompt({
    system: d.call.system || undefined,
    cached: d.call.cached,
    user: d.call.user,
  });

const ledger = (w: Dunia) =>
  w.rows<{
    id: string;
    status: string;
    held_units: number;
    reserved_units: number;
  }>(
    "SELECT id, status, held_units, reserved_units FROM provider_spend WHERE kind = 'order_call' AND order_id = ? ORDER BY created_at, id",
    ORDER_SINTETIS,
  );
const percobaan = (w: Dunia) =>
  w
    .rows<{ item: string; body: string }>(
      "SELECT item, body FROM clinic_records WHERE order_id = ? AND kind = 'e-coba' ORDER BY created_at, item",
      ORDER_SINTETIS,
    )
    .map((r) => ({ item: r.item, ...(JSON.parse(r.body) as BodyCoba) }));
/** The last wait the step saved (`e-tunggu`): its code, its note, and
 * whatever was saved beside the note. */
const tungguTerakhir = (w: Dunia) =>
  JSON.parse(
    w.rows<{ body: string }>(
      "SELECT body FROM clinic_records WHERE kind = 'e-tunggu' ORDER BY item DESC LIMIT 1",
    )[0].body,
  ) as Record<string, unknown> & { terburukUsd: number };
const hasil = (w: Dunia, item: string) =>
  w.record<BodyHasil>(JENIS_EMAS.hasil, item);

async function kasus(w: Dunia) {
  return kasusDariBeku(w.db, {
    orderId: ORDER_SINTETIS,
    intake: INTAKE_SINTETIS,
    startedAt: MULAI_SINTETIS,
  });
}

/** The runner's part, for the tests: an order that waits enters the queue,
 * and Lanjutkan sends it on. */
async function antre(w: Dunia, code: string) {
  expect(
    await queueForFounder(w.db, {
      orderId: ORDER_SINTETIS,
      reason: code,
      now: w.now(),
    }),
  ).toBe(true);
}
async function lanjutkan(w: Dunia) {
  w.majukan(60_000);
  expect(
    await resumeFromQueue(w.db, {
      orderId: ORDER_SINTETIS,
      now: w.now(),
      dailyLimitUnits: 50 * SPEND_UNITS_PER_USD,
      deadlineMs: 4 * 60 * 60 * 1000,
    }),
  ).toBe("resumed");
  w.majukan(1_000);
}

describe("a whole run, one call per step", () => {
  it("fifteen calls: the material first, one call a step, the report last; each prompt byte for byte the module's, with the recorded settings", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l) => ({ text: J[l] });
    const steps = await w.jalankan();
    expect(steps.at(-1)?.kind).toBe("report_done");
    // The material is hashed in a step of its own, before any call; then
    // exactly one call a step; the assembly in a step of its own.
    expect(steps.map((s) => s.calls)).toEqual([0, ...Array(15).fill(1), 0]);
    expect(steps[0]).toMatchObject({ kind: "progress", did: "e-bahan" });

    // The prompts sent are the module's own, which `rakit-pelari.test.ts`
    // pins to the runner at 31c9d99.
    const k = await kasus(w);
    const jalur = jalurBayar(k, (l) => J[l]);
    expect(w.dikirim.map((d) => d.langkah)).toEqual(
      jalur.prompts.map((p) => p.langkah),
    );
    expect(w.dikirim.map(teks)).toEqual(jalur.prompts.map((p) => p.teks));

    // Each attempt holds the full SHA-256 of what was sent, its settings,
    // the build and the worst case its reservation holds.
    const cobas = percobaan(w);
    expect(cobas).toHaveLength(15);
    for (const [i, d] of w.dikirim.entries()) {
      const c = cobas[i];
      expect(c.item).toBe(`${d.langkah}#1`);
      expect(c.sidik).toBe(
        sha(
          `${d.call.system ?? ""}\u0000${d.call.cached ?? ""}\u0000${d.call.user}`,
        ),
      );
      expect(c.sidikTeks.user).toBe(sha(d.call.user));
      expect(c.build).toBe("a".repeat(40));
      expect(c.setelan.maxTokens).toBe(d.call.maxTokens);
      expect(c.setelan.timeoutMs).toBe(240_000);
      expect(d.call.timeoutMs).toBe(240_000);
      expect(d.call.reserved).toEqual({
        id: c.reservasi,
        boundUsd: c.terburukUsd,
      });
      // The reservation is the ceiling of what the call can bill
      // (`plafonUsd`): every byte a token, the cache written cold, every
      // output token allowed; never below the runner's estimate.
      const sent = {
        peran: c.peran,
        system: d.call.system || undefined,
        cached: d.call.cached,
        user: d.call.user,
        maxTokens: d.call.maxTokens,
      };
      expect(c.terburukUsd).toBe(plafonUsd(sent));
      expect(c.terburukUsd).toBeGreaterThanOrEqual(
        terburukUsd({
          ...sent,
          langkah: d.langkah,
          timeoutMs: 240_000,
          cacheWarm: false,
        }),
      );
      if (c.peran === "penulis") {
        expect(d.klien).toBe("chat");
        expect(c.setelan).toMatchObject({
          model: MODEL_PERAN.penulis,
          klien: "chat",
          stream: true,
          effort: UPAYA_PENULIS,
        });
        expect(d.call).toMatchObject({
          model: MODEL_PERAN.penulis,
          effort: "low",
          stream: true,
          stage: "report",
          purpose: `resep-${d.langkah}`,
        });
      } else {
        expect(d.klien).toBe("analyst");
        expect(c.setelan).toMatchObject({
          model: MODEL_PERAN[c.peran],
          klien: "analyst",
          stream: null,
          effort: null,
        });
        expect(d.call).not.toHaveProperty("effort");
      }
    }
    // The cache: the plan writes it, the next investigator call reads it.
    expect(w.dikirim[0].call).toMatchObject({ cacheWarm: false });
    expect(w.dikirim[1].call).toMatchObject({ cacheWarm: true });
    expect(cobas[0].setelan.cacheWarm).toBe(false);
    expect(cobas[1].setelan.cacheWarm).toBe(true);
    // The allowance is the recipe's (`jatahKeluar`): the plan's 24,000
    // tokens, more than the fakta guard would allow for this input.
    expect(cobas[0].setelan.maxTokens).toBe(24_000);
    expect(cobas[0].setelan.maxTokens).toBeGreaterThan(
      faktaMaxTokens(cobas[0].masuk, "l1"),
    );

    // Exactly one reservation per attempt, named after it, settled to
    // what was billed; no other call row.
    const rows = ledger(w);
    expect(rows.map((r) => r.id).sort()).toEqual(
      cobas.map((c) => `e:${ORDER_SINTETIS}:${c.item}`).sort(),
    );
    for (const r of rows) {
      const c = cobas.find((x) => `e:${ORDER_SINTETIS}:${x.item}` === r.id)!;
      expect(r.status).toBe("settled");
      expect(r.held_units).toBe(
        usdToUnits(c.setelan.klien === "chat" ? 0.01 : 0.05),
      );
    }
    for (const c of cobas)
      expect(c.reservasi).toBe(`e:${ORDER_SINTETIS}:${c.item}`);

    // The body and the appendix, as two records, are `rakitLaporan`'s.
    const isi = w.record<{ judul: string; teks: string }>(JENIS_EMAS.isi);
    const lampiran = w.record<{ teks: string }>(JENIS_EMAS.lampiran);
    expect(isi?.teks).toBe(jalur.laporan.isi);
    expect(isi?.judul).toBe(jalur.laporan.title);
    expect(lampiran?.teks).toBe(jalur.laporan.lampiran);
    const laporan = w.record<{
      status: string;
      isiSha: string;
      lampiranSha: string;
      koreksiJalan: boolean | null;
      penyunting: string;
    }>(JENIS_EMAS.laporan);
    expect(laporan).toMatchObject({
      status: "SIAP DIBACA",
      isiSha: sha(jalur.laporan.isi),
      lampiranSha: sha(jalur.laporan.lampiran),
      koreksiJalan: true,
      penyunting: "selesai",
    });
    expect(w.record(JENIS_EMAS.cek)).toEqual({
      build: "a".repeat(40),
      dipotong: false,
      cek: JSON.parse(JSON.stringify(jalur.cek)),
    });
    // Each of the four records names the build that assembled it.
    expect(isi).toMatchObject({ build: "a".repeat(40) });
    expect(lampiran).toMatchObject({ build: "a".repeat(40) });
    expect(laporan).toMatchObject({ build: "a".repeat(40) });
    // A report assembled once is never made again.
    expect(await w.langkah()).toMatchObject({ kind: "report_done", calls: 0 });
  });

  it("all sixteen calls (a plan of seven findings): the report's body and appendix are what `rakitLaporan` gives on the same answers", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l) => ({ text: J16[l] });
    const steps = await w.jalankan();
    expect(steps.at(-1)?.kind).toBe("report_done");
    expect(w.dikirim.map((d) => d.langkah)).toEqual([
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
    expect(steps.every((s) => s.calls <= 1)).toBe(true);
    const k = await kasus(w);
    const h = urutanEmas({ kasus: k, jawab: (l) => J16[l.panggilan.langkah] });
    const r = rakitLaporan(k, h.suntingan!.teks, h.gambar!.id, h.catatanNaskah);
    expect(w.record<{ teks: string }>(JENIS_EMAS.isi)?.teks).toBe(r.isi);
    expect(w.record<{ teks: string }>(JENIS_EMAS.lampiran)?.teks).toBe(
      r.lampiran,
    );
    expect(r.lampiran.length).toBeGreaterThan(0);
    expect(ledger(w)).toHaveLength(16);
  });

  // PR 8 (the founder, 14 December 2026): only an empty writer's text or
  // a missing appendix holds a report; format is a warning.
  it("a report READY holds (the writer's text is empty) waits for Yasir as report_held, saved, and stays held after Lanjutkan", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l) => ({
      text: /^naskah-\d$/.test(l) ? "(tidak ada temuan lagi)" : J[l],
    });
    const steps = await w.jalankan();
    expect(steps.at(-1)).toMatchObject({
      kind: "failed",
      code: "report_held",
      calls: 0,
    });
    expect(steps.at(-1)?.kind === "failed" && steps.at(-1)).toMatchObject({
      alasan: "laporan ditahan: naskah penulis kosong",
    });
    expect(w.record<{ tahan: string[] }>(JENIS_EMAS.laporan)?.tahan).toEqual([
      "naskah penulis kosong",
    ]);
    expect(w.record<{ status: string }>(JENIS_EMAS.laporan)?.status).toBe(
      "TERHENTI",
    );
    expect(w.record<{ teks: string }>(JENIS_EMAS.isi)?.teks).toBeTruthy();
    await antre(w, "report_held");
    await lanjutkan(w);
    expect(await w.langkah()).toMatchObject({ code: "report_held", calls: 0 });
  });

  it("a report with only format problems is report_done, SIAP DIBACA, its warnings saved", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l) => ({
      text:
        l === "naskah-5"
          ? "## 7. Hal-hal yang belum menjadi prioritas\n\nIklan."
          : J[l],
    });
    expect((await w.jalankan()).at(-1)).toMatchObject({
      kind: "report_done",
      calls: 0,
    });
    expect(
      w.record<{ status: string; kurang: string[]; tahan: string[] }>(
        JENIS_EMAS.laporan,
      ),
    ).toMatchObject({
      status: expect.stringMatching(/^SIAP DIBACA/),
      kurang: expect.arrayContaining(["bagian 6 tidak ada"]),
      tahan: [],
    });
  });

  it("a synthetic order writes its attempts and no ledger row", async () => {
    w = dunia({ mode: "synthetic" });
    await w.siapkan();
    w.jawab = (l) => ({ text: J[l] });
    expect((await w.jalankan()).at(-1)?.kind).toBe("report_done");
    expect(percobaan(w)).toHaveLength(15);
    expect(percobaan(w).every((c) => c.reservasi === null)).toBe(true);
    // No reservation to check: the calls carry none.
    expect(w.dikirim.every((d) => d.call.reserved === undefined)).toBe(true);
    expect(
      w.rows(
        "SELECT id FROM provider_spend WHERE order_id = ?",
        ORDER_SINTETIS,
      ),
    ).toEqual([]);
  });
});

describe("the attempt and its one reservation come before the call", () => {
  it("each call finds its attempt and its reservation already written, at the worst case, and no outcome yet", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l) => ({ text: J[l] });
    const seen: unknown[] = [];
    w.sebelum = (d) => {
      const item = `${d.langkah}#${d.ke}`;
      const coba = w.record<BodyCoba>(JENIS_EMAS.coba, item);
      const row = w.rows<{ status: string; held_units: number }>(
        "SELECT status, held_units FROM provider_spend WHERE id = ?",
        `e:${ORDER_SINTETIS}:${item}`,
      );
      seen.push({
        item,
        coba: !!coba,
        row,
        hasil: !!w.record(JENIS_EMAS.hasil, item),
      });
      expect(row).toEqual([
        { status: "reserved", held_units: usdToUnits(coba!.terburukUsd) },
      ]);
    };
    expect((await w.jalankan()).at(-1)?.kind).toBe("report_done");
    expect(seen).toHaveLength(15);
    for (const s of seen) expect(s).toMatchObject({ coba: true, hasil: false });
  });
});

describe("failures: the worst case is kept, one automatic retry, then Yasir", () => {
  it("a send that fails keeps its reservation at the worst case; the retry on a later step settles to what was billed", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l, ke) =>
      l === "rencana" && ke === 1
        ? { lempar: new Error("Cheaper Inference answered 500.") }
        : { text: J[l] };
    const steps = await w.jalankan(3);
    expect(steps.map((s) => s.calls)).toEqual([0, 1, 1]);
    expect(steps[1].kind === "progress" && steps[1].did).toMatch(
      /^e-hasil rencana#1 \(gagal\)/,
    );
    const h1 = hasil(w, "rencana#1")!;
    const c1 = w.record<BodyCoba>(JENIS_EMAS.coba, "rencana#1")!;
    expect(h1).toMatchObject({
      jawaban: null,
      sebab: "gagal",
      galat: "Error: Cheaper Inference answered 500.",
      biayaUsd: c1.terburukUsd,
      dariTagihan: false,
    });
    expect(ledger(w)).toEqual([
      {
        id: `e:${ORDER_SINTETIS}:rencana#1`,
        status: "reserved",
        held_units: usdToUnits(c1.terburukUsd),
        reserved_units: usdToUnits(c1.terburukUsd),
      },
      {
        id: `e:${ORDER_SINTETIS}:rencana#2`,
        status: "settled",
        held_units: usdToUnits(0.05),
        reserved_units: expect.any(Number),
      },
    ]);
    expect(hasil(w, "rencana#2")).toMatchObject({
      sebab: null,
      biayaUsd: 0.05,
      dariTagihan: true,
    });
  });

  it("an answer with no bill is never called billed: its reservation stays at the worst case (290-N6)", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l) =>
      l === "rencana" ? { text: J[l], tanpaTagihan: true } : { text: J[l] };
    await w.jalankan(3);
    const c = w.record<BodyCoba>(JENIS_EMAS.coba, "rencana#1")!;
    expect(hasil(w, "rencana#1")).toMatchObject({
      sebab: null,
      dariTagihan: false,
      belumTerkirim: false,
      biayaUsd: c.terburukUsd,
    });
    expect(
      w.rows(
        "SELECT status, held_units FROM provider_spend WHERE id = ?",
        `e:${ORDER_SINTETIS}:rencana#1`,
      ),
    ).toEqual([{ status: "reserved", held_units: usdToUnits(c.terburukUsd) }]);
    // The answer is used all the same.
    expect(w.dikirim.at(-1)?.langkah).toBe("temuan-1");
  });

  it("a call refused before any request left the Worker is released to 0, and still counts as a try (290-N6)", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l) =>
      l === "rencana"
        ? { lempar: new CallNotSentError("CHEAPERINFERENCE_API_KEY tidak ada") }
        : { text: J[l] };
    const steps = await w.jalankan();
    expect(steps.map((s) => [s.kind, s.calls])).toEqual([
      ["progress", 0],
      ["progress", 1],
      ["progress", 1],
      ["failed", 0],
    ]);
    expect(steps.at(-1)).toMatchObject({
      code: "emas_gagal_teknis",
      alasan: expect.stringContaining("Panggilan tidak dikirim"),
    });
    for (const item of ["rencana#1", "rencana#2"]) {
      expect(hasil(w, item)).toMatchObject({
        belumTerkirim: true,
        dariTagihan: false,
        biayaUsd: 0,
      });
      expect(
        w.rows(
          "SELECT status, held_units FROM provider_spend WHERE id = ?",
          `e:${ORDER_SINTETIS}:${item}`,
        ),
      ).toEqual([{ status: "settled", held_units: 0 }]);
    }
  });

  it("a call cut twice: one automatic retry on a later step, then the order waits for Yasir; Lanjutkan allows one more try", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l, ke) =>
      l === "rencana" && ke <= 2 ? { text: J[l], cut: true } : { text: J[l] };
    const steps = await w.jalankan(5);
    expect(steps.map((s) => [s.kind, s.calls])).toEqual([
      ["progress", 0],
      ["progress", 1],
      ["progress", 1],
      ["failed", 0],
    ]);
    const tunggu = steps[3];
    expect(tunggu).toMatchObject({ kind: "failed", code: "emas_gagal_teknis" });
    expect(tunggu.kind === "failed" && tunggu.alasan).toMatch(
      /^rencana: gangguan teknis \(jawaban terpotong pada batas keluaran/,
    );
    // Nothing more is sent on its own, however many steps run.
    expect((await w.langkah()).calls).toBe(0);
    // The runner puts it in the queue; Lanjutkan: exactly one more try.
    await antre(w, "emas_gagal_teknis");
    expect(await w.langkah()).toMatchObject({ did: "e-menunggu", calls: 0 });
    await lanjutkan(w);
    const lagi = await w.jalankan();
    expect(lagi.at(-1)?.kind).toBe("report_done");
    expect(w.dikirim.filter((d) => d.langkah === "rencana")).toHaveLength(3);
  });

  it("after Lanjutkan, a third failure waits again: one try per Lanjutkan", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l) =>
      l === "rencana"
        ? {
            lempar: Object.assign(new Error("aborted"), {
              name: "TimeoutError",
            }),
            ms: 240_000,
          }
        : { text: J[l] };
    const steps = await w.jalankan(5);
    expect(steps.at(-1)).toMatchObject({
      kind: "failed",
      code: "emas_gagal_teknis",
    });
    expect(hasil(w, "rencana#1")).toMatchObject({
      waktuHabis: true,
      lewatTarget: true,
    });
    await antre(w, "emas_gagal_teknis");
    await lanjutkan(w);
    const lagi = await w.jalankan(3);
    expect(lagi.map((s) => [s.kind, s.calls])).toEqual([
      ["progress", 1],
      ["failed", 0],
    ]);
    expect(w.dikirim.filter((d) => d.langkah === "rencana")).toHaveLength(3);
  });

  it("a correction that fails twice does not stop the run: the report says so, as the runner did", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l) =>
      l === "koreksi-lembar" ? { text: "bukan pasangan" } : { text: J[l] };
    const steps = await w.jalankan();
    expect(steps.at(-1)?.kind).toBe("report_done");
    expect(
      w.dikirim.filter((d) => d.langkah === "koreksi-lembar"),
    ).toHaveLength(2);
    const laporan = w.record<{ peringatan: string[]; koreksiJalan: boolean }>(
      JENIS_EMAS.laporan,
    );
    expect(laporan?.koreksiJalan).toBe(false);
    expect(laporan?.peringatan.join("\n")).toMatch(
      /^KOREKSI LEMBAR TIDAK JALAN: koreksi-lembar: gangguan teknis \(jawaban tidak terbaca\)/m,
    );
  });

  it("a Lanjutkan for a later call never opens again a correction whose failure stood", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l, ke) =>
      l === "koreksi-lembar"
        ? { text: "bukan pasangan" }
        : l === "naskah-2" && ke <= 2
          ? { text: J[l], cut: true }
          : { text: J[l] };
    const steps = await w.jalankan();
    expect(steps.at(-1)).toMatchObject({ code: "emas_gagal_teknis" });
    expect(steps.at(-1)?.kind === "failed" && steps.at(-1)).toMatchObject({
      alasan: expect.stringMatching(/^naskah-2: /),
    });
    await antre(w, "emas_gagal_teknis");
    await lanjutkan(w);
    const lagi = await w.jalankan();
    expect(lagi[0]).toMatchObject({ calls: 1 });
    expect(w.dikirim.at(-(lagi.length - 1))?.langkah).toBe("naskah-2");
    expect(lagi.at(-1)?.kind).toBe("report_done");
    expect(
      w.dikirim.filter((d) => d.langkah === "koreksi-lembar"),
    ).toHaveLength(2);
    expect(w.dikirim.filter((d) => d.langkah === "naskah-2")).toHaveLength(3);
    expect(
      w.record<{ peringatan: string[] }>(JENIS_EMAS.laporan)?.peringatan[0],
    ).toMatch(/^KOREKSI LEMBAR TIDAK JALAN/);
  });

  it("a Lanjutkan for a hold the runner placed itself never sends again a correction whose failure stood (290-N1)", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l, ke) =>
      l === "koreksi-lembar"
        ? ke === 2
          ? { gantung: true }
          : ke === 4
            ? { text: J[l] }
            : { text: "bukan pasangan" }
        : { text: J[l] };
    // The material, the seven investigator calls, koreksi-lembar#1
    // unreadable; #2 is in flight when its worker dies.
    expect((await w.jalankan(9)).map((s) => s.calls)).toEqual([
      0, 1, 1, 1, 1, 1, 1, 1, 1,
    ]);
    expect(await w.langkahGantung()).toMatchObject({
      langkah: "koreksi-lembar",
      ke: 2,
    });
    w.majukan(400_000);
    expect(await w.langkah()).toMatchObject({ code: "emas_tak_pasti" });
    await antre(w, "emas_tak_pasti");
    await lanjutkan(w);
    // #3 is unreadable: the correction stands, and the run goes on.
    expect(await w.langkah()).toMatchObject({ kind: "progress", calls: 1 });
    expect(w.dikirim.at(-1)).toMatchObject({
      langkah: "koreksi-lembar",
      ke: 3,
    });
    await w.langkah();
    await w.langkah();
    expect(w.dikirim.slice(-2).map((d) => d.langkah)).toEqual([
      "naskah-1",
      "naskah-2",
    ]);
    // The runner holds the order itself (six thrown steps, or the
    // deadline): it writes no wait of the step's.
    await antre(w, "clinic_step_failed");
    await lanjutkan(w);
    const lagi = await w.jalankan();
    expect(
      w.dikirim.filter((d) => d.langkah === "koreksi-lembar"),
    ).toHaveLength(3);
    expect(w.dikirim.at(-(lagi.length - 1))?.langkah).toBe("naskah-3");
    expect(lagi.at(-1)?.kind).toBe("report_done");
    expect(
      w.record<{ peringatan: string[] }>(JENIS_EMAS.laporan)?.peringatan[0],
    ).toMatch(/^KOREKSI LEMBAR TIDAK JALAN/);
  });

  it("a call past 192 seconds is flagged, never failed", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l) => ({ text: J[l], ms: l === "temuan-1" ? 200_000 : 30_000 });
    expect((await w.jalankan()).at(-1)?.kind).toBe("report_done");
    expect(hasil(w, "temuan-1#1")).toMatchObject({
      sebab: null,
      lewatTarget: true,
      ms: 200_000,
    });
    expect(hasil(w, "rencana#1")).toMatchObject({ lewatTarget: false });
    const laporan = w.record<{
      panggilan: Array<{ langkah: string; lewatTarget: boolean }>;
    }>(JENIS_EMAS.laporan);
    expect(
      laporan?.panggilan.filter((p) => p.lewatTarget).map((p) => p.langkah),
    ).toEqual(["temuan-1"]);
  });
});

describe("a worker that dies after sending: uncertain, and Yasir decides", () => {
  it("an attempt with no outcome keeps its worst case, is marked uncertain and is never sent again until Lanjutkan", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l, ke) =>
      l === "temuan-1" && ke === 1 ? { gantung: true } : { text: J[l] };
    // The material and the plan.
    expect((await w.jalankan(2)).map((s) => s.calls)).toEqual([0, 1]);
    // The worker that sends temuan-1 never comes back.
    expect((await w.langkahGantung()).langkah).toBe("temuan-1");
    w.majukan(400_000);
    // The next worker finds the attempt with no outcome.
    const next = await w.langkah();
    expect(next).toMatchObject({
      kind: "failed",
      code: "emas_tak_pasti",
      calls: 0,
    });
    const c = w.record<BodyCoba>(JENIS_EMAS.coba, "temuan-1#1")!;
    expect(w.record(JENIS_EMAS.ragu, "temuan-1#1")).toMatchObject({
      terburukUsd: c.terburukUsd,
    });
    expect(
      w.rows(
        "SELECT status, held_units FROM provider_spend WHERE id = ?",
        `e:${ORDER_SINTETIS}:temuan-1#1`,
      ),
    ).toEqual([{ status: "reserved", held_units: usdToUnits(c.terburukUsd) }]);
    // Never resent on its own.
    expect((await w.langkah()).calls).toBe(0);
    await antre(w, "emas_tak_pasti");
    await lanjutkan(w);
    const lagi = await w.jalankan();
    expect(lagi[0]).toMatchObject({ calls: 1 });
    expect(lagi.at(-1)?.kind).toBe("report_done");
    expect(w.dikirim.filter((d) => d.langkah === "temuan-1")).toHaveLength(2);
    expect(hasil(w, "temuan-1#2")).toMatchObject({ sebab: null });
  });

  /** The test database, with one write made to fail: the statement
   * `gagalkan` picks throws when the batch runs it, and D1 rolls the whole
   * batch back. */
  const dbGagal = (gagalkan: (sql: string, v: unknown[]) => boolean) => {
    let sekali = true;
    return {
      prepare(sql: string) {
        const st = w.db.prepare(sql);
        return {
          bind(...v: unknown[]) {
            const b = st.bind(...v);
            if (!sekali || !gagalkan(sql, v)) return b;
            sekali = false;
            const gagal = () => {
              throw new Error("D1 tidak tersedia");
            };
            return { ...b, run: async () => gagal(), runSync: gagal };
          },
        };
      },
      batch: w.db.batch.bind(w.db),
    };
  };
  const tidakPasti = async (w: Dunia, db: ReturnType<typeof dbGagal>) => {
    await expect(w.langkah({ ...w.deps(), db })).rejects.toThrow(
      "D1 tidak tersedia",
    );
    expect(w.dikirim.at(-1)?.langkah).toBe("temuan-1");
    // Neither the answer nor its settling was written.
    expect(hasil(w, "temuan-1#1")).toBeNull();
    const c = w.record<BodyCoba>(JENIS_EMAS.coba, "temuan-1#1")!;
    expect(
      w.rows(
        "SELECT status, held_units FROM provider_spend WHERE id = ?",
        `e:${ORDER_SINTETIS}:temuan-1#1`,
      ),
    ).toEqual([{ status: "reserved", held_units: usdToUnits(c.terburukUsd) }]);
    expect(await w.langkah()).toMatchObject({
      code: "emas_tak_pasti",
      calls: 0,
    });
  };

  it("an answer that came back but could not be saved (the database failed): the step throws, the reservation stays at the worst case, and the next step waits", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l) => ({ text: J[l] });
    await w.jalankan(2);
    await tidakPasti(
      w,
      dbGagal((_sql, v) => v[1] === JENIS_EMAS.hasil),
    );
  });

  it("the answer and its bill are one write: when the settling fails, the answer is not saved either (Astra on #290, point 3)", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l) => ({ text: J[l] });
    await w.jalankan(2);
    await tidakPasti(
      w,
      dbGagal((sql) => sql.includes("SET status = 'settled'")),
    );
  });
});

describe("every named refusal of the case makes the order wait, before any call", () => {
  const nothingSent = (w: Dunia) => {
    expect(w.dikirim).toEqual([]);
    expect(percobaan(w)).toEqual([]);
    expect(ledger(w)).toEqual([]);
  };

  it("a record saved cut (BuktiTerpotongError)", async () => {
    w = dunia({
      ubah: (jenis, rows) =>
        jenis === "recipe-page"
          ? rows.map((r, i) =>
              i === 0
                ? {
                    ...r,
                    body: JSON.stringify({
                      cut: true,
                      start: r.body.slice(0, 50),
                    }),
                  }
                : r,
            )
          : rows,
    });
    await w.siapkan();
    const [r] = await w.jalankan();
    expect(r).toMatchObject({ kind: "failed", code: "emas_bukti_terpotong" });
    expect(r.kind === "failed" && r.alasan).toMatch(/tersimpan terpotong/);
    expect(
      w.rows("SELECT body FROM clinic_records WHERE kind = 'e-tunggu'").length,
    ).toBe(1);
    nothingSent(w);
  });

  it("a frozen case that changed (FrozenCaseError)", async () => {
    w = dunia();
    await w.siapkan();
    w.d1.query(
      "UPDATE clinic_records SET body = '[]' WHERE order_id = ? AND kind = 'profiles'",
      ORDER_SINTETIS,
    );
    const [r] = await w.jalankan();
    expect(r).toMatchObject({ kind: "failed", code: "case_changed" });
    nothingSent(w);
  });

  it("no name forms record (TanpaBentukNamaError)", async () => {
    w = dunia({ ubah: (jenis, rows) => (jenis === "name-forms" ? [] : rows) });
    await w.siapkan();
    const [r] = await w.jalankan();
    expect(r).toMatchObject({ kind: "failed", code: "emas_tanpa_bentuk_nama" });
    nothingSent(w);
  });

  it("no frozen case at all", async () => {
    w = dunia();
    await w.siapkan();
    w.d1.query(
      "DELETE FROM clinic_records WHERE order_id = ? AND kind = 'case-frozen'",
      ORDER_SINTETIS,
    );
    const [r] = await w.jalankan();
    expect(r).toMatchObject({ kind: "failed", code: "emas_kasus" });
    nothingSent(w);
  });
});

describe("what CI did not see (review 290-N5)", () => {
  it("an uncertain attempt is a used try: after Lanjutkan the call gets one more send, then the order waits", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l, ke) =>
      l === "temuan-1"
        ? ke === 1
          ? { gantung: true }
          : { lempar: new Error("Cheaper Inference answered 500.") }
        : { text: J[l] };
    await w.jalankan(2);
    expect(await w.langkahGantung()).toMatchObject({
      langkah: "temuan-1",
      ke: 1,
    });
    w.majukan(400_000);
    expect(await w.langkah()).toMatchObject({ code: "emas_tak_pasti" });
    await antre(w, "emas_tak_pasti");
    await lanjutkan(w);
    const lagi = await w.jalankan(5);
    expect(lagi.map((s) => [s.kind, s.calls])).toEqual([
      ["progress", 1],
      ["failed", 0],
    ]);
    expect(lagi[1]).toMatchObject({ code: "emas_gagal_teknis" });
    expect(w.dikirim.filter((d) => d.langkah === "temuan-1")).toHaveLength(2);
  });

  it("the saved-answer key holds the step, the prompt's fingerprint, the fixed settings and the build", async () => {
    const setelan = {
      model: MODEL_PERAN.penyelidik,
      klien: "analyst" as const,
      effort: null,
      stream: null,
      timeoutMs: 240_000,
    };
    const dasar = { langkah: "rencana", sidik: "a", build: "b", setelan };
    const k = await kunciJawaban(dasar);
    expect(k).toMatch(/^[0-9a-f]{64}$/);
    for (const lain of [
      { ...dasar, langkah: "temuan-1" },
      { ...dasar, sidik: "c" },
      { ...dasar, build: "d" },
      { ...dasar, setelan: { ...setelan, model: "lain" } },
      { ...dasar, setelan: { ...setelan, klien: "chat" as const } },
      { ...dasar, setelan: { ...setelan, effort: "low" } },
      { ...dasar, setelan: { ...setelan, stream: true as const } },
      { ...dasar, setelan: { ...setelan, timeoutMs: 1 } },
    ])
      expect(await kunciJawaban(lain)).not.toBe(k);
  });

  it.each([
    ["made for another prompt", { sidik: "0".repeat(64) }],
    ["made with other settings", { model: "lain" }],
  ])(
    "a saved attempt %s makes the order wait, and its answer is never used",
    async (_name, ubah) => {
      w = dunia();
      await w.siapkan();
      w.jawab = (l) => ({ text: J[l] });
      expect((await w.jalankan(2)).map((s) => s.calls)).toEqual([0, 1]);
      const c = w.record<BodyCoba>(JENIS_EMAS.coba, "rencana#1")!;
      const kunci = await kunciJawaban({
        langkah: "rencana",
        sidik: "sidik" in ubah ? ubah.sidik : c.sidik,
        build: c.build,
        setelan: {
          ...c.setelan,
          ...("model" in ubah ? { model: ubah.model } : {}),
        },
      });
      expect(kunci).not.toBe(c.kunci);
      w.d1.query(
        "UPDATE clinic_records SET body = json_set(body, '$.kunci', ?) WHERE order_id = ? AND kind = 'e-coba' AND item = 'rencana#1'",
        kunci,
        ORDER_SINTETIS,
      );
      const r = await w.langkah();
      expect(r).toMatchObject({
        kind: "failed",
        code: "emas_sidik_beda",
        calls: 0,
      });
      expect(r.kind === "failed" && r.alasan).toMatch(
        /untuk langkah rencana \(percobaan 1\) /,
      );
    },
  );
});

describe("the build pin", () => {
  it("another build waits for Yasir, before any call; so does no build id; an approved build starts the calls again, reading nothing of the old build", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l) => ({ text: J[l] });
    expect((await w.jalankan(3)).map((s) => s.calls)).toEqual([0, 1, 1]);
    expect(w.record(JENIS_EMAS.build)).toEqual({ build: "a".repeat(40) });
    w.build = BUILD_B;
    const beda = await w.langkah();
    expect(beda).toMatchObject({
      kind: "failed",
      code: "emas_build_beda",
      calls: 0,
    });
    // The note names both builds short, as "versi mesin"; the full ids are
    // saved beside it.
    expect(beda.kind === "failed" && beda.alasan).toBe(
      `Pesanan ini diterima di versi mesin ${BUILD_A.slice(0, 7)}, tetapi mesin sekarang berjalan di versi ${BUILD_B.slice(0, 7)}. Pesanan hanya berlanjut di versi asalnya, atau di versi baru yang Anda setujui.`,
    );
    expect(tungguTerakhir(w)).toMatchObject({
      code: "emas_build_beda",
      build: { asal: BUILD_A, berjalan: BUILD_B },
    });
    w.build = null;
    expect(await w.langkah()).toMatchObject({
      code: "emas_tanpa_build",
      calls: 0,
    });
    // The original build goes on where it stopped.
    w.build = "a".repeat(40);
    expect(await w.langkah()).toMatchObject({ kind: "progress", calls: 1 });
    expect(w.dikirim.at(-1)?.langkah).toBe("temuan-2");
    // Yasir approves the new build: its calls start over (no answer is
    // read across builds), still one a step.
    await setujuiBuild(w.db, {
      orderId: ORDER_SINTETIS,
      build: BUILD_B,
      now: w.now(),
    });
    w.build = BUILD_B;
    // The new build hashes its own material first, then calls.
    expect(await w.langkah()).toMatchObject({ did: "e-bahan", calls: 0 });
    expect(await w.langkah()).toMatchObject({ kind: "progress", calls: 1 });
    expect(w.dikirim.at(-1)).toMatchObject({ langkah: "rencana", ke: 2 });
    expect(w.record<BodyCoba>(JENIS_EMAS.coba, "rencana#2")?.build).toBe(
      BUILD_B,
    );
  });
});

describe("the USD 10 cap", () => {
  const spent = async (w: Dunia, usd: number) =>
    w.db
      .prepare(
        `INSERT INTO provider_spend (id, day, status, provider, stage, reserved_units,
           held_units, created_at, kind, order_id, test)
         VALUES ('data', '2026-12-01', 'settled', 'dataforseo', 'observation', ?1, ?1, ?2,
                 'order_call', ?3, 1)`,
      )
      .bind(usdToUnits(usd), MULAI_SINTETIS, ORDER_SINTETIS)
      .run();

  it("a call whose worst case would pass it is refused before anything is written or sent", async () => {
    w = dunia();
    await w.siapkan();
    await spent(w, 9.9);
    const steps = await w.jalankan();
    expect(steps.map((s) => s.kind)).toEqual(["progress", "failed"]);
    expect(steps[1]).toMatchObject({ code: "emas_batas", calls: 0 });
    expect(steps[1].kind === "failed" && steps[1].alasan).toMatch(
      /^Langkah rencana bisa memakan biaya sampai USD \d+\.\d\d, sedangkan pesanan ini sudah memakai USD 9\.90\. Jumlahnya melewati batas USD 10\.00, jadi langkah itu tidak dijalankan\.$/,
    );
    // The exact amounts are saved beside the note.
    expect(tungguTerakhir(w)).toMatchObject({
      code: "emas_batas",
      langkah: "rencana",
      terpakaiUsd: 9.9,
    });
    expect(tungguTerakhir(w).terburukUsd).toBeGreaterThan(0.1);
    expect(percobaan(w)).toEqual([]);
    expect(ledger(w).map((r) => r.id)).toEqual(["data"]);
  });

  it("the ledger itself holds the cap, whatever the order's hold: a hold Lanjutkan raised does not raise it", async () => {
    w = dunia({ holdUsd: 20 });
    await w.siapkan();
    await spent(w, 9.9);
    expect(await w.langkah()).toMatchObject({ did: "e-bahan" });
    // The step's own check refuses first ...
    expect(await w.langkah()).toMatchObject({ code: "emas_batas", calls: 0 });
    // ... and the ledger's conditional insert refuses too.
    const coba: BodyCoba = {
      langkah: "rencana",
      peran: "penyelidik",
      nomor: 1,
      build: "a".repeat(40),
      kunci: "k",
      sidik: "s",
      sidikTeks: { system: null, cached: null, user: "u" },
      masuk: 1,
      tembolok: false,
      setelan: {
        model: MODEL_PERAN.penyelidik,
        klien: "analyst",
        stream: null,
        effort: null,
        maxTokens: 1,
        timeoutMs: 240_000,
        cacheWarm: false,
      },
      terburukUsd: 0.2,
      reservasi: `e:${ORDER_SINTETIS}:rencana#1`,
    };
    expect(
      await tulisPercobaan(w.db, {
        orderId: ORDER_SINTETIS,
        live: true,
        provider: "anthropic",
        coba,
        now: w.now(),
      }),
    ).toEqual({ ok: false, sebab: "uang", terpakaiUsd: 9.9 });
    expect(percobaan(w)).toEqual([]);
    expect(ledger(w).map((r) => r.id)).toEqual(["data"]);
    // Under the cap it is written, both or neither, once.
    expect(
      await tulisPercobaan(w.db, {
        orderId: ORDER_SINTETIS,
        live: true,
        provider: "anthropic",
        coba: { ...coba, terburukUsd: 0.1 },
        now: w.now(),
      }),
    ).toEqual({ ok: true });
    await expect(
      tulisPercobaan(w.db, {
        orderId: ORDER_SINTETIS,
        live: true,
        provider: "anthropic",
        coba: { ...coba, terburukUsd: 0.01 },
        now: new Date(w.now().getTime() + 1),
      }),
    ).rejects.toThrow();
    expect(ledger(w).map((r) => r.id)).toEqual([
      "data",
      `e:${ORDER_SINTETIS}:rencana#1`,
    ]);
    expect(percobaan(w)).toHaveLength(1);
    expect(BATAS_ORDER_EMAS_USD).toBe(10);
  });
});

describe("saved answers are read back with how they ended", () => {
  it("a plan saved cut is judged cut, though its text alone would pass", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l) =>
      l === "rencana" ? { text: J[l], cut: true } : { text: J[l] };
    const steps = await w.jalankan();
    expect(steps.at(-1)).toMatchObject({ code: "emas_gagal_teknis" });
    expect(rencanaSah(J.rencana)).toBe(true);
    const saved = hasil(w, "rencana#2")!;
    expect(saved.jawaban).toEqual({
      text: J.rencana,
      cut: true,
      meta: {
        model: "palsu",
        inputTokens: 1_000,
        outputTokens: 500,
        stop: "end_turn",
      },
    });
    expect(saved.sebab).toBe("terpotong");
    // Fed back as saved, the sequence judges it cut; as text alone it
    // would have used it.
    const k = await kasus(w);
    const list: Percobaan[] = ["rencana#1", "rencana#2"].map((item, i) => ({
      item,
      coba: w.record<BodyCoba>(JENIS_EMAS.coba, item)!,
      cobaAt: "",
      hasil: hasil(w, item),
      hasilAt: `2026-12-02T03:0${i}:00.000Z`,
      hasilUrut: i + 1,
      raguAt: null,
    }));
    const h = urutanEmas({
      kasus: k,
      jawab: (l) =>
        l.panggilan.langkah === "rencana"
          ? jawabanUntuk(l, list, null)
          : undefined,
    });
    expect(h.berhenti).toBe("rencana");
    expect(h.gagal[0].sebab).toBe("terpotong");
    const polos = urutanEmas({
      kasus: k,
      jawab: (l) => (l.panggilan.langkah === "rencana" ? J.rencana : undefined),
    });
    expect(polos.rencana).toBe(J.rencana);
  });

  it("a writer's stream that closed with no finish reason is judged unfinished, fresh and read back", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l) =>
      l === "naskah-1" ? { text: J[l], stop: null } : { text: J[l] };
    const steps = await w.jalankan();
    expect(steps.at(-1)).toMatchObject({ code: "emas_gagal_teknis" });
    expect(steps.at(-1)?.kind === "failed" && steps.at(-1)).toMatchObject({
      alasan: expect.stringMatching(
        /^naskah-1: gangguan teknis \(aliran jawaban berakhir tanpa tanda selesai/,
      ),
    });
    expect(hasil(w, "naskah-1#1")).toMatchObject({
      sebab: "putus",
      jawaban: { meta: { stop: null } },
    });
    expect(w.dikirim.filter((d) => d.langkah === "naskah-1")).toHaveLength(2);
  });

  it("a step after a restart reads every answer saved so far, with its finish metadata, and sends only the next call", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l) => ({ text: J[l] });
    await w.jalankan(6);
    const sent = w.dikirim.length;
    // A new worker: new clients, nothing in memory.
    const r = await w.langkah(w.deps());
    expect(r.calls).toBe(1);
    expect(w.dikirim.length).toBe(sent + 1);
    const k = await kasus(w);
    expect(teks(w.dikirim.at(-1)!)).toBe(
      jalurBayar(k, (l) => J[l]).prompts[sent].teks,
    );
  });
});

describe("time", () => {
  it("Astra's numbers: 240 seconds a call, 300 a step (the runner's clinic step), a 330-second lease, a flag past 192", () => {
    expect(WAKTU_EMAS.panggilanMs).toBe(240_000);
    expect(WAKTU_EMAS.langkahMs).toBe(CLINIC_STEP_MS);
    // The lease the runner claims for a clinic step: its step and its
    // slack (`claimOrderLease` with `stepMs + LEASE_SLACK_MS`).
    expect(WAKTU_EMAS.sewaMs).toBe(CLINIC_STEP_MS + LEASE_SLACK_MS);
    expect(WAKTU_EMAS.sewaMs).toBe(330_000);
    // A call starts only when it and the step's D1 work end inside the
    // step, so inside the lease.
    expect(WAKTU_EMAS.panggilanMs + WAKTU_EMAS.sisaMs).toBeLessThanOrEqual(
      WAKTU_EMAS.langkahMs,
    );
    expect(WAKTU_EMAS.targetMs).toBe(192_000);
  });

  it("a call that could not end inside the step waits for the next step, unsent and unrecorded", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l) => ({ text: J[l] });
    await w.langkah();
    const t0 = w.now();
    let first = true;
    const deps = {
      ...w.deps(),
      now: () => {
        if (first) {
          first = false;
          return t0;
        }
        return new Date(t0.getTime() + 100_000);
      },
    };
    expect(await w.langkah(deps)).toMatchObject({ did: "e-tunda", calls: 0 });
    expect(percobaan(w)).toEqual([]);
  });

  it("the material in the cache cools after 50 minutes: the next investigator call writes it again", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l) => ({ text: J[l] });
    await w.jalankan(2);
    w.majukan(51 * 60_000);
    await w.langkah();
    expect(w.dikirim.map((d) => d.call.cacheWarm)).toEqual([false, false]);
    w.majukan(10 * 60_000);
    await w.langkah();
    expect(w.dikirim.at(-1)?.call.cacheWarm).toBe(true);
  });
});

describe("the second review (290b)", () => {
  const baris = (w: Dunia, item: string) =>
    w.rows<{ status: string; held_units: number }>(
      "SELECT status, held_units FROM provider_spend WHERE id = ?",
      `e:${ORDER_SINTETIS}:${item}`,
    );

  it("a bill above its attempt's ceiling is booked whole, and the order waits until a Lanjutkan after it (290b-N1, probe P2)", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l) =>
      l === "rencana" ? { text: J[l], costUsd: 2 } : { text: J[l] };
    await w.langkah(); // the material
    const r = await w.langkah();
    const c = w.record<BodyCoba>(JENIS_EMAS.coba, "rencana#1")!;
    expect(c.terburukUsd).toBeLessThan(2);
    expect(r).toMatchObject({
      kind: "failed",
      code: "emas_lewat_plafon",
      calls: 1,
    });
    expect(r.kind === "failed" && r.alasan).toMatch(
      /^Penyedia menagih USD 2\.00 untuk langkah rencana \(percobaan 1\), di atas batas atas USD \d+\.\d\d yang dicadangkan untuknya\. .* sesudah Anda menekan Lanjutkan\.$/,
    );
    expect(tungguTerakhir(w)).toMatchObject({
      code: "emas_lewat_plafon",
      tagihanUsd: 2,
    });
    expect(hasil(w, "rencana#1")).toMatchObject({
      sebab: null,
      dariTagihan: true,
      biayaUsd: 2,
      lewatPlafon: true,
    });
    // Booked whole: the real bill, not the ceiling.
    expect(baris(w, "rencana#1")).toEqual([
      { status: "settled", held_units: usdToUnits(2) },
    ]);
    // Until a Lanjutkan after it, every step waits again, and sends nothing.
    expect(await w.langkah()).toMatchObject({
      code: "emas_lewat_plafon",
      calls: 0,
    });
    await antre(w, "emas_lewat_plafon");
    await lanjutkan(w);
    expect(await w.langkah()).toMatchObject({ kind: "progress", calls: 1 });
    expect(w.dikirim.at(-1)?.langkah).toBe("temuan-1");
    // A bill at or under its ceiling is not flagged.
    expect(hasil(w, "temuan-1#1")?.lewatPlafon).toBe(false);
  });

  it("a late answer of an uncertain attempt, saved after its retry was used, does not change the answer the order went on with (290b-N4, probe P3)", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l, ke) =>
      l === "rencana" && ke === 1 ? { gantung: true } : { text: J[l] };
    await w.langkah(); // the material
    await w.langkahGantung(); // rencana#1 in flight; its worker dies
    w.majukan(400_000);
    expect(await w.langkah()).toMatchObject({ code: "emas_tak_pasti" });
    await antre(w, "emas_tak_pasti");
    await lanjutkan(w);
    // rencana#2 answers; two more calls are made on that plan.
    expect((await w.jalankan(3)).map((s) => s.calls)).toEqual([1, 1, 1]);
    expect(w.dikirim.map((d) => `${d.langkah}#${d.ke}`)).toEqual([
      "rencana#1",
      "rencana#2",
      "temuan-1#1",
      "temuan-2#1",
    ]);
    // Then the first worker's answer is saved after all: another plan,
    // usable on its own.
    const lain = J.rencana.replace("Temuan 1.", "Temuan 1. (versi lain)");
    expect(lain).not.toBe(J.rencana);
    expect(rencanaSah(lain)).toBe(true);
    const c1 = w.record<BodyCoba>(JENIS_EMAS.coba, "rencana#1")!;
    await simpanHasil(w.db, {
      orderId: ORDER_SINTETIS,
      live: true,
      now: w.now(),
      hasil: {
        langkah: "rencana",
        nomor: 1,
        build: c1.build,
        kunci: c1.kunci,
        jawaban: {
          text: lain,
          cut: false,
          meta: {
            model: "palsu",
            inputTokens: 1,
            outputTokens: 1,
            stop: "end_turn",
          },
        },
        sebab: null,
        galat: null,
        waktuHabis: false,
        biayaUsd: 0.05,
        dariTagihan: true,
        belumTerkirim: false,
        lewatPlafon: false,
        ms: 500_000,
        lewatTarget: true,
      },
    });
    // The order goes on with rencana#2's plan: the next prompt is the
    // module's on the answers it already used.
    const r = await w.langkah();
    expect(r).toMatchObject({ kind: "progress", calls: 1 });
    const k = await kasus(w);
    expect(teks(w.dikirim.at(-1)!)).toBe(
      jalurBayar(k, (l) => J[l]).prompts[3].teks,
    );
  });

  it("a normal run, retries included, saves at most one usable answer a call: the choice by save order changes nothing there", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l, ke) =>
      ke === 1 && (l === "rencana" || l === "naskah-2")
        ? { text: J16[l], cut: true }
        : { text: J16[l] };
    expect((await w.jalankan()).at(-1)?.kind).toBe("report_done");
    const usable = w.rows<{ langkah: string; n: number }>(
      `SELECT json_extract(body, '$.langkah') AS langkah, COUNT(*) AS n
       FROM clinic_records WHERE kind = 'e-hasil'
         AND json_extract(body, '$.sebab') IS NULL
       GROUP BY langkah`,
    );
    expect(usable).toHaveLength(16);
    expect(usable.every((u) => u.n === 1)).toBe(true);
    // The body is the one made on the usable answers.
    const k = await kasus(w);
    const h = urutanEmas({ kasus: k, jawab: (l) => J16[l.panggilan.langkah] });
    const r = rakitLaporan(k, h.suntingan!.teks, h.gambar!.id, h.catatanNaskah);
    expect(w.record<{ teks: string }>(JENIS_EMAS.isi)?.teks).toBe(r.isi);
  });

  it("the attempt and its reservation are one batch: when the attempt cannot be written, no ledger row and nothing sent (290b-N3, probe P4)", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l) => ({ text: J[l] });
    await w.langkah(); // the material
    let sekali = true;
    const db = {
      prepare(sql: string) {
        const st = w.db.prepare(sql);
        return {
          bind(...v: unknown[]) {
            const b = st.bind(...v);
            if (!sekali || v[1] !== JENIS_EMAS.coba) return b;
            sekali = false;
            const gagal = () => {
              throw new Error("D1 tidak tersedia");
            };
            return { ...b, run: async () => gagal(), runSync: gagal };
          },
        };
      },
      batch: w.db.batch.bind(w.db),
    };
    await expect(w.langkah({ ...w.deps(), db })).rejects.toThrow(
      "D1 tidak tersedia",
    );
    expect(ledger(w)).toEqual([]);
    expect(w.dikirim).toHaveLength(0);
    expect(w.record(JENIS_EMAS.coba, "rencana#1")).toBeNull();
    // The next step makes attempt 1, as if nothing had happened.
    expect(await w.langkah()).toMatchObject({ kind: "progress", calls: 1 });
    expect(w.record(JENIS_EMAS.coba, "rencana#1")).not.toBeNull();
  });

  it("a writer answer with no bill, and an empty cut one, keep their ceilings at the step (290b-N3)", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l, ke) =>
      l === "naskah-1"
        ? { text: J[l], tanpaTagihan: true }
        : l === "naskah-2" && ke === 1
          ? {
              lempar: new EmptyCutAnswerError(
                0.05,
                {
                  model: "palsu",
                  inputTokens: 1_000,
                  outputTokens: 500,
                  stop: "length",
                },
                false,
              ),
            }
          : { text: J[l] };
    expect((await w.jalankan()).at(-1)?.kind).toBe("report_done");
    for (const item of ["naskah-1#1", "naskah-2#1"]) {
      const c = w.record<BodyCoba>(JENIS_EMAS.coba, item)!;
      expect(c.peran).toBe("penulis");
      expect(hasil(w, item)).toMatchObject({
        dariTagihan: false,
        belumTerkirim: false,
        lewatPlafon: false,
        biayaUsd: c.terburukUsd,
      });
      expect(baris(w, item)).toEqual([
        { status: "reserved", held_units: usdToUnits(c.terburukUsd) },
      ]);
    }
    expect(hasil(w, "naskah-1#1")?.sebab).toBeNull();
    expect(hasil(w, "naskah-2#1")).toMatchObject({
      sebab: "terpotong",
      jawaban: { text: "", cut: true },
    });
    expect(w.dikirim.filter((d) => d.langkah === "naskah-2")).toHaveLength(2);
  });

  it("an attempt in flight under an earlier build is found under an approved new one: uncertain, and the order waits (290b-N3)", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l) => (l === "temuan-1" ? { gantung: true } : { text: J[l] });
    await w.jalankan(2); // the material and the plan, under build A
    expect((await w.langkahGantung()).langkah).toBe("temuan-1");
    w.majukan(400_000);
    w.build = BUILD_B;
    await setujuiBuild(w.db, {
      orderId: ORDER_SINTETIS,
      build: BUILD_B,
      now: w.now(),
    });
    const r = await w.langkah();
    expect(r).toMatchObject({
      kind: "failed",
      code: "emas_tak_pasti",
      calls: 0,
    });
    expect(r.kind === "failed" && r.alasan).toMatch(
      /^Langkah temuan-1 \(percobaan 1\) tercatat tanpa hasil\. /,
    );
    const c = w.record<BodyCoba>(JENIS_EMAS.coba, "temuan-1#1")!;
    expect(c.build).not.toBe(BUILD_B);
    expect(baris(w, "temuan-1#1")).toEqual([
      { status: "reserved", held_units: usdToUnits(c.terburukUsd) },
    ]);
  });
});

describe("a known bill on an unusable response (Astra on #290, third look, point 5)", () => {
  it("is booked and settled as billed, and the call is tried again; without a bill the ceiling is kept", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l, ke) =>
      l === "naskah-1" && ke === 1
        ? {
            lempar: new BilledResponseError(
              "Cheaper Inference answered 500.",
              0.02,
              true,
            ),
          }
        : l === "naskah-2" && ke === 1
          ? {
              lempar: new BilledResponseError(
                "Cheaper Inference answered 400.",
                0,
                false,
              ),
            }
          : { text: J[l] };
    expect((await w.jalankan()).at(-1)?.kind).toBe("report_done");
    expect(hasil(w, "naskah-1#1")).toMatchObject({
      jawaban: null,
      sebab: "gagal",
      dariTagihan: true,
      biayaUsd: 0.02,
      lewatPlafon: false,
    });
    const c2 = w.record<BodyCoba>(JENIS_EMAS.coba, "naskah-2#1")!;
    expect(hasil(w, "naskah-2#1")).toMatchObject({
      dariTagihan: false,
      biayaUsd: c2.terburukUsd,
    });
    const baris = (item: string) =>
      w.rows<{ status: string; held_units: number }>(
        "SELECT status, held_units FROM provider_spend WHERE id = ?",
        `e:${ORDER_SINTETIS}:${item}`,
      );
    expect(baris("naskah-1#1")).toEqual([
      { status: "settled", held_units: usdToUnits(0.02) },
    ]);
    expect(baris("naskah-2#1")).toEqual([
      { status: "reserved", held_units: usdToUnits(c2.terburukUsd) },
    ]);
    expect(w.dikirim.filter((d) => d.langkah === "naskah-1")).toHaveLength(2);
  });

  it("a stream that timed out after its bill: the bill is booked, and the attempt is marked as ended by its time limit", async () => {
    w = dunia();
    await w.siapkan();
    const habis = Object.assign(new Error("The operation timed out."), {
      name: "TimeoutError",
    });
    w.jawab = (l, ke) =>
      l === "naskah-1" && ke === 1
        ? {
            lempar: new BilledResponseError(
              "The stream broke after its bill was read (TimeoutError: The operation timed out.).",
              0.02,
              true,
              habis,
            ),
          }
        : { text: J[l] };
    expect((await w.jalankan()).at(-1)?.kind).toBe("report_done");
    expect(hasil(w, "naskah-1#1")).toMatchObject({
      jawaban: null,
      sebab: "gagal",
      waktuHabis: true,
      dariTagihan: true,
      biayaUsd: 0.02,
    });
  });
});
