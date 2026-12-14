// @vitest-environment node
/**
 * PR 8 of the gold recipe port (the founder, 14 December 2026): a paid
 * report no longer stops at its format or at the printer.
 *
 * 1. A report with "### Hal 1:" for "### Hal 1." and one leftover "[H-4]"
 *    goes from the engine to ONE sent email: READY finds both, they are
 *    warnings on the card before the verdict, the report stays SIAP
 *    DIBACA, its version is frozen, the verdict is recorded, both PDFs
 *    open, and Kirim sends the very version shown.
 * 2. "Kirim tanpa PDF": after the printer failed, the founder chooses to
 *    send the two web links without PDFs. The choice is written once per
 *    version, refused before a failure and after the release; the gate and
 *    the release's own write accept it; the verdict is still required;
 *    the email is the same.
 *
 * The real runner, review route and report routes on a local SQLite D1;
 * Browser Run's stand-in opens the print pages through the report route;
 * the email service is a recording mailbox. No model or provider is
 * called.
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

import { SYNTHETIC_LABEL } from "../providers-synthetic";
import { putRecord } from "../records";
import { tidakTerbit } from "./baca.test-helper";
import { JENIS_BUKTI, pilihTanpaPdf, type BuktiPdf } from "./bukti-pdf";
import { dibuka, putus, siapKirim, tautanSurat } from "./kirim.test-helper";
import { rilisEmas } from "./kirim";
import { EMAIL, type Mesin } from "./mesin.test-helper";
import { jawabanSintetisEmas } from "./sintetis";

vi.setConfig({ testTimeout: 120_000 });

let m: Mesin;
afterEach(() => m?.tutup());

/** The writer's last part, with the two format slips of the pre-mortem:
 * "### Hal 1:" for "### Hal 1.", and one leftover "[H-4]". */
const NASKAH_5 = jawabanSintetisEmas("resep-naskah-5", {
  name: "Nirmala Dental",
  area: "Depok",
  label: SYNTHETIC_LABEL,
})!
  .replace("### Hal 1. ", "### Hal 1: ")
  .replace("## 7. ", "Satu rujukan tertinggal [H-4] di sini.\n\n## 7. ");

const kartu = async (id: string) => (await m.kartu(id))!.card;

describe("format is a warning: a report with two format slips reaches the clinic", () => {
  it.each(["synthetic", "live"] as const)(
    '%s: "### Hal 1:" and one leftover "[H-4]" go from the engine to one sent email',
    async (mode) => {
      expect(NASKAH_5).toContain("### Hal 1: ");
      expect(NASKAH_5).toContain("[H-4]");
      const w = await dibuka(mocks, mode, {
        opsi: {
          jawab: (purpose) =>
            purpose === "resep-naskah-5" ? { text: NASKAH_5 } : undefined,
        },
      });
      m = w.m;
      const { id, versi } = w;
      // The engine: READY found both, and the report stays ready.
      const ringkas = m.record<{
        status: string;
        kurang: string[];
        tahan: string[];
      }>(id, "e-laporan")!;
      expect(ringkas.status).toBe("SIAP DIBACA");
      expect(ringkas.tahan).toEqual([]);
      expect(ringkas.kurang).toEqual(
        expect.arrayContaining([
          "bagian 6 memuat 2 hal yang perlu dikerjakan, bukan tiga",
          "ada tanda dalam kurung siku yang tertinggal",
        ]),
      );
      expect((await m.order(id))!.release_reason).toBe("report_done");
      // The card: ready, with the warnings shown before any verdict.
      const k = await kartu(id);
      expect(k.emas!.baca).toMatchObject({
        siap: true,
        status: "Siap dibaca",
        alasan: [],
      });
      expect(k.emas!.baca!.bentuk).toEqual(
        expect.arrayContaining([
          "Bagian 6 memuat 2 hal yang perlu dikerjakan, bukan tiga.",
          "Ada tanda dalam kurung siku yang tertinggal.",
        ]),
      );
      expect(k.emas!.putusan).toBeNull();
      // The version holds the very text with both slips.
      const beku = m.record<{ markdown: string }>(id, "e-versi", versi)!;
      expect(beku.markdown).toContain("### Hal 1: ");
      expect(beku.markdown).toContain("[H-4]");
      // Both PDFs open, the verdict: Kirim is open.
      expect((await m.kartu(id, "bukti", { version: versi }))!.result).toBe(
        "bukti_lolos",
      );
      expect((await putus(m, id, versi, "layak"))!.result).toBe(
        "putusan_dicatat",
      );
      expect((await kartu(id)).emas!.kirim).toEqual({ bisa: true, kurang: [] });
      // Kirim: one email, the version shown.
      expect(m.suratPelanggan()).toEqual([]);
      const r = (await m.kartu(id, "kirim", { version: versi }))!;
      expect(r.result).toBe("sent");
      expect(m.suratPelanggan()).toHaveLength(1);
      const o = (await m.order(id))!;
      expect(o.state).toBe("delivered");
      expect(o.release_version).toBe(versi);
      expect(JSON.parse(o.report_json!).markdown).toBe(beku.markdown);
      tautanSurat(m.suratPelanggan()[0]);
      // A second Kirim sends nothing more.
      await m.kartu(id, "kirim", { version: versi });
      expect(m.suratPelanggan()).toHaveLength(1);
    },
  );
});

