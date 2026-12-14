// @vitest-environment node
/**
 * Gold recipe port, PR 7a, part F: the pages and PDF routes of a released
 * gold recipe pair. Given an order with a released pair (a version, a
 * link secret, the body on the order's row and the appendix in its own
 * row), they serve the right two documents under the one link secret,
 * with the same expiry and switch-off. Since PR 7b the founder's Kirim
 * makes such a pair through its gate (`kirim-rilis.test.ts`) and sends
 * its one email.
 *
 * The released pair is made BY HAND here, in the shape `RilisEmas`
 * (versi.ts) writes down, which is the state Kirim leaves when it is
 * interrupted right after its release write. The real report and PDF routes and the
 * real runner on a local SQLite D1; a stand-in for Browser Run that opens
 * the print pages through the report route. No model or provider is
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

import { POST as pdfPOST } from "../../../app/api/report/pdf/route";
import { POST as reportPOST } from "../../../app/api/report/route";
import { newLinkSecret, sha256Hex } from "../../orders/link-secret";
import { ordersDueForPurge, purgeOrder } from "../../orders/retention";
import { deliverClinicReport, runOrders } from "../../orders/runner";
import { releaseVersion } from "../release";
import { siapDitinjau, tulisUlang } from "./baca.test-helper";
import { bukaPdf } from "./buka-pdf";
import { JENIS_BUKTI, type TandaCetak } from "./bukti-pdf";
import { perambanTiruan } from "./cetak.test-helper";
import { ASAL, type Mesin } from "./mesin.test-helper";
import { BATAS_BAIT_BARIS, baitBaris } from "./percobaan";

vi.setConfig({ testTimeout: 90_000 });

let m: Mesin;
afterEach(() => m?.tutup());

type Rilis = {
  id: string;
  versi: string;
  secret: string;
  s: Awaited<ReturnType<typeof siapDitinjau>>["s"];
  peramban: ReturnType<typeof perambanTiruan>;
};

/**
 * A gold recipe order with a finished report, its version frozen by
 * opening the card, then released BY HAND as PR 7b's Kirim would leave
 * it, the email not yet accepted: the report on the order's row, the
 * released version, the link's hash and expiry, the secret pending. The
 * appendix is the row the freeze wrote.
 */
async function dirilis(
  mode: "synthetic" | "live" = "synthetic",
  ubah?: Parameters<typeof tulisUlang>[2],
): Promise<Rilis> {
  const w = await siapDitinjau(mocks, mode);
  m = w.m;
  mocks.mail.sender = m.surat.sender;
  const peramban = perambanTiruan();
  m.peramban.cetak = peramban.cetak;
  if (ubah) await tulisUlang(m, w.id, ubah);
  const versi = (await m.kartu(w.id))!.card.emas!.baca!.versi!;
  expect(versi).toMatch(/^[0-9a-f]{64}$/);
  const beku = m.record<{
    title: string;
    markdown: string;
    overview: unknown;
    lampiranSha: string;
  }>(w.id, "e-versi", versi)!;
  const secret = newLinkSecret();
  const kedaluwarsa = new Date(m.now());
  kedaluwarsa.setUTCMonth(kedaluwarsa.getUTCMonth() + 12);
  m.rows(
    `UPDATE orders
     SET report_json = ?, release_version = ?, link_hash = ?,
         link_expires_at = ?, link_off = 0, release_link_pending = ?,
         completed_at = ?
     WHERE id = ?`,
    JSON.stringify({
      kind: "clinic-v2",
      version: versi,
      title: beku.title,
      markdown: beku.markdown,
      overview: beku.overview,
      appendix: { sha256: beku.lampiranSha },
    }),
    versi,
    await sha256Hex(secret),
    kedaluwarsa.toISOString(),
    secret,
    m.now().toISOString(),
    w.id,
  );
  return { id: w.id, versi, secret, s: w.s, peramban };
}

