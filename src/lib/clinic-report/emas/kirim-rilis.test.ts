// @vitest-environment node
/**
 * Gold recipe port, PR 7b, items 3 and 4: Kirim's gate, the release of
 * exactly the version shown, and the one email.
 *
 * The gate (the founder's rule of 12 December 2026): READY passed the
 * report, the LATEST print of both PDFs of that version passed, and the
 * founder's current verdict on that version is "layak kirim". The release
 * is one write that checks all of it again. One email goes to the clinic,
 * naming and linking the report and the appendix, with one key on every
 * try: a second Kirim, a double click, and a run interrupted after the
 * release or after the email was accepted all end with one email.
 *
 * The real review route, report routes and runner on a local SQLite D1;
 * Browser Run's stand-in opens the print pages through the report route;
 * the email service is a recording mailbox, or a stand-in that, like the
 * real one, delivers a key only once. No model or provider is called.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import type { MailMessage, MailSender } from "../../orders/mail";

const mocks = vi.hoisted(() => ({
  getCloudflareContext: vi.fn(),
  mail: { sender: null as unknown as MailSender },
}));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: mocks.getCloudflareContext,
}));
vi.mock("../../orders/mail", async (original) => ({
  ...(await original<typeof import("../../orders/mail")>()),
  fakeMailSender: () => (message: MailMessage) => mocks.mail.sender(message),
  resendMailSender: () => (message: MailMessage) => mocks.mail.sender(message),
}));

import { sha256Hex } from "../../orders/link-secret";
import { deliverClinicReport, runOrders } from "../../orders/runner";
import { switchLinkOff } from "../../orders/store";
import type { SpendDb } from "../../spending/spend-ledger";
import { putRecord } from "../records";
import { releaseVersion } from "../release";
import { tidakTerbit, tulisUlang } from "./baca.test-helper";
import { JENIS_BUKTI, type BuktiPdf } from "./bukti-pdf";
import { pdfTiruan } from "./cetak.test-helper";
import { isLampiranV2, isLaporanV2 } from "./dokumen";
import {
  dibuka,
  halaman,
  netral,
  putus,
  siapKirim,
  suratSepertiResend,
  tautanSurat,
  unduhPdf,
  type Dibuka,
} from "./kirim.test-helper";
import { rilisEmas } from "./kirim";
import { ASAL, EMAIL, type Mesin } from "./mesin.test-helper";
import { catatPutusan } from "./putusan";
import { dokumenRilis, laporanRilis } from "./versi";

vi.setConfig({ testTimeout: 120_000 });

let m: Mesin;
afterEach(() => m?.tutup());

type Sisa<T> = T extends [unknown, ...infer R] ? R : never;

async function buka(...a: Sisa<Parameters<typeof dibuka>>): Promise<Dibuka> {
  const w = await dibuka(mocks, ...a);
  m = w.m;
  return w;
}
async function siap(...a: Sisa<Parameters<typeof siapKirim>>): Promise<Dibuka> {
  const w = await siapKirim(mocks, ...a);
  m = w.m;
  return w;
}

const kartu = async (id: string) => (await m.kartu(id))!.card;
const kirim = async (id: string, version: unknown) =>
  (await m.kartu(id, "kirim", { version }))!.result;
const lolos = async (id: string, versi: string) =>
  (await m.kartu(id, "bukti", { version: versi }))!.result;
const emails = (id: string) =>
  m.rows<{ kind: string; result: string; idempotency_key: string }>(
    "SELECT kind, result, idempotency_key FROM order_emails WHERE order_id = ? ORDER BY created_at, attempt",
    id,
  );

/** A failed print of one document, recorded after whatever is there. */
async function cetakGagal(id: string, versi: string, dokumen: "laporan") {
  await putRecord(m.db, {
    orderId: id,
    kind: JENIS_BUKTI.bukti,
    item: `${versi} ${dokumen} ${m.now().toISOString()} gagal000`,
    body: {
      versi,
      dokumen,
      ok: false,
      problems: ["Bagian 7 tidak ada di PDF laporan."],
      opens: true,
      pages: 3,
      bytes: 1,
      judul: 9,
      printedAt: m.now().toISOString(),
    } satisfies BuktiPdf,
    now: m.now(),
  });
}

