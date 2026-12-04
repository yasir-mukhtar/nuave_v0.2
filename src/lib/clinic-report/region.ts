/**
 * Spec 031 region guard (ISIAN "Penjaga wilayah"; tested in M3 on Damessa,
 * Orange and Nirmala, experiments/laporan-konsultan/m3-damessa/). An order
 * is held only when the site has a readable branch list (two or more branch
 * pages) and nothing on the site points to a branch in the ordered area: no
 * page address in the site map and no branch page text names the area or
 * one of its places. A site with no readable branch list always goes on.
 */
import { AREA_PLACES, type ClinicArea } from "./areas";

const BRANCH_PAGE =
  /\/(lokasi|cabang|location|locations|clinics?|branch(es)?)(\/|$)/i;

export function regionHolds(input: {
  area: ClinicArea;
  siteMap: string[];
  pages: Array<{ url: string; title?: string | null; text?: string | null }>;
}): { hold: boolean; branchPages: number; matched: string[] } {
  const words = [
    input.area.name.toLowerCase(),
    ...(AREA_PLACES[input.area.key] ?? []),
  ];
  const slug = (u: string) => u.toLowerCase().replace(/[-_/]+/g, " ");
  const branch = input.siteMap.filter((u) => BRANCH_PAGE.test(u));
  const matched = input.siteMap.filter((u) =>
    words.some((w) => slug(u).includes(w)),
  );
  const branchSet = new Set(branch);
  const textHit = input.pages
    .filter((p) => branchSet.has(p.url))
    .some((p) => {
      const t = `${p.title ?? ""} ${p.text ?? ""}`.toLowerCase();
      return words.some((w) => t.includes(w));
    });
  return {
    hold: branch.length >= 2 && matched.length === 0 && !textHit,
    branchPages: branch.length,
    matched: matched.slice(0, 3),
  };
}