const kirim = (
  post: (r: Request) => Promise<Response>,
  path: string,
  body: unknown,
) =>
  post(
    new Request(`${ASAL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
const baca = (body: unknown) => kirim(reportPOST, "/api/report", body);
const pdf = (body: unknown) => kirim(pdfPOST, "/api/report/pdf", body);

async function netral(r: Response) {
  expect(r.status).toBe(404);
  expect(await r.json()).toEqual({
    error: "Laporan ini tidak tersedia.",
    code: "REPORT_UNAVAILABLE",
  });
}

type Halaman = {
  report: { kind: string; version: string; title: string; markdown: string };
  synthetic: boolean;
  pdf?: boolean;
};

describe("a released pair, read by this code", () => {
  it.each(["synthetic", "live"] as const)(
    "%s: the report and the appendix under the one link secret",
    async (mode) => {
      const { id, versi, secret } = await dirilis(mode);
      const beku = m.record<{ title: string; markdown: string }>(
        id,
        "e-versi",
        versi,
      )!;
      const lampiran = m.record<{ teks: string }>(
        id,
        "e-versi-lampiran",
        versi,
      )!;
      // `/r` asks as it always did: the secret alone.
      const r = await baca({ secret });
      expect(r.status).toBe(200);
      expect(r.headers.get("Cache-Control")).toBe("no-store");
      const laporan = (await r.json()) as Halaman;
      expect(laporan.report).toMatchObject({
        kind: "clinic-v2",
        version: versi,
        title: beku.title,
        markdown: beku.markdown,
      });
      expect(laporan).toMatchObject({
        synthetic: mode === "synthetic",
        pdf: true,
        context: null,
        observations: [],
      });
      // The report holds no appendix.
      expect(laporan.report.markdown).not.toContain("Lampiran. Pertanyaan");
      // `/r/lampiran` names its document, with the same secret.
      const a = await baca({ secret, doc: "lampiran" });
      expect(a.status).toBe(200);
      const dok = (await a.json()) as Halaman;
      expect(dok.report).toEqual({
        kind: "clinic-v2-lampiran",
        version: versi,
        title: beku.title,
        markdown: lampiran.teks,
      });
      expect(dok.pdf).toBe(true);
      expect(
        ((await (await baca({ secret, doc: "laporan" })).json()) as Halaman)
          .report,
      ).toEqual(laporan.report);
      // Nothing of the flags, and nothing but the documents.
      const semua = JSON.stringify([laporan, dok]);
      expect(semua).not.toContain('"tanda"');
      expect(semua).not.toContain('"pertanyaan"');
      // Another secret, or a document that does not exist: nothing.
      await netral(await baca({ secret: newLinkSecret() }));
      await netral(await baca({ secret: newLinkSecret(), doc: "lampiran" }));
      await netral(await baca({ secret, doc: "cek" }));
    },
  );

  it("both PDFs download under the same secret, each printed with its own code for the released version", async () => {
    const { id, versi, secret, peramban } = await dirilis();
    const laporan = await pdf({ secret });
    expect(laporan.status).toBe(200);
    expect(laporan.headers.get("Content-Type")).toBe("application/pdf");
    expect(laporan.headers.get("Content-Disposition")).toBe(
      "attachment; filename=\"Laporan-Nuave.pdf\"; filename*=UTF-8''Laporan-Nuave-Nirmala-Dental.pdf",
    );
    const lampiran = await pdf({ secret, doc: "lampiran" });
    expect(lampiran.status).toBe(200);
    expect(lampiran.headers.get("Content-Disposition")).toBe(
      "attachment; filename=\"Lampiran-Nuave.pdf\"; filename*=UTF-8''Lampiran-Nuave-Nirmala-Dental.pdf",
    );
    expect(m.cetak.map((u) => new URL(u).pathname)).toEqual([
      "/r/print/laporan",
      "/r/print/lampiran",
    ]);
    // Each page read its own document of the released version.
    expect(peramban.cetakan.map((c) => c.report)).toMatchObject([
      { kind: "clinic-v2", version: versi },
      { kind: "clinic-v2-lampiran", version: versi },
    ]);
    // What each page drew (the customer's print settings write no
    // bookmarks, so the pages' own headings are read, PR 8).
    const judul = peramban.cetakan[0].judul;
    expect(judul).toContain("7. Hal-hal yang belum menjadi prioritas");
    expect(judul.some((t) => /^Lampiran/.test(t))).toBe(false);
    expect(
      peramban.cetakan[1].judul.filter((t) => t.startsWith("Pertanyaan: ")),
    ).toHaveLength(180);
    // Both files open in a real PDF reader.
    for (const r of [laporan, lampiran])
      expect(
        (await bukaPdf(new Uint8Array(await r.arrayBuffer()))).terbuka,
      ).toBe(true);
    // The codes were marked for the released version, as downloads.
    expect(
      m
        .rows<{ body: string }>(
          "SELECT body FROM clinic_records WHERE order_id = ? AND kind = ? ORDER BY rowid",
          id,
          JENIS_BUKTI.cetak,
        )
        .map((r) => JSON.parse(r.body) as TandaCetak),
    ).toEqual([
      { versi, dokumen: "laporan", guna: "rilis" },
      { versi, dokumen: "lampiran", guna: "rilis" },
    ]);
    // Both were counted against the report's daily PDF limit.
    expect(
      m.rows<{ count: number }>(
        "SELECT count FROM report_pdf_days WHERE order_id = ?",
        id,
      ),
    ).toEqual([{ count: 2 }]);
    // `doc: "laporan"` is the report too; a wrong document is nothing.
    expect((await pdf({ secret, doc: "laporan" })).status).toBe(200);
    await netral(await pdf({ secret, doc: "cek" }));
    await netral(await pdf({ secret: newLinkSecret(), doc: "lampiran" }));
  });

  it("expiry and switch-off close both pages and both PDFs alike", async () => {
    const { id, versi, secret } = await dirilis();
    const semua = async () => [
      await baca({ secret }),
      await baca({ secret, doc: "lampiran" }),
      await pdf({ secret }),
      await pdf({ secret, doc: "lampiran" }),
    ];
    for (const r of await semua()) expect(r.status).toBe(200);
    const sudahDicetak = m.cetak.length;
    // A download's print code, made while the link worked.
    const { issuePrintToken } = await import("../../orders/report-pdf");
    const { tandaiKodeCetak } = await import("./bukti-pdf");
    const kode = async (guna: TandaCetak["guna"] = "rilis") => {
      const token = await issuePrintToken(m.db, {
        orderId: id,
        now: m.now(),
        hash: sha256Hex,
      });
      await tandaiKodeCetak(m.db, {
        orderId: id,
        tokenHash: await sha256Hex(token),
        tanda: { versi, dokumen: "lampiran", guna },
        now: m.now(),
      });
      return token;
    };
    // A download's code made for another version than the released one
    // opens nothing (review 293-N6).
    {
      const token = await issuePrintToken(m.db, {
        orderId: id,
        now: m.now(),
        hash: sha256Hex,
      });
      await tandaiKodeCetak(m.db, {
        orderId: id,
        tokenHash: await sha256Hex(token),
        tanda: { versi: "0".repeat(64), dokumen: "lampiran", guna: "rilis" },
        now: m.now(),
      });
      await netral(await baca({ print_token: token, doc: "lampiran" }));
    }
    // While the link works, a download's code opens its document, once; a
    // code marked for a purpose this code does not know opens nothing.
    expect(
      (await baca({ print_token: await kode(), doc: "lampiran" })).status,
    ).toBe(200);
    await netral(
      await baca({
        print_token: await kode("lain" as TandaCetak["guna"]),
        doc: "lampiran",
      }),
    );
    // Switched off (support `off`, or Tutup): nothing opens.
    const token = await kode();
    m.rows("UPDATE orders SET link_off = 1 WHERE id = ?", id);
    for (const r of await semua()) await netral(r);
    await netral(await baca({ print_token: token, doc: "lampiran" }));
    expect(m.cetak).toHaveLength(sudahDicetak);
    // On again: both open; expired: nothing opens.
    m.rows("UPDATE orders SET link_off = 0 WHERE id = ?", id);
    expect((await baca({ secret, doc: "lampiran" })).status).toBe(200);
    const token2 = await kode();
    m.rows(
      "UPDATE orders SET link_expires_at = ? WHERE id = ?",
      new Date(m.now().getTime() - 1_000).toISOString(),
      id,
    );
    for (const r of await semua()) await netral(r);
    await netral(await baca({ print_token: token2, doc: "lampiran" }));
  });

  it("a pair that is not whole is never served: another body, another appendix, another version, another recipe, an old kind", async () => {
    const { id, versi, secret } = await dirilis();
    const asli = (await m.order(id))!;
    const set = (kolom: string, nilai: string) =>
      m.rows(`UPDATE orders SET ${kolom} = ? WHERE id = ?`, nilai, id);
    const laporan = JSON.parse(asli.report_json!) as Record<string, unknown>;
    // The body changed after release.
    set(
      "report_json",
      JSON.stringify({ ...laporan, markdown: `${laporan.markdown}\nx` }),
    );
    for (const body of [{ secret }, { secret, doc: "lampiran" }]) {
      await netral(await baca(body));
      await netral(await pdf(body));
    }
    // The title, or the mock-up, changed.
    for (const ubah of [{ title: "Judul lain" }, { overview: null }]) {
      set("report_json", JSON.stringify({ ...laporan, ...ubah }));
      await netral(await baca({ secret }));
      await netral(await baca({ secret, doc: "lampiran" }));
    }
    // The released version is another than the report's.
    set("report_json", asli.report_json!);
    expect((await baca({ secret })).status).toBe(200);
    set("release_version", "0".repeat(64));
    await netral(await baca({ secret }));
    await netral(await pdf({ secret, doc: "lampiran" }));
    m.rows("UPDATE orders SET release_version = NULL WHERE id = ?", id);
    await netral(await baca({ secret }));
    set("release_version", versi);
    // The appendix row is not the released one: the pair is not whole,
    // so NEITHER page and NEITHER PDF is served (review 293-N1). A clinic
    // never holds a report that points to an appendix it cannot open.
    const baris = m.record<{ teks: string }>(id, "e-versi-lampiran", versi)!;
    m.rows(
      "UPDATE clinic_records SET body = ? WHERE order_id = ? AND kind = 'e-versi-lampiran'",
      JSON.stringify({ ...baris, teks: `${baris.teks}\nDitambah.` }),
      id,
    );
    const tidakUtuh = async () => {
      for (const body of [{ secret }, { secret, doc: "lampiran" }]) {
        await netral(await baca(body));
        await netral(await pdf(body));
      }
    };
    await tidakUtuh();
    // Put back: the pair is whole again, and both open.
    m.rows(
      "UPDATE clinic_records SET body = ? WHERE order_id = ? AND kind = 'e-versi-lampiran'",
      JSON.stringify(baris),
      id,
    );
    expect((await baca({ secret })).status).toBe(200);
    expect((await baca({ secret, doc: "lampiran" })).status).toBe(200);
    // The appendix row is gone altogether: the same.
    m.rows(
      "DELETE FROM clinic_records WHERE order_id = ? AND kind = 'e-versi-lampiran'",
      id,
    );
    await tidakUtuh();
    m.rows(
      "INSERT INTO clinic_records (order_id, kind, item, body, cost_usd, ms, created_at) VALUES (?, 'e-versi-lampiran', ?, ?, 0, 0, ?)",
      id,
      versi,
      JSON.stringify(baris),
      m.now().toISOString(),
    );
    expect((await baca({ secret })).status).toBe(200);
    // An old-kind report on a gold recipe order is never drawn as one.
    set(
      "report_json",
      JSON.stringify({ kind: "clinic-v1", title: "x", markdown: "# x" }),
    );
    await netral(await baca({ secret }));
    await netral(await pdf({ secret }));
    // A gold recipe report on an order of another recipe: nothing either.
    set("report_json", asli.report_json!);
    set(
      "intake_json",
      asli.intake_json!.replace('"recipe":"emas"', '"recipe":"fakta"'),
    );
    await netral(await baca({ secret }));
    await netral(await pdf({ secret }));
  });

  it("a report of another recipe has no documents", async () => {
    const { id, secret } = await dirilis();
    const asli = (await m.order(id))!;
    // The same row as a released fakta report: read as it always was.
    m.rows(
      "UPDATE orders SET report_json = ?, intake_json = ? WHERE id = ?",
      JSON.stringify({ kind: "clinic-v1", title: "x", markdown: "# x" }),
      asli.intake_json!.replace('"recipe":"emas"', '"recipe":"fakta"'),
      id,
    );
    const r = await baca({ secret });
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({
      report: { kind: "clinic-v1", title: "x", markdown: "# x" },
      pdf: true,
    });
    for (const doc of ["lampiran", "laporan"]) {
      await netral(await baca({ secret, doc }));
      await netral(await pdf({ secret, doc }));
    }
  });
});

describe("a pair released with its email not yet accepted", () => {
  // The state Kirim leaves when it is interrupted after its release
  // write: the version released, the link made, the secret pending. PR 7a
  // left such an email pending; since PR 7b the founder's Kirim sends it,
  // once, and nothing else ever does.
  it.each(["synthetic", "live"] as const)(
    "%s: the automatic sender and the cron never send it; Kirim again sends the one two-document email",
    async (mode) => {
      const { id, versi, secret, s } = await dirilis(mode);
      // The card: released, email not yet accepted.
      const card = (await m.kartu(id))!.card;
      expect(card).toMatchObject({ released: true, canSend: false });
      expect(card.emas!.kirim).toEqual({ bisa: false, kurang: [] });
      // The same version is released already: nothing is released again.
      expect(
        await releaseVersion(m.db, {
          orderId: id,
          version: versi,
          now: m.now(),
        }),
      ).toBe("already_released");
      expect(
        await releaseVersion(m.db, {
          orderId: id,
          version: "f".repeat(64),
          now: m.now(),
        }),
      ).toBe("version_changed");
      // The automatic sender and the cron: nothing, and the order waits.
      expect(
        await deliverClinicReport(s.d, (await m.order(id))!, "owner"),
      ).toBe("waiting");
      for (let i = 0; i < 3; i++) {
        await runOrders(s.d);
        m.majukan(61_000);
      }
      const o = (await m.order(id))!;
      expect(o.release_link_pending).toBe(secret);
      expect(o.link_hash).toBe(await sha256Hex(secret));
      expect(o.state).toBe("reporting");
      expect(o.release_status).toBe("awaiting");
      expect(o.release_version).toBe(versi);
      expect(m.suratPelanggan()).toEqual([]);
      expect(
        m.rows("SELECT kind FROM order_emails WHERE order_id = ?", id),
      ).toEqual([]);
      // The pair is read meanwhile.
      expect((await baca({ secret })).status).toBe(200);
      expect((await baca({ secret, doc: "lampiran" })).status).toBe(200);
      // Kirim with another version than the released one: nothing.
      expect(
        (await m.kartu(id, "kirim", { version: "f".repeat(64) }))!.result,
      ).toBe("version_changed");
      expect(m.suratPelanggan()).toEqual([]);
      // Kirim again: the email of that release, with the pending secret.
      expect((await m.kartu(id, "kirim", { version: versi }))!.result).toBe(
        "sent",
      );
      const surat = m.suratPelanggan();
      expect(surat).toHaveLength(1);
      expect(surat[0].text).toContain(
        `Buka laporan di sini: ${ASAL}/r#${secret}`,
      );
      expect(surat[0].text).toContain(
        `Berikut lampiran berisi semua pertanyaan dan jawaban AI: ${ASAL}/r/lampiran#${secret}`,
      );
      const sesudah = (await m.order(id))!;
      expect(sesudah.state).toBe("delivered");
      expect(sesudah.release_link_pending ?? null).toBeNull();
      expect(sesudah.link_hash).toBe(await sha256Hex(secret));
      // Once delivered, another Kirim does nothing.
      expect((await m.kartu(id, "kirim", { version: versi }))!.result).toBe(
        "not_waiting",
      );
      expect(m.suratPelanggan()).toHaveLength(1);
      expect((await baca({ secret })).status).toBe(200);
      expect((await baca({ secret, doc: "lampiran" })).status).toBe(200);
    },
  );

  it("an order a later build delivered (email accepted) is read the same way", async () => {
    const { id, secret } = await dirilis();
    m.rows(
      `UPDATE orders SET state = 'delivered', release_status = NULL,
         release_reason = NULL, release_since = NULL, release_link_pending = NULL
       WHERE id = ?`,
      id,
    );
    expect((await baca({ secret })).status).toBe(200);
    expect((await baca({ secret, doc: "lampiran" })).status).toBe(200);
    expect((await pdf({ secret, doc: "lampiran" })).status).toBe(200);
    expect(m.suratPelanggan()).toEqual([]);
  });
});

