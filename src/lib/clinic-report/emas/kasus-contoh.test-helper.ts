/**
 * Test-only: the small made-up order of the local runner's own spec
 * (`eksporKecil` and `JAWAB` in `scripts/clinic-replay/resep-emas.spec.ts`
 * at 31c9d99), "Klinik Contoh", as the records `kasusDariBaris` reads, with
 * the spec's answers for every call. No real clinic. The spec's tests of
 * the sheet, the draft, the editing, the assembly and READY run on it
 * here, in `src`, so CI runs them (review 107 N17, review 111 K3).
 */
import type { BarisKasus, JenisKasus, KasusEmas } from "./kasus";
import { kasusDariBaris } from "./kasus";
import type { ClinicIntake } from "../intake";

export const ORDER_CONTOH = "0123456789abcdef0123456789abcdef";
const AT = "2026-12-01T02:00:00.000Z";

export const INTAKE_CONTOH: ClinicIntake = {
  pipeline: "clinic-v1",
  name: "Klinik Contoh",
  website: "https://klinikcontoh.test/",
  area: { key: "depok", name: "Depok", googleLocationCode: 1 },
  recipe: "fakta",
  answers: { services: ["Behel"] },
};

/** How the made-up order differs from the plain one: the rounds per
 * question (default 2), an AI Overview for a Google row ("T1-1"), and per
 * stored ask a failed fetch (`gagal`), its own time (`at`), or the row
 * left out (`buang`). */
export type OpsiContoh = {
  putaran?: number;
  ringkasan?: (item: string) => string | undefined;
  ubah?: (
    kind: "ask-chatgpt" | "ask-google",
    item: string,
  ) => { gagal?: boolean; at?: string; buang?: boolean } | undefined;
};

/** The records of the made-up order, per kind. */
export function barisContoh(
  opsi: OpsiContoh = {},
): Partial<Record<JenisKasus, BarisKasus[]>> {
  const row = (body: unknown, item = "", at = AT): BarisKasus => ({
    item,
    body: JSON.stringify(body),
    created_at: at,
  });
  const questions = [
    { code: "T1", text: "klinik gigi bagus di Depok", named: false },
    { code: "N1", text: "jam buka Klinik Contoh Depok", named: true },
  ];
  const answers: Array<{ item: string; body: unknown }> = [];
  for (const q of questions)
    for (let r = 1; r <= (opsi.putaran ?? 2); r++)
      answers.push({
        item: `${q.code}-${r}`,
        body: {
          result: {
            markdown:
              q.code === "N1" || r === 1
                ? "Klinik Contoh buka sampai 21.00. Senyum Dental juga bagus."
                : "Senyum Dental punya rating 4,9. [sumber](https://senyumdental.test/depok)",
            items: [],
            sources: [],
          },
        },
      });
  const asks = (
    kind: "ask-chatgpt" | "ask-google",
    rows: Array<{ item: string; body: unknown }>,
  ) =>
    rows.flatMap((r) => {
      const u = opsi.ubah?.(kind, r.item);
      if (u?.buang) return [];
      return [row(u?.gagal ? { result: null } : r.body, r.item, u?.at ?? AT)];
    });
  return {
    questions: [row({ questions })],
    "ask-chatgpt": asks("ask-chatgpt", answers),
    "ask-google": asks(
      "ask-google",
      answers.map((a) => {
        const ai = opsi.ringkasan?.(a.item);
        return {
          item: a.item,
          body: {
            result: {
              items: ai ? [{ type: "ai_overview", markdown: ai }] : [],
            },
          },
        };
      }),
    ),
    brands: [
      row({
        own: "klinik\\s*contoh",
        brands: [
          { brand: "Klinik Contoh", pattern: "klinik\\s*contoh" },
          { brand: "Senyum Dental", pattern: "senyum\\s*dental" },
        ],
      }),
    ],
    profiles: [row([{ name: "Klinik Contoh", own: true, profile: null }])],
    "recipe-pages": [row({ urls: ["https://klinikcontoh.test/behel"] })],
    "recipe-page": [
      row(
        {
          url: "https://klinikcontoh.test/behel",
          markdown:
            "# Behel\n\nKami memasang behel metal dan keramik untuk remaja dan dewasa di Depok.",
        },
        "https://klinikcontoh.test/behel",
      ),
    ],
    "site-map": [row({ pages: ["https://klinikcontoh.test/behel"] })],
  };
}

/** The made-up order as a case. */
export function kasusContoh(opsi: OpsiContoh = {}): KasusEmas {
  const rows = barisContoh(opsi);
  return kasusDariBaris({
    orderId: ORDER_CONTOH,
    intake: INTAKE_CONTOH,
    startedAt: AT,
    baris: (jenis) => rows[jenis] ?? [],
  });
}

export const HAL = [
  "Lengkapi halaman behel dengan harga",
  "Minta ulasan pasien behel di profil Google",
  "Tulis jam buka yang sama di situs dan profil",
];
export const PELEMAH =
  "Yang melemahkan Hal 1: Senyum Dental juga tidak menulis harga di halamannya, tetapi tetap disebut.";
export const ISI_HAL =
  "Isi pekerjaan ini ditulis panjang supaya pemeriksa kode melihat bahwa bagian ini tidak kosong: siapa yang mengerjakan, mengapa urutannya di situ, apa yang dikerjakan, dan cara memeriksanya sesudah selesai dikerjakan oleh tim.";

