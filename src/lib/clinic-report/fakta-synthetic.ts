/**
 * Spec 032 PR E5b: what the synthetic clients answer for a `fakta` order's
 * model steps (`fakta-models.ts` purposes `f-l1-…`, `f-l3-…`, `f-l5-…`), so
 * a synthetic fakta order runs the same report half as a live one, to the
 * review queue, with no model and no cost. The answers are built from the
 * prompts (the fact dictionary, the claim sheet), labelled synthetic, and
 * hold no number of their own: every count is a reference code fills in.
 */

/** The fact dictionary in an L1 prompt ("=== KAMUS FAKTA ===" then one
 * line of JSON). */
function dictionaryKeys(user: string): Array<[string, [number, number]]> {
  const line = user.split("\n=== KAMUS FAKTA ===\n")[1]?.split("\n")[0];
  try {
    const facts = (
      JSON.parse(line ?? "") as { facts?: Record<string, [number, number]> }
    ).facts;
    return Object.entries(facts ?? {});
  } catch {
    return [];
  }
}

/** The count a synthetic finding cites: the clinic's own share of answers
 * to questions without its name, or any count with a denominator. */
function aCount(user: string): string | null {
  const keys = dictionaryKeys(user);
  const preferred = keys.find(([k]) => k === "chatgpt.tanpa_nama.sendiri");
  const any = keys.find(
    ([k, [, y]]) => y > 0 && /^(?:chatgpt|google)\.[^.]+\.sendiri$/.test(k),
  );
  return (preferred ?? any)?.[0] ?? null;
}

function startAt(user: string, what: "temuan" | "saran"): number {
  const m = new RegExp(`Nomor ${what} mulai (\\d+)`, "i").exec(user);
  return m ? Number(m[1]) : 1;
}

/** The investigator: a plan of four parts, one finding and one suggestion
 * in the first part, empty others, a synthesis with no priority (the
 * suggestion goes to "Hal yang perlu Anda periksa", written by code). */
function penyelidik(langkah: string, user: string, label: string): unknown {
  if (langkah === "rencana")
    return {
      keputusan_pemilik: label,
      pertanyaan: [`${label} Mengapa klinik jarang disebut?`],
      dugaan_awal: `${label} Dugaan awal sintetis.`,
      bukti_pembantah: [],
      bagian: [1, 2, 3, 4].map((n) => ({
        fokus: `${label} Bagian ${n}`,
        bukti: [],
      })),
    };
  if (/^bagian-1[ab]?$/.test(langkah)) {
    const key = aCount(user);
    const temuan = startAt(user, "temuan");
    if (!key) return { temuan: [], saran: [] };
    return {
      temuan: [
        {
          nomor: temuan,
          judul: "Klinik dalam jawaban ChatGPT",
          lihat: [
            {
              teks: `ChatGPT menyebut klinik di {{${key}}} jawaban untuk pertanyaan tanpa nama klinik.`,
              jenis: "hitungan",
            },
          ],
          penilaian: [],
          arti: [],
        },
      ],
      saran: [
        {
          nomor: startAt(user, "saran"),
          sasaran: "Halaman layanan",
          sasaran_bukti: ["situs"],
          keadaan_sekarang: {
            teks: "Situs klinik belum menulis promo scaling sebagai teks.",
            jenis: "ketiadaan",
            cari: [{ frasa: "promo scaling", lingkup: "situs" }],
          },
          perubahan: "Tulis promo scaling yang berlaku sebagai teks.",
          jenis_perubahan: "tambah",
          temuan: [temuan],
        },
      ],
    };
  }
  if (langkah.startsWith("bagian-")) return { temuan: [], saran: [] };
  if (langkah === "sintesis")
    return {
      cerita: [],
      jawaban_keputusan: [],
      prioritas: [],
      belum_prioritas: [],
    };
  return { kalimat: {}, saran: {} };
}

/** The writer: the required sections, and each claim of the sheet's
 * findings copied with its number. */
function naskah(user: string, label: string): string {
  const clinic = /^Klinik: (.*)\.$/m.exec(user)?.[1] ?? "Klinik";
  const sheet = user.split("=== LEMBAR KLAIM ===")[1] ?? "";
  const findings: string[] = [];
  for (const line of sheet.split("\n")) {
    const head = /^## (Temuan \d+\..*)$/.exec(line);
    if (head) findings.push(`### ${head[1].trim()}`, "");
    const claim = /^\[(T[\d.]+)\] \([^)]*\) (.*)$/.exec(line);
    if (claim) findings.push(`${claim[2].trim()} [[klaim:${claim[1]}]]`, "");
  }
  const [name, area] = clinic.split(/, (?=[^,]*$)/);
  return [
    `# AI Visibility Report · ${name} · ${area ?? ""}`.trim(),
    "",
    `## ${label} Laporan contoh dari jawaban model sintetis`,
    "",
    "## 1. Jawaban singkat",
    "",
    `${label} Laporan ini disusun dari jawaban model sintetis, bukan dari model sungguhan.`,
    "",
    "## 2. Posisi klinik Anda",
    "",
    "### Klinik yang kami periksa",
    "",
    `Klinik yang kami periksa adalah ${name}.`,
    "",
    "### Hasil pertanyaan demi pertanyaan",
    "",
    "[[tabel:pertanyaan]]",
    "",
    "## 3. Mengapa hasilnya seperti ini",
    "",
    ...findings,
    "## 4. Siapa yang disebut, dan apa bedanya dengan klinik Anda",
    "",
    "[[tabel:merek]]",
    "",
    "[[tabel:situs]]",
    "",
    "## 6. Bagaimana meningkatkan posisi klinik Anda di mata AI",
    "",
    'Belum ada saran utama. Baca bagian "Hal yang perlu Anda periksa".',
    "",
    "## 7. Hal-hal yang belum menjadi prioritas",
    "",
    "Tidak ada.",
    "",
  ].join("\n");
}

/** The synthetic answer for a fakta purpose, or null for any other. */
export function syntheticFaktaAnswer(
  purpose: string,
  user: string,
  label: string,
): string | null {
  const m = /^f-(l1|l3|l5)-(.+)$/.exec(purpose);
  if (!m) return null;
  if (m[1] === "l1") return JSON.stringify(penyelidik(m[2], user, label));
  if (m[1] === "l3") return naskah(user, label);
  return JSON.stringify({ saran: [], pasangan: [] });
}
