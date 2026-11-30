/**
 * Spec 030 R-05 to R-07: the rule library, version 1. Each rule looks at
 * the fact catalog, may nominate a finding with its strength and evidence,
 * and holds a reviewed Indonesian interpretation and job templates. The
 * interpretation and jobs are the last rung of the recovery ladder
 * (R-10.3) and the shadow comparison (R-20); the analyst sees only the
 * nominations' ids, direction, strength and evidence (R-04).
 *
 * Templates use fact slots ({F..}, filled from `facts.ts`) through the
 * named placeholders below, and the names {klinik}, {area}, {pesaing},
 * {kelompok}, {halaman}. They hold no digit (R-03): a template is checked
 * before names are put in, because a clinic's name may hold one.
 *
 * Seeded from the paragraph library Yasir approved
 * (`experiments/report-format-baru/v5/pustaka-*.md`) and the findings of
 * the Estetika, Lentera and three Depok reports. Yasir reviews the
 * Indonesian once before the rules are used (R-06).
 */
import type { AnalystAnswer, JobUnit, Strength } from "./analyst";
import type { Fact } from "./facts";

export const RULES_VERSION = 1;

type Find = (q: Partial<Fact>) => Fact | undefined;

export type JobTemplate = {
  key: string;
  title: string;
  what: string;
  where: string;
  done_when: string;
};

export type Nomination = {
  rule: string;
  version: number;
  /** Sorts the findings; the highest with a job is the priority. */
  weight: number;
  direction: "celah" | "kekuatan";
  strength: Strength;
  title: string;
  meaning: string;
  why: string;
  /** Slot name -> fact id. */
  slots: Record<string, string>;
  names: Record<string, string>;
  jobs: JobTemplate[];
};

type RuleInput = {
  facts: Fact[];
  find: Find;
  clinic: string;
  ownBrand: string;
  area: string;
};

type Rule = {
  id: string;
  /** What it nominates, for the coverage tests and the review. */
  about: string;
  nominate(input: RuleInput): Nomination | null;
};

