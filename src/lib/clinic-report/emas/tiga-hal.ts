/**
 * The gold recipe ("emas"), PR 6a-2 of its port to the engine: the three
 * jobs of section 6 ("### Hal 1. …" to "### Hal 3. …") and how section 1
 * closes with them. READY's conditions on them (`masalahTigaHal`,
 * `ditutupTigaHal`; since 14 December 2026 warnings for the review card,
 * never a hold), the closing line code adds when section 1 does not
 * name all three (`tutupTigaHal`), and the reader notes (`catatanTigaHal`),
 * which never hold a report.
 *
 * Taken whole from the local runner (`scripts/clinic-replay/resep-emas.ts`
 * at 31c9d99, step 6). The function bodies are the runner's, byte for
 * byte.
 */

const KATA_UMUM =
  /^(?:yang|dan|atau|untuk|dengan|dari|pada|agar|supaya|anda|klinik|situs|halaman|lebih|juga|serta|para|oleh|akan|bisa|dalam|sebagai|terutama|semua|setiap|mulai)$/;
/** Words that turn a job around ("Jangan tambahkan harga"). */
const NEGASI = /\b(?:jangan|bukan|tidak perlu|belum perlu)\b/i;

/** Which of `titles` a line of section 1 names best: the title most of
 * whose words (four letters or more, common ones left out) it contains,
 * with at least a third of them; -1 when none does. A line that says
 * "jangan" where the title does not never names it. Used for reader
 * notes and for the closing line code adds, never for READY. */
