// @vitest-environment node
/**
 * Gold recipe port, PR 6b-2: no premature delivery. A gold recipe ("emas")
 * order's report is sent by nothing but the founder's Kirim, and since PR
 * 7b Kirim is open only through its own gate (`kirim-rilis.test.ts`: READY
 * passed, the latest print of both PDFs passed, the verdict is "layak
 * kirim"). Here: a finished report nobody judged or proof-printed. Kirim
 * is refused on the server with a named reason, before any PDF is
 * prepared and before any email; the two fakta-only release actions are
 * refused by name; and neither the order's completion nor its deadline
 * sends anything. Each case ends with zero customer emails and zero
 * published links. The real routes and runner on a local SQLite D1; the email
 * senders (the runner's, the route's fake one and the route's live one)
 * all lead to one recording mailbox.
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

import {
  deliverClinicReport,
  runOrders,
  sendReleasedClinicReport,
} from "../../orders/runner";
import { releasedClinicPdf } from "../../orders/report-pdf";
import { parseClinicIntake } from "../intake";
import { putRecord } from "../records";
import { EMAS_BUKAN_AKSI, releaseVersion, reportRecord } from "../release";
import { RECIPE_TEST_DEADLINE_MS } from "../resume";
import { ASAL, bukaMesin, type Mesin } from "./mesin.test-helper";

vi.setConfig({ testTimeout: 30_000 });

let m: Mesin;
afterEach(() => m?.tutup());

/** The release actions besides Kirim: "Cetak ulang PDF" and "Setujui"
 * (which assembles a fakta report again as a new version). */
const AKSI_LEPAS_LAIN = ["cetak", "setujui"] as const;

function buka(mode: "synthetic" | "live" = "synthetic") {
  m = bukaMesin(mocks, mode);
  mocks.mail.sender = m.surat.sender;
  return m;
}

/** A gold recipe order whose report is assembled and waits for review. */
async function siapDitinjau(mode: "synthetic" | "live" = "synthetic") {
  buka(mode);
  const id = await m.pesanEmas();
  const s = m.runner();
  const o = await m.jalan(s.d, id);
  expect(o.release_reason).toBe("report_done");
  return { id, s };
}

describe.each(["synthetic", "live"] as const)(
  "release actions on a gold recipe order (%s)",
  (mode) => {
    it("Kirim, sent directly and twice, is refused by name before any PDF or email", async () => {
      const { id } = await siapDitinjau(mode);
      const sebelum = m.jejak();
      for (const version of [
        undefined,
        null,
        "0123456789abcdef",
        "",
        "f".repeat(64),
      ]) {
        const first = (await m.kartu(id, "kirim", { version }))!;
        expect(first.result).toBe("kirim_belum");
        const second = (await m.kartu(id, "kirim", { version }))!;
        expect(second.result).toBe("kirim_belum");
        expect(second.card).toMatchObject({
          recipe: "emas",
          releaseStatus: "awaiting",
          reason: "report_done",
          canSend: false,
          released: false,
        });
      }
      // Nothing was printed, released, published or emailed; nothing was
      // written at all.
      await m.tidakTerkirim(id);
      expect(m.jejak()).toEqual(sebelum);
      const o = (await m.order(id))!;
      expect(o.state).toBe("reporting");
      expect(o.release_status).toBe("awaiting");
    });

    it("every other action that prepares a PDF or assembles a version is refused too", async () => {
      const { id } = await siapDitinjau(mode);
      const sebelum = m.jejak();
      for (const action of AKSI_LEPAS_LAIN)
        for (const extra of [{}, { version: "0123456789abcdef", nomor: 1 }]) {
          expect((await m.kartu(id, action, extra))!.result).toBe(
            EMAS_BUKAN_AKSI,
          );
          expect((await m.kartu(id, action, extra))!.result).toBe(
            EMAS_BUKAN_AKSI,
          );
        }
      // Opening the card prints nothing either. Since PR 7a it freezes the
      // version the founder reads (the report row, the appendix row and
      // the row that names it), and still releases, publishes and sends
      // nothing.
      const dibuka = (await m.kartu(id, "view"))!.card;
      await m.tidakTerkirim(id);
      // The card's first opening and the three rows of the frozen version.
      expect(m.jejak()).toEqual({ ...sebelum, records: sebelum.records + 4 });
      expect(
        m
          .rows<{ kind: string }>(
            "SELECT kind FROM clinic_records WHERE order_id = ? AND kind LIKE 'e-versi%' ORDER BY kind",
            id,
          )
          .map((r) => r.kind),
      ).toEqual(["e-versi", "e-versi-dari", "e-versi-lampiran"]);
      // The card's own version stays the fakta one's: none. The frozen
      // version is the gold recipe's, and Kirim for it is closed: nobody
      // printed its PDFs or gave a verdict.
      expect(dibuka).toMatchObject({ version: null, canSend: false });
      const versi = dibuka.emas!.baca!.versi!;
      expect(dibuka.emas!.kirim).toEqual({
        bisa: false,
        kurang: [
          "PDF laporan versi ini belum dicetak.",
          "PDF lampiran versi ini belum dicetak.",
          "Putusan Anda untuk versi ini belum ada.",
        ],
      });
      for (const version of [undefined, versi])
        expect((await m.kartu(id, "kirim", { version }))!.result).toBe(
          "kirim_belum",
        );
      for (const action of AKSI_LEPAS_LAIN)
        expect((await m.kartu(id, action))!.result).toBe(EMAS_BUKAN_AKSI);
      await m.tidakTerkirim(id);
    });
  },
);

