// @vitest-environment node
// 288-N2: the assembly of "kotak-depan" ends with code's appendix, which
// is now its own file (`pisahLampiran`). An assembly that does not (a
// change in `fakta-rakit.ts`) is refused before the sequence's first call,
// with a named error the engine can route to "menunggu Yasir", never
// after every paid call. The assembly is changed here by a module mock,
// so this file stands alone.
import { describe, expect, it, vi } from "vitest";

import { jawab, kasusContoh, naskah } from "./kasus-contoh.test-helper";
import { rakitLaporan, TanpaLampiranError } from "./rakit";
import { urutanEmas } from "./urutan";

const tanpaLampiran = vi.hoisted(() => ({ aktif: false }));

vi.mock("../fakta-rakit", async (importOriginal) => {
  const asli = await importOriginal<typeof import("../fakta-rakit")>();
  return {
    ...asli,
    rakit: (...args: Parameters<typeof asli.rakit>) => {
      const r = asli.rakit(...args);
      if (!tanpaLampiran.aktif) return r;
      const at = r.markdown.indexOf(`\n\n---\n\n${asli.JUDUL_LAMPIRAN}\n`);
      return { ...r, markdown: `${r.markdown.slice(0, at)}\n` };
    },
  };
});

const kasus = kasusContoh();

describe("an assembly with no appendix of code's is refused before the first call (288-N2)", () => {
  it("no call is asked for, nor rehearsed; the assembly itself refuses it too", () => {
    tanpaLampiran.aktif = true;
    try {
      for (const kering of [false, true]) {
        const ditanya: string[] = [];
        expect(() =>
          urutanEmas({
            kasus,
            kering,
            jawab: (l) => {
              ditanya.push(l.panggilan.langkah);
              return kering ? l.pengganti : jawab()(l.panggilan.langkah);
            },
          }),
        ).toThrow(TanpaLampiranError);
        expect(ditanya, String(kering)).toEqual([]);
      }
      expect(() => rakitLaporan(kasus, naskah())).toThrow(TanpaLampiranError);
      try {
        rakitLaporan(kasus, naskah());
      } catch (e) {
        expect((e as Error).name).toBe("TanpaLampiranError");
        expect((e as Error).message).toBe(
          "Rakitan kotak-depan tidak berakhir dengan lampiran kode: laporan tidak dirakit.",
        );
      }
    } finally {
      tanpaLampiran.aktif = false;
    }
    // The assembly as it is: the run goes through to the report.
    const h = urutanEmas({ kasus, jawab: (l) => jawab()(l.panggilan.langkah) });
    expect(h.laporan?.lampiran).toMatch(/^## Lampiran\. /);
    expect(h.status).toBe("SIAP DIBACA");
  });
});
