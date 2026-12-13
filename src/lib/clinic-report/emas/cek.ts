/**
 * The gold recipe ("emas"), PR 6a-2 of its port to the engine: the fact
 * checker on the assembled report (`cek-fakta.ts`). It only FLAGS: its
 * flags never change the text, never hold the report, and never decide
 * READY (`siap.ts`). The founder sees them only after he has given his
 * own verdict on the report (decision of 11 December 2026); how they are
 * shown is `perluDilihatDari` in kartu.ts (PR 7b).
 *
 * As the local runner does it (`scripts/clinic-replay/resep-emas.ts` at
 * 31c9d99, `jalan`): the checker reads the prose before the appendix (the
 * appendix is the raw answers; the line numbers stay the report's), and
 * skips code's own box itself.
 */
import { JUDUL_LAMPIRAN } from "../fakta-rakit";
import { cekFakta, type HasilCek, type KasusCek } from "../cek-fakta";
import type { KasusEmas } from "./kasus";
import { laporanUtuh, type IsiDanLampiran } from "./lampiran";

/** The case as the fact checker reads it (`cek-fakta.ts`). Moved here
 * from `scripts/clinic-replay/kasus-ekspor.ts`, which re-exports it. */
export function kasusUntukCek(k: KasusEmas): KasusCek {
  const note = k.intake.answers?.decision?.note;
  return {
    clinic: k.intake.name,
    website: k.intake.website,
    questions: k.questions,
    book: k.book,
    index: k.index,
    profiles: k.profiles,
    own: k.own,
    brands: k.brands.brands.filter((b) => b.pattern !== k.brands.own),
    jawaban: { chatgpt: k.chatgpt, google: k.google },
    teksLain: note ? [{ label: "masukan pengelola klinik", text: note }] : [],
    alamatLain: k.siteMap,
  };
}

/**
 * The fact checker's flags on an assembled report: what the founder
 * looks at after his verdict (`perluDilihat` writes them as a page). The
 * text it reads is the runner's, to the byte: the report as one text, up
 * to the appendix's heading.
 */
export function cekLaporan(
  kasus: KasusEmas,
  laporan: IsiDanLampiran,
): HasilCek {
  const markdown = laporanUtuh(laporan);
  const lampiran = markdown.indexOf(`\n${JUDUL_LAMPIRAN}`);
  return cekFakta({
    laporan: lampiran >= 0 ? markdown.slice(0, lampiran) : markdown,
    kasus: kasusUntukCek(kasus),
  });
}