describe('"Kirim tanpa PDF" after a printer failure', () => {
  const pilih = async (id: string, version: unknown) =>
    (await m.kartu(id, "tanpa_pdf", { version }))!;

  it.each(["synthetic", "live"] as const)(
    "%s: refused before a failure; after it, chosen once for the version, the gate and the release accept it, the verdict is still needed, one email with the two links",
    async (mode) => {
      const w = await dibuka(mocks, mode);
      m = w.m;
      const { id, versi } = w;
      // Before any proof print failed: not offered, and refused.
      expect((await kartu(id)).emas!.baca!.tanpaPdf).toEqual({
        dipilih: false,
        at: null,
        boleh: false,
      });
      expect((await pilih(id, versi)).result).toBe("tanpa_pdf_ditolak");
      expect(m.record(id, JENIS_BUKTI.tanpaPdf, versi)).toBeNull();
      // Browser Run is down: both proof prints fail at the printer.
      m.peramban.cetak = async () => new Response("down", { status: 503 });
      expect((await m.kartu(id, "bukti", { version: versi }))!.result).toBe(
        "cetak_gagal",
      );
      let k = await kartu(id);
      expect(k.emas!.baca!.tanpaPdf).toEqual({
        dipilih: false,
        at: null,
        boleh: true,
      });
      expect(k.emas!.kirim!.kurang).toEqual([
        "PDF laporan versi ini gagal dicetak pada percobaan terakhir.",
        "PDF lampiran versi ini gagal dicetak pada percobaan terakhir.",
        "Putusan Anda untuk versi ini belum ada.",
      ]);
      // Only for the version shown.
      for (const v of [undefined, "", "0".repeat(64)])
        expect((await pilih(id, v)).result).toBe("versi_berubah");
      // Chosen.
      const r = await pilih(id, versi);
      expect(r.result).toBe("tanpa_pdf_dicatat");
      k = r.card as typeof k;
      expect(k.emas!.baca!.tanpaPdf).toMatchObject({
        dipilih: true,
        at: expect.any(String),
      });
      // The PDFs are no condition any more; the verdict still is.
      expect(k.emas!.kirim).toEqual({
        bisa: false,
        kurang: ["Putusan Anda untuk versi ini belum ada."],
      });
      expect((await m.kartu(id, "kirim", { version: versi }))!.result).toBe(
        "kirim_belum",
      );
      await tidakTerbit(m, id);
      // Written once: a second choice changes nothing.
      const pertama = m.record<{ at: string }>(
        id,
        JENIS_BUKTI.tanpaPdf,
        versi,
      )!;
      m.majukan(60_000);
      expect((await pilih(id, versi)).result).toBe("tanpa_pdf_dicatat");
      expect(m.record(id, JENIS_BUKTI.tanpaPdf, versi)).toEqual(pertama);
      expect(
        m.rows(
          "SELECT item FROM clinic_records WHERE order_id = ? AND kind = ?",
          id,
          JENIS_BUKTI.tanpaPdf,
        ),
      ).toHaveLength(1);
      // "belum": still shut.
      expect((await putus(m, id, versi, "belum"))!.result).toBe(
        "putusan_dicatat",
      );
      expect((await kartu(id)).emas!.kirim!.bisa).toBe(false);
      // "layak": Kirim opens and sends one email with the two links.
      expect((await putus(m, id, versi, "layak"))!.result).toBe(
        "putusan_dicatat",
      );
      expect((await kartu(id)).emas!.kirim).toEqual({ bisa: true, kurang: [] });
      const kirim = (await m.kartu(id, "kirim", { version: versi }))!;
      expect(kirim.result).toBe("sent");
      expect(m.suratPelanggan()).toHaveLength(1);
      const surat = m.suratPelanggan()[0];
      expect(surat.to).toBe(EMAIL);
      const tautan = tautanSurat(surat);
      expect(tautan.laporan).toBe(tautan.lampiran);
      expect((await m.order(id))!.release_version).toBe(versi);
      // After the release: refused.
      expect((await pilih(id, versi)).result).not.toBe("tanpa_pdf_dicatat");
    },
  );

  it("the release's own write needs the choice or both proofs: a choice for another version, or none, releases nothing", async () => {
    const w = await dibuka(mocks, "synthetic");
    m = w.m;
    const { id, versi } = w;
    m.peramban.cetak = async () => new Response("down", { status: 503 });
    await m.kartu(id, "bukti", { version: versi });
    expect((await putus(m, id, versi, "layak"))!.result).toBe(
      "putusan_dicatat",
    );
    // No choice: the write refuses, whatever the caller says.
    expect(
      await rilisEmas(m.db, { orderId: id, version: versi, now: m.now() }),
    ).toBe("not_ready");
    // A choice for another version (forged): still refused.
    m.rows(
      "INSERT INTO clinic_records (order_id, kind, item, body, cost_usd, ms, created_at) VALUES (?, ?, ?, '{}', 0, 0, ?)",
      id,
      JENIS_BUKTI.tanpaPdf,
      "f".repeat(64),
      m.now().toISOString(),
    );
    expect(
      await rilisEmas(m.db, { orderId: id, version: versi, now: m.now() }),
    ).toBe("not_ready");
    await tidakTerbit(m, id);
    // The choice for this version: released.
    expect(
      await pilihTanpaPdf(m.db, { orderId: id, versi, now: m.now() }),
    ).toBe(true);
    expect(
      await rilisEmas(m.db, { orderId: id, version: versi, now: m.now() }),
    ).toBe("released");
  });

  it("after the release the choice is refused by its own write, whatever failed", async () => {
    const w = await siapKirim(mocks, "synthetic");
    m = w.m;
    const { id, versi } = w;
    expect((await m.kartu(id, "kirim", { version: versi }))!.result).toBe(
      "sent",
    );
    // A proof print that did not open, recorded after the release.
    await putRecord(m.db, {
      orderId: id,
      kind: JENIS_BUKTI.bukti,
      item: `${versi} lampiran ${m.now().toISOString()} gagal000`,
      body: {
        versi,
        dokumen: "lampiran",
        ok: false,
        problems: ["PDF tidak bisa dibuka."],
        opens: false,
        pages: 0,
        bytes: 9,
        judul: 0,
        printedAt: m.now().toISOString(),
      } satisfies BuktiPdf,
      now: m.now(),
    });
    expect(
      await pilihTanpaPdf(m.db, { orderId: id, versi, now: m.now() }),
    ).toBe(false);
    expect(m.record(id, JENIS_BUKTI.tanpaPdf, versi)).toBeNull();
  });

  it("the choice's own write refuses a released version whose email is still pending, and a version never frozen", async () => {
    const w = await siapKirim(mocks, "synthetic");
    m = w.m;
    const { id, versi } = w;
    const gagal = async (v: string) =>
      putRecord(m.db, {
        orderId: id,
        kind: JENIS_BUKTI.bukti,
        item: `${v} lampiran ${m.now().toISOString()} gagal${v.slice(0, 3)}`,
        body: {
          versi: v,
          dokumen: "lampiran",
          ok: false,
          problems: ["PDF tidak bisa dibuka."],
          opens: false,
          pages: 0,
          bytes: 9,
          judul: 0,
          printedAt: m.now().toISOString(),
        } satisfies BuktiPdf,
        now: m.now(),
      });
    // A version never frozen, with a failed proof of its own: refused.
    const lain = "e".repeat(64);
    await gagal(lain);
    expect(
      await pilihTanpaPdf(m.db, { orderId: id, versi: lain, now: m.now() }),
    ).toBe(false);
    expect(m.record(id, JENIS_BUKTI.tanpaPdf, lain)).toBeNull();
    // Released, the email not yet sent: the order still waits, and the
    // choice is refused all the same.
    expect(
      await rilisEmas(m.db, { orderId: id, version: versi, now: m.now() }),
    ).toBe("released");
    const o = (await m.order(id))!;
    expect(o).toMatchObject({
      state: "reporting",
      release_status: "awaiting",
      release_version: versi,
    });
    await gagal(versi);
    expect(
      await pilihTanpaPdf(m.db, { orderId: id, versi, now: m.now() }),
    ).toBe(false);
    expect(m.record(id, JENIS_BUKTI.tanpaPdf, versi)).toBeNull();
  });

  it("a PDF that did not open offers it too; a failed download does not", async () => {
    let palsu = false;
    const w = await dibuka(mocks, "synthetic", {
      ubah: (c) => (palsu ? null : c.judul),
    });
    m = w.m;
    const { id, versi } = w;
    palsu = true;
    // A download that did not open: no proof, nothing offered.
    await m.tinjau(id, "unduh", { dokumen: "lampiran", version: versi });
    expect((await kartu(id)).emas!.baca!.tanpaPdf.boleh).toBe(false);
    expect(
      await pilihTanpaPdf(m.db, { orderId: id, versi, now: m.now() }),
    ).toBe(false);
    // A proof print whose PDF did not open: offered.
    expect((await m.kartu(id, "bukti", { version: versi }))!.result).toBe(
      "bukti_gagal",
    );
    expect((await kartu(id)).emas!.baca!.tanpaPdf.boleh).toBe(true);
    expect((await pilih(id, versi)).result).toBe("tanpa_pdf_dicatat");
  });
});
