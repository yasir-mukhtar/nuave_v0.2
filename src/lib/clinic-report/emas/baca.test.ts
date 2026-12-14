// @vitest-environment node
/**
 * Gold recipe port, PR 7a, parts C and E: the founder reads a finished gold
 * recipe report on the review card. The real test entry, runner and review
 * route on a local SQLite D1, with synthetic stand-ins; no model or
 * provider is called, and nothing is paid.
 *
 * - Opening the card freezes the version; `baca` answers each of the two
 *   documents of that version, as the pages draw them. No link secret is
 *   made, no `report_json` is written, nothing is printed, published or
 *   emailed, and the preview needs exactly what the card needs.
 * - A report READY held is still readable, with its reasons.
 * - The warnings, and the paid steps with their cost from the ledger.
 * - No card answer carries a field of the fact checker's flags.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getCloudflareContext: vi.fn() }));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: mocks.getCloudflareContext,
}));

import { SPEND_UNITS_PER_USD } from "../../spending/spend-ledger";
import { EMAS_BUKAN_AKSI } from "../release";
import {
  barisVersi,
  catatanLaporan,
  siapDitinjau,
  tidakTerbit,
  tulisUlang,
} from "./baca.test-helper";
import { isLampiranV2, isLaporanV2 } from "./dokumen";
import {
  ASAL,
  BUILD_A,
  BUILD_B,
  bukaMesin,
  KODE_UJI,
  type Mesin,
} from "./mesin.test-helper";
import { POST as reviewPOST } from "../../../app/api/clinic-orders/review/route";

vi.setConfig({ testTimeout: 60_000 });

let m: Mesin;
afterEach(() => m?.tutup());

async function siap(
  mode: "synthetic" | "live" = "synthetic",
  opsi: Parameters<Mesin["runner"]>[0] = {},
) {
  const w = await siapDitinjau(mocks, mode, opsi);
  m = w.m;
  return w;
}

type Jawaban = NonNullable<Awaited<ReturnType<Mesin["kartu"]>>> & {
  dokumen?: {
    kind: string;
    version: string | null;
    title: string;
    markdown: string;
  };
};

const baca = (id: string, dokumen: unknown, version?: unknown) =>
  m.kartu(id, "baca", { dokumen, version }) as Promise<Jawaban | null>;

describe.each(["synthetic", "live"] as const)(
  "the founder's preview (%s)",
  (mode) => {
    it("opening the card freezes the version; both documents are read from it, and nothing is published", async () => {
      const { id } = await siap(mode);
      expect(barisVersi(m, id).versi).toEqual([]);
      const card = (await m.kartu(id))!.card;
      const b = card.emas!.baca!;
      expect(b).toMatchObject({
        siap: true,
        status: "Siap dibaca",
        dilewati: [],
        alasan: [],
        masalahVersi: [],
        versiMesin: BUILD_A,
        pdf: { laporan: null, lampiran: null },
      });
      expect(b.versi).toMatch(/^[0-9a-f]{64}$/);
      expect(barisVersi(m, id)).toEqual({
        versi: [b.versi],
        lampiran: [b.versi],
      });
      // The card's own version and Kirim are the fakta card's: none here.
      expect(card).toMatchObject({ version: null, canSend: false });

      const l = catatanLaporan(m, id);
      const laporan = (await baca(id, "laporan", b.versi))!;
      expect(laporan.result).toBe("dokumen");
      expect(isLaporanV2(laporan.dokumen)).toBe(true);
      expect(laporan.dokumen).toMatchObject({
        kind: "clinic-v2",
        version: b.versi,
        title: l.isi.judul,
      });
      // The report holds no appendix, and the mock-up's marker.
      expect(laporan.dokumen!.markdown).toContain("[[ringkasan-ai-google]]");
      expect(laporan.dokumen!.markdown).not.toContain("Lampiran. Pertanyaan");
      const lampiran = (await baca(id, "lampiran", b.versi))!;
      expect(lampiran.result).toBe("dokumen");
      expect(isLampiranV2(lampiran.dokumen)).toBe(true);
      expect(lampiran.dokumen).toMatchObject({
        version: b.versi,
        title: l.isi.judul,
        markdown: l.lampiran.teks,
      });

      // Nothing was made for a customer: no link secret, no saved report
      // on the order, no email; and nothing was printed.
      await tidakTerbit(m, id);
      expect(m.cetak).toEqual([]);
      expect(
        m.rows(
          "SELECT token_hash FROM report_print_tokens WHERE order_id = ?",
          id,
        ),
      ).toEqual([]);
      // Reading wrote nothing: the same rows after any number of reads.
      const sebelum = m.jejak();
      for (let i = 0; i < 2; i++)
        for (const d of ["laporan", "lampiran"])
          expect((await baca(id, d, b.versi))!.result).toBe("dokumen");
      await m.kartu(id);
      expect(m.jejak()).toEqual(sebelum);
      const o = (await m.order(id))!;
      expect(o.state).toBe("reporting");
      expect(o.release_status).toBe("awaiting");
      expect(o.release_reason).toBe("report_done");
    });
  },
);

describe("what the preview needs", () => {
  it("the test code, as the card does: without it, or with another, the neutral answer and no document", async () => {
    const { id } = await siap();
    const versi = (await m.kartu(id))!.card.emas!.baca!.versi;
    const nomor = await m.nomor(id);
    const minta = (body: Record<string, unknown>) =>
      reviewPOST(
        new Request(`${ASAL}/api/clinic-orders/review`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
      );
    const benar = {
      test_pass_code: KODE_UJI,
      order_number: nomor,
      action: "baca",
      dokumen: "laporan",
      version: versi,
    };
    expect((await minta(benar)).status).toBe(200);
    const netral = await minta({ ...benar, order_number: "NV-TIDAKADA" });
    const teksNetral = await netral.clone().text();
    for (const body of [
      { ...benar, test_pass_code: undefined },
      { ...benar, test_pass_code: "x".repeat(30) },
      { ...benar, test_pass_code: `${KODE_UJI}x` },
      { ...benar, order_number: "" },
    ]) {
      const r = await minta(body);
      expect(r.status).toBe(netral.status);
      expect(await r.text()).toBe(teksNetral);
    }
    expect(netral.ok).toBe(false);
    expect(teksNetral).not.toContain("markdown");
  });

  it("the version the card showed, and a document that exists", async () => {
    const { id } = await siap();
    const versi = (await m.kartu(id))!.card.emas!.baca!.versi!;
    for (const v of [undefined, null, "", "0".repeat(64), versi.slice(0, 16)]) {
      const r = (await baca(id, "laporan", v))!;
      expect(r.result).toBe("versi_berubah");
      expect(r.dokumen).toBeUndefined();
    }
    for (const d of [undefined, "", "cek", "LAPORAN", 7]) {
      const r = (await baca(id, d, versi))!;
      expect(r.result).toBe("belum_ada");
      expect(r.dokumen).toBeUndefined();
    }
  });

  it("before the card was opened there is no version, and reading does not make one", async () => {
    const { id } = await siap();
    const r = (await baca(id, "laporan", "0".repeat(64)))!;
    expect(r.result).toBe("belum_ada");
    expect(r.card.emas!.baca).toMatchObject({ siap: true, versi: null });
    expect(barisVersi(m, id).versi).toEqual([]);
    for (const action of ["bukti", "unduh"])
      expect(
        (await m.kartu(id, action, { dokumen: "laporan", version: null }))!
          .result,
      ).toBe("belum_ada");
    expect(barisVersi(m, id).versi).toEqual([]);
    expect(m.cetak).toEqual([]);
  });

  it("an order with no report yet has nothing to read", async () => {
    m = bukaMesin(mocks);
    const id = await m.pesanEmas();
    const s = m.runner({
      jawab: (purpose) =>
        purpose === "resep-rencana" ? { lempar: new Error("503") } : undefined,
    });
    const o = await m.jalan(s.d, id);
    expect(o.release_reason).toBe("emas_gagal_teknis");
    const card = (await m.kartu(id))!.card;
    expect(card.emas).toMatchObject({ baca: null, laporan: null });
    // The failed tries are on the card all the same.
    expect(card.emas!.langkah!.map((l) => l.hasil)).toEqual(["gagal", "gagal"]);
    for (const action of ["baca", "bukti", "unduh"])
      expect((await m.kartu(id, action, { dokumen: "laporan" }))!.result).toBe(
        "belum_ada",
      );
  });

  it("a fakta order has no such actions: the neutral answer, as for an action it does not know", async () => {
    m = bukaMesin(mocks);
    const response = await m.pesan({ recipe: "fakta" });
    expect(response.status).toBe(200);
    const id = ((await response.json()) as { order_id: string }).order_id;
    const s = m.runner({ fakta: true });
    await m.jalan(s.d, id);
    expect((await m.kartu(id))!.card.recipe).toBe("fakta");
    const takDikenal = await m.tinjau(id, "aksi-yang-tidak-ada");
    for (const action of ["baca", "bukti", "unduh"]) {
      const r = await m.tinjau(id, action, { dokumen: "laporan" });
      expect(r.status).toBe(takDikenal.status);
      expect(await r.text()).toBe(await takDikenal.clone().text());
    }
    expect(m.cetak.filter((u) => u.includes("/r/print/"))).toEqual([]);
  });
});

describe("a report READY held", () => {
  it("waits with its reasons in plain words, and can still be read; it has no version and no PDF", async () => {
    // PR 8: format never holds a report; an empty writer's text does.
    // Every part of the writer says it has nothing to write.
    const { id } = await siap("synthetic", {
      jawab: (purpose) =>
        /^resep-naskah-\d$/.test(purpose)
          ? { text: "(tidak ada temuan lagi)" }
          : undefined,
    });
    const o = (await m.order(id))!;
    expect(o.release_reason).toBe("report_held");
    const card = (await m.kartu(id))!.card;
    expect(card.emas!.laporan!.status).toBe("TERHENTI");
    const b = card.emas!.baca!;
    expect(b).toMatchObject({
      siap: false,
      status: "Ditahan mesin",
      versi: null,
      masalahVersi: [],
      pdf: { laporan: null, lampiran: null },
    });
    expect(b.alasan).toEqual(["Naskah penulis kosong."]);
    // A held report's reasons are its holds; it has no format warnings.
    expect(b.bentuk).toEqual([]);
    // Plain sentences: no "kode", no internal key.
    for (const a of b.alasan) {
      expect(a).toMatch(/^[A-Z].*\.$/);
      expect(a).not.toMatch(/\bkode\b/);
    }
    // Readable as saved, both documents, with no version.
    const l = catatanLaporan(m, id);
    const laporan = (await baca(id, "laporan"))!;
    expect(laporan.result).toBe("dokumen");
    expect(laporan.dokumen).toMatchObject({
      kind: "clinic-v2",
      version: null,
      markdown: l.isi.teks,
    });
    expect((await baca(id, "lampiran"))!.dokumen!.markdown).toBe(
      l.lampiran.teks,
    );
    // Nothing is frozen, printed or sent for it.
    expect(barisVersi(m, id)).toEqual({ versi: [], lampiran: [] });
    for (const action of ["bukti", "unduh"])
      expect((await m.kartu(id, action, { dokumen: "laporan" }))!.result).toBe(
        "belum_ada",
      );
    // A held report has no version, so no verdict and no Kirim (PR 7b).
    const k = (await m.kartu(id))!.card;
    expect(k.canSend).toBe(false);
    expect(k.emas!.kirim).toEqual({
      bisa: false,
      kurang: ["Laporan ini ditahan mesin."],
    });
    expect(k.emas!.putusan).toBeNull();
    expect((await m.kartu(id, "kirim"))!.result).toBe("kirim_belum");
    expect((await m.kartu(id, "putusan", { putusan: "layak" }))!.result).toBe(
      "belum_ada",
    );
    for (const action of ["cetak", "setujui"])
      expect((await m.kartu(id, action))!.result).toBe(EMAS_BUKAN_AKSI);
    expect(m.cetak).toEqual([]);
    await tidakTerbit(m, id);
  });
});

describe("the warnings", () => {
  it("no editor pair applied, and a pair not found in the draft", async () => {
    const { id } = await siap("synthetic", {
      jawab: (purpose) =>
        purpose === "resep-sunting-1"
          ? {
              text: JSON.stringify({
                ganti: [
                  { lama: "kalimat yang tidak ada di naskah", baru: "x" },
                ],
              }),
            }
          : undefined,
    });
    const b = (await m.kartu(id))!.card.emas!.baca!;
    // The skipped step is part of the status itself.
    expect(b.status).toBe("Siap dibaca, tanpa penyunting");
    expect(b.dilewati).toEqual(["tanpa penyunting"]);
    expect(b.siap).toBe(true);
    expect(b.versi).toMatch(/^[0-9a-f]{64}$/);
    expect(b.peringatan).toEqual([
      "Tidak ada suntingan penyunting yang masuk. Yang Anda baca adalah naskah penulis apa adanya.",
      "1 usulan penyunting tidak ditemukan di naskah, jadi tidak diterapkan.",
    ]);
  });

  it("an editor that did not run", async () => {
    const { id } = await siap("synthetic", {
      jawab: (purpose) =>
        purpose === "resep-sunting-1"
          ? { lempar: new Error("503") }
          : undefined,
    });
    const b = (await m.kartu(id))!.card.emas!.baca!;
    expect(b.status).toBe("Siap dibaca, tanpa penyunting");
    expect(b.dilewati).toEqual(["tanpa penyunting"]);
    expect(b.peringatan).toEqual([
      "Penyunting tidak berjalan. Yang Anda baca adalah naskah penulis apa adanya.",
    ]);
  });

  it("a sheet correction that ran but none of whose pairs was found: the status says the correction was not made", async () => {
    const { id } = await siap();
    await tulisUlang(m, id, (l) => {
      const s = l.laporan as Record<string, unknown>;
      s.koreksiJalan = true;
      s.pasanganKoreksi = { diterapkan: 0, takDitemukan: 2 };
    });
    const b = (await m.kartu(id))!.card.emas!.baca!;
    expect(b.status).toBe("Siap dibaca, tanpa koreksi lembar temuan");
    expect(b.dilewati).toEqual(["tanpa koreksi lembar temuan"]);
    expect(b.peringatan).toEqual([
      "2 usulan koreksi lembar temuan tidak ditemukan di lembar, jadi tidak diterapkan.",
    ]);
    // One pair went in: the correction was made, and only the warning
    // tells of the pair that was not found.
    await tulisUlang(m, id, (l) => {
      const s = l.laporan as Record<string, unknown>;
      s.pasanganKoreksi = { diterapkan: 1, takDitemukan: 1 };
    });
    const c = (await m.kartu(id))!.card.emas!.baca!;
    expect(c.status).toBe("Siap dibaca");
    expect(c.dilewati).toEqual([]);
    // No pair at all (nothing to correct): nothing was skipped.
    await tulisUlang(m, id, (l) => {
      const s = l.laporan as Record<string, unknown>;
      s.pasanganKoreksi = { diterapkan: 0, takDitemukan: 0 };
    });
    expect((await m.kartu(id))!.card.emas!.baca!.status).toBe("Siap dibaca");
  });

  it("a failed correction, pairs of it not found, a step past 192 seconds, a plan with too many findings; never the count of the sheet checker's flags", async () => {
    const { id } = await siap();
    await tulisUlang(m, id, (l) => {
      const s = l.laporan as Record<string, unknown>;
      s.koreksiJalan = false;
      s.penyunting = "separuh";
      s.pasanganKoreksi = { diterapkan: 1, takDitemukan: 2 };
      s.peringatan = [
        "rencana memuat 9 temuan; yang ditulis hanya Temuan 1 sampai Temuan 7",
        "KOREKSI LEMBAR TIDAK JALAN: koreksi-lembar: gangguan teknis 2 kali (x). Lembar asli dipakai; 4711 tanda hitungan pemeriksa kode tetap ada di lembar.",
        "PENYUNTING HANYA SEPARUH: sunting-2: gangguan teknis 2 kali (x). Laporan dirakit dari naskah dengan suntingan paruh pertama saja.",
      ];
    });
    // One step took more than 192 seconds.
    const hasil = m.record<Record<string, unknown>>(
      id,
      "e-hasil",
      "rencana#1",
    )!;
    m.rows(
      "UPDATE clinic_records SET body = ? WHERE order_id = ? AND kind = 'e-hasil' AND item = 'rencana#1'",
      JSON.stringify({ ...hasil, ms: 201_500, lewatTarget: true }),
      id,
    );
    const card = (await m.kartu(id))!.card;
    // Both skipped steps are in the status, not only among the warnings.
    expect(card.emas!.baca!.status).toBe(
      "Siap dibaca, penyunting hanya separuh jalan dan tanpa koreksi lembar temuan",
    );
    expect(card.emas!.baca!.dilewati).toEqual([
      "penyunting hanya separuh jalan",
      "tanpa koreksi lembar temuan",
    ]);
    expect(card.emas!.baca!.peringatan).toEqual([
      "Penyunting hanya menyelesaikan paruh pertama laporan. Paruh kedua adalah naskah penulis apa adanya.",
      "Koreksi lembar temuan gagal dijalankan, jadi lembar temuan asli yang dipakai.",
      "2 usulan koreksi lembar temuan tidak ditemukan di lembar, jadi tidak diterapkan.",
      "Rencana memuat 9 temuan; yang ditulis hanya Temuan 1 sampai Temuan 7.",
      "1 langkah berbayar berjalan lebih dari 192 detik, yaitu rencana (percobaan 1). Batas waktunya 240 detik.",
    ]);
    expect(JSON.stringify(card)).not.toContain("4711");
    expect(card.emas!.langkah![0]).toMatchObject({
      langkah: "rencana",
      peran: "penyelidik",
      ms: 201_500,
      lewat192: true,
    });
  });
});

describe("the paid steps and their cost", () => {
  it("live: every step with what the ledger holds for it, billed or held; the totals are the ledger's, whatever the records say", async () => {
    const { id } = await siap("live", {
      // The writer's provider sends no bill: its steps keep their ceiling.
      jawab: (purpose) =>
        purpose.startsWith("resep-naskah-")
          ? { tanpaTagihan: true }
          : undefined,
    });
    // The records' own costs are made wrong: they are never read.
    m.rows(
      "UPDATE clinic_records SET cost_usd = 999, body = json_set(body, '$.biayaUsd', 999) WHERE order_id = ? AND kind = 'e-hasil'",
      id,
    );
    await tulisUlang(m, id, (l) => {
      (l.laporan as Record<string, unknown>).panggilan = [
        { langkah: "rencana", percobaan: 1, biayaUsd: 999 },
      ];
    });
    const card = (await m.kartu(id))!.card;
    const { langkah, biaya } = card.emas as Required<
      NonNullable<typeof card.emas>
    >;
    const buku = m.rows<{ id: string; status: string; held_units: number }>(
      "SELECT id, status, held_units FROM provider_spend WHERE kind = 'order_call' AND order_id = ?",
      id,
    );
    const usd = (rows: typeof buku) =>
      rows.reduce((n, r) => n + r.held_units, 0) / SPEND_UNITS_PER_USD;
    expect(langkah).toHaveLength(13);
    for (const l of langkah) {
      const baris = buku.find(
        (r) => r.id === `e:${id}:${l.langkah}#${l.percobaan}`,
      )!;
      expect(l.biayaUsd).toBe(baris.held_units / SPEND_UNITS_PER_USD);
      expect(l.ditagih).toBe(baris.status === "settled");
      expect(l.biayaUsd).toBeLessThan(10);
    }
    // The five writer steps are held at their ceiling; the others billed.
    expect(
      langkah.filter((l) => l.ditagih === false).map((l) => l.langkah),
    ).toEqual(["naskah-1", "naskah-2", "naskah-3", "naskah-4", "naskah-5"]);
    expect(langkah.filter((l) => l.ditagih === true)).toHaveLength(8);
    const resep = buku.filter((r) => r.id.startsWith(`e:${id}:`));
    expect(biaya.ditagihUsd).toBeCloseTo(
      usd(buku.filter((r) => r.status === "settled")),
      9,
    );
    expect(biaya.ditahanUsd).toBeCloseTo(
      usd(buku.filter((r) => r.status !== "settled")),
      9,
    );
    expect(biaya.ditahanUsd).toBeGreaterThan(0);
    expect(biaya.resepUsd).toBeCloseTo(usd(resep), 9);
    expect(biaya.lainUsd).toBeCloseTo(usd(buku) - usd(resep), 9);
    expect(biaya.lainJumlah).toBe(buku.length - resep.length);
    expect(biaya.lainJumlah).toBeGreaterThan(0);
    // Billed and held together are what the card's one number shows.
    expect(biaya.ditagihUsd + biaya.ditahanUsd).toBeCloseTo(
      card.costUsd as number,
      3,
    );
    expect(JSON.stringify(card)).not.toContain("999");
  });

  it("live, after an approved new build: the steps of both builds are listed and counted, though the summary names only the last build's", async () => {
    m = bukaMesin(mocks, "live");
    const id = await m.pesanEmas();
    const a = m.runner();
    // Three recipe steps under the build of admission.
    await m.jalan(a.d, id, () => a.resep().length >= 3);
    expect(a.resep()).toHaveLength(3);
    vi.stubEnv("NUAVE_BUILD_ID", BUILD_B);
    const b = m.runner({ build: BUILD_B });
    const tunggu = await m.sekali(b.d, id);
    expect(tunggu.release_reason).toBe("emas_build_beda");
    const shown = (await m.kartu(id))!.card;
    expect(
      (await m.kartu(id, "setujui_build", {
        build: BUILD_B,
        since: shown.since,
      }))!.result,
    ).toBe("build_approved");
    const o = await m.jalan(b.d, id);
    expect(o.release_reason).toBe("report_done");
    const card = (await m.kartu(id))!.card;
    const langkah = card.emas!.langkah!;
    expect(langkah.filter((l) => l.versiMesin === BUILD_A)).toHaveLength(3);
    expect(langkah.filter((l) => l.versiMesin === BUILD_B)).toHaveLength(13);
    expect(card.emas!.baca!.versiMesin).toBe(BUILD_B);
    // The summary's own list holds the assembling build's steps only.
    const ringkas = (
      catatanLaporan(m, id).laporan as unknown as {
        panggilan: Array<{ biayaUsd: number }>;
      }
    ).panggilan;
    expect(ringkas).toHaveLength(13);
    const dariRingkasan = ringkas.reduce((n, p) => n + p.biayaUsd, 0);
    const dariKartu = langkah.reduce((n, l) => n + (l.biayaUsd ?? 0), 0);
    expect(dariKartu).toBeGreaterThan(dariRingkasan);
    // The card's total of the recipe's steps is the ledger's, old build
    // included.
    expect(card.emas!.biaya!.resepUsd).toBeCloseTo(dariKartu, 9);
    expect(m.buku(id).terpakai).toBeCloseTo(
      card.emas!.biaya!.ditagihUsd + card.emas!.biaya!.ditahanUsd,
      9,
    );
  });

  it("synthetic: the steps are listed with no cost, since no ledger row exists", async () => {
    const { id } = await siap();
    const card = (await m.kartu(id))!.card;
    expect(card.emas!.langkah).toHaveLength(13);
    expect(
      card.emas!.langkah!.every(
        (l) => l.biayaUsd === null && l.ditagih === null,
      ),
    ).toBe(true);
    expect(card.emas!.biaya).toEqual({
      ditagihUsd: 0,
      ditahanUsd: 0,
      resepUsd: 0,
      lainUsd: 0,
      lainJumlah: 0,
    });
  });
});

describe("the fact checker's flags stay off the card", () => {
  /** Words put into every field of the flags record, in both its shapes,
   * and a number put where the summary counts the flags. */
  const RAHASIA = "tanda-rahasia-5f3c";
  const ANGKA = 471_147;
  const KUNCI = [
    '"tanda"',
    '"takTercek"',
    '"ketiadaanTakTercek"',
    '"ringkas"',
    '"jumlah"',
    '"cek"',
    '"cekDipotong"',
    '"dipotong"',
  ];
  const UTUH = {
    tanda: [
      {
        baris: 12,
        kalimat: `${RAHASIA} kalimat`,
        jenis: RAHASIA,
        alasan: RAHASIA,
      },
    ],
    takTercek: [{ kalimat: `${RAHASIA} tak tercek` }],
    ketiadaanTakTercek: [{ kalimat: `${RAHASIA} ketiadaan` }],
    ringkas: { catatan: RAHASIA, tanda: ANGKA },
  };
  const POTONG = {
    jumlah: { tanda: ANGKA, takTercek: ANGKA, ketiadaanTakTercek: ANGKA },
    ringkas: { catatan: RAHASIA },
    tanda: [{ kalimat: `${RAHASIA} dipotong` }],
  };

  it.each([
    ["whole", false, UTUH],
    ["saved cut", true, POTONG],
  ] as const)(
    "flags %s: no answer of the review route carries a field of them, their count, or whether they were cut",
    async (_nama, dipotong, cek) => {
      const { id } = await siap();
      await tulisUlang(m, id, (l) => {
        l.cek = { build: l.cek.build, dipotong, cek };
        const s = l.laporan as Record<string, unknown>;
        s.tanda = ANGKA;
        s.cekDipotong = dipotong;
      });
      const jawaban: string[] = [];
      const catat = async (r: Response) => {
        jawaban.push(await r.text());
      };
      await catat(await m.tinjau(id, "view"));
      const versi = (await m.kartu(id))!.card.emas!.baca!.versi!;
      // Every action, with right and wrong inputs, and the error answers.
      for (const [action, extra] of [
        ["view", {}],
        ["baca", { dokumen: "laporan", version: versi }],
        ["baca", { dokumen: "lampiran", version: versi }],
        ["baca", { dokumen: "cek", version: versi }],
        ["baca", { dokumen: "laporan", version: "x" }],
        ["bukti", { version: versi }],
        ["unduh", { dokumen: "laporan", version: versi }],
        ["unduh", { dokumen: "lampiran", version: "x" }],
        ["kirim", { version: versi }],
        ["cetak", {}],
        ["setujui", { version: versi, nomor: 1 }],
        ["setujui_build", { build: BUILD_B, since: "x" }],
        ["lanjutkan", {}],
        ["aksi-yang-tidak-ada", {}],
      ] as const)
        await catat(await m.tinjau(id, action, extra));
      await catat(
        await reviewPOST(
          new Request(`${ASAL}/api/clinic-orders/review`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              test_pass_code: "x".repeat(30),
              order_number: await m.nomor(id),
              action: "view",
            }),
          }),
        ),
      );
      await catat(await m.tinjau(id, "bengkel"));
      await catat(await m.tinjau(id, "tutup"));
      await catat(await m.tinjau(id, "view"));
      expect(jawaban).toHaveLength(19);
      const semua = jawaban.join("\n");
      expect(semua).toContain('"baca"');
      expect(semua).not.toContain(RAHASIA);
      expect(semua).not.toContain(String(ANGKA));
      for (const k of KUNCI) expect(semua).not.toContain(k);
      // The flags are on record all the same: only the card is silent.
      expect(JSON.stringify(m.record(id, "e-cek"))).toContain(RAHASIA);
    },
  );

  it("a held report's card and documents carry none either", async () => {
    const { id } = await siap();
    await tulisUlang(m, id, (l) => {
      l.cek = { build: l.cek.build, dipotong: false, cek: UTUH };
      const s = l.laporan as Record<string, unknown>;
      s.status = "TERHENTI";
      s.kurang = ["bagian 7 tidak ada"];
      s.tanda = ANGKA;
    });
    const semua = [
      await (await m.tinjau(id, "view")).text(),
      await (await m.tinjau(id, "baca", { dokumen: "laporan" })).text(),
      await (await m.tinjau(id, "baca", { dokumen: "lampiran" })).text(),
    ].join("\n");
    expect(semua).toContain("Ditahan mesin");
    expect(semua).not.toContain(RAHASIA);
    expect(semua).not.toContain(String(ANGKA));
    for (const k of KUNCI) expect(semua).not.toContain(k);
  });
});
