// @vitest-environment node
/**
 * Gold recipe port, PR 6b-3: an extra step skipped for the USD 10 cap,
 * through the real route, runner and review route (a live-mode order on a
 * local SQLite D1, with stand-ins that book in the ledger as the live
 * clients do). The step's own tests are in `lewati.test.ts`. No model, no
 * provider, no network.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getCloudflareContext: vi.fn() }));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: mocks.getCloudflareContext,
}));

import { runOrders } from "../../orders/runner";
import { usdToUnits } from "../../spending/spend-ledger";
import { BUILD_A, bukaMesin, type Mesin } from "./mesin.test-helper";

vi.setConfig({ testTimeout: 30_000 });

let m: Mesin;
afterEach(() => m?.tutup());

describe("a live gold recipe order whose editor does not fit under the cap", () => {
  it("the editor's retry does not fit: the order still reaches review, inside USD 10, and the card says what was skipped and that the report is not a result of the clinic test", async () => {
    m = bukaMesin(mocks, "live");
    const id = await m.pesanEmas();
    // Dear data steps and five dear investigator calls; then the editor's
    // first half fails with no bill, so its whole ceiling stays held, and
    // a second try of it no longer fits.
    const dear = [
      "resep-rencana",
      "resep-temuan-1",
      "resep-pembanding",
      "resep-saran",
      "resep-cerita",
    ];
    const s = m.runner({
      biaya: (apa) => (apa === "ask-chatgpt" ? 0.02 : undefined),
      jawab: (p, ke) =>
        dear.includes(p)
          ? { costUsd: 1.3 }
          : p === "resep-sunting-1" && ke === 1
            ? { lempar: new Error("529 overloaded") }
            : undefined,
    });
    const o = await m.jalan(s.d, id);
    // Never a wait at the cap: the order waits for review.
    expect(o.state).toBe("reporting");
    expect(o.release_status).toBe("awaiting");
    expect(o.release_reason).toBe("report_done");
    expect(
      m
        .rows<{ body: string }>(
          "SELECT body FROM clinic_records WHERE order_id = ? AND kind = 'e-tunggu'",
          id,
        )
        .map((r) => (JSON.parse(r.body) as { code: string }).code),
    ).toEqual([]);
    // The editor was sent once; its retry and its second half never.
    expect(s.resep().filter((p) => p.startsWith("resep-sunting"))).toEqual([
      "resep-sunting-1",
    ]);
    const skipped = m.rows<{ item: string; body: string }>(
      "SELECT item, body FROM clinic_records WHERE order_id = ? AND kind = 'e-lewati'",
      id,
    );
    expect(skipped.map((r) => r.item)).toEqual([`sunting-1@${BUILD_A}`]);
    const w = JSON.parse(skipped[0].body) as {
      nomor: number;
      terburukUsd: number;
      terpakaiUsd: number;
    };
    expect(w.nomor).toBe(2);
    expect(w.terpakaiUsd + w.terburukUsd).toBeGreaterThan(10);
    // The first try's charge is kept, and the order stays inside its cap.
    const buku = m.buku(id);
    expect(buku.hold).toBe(10);
    expect(buku.terpakai).toBeCloseTo(w.terpakaiUsd, 6);
    expect(buku.terpakai).toBeLessThanOrEqual(10);
    expect(
      m.rows<{ status: string; held_units: number }>(
        "SELECT status, held_units FROM provider_spend WHERE id = ?",
        `e:${id}:sunting-1#1`,
      ),
    ).toEqual([{ status: "reserved", held_units: usdToUnits(w.terburukUsd) }]);

    // The card, through the review route.
    const view = (await m.kartu(id))!;
    expect(view.card).toMatchObject({
      recipe: "emas",
      reason: "report_done",
      canSend: false,
    });
    const baca = view.card.emas!.baca!;
    expect(baca.status).toBe("Siap dibaca, tanpa penyunting");
    expect(baca.lewatBiaya).toEqual([
      "Penyunting dilewati karena pengulangannya tidak muat lagi di batas USD 10. Yang Anda baca adalah naskah penulis apa adanya.",
    ]);
    expect(baca.bukanHasilUji).toBe(true);

    // More cron runs, and a Lanjutkan: nothing is sent, and it comes back
    // to review.
    const calls = s.calls.length;
    await runOrders(s.d);
    expect((await m.kartu(id, "lanjutkan"))!.result).toBe("resumed");
    const lagi = await m.jalan(s.d, id);
    expect(lagi.release_reason).toBe("report_done");
    expect(s.calls).toHaveLength(calls);
    await m.tidakTerkirim(id);
  });
});