describe("below the route", () => {
  it("releaseVersion releases nothing of a gold recipe order by the fakta rule, even with a report record and a printed PDF forged for it", async () => {
    const { id } = await siapDitinjau();
    expect(
      await releaseVersion(m.db, { orderId: id, version: "x", now: m.now() }),
    ).toBe("not_ready");
    // Forged: what a fakta order has when Kirim is available.
    await putRecord(m.db, {
      orderId: id,
      kind: "report",
      body: {
        title: "Palsu",
        markdown: "# Palsu",
        periksa: { passed: true, problems: [] },
      },
      now: m.now(),
    });
    const version = (await reportRecord(m.db, id))!.version;
    await putRecord(m.db, {
      orderId: id,
      kind: "report-pdf",
      item: version,
      body: { ok: true, pages: 3, problems: [], printedAt: "x" },
      now: m.now(),
    });
    // A gold recipe order goes through its own gate only (`rilisEmas`):
    // what a fakta order needs opens nothing for it.
    expect(
      await releaseVersion(m.db, { orderId: id, version, now: m.now() }),
    ).toBe("not_ready");
    // The route, with that version: refused, twice.
    for (let i = 0; i < 2; i++)
      expect((await m.kartu(id, "kirim", { version }))!.result).toBe(
        "kirim_belum",
      );
    const card = (await m.kartu(id))!.card;
    expect(card).toMatchObject({ canSend: false, version: null });
    const o = (await m.order(id))!;
    expect(o.release_version ?? null).toBeNull();
    expect(o.link_hash).toBeNull();
    expect(o.report_json).toBeNull();
    expect(m.suratPelanggan()).toEqual([]);
    expect(m.cetak).toEqual([]);
  });

  // Review 292-N5: the recipe guard inside the write itself, reached past
  // the check in front of it.
  it("the write of releaseVersion refuses a stored recipe of emas by itself, when the check in front of it cannot read the intake", async () => {
    const { id } = await siapDitinjau();
    // Forged: everything a fakta order has when Kirim is available.
    await putRecord(m.db, {
      orderId: id,
      kind: "report",
      body: {
        title: "Palsu",
        markdown: "# Palsu",
        periksa: { passed: true, problems: [] },
      },
      now: m.now(),
    });
    const version = (await reportRecord(m.db, id))!.version;
    await putRecord(m.db, {
      orderId: id,
      kind: "report-pdf",
      item: version,
      body: { ok: true, pages: 3, problems: [], printedAt: "x" },
      now: m.now(),
    });
    // An intake that names the recipe but is no clinic intake (no clinic,
    // no area): the check in code reads no recipe from it and lets it by.
    const asli = (await m.order(id))!.intake_json!;
    m.rows(
      "UPDATE orders SET intake_json = ? WHERE id = ?",
      JSON.stringify({ recipe: "emas" }),
      id,
    );
    expect(parseClinicIntake((await m.order(id))!.intake_json)).toBeNull();
    for (let i = 0; i < 2; i++)
      expect(
        await releaseVersion(m.db, { orderId: id, version, now: m.now() }),
      ).toBe("not_ready");
    const o = (await m.order(id))!;
    expect(o.release_version ?? null).toBeNull();
    expect(o.link_hash).toBeNull();
    expect(o.release_link_pending ?? null).toBeNull();
    expect(o.report_json).toBeNull();
    expect(o.completed_at ?? null).toBeNull();
    expect(m.suratPelanggan()).toEqual([]);

    // The forgery is otherwise complete: the same row with any other
    // recipe name in that place is released by the same call. So it was
    // the statement's own recipe guard that refused.
    m.rows(
      "UPDATE orders SET intake_json = ? WHERE id = ?",
      JSON.stringify({ recipe: "fakta" }),
      id,
    );
    expect(
      await releaseVersion(m.db, { orderId: id, version, now: m.now() }),
    ).toBe("released");
    expect(asli).toContain('"emas"');
  });

  it("no sender sends it, even with a released version forged on the order's row", async () => {
    const { id, s } = await siapDitinjau();
    // Forged: the columns Kirim writes when it releases a version.
    m.rows(
      `UPDATE orders SET release_version = 'forged', report_json = ?,
         link_hash = 'h', release_link_pending = 'secret'
       WHERE id = ?`,
      JSON.stringify({ kind: "clinic-v1", title: "x", markdown: "# x" }),
      id,
    );
    for (let i = 0; i < 2; i++)
      expect(
        await sendReleasedClinicReport(
          {
            db: m.db,
            sender: m.surat.sender,
            siteOrigin: ASAL,
            now: m.now,
            sleep: async () => {},
          },
          id,
        ),
      ).toBe("not_released");
    const o = (await m.order(id))!;
    expect(await deliverClinicReport(s.d, o, "owner")).toBe("waiting");
    // Cron runs change nothing: the order waits.
    await runOrders(s.d);
    await runOrders(s.d);
    expect((await m.order(id))!.state).toBe("reporting");
    expect(m.suratPelanggan()).toEqual([]);
    expect(
      m.rows("SELECT kind FROM order_emails WHERE order_id = ?", id),
    ).toEqual([]);
    // And no PDF is ever offered for it.
    expect(
      releasedClinicPdf({
        report: { kind: "clinic-v1", markdown: "# x" },
        intakeJson: o.intake_json!,
        releaseVersion: "forged",
      }),
    ).toBe(false);
  });
});

