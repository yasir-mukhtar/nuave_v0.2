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

export const RULES_VERSION = 5;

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
  title: "Rapikan profil bisnis klinik Anda di Google",
  what: "Samakan nama, kategori, alamat, jam buka, nomor telepon, dan foto di profil bisnis dengan yang tertulis di website Anda. Kalau klinik Anda punya beberapa cabang, lakukan untuk setiap cabang. Setelah itu, minta ulasan dari pasien yang baru selesai dirawat.",
  where: "Profil bisnis {klinik} {area} di Google.",
  done_when:
    "Data di profil bisnis sama dengan website Anda, dan setiap bulan ada ulasan baru.",
};

/** The job on the page of the clinic's site that ChatGPT cites most. Only
 * given when the fact "halaman situs dikutip" exists; {halaman} is that
 * fact's value. Shared by `chatgpt-jarang` and `chatgpt-sering`. */
const CITED_PAGE_JOB: JobTemplate = {
  key: "halaman-dikutip",
  title: "Lengkapi halaman yang paling sering dikutip ChatGPT",
  what: "Lengkapi halaman itu dengan alamat, jam buka, layanan, dan harga. Tulis semuanya sebagai teks biasa, bukan gambar.",
  where: "Halaman {halaman} di website Anda.",
  done_when:
    "Alamat, jam buka, layanan, dan harga di halaman itu bisa disalin sebagai teks.",
};

const HARGA_JOB: JobTemplate = {
  key: "harga",
  // The GLM duo's version, chosen by Yasir (2026-12-01).
  title: "Tulis estimasi harga setiap jenis perawatan dalam bentuk teks",
  what: "Buat halaman yang memuat estimasi harga untuk setiap jenis perawatan, atau lengkapi halaman itu kalau sudah ada. Tulis juga harga yang sama di halaman detail masing-masing layanan.",
  where:
    "Halaman atau bagian biaya di website Anda, juga halaman detail tiap layanan.",
  done_when:
    "Setiap jenis perawatan punya estimasi harga, dan harga itu sama di semua halaman website Anda yang menyebut perawatan tersebut.",
};

/** A version of the hours written only on doctors' pages (every page known,
 * each a doctor or team page) is a doctor's schedule, not the clinic's
 * hours (Yasir, 2026-12-01). */
// A doctor's or the team's own page ("/dokter/drg-sari", "/tim-detail-
// dokterkevin", "/tim/"), not a service page such as "/dokter-gigi-depok".
const DOCTOR_PAGE =
  /\/(dokter|doctor|doctors|tim|team|our-team)(\/|$)|\/drg[-.]|tim-detail|detail-dokter|\/dokter[a-z]+$/i;

export function onlyDoctorPages(f: Fact): boolean {
  const pages = f.pages ?? [];
  return (
    pages.length > 0 &&
    (f.n ?? 0) <= pages.length &&
    pages.every((p) => DOCTOR_PAGE.test(p))
  );
}

