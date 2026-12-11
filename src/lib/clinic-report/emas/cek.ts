/**
 * The gold recipe ("emas"), PR 6a-2 of its port to the engine: the case
 * as the fact checker (`cek-fakta.ts`) reads it, for the code check of the
 * sheet's counts (`lembar.ts`).
 */
import type { KasusCek } from "../cek-fakta";
import type { KasusEmas } from "./kasus";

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
