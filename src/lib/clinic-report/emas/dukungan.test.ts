// @vitest-environment node
/**
 * Gold recipe port, PR 7b, item 5 (review 293-N5): the founder's support
 * command `resend` on a gold recipe ("emas") order. It refuses one whose
 * report is not released, and changes no link; for a released one it
 * sends the same two-document email Kirim sends, with a new link, never
 * the plain ready email. The real support code (`runSupport`) on the
 * engine's local SQLite D1, with a recording sender. No model or provider
 * is called.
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
import { mailbox } from "../../orders/orders.test-helper";
import { runSupport } from "../../orders/support";
import { tidakTerbit } from "./baca.test-helper";
import { halaman, netral, siapKirim, tautanSurat } from "./kirim.test-helper";
import { ASAL, EMAIL, type Mesin } from "./mesin.test-helper";

vi.setConfig({ testTimeout: 120_000 });

let m: Mesin;
afterEach(() => m?.tutup());

/** The support command, with its own sender; what it printed and sent. */
async function dukungan(args: string[]) {
  const pos = mailbox();
  const out: string[] = [];
  let senderDibuat = 0;
  const code = await runSupport(args, {
    db: m.db,
    makeSender: async () => {
      senderDibuat += 1;
      return pos.sender;
    },
    siteOrigin: ASAL,
    now: m.now,
    sleep: async () => {},
    out: (line) => out.push(line),
  });
  return { code, out, sent: pos.sent, senderDibuat };
}

const TOLAK =
  "This gold recipe order has no released report: only Kirim on the review card releases it. Nothing was sent, and the link was not changed.";

describe("support resend on a gold recipe order", () => {
  it("not released, even with every condition of Kirim met: refused, nothing sent, no link made", async () => {
    const { id } = await siapKirim(mocks, "live").then((w) => {
      m = w.m;
      return w;
    });
    const nomor = await m.nomor(id);
    for (const rujukan of [id, nomor]) {
      const r = await dukungan(["resend", rujukan]);
      expect(r.code).toBe(1);
      expect(r.out).toEqual([TOLAK]);
      expect(r.sent).toEqual([]);
      // Refused before a sender is even made.
      expect(r.senderDibuat).toBe(0);
    }
    await tidakTerbit(m, id);
    expect((await m.kartu(id))!.card.canSend).toBe(true);
  });

  it("released and delivered: the same two-document email with a new link; the old link stops, and the new one opens both documents", async () => {
    const { id, versi } = await siapKirim(mocks, "live").then((w) => {
      m = w.m;
      return w;
    });
    expect((await m.kartu(id, "kirim", { version: versi }))!.result).toBe(
      "sent",
    );
    const pertama = m.suratPelanggan()[0];
    const lama = tautanSurat(pertama).laporan;
    const r = await dukungan(["resend", id]);
    expect(r.code).toBe(0);
    expect(r.out).toEqual([
      "A new link was sent to the email on the order. The old link no longer works.",
    ]);
    expect(r.sent).toHaveLength(1);
    const surat = r.sent[0];
    expect(surat.to).toBe(EMAIL);
    // The two-document email, never the plain ready email.
    const baru = tautanSurat(surat);
    expect(baru.laporan).toBe(baru.lampiran);
    expect(baru.laporan).not.toBe(lama);
    expect(surat.subject).toBe(pertama.subject);
    expect(surat.text.replaceAll(baru.laporan, lama)).toBe(pertama.text);
    expect(surat.html.replaceAll(baru.laporan, lama)).toBe(pertama.html);
    expect(surat.text).not.toContain(
      "Di halaman laporan, pilih Download PDF untuk menyimpan versi PDF.",
    );
    // The link: the new secret's hash on the order, the old one stopped.
    const o = (await m.order(id))!;
    expect(o.link_hash).toBe(await sha256Hex(baru.laporan));
    expect(o.release_version).toBe(versi);
    await netral(await halaman({ secret: lama }));
    await netral(await halaman({ secret: lama, doc: "lampiran" }));
    expect((await halaman({ secret: baru.laporan })).status).toBe(200);
    expect(
      (await halaman({ secret: baru.lampiran, doc: "lampiran" })).status,
    ).toBe(200);
    // Its own key, by the order number; a second resend is a new email.
    expect(surat.idempotencyKey).toMatch(
      new RegExp(`^nuave-order-${await m.nomor(id)}-ready-2-`),
    );
  });

  it("a released pair that is no longer whole, or a report of another shape on the row: refused, and the link is not changed", async () => {
    const { id, versi } = await siapKirim(mocks, "live").then((w) => {
      m = w.m;
      return w;
    });
    expect((await m.kartu(id, "kirim", { version: versi }))!.result).toBe(
      "sent",
    );
    const sebelum = (await m.order(id))!;
    const tolak = async () => {
      const r = await dukungan(["resend", id]);
      expect(r.code).toBe(1);
      expect(r.out).toEqual([TOLAK]);
      expect(r.sent).toEqual([]);
      expect((await m.order(id))!.link_hash).toBe(sebelum.link_hash);
    };
    // The appendix row of the released version is gone.
    const baris = m.rows<{ body: string; created_at: string }>(
      "SELECT body, created_at FROM clinic_records WHERE order_id = ? AND kind = 'e-versi-lampiran' AND item = ?",
      id,
      versi,
    )[0];
    m.rows(
      "DELETE FROM clinic_records WHERE order_id = ? AND kind = 'e-versi-lampiran'",
      id,
    );
    await tolak();
    m.rows(
      "INSERT INTO clinic_records (order_id, kind, item, body, cost_usd, ms, created_at) VALUES (?, 'e-versi-lampiran', ?, ?, 0, 0, ?)",
      id,
      versi,
      baris.body,
      baris.created_at,
    );
    // A report of the old shape on a gold recipe order's row.
    m.rows(
      "UPDATE orders SET report_json = ? WHERE id = ?",
      JSON.stringify({ kind: "clinic-v1", title: "x", markdown: "# x" }),
      id,
    );
    await tolak();
    // No released version named.
    m.rows(
      "UPDATE orders SET report_json = ?, release_version = NULL WHERE id = ?",
      sebelum.report_json!,
      id,
    );
    await tolak();
    // Whole again: it goes out.
    m.rows("UPDATE orders SET release_version = ? WHERE id = ?", versi, id);
    expect((await dukungan(["resend", id])).code).toBe(0);
  });

  it("support email on a released gold recipe order: the new address gets the two-document email, the old link stops", async () => {
    const { id, versi } = await siapKirim(mocks, "live").then((w) => {
      m = w.m;
      return w;
    });
    expect((await m.kartu(id, "kirim", { version: versi }))!.result).toBe(
      "sent",
    );
    const lama = tautanSurat(m.suratPelanggan()[0]).laporan;
    const r = await dukungan(["email", id, "baru@example.com"]);
    expect(r.code).toBe(0);
    expect(r.sent).toHaveLength(1);
    expect(r.sent[0].to).toBe("baru@example.com");
    const baru = tautanSurat(r.sent[0]);
    expect(baru.laporan).toBe(baru.lampiran);
    await netral(await halaman({ secret: lama }));
    expect(
      (await halaman({ secret: baru.lampiran, doc: "lampiran" })).status,
    ).toBe(200);
  });
});