/** The spec's answer for every call (the correction is called only when
 * the sheet holds a flagged count). */
export const JAWAB: Record<string, string> = {
  rencana:
    "**Terlihat di data.** Klinik disebut di sebagian jawaban.\n**Kerangka temuan.** Temuan 1. Contoh. Temuan 2. Contoh lain.\nMINTA: C-T1-1",
  "temuan-1":
    '## 8. Temuan\n\n### Temuan 1. Halaman behel tidak menulis harga\n\n**Yang kami lihat.**\n\n- Halaman behel memuat jenis behel [H-1].\n\n**Penilaian kami.** Dugaan kami, harga membantu.\n\n### Temuan 2. Senyum Dental disebut lebih sering\n\n**Yang kami lihat.**\n\n- Senyum Dental disebut di 2 dari 2 jawaban ChatGPT untuk "klinik gigi bagus di Depok" [hitungan].',
  pembanding:
    '## 4. Klinik yang kami periksa\n\n- Halaman behel menulis "Kami memasang behel metal dan keramik untuk remaja dan dewasa di Depok." [H-1]\n- Badan usaha tidak tercantum di halaman yang kami baca.\n\n## 7. Siapa yang disebut\n\nSenyum Dental disebut di 2 dari 2 jawaban ChatGPT untuk "klinik gigi bagus di Depok" [hitungan].\n\n**Pembanding yang halamannya kami baca.** Tidak ada halaman pesaing di paket bukti.',
  saran: `## 9. Tiga hal yang perlu dikerjakan\n\n${HAL.map((t, i) => `### Hal ${i + 1}. ${t}\n\n**Mengapa ${["pertama", "kedua", "ketiga"][i]}.** Lihat Temuan ${i === 0 ? 1 : 2}.${i === 0 ? ` ${PELEMAH}` : ""}\n\n**Yang dikerjakan:**\n- Kerjakan.\n\n**Cara memeriksa:**\n- Periksa.`).join("\n\n")}`,
  tutup:
    "## 10. Cek ulang\n\nAjukan lagi pertanyaannya.\n\n## 11. Hal-hal yang belum menjadi prioritas\n\n- Iklan.",
  cerita: `Judul laporan: ChatGPT menyebut Klinik Contoh di sebagian jawaban untuk pencarian klinik gigi di Depok.\n\n## 2. Cerita utama\n\nChatGPT menyebut Klinik Contoh di 1 dari 2 jawaban untuk "klinik gigi bagus di Depok" [hitungan]. Penilaian kami, halaman behel belum lengkap.\n\n**Tiga hal yang perlu dikerjakan, sesuai prioritasnya:**\n\n${HAL.map((t, i) => `${i + 1}. ${t}. Alasannya ada di bagian 9.`).join("\n")}`,
  "naskah-1": `# AI Visibility Report · Klinik Contoh · Depok\n\n## 1. Jawaban singkat\n\nChatGPT menyebut Klinik Contoh di 1 dari 2 jawaban untuk "klinik gigi bagus di Depok".\n\n**Pertama, ${HAL[0].toLowerCase()}.**\n\n**Kedua, ${HAL[1].toLowerCase()}.**\n\n**Ketiga, ${HAL[2].toLowerCase()}.**\n\n## 2. Posisi klinik Anda\n\n[[tabel:pertanyaan]]`,
  "naskah-2":
    "## 3. Mengapa hasilnya seperti ini\n\n### Temuan 1. Halaman behel tidak menulis harga\n\nHalaman behel memuat jenis behel.",
  "naskah-3":
    "### Temuan 2. Senyum Dental disebut lebih sering\n\nSenyum Dental disebut lebih sering.",
  "naskah-4":
    "## 4. Siapa yang disebut\n\n[[tabel:merek]]\n\n[[tabel:situs]]\n\n[[tabel:profil]]\n\n## 5. Apa kata AI tentang klinik Anda\n\nChatGPT menulis jam buka klinik.",
  "naskah-5": `## 6. Bagaimana meningkatkan posisi klinik Anda di mata AI\n\nLengkapi halaman behel.\n\n${HAL.map((t, i) => `### Hal ${i + 1}. ${t}\n\n${ISI_HAL}`).join("\n\n")}\n\n## 7. Hal-hal yang belum menjadi prioritas\n\nIklan belum menjadi prioritas.`,
  "sunting-1": '{"ganti":[]}',
  "sunting-2":
    '{"ganti":[{"lama":"Lengkapi  halaman behel.","baru":"Lengkapi halaman behel dengan harga."}]}',
  "koreksi-lembar": '{"ganti":[]}',
};

/** The writer's five answers joined, with some of them changed: the text
 * the assembly takes when no editor pair applies. */
export const naskah = (ubah: Record<string, string> = {}) =>
  ["naskah-1", "naskah-2", "naskah-3", "naskah-4", "naskah-5"]
    .map((l) => ubah[l] ?? JAWAB[l])
    .join("\n\n");

/** Each step's answer, from `JAWAB` unless `ubah` gives another. */
export const jawab =
  (ubah: Record<string, string> = {}) =>
  (langkah: string): string => {
    const t = ubah[langkah] ?? JAWAB[langkah];
    if (t === undefined) throw new Error(`tidak ada jawaban untuk ${langkah}`);
    return t;
  };
