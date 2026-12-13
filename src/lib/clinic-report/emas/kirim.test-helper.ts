/**
 * Test-only (gold recipe port, PR 7b): a gold recipe order taken to where
 * the founder can give his verdict and press Kirim, on the engine of
 * `mesin.test-helper.ts`: the report finished, the card opened (so its
 * version is frozen), and Browser Run's stand-in in place for the proof
 * prints. And a stand-in for the email service that, like the real one,
 * delivers a message with a key it has seen before only once. No model
 * or provider is called.
 */
import { expect } from "vitest";

import { POST as pdfPOST } from "../../../app/api/report/pdf/route";
import { POST as reportPOST } from "../../../app/api/report/route";
import type { MailMessage, MailSender } from "../../orders/mail";
import { siapDitinjau, tulisUlang } from "./baca.test-helper";
import { perambanTiruan, type Cetakan } from "./cetak.test-helper";
import { ASAL, EMAIL, type Mesin } from "./mesin.test-helper";

type Mocks = Parameters<typeof siapDitinjau>[0] & {
  mail: { sender: MailSender };
};

export type Dibuka = {
  m: Mesin;
  id: string;
  s: Awaited<ReturnType<typeof siapDitinjau>>["s"];
  /** The frozen version the card shows. */
  versi: string;
  peramban: ReturnType<typeof perambanTiruan>;
};

/** A finished report whose card was opened: its frozen version, with
 * Browser Run's stand-in and the recording mailbox in place. */
export async function dibuka(
  mocks: Mocks,
  mode: "synthetic" | "live" = "synthetic",
  o: {
    ubah?: (c: Cetakan) => string[] | null;
    opsi?: Parameters<Mesin["runner"]>[0];
    tulis?: Parameters<typeof tulisUlang>[2];
  } = {},
): Promise<Dibuka> {
  const w = await siapDitinjau(mocks, mode, o.opsi);
  const m = w.m;
  mocks.mail.sender = m.surat.sender;
  const peramban = perambanTiruan({ ubah: o.ubah });
  m.peramban.cetak = peramban.cetak;
  if (o.tulis) await tulisUlang(m, w.id, o.tulis);
  const versi = (await m.kartu(w.id))!.card.emas!.baca!.versi!;
  expect(versi).toMatch(/^[0-9a-f]{64}$/);
  return { m, id: w.id, s: w.s, versi, peramban };
}

/** The founder's verdict on a version, through the review route. */
export const putus = (
  m: Mesin,
  id: string,
  versi: unknown,
  putusan: unknown,
  catatan?: unknown,
) =>
  m.kartu(id, "putusan", {
    version: versi,
    putusan,
    ...(catatan === undefined ? {} : { catatan }),
  });

/** As `dibuka`, with all three conditions of Kirim met: both PDFs printed
 * and passed, and the verdict "layak". */
export async function siapKirim(
  mocks: Mocks,
  mode: "synthetic" | "live" = "synthetic",
  o: Parameters<typeof dibuka>[2] = {},
): Promise<Dibuka> {
  const w = await dibuka(mocks, mode, o);
  expect((await w.m.kartu(w.id, "bukti", { version: w.versi }))!.result).toBe(
    "bukti_lolos",
  );
  expect((await putus(w.m, w.id, w.versi, "layak"))!.result).toBe(
    "putusan_dicatat",
  );
  const card = (await w.m.kartu(w.id))!.card;
  expect(card.emas!.kirim).toEqual({ bisa: true, kurang: [] });
  expect(card.canSend).toBe(true);
  return w;
}

/**
 * A sender that behaves like the email service: a message whose
 * idempotency key was seen before is accepted again and NOT delivered
 * again. `gagal` makes a call refuse (nothing delivered).
 */
export function suratSepertiResend(
  gagal: (call: number) => boolean = () => false,
) {
  const calls: MailMessage[] = [];
  const delivered = new Map<string, MailMessage>();
  const sender: MailSender = async (message) => {
    calls.push(message);
    if (gagal(calls.length)) return { accepted: false };
    if (!delivered.has(message.idempotencyKey))
      delivered.set(message.idempotencyKey, message);
    return { accepted: true, messageId: `re_${calls.length}` };
  };
  return {
    sender,
    calls,
    /** What reached the customer's inbox. */
    inbox: () => [...delivered.values()].filter((x) => x.to === EMAIL),
  };
}

/** The two addresses a gold recipe ready email links to, and the secret
 * in each. */
export function tautanSurat(message: MailMessage) {
  const laporan = /Buka laporan di sini: (\S+)\/r#([A-Za-z0-9_-]+)/.exec(
    message.text,
  );
  const lampiran =
    /Berikut lampiran berisi semua pertanyaan dan jawaban AI: (\S+)\/r\/lampiran#([A-Za-z0-9_-]+)/.exec(
      message.text,
    );
  if (!laporan || !lampiran) throw new Error("no two links in the email");
  return {
    asal: [laporan[1], lampiran[1]],
    laporan: laporan[2],
    lampiran: lampiran[2],
  };
}

const post = (
  handler: (r: Request) => Promise<Response>,
  path: string,
  body: unknown,
) =>
  handler(
    new Request(`${ASAL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );

/** The report data route, as the pages `/r` and `/r/lampiran` ask it. */
export const halaman = (body: unknown) => post(reportPOST, "/api/report", body);
/** The PDF route, as the pages' "Download PDF" asks it. */
export const unduhPdf = (body: unknown) =>
  post(pdfPOST, "/api/report/pdf", body);

/** The one answer of every refusal of the report routes. */
export async function netral(r: Response) {
  expect(r.status).toBe(404);
  expect(await r.json()).toEqual({
    error: "Laporan ini tidak tersedia.",
    code: "REPORT_UNAVAILABLE",
  });
}
