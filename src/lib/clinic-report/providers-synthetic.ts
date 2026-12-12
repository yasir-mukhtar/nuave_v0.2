/**
 * Spec 029 AC-03: labelled fake providers for synthetic mode and tests. No
 * outside call is made and nothing is spent. The site is a small made-up
 * clinic site; the model answers are built from the same plan the real
 * checks use, so every step runs.
 */
import { distinctiveWords, QUESTION_PLAN } from "./questions";
import { jawabanSintetisEmas } from "./emas/sintetis";
import { syntheticFaktaAnswer } from "./fakta-synthetic";
import type { ClinicProviders } from "./providers";

export const SYNTHETIC_LABEL = "[Data sintetis berlabel]";
const OTHER = "Klinik Sintesa Contoh";

function page(url: string, body: string, ld = ""): string {
  return `<!doctype html><html><head><title>${SYNTHETIC_LABEL} ${url}</title>${ld}</head><body>${body}</body></html>`;
}

export function syntheticClinicProviders(options: {
  name: string;
  area: string;
  /** Pages the fake site map returns (default 4). */
  extraPages?: number;
}): ClinicProviders & { calls: string[] } {
  const calls: string[] = [];
  const words = distinctiveWords(options.name);
  const ownPattern = words.map((w) => w).join("\\s*") || "sintetis";
  return {
    calls,
    async siteMap(url) {
      calls.push("siteMap");
      const base = url.replace(/\/$/, "");
      return [
        `${base}/kontak/`,
        `${base}/layanan/`,
        `${base}/blog/tips-gigi/`,
        ...Array.from(
          { length: options.extraPages ?? 1 },
          (_, i) => `${base}/halaman-${i + 1}/`,
        ),
      ];
    },
    async plain(url) {
      calls.push(`plain ${url}`);
      if (url.includes("/kontak"))
        return page(
          url,
          "<p>Senin - Sabtu: 09.00 - 20.00</p><p>Minggu: Tutup</p>",
        );
      if (url.includes("/layanan"))
        return page(url, "<h2>Layanan</h2><p>Behel mulai Rp 5.000.000.</p>");
      return page(
        url,
        `<p>${options.name} di ${options.area}.</p><p>Senin - Sabtu: 09.00 - 21.00</p>`,
        '<script type="application/ld+json">{"@type":"Dentist","name":"Sintetis","openingHours":["Mo-Sa 09:00-21:00"]}</script>',
      );
    },
    async markdown(url) {
      calls.push(`markdown ${url}`);
      return `# ${options.name}\n\n${options.name} di ${options.area}. Scaling Rp 249.000. ${"Teks halaman sintetis. ".repeat(30)}`;
    },
    async rendered(url) {
      calls.push(`rendered ${url}`);
      return page(
        url,
        `<p>${options.name} di ${options.area}.</p><p>Jadwal dokter: drg. Contoh, Senin 10.00</p><p>Jadwal dokter: drg. Sintesa, Rabu 14.00</p><p>Jadwal dokter: drg. Label, Jumat 16.00</p>`,
      );
    },
    async chat(call) {
      calls.push(`chat ${call.purpose}`);
      // Gold recipe port, PR 6b-2: the gold recipe's writer, labelled
      // synthetic, ended as a finished stream ends.
      const emas = jawabanSintetisEmas(call.purpose, {
        name: options.name,
        area: options.area,
        label: SYNTHETIC_LABEL,
      });
      if (emas !== null)
        return {
          text: emas,
          costUsd: 0,
          cut: false,
          meta: {
            model: "sintetis",
            inputTokens: null,
            outputTokens: null,
            stop: "stop",
          },
        };
      // Spec 032 PR E5b: the fakta writer (L3), labelled synthetic.
      const fakta = syntheticFaktaAnswer(
        call.purpose,
        typeof call.user === "string" ? call.user : "",
        SYNTHETIC_LABEL,
      );
      if (fakta !== null) return { text: fakta, costUsd: 0, cut: false };
      if (call.purpose === "questions") {
        const pertanyaan = QUESTION_PLAN.map((q) => ({
          kode: q.code,
          teks: q.named
            ? `${options.name} ${options.area} ${q.code.toLowerCase()} ${q.purpose.split(" ").slice(1, 4).join(" ")}`
            : `${q.code.toLowerCase()} ${q.purpose.split(" ").slice(0, 5).join(" ")} di ${options.area}`,
        }));
        return { text: JSON.stringify({ pertanyaan }), costUsd: 0 };
      }
      if (call.purpose === "check")
        return { text: JSON.stringify({ temuan: [] }), costUsd: 0 };
      // Spec 032 R-03: every harvested phrase is this clinic.
      if (call.purpose === "name-forms") {
        const lines =
          typeof call.user === "string"
            ? call.user.split("\n").filter((l) => /^\d+\t/.test(l))
            : [];
        return {
          text: JSON.stringify({
            bentuk: lines.map((l) => ({
              no: Number(l.split("\t")[0]),
              golongan: "klinik_ini",
            })),
          }),
          costUsd: 0,
        };
      }
      if (call.purpose.startsWith("r-l") && call.purpose.includes("check"))
        return { text: JSON.stringify({ masalah: [] }), costUsd: 0 };
      if (call.purpose === "r-l3-write-1")
        return {
          text: `# ${SYNTHETIC_LABEL}: ${options.name} di ${options.area}\n\n## Jawaban singkat\n\nRingkasan AI Google adalah kotak jawaban di atas hasil pencarian.\n\n${options.name} disebut di 1 dari 5 jawaban.\n\n## Posisi klinik Anda\n\n### Klinik yang kami periksa\n\n${options.name} di ${options.area}.\n\n| Pertanyaan | ChatGPT |\n|---|---|\n| H1 | 1 dari 5 |`,
          costUsd: 0,
        };
      if (call.purpose === "r-l3-write-2")
        return {
          text: `## Bagaimana meningkatkan posisi klinik Anda di mata AI\n\nLaporan ini tidak menjanjikan hasil yang pasti.\n\n## Lampiran A. Cara kerja audit ini dan batasannya\n\nLaporan ini tidak menjanjikan hasil yang pasti.\n\n## Lampiran B. Pertanyaan dan jawaban lengkap\n\nPengantar.`,
          costUsd: 0,
        };
      if (call.purpose === "recipe-parse")
        return {
          text: JSON.stringify({
            klinik: [
              {
                nama: options.name,
                urutan: 1,
                peran: "dalam_daftar",
                kutipan: options.name,
              },
            ],
          }),
          costUsd: 0,
        };
      if (call.purpose === "write" || call.purpose === "rewrite") {
        const text = typeof call.user === "string" ? call.user : "";
        const source =
          text.split(
            /Teks sumber \(tulis ulang ini\):\n|Teks bagian sekarang:\n/,
          )[1] ?? "";
        return {
          text: source.split(
            /\n\n(?:Klaim yang menjadi dasarnya|Perbaiki hanya)/,
          )[0],
          costUsd: 0,
        };
      }
      return {
        text: JSON.stringify({
          logo: [
            {
              urutan: 1,
              nama: SYNTHETIC_LABEL,
              jenis: "lainnya",
              yakin: false,
            },
          ],
        }),
        costUsd: 0,
      };
    },
    async analyst(call) {
      calls.push(`analyst ${call.purpose}`);
      // Gold recipe port, PR 6b-2: the gold recipe's investigator and
      // editor, labelled synthetic, ended as a finished answer ends.
      const emas = jawabanSintetisEmas(call.purpose, {
        name: options.name,
        area: options.area,
        label: SYNTHETIC_LABEL,
      });
      if (emas !== null)
        return {
          text: emas,
          costUsd: 0,
          cut: false,
          meta: {
            model: "sintetis",
            inputTokens: null,
            outputTokens: null,
            stop: "end_turn",
          },
        };
      // Spec 032 PR E5b: the fakta investigator (L1) and reader (L5).
      const fakta = syntheticFaktaAnswer(
        call.purpose,
        call.user,
        SYNTHETIC_LABEL,
      );
      if (fakta !== null) return { text: fakta, costUsd: 0, cut: false };
      const plan = syntheticPlan(options.name);
      const answer = (body: unknown) => ({
        text: JSON.stringify(body),
        costUsd: 0,
        cut: false,
      });
      if (call.purpose === "plan-claims") {
        const { title, claims, dont_conclude, limits } = plan;
        return answer({ title, claims, dont_conclude, limits });
      }
      if (call.purpose === "plan-texts") {
        const { sections, findings, jobs, attachments } = plan;
        return answer({ sections, findings, jobs, attachments });
      }
      if (call.purpose === "plan-revise" || call.purpose === "decide")
        return answer({ sections: [], decisions: [] });
      if (call.purpose === "analyst" || call.purpose === "reask")
        return answer(syntheticAnalystAnswer(call.user));
      // Spec 031: the recipe's investigator and editor, labelled synthetic.
      if (call.purpose === "r-l1-plan")
        return {
          text: `Rencana sintetis.\nMINTA: C-H1-1`,
          costUsd: 0,
          cut: false,
        };
      if (call.purpose === "r-l1-sheet-1")
        return {
          text: `# Lembar temuan sintetis\n\n## 3. Ringkasan AI Google dan gambar tiruannya\n\nBukti untuk gambar tiruan: G-H1-1.\n\n${SYNTHETIC_LABEL}: ${options.name} disebut di 1 dari 5 jawaban [C-H1-1].`,
          costUsd: 0,
          cut: false,
        };
      if (call.purpose === "r-l1-sheet-2")
        return {
          text: `## 8. Temuan\n\n${SYNTHETIC_LABEL}.`,
          costUsd: 0,
          cut: false,
        };
      if (call.purpose.startsWith("r-l2-fix") || call.purpose === "r-l5-edit")
        return answer({ ganti: [] });
      return answer({
        brands: [
          { brand: options.name, pattern: ownPattern, own: true },
          { brand: OTHER, pattern: "sintesa\\s*contoh", own: false },
        ],
      });
    },
    async searchVolume(keywords) {
      calls.push("searchVolume");
      return {
        rows: keywords.map((keyword) => ({ keyword, volume: 0 })),
        costUsd: 0,
      };
    },
    async businessInfo(keyword) {
      calls.push(`businessInfo ${keyword}`);
      return { result: null, costUsd: 0 };
    },
  };
}

