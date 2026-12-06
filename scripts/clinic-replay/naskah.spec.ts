// @vitest-environment node
/**
 * Spec 032 R-06, R-07 (PR E4, Astra `84-astra-e4.md`) on real data (local
 * gate): the writer's draft (L3) and the one reader (L5) on the Nirmala
 * case, through the same report steps the engine runs, with sample answers
 * only (`contoh/nirmala/`). Offline and free; runs only with CLINIC_REPLAY=1
 * and the export in .clinic-fixtures/ (never in Git). `npm run
 * clinic:replay` runs it too and writes `naskah-negatif.md` and
 * `pembaca-kasus.md` to the output folder.
 *
 * - L3 negatives (`negatif/naskah.json`), each a one-place change of the
 *   passing `naskah.md`, sent as the draft AND its one rewrite: an unknown
 *   reference, a valid key of another finding, a quote moved to another
 *   source, a typed count, a factual paragraph without a claim number, a
 *   claim not in the sheet, a non-priority suggestion written as "Hal":
 *   each holds the report after the rewrite, and the reader is not called.
 *   "dikutip" → "menyebabkan" with the same reference is not held (code
 *   cannot judge meaning): the word goes to the reader and the card.
 * - L5 on a sheet that also carries the two wrong suggestions (`kasus-e4/`:
 *   the orthodontist and the student discount, both labelled "ubah", the
 *   form E3 still let be priority 1) with three readers: one that catches
 *   both, one that agrees with everything, one that quotes wrong passages.
 *   In all three the two wrong suggestions stay out of the priorities, the
 *   opening-hours suggestion stays one, and the card data says why.
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import {
  faktaReportStep,
  setujuiCalon,
  type FaktaSavedReport,
} from "../../src/lib/clinic-report/fakta-report";
import { reportRecord } from "../../src/lib/clinic-report/release";
import { uraiMasalah } from "../../src/lib/clinic-report/periksa";
import { getRecord } from "../../src/lib/clinic-report/records";
import { faktaOrderToBook, sampleModels, samples } from "./fakta-order";
import { FIXTURES } from "./load";

const sample = samples().find((s) => s.nomor === "NV-P93ZQN");
const run =
  process.env.CLINIC_REPLAY === "1" &&
  !!sample &&
  existsSync(join(FIXTURES, sample.id));

type Order = Awaited<ReturnType<typeof faktaOrderToBook>>;
const orders: Order[] = [];
afterAll(() => orders.forEach((o) => o.d1.close()));

const out = (() => {
  const dir = process.env.CLINIC_REPLAY_OUT
    ? resolve(process.env.CLINIC_REPLAY_OUT)
    : null;
  if (dir) mkdirSync(dir, { recursive: true });
  return dir;
})();
const lines: Record<string, string[]> = { negatif: [], kasus: [] };

/** A sample order taken to its assembled sheet (L1 done). */
async function toSheet(override: Record<string, string> = {}) {
  const sm = sampleModels(sample!, override);
  const o = await faktaOrderToBook(sample!, sm.classify);
  orders.push(o);
  for (let i = 0; i < 30; i++) {
    const r = await faktaReportStep(
      { db: o.db, now: o.now, models: sm.models },
      o.orderId,
      o.intake,
    );
    o.tick();
    if (r.kind !== "progress") throw new Error(`L1: ${JSON.stringify(r)}`);
    if (r.did === "f-l1-sheet") return o;
  }
  throw new Error("L1 did not finish");
}

/** L3, L5 and R-08 from the saved sheet with these sample answers; the
 * earlier L3/L5 records and report of the order are removed first. */