describe("Kirim's gate: READY, the latest print of both PDFs, and the verdict", () => {
  it("each condition is needed, the card says which is missing, and a refused Kirim publishes nothing", async () => {
    const { id, versi } = await buka();
    const perlu = async (kurang: string[]) => {
      const k = await kartu(id);
      expect(k.emas!.kirim).toEqual({ bisa: false, kurang });
      expect(k.canSend).toBe(false);
      expect(await kirim(id, versi)).toBe("kirim_belum");
      await tidakTerbit(m, id);
    };
    // Nothing yet.
    await perlu([
      "PDF laporan versi ini belum dicetak.",
      "PDF lampiran versi ini belum dicetak.",
      "Putusan Anda untuk versi ini belum ada.",
    ]);
    // Without a verdict: the verdict alone, and "layak" without the PDFs.
    expect((await putus(m, id, versi, "layak"))!.result).toBe(
      "putusan_dicatat",
    );
    await perlu([
      "PDF laporan versi ini belum dicetak.",
      "PDF lampiran versi ini belum dicetak.",
    ]);
    // Both PDFs printed and passed, the verdict "belum".
    expect(await lolos(id, versi)).toBe("bukti_lolos");
    expect((await putus(m, id, versi, "belum"))!.result).toBe(
      "putusan_dicatat",
    );
    await perlu(['Putusan Anda untuk versi ini masih "belum".']);
    // All three: Kirim is open.
    expect((await putus(m, id, versi, "layak"))!.result).toBe(
      "putusan_dicatat",
    );
    const k = await kartu(id);
    expect(k.emas!.kirim).toEqual({ bisa: true, kurang: [] });
    expect(k.canSend).toBe(true);
    await tidakTerbit(m, id);
  });

  it("without a verdict the PDFs alone open nothing", async () => {
    const { id, versi } = await buka();
    expect(await lolos(id, versi)).toBe("bukti_lolos");
    expect((await kartu(id)).emas!.kirim).toEqual({
      bisa: false,
      kurang: ["Putusan Anda untuk versi ini belum ada."],
    });
    expect(await kirim(id, versi)).toBe("kirim_belum");
    await tidakTerbit(m, id);
  });

  it("a print that did not pass keeps Kirim shut, for either document", async () => {
    let rusak: "laporan" | "lampiran" | null = "lampiran";
    const { id, versi } = await buka("synthetic", {
      ubah: (c) =>
        rusak && c.url.includes(`/r/print/${rusak}`)
          ? c.judul.filter((t) => !/^(7\. |Pertanyaan: )/.test(t))
          : c.judul,
    });
    await putus(m, id, versi, "layak");
    expect(await lolos(id, versi)).toBe("bukti_gagal");
    expect((await kartu(id)).emas!.kirim!.kurang).toEqual([
      "Cetakan terakhir PDF lampiran tidak lolos pemeriksaan.",
    ]);
    expect(await kirim(id, versi)).toBe("kirim_belum");
    rusak = null;
    expect(await lolos(id, versi)).toBe("bukti_lolos");
    expect((await kartu(id)).canSend).toBe(true);
    await tidakTerbit(m, id);
  });

  it("the LATEST print decides: a later failed print withdraws an earlier pass, and a later pass restores it", async () => {
    let kurang = false;
    const { id, versi } = await siap("synthetic", {
      ubah: (c) =>
        kurang ? c.judul.filter((t) => !t.startsWith("7. ")) : c.judul,
    });
    // The founder downloads the report's PDF, and this print is broken.
    kurang = true;
    const r = await m.tinjau(id, "unduh", {
      dokumen: "laporan",
      version: versi,
    });
    expect(((await r.json()) as { result: string }).result).toBe(
      "unduh_tidak_lolos",
    );
    const k = await kartu(id);
    expect(k.emas!.baca!.pdf).toMatchObject({
      laporan: { ok: false },
      lampiran: { ok: true },
    });
    expect(k.emas!.kirim).toEqual({
      bisa: false,
      kurang: ["Cetakan terakhir PDF laporan tidak lolos pemeriksaan."],
    });
    expect(k.canSend).toBe(false);
    expect(await kirim(id, versi)).toBe("kirim_belum");
    // Below the route the write refuses by itself.
    expect(
      await rilisEmas(m.db, { orderId: id, version: versi, now: m.now() }),
    ).toBe("not_ready");
    await tidakTerbit(m, id);
    // A later print that passes opens Kirim again.
    kurang = false;
    expect(await lolos(id, versi)).toBe("bukti_lolos");
    expect((await kartu(id)).canSend).toBe(true);
    expect(await kirim(id, versi)).toBe("sent");
  });

  it("a skipped extra step and a report not counted as a clinic-test result are no conditions: shown, and sendable", async () => {
    const { id, versi } = await buka("synthetic", {
      // No editor: READY passes it as "TANPA PENYUNTING".
      opsi: {
        jawab: (purpose) =>
          purpose === "resep-sunting-1"
            ? { lempar: new Error("503") }
            : undefined,
      },
      // And a step skipped for the cap: not a result of the clinic test.
      tulis: (l) => {
        const s = l.laporan as Record<string, unknown>;
        s.dilewatiBiaya = [{ langkah: "sunting-2", nomor: 1 }];
      },
    });
    const sebelum = await kartu(id);
    expect(sebelum.emas!.laporan!.status).toBe(
      "SIAP DIBACA (TANPA PENYUNTING)",
    );
    expect(sebelum.emas!.baca).toMatchObject({
      status: "Siap dibaca, tanpa penyunting",
      bukanHasilUji: true,
    });
    // The skipped step is on the card before any verdict.
    expect(sebelum.emas!.putusan).toBeNull();
    expect(await lolos(id, versi)).toBe("bukti_lolos");
    await putus(m, id, versi, "layak");
    const k = await kartu(id);
    expect(k.emas!.kirim).toEqual({ bisa: true, kurang: [] });
    // The card keeps saying it.
    expect(k.emas!.baca).toMatchObject({
      status: "Siap dibaca, tanpa penyunting",
      bukanHasilUji: true,
    });
    expect(await kirim(id, versi)).toBe("sent");
    expect(m.suratPelanggan()).toHaveLength(1);
  });

  it("the fact checker's flags are no condition: a report full of flags is sent all the same", async () => {
    const { id, versi } = await buka();
    await tulisUlang(m, id, (l) => {
      l.cek = {
        build: l.cek.build,
        dipotong: false,
        cek: {
          tanda: Array.from({ length: 50 }, (_, i) => ({
            jenis: "hitungan-nilai",
            baris: i + 1,
            kalimat: "kalimat",
            alasan: "berbeda",
          })),
          takTercek: [],
          ketiadaanTakTercek: [],
          ringkas: {},
        },
      };
    });
    expect((await kartu(id)).emas!.baca!.versi).toBe(versi);
    expect(await lolos(id, versi)).toBe("bukti_lolos");
    const r = (await putus(m, id, versi, "layak"))!;
    expect(r.card.emas!.perluDilihat).toMatchObject({ jumlah: { tanda: 50 } });
    expect(r.card.canSend).toBe(true);
    expect(await kirim(id, versi)).toBe("sent");
  });

  it("the version the card showed: another, or none, sends nothing", async () => {
    const { id, versi } = await siap();
    for (const v of [undefined, null, "", versi.slice(0, 16), "f".repeat(64)])
      expect(await kirim(id, v)).toBe("version_changed");
    await tidakTerbit(m, id);
    expect(
      await rilisEmas(m.db, {
        orderId: id,
        version: "f".repeat(64),
        now: m.now(),
      }),
    ).toBe("version_changed");
    expect(
      await rilisEmas(m.db, { orderId: id, version: "x", now: m.now() }),
    ).toBe("not_ready");
    await tidakTerbit(m, id);
  });
});