/** A labelled plan with no numbers, so the number guard passes. */
export function syntheticPlan(name: string) {
  const section = (what: string) => ({
    text: `${SYNTHETIC_LABEL} Bagian ${what} untuk ${name}.\n\nParagraf kedua bagian ${what}.`,
    supported_by: ["K01"],
    limited_by: [],
  });
  return {
    title: `${SYNTHETIC_LABEL} Laporan sintetis untuk ${name}`,
    claims: ["K01", "K02", "K03", "K04", "K05"].map((id) => ({
      id,
      source: "Nuave",
      text: `${SYNTHETIC_LABEL} Klaim ${id}.`,
      strength: "PASTI",
    })),
    dont_conclude: [],
    limits: [
      "Data diambil pada satu hari.",
      "Data sintetis berlabel.",
      "Hanya data terbuka.",
    ],
    sections: {
      ringkasan: section("ringkasan"),
      klinik: section("klinik"),
      contoh: { ...section("contoh"), heading: "Satu pertanyaan contoh" },
      chatgpt: {
        ...section("ChatGPT"),
        heading: "Pertanyaan tanpa nama di ChatGPT",
      },
      google: {
        ...section("Google"),
        heading: "Pertanyaan tanpa nama di ringkasan AI Google",
      },
      pencarian: {
        ...section("pencarian"),
        heading: "Pencarian nama klinik di Google",
      },
      pesaing: {
        ...section("pesaing"),
        heading: "Klinik yang paling sering disebut",
      },
      bernama: {
        ...section("bernama"),
        heading: "Pertanyaan yang menyebut nama klinik",
      },
      hal_kecil: section("hal kecil"),
      jangan_dulu: section("jangan dulu"),
    },
    findings: [
      { ...section("temuan"), heading: "Temuan sintetis tentang situs" },
    ],
    jobs: ["Pekerjaan pertama", "Pekerjaan kedua", "Pekerjaan ketiga"].map(
      (title) => ({
        title,
        text: `${SYNTHETIC_LABEL} ${title}.`,
        supported_by: ["K01"],
      }),
    ),
    attachments: [
      { title: "Teks untuk situs", text: `${SYNTHETIC_LABEL} [isi teks].` },
    ],
  };
}