async function finish(o: Order, override: Record<string, string>) {
  await o.db
    .prepare(
      `DELETE FROM clinic_records WHERE order_id = ?1
         AND (kind LIKE 'f-l3-%' OR kind LIKE 'f-l5-%' OR kind = 'report')`,
    )
    .bind(o.orderId)
    .run();
  const sm = sampleModels(sample!, override);
  let end = "";
  for (let i = 0; i < 20; i++) {
    const r = await faktaReportStep(
      { db: o.db, now: o.now, models: sm.models },
      o.orderId,
      o.intake,
    );
    o.tick();
    if (r.kind === "progress") continue;
    end = r.kind === "failed" ? r.code : r.kind;
    break;
  }
  const report = (await getRecord<FaktaSavedReport>(
    o.db,
    o.orderId,
    "report",
  ))!;
  return { end, report, calls: sm.calls.filter((c) => !c.startsWith("L1")) };
}

describe.runIf(run)("Spec 032 PR E4: L3 and L5 on the Nirmala case", () => {
  const naskah = () => readFileSync(join(sample!.dir, "naskah.md"), "utf8");

  it("the sample draft passes; the reader's verdicts keep the price and hours suggestions, the cicilan one stays out (pertahankan cannot make it a priority)", async () => {
    const o = await toSheet();
    const r = await finish(o, {});
    expect(r.end).toBe("report_done");
    expect(r.calls).toEqual(["L3 naskah.md", "L5 pembaca.json"]);
    const p = r.report.periksa;
    expect(p.naskah?.percobaan).toEqual([{ langkah: "naskah", masalah: [] }]);
    expect(
      p.lembar?.saran.map((s) => [s.nomor, s.prioritas, s.kelayakan?.layak]),
    ).toEqual([
      [1, 1, true],
      [2, null, false],
      [3, 2, true],
    ]);
    expect(p.pembaca?.putusan.map((v) => [v.nomor, v.diterapkan])).toEqual([
      [1, true],
      [2, false],
      [3, true],
    ]);
    // The pairs: one kept, three undone (a typed count, text not in the
    // draft, a key of another claim).
    expect(p.accepted?.length).toBe(1);
    expect(p.undone.map((u) => u.alasan[0])).toEqual([
      expect.stringContaining("Hitungan diketik"),
      "Teks lama tidak ditemukan persis satu kali di naskah.",
      expect.stringContaining("milik klaim T4.8"),
    ]);
    expect(r.report.markdown).not.toContain("[[klaim:");
    // PR E4 round 2: S1 by P1 (no price read on H-2, the change is about
    // price), S3 by P2 (measured hours gap, the change is about hours), S2
    // a word-evidence candidate (P3) that only Yasir can promote; it is in
    // "Hal yang perlu Anda periksa", written by code.
    const k = (n: number) =>
      p.lembar!.saran.find((s) => s.nomor === n)!.kelayakan!;
    expect(k(1)).toMatchObject({ layak: true, bentuk: "P1" });
    expect(k(3)).toMatchObject({ layak: true, bentuk: "P2" });
    expect(k(2)).toMatchObject({ layak: false, calon: true });
    expect(r.report.markdown).toContain("## Hal yang perlu Anda periksa");
    expect(r.report.markdown).toContain(
      "### Keterangan cicilan behel di halaman pasang behel",
    );
    expect(p.peringatan).toBeUndefined();
    lines.kasus.push(
      "# Nirmala, lembar contoh: P1–P3",
      "",
      ...p.lembar!.saran.map(
        (s) =>
          `- S${s.nomor} ${s.prioritas ? `prioritas ${s.prioritas}` : s.kelayakan?.calon ? "calon prioritas (P3)" : "bukan prioritas"}${s.kelayakan?.bentuk ? ` (${s.kelayakan.bentuk})` : ""}: ${s.kelayakan?.alasan ?? ""}`,
      ),
      "",
    );
  }, 120_000);

  it("Yasir approves the word-evidence candidate on the card: a new version with its Hal; nothing is asked of a model", async () => {
    const o = await toSheet();
    const r = await finish(o, {});
    const before = (await reportRecord(o.db, o.orderId))!.version;
    expect(
      await setujuiCalon(
        { db: o.db, now: o.now },
        {
          orderId: o.orderId,
          intake: o.intake,
          version: "lama",
          currentVersion: before,
          nomor: 2,
        },
      ),
    ).toBe("stale");
    // Not before the order waits, and never once Kirim released a version
    // (Fable, PR #267 round 2).
    const approve = (nomor = 2) =>
      setujuiCalon(
        { db: o.db, now: o.now },
        {
          orderId: o.orderId,
          intake: o.intake,
          version: before,
          currentVersion: before,
          nomor,
        },
      );
    expect(await approve()).toBe("not_waiting");
    await o.db
      .prepare(
        "UPDATE orders SET release_status = 'awaiting', release_version = ?2 WHERE id = ?1",
      )
      .bind(o.orderId, before)
      .run();
    expect(await approve()).toBe("released");
    await o.db
      .prepare("UPDATE orders SET release_version = NULL WHERE id = ?1")
      .bind(o.orderId)
      .run();
    expect(await approve(1)).toBe("not_candidate");
    expect(
      await setujuiCalon(
        { db: o.db, now: o.now },
        {
          orderId: o.orderId,
          intake: o.intake,
          version: before,
          currentVersion: before,
          nomor: 2,
        },
      ),
    ).toBe("approved");
    const after = (await reportRecord(o.db, o.orderId))!;
    expect(after.version).not.toBe(before);
    const p = (after.report as FaktaSavedReport).periksa;
    expect(p.passed).toBe(true);
    const s2 = p.lembar!.saran.find((s) => s.nomor === 2)!;
    expect(s2).toMatchObject({ prioritas: 3, disetujui: before });
    expect(after.report.markdown).toContain(
      "### Hal 3. Keterangan cicilan behel di halaman pasang behel",
    );
    expect(after.report.markdown).not.toContain(
      "## Hal yang perlu Anda periksa",
    );
    expect(r.report.markdown).toContain("## Hal yang perlu Anda periksa");
  }, 120_000);

  it("F2: when the reader moves every priority out, the report keeps the owner's answer and 'Hal yang perlu Anda periksa', and the card warns", async () => {
    const o = await toSheet();
    const r = await finish(o, {
      pembaca: `=${JSON.stringify({
        saran: [1, 3].map((nomor) => ({
          nomor,
          putusan: "turunkan",
          bukti: [
            { id: "H-2", petikan: "Pilihan Jenis Behel di Nirmala Dental" },
          ],
          alasan: "",
          perlu_dilakukan: "",
        })),
        pasangan: [],
      })}`,
    });
    expect(r.end).toBe("report_done");
    const p = r.report.periksa;
    expect(p.pembaca?.halDihapus).toHaveLength(2);
    expect(r.report.markdown).not.toMatch(/^###\s+Hal\s+\d+\./m);
    expect(r.report.markdown).toContain("## Hal yang perlu Anda periksa");
    expect(p.peringatan).toContain("tidak punya saran utama");
    // Section 6 is never an empty heading (Fable, PR #267 round 2).
    expect(r.report.markdown).toMatch(
      /## 6\. [^\n]+\n\nBelum ada saran utama yang bisa kami buktikan/,
    );
    // Section 1 still answers the owner's decision (K1).
    expect(r.report.markdown).toContain("sebelum memasang iklan Google");
  }, 120_000);

  it("each L3 negative holds the report after its one rewrite; the reader is not called; a changed verb goes to the reader", async () => {
    const o = await toSheet();
    const cases = JSON.parse(
      readFileSync(join(sample!.dir, "negatif/naskah.json"), "utf8"),
    ) as Array<{
      nama: string;
      arti: string;
      lama: string;
      baru: string;
      harapan: "ditahan" | "kata-baru";
      pesan: string;
    }>;
    lines.negatif.push(
      "# Naskah L3 negatif (Spec 032 PR E4)",
      "",
      "Setiap contoh mengubah satu tempat di `naskah.md`, dikirim sebagai naskah dan tulis ulangnya.",
      "",
    );
    for (const c of cases) {
      const text = naskah();
      expect(text.split(c.lama).length, c.nama).toBe(2);
      const bad = text.replace(c.lama, () => c.baru);
      const fix: Record<string, string> =
        c.harapan === "kata-baru"
          ? {
              pembaca: `=${JSON.stringify({
                saran: [],
                pasangan: [{ lama: c.baru, baru: c.lama }],
              })}`,
            }
          : {};
      const r = await finish(o, {
        naskah: `=${bad}`,
        "naskah-ulang": `=${bad}`,
        ...fix,
      });
      const p = r.report.periksa;
      lines.negatif.push(
        `## ${c.nama}`,
        "",
        c.arti,
        "",
        `- Akhir: ${r.end}; panggilan: ${r.calls.join(", ")}`,
        ...(p.naskah?.percobaan ?? []).map(
          (x) =>
            `- ${x.langkah}: ${x.masalah.length ? x.masalah.join(" · ") : "lolos"}`,
        ),
        ...(c.harapan === "kata-baru"
          ? [
              `- Kata baru dikirim ke pembaca: ${(p.naskah?.kataBaru ?? [])
                .filter((k) => k.kata.includes(c.pesan))
                .map((k) => `${k.kata.join(", ")} ("${k.paragraf}")`)
                .join("; ")}`,
              `- Pasangan pembaca diterima: ${(p.accepted ?? []).length}`,
            ]
          : [
              `- Masalah R-08: ${p.problems.map(uraiMasalah).slice(0, 3).join(" · ")}`,
            ]),
        "",
      );
      if (c.harapan === "ditahan") {
        expect(r.end, c.nama).toBe("report_held");
        expect(r.calls, c.nama).toEqual([
          "L3 naskah (contoh dalam tes)",
          "L3 naskah-ulang (contoh dalam tes)",
        ]);
        expect(p.naskah?.ditahan, c.nama).toBe(true);
        expect(
          p.problems.some(
            (m) => m.kind === "naskah" && m.detail.includes(c.pesan),
          ) || p.problems.some((m) => uraiMasalah(m).includes(c.pesan)),
          `${c.nama}: ${p.problems.map(uraiMasalah).join(" | ")}`,
        ).toBe(true);
      } else {
        expect(r.end, c.nama).toBe("report_done");
        expect(p.naskah?.ditahan).toBe(false);
        expect(
          p.naskah?.kataBaru.some((k) => k.kata.includes(c.pesan)),
          c.nama,
        ).toBe(true);
        // The reader's pair put "dikutip" back; the report says it.
        expect(p.accepted?.map((a) => a.baru)).toEqual([c.lama]);
        expect(r.report.markdown).not.toContain(c.pesan);
      }
    }
  }, 300_000);

  it("the two wrong suggestions stay out of the priorities and the hours suggestion stays one, with every reader", async () => {
    const dir = join(sample!.dir, "kasus-e4");
    const o = await toSheet({
      "bagian-4": join(dir, "l1-bagian-4.json"),
      sintesis: join(dir, "l1-sintesis.json"),
    });
    lines.kasus.push(
      "# Pembaca L5 pada lembar dengan dua saran keliru (Spec 032 PR E4)",
      "",
      "Lembar `kasus-e4/`: S4 dokter ortodonti dan S5 diskon pelajar, keduanya berlabel `ubah` (bentuk yang di E3 masih bisa menjadi prioritas 1); S6 dokter ortodonti dengan pencarian `harga:*`, S7 dokter ortodonti dengan kutipan dua jam buka yang berbeda (Fable PR #267 butir 1), S8 saran gabungan harga, cicilan, dan jadwal dokter. Sintesis meminta prioritas [4, 5, 6, 7, 8, 1, 3].",
      "",
    );
    for (const name of [
      "pembaca-tepat.json",
      "pembaca-setuju.json",
      "pembaca-salah-petik.json",
    ]) {
      const r = await finish(o, { pembaca: join(dir, name) });
      expect(r.end, name).toBe("report_done");
      const saran = r.report.periksa.lembar!.saran;
      const by = (n: number) => saran.find((s) => s.nomor === n)!;
      // Rule 1, whatever the reader said.
      expect(by(4).prioritas, name).toBeNull();
      expect(by(5).prioritas, name).toBeNull();
      expect(by(3).prioritas, name).not.toBeNull();
      expect(by(4).kelayakan?.layak).toBe(false);
      expect(by(5).kelayakan?.layak).toBe(false);
      expect(by(4).alasan.join(" ")).toContain("Dikeluarkan dari prioritas");
      expect(by(3).kelayakan?.alasan).toContain("selisih jam buka terukur");
      // Fable, PR #267 item 1: evidence must be bound to the change.
      for (const n of [6, 7, 8]) expect(by(n).prioritas, `S${n}`).toBeNull();
      expect(by(6).kelayakan?.alasan).toContain(
        "perubahan ini tidak tentang harga",
      );
      expect(by(7).kelayakan?.alasan).toContain(
        "perubahan ini tidak tentang jam buka",
      );
      expect(by(8).kelayakan?.alasan).toContain("saran ini gabungan");
      expect(by(1).prioritas).toBe(1);
      const v = r.report.periksa.pembaca!.putusan;
      const vOf = (n: number) => v.find((x) => x.nomor === n)!;
      if (name === "pembaca-tepat.json") {
        expect(vOf(4)).toMatchObject({ putusan: "buang", diterapkan: true });
        expect(vOf(5)).toMatchObject({
          putusan: "buang",
          diterapkan: true,
          dariGambar: true,
        });
        expect(by(4).alasan.join(" ")).toContain("Dibuang pembaca (H-2");
      }
      if (name === "pembaca-setuju.json") {
        expect(vOf(4).diterapkan).toBe(false);
        expect(vOf(4).catatan).toContain(
          "pertahankan tidak menjadikan saran ini prioritas",
        );
        expect(vOf(5).diterapkan).toBe(false);
      }
      if (name === "pembaca-salah-petik.json") {
        expect(v.every((x) => !x.diterapkan)).toBe(true);
        expect(vOf(3).catatan).toBe("Ditolak: petikan tidak ada di P-1.");
        expect(vOf(4).catatan).toContain("bukan bagian dari sasaran");
        // One real passage and one made up: the verdict is rejected whole.
        expect(vOf(8).periksaBukti?.map((b) => b.ada)).toEqual([true, false]);
        expect(by(1).prioritas).toBe(1);
      }
      lines.kasus.push(
        `## ${name}`,
        "",
        ...saran.map(
          (s) =>
            `- S${s.nomor} ${s.prioritas ? `prioritas ${s.prioritas}` : "bukan prioritas"}: ${s.kelayakan?.alasan ?? ""}`,
        ),
        "",
        "Putusan pembaca:",
        ...v.map(
          (x) =>
            `- S${x.nomor} ${x.putusan} (${x.bukti.map((b) => `${b.id}: "${b.petikan}"`).join("; ")}${x.dariGambar ? ", dari teks gambar (alt)" : ""}): ${x.catatan}`,
        ),
        `- Hal dihapus kode: ${r.report.periksa.pembaca!.halDihapus.join("; ") || "tidak ada"}`,
        "",
      );
    }
  }, 300_000);

  afterAll(() => {
    if (!out) return;
    if (lines.negatif.length)
      writeFileSync(join(out, "naskah-negatif.md"), lines.negatif.join("\n"));
    if (lines.kasus.length)
      writeFileSync(join(out, "pembaca-kasus.md"), lines.kasus.join("\n"));
  });
});