describe("the one write checks the gate again", () => {
  /** Releases directly, below the route and the card. */
  const rilis = (id: string, versi: string) =>
    rilisEmas(m.db, { orderId: id, version: versi, now: m.now() });

  it("a verdict or a print recorded meanwhile, a wait that ended, a link switched off: each alone refuses, and nothing is written", async () => {
    const { id, versi } = await siap();
    const set = (kolom: string, nilai: string | number | null) =>
      nilai === null
        ? m.rows(`UPDATE orders SET ${kolom} = NULL WHERE id = ?`, id)
        : m.rows(`UPDATE orders SET ${kolom} = ? WHERE id = ?`, nilai, id);
    const asli = (await m.order(id))!;
    const tolak = async () => {
      expect(await rilis(id, versi)).toBe("not_ready");
      // The same through `releaseVersion`, which every caller uses.
      expect(
        await releaseVersion(m.db, {
          orderId: id,
          version: versi,
          now: m.now(),
        }),
      ).toBe("not_ready");
    };
    // The order no longer waits with a finished report.
    for (const [kolom, nilai] of [
      ["release_status", "bengkel"],
      ["release_status", null],
      ["release_reason", "deadline"],
      ["state", "running"],
      ["link_off", 1],
    ] as const) {
      set(kolom, nilai);
      await tolak();
      set(kolom, (asli as unknown as Record<string, string | number>)[kolom]);
    }
    // A report already on the row (another writer's).
    set("report_json", JSON.stringify({ kind: "clinic-v1", markdown: "# x" }));
    await tolak();
    set("report_json", null);
    await tidakTerbit(m, id);

    // The verdict changed to "belum" after the card was read.
    expect(
      await catatPutusan(m.db, {
        orderId: id,
        versi,
        putusan: "belum",
        catatan: null,
        now: m.now(),
      }),
    ).toBe(true);
    await tolak();
    expect(
      await catatPutusan(m.db, {
        orderId: id,
        versi,
        putusan: "layak",
        catatan: null,
        now: m.now(),
      }),
    ).toBe(true);
    // A failed print of the report recorded after the one that passed.
    await cetakGagal(id, versi, "laporan");
    await tolak();
    m.rows(
      "DELETE FROM clinic_records WHERE order_id = ? AND kind = 'e-bukti-pdf' AND item LIKE '% gagal000'",
      id,
    );
    // The appendix was never printed.
    const lampiran = m.rows<{ item: string; body: string; created_at: string }>(
      "SELECT item, body, created_at FROM clinic_records WHERE order_id = ? AND kind = 'e-bukti-pdf' AND substr(item, 1, 74) = ?",
      id,
      `${versi} lampiran `,
    );
    expect(lampiran).toHaveLength(1);
    m.rows(
      "DELETE FROM clinic_records WHERE order_id = ? AND kind = 'e-bukti-pdf' AND item = ?",
      id,
      lampiran[0].item,
    );
    await tolak();
    m.rows(
      "INSERT INTO clinic_records (order_id, kind, item, body, cost_usd, ms, created_at) VALUES (?, 'e-bukti-pdf', ?, ?, 0, 0, ?)",
      id,
      lampiran[0].item,
      lampiran[0].body,
      lampiran[0].created_at,
    );
    // No verdict at all.
    const putusan = m.rows<{ item: string; body: string; created_at: string }>(
      "SELECT item, body, created_at FROM clinic_records WHERE order_id = ? AND kind = 'e-putusan' ORDER BY rowid",
      id,
    );
    m.rows(
      "DELETE FROM clinic_records WHERE order_id = ? AND kind = 'e-putusan'",
      id,
    );
    await tolak();
    for (const p of putusan)
      m.rows(
        "INSERT INTO clinic_records (order_id, kind, item, body, cost_usd, ms, created_at) VALUES (?, 'e-putusan', ?, ?, 0, 0, ?)",
        id,
        p.item,
        p.body,
        p.created_at,
      );
    // The summary record changed under the frozen version: READY's status
    // (code reads it), or the body hash (only the write's own check sees a
    // summary that changed between the read and the write).
    const ringkasan = m.record<Record<string, unknown>>(id, "e-laporan")!;
    const tulisRingkasan = (b: unknown) =>
      m.rows(
        "UPDATE clinic_records SET body = ? WHERE order_id = ? AND kind = 'e-laporan' AND item = ''",
        JSON.stringify(b),
        id,
      );
    tulisRingkasan({ ...ringkasan, status: "TERHENTI" });
    await tolak();
    tulisRingkasan(ringkasan);
    await tidakTerbit(m, id);
    // Everything back as it was: the very same call releases.
    expect(await rilis(id, versi)).toBe("released");
    expect(await rilis(id, versi)).toBe("already_released");
    expect((await m.order(id))!.release_version).toBe(versi);
  });

  it("what changes between the read and the write is seen by the write itself", async () => {
    const { id, versi } = await siap();
    /** The database as it is when something else writes right before the
     * release statement runs: `ubah` is applied at that very moment. */
    const tepatSebelumTulis = (ubah: () => void): SpendDb => {
      let sudah = false;
      return new Proxy(m.db, {
        get(target, prop, receiver) {
          if (prop !== "prepare") return Reflect.get(target, prop, receiver);
          return (sql: string) => {
            if (!sudah && /^\s*UPDATE orders\s+SET report_json/.test(sql)) {
              sudah = true;
              ubah();
            }
            return target.prepare(sql);
          };
        },
      }) as SpendDb;
    };
    const ambil = (kind: string) =>
      m.rows<{ item: string; body: string; created_at: string }>(
        "SELECT item, body, created_at FROM clinic_records WHERE order_id = ? AND kind = ? ORDER BY rowid",
        id,
        kind,
      );
    const hapus = (kind: string) =>
      m.rows(
        "DELETE FROM clinic_records WHERE order_id = ? AND kind = ?",
        id,
        kind,
      );
    const pasang = (
      kind: string,
      rows: Array<{ item: string; body: string; created_at: string }>,
    ) => {
      for (const r of rows)
        m.rows(
          "INSERT INTO clinic_records (order_id, kind, item, body, cost_usd, ms, created_at) VALUES (?, ?, ?, ?, 0, 0, ?)",
          id,
          kind,
          r.item,
          r.body,
          r.created_at,
        );
    };
    const ringkasan = ambil("e-laporan");
    const tulisRingkasan = (ubah: (b: Record<string, unknown>) => void) => {
      const b = JSON.parse(ringkasan[0].body) as Record<string, unknown>;
      ubah(b);
      m.rows(
        "UPDATE clinic_records SET body = ? WHERE order_id = ? AND kind = 'e-laporan' AND item = ''",
        JSON.stringify(b),
        id,
      );
    };
    const putusan = ambil("e-putusan");
    const bukti = ambil("e-bukti-pdf");
    const bekuLaporan = ambil("e-versi");
    const bekuLampiran = ambil("e-versi-lampiran");
    const kasus: Array<[string, () => void, () => void]> = [
      [
        "the verdict becomes belum",
        () =>
          pasang("e-putusan", [
            {
              item: `${versi} 000001`,
              body: JSON.stringify({ versi, putusan: "belum" }),
              created_at: m.now().toISOString(),
            },
          ]),
        () => {
          hapus("e-putusan");
          pasang("e-putusan", putusan);
        },
      ],
      [
        "a failed print of the appendix is recorded",
        () =>
          pasang("e-bukti-pdf", [
            {
              item: `${versi} lampiran ${m.now().toISOString()} gagal000`,
              body: JSON.stringify({ versi, dokumen: "lampiran", ok: false }),
              created_at: m.now().toISOString(),
            },
          ]),
        () => {
          hapus("e-bukti-pdf");
          pasang("e-bukti-pdf", bukti);
        },
      ],
      [
        "READY's status is no longer one that passed",
        () => tulisRingkasan((b) => (b.status = "TERHENTI")),
        () => tulisRingkasan(() => {}),
      ],
      [
        "the summary names another body",
        () => tulisRingkasan((b) => (b.isiSha = "0".repeat(64))),
        () => tulisRingkasan(() => {}),
      ],
      [
        "the summary names another appendix",
        () => tulisRingkasan((b) => (b.lampiranSha = "0".repeat(64))),
        () => tulisRingkasan(() => {}),
      ],
      [
        "the frozen report row is gone",
        () => hapus("e-versi"),
        () => pasang("e-versi", bekuLaporan),
      ],
      [
        "the frozen appendix row is gone",
        () => hapus("e-versi-lampiran"),
        () => pasang("e-versi-lampiran", bekuLampiran),
      ],
      [
        "the frozen appendix row names another appendix",
        () =>
          m.rows(
            "UPDATE clinic_records SET body = json_set(body, '$.sha256', ?) WHERE order_id = ? AND kind = 'e-versi-lampiran'",
            "0".repeat(64),
            id,
          ),
        () => {
          hapus("e-versi-lampiran");
          pasang("e-versi-lampiran", bekuLampiran);
        },
      ],
      [
        "the order goes to the workshop",
        () =>
          m.rows(
            "UPDATE orders SET release_status = 'bengkel' WHERE id = ?",
            id,
          ),
        () =>
          m.rows(
            "UPDATE orders SET release_status = 'awaiting' WHERE id = ?",
            id,
          ),
      ],
      [
        "the link is switched off",
        () => m.rows("UPDATE orders SET link_off = 1 WHERE id = ?", id),
        () => m.rows("UPDATE orders SET link_off = 0 WHERE id = ?", id),
      ],
    ];
    for (const [nama, ubah, pulih] of kasus) {
      expect(
        await rilisEmas(tepatSebelumTulis(ubah), {
          orderId: id,
          version: versi,
          now: m.now(),
        }),
        nama,
      ).toBe("not_ready");
      await tidakTerbit(m, id);
      pulih();
    }
    // Nothing changed at that moment: the same call releases.
    expect(
      await rilisEmas(
        tepatSebelumTulis(() => {}),
        { orderId: id, version: versi, now: m.now() },
      ),
    ).toBe("released");
  });

  // Astra's first probe.
  it("only the appendix changed after the verdict: Kirim is refused, for the records' appendix and for the frozen row's", async () => {
    // (a) The report's own appendix record changes: another version.
    const a = await siap();
    await tulisUlang(a.m, a.id, (l) => {
      l.lampiran.teks = `${l.lampiran.teks}\n\nSatu jawaban diubah.`;
    });
    // The card the founder still has open names the old version.
    expect(await kirim(a.id, a.versi)).toBe("kirim_belum");
    expect(
      await rilisEmas(m.db, {
        orderId: a.id,
        version: a.versi,
        now: m.now(),
      }),
    ).toBe("not_ready");
    // Opened again: a new version, with no verdict and no PDFs.
    const baru = await kartu(a.id);
    const versiBaru = baru.emas!.baca!.versi!;
    expect(versiBaru).not.toBe(a.versi);
    expect(baru.emas!.kirim!.kurang).toEqual([
      "PDF laporan versi ini belum dicetak.",
      "PDF lampiran versi ini belum dicetak.",
      "Putusan Anda untuk versi ini belum ada.",
    ]);
    for (const v of [a.versi, versiBaru]) {
      expect(await kirim(a.id, v)).toBe("kirim_belum");
      expect(
        await rilisEmas(m.db, { orderId: a.id, version: v, now: m.now() }),
      ).not.toBe("released");
    }
    await tidakTerbit(m, a.id);
    m.tutup();

    // (b) The frozen appendix row itself is changed by hand, its hash
    // field left as it was.
    const b = await siap();
    const baris = m.record<{ versi: string; sha256: string; teks: string }>(
      b.id,
      "e-versi-lampiran",
      b.versi,
    )!;
    m.rows(
      "UPDATE clinic_records SET body = ? WHERE order_id = ? AND kind = 'e-versi-lampiran'",
      JSON.stringify({ ...baris, teks: `${baris.teks}\n\nDiubah.` }),
      b.id,
    );
    const k = await kartu(b.id);
    expect(k.emas!.baca!.versi).toBe(b.versi);
    expect(k.emas!.kirim).toEqual({
      bisa: false,
      kurang: ["Lampiran versi ini hilang atau berubah sesudah dibekukan."],
    });
    expect(await kirim(b.id, b.versi)).toBe("kirim_belum");
    expect(
      await rilisEmas(m.db, { orderId: b.id, version: b.versi, now: m.now() }),
    ).toBe("not_ready");
    // The row gone altogether, or with another hash: the same.
    m.rows(
      "DELETE FROM clinic_records WHERE order_id = ? AND kind = 'e-versi-lampiran'",
      b.id,
    );
    expect(await kirim(b.id, b.versi)).toBe("kirim_belum");
    expect(
      await rilisEmas(m.db, { orderId: b.id, version: b.versi, now: m.now() }),
    ).toBe("not_ready");
    await tidakTerbit(m, b.id);
  });

  it("automatic delivery never releases it, with every condition met", async () => {
    const { id, s } = await siap("live");
    expect(await deliverClinicReport(s.d, (await m.order(id))!, "owner")).toBe(
      "waiting",
    );
    for (let i = 0; i < 3; i++) {
      await runOrders(s.d);
      m.majukan(61_000);
    }
    await tidakTerbit(m, id);
    expect((await m.order(id))!.release_reason).toBe("report_done");
  });
});