/** Spec 030: a labelled analyst answer built from the pack it is given:
 * the first nominations adopted, padded with findings of its own on the
 * first fact, one job each. No digit outside a slot. */
export function syntheticAnalystAnswer(user: string) {
  const json = user.slice(user.indexOf("{"));
  let pack: {
    facts?: Array<{ id: string }>;
    nominations?: Array<{ id: string; evidence: string[] }>;
  } = {};
  try {
    pack = JSON.parse(json);
  } catch {
    pack = {};
  }
  const first = pack.facts?.[0]?.id ?? "F01";
  const picked: Array<{ id: string; evidence: string[] }> = (
    pack.nominations ?? []
  ).slice(0, 3);
  const own = ["T1", "T2", "T3"];
  while (picked.length < 3)
    picked.push({ id: own[picked.length], evidence: [first] });
  const findings = picked.map((n, i) => ({
    id: n.id,
    title: `${SYNTHETIC_LABEL} Temuan ${["pertama", "kedua", "ketiga"][i]}`,
    rank: i + 1,
    strength: "PENILAIAN",
    evidence: n.evidence.length ? n.evidence : [first],
    meaning: `Menurut penilaian kami, ${SYNTHETIC_LABEL} temuan ini penting.`,
    limits: [],
    contrary: [],
  }));
  return {
    findings,
    priority: {
      finding: findings[0].id,
      why: `${SYNTHETIC_LABEL} Alasan prioritas.`,
      evidence: findings[0].evidence,
    },
    jobs: findings.map((f, i) => ({
      title: `${SYNTHETIC_LABEL} Pekerjaan ${["pertama", "kedua", "ketiga"][i]}`,
      what: `${SYNTHETIC_LABEL} Kerjakan hal ini.`,
      where: "Website Anda.",
      done_when: "Hal ini sudah tampil.",
      findings: [f.id],
      evidence: f.evidence,
    })),
    not_now: [],
    attachments: [],
  };
}