describe("content near the row limit, from the preview to the purge", () => {
  it("a body and an appendix that each nearly fill a row: previewed, proof-printed, read and downloaded when released, and both gone after the retention purge", async () => {
    const kata = (bait: number) =>
      "kata ".repeat(Math.ceil(bait / 5)).slice(0, bait);
    const { id, versi, secret } = await dirilis("synthetic", (x) => {
      const sisaIsi = BATAS_BAIT_BARIS - 12_000 - baitBaris(x.isi) - 4;
      x.isi.teks = `${x.isi.teks}\n\n${kata(sisaIsi)}`;
      const sisa =
        BATAS_BAIT_BARIS -
        baitBaris({
          versi: "0".repeat(64),
          sha256: "0".repeat(64),
          teks: x.lampiran.teks,
        });
      x.lampiran.teks = `${x.lampiran.teks}${kata(sisa)}`;
    });
    const bait = (sql: string, ...v: string[]) =>
      m.rows<{ bait: number }>(sql, ...v)[0].bait;
    const barisLampiran = bait(
      "SELECT LENGTH(CAST(body AS BLOB)) AS bait FROM clinic_records WHERE order_id = ? AND kind = 'e-versi-lampiran'",
      id,
    );
    const barisLaporan = bait(
      "SELECT LENGTH(CAST(report_json AS BLOB)) AS bait FROM orders WHERE id = ?",
      id,
    );
    // Each within the limit and near it; together past a D1 row.
    expect(barisLampiran).toBe(BATAS_BAIT_BARIS);
    expect(barisLaporan).toBeLessThanOrEqual(BATAS_BAIT_BARIS);
    expect(barisLaporan).toBeGreaterThan(BATAS_BAIT_BARIS - 20_000);
    expect(barisLaporan + barisLampiran).toBeGreaterThan(2_000_000);
    // The order's row never holds the appendix.
    expect((await m.order(id))!.report_json).not.toContain(
      "Lampiran. Pertanyaan dan jawaban",
    );
    const panjang = {
      laporan: m.record<{ markdown: string }>(id, "e-versi", versi)!.markdown,
      lampiran: m.record<{ teks: string }>(id, "e-versi-lampiran", versi)!.teks,
    };
    // The founder's preview: both whole.
    for (const dokumen of ["laporan", "lampiran"] as const) {
      const r = (await m.kartu(id, "baca", { dokumen, version: versi }))! as {
        result: string;
        dokumen?: { markdown: string };
      };
      expect(r.result).toBe("dokumen");
      expect(r.dokumen!.markdown === panjang[dokumen]).toBe(true);
    }
    // The proof print of both, and the founder's download.
    expect((await m.kartu(id, "bukti", { version: versi }))!.result).toBe(
      "bukti_lolos",
    );
    expect(
      (
        await m.tinjau(id, "unduh", { dokumen: "lampiran", version: versi })
      ).headers.get("Content-Type"),
    ).toBe("application/pdf");
    // The released pair: both pages and both PDFs, whole.
    const laporan = (await (await baca({ secret })).json()) as Halaman;
    expect(laporan.report.markdown === panjang.laporan).toBe(true);
    const lampiran = (await (
      await baca({ secret, doc: "lampiran" })
    ).json()) as Halaman;
    expect(lampiran.report.markdown === panjang.lampiran).toBe(true);
    expect((await pdf({ secret })).status).toBe(200);
    expect((await pdf({ secret, doc: "lampiran" })).status).toBe(200);

    // The retention purge, 12 months after delivery: the report on the
    // row and every record of the order go, the appendix row with them.
    m.rows(
      `UPDATE orders SET state = 'delivered', release_status = NULL,
         release_link_pending = NULL WHERE id = ?`,
      id,
    );
    expect(
      await ordersDueForPurge(m.db, {
        environment: "production",
        mode: "synthetic",
        now: m.now(),
        limit: 5,
      }),
    ).toEqual([]);
    expect(await purgeOrder(m.db, { orderId: id, now: m.now() })).toBe(false);
    m.majukan(367 * 86_400_000);
    expect(
      await ordersDueForPurge(m.db, {
        environment: "production",
        mode: "synthetic",
        now: m.now(),
        limit: 5,
      }),
    ).toEqual([id]);
    expect(await purgeOrder(m.db, { orderId: id, now: m.now() })).toBe(true);
    const o = (await m.order(id))!;
    expect(o.report_json).toBeNull();
    expect(o.link_hash).toBeNull();
    expect(
      m.rows("SELECT kind FROM clinic_records WHERE order_id = ?", id),
    ).toEqual([]);
    expect(
      m.rows("SELECT order_id FROM report_print_tokens WHERE order_id = ?", id),
    ).toEqual([]);
    await netral(await baca({ secret }));
    await netral(await baca({ secret, doc: "lampiran" }));
    await netral(await pdf({ secret, doc: "lampiran" }));
  });
});