describe("Kirim releases exactly that version and sends one email", () => {
  it.each(["synthetic", "live"] as const)(
    "%s: the pair in the released shape, one email with both links, both pages and both PDFs from the emailed link",
    async (mode) => {
      const { id, versi, peramban } = await siap(mode);
      const beku = m.record<{
        title: string;
        markdown: string;
        overview: unknown;
        lampiranSha: string;
      }>(id, "e-versi", versi)!;
      const sebelum = m.suratPelanggan().length;
      expect(sebelum).toBe(0);
      const r = (await m.kartu(id, "kirim", { version: versi }))!;
      expect(r.result).toBe("sent");
      expect(r.card).toMatchObject({
        state: "delivered",
        releaseStatus: null,
        released: false,
        canSend: false,
      });
      // The order: delivered, the report on its row in the released
      // shape, the version, the link's hash; the pending secret gone.
      const o = (await m.order(id))!;
      expect(o.state).toBe("delivered");
      expect(o.release_version).toBe(versi);
      expect(o.release_link_pending ?? null).toBeNull();
      expect(o.link_off).toBe(0);
      expect(JSON.parse(o.report_json!)).toEqual({
        kind: "clinic-v2",
        version: versi,
        title: beku.title,
        markdown: beku.markdown,
        overview: beku.overview,
        appendix: { sha256: beku.lampiranSha },
      });
      // The row holds the report only, never the appendix.
      expect(o.report_json).not.toContain("Lampiran. Pertanyaan dan jawaban");
      const baris = {
        report_json: o.report_json!,
        intake_json: o.intake_json!,
        release_version: o.release_version ?? null,
      };
      expect(await laporanRilis(baris)).not.toBeNull();
      for (const dokumen of ["laporan", "lampiran"] as const)
        expect(
          await dokumenRilis(m.db, { orderId: id, row: baris, dokumen }),
        ).not.toBeNull();
      // One email to the clinic, naming and linking both documents with
      // the one secret.
      const surat = m.suratPelanggan();
      expect(surat).toHaveLength(1);
      const t = tautanSurat(surat[0]);
      expect(t.asal).toEqual([ASAL, ASAL]);
      expect(t.laporan).toBe(t.lampiran);
      expect(await sha256Hex(t.laporan)).toBe(o.link_hash);
      expect(surat[0].subject).toBe(
        "AI Visibility Report untuk Nirmala Dental sudah siap",
      );
      expect(surat[0].html).toContain(`${ASAL}/r#${t.laporan}`);
      expect(surat[0].html).toContain(`${ASAL}/r/lampiran#${t.laporan}`);
      expect(surat[0].html).toContain(">Buka laporan</a>");
      expect(surat[0].html).toContain(">Buka lampiran</a>");
      const nomor = await m.nomor(id);
      expect(surat[0].idempotencyKey).toBe(
        `nuave-order-${nomor}-release-${versi.slice(0, 12)}-${o.link_hash!.slice(0, 12)}`,
      );
      expect(emails(id)).toEqual([
        {
          kind: "ready",
          result: "accepted",
          idempotency_key: surat[0].idempotencyKey,
        },
      ]);
      // The founder's "terkirim" notice, once.
      expect(
        m.rows(
          "SELECT subject FROM founder_notices WHERE kind = 'clinic_order_delivered'",
        ),
      ).toEqual([{ subject: nomor }]);
      // From the emailed link: the report and the appendix open, each its
      // own document of that version.
      const laporan = await halaman({ secret: t.laporan });
      expect(laporan.status).toBe(200);
      const isiLaporan = (
        (await laporan.json()) as { report: unknown; synthetic: boolean }
      ).report;
      expect(isLaporanV2(isiLaporan)).toBe(true);
      expect(isiLaporan).toMatchObject({
        version: versi,
        title: beku.title,
        markdown: beku.markdown,
      });
      const lampiran = await halaman({ secret: t.lampiran, doc: "lampiran" });
      expect(lampiran.status).toBe(200);
      const isiLampiran = ((await lampiran.json()) as { report: unknown })
        .report;
      expect(isLampiranV2(isiLampiran)).toBe(true);
      expect(isiLampiran).toMatchObject({
        version: versi,
        markdown: m.record<{ teks: string }>(id, "e-versi-lampiran", versi)!
          .teks,
      });
      // And both PDFs download from it.
      const dicetak = peramban.cetakan.length;
      expect((await unduhPdf({ secret: t.laporan })).status).toBe(200);
      expect(
        (await unduhPdf({ secret: t.laporan, doc: "lampiran" })).status,
      ).toBe(200);
      expect(
        peramban.cetakan.slice(dicetak).map((c) => c.report),
      ).toMatchObject([
        { kind: "clinic-v2", version: versi },
        { kind: "clinic-v2-lampiran", version: versi },
      ]);
      // A second Kirim does nothing new.
      expect(await kirim(id, versi)).toBe("not_waiting");
      expect(m.suratPelanggan()).toHaveLength(1);
      expect(emails(id)).toHaveLength(1);
      expect((await m.order(id))!.link_hash).toBe(o.link_hash);
    },
  );

  it("the email, word for word", async () => {
    const { id, versi } = await siap("live");
    expect(await kirim(id, versi)).toBe("sent");
    const surat = m.suratPelanggan()[0];
    const { laporan: rahasia } = tautanSurat(surat);
    const amati = /Jawaban diamati pada (\d+ \S+ \d{4}) \(UTC\)\./.exec(
      surat.text,
    )![1];
    expect(surat.to).toBe(EMAIL);
    expect(surat.text).toBe(
      [
        "Laporan Anda sudah siap.",
        `AI Visibility Report untuk Nirmala Dental, Depok. Jawaban diamati pada ${amati} (UTC).`,
        "Laporan ini terdiri atas dua dokumen. Laporan berisi posisi klinik Anda di jawaban AI, sebabnya, dan pekerjaan yang perlu didahulukan. Lampiran berisi semua pertanyaan dan jawaban AI selengkapnya.",
        `Buka laporan: ${ASAL}/r#${rahasia}`,
        `Buka lampiran: ${ASAL}/r/lampiran#${rahasia}`,
        "Di tiap halaman, pilih Download PDF untuk menyimpan versi PDF dokumen itu.",
        "Kedua link ini pribadi. Siapa pun yang memegangnya bisa membuka laporan dan lampirannya, jadi jangan teruskan email ini. Link berlaku 12 bulan.",
        "Laporan ini merekam jawaban model AI untuk 18 pertanyaan pada satu waktu. Jawaban dapat berubah.",
        "Ada masalah dengan laporan? Balas email ini atau tulis ke support@nuave.ai.",
        `Nomor pesanan: ${await m.nomor(id)}`,
      ].join("\n\n"),
    );
    // No dash of either kind, and nothing of the engine's own words.
    expect(surat.text).not.toMatch(/[—–]|resep|putusan|mesin|tinjau/);
  });

  it("a double click sends one email with one link", async () => {
    const { id, versi } = await siap("live");
    const pos = suratSepertiResend();
    mocks.mail.sender = pos.sender;
    const dua = await Promise.all([kirim(id, versi), kirim(id, versi)]);
    expect(dua).toContain("sent");
    expect(pos.inbox()).toHaveLength(1);
    expect(new Set(pos.calls.map((x) => x.idempotencyKey)).size).toBe(1);
    expect(new Set(pos.calls.map((x) => tautanSurat(x).laporan)).size).toBe(1);
    expect((await m.order(id))!.state).toBe("delivered");
    expect(await kirim(id, versi)).toBe("not_waiting");
    expect(pos.inbox()).toHaveLength(1);
    expect(
      (await halaman({ secret: tautanSurat(pos.inbox()[0]).laporan })).status,
    ).toBe(200);
  });

  it("the email service refuses: the version stays released, and Kirim again sends the same email with the same link", async () => {
    const { id, versi } = await siap("live");
    // The first attempt's three tries all fail.
    const pos = suratSepertiResend((call) => call <= 3);
    mocks.mail.sender = pos.sender;
    const r = (await m.kartu(id, "kirim", { version: versi }))!;
    expect(r.result).toBe("send_pending");
    expect(r.card).toMatchObject({ released: true, canSend: false });
    expect(pos.inbox()).toEqual([]);
    const antara = (await m.order(id))!;
    expect(antara.state).toBe("reporting");
    expect(antara.release_version).toBe(versi);
    expect(antara.release_link_pending).toBeTruthy();
    // Released: the verdict can no longer change, and nothing else of the
    // order moves but Kirim again or Tutup.
    expect((await putus(m, id, versi, "belum"))!.result).toBe("released");
    expect((await m.kartu(id, "lanjutkan"))!.result).toBe("released");
    expect(await kirim(id, "f".repeat(64))).toBe("version_changed");
    expect(await kirim(id, versi)).toBe("sent");
    expect(pos.inbox()).toHaveLength(1);
    expect(new Set(pos.calls.map((x) => x.idempotencyKey)).size).toBe(1);
    expect(tautanSurat(pos.inbox()[0]).laporan).toBe(
      antara.release_link_pending,
    );
    expect((await m.order(id))!.link_hash).toBe(antara.link_hash);
    expect(emails(id).map((e) => e.result)).toEqual(["failed", "accepted"]);
  });

  it("released, then the report's records change: Kirim again names no version that can be sent, and only Tutup is left", async () => {
    const { id, versi } = await siap("live");
    const pos = suratSepertiResend();
    mocks.mail.sender = pos.sender;
    expect(
      await releaseVersion(m.db, { orderId: id, version: versi, now: m.now() }),
    ).toBe("released");
    // The appendix record changes under the released version, and the
    // card, opened again, freezes another version of the records.
    await tulisUlang(m, id, (l) => {
      l.lampiran.teks = `${l.lampiran.teks}\n\nSatu jawaban diubah.`;
    });
    const k = await kartu(id);
    const versiBaru = k.emas!.baca!.versi!;
    expect(versiBaru).not.toBe(versi);
    expect(k.released).toBe(true);
    // Neither version is sent: the released one is not what the card
    // shows, and the one it shows is not the released one.
    for (const v of [versi, versiBaru])
      expect(await kirim(id, v)).toBe("version_changed");
    for (const v of [versiBaru, "x", "f".repeat(64)])
      expect(
        await releaseVersion(m.db, { orderId: id, version: v, now: m.now() }),
      ).toBe("version_changed");
    expect(pos.calls).toEqual([]);
    expect((await m.order(id))!.release_version).toBe(versi);
    // The released pair itself is as it was, and readable.
    const rahasia = (await m.order(id))!.release_link_pending!;
    expect((await halaman({ secret: rahasia })).status).toBe(200);
    expect((await m.kartu(id, "tutup"))!.result).toBe("closed");
    await netral(await halaman({ secret: rahasia }));
    expect(pos.calls).toEqual([]);
  });

  it("interrupted after the release, before any email: Kirim again sends the one email", async () => {
    const { id, versi } = await siap("live");
    const pos = suratSepertiResend();
    mocks.mail.sender = pos.sender;
    // The release write alone, as a Worker that stops right after it.
    expect(
      await releaseVersion(m.db, { orderId: id, version: versi, now: m.now() }),
    ).toBe("released");
    expect(pos.calls).toEqual([]);
    expect((await kartu(id)).released).toBe(true);
    expect(await kirim(id, versi)).toBe("sent");
    expect(pos.inbox()).toHaveLength(1);
    expect((await m.order(id))!.state).toBe("delivered");
  });

  // Astra's third probe.
  it("interrupted after the email was accepted, before it was recorded: the retry ends with one email", async () => {
    const { id, versi } = await siap("live");
    const pos = suratSepertiResend();
    mocks.mail.sender = pos.sender;
    // The database as a Worker that stops right after the email service
    // accepted the email: the record of that send is never written.
    const asli = mocks.getCloudflareContext.getMockImplementation()!;
    let berhenti = false;
    mocks.getCloudflareContext.mockImplementation(() => {
      const c = asli() as {
        env: Record<string, unknown> & { SPEND_DB: SpendDb };
      };
      return {
        env: {
          ...c.env,
          SPEND_DB: new Proxy(c.env.SPEND_DB, {
            get(target, prop, receiver) {
              if (prop !== "prepare")
                return Reflect.get(target, prop, receiver);
              return (sql: string) => {
                if (!berhenti && sql.includes("INSERT INTO order_emails")) {
                  berhenti = true;
                  throw new Error("worker stopped");
                }
                return target.prepare(sql);
              };
            },
          }),
        },
      };
    });
    // The request dies: the route answers nothing of the card.
    expect(await m.kartu(id, "kirim", { version: versi })).toBeNull();
    expect(berhenti).toBe(true);
    mocks.getCloudflareContext.mockImplementation(asli);
    // The email is in the clinic's inbox, and nothing says so on record.
    expect(pos.inbox()).toHaveLength(1);
    expect(emails(id)).toEqual([]);
    const antara = (await m.order(id))!;
    expect(antara.state).toBe("reporting");
    expect(antara.release_status).toBe("awaiting");
    expect(antara.release_version).toBe(versi);
    expect(
      m.rows(
        "SELECT subject FROM founder_notices WHERE kind = 'clinic_order_delivered'",
      ),
    ).toEqual([]);
    const k = await kartu(id);
    expect(k).toMatchObject({ released: true, canSend: false });
    // The retry: the same key, so the service delivers nothing again.
    m.majukan(5 * 60_000);
    expect(await kirim(id, versi)).toBe("sent");
    expect(pos.calls).toHaveLength(2);
    expect(pos.calls[1].idempotencyKey).toBe(pos.calls[0].idempotencyKey);
    expect(pos.calls[1].text).toBe(pos.calls[0].text);
    expect(pos.inbox()).toHaveLength(1);
    expect((await m.order(id))!.state).toBe("delivered");
    expect(emails(id).map((e) => e.result)).toEqual(["accepted"]);
    // The emailed link opens both documents.
    const t = tautanSurat(pos.inbox()[0]);
    expect((await halaman({ secret: t.laporan })).status).toBe(200);
    expect(
      (await halaman({ secret: t.lampiran, doc: "lampiran" })).status,
    ).toBe(200);
    expect(
      m.rows(
        "SELECT subject FROM founder_notices WHERE kind = 'clinic_order_delivered'",
      ),
    ).toHaveLength(1);
  });

  it("Tutup after a release whose email was never accepted: the link stops, and nothing is sent", async () => {
    const { id, versi } = await siap("live");
    const pos = suratSepertiResend(() => true);
    mocks.mail.sender = pos.sender;
    expect(await kirim(id, versi)).toBe("send_pending");
    const rahasia = (await m.order(id))!.release_link_pending!;
    expect((await halaman({ secret: rahasia })).status).toBe(200);
    expect((await m.kartu(id, "tutup"))!.result).toBe("closed");
    await netral(await halaman({ secret: rahasia }));
    await netral(await halaman({ secret: rahasia, doc: "lampiran" }));
    expect(pos.inbox()).toEqual([]);
    // A closed order: Kirim has nothing to send, and the card says why.
    expect(await kirim(id, versi)).toBe("kirim_belum");
    const k = await kartu(id);
    expect(k).toMatchObject({ state: "failed", released: false });
    expect(k.emas!.kirim).toEqual({
      bisa: false,
      kurang: ["Pesanan ini tidak sedang menunggu Anda."],
    });
    expect(pos.inbox()).toEqual([]);
  });
});