export const RULES: Rule[] = [
  {
    id: "peta-absen",
    about:
      "The clinic is rarely in Google's map list while a competitor often is.",
    nominate({ facts, find, ownBrand }) {
      const shown = find({
        source: "peta Google",
        measure: "tampil",
        cohort: "tanpa-nama",
        group: undefined,
      });
      const own = find({
        source: "peta Google",
        measure: "memuat",
        subject: ownBrand,
      });
      const comp = topCompetitor(facts, "peta Google", ownBrand);
      if (!shown || !own || !comp) return null;
      if ((shown.n ?? 0) < 10 || share(own) >= 0.1 || share(comp) < 0.5)
        return null;
      const never = (own.n ?? 0) === 0;
      return {
        rule: "peta-absen",
        version: RULES_VERSION,
        weight: 90,
        direction: "celah",
        strength: "PENILAIAN",
        title: never
          ? "{klinik} tidak muncul di peta Google saat kami mencari klinik gigi tanpa menyebut nama klinik tertentu"
          : "{klinik} hampir tidak muncul di peta Google saat kami mencari klinik gigi tanpa menyebut nama klinik tertentu",
        meaning: `Menurut penilaian kami, inilah celah terbesar. Saat kami mencari klinik gigi di Google tanpa menyebut nama klinik tertentu, Google menampilkan peta berisi beberapa klinik di {shown}. ${never ? "{klinik} tidak muncul di peta itu sekali pun" : "{klinik} hanya muncul di {own.n} di antaranya"}. Sementara itu, {pesaing} muncul di {comp.n} di antaranya.`,
        // Yasir's sentence (2026-12-01), the style example for the report.
        why: `Saat kami mencari klinik gigi di Google tanpa menyebut nama klinik tertentu, Google menampilkan peta berisi beberapa klinik di {shown} kami, ${never ? "tetapi {klinik} tidak muncul di sana sekali pun" : "tetapi {klinik} hanya muncul di {own.n} di antaranya"}. Menurut penilaian kami, kalau profil bisnis klinik Anda di Google dirapikan, perbaikan itu menyentuh banyak pencarian sekaligus.`,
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
          ? "ChatGPT jarang menyebut {klinik} saat orang bertanya tanpa menyebut nama klinik tertentu"
          : "Saat kami bertanya ke ChatGPT tanpa menyebut nama klinik tertentu, ChatGPT jauh lebih sering menyebut {pesaing} daripada {klinik}",
        // The duo GLM version, chosen by Yasir (2026-12-01).
        meaning: rare
          ? "Menurut penilaian kami, ChatGPT belum menganggap {klinik} sebagai pilihan utama. Saat kami mengajukan pertanyaan ke ChatGPT tanpa menyebut nama klinik tertentu, {klinik} muncul dalam {own}. Sebagai pembanding, {pesaing} muncul dalam {comp}."
          : "Menurut penilaian kami, ChatGPT sudah mengenal {klinik}, tetapi belum sekuat {pesaing}. Saat kami mengajukan pertanyaan ke ChatGPT tanpa menyebut nama klinik tertentu, {klinik} muncul dalam {own}. Sebagai pembanding, {pesaing} muncul dalam {comp}.",
        why: "Orang biasanya bertanya tanpa menyebut nama klinik tertentu saat belum punya pilihan.",
        slots: {
          own: own.id,
          comp: comp.id,
          ...(page ? { page: page.id } : {}),
        },
        names: { pesaing: comp.subject, halaman: page?.value ?? "" },
        jobs: page ? [CITED_PAGE_JOB] : [],
      };
    },
  },
  {
    id: "harga-tanpa-halaman",
    about: "The site has no page about prices or costs.",
    nominate({ facts }) {
      const f = facts.find((x) => x.measure === "halaman harga");
      if (!f || (f.n ?? 0) > 0) return null;
      const read = facts.find((x) => x.measure === "halaman dibaca" && x.of);
      return {
        rule: "harga-tanpa-halaman",
        version: RULES_VERSION,
        weight: 50,
        direction: "celah",
        strength: "PASTI",
        title: "Kami tidak menemukan halaman biaya di website Anda",
        // Yasir's wording (2026-12-01), with the number of pages read so it
        // does not sound like every page of the site.
        meaning: `${read ? "Kami sudah membaca {read.of} halaman website Anda." : "Kami sudah membaca sebagian halaman website Anda."} Tidak ada halaman yang judul atau URL-nya menyebut harga atau biaya. Kalau harga sudah tertulis di halaman lain, judul halaman itu belum menggambarkan bahwa ada informasi harga di situ.`,
        why: "Harga termasuk hal yang paling sering ditanyakan pasien sebelum memilih klinik.",
        slots: { f: f.id, ...(read ? { read: read.id } : {}) },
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
            !onlyDoctorPages(b.f) &&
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
        title: "Jam buka di website Anda tidak konsisten",
        meaning:
          a.pages?.length && b.pages?.length
            ? 'Website Anda menuliskan jam buka yang berbeda di tempat berbeda. Contohnya, "{a.v}" tertulis {a.di}, sedangkan "{b.v}" tertulis {b.di}. Perbedaan itu wajar kalau memang tiap cabang atau tiap dokter punya jadwal sendiri, jadi pastikan mana yang benar.'
            : 'Website Anda menuliskan jam buka yang berbeda di tempat berbeda. Contohnya, di {a.n_halaman} halaman tertulis "{a.v}", sedangkan di {b.n_halaman} halaman tertulis "{b.v}". Perbedaan itu wajar kalau memang tiap cabang atau tiap dokter punya jadwal sendiri, jadi pastikan mana yang benar.',
        why: "Kalau jam bukanya berbeda-beda, ChatGPT dan Google bisa menyebutkan informasi yang salah tentang klinik Anda.",
        slots: { a: a.id, b: b.id },
        names: {},
        jobs: [
          {
            key: "jam",
            // The GLM duo's version, chosen by Yasir (2026-12-01).
            title:
              "Samakan jam buka resmi di seluruh website dan profil bisnis di Google",
            what: "Tentukan jam buka resmi untuk setiap lokasi, termasuk hari Minggu dan hari libur, lalu terapkan jam yang sama di semua halaman website dan di profil bisnis klinik Anda di Google, serta buang penulisan jam lain yang bertentangan.",
            where:
              "Semua halaman website yang memuat jam buka, dan profil bisnis klinik Anda di Google.",
            done_when:
              "Setiap lokasi hanya memiliki satu jam buka resmi, dan jam itu persis sama di website serta profil bisnis.",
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
          "Ringkasan AI Google adalah kotak jawaban buatan AI di bagian paling atas hasil Google. Kotak ini tidak muncul di setiap pencarian. Saat kami bertanya seputar {kelompok}, kotak ini muncul pada {g} dan sama sekali tidak menyebut nama {klinik}.",
        // The GLM duo's version, chosen by Yasir (2026-12-01).
        why: "Kotak ini duduk di bagian paling atas, di atas daftar website biasa. Jadi untuk pertanyaan seperti ini, hal pertama yang terbaca di layar adalah ringkasan buatan Google, dan di dalamnya tidak ada nama klinik Anda. Siapa pun yang berhenti membaca di kotak itu tidak akan pernah bertemu nama klinik Anda.",
        slots: { g: g.id, ...(isPrice && price ? { price: price.id } : {}) },
        names: { kelompok: (g.group ?? "").toLowerCase() },
        jobs: isPrice && price ? [HARGA_JOB] : [],
      };
    },
  },
  {
    id: "profil-tidak-terbaca",
    about:
      "The clinic's own Google Business Profile was not found in the data.",
    nominate({ facts, ownBrand, clinic }) {
      const own = facts.find(
        (f) =>
          f.source === "profil bisnis di Google" &&
          (f.subject === clinic || f.subject === ownBrand),
      );
      if (!own || own.value !== "tidak tersedia") return null;
      return {
        rule: "profil-tidak-terbaca",
        version: RULES_VERSION,
        weight: 50,
        direction: "celah",
        strength: "DUGAAN",
        title: "Rating profil bisnis {klinik} di Google tidak ada di data kami",
        meaning:
          "Data kami tidak memuat rating profil bisnis {klinik} di Google. Mungkin profilnya belum lengkap, tetapi bisa juga karena cara kami mengambil data. Pastikan profil bisnis klinik Anda di Google lengkap dan mudah ditemukan dengan nama klinik, termasuk profil setiap cabang bila ada.",
        why: "Profil bisnis di Google adalah bahan utama peta Google.",
        slots: { own: own.id },
        names: {},
        jobs: [PROFILE_JOB],
      };
    },
  },
  {
    id: "data-terstruktur",
    about:
      "The site has no schema markup (structured data) describing the clinic.",
    nominate({ facts }) {
      const f = facts.find((x) => x.measure === "data terstruktur klinik");
      if (!f || f.value !== "tidak ada") return null;
      return {
        rule: "data-terstruktur",
        version: RULES_VERSION,
        weight: 40,
        direction: "celah",
        strength: "DUGAAN",
        title: "Website Anda belum memasang schema markup untuk klinik",
        // The GLM duo's version with "informasi" for "fakta" (Yasir, 2026-12-01).
        meaning:
          "Schema markup adalah kode tambahan di halaman website yang tidak terlihat oleh pengunjung, tetapi dibaca Google dan mesin pencari lain. Kode ini memuat informasi klinik dalam format baku, seperti nama, alamat, telepon, dan jam buka. Di halaman website Anda yang kami baca, kami tidak menemukan schema markup untuk klinik. Mungkin ini membuat Google lebih sulit membaca informasi klinik Anda, tetapi kami tidak bisa mengukur seberapa besar pengaruhnya.",
        why: "Pekerjaan ini cukup dipasang sekali dan tidak bergantung pada pihak luar.",
        slots: { f: f.id },
        names: {},
        jobs: [
          {
            key: "data-terstruktur",
            title: "Pasang schema markup klinik di website Anda",
            // The GLM duo's version, chosen by Yasir (2026-12-01).
            what: "Pasang schema markup klinik berjenis Dentist dari Schema.org, yaitu kode yang ditulis dalam format JSON-LD lalu ditempel di halaman. Isinya nama, alamat, telepon, dan jam buka yang sama persis dengan yang tertulis di halaman. Kalau klinik Anda punya beberapa cabang, pasang markup untuk tiap cabang di halaman cabang itu sendiri.",
            where: "Beranda dan halaman setiap cabang di website Anda.",
            done_when:
              "Schema Markup Validator di validator.schema.org berhasil membaca nama, alamat, telepon, dan jam buka klinik di halaman itu.",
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
      // What weakens the guess: ChatGPT still cites the site.
      const cite = facts.find(
        (x) =>
          x.source === "ChatGPT" &&
          x.cohort === "tanpa-nama" &&
          x.measure === "mengutip situs",
      );
      const cited = !!cite && (cite.n ?? 0) > 0;
      return {
        rule: "teks-javascript",
        version: RULES_VERSION,
        weight: 35,
        direction: "celah",
        strength: "DUGAAN",
        title:
          "Sebagian tulisan di website Anda baru muncul setelah JavaScript berjalan",
        meaning: `JavaScript adalah kode yang membuat halaman website tampil lengkap saat dibuka. Di {f.n_halaman} halaman, sebagian tulisan baru muncul setelah kode itu selesai berjalan. Mungkin ChatGPT dan Google tidak membaca tulisan itu. ${cited ? "Dugaan ini lemah, karena untuk pertanyaan yang tidak menyebut nama klinik tertentu, ChatGPT tetap mengutip website Anda di {cite}." : "Kami tidak bisa memastikannya dari data ini."}`,
        // The GLM duo's version, chosen by Yasir (2026-12-01).
        why: "Tulisan yang tidak terbaca tidak bisa dipakai ChatGPT dan Google sebagai bahan jawaban.",
        slots: { f: f.id, ...(cited && cite ? { cite: cite.id } : {}) },
        names: {},
        jobs: [
          {
            key: "javascript",
            title:
              "Pastikan alamat, jam buka, dan layanan tampil tanpa JavaScript",
            what: "Minta orang yang membuat atau mengurus website Anda memastikan informasi berikut tampil di halaman tanpa menunggu JavaScript selesai berjalan.\n- alamat\n- jam buka\n- layanan\n- nama dokter",
            where: "Halaman cabang dan halaman layanan di website Anda.",
            done_when:
              "Semua informasi di atas tetap terlihat saat halaman dibuka dengan JavaScript dimatikan.",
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
        // The GLM duo's version (Yasir, 2026-12-01), except the meaning.
        title: "Daftar rekanan asuransi {klinik} hanya tampil sebagai gambar",
        meaning:
          // Yasir's wording (2026-12-01), keeping "Menurut penilaian kami":
          // it is our judgement, not something we observed in this order.
          "Menurut penilaian kami, ChatGPT dan Google membaca teks, sedangkan tulisan yang tertera di dalam gambar biasanya tidak ikut terbaca. Di bagian rekanan website Anda, hanya {f} yang punya keterangan dalam bentuk teks.",
        why: "Pertanyaan soal asuransi dan cicilan sering muncul.",
        slots: { f: f.id },
        names: {},
        jobs: [
          {
            key: "asuransi",
            title: "Tulis nama rekanan asuransi sebagai teks",
            what: "Tulis nama setiap rekanan asuransi sebagai teks biasa, bukan gambar, tepat di bawah logonya.",
            where: "Halaman daftar asuransi atau bagian rekanan website Anda.",
            done_when: "Setiap nama rekanan bisa disalin sebagai teks.",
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
      // The strength still carries a job when ChatGPT cites a page of the
      // site: keeping that page complete is how the strength is kept.
      const page = find({
        source: "ChatGPT",
        measure: "halaman situs dikutip",
      });
      return {
        rule: "chatgpt-sering",
        version: RULES_VERSION,
        weight: 20,
        direction: "kekuatan",
        strength: "PASTI",
        title: "ChatGPT sudah cukup sering menyebut {klinik}",
        meaning:
          "Saat kami bertanya ke ChatGPT tanpa menyebut nama klinik tertentu, ChatGPT menyebut {klinik} di {own}. Ini modal bagus yang perlu dipertahankan.",
        why: "",
        slots: { own: own.id, ...(page ? { page: page.id } : {}) },
        names: { halaman: page?.value ?? "" },
        jobs: page ? [CITED_PAGE_JOB] : [],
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
    /\{([a-z]+)(?:\.(n_halaman|n|of|v|di))?\}/g,
    (whole, key, part) => {
      if (key in nomination.slots)
        return part === "v" || part === "of" || part === "di"
          ? `{${nomination.slots[key]}.${part}}`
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

/** A job as one paragraph, without colons (Yasir, 2026-12-01): "<what>
 * Lokasinya di <where>. Dianggap selesai kalau <done_when>." */
export function jobParagraph(job: {
  what: string;
  where: string;
  done_when: string;
}): string {
  const clause = (t: string) => {
    const x = t.trim().replace(/[.]+$/, "");
    // A name stays as written: "Schema Markup Validator", "ChatGPT".
    const [first, next = ""] = x.split(/\s+/);
    const name = /[A-Z]/.test(first.slice(1)) || /^[A-Z]/.test(next);
    return name ? x : x.charAt(0).toLowerCase() + x.slice(1);
  };
  const rest = `Lokasinya di ${clause(job.where)}. Dianggap selesai kalau ${clause(job.done_when)}.`;
  // A "what" that ends in a list keeps it; the rest follows as a new line.
  return /\n\s*- /.test(job.what)
    ? `${job.what.trim()}\n\n${rest}`
    : `${job.what.trim()} ${rest}`;
}
