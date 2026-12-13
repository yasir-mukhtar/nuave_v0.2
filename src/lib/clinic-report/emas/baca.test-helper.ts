/**
 * Test-only (gold recipe port, PR 7a): a gold recipe order with a finished
 * report on the engine of `mesin.test-helper.ts`, and its four final
 * records rewritten by hand, so a test can give them a text near the row
 * limit, another build, or a held status. No model or provider is called.
 */
import { expect } from "vitest";

import { sha256Hex } from "../../orders/link-secret";
import { bukaMesin, type Mesin } from "./mesin.test-helper";
import { JENIS_EMAS, type LaporanTersimpan } from "./percobaan";

type Mocks = Parameters<typeof bukaMesin>[0];

/** A gold recipe order whose report is assembled and waits for review. */
export async function siapDitinjau(
  mocks: Mocks,
  mode: "synthetic" | "live" = "synthetic",
  opsi: Parameters<Mesin["runner"]>[0] = {},
) {
  const m = bukaMesin(mocks, mode);
  const id = await m.pesanEmas();
  const s = m.runner(opsi);
  const o = await m.jalan(s.d, id);
  expect(o.release_status).toBe("awaiting");
  return { m, id, s };
}

const JENIS = {
  isi: JENIS_EMAS.isi,
  lampiran: JENIS_EMAS.lampiran,
  cek: JENIS_EMAS.cek,
  laporan: JENIS_EMAS.laporan,
} as const;

/** The four final records of an order, as saved. */
export function catatanLaporan(m: Mesin, id: string): LaporanTersimpan {
  return {
    isi: m.record(id, JENIS.isi)!,
    lampiran: m.record(id, JENIS.lampiran)!,
    cek: m.record(id, JENIS.cek)!,
    laporan: m.record(id, JENIS.laporan)!,
  };
}

/**
 * Rewrites the four final records by hand. The summary's two hashes are
 * reckoned again from the new body and appendix, unless `shaLama` keeps
 * the old ones (records that no longer hold together).
 */
export async function tulisUlang(
  m: Mesin,
  id: string,
  ubah: (l: LaporanTersimpan) => void,
  o: { shaLama?: boolean } = {},
): Promise<LaporanTersimpan> {
  const l = catatanLaporan(m, id);
  ubah(l);
  if (!o.shaLama) {
    l.laporan.isiSha = await sha256Hex(l.isi.teks);
    l.laporan.lampiranSha = await sha256Hex(l.lampiran.teks);
  }
  for (const k of Object.keys(JENIS) as Array<keyof typeof JENIS>)
    m.rows(
      "UPDATE clinic_records SET body = ? WHERE order_id = ? AND kind = ? AND item = ''",
      JSON.stringify(l[k]),
      id,
      JENIS[k],
    );
  return l;
}

/** The frozen version rows of an order: the version of each. */
export function barisVersi(m: Mesin, id: string) {
  const dari = (kind: string) =>
    m
      .rows<{ item: string }>(
        "SELECT item FROM clinic_records WHERE order_id = ? AND kind = ? ORDER BY rowid",
        id,
        kind,
      )
      .map((r) => r.item);
  return { versi: dari("e-versi"), lampiran: dari("e-versi-lampiran") };
}

/** Nothing of the order is published: no link, no released version, no
 * saved report on the order's row, no email on record or asked of a
 * sender for the customer. */
export async function tidakTerbit(m: Mesin, id: string) {
  const o = (await m.order(id))!;
  expect(o.link_hash).toBeNull();
  expect(o.release_link_pending ?? null).toBeNull();
  expect(o.release_version ?? null).toBeNull();
  expect(o.report_json).toBeNull();
  expect(o.completed_at ?? null).toBeNull();
  expect(o.state).not.toBe("delivered");
  expect(m.suratPelanggan()).toEqual([]);
  expect(
    m.rows("SELECT kind FROM order_emails WHERE order_id = ?", id),
  ).toEqual([]);
}