// Astra's second probe.
describe("print codes swapped, and the link revoked: both fail closed", () => {
  it("a released pair's print code opens only its own document; with the link switched off nothing opens and nothing is sent", async () => {
    const { id, versi } = await siap("live");
    expect(await kirim(id, versi)).toBe("sent");
    const rahasia = tautanSurat(m.suratPelanggan()[0]).laporan;
    // Browser Run that never opens the page: the codes stay unspent.
    m.peramban.cetak = async () =>
      new Response(pdfTiruan(["x"]).slice().buffer, {
        headers: { "Content-Type": "application/pdf" },
      });
    const duaKode = async () => {
      const dari = m.cetak.length;
      expect((await unduhPdf({ secret: rahasia })).status).toBe(200);
      expect(
        (await unduhPdf({ secret: rahasia, doc: "lampiran" })).status,
      ).toBe(200);
      const [laporan, lampiran] = m.cetak.slice(dari).map((u) => {
        const url = new URL(u);
        return { jalur: url.pathname, kode: url.hash.slice(1) };
      });
      expect([laporan.jalur, lampiran.jalur]).toEqual([
        "/r/print/laporan",
        "/r/print/lampiran",
      ]);
      return { laporan: laporan.kode, lampiran: lampiran.kode };
    };
    // Swapped: each opens nothing, and is spent by the try.
    const a = await duaKode();
    await netral(await halaman({ print_token: a.laporan, doc: "lampiran" }));
    await netral(await halaman({ print_token: a.lampiran, doc: "laporan" }));
    await netral(await halaman({ print_token: a.laporan, doc: "laporan" }));
    await netral(await halaman({ print_token: a.lampiran, doc: "lampiran" }));
    // Sent as the old print page sends it (no document): nothing.
    const b = await duaKode();
    await netral(await halaman({ print_token: b.laporan }));
    // Its own document: opened, once.
    const r = await halaman({ print_token: b.lampiran, doc: "lampiran" });
    expect(r.status).toBe(200);
    expect(
      ((await r.json()) as { report: { kind: string; version: string } })
        .report,
    ).toMatchObject({ kind: "clinic-v2-lampiran", version: versi });
    await netral(await halaman({ print_token: b.lampiran, doc: "lampiran" }));

    // The link is revoked (support `off`), with two fresh codes in hand.
    const c = await duaKode();
    expect(await switchLinkOff(m.db, id)).toBe(true);
    await netral(await halaman({ secret: rahasia }));
    await netral(await halaman({ secret: rahasia, doc: "lampiran" }));
    await netral(await unduhPdf({ secret: rahasia }));
    await netral(await unduhPdf({ secret: rahasia, doc: "lampiran" }));
    await netral(await halaman({ print_token: c.laporan, doc: "laporan" }));
    await netral(await halaman({ print_token: c.lampiran, doc: "lampiran" }));
    expect(m.suratPelanggan()).toHaveLength(1);
  });

  it("a link switched off before Kirim, or between the release and its email: nothing is released, nothing is sent", async () => {
    const { id, versi } = await siap("live");
    await switchLinkOff(m.db, id);
    expect((await kartu(id)).emas!.kirim).toEqual({
      bisa: false,
      kurang: ["Tautan pesanan ini sudah dimatikan."],
    });
    expect(await kirim(id, versi)).toBe("kirim_belum");
    await tidakTerbit(m, id);
    m.rows("UPDATE orders SET link_off = 0 WHERE id = ?", id);
    // Released, then switched off before the email went out.
    expect(
      await releaseVersion(m.db, { orderId: id, version: versi, now: m.now() }),
    ).toBe("released");
    const rahasia = (await m.order(id))!.release_link_pending!;
    await switchLinkOff(m.db, id);
    expect(await kirim(id, versi)).toBe("send_pending");
    expect(m.suratPelanggan()).toEqual([]);
    expect(emails(id)).toEqual([]);
    await netral(await halaman({ secret: rahasia }));
    await netral(await halaman({ secret: rahasia, doc: "lampiran" }));
  });

  it("the founder's two proof codes, swapped, open nothing either", async () => {
    const { id, versi } = await buka();
    m.peramban.cetak = async () =>
      new Response(pdfTiruan(["x"]).slice().buffer, {
        headers: { "Content-Type": "application/pdf" },
      });
    await m.kartu(id, "bukti", { version: versi });
    const [laporan, lampiran] = m.cetak.map((u) => new URL(u).hash.slice(1));
    await netral(await halaman({ print_token: laporan, doc: "lampiran" }));
    await netral(await halaman({ print_token: lampiran, doc: "laporan" }));
    await netral(await halaman({ print_token: laporan, doc: "laporan" }));
    await netral(await halaman({ print_token: lampiran, doc: "lampiran" }));
    await tidakTerbit(m, id);
  });
});