const DAYS: Array<[RegExp, number]> = [
  [/^(senin|mo)/, 1],
  [/^(selasa|tu)/, 2],
  [/^(rabu|we)/, 3],
  [/^(kamis|th)/, 4],
  [/^(jum'?at|fr)/, 5],
  [/^(sabtu|sa)/, 6],
  [/^(minggu|su)/, 7],
];

/** The days a written version of the opening hours covers, and its first
 * time range ("08.00-21.00"), from text like "Senin–Jumat 08.00–21.00". */
export function readHours(text: string): {
  days: Set<number>;
  range: string | null;
} {
  const words = text.toLowerCase().match(/[a-z']+|[-–]|sampai|s\/d/g) ?? [];
  const days = new Set<number>();
  let last: number | null = null;
  let ranging = false;
  for (const w of words) {
    const day = DAYS.find(([re]) => re.test(w) && w.length >= 2)?.[1] ?? null;
    if (day !== null && (w.length > 2 || /^(mo|tu|we|th|fr|sa|su)$/.test(w))) {
      if (ranging && last !== null)
        for (let d = last; d <= day; d++) days.add(d);
      else days.add(day);
      last = day;
      ranging = false;
    } else if (/^([-–]|sampai|s\/d)$/.test(w) && last !== null) ranging = true;
    else if (w.length > 2) ranging = false;
  }
  const m = text
    .replace(
      /(\d{1,2})[:.](\d{2})/g,
      (_, h: string, mm: string) => `${h.padStart(2, "0")}.${mm}`,
    )
    .replace(/\s*(AM|PM)\b/gi, "")
    .match(/(\d{2}\.\d{2})\s*[-–]\s*(\d{2}\.\d{2})/);
  return { days, range: m ? `${m[1]}-${m[2]}` : null };
}

const share = (f?: Fact) => (f && f.of ? (f.n ?? 0) / f.of : 0);

function topCompetitor(
  facts: Fact[],
  source: Fact["source"],
  ownBrand: string,
): Fact | undefined {
  return facts
    .filter(
      (f) =>
        f.source === source &&
        f.cohort === "tanpa-nama" &&
        f.subject !== ownBrand &&
        f.measure === (source === "ChatGPT" ? "menyebut" : "memuat") &&
        !f.group &&
        !f.question,
    )
    .sort((a, b) => (b.n ?? 0) - (a.n ?? 0))[0];
}

const PROFILE_JOB: JobTemplate = {
  key: "profil",
  title: "Rapikan profil Google tiap cabang di {area}",
  what: "Samakan nama, kategori, alamat, jam buka, nomor telepon, dan foto di profil Google tiap cabang dengan yang tertulis di situs Anda. Setelah itu, minta ulasan dari pasien yang baru selesai dirawat.",
  where: "Profil Google tiap cabang {klinik} di {area}.",
  done_when:
    "Data di setiap profil sama dengan situs Anda, dan tiap cabang mendapat ulasan baru setiap bulan.",
};

const HARGA_JOB: JobTemplate = {
  key: "harga",
  title: "Tulis harga awal tiap perawatan sebagai teks",
  what: "Buat atau lengkapi satu halaman biaya yang memuat harga awal tiap perawatan utama, dan pakai angka yang sama di halaman layanan masing-masing.",
  where: "Halaman biaya dan halaman layanan di situs Anda.",
  done_when:
    "Tiap perawatan utama punya satu harga awal yang sama di halaman biaya dan halaman layanannya.",
};

export const RULES: Rule[] = [
  {
    id: "peta-absen",
    about:
      "The clinic is rarely in Google's map list while a competitor often is.",
    nominate({ facts, find, ownBrand }) {
      const shown = find({
        source: "daftar peta Google",
        measure: "tampil",
        cohort: "tanpa-nama",
        group: undefined,
      });
      const own = find({
        source: "daftar peta Google",
        measure: "memuat",
        subject: ownBrand,
      });
      const comp = topCompetitor(facts, "daftar peta Google", ownBrand);
      if (!shown || !own || !comp) return null;
      if ((shown.n ?? 0) < 10 || share(own) >= 0.1 || share(comp) < 0.5)
        return null;
      return {
        rule: "peta-absen",
        version: RULES_VERSION,
        weight: 90,
        direction: "celah",
        strength: "PENILAIAN",
        title:
          "{klinik} hampir tidak muncul di daftar peta Google untuk pertanyaan tanpa nama klinik",
        meaning:
          "Menurut penilaian kami, inilah celah terbesar. Daftar peta Google adalah daftar tempat usaha dengan peta yang muncul di hasil pencarian. Untuk pertanyaan yang tidak menyebut nama klinik, daftar itu memuat {klinik} di {own}, sedangkan {pesaing} di {comp}.",
        why: "Daftar peta Google tampil di {shown} untuk pertanyaan yang tidak menyebut nama klinik, jadi satu perbaikan di profil Google menyentuh banyak pertanyaan sekaligus.",
        slots: { shown: shown.id, own: own.id, comp: comp.id },
        names: { pesaing: comp.subject },
        jobs: [PROFILE_JOB],
      };
    },
  },
  {
    id: "chatgpt-jarang",
    about:
      "ChatGPT names the clinic for unnamed questions far less often than its top competitor.",
    nominate({ facts, find, ownBrand }) {
      const own = find({
        source: "ChatGPT",
        cohort: "tanpa-nama",
        measure: "menyebut",
        subject: ownBrand,
        group: undefined,
        question: undefined,
      });
      const comp = topCompetitor(facts, "ChatGPT", ownBrand);
      const page = find({
        source: "ChatGPT",
        measure: "halaman situs dikutip",
      });
      if (!own || !comp) return null;
      if (
        share(own) >= 0.4 ||
        share(comp) < 0.3 ||
        share(comp) < 1.5 * share(own)
      )
        return null;
      const rare = share(own) < 0.25;
      return {
        rule: "chatgpt-jarang",
        version: RULES_VERSION,
        weight: rare ? 70 : 55,
        direction: "celah",
        strength: "PENILAIAN",
        title: rare
          ? "ChatGPT jarang menyebut {klinik} saat pertanyaan tidak menyebut nama klinik"
          : "Untuk pertanyaan tanpa nama klinik, ChatGPT menyebut {pesaing} jauh lebih sering daripada {klinik}",
        meaning: rare
          ? "Menurut penilaian kami, ChatGPT belum menganggap {klinik} sebagai pilihan utama saat orang bertanya tanpa menyebut nama klinik. ChatGPT menyebut {klinik} di {own}, sedangkan {pesaing} di {comp}."
          : "Menurut penilaian kami, {klinik} sudah dikenal ChatGPT, tetapi belum sekuat {pesaing}. Untuk pertanyaan yang tidak menyebut nama klinik, ChatGPT menyebut {klinik} di {own}, sedangkan {pesaing} di {comp}.",
        why: "Pertanyaan tanpa nama klinik adalah cara orang bertanya saat belum punya klinik tertentu di kepala.",
        slots: {
          own: own.id,
          comp: comp.id,
          ...(page ? { page: page.id } : {}),
        },
        names: { pesaing: comp.subject, halaman: page?.value ?? "" },
        jobs: page
          ? [
              {
                key: "halaman-dikutip",
                title: "Perkuat halaman yang sudah dikutip ChatGPT",
                what: "Lengkapi halaman yang paling sering dikutip ChatGPT dengan alamat, jam buka, layanan, dan harga awal yang ditulis sebagai teks biasa.",
                where: "Halaman {halaman} di situs Anda.",
                done_when:
                  "Alamat, jam buka, layanan, dan harga awal bisa diblok dan disalin sebagai teks di halaman itu.",
              },
            ]
          : [],
      };
    },
  },
  {
    id: "harga-tanpa-halaman",
    about: "The site has no page about prices or costs.",
    nominate({ facts }) {
      const f = facts.find((x) => x.measure === "halaman harga");
      if (!f || (f.n ?? 0) > 0) return null;
      return {
        rule: "harga-tanpa-halaman",
        version: RULES_VERSION,
        weight: 50,
        direction: "celah",
        strength: "PASTI",
        title: "Kami tidak menemukan halaman biaya di situs Anda",
        meaning:
          "Di halaman situs Anda yang kami baca, tidak ada halaman yang judul atau alamatnya menyebut harga atau biaya. Kalau harga sudah ditulis di halaman lain, judul halaman itu belum menunjukkannya.",
        why: "Pertanyaan harga termasuk pertanyaan yang paling sering diajukan pasien sebelum memilih klinik.",
        slots: { f: f.id },
        names: {},
        jobs: [HARGA_JOB],
      };
    },
  },
  {
    id: "jam-berbeda",
    about: "The site writes different opening hours on different pages.",
    nominate({ facts }) {
      // Two written versions conflict when they cover a same day with a
      // different time range ("Senin–Jumat 08.00–21.00" and "Senin - Jumat
      // 09:00 AM - 20:00 PM"); different days are not a conflict.
      const versions = facts
        .filter((f) => f.measure === "jam buka tertulis")
        .map((f) => ({ f, ...readHours(f.value ?? "") }))
        // Clinic-wide hours cover most of the week and repeat across pages;
        // a doctor's schedule ("Senin, Rabu, Jumat") or a one-page line is
        // not compared, so a wrong finding is less likely than a missed one.
        .filter((v) => v.days.size >= 5 && v.range && (v.f.n ?? 0) >= 2);
      // The first must be the site-wide line (on at least a fifth of the
      // pages read, as a footer is); a list of doctors' schedules is not.
      const read = facts.find((f) => f.measure === "halaman dibaca")?.of ?? 0;
      const siteWide = (f: Fact) => read > 0 && (f.n ?? 0) >= read / 5;
      let pair: [Fact, Fact] | null = null;
      for (const a of versions)
        for (const b of versions)
          if (
            !pair &&
            a !== b &&
            siteWide(a.f) &&
            a.range !== b.range &&
            [...a.days].some((d) => b.days.has(d))
          )
            pair = [a.f, b.f];
      if (!pair) return null;
      const [a, b] = pair;
      return {
        rule: "jam-berbeda",
        version: RULES_VERSION,
        weight: 65,
        direction: "celah",
        strength: "PASTI",
        title: "Situs Anda menulis jam buka yang berbeda-beda",
        meaning:
          'Situs Anda menulis jam buka dengan jam yang tidak sama, misalnya "{a.v}" di {a.n_halaman} halaman dan "{b.v}" di {b.n_halaman} halaman. Bisa jadi bedanya karena cabang atau jadwalnya berbeda, jadi pastikan mana yang berlaku untuk tiap cabang.',
        why: "Jam buka yang berbeda bisa membuat ChatGPT dan Google menulis jam yang salah tentang klinik Anda.",
        slots: { a: a.id, b: b.id },
        names: {},
        jobs: [
          {
            key: "jam",
            title: "Tetapkan satu jam buka untuk tiap cabang",
            what: "Putuskan jam buka resmi tiap cabang, termasuk hari Minggu dan hari libur, lalu pakai versi itu di semua halaman dan hapus versi lain.",
            where:
              "Semua halaman situs Anda yang menulis jam buka, dan profil Google tiap cabang.",
            done_when:
              "Untuk tiap cabang hanya ada satu jam buka, sama di situs dan di profil Google.",
          },
        ],
      };
    },
  },
  {
    id: "ai-kelompok-absen",
    about:
      "Google's AI Overview answers a question group often without naming the clinic.",
    nominate({ facts }) {
      const groups = facts.filter(
        (f) =>
          f.source === "ringkasan AI Google" &&
          f.group &&
          f.measure === "tampil",
      );
      const g = groups
        .filter((f) => share(f) >= 0.6 && f.value === "0")
        .sort((x, y) => share(y) - share(x))[0];
      if (!g) return null;
      const price = facts.find((f) => f.measure === "halaman harga");
      const isPrice = /harga/i.test(g.group ?? "");
      return {
        rule: "ai-kelompok-absen",
        version: RULES_VERSION,
        weight: 60,
        direction: "celah",
        strength: "PASTI",
        title:
          "Ringkasan AI Google menjawab pertanyaan {kelompok} tanpa menyebut {klinik}",
        meaning:
          "Ringkasan AI Google adalah kotak jawaban buatan AI di atas hasil pencarian Google. Untuk pertanyaan kelompok {kelompok}, kotak itu tampil di {g} dan tidak menyebut {klinik} sekali pun.",
        why: "Di kelompok ini orang sudah mendapat jawaban di kotak paling atas, sebelum melihat daftar situs.",
        slots: { g: g.id, ...(isPrice && price ? { price: price.id } : {}) },
        names: { kelompok: (g.group ?? "").toLowerCase() },
        jobs: isPrice && price ? [HARGA_JOB] : [],
      };
    },
  },
  {
    id: "profil-tidak-terbaca",
    about: "The clinic's own Google profile was not found in the data.",
    nominate({ facts, ownBrand, clinic }) {
      const own = facts.find(
        (f) =>
          f.source === "profil Google" &&
          (f.subject === clinic || f.subject === ownBrand),
      );
      if (!own || own.value !== "tidak tersedia") return null;
      return {
        rule: "profil-tidak-terbaca",
        version: RULES_VERSION,
        weight: 50,
        direction: "celah",
        strength: "DUGAAN",
        title: "Rating profil Google {klinik} tidak ada di data kami",
        meaning:
          "Kami tidak menemukan rating profil Google {klinik} saat mencarinya. Mungkin profilnya memakai nama lain atau belum lengkap, tetapi bisa juga karena cara kami mencari. Pastikan sendiri profil tiap cabang mudah ditemukan dengan nama klinik.",
        why: "Profil Google adalah bahan utama daftar peta Google.",
        slots: { own: own.id },
        names: {},
        jobs: [PROFILE_JOB],
      };
    },
  },
  {
    id: "data-terstruktur",
    about: "The site has no structured data describing the clinic.",
    nominate({ facts }) {
      const f = facts.find((x) => x.measure === "data terstruktur klinik");
      if (!f || f.value !== "tidak ada") return null;
      return {
        rule: "data-terstruktur",
        version: RULES_VERSION,
        weight: 40,
        direction: "celah",
        strength: "DUGAAN",
        title: "Situs Anda belum punya data terstruktur tentang klinik",
        meaning:
          "Data terstruktur adalah keterangan tersembunyi di kode halaman yang menjelaskan nama, alamat, dan jam buka kepada mesin pencari. Situs Anda belum memuatnya untuk klinik. Mungkin ini membuat mesin lebih sulit membaca fakta klinik, tetapi kami tidak bisa mengukur pengaruhnya.",
        why: "Pekerjaan ini sekali pasang dan tidak bergantung pada pihak luar.",
        slots: { f: f.id },
        names: {},
        jobs: [
          {
            key: "data-terstruktur",
            title: "Pasang data terstruktur klinik",
            what: "Minta pengelola situs memasang data terstruktur jenis Dentist untuk klinik dan tiap cabang, berisi nama, alamat, telepon, dan jam buka yang sama dengan halaman.",
            where: "Beranda dan halaman tiap cabang di situs Anda.",
            done_when:
              "Alat Rich Results Test dari Google membaca nama, alamat, dan jam buka klinik di halaman itu.",
          },
        ],
      };
    },
  },
  {
    id: "teks-javascript",
    about:
      "Important text appears only after JavaScript runs on several pages.",
    nominate({ facts }) {
      const f = facts.find((x) => x.measure === "teks hanya dengan JavaScript");
      if (!f || (f.n ?? 0) < 3) return null;
      return {
        rule: "teks-javascript",
        version: RULES_VERSION,
        weight: 35,
        direction: "celah",
        strength: "DUGAAN",
        title:
          "Sebagian teks situs Anda baru tampil setelah JavaScript berjalan",
        meaning:
          "JavaScript adalah kode yang membuat halaman tampil lengkap di browser. Di {f.n_halaman} halaman, sebagian teks baru muncul setelah kode itu berjalan. Mungkin sebagian bot tidak membaca teks itu, tetapi dugaan ini lemah selama halaman tersebut tetap dikutip.",
        why: "Teks yang tidak terbaca bot tidak bisa dipakai sebagai bahan jawaban.",
        slots: { f: f.id },
        names: {},
        jobs: [
          {
            key: "javascript",
            title:
              "Pastikan alamat, jam buka, dan layanan tampil tanpa JavaScript",
            what: "Minta pengelola situs memastikan alamat, jam buka, layanan, dan nama dokter sudah ada di kode halaman saat pertama dimuat.",
            where: "Halaman cabang dan halaman layanan di situs Anda.",
            done_when:
              "Teks itu tetap terlihat saat halaman dibuka dengan JavaScript dimatikan.",
          },
        ],
      };
    },
  },
  {
    id: "logo-tanpa-teks",
    about: "Partner or insurer logos have no meaningful text alternative.",
    nominate({ facts }) {
      const f = facts.find((x) => x.measure === "logo mitra");
      if (!f || (f.of ?? 0) < 5 || share(f) >= 0.5) return null;
      return {
        rule: "logo-tanpa-teks",
        version: RULES_VERSION,
        weight: 45,
        direction: "celah",
        strength: "PENILAIAN",
        title: "Daftar mitra asuransi {klinik} hanya ada di dalam gambar",
        meaning:
          "Menurut penilaian kami, bot membaca teks, dan tulisan di dalam gambar umumnya tidak terbaca sebagai teks. Di bagian mitra situs Anda, hanya {f} punya teks pengganti yang bermakna.",
        why: "Pertanyaan asuransi dan cicilan termasuk pertanyaan yang sering diajukan pasien.",
        slots: { f: f.id },
        names: {},
        jobs: [
          {
            key: "asuransi",
            title: "Tulis daftar mitra asuransi sebagai teks",
            what: "Tulis nama setiap mitra asuransi sebagai teks biasa di halaman asuransi, di bawah logonya.",
            where: "Halaman asuransi atau bagian mitra di situs Anda.",
            done_when:
              "Nama setiap mitra bisa diblok dan disalin sebagai teks.",
          },
        ],
      };
    },
  },
  {
    id: "chatgpt-sering",
    about: "ChatGPT often names the clinic for unnamed questions (a strength).",
    nominate({ find, ownBrand }) {
      const own = find({
        source: "ChatGPT",
        cohort: "tanpa-nama",
        measure: "menyebut",
        subject: ownBrand,
        group: undefined,
        question: undefined,
      });
      if (!own || share(own) < 0.4) return null;
      return {
        rule: "chatgpt-sering",
        version: RULES_VERSION,
        weight: 20,
        direction: "kekuatan",
        strength: "PASTI",
        title: "ChatGPT cukup sering menyebut {klinik}",
        meaning:
          "Untuk pertanyaan yang tidak menyebut nama klinik, ChatGPT menyebut {klinik} di {own}. Ini modal yang perlu dijaga.",
        why: "",
        slots: { own: own.id },
        names: {},
        jobs: [],
      };
    },
  },
];

/** Placeholders in templates: {name} for names, {slot} for a fact count,
 * {slot.n_halaman} for a fact's numerator followed by nothing else. */
export function renderTemplate(
  template: string,
  nomination: Pick<Nomination, "slots" | "names">,
  base: { klinik: string; area: string },
): string {
  return template.replace(
    /\{([a-z]+)(?:\.(n_halaman|v))?\}/g,
    (whole, key, part) => {
      if (key in nomination.slots)
        return part === "v"
          ? `{${nomination.slots[key]}.v}`
          : part
            ? `{${nomination.slots[key]}.n}`
            : `{${nomination.slots[key]}}`;
      if (key === "klinik") return base.klinik;
      if (key === "area") return base.area;
      if (key in nomination.names) return nomination.names[key];
      return whole;
    },
  );
}

export function nominate(input: RuleInput): Nomination[] {
  return RULES.map((r) => r.nominate(input))
    .filter((n): n is Nomination => !!n)
    .sort((a, b) => b.weight - a.weight);
}

/** R-10.3: the rule interpretation of a whole answer, used when the
 * analyst's units are missing and as the shadow comparison (R-20). */
export function ruleAnswer(
  nominations: Nomination[],
  base: { klinik: string; area: string },
): AnalystAnswer {
  const r = (t: string, n: Nomination) => renderTemplate(t, n, base);
  const evidence = (n: Nomination) => Object.values(n.slots);
  const findings = nominations.map((n, i) => ({
    id: `R${i + 1}`,
    title: r(n.title, n),
    rank: i + 1,
    strength: n.strength,
    evidence: evidence(n),
    meaning: r(n.meaning, n),
    limits: [],
    contrary: [],
  }));
  const jobs: JobUnit[] = [];
  const keys = new Set<string>();
  nominations.forEach((n, i) => {
    for (const j of n.jobs) {
      if (jobs.length >= 3 || keys.has(j.key)) continue;
      keys.add(j.key);
      jobs.push({
        title: r(j.title, n),
        what: r(j.what, n),
        where: r(j.where, n),
        done_when: r(j.done_when, n),
        findings: [`R${i + 1}`],
        evidence: evidence(n),
      });
    }
  });
  const top = nominations.findIndex(
    (n) => n.jobs.length && n.direction === "celah",
  );
  return {
    findings,
    priority:
      top >= 0
        ? {
            finding: `R${top + 1}`,
            why: r(nominations[top].why, nominations[top]),
            evidence: evidence(nominations[top]),
          }
        : null,
    jobs,
    not_now: [],
    attachments: [],
  };
}

/** A finder over the catalog: the first fact whose given fields all match
 * (an `undefined` field must be absent on the fact). */
export function factFinder(facts: Fact[]): Find {
  return (q) =>
    facts.find((f) =>
      Object.entries(q).every(
        ([k, v]) => (f as Record<string, unknown>)[k] === v,
      ),
    );
}