describe("the order's completion and its deadline", () => {
  it("completion: the report waits for review, the founder is told, and the customer gets nothing", async () => {
    const { id, s } = await siapDitinjau("live");
    // More cron runs: the notice goes to the founder only.
    for (let i = 0; i < 3; i++) {
      await runOrders(s.d);
      m.majukan(61_000);
    }
    expect(m.surat.sent.length).toBeGreaterThan(0);
    expect(m.surat.sent.every((x) => x.to === "founder@nuave.test")).toBe(true);
    expect(m.surat.sent.map((x) => x.subject).join("\n")).toContain(
      "Laporan siap ditinjau",
    );
    // The founder's notice holds no report and no link to one.
    expect(m.surat.sent.map((x) => x.text).join("\n")).not.toContain("/r#");
    await m.tidakTerkirim(id);
    const o = (await m.order(id))!;
    expect(o.state).toBe("reporting");
    expect(o.release_reason).toBe("report_done");
  });

  it.each(["running", "reporting"] as const)(
    "the deadline passes while it is %s: it waits for the founder, with no failure email",
    async (state) => {
      buka();
      const id = await m.pesanEmas();
      const s = m.runner();
      await m.jalan(s.d, id, async () =>
        state === "running"
          ? s.calls.length > 3
          : (await m.order(id))!.state === "reporting",
      );
      expect((await m.order(id))!.state).toBe(state);
      expect((await m.order(id))!.release_status ?? null).toBeNull();
      m.majukan(RECIPE_TEST_DEADLINE_MS + 60_000);
      const calls = s.calls.length;
      const o = await m.sekali(s.d, id);
      expect(o.state).toBe(state);
      expect(o.release_status).toBe("awaiting");
      expect(o.release_reason).toBe("deadline");
      expect(o.failure_code).toBeNull();
      // No step ran past the deadline.
      expect(s.calls).toHaveLength(calls);
      // Later runs leave it waiting: never failed, never emailed.
      for (let i = 0; i < 3; i++) {
        await runOrders(s.d);
        m.majukan(61_000);
      }
      expect((await m.order(id))!.state).toBe(state);
      await m.tidakTerkirim(id);
    },
  );

  it("the deadline passes while a finished report waits: nothing changes and nothing is sent", async () => {
    const { id, s } = await siapDitinjau();
    m.majukan(RECIPE_TEST_DEADLINE_MS * 3);
    for (let i = 0; i < 3; i++) {
      await runOrders(s.d);
      m.majukan(61_000);
    }
    const o = (await m.order(id))!;
    expect(o.state).toBe("reporting");
    expect(o.release_reason).toBe("report_done");
    await m.tidakTerkirim(id);
  });

  it("Ke bengkel and Tutup end it without a word to the customer", async () => {
    const { id, s } = await siapDitinjau();
    expect((await m.kartu(id, "bengkel"))!.result).toBe("bengkel");
    await runOrders(s.d);
    await m.tidakTerkirim(id);
    expect((await m.kartu(id, "tutup"))!.result).toBe("closed");
    for (let i = 0; i < 3; i++) {
      await runOrders(s.d);
      m.majukan(61_000);
    }
    const o = (await m.order(id))!;
    expect(o.state).toBe("failed");
    expect(o.failure_code).toBe("closed_by_founder");
    expect(m.suratPelanggan()).toEqual([]);
    expect(
      m.rows("SELECT kind FROM order_emails WHERE order_id = ?", id),
    ).toEqual([]);
    expect(o.link_hash).toBeNull();
    expect(m.cetak).toEqual([]);
  });
});