export function halYangDisebut(line: string, titles: string[]): number {
  const t = line.toLowerCase();
  let best = -1;
  let bestScore = 0;
  titles.forEach((title, i) => {
    if (NEGASI.test(t) && !NEGASI.test(title)) return;
    const kata = [
      ...new Set(
        (title.toLowerCase().match(/\p{L}{4,}/gu) ?? []).filter(
          (w) => !KATA_UMUM.test(w),
        ),
      ),
    ];
    if (!kata.length) return;
    const hit = kata.filter((w) => t.includes(w)).length;
    const score = hit / kata.length;
    if (hit >= Math.max(1, Math.ceil(kata.length / 3)) && score > bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

/** A numbered section of the report body, heading to the next one. */
export function bagianLaporan(body: string, n: number): string {
  return (
    new RegExp(
      `^##\\s+${n}\\.[\\s\\S]*?(?=^##\\s+\\d+\\.|(?![\\s\\S]))`,
      "m",
    ).exec(body)?.[0] ?? ""
  );
}

/** The jobs of section 6: every "### Hal n." (or the gold example's
 * "### Pekerjaan n.") heading, with the text under it. */
export function halBagianEnam(
  body: string,
): Array<{ n: number; judul: string; isi: string }> | null {
  const enam = bagianLaporan(body, 6);
  if (!enam) return null;
  const heads = [
    ...enam.matchAll(/^###\s+(?:Hal|Pekerjaan)\s+(\d+)\.\s*(.+)$/gm),
  ];
  return heads.map((m, i) => {
    const from = m.index! + m[0].length;
    const to = i + 1 < heads.length ? heads[i + 1].index! : enam.length;
    const isi = enam.slice(from, to).split(/^###\s/m)[0];
    return { n: i + 1, judul: m[2].trim(), isi: isi.trim() };
  });
}

/**
 * READY's conditions on the jobs (warnings since 14 December 2026):
 * section 6 holds at least three job headings, and each of the first
 * three has text under it. How long
 * that text is, a fourth heading, and how section 1 words the jobs are
 * reader notes (`catatanTigaHal`), not failures.
 */
export function masalahTigaHal(body: string): string[] {
  const jobs = halBagianEnam(body);
  if (!jobs) return [];
  if (jobs.length < 3)
    return [
      `bagian 6 memuat ${jobs.length} hal yang perlu dikerjakan, bukan tiga`,
    ];
  return jobs
    .slice(0, 3)
    .filter((j) => !/\p{L}{2,}/u.test(j.isi))
    .map((j) => `Hal ${j.n} di bagian 6 tidak berisi apa pun`);
}

/** The lines of section 1 that close it with the jobs, as the gold
 * example does: the last "Pertama"/"1." at the start of a line, then the
 * next "Kedua"/"2." and "Ketiga"/"3." after it. */
export function penutupBagianSatu(satu: string): string[] {
  const lines = satu.split("\n");
  const urut = (l: string) => {
    const m =
      /^\s*(?:[-*]\s+)?(?:\*\*)?\s*(?:(pertama|kedua|ketiga)\b|([123])\.\s)/i.exec(
        l,
      );
    if (!m) return 0;
    return m[1]
      ? ["pertama", "kedua", "ketiga"].indexOf(m[1].toLowerCase()) + 1
      : Number(m[2]);
  };
  let at = -1;
  lines.forEach((l, i) => {
    if (urut(l) === 1) at = i;
  });
  const items: string[] = [];
  for (let i = Math.max(at, 0); at >= 0 && i < lines.length; i++)
    if (urut(lines[i]) === items.length + 1) items.push(lines[i]);
  return items;
}

/** Notes for the reader on the jobs (never READY failures). */
export function catatanTigaHal(body: string): string[] {
  const jobs = halBagianEnam(body);
  if (!jobs || jobs.length < 3) return [];
  const out: string[] = [];
  if (jobs.length > 3)
    out.push(
      `bagian 6 memuat ${jobs.length} judul hal, bukan tiga (${jobs
        .slice(3)
        .map((j) => `"${j.judul.slice(0, 50)}"`)
        .join(", ")} di luar tiga yang pertama)`,
    );
  for (const j of jobs.slice(0, 3)) {
    const n = j.isi.replace(/\s+/g, " ").length;
    if (n < 200) out.push(`isi Hal ${j.n} di bagian 6 pendek (${n} karakter)`);
  }
  const items = penutupBagianSatu(bagianLaporan(body, 1));
  const titles = jobs.slice(0, 3).map((j) => j.judul);
  if (items.length >= 3)
    items.slice(0, 3).forEach((line, i) => {
      const named = halYangDisebut(line, titles);
      if (named !== i)
        out.push(
          `bagian 1, hal ${["pertama", "kedua", "ketiga"][i]}, ${named < 0 ? "tampak tidak sama dengan judul mana pun di bagian 6" : `tampak menyebut Hal ${named + 1} dari bagian 6`} (Hal ${i + 1}: "${titles[i].slice(0, 60)}")`,
        );
    });
  return out;
}

/**
 * When section 1 does not already name all three jobs of section 6, code
 * closes it with one line that copies their titles in order. Nothing is
 * added when section 6 has fewer than three jobs (READY fails there).
 */
export function tutupTigaHal(teks: string): {
  teks: string;
  ditambah: boolean;
} {
  const jobs = halBagianEnam(teks);
  const satu = bagianLaporan(teks, 1);
  if (!jobs || jobs.length < 3 || !satu) return { teks, ditambah: false };
  const titles = jobs.slice(0, 3).map((j) => j.judul);
  const paragraf = satu.split(/\n\s*\n/);
  const disebut = titles.map((_, i) =>
    paragraf.some((p) => halYangDisebut(p, titles) === i),
  );
  if (disebut.every(Boolean)) return { teks, ditambah: false };
  const judul = (t: string) => {
    const x = t.replace(/[.\s]+$/, "");
    return /^\p{Lu}\p{Ll}/u.test(x) ? x[0].toLowerCase() + x.slice(1) : x;
  };
  const baris = `**Tiga hal yang perlu dikerjakan, sesuai prioritasnya:** Pertama, ${judul(titles[0])}. Kedua, ${judul(titles[1])}. Ketiga, ${judul(titles[2])}.`;
  const at = teks.indexOf(satu);
  const isi = satu.replace(/(?:\n\s*-{3,}\s*)?\s*$/, "");
  const sisa = satu.slice(isi.length);
  return {
    teks: `${teks.slice(0, at)}${isi}\n\n${baris}\n${sisa.trim() ? sisa : "\n"}${teks.slice(at + satu.length)}`,
    ditambah: true,
  };
}

/** Section 1 still closes with the three jobs after the assembly: the
 * line code adds, or lines of the writer's that name all three (as
 * `tutupTigaHal` reads them). True when there is no section 1 or 6 to
 * judge (READY holds those itself). */
export function ditutupTigaHal(body: string): boolean {
  const satu = bagianLaporan(body, 1);
  if (!satu) return true;
  if (
    /^\*\*Tiga hal yang perlu dikerjakan, sesuai prioritasnya:\*\* Pertama, .+ Kedua, .+ Ketiga, .+$/m.test(
      satu,
    )
  )
    return true;
  return !tutupTigaHal(body).ditambah;
}
