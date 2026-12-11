/**
 * PR 5 of the gold recipe port (11 December 2026): the gold recipe's new
 * writing rules must never reach an E5 order. New E5 orders are refused, but
 * an order already running, or a stopped one carried on (`resume.ts`), keeps
 * the texts it started with. This drives the E5 report steps from the first
 * call to the saved report with fixed answers, and checks that every prompt
 * and every saved record is byte for byte what `main` sent before PR 5
 * (51e78c4). The pinned hashes were taken on that commit.
 */
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { openFileD1 } from "../spending/sqlite-d1.test-helper";
import { clinicArea } from "./areas";
import type { ClinicIntake } from "./intake";
import type { ClinicProviders } from "./providers";
import { recipeReportStep } from "./recipe-report";
import {
  E5_GOLD_EXAMPLE,
  E5_SHEET_FRAME,
  E5_WRITING_RULES,
} from "./recipe-texts-e5";
import { putRecord } from "./records";

const sha256 = (text: string) =>
  createHash("sha256").update(text).digest("hex");

/** What every E5 call and record hashed to on `main` before PR 5, and the
 * three source files E5 read there. */
const MAIN_BEFORE_PR5 = {
  calls: "39283ca34436f8fb028672542a3f4a86ab0d68d3c31933e5503df46e80cdd63a",
  records: "bd1685894d3592ca97699b98971c4e2147922015f9ffcfe44b79b6ef73ec54f7",
};
const TEXTS_AT_51E78C4 = {
  rules: "cf8a5b8ab758258c6e9e81be7d43b90615b8888d59eeb19cd06521e13731d779",
  gold: "bb5f913654b59fb6a1740e2d49712459c84c8a8b6e5b27ce39c280fb4496b69a",
  frame: "c19ff8870d2700e2182906f8b6963e23b098ba3efe48bd6d02e27f2396530220",
};

const PACK = {
  markdown:
    "# Paket bukti: Klinik Contoh, wilayah Depok\n\n## Data laporan\n\nKlinik Contoh, Depok.\n\n## Bukti per pertanyaan\n\n### H1 biaya scaling di Depok\n\n**C-H1-1** Klinik Contoh disebut.\n",
  full: {
    "C-H1-1":
      "Klinik Contoh ada di Depok. Harga scaling di Klinik Contoh tertulis di situsnya.",
    "G-H1-1":
      "Klinik Contoh ada di Depok dan melayani scaling.\n\nTelepon\n\nKlinik Contoh buka setiap hari.",
  },
};

/** Fixed answers, one per call kind. The sheet is flagged twice, so both
 * fix rounds run; the rest passes, so every step up to the report runs. */
const ANALYST: Record<string, string> = {
  "r-l1-plan":
    "Cerita utama: Klinik Contoh muncul untuk scaling.\nMINTA: C-H1-1, G-H1-1",
  "r-l1-sheet-1":
    '# Lembar temuan · Klinik Contoh · Depok\n\n## 1. Data laporan\n\n- Klinik Contoh, Depok [C-H1-1].\n\n## 6. Ringkasan AI Google dan gambar tiruannya\n\n- Ringkasan AI Google menulis "Klinik Contoh ada di Depok" [G-H1-1].\n',
  "r-l1-sheet-2":
    "## 8. Temuan\n\n- Temuan satu tentang harga scaling [C-H1-1].\n\n## 12. Lampiran A\n\n- Cara kerja audit.\n",
  "r-l2-fix":
    '{"ganti":[{"lama":"Temuan satu tentang","baru":"Temuan pertama tentang"}],"abaikan":[{"kutipan":"Klinik Contoh, Depok","alasan":"Ada di bukti."}]}',
  "r-l2-fix-2":
    '{"ganti":[{"lama":"Temuan pertama tentang","baru":"Temuan utama tentang"}],"abaikan":[]}',
  "r-l5-edit":
    '{"ganti":[{"lama":"Perbarui halaman layanan.","baru":"Perbarui halaman layanan scaling."}]}',
};
const CHAT: Record<string, string> = {
  "r-l2-check":
    '{"masalah":[{"kutipan":"Temuan satu tentang harga scaling","jenis":2,"alasan":"Belum jelas dasarnya."}]}',
  "r-l2-recheck":
    '{"masalah":[{"kutipan":"Temuan pertama tentang harga scaling","jenis":2,"alasan":"Masih belum jelas."}]}',
  "r-l2-recheck-2": '{"masalah":[]}',
  "r-l3-write-1":
    "# Klinik Contoh disebut ChatGPT saat orang bertanya biaya scaling di Depok\n\nLaporan ini menjawab posisi Klinik Contoh di mata AI.\n\n## Jawaban singkat\n\nRingkasan AI Google adalah kotak jawaban di atas hasil pencarian.\n\n## Posisi klinik Anda\n\nKlinik yang kami periksa adalah Klinik Contoh di Depok.\n\n| Pertanyaan | Disebut di ChatGPT |\n|---|---|\n| biaya scaling di Depok | ya |\n",
  "r-l3-write-2":
    "## Bagaimana meningkatkan posisi klinik Anda di mata AI\n\nPerbarui halaman layanan.\n\n## Lampiran A. Cara kerja audit ini dan batasannya\n\nKami bertanya kepada ChatGPT.\n\n## Lampiran B. Pertanyaan dan jawaban lengkap\n\nPengantar dari penulis.\n",
  "r-l4-check":
    '{"masalah":[{"kutipan":"Perbarui halaman layanan.","jenis":4,"alasan":"Kurang rinci."}]}',
  "r-l6-check": '{"masalah":[]}',
};

const INPUTS = {
  intake: {
    pipeline: "clinic-v1",
    name: "Klinik Contoh",
    website: "https://contoh.test/",
    area: clinicArea("depok")!,
    recipe: "e5",
    answers: {
      services: ["Scaling"],
      decision: { choice: "Memasang iklan", note: "Perlu iklan scaling?" },
    },
  } satisfies ClinicIntake,
  questions: [{ code: "H1", text: "biaya scaling di Depok", named: false }],
  chatgpt: [
    {
      code: "H1",
      repeat: 1,
      result: { markdown: "## Pilihan\nKlinik Contoh di Depok." },
    },
  ],
  google: [
    {
      code: "H1",
      repeat: 1,
      result: {
        items: [
          { type: "ai_overview", markdown: "Klinik Contoh ada di Depok." },
        ],
      },
    },
  ],
  ownPattern: "Klinik Contoh",
  askedOn: "5 Desember 2026",
  hasDecision: true,
};

let cleanup: (() => void) | null = null;
afterEach(() => {
  cleanup?.();
  cleanup = null;
});

/** Runs the E5 report steps to the end and returns every call and record. */
async function runE5(): Promise<{
  calls: string[];
  records: string[];
  end: unknown;
}> {
  const dir = mkdtempSync(join(tmpdir(), "nuave-e5-"));
  const d1 = openFileD1(join(dir, "e5.sqlite"));
  cleanup = () => {
    d1.close();
    rmSync(dir, { recursive: true, force: true });
  };
  let clock = new Date("2026-12-05T03:00:00.000Z");
  const now = () => clock;
  await putRecord(d1.db, {
    orderId: "e5-order",
    kind: "recipe-evidence",
    body: PACK,
    now: clock,
  });
  const calls: string[] = [];
  const providers = {
    analyst: async (call: { purpose: string }) => {
      calls.push(JSON.stringify(call));
      return { text: ANALYST[call.purpose], costUsd: 0, cut: false };
    },
    chat: async (call: { purpose: string }) => {
      calls.push(JSON.stringify(call));
      return { text: CHAT[call.purpose], costUsd: 0, cut: false };
    },
  } as unknown as ClinicProviders;
  let end: unknown = null;
  for (let step = 0; step < 40; step++) {
    clock = new Date(clock.getTime() + 61_000);
    const r = await recipeReportStep(
      { db: d1.db, now, providers },
      "e5-order",
      INPUTS as never,
    );
    if (r.kind !== "progress") {
      end = r;
      break;
    }
  }
  const { results } = await d1.db
    .prepare(
      `SELECT kind, item, body FROM clinic_records WHERE order_id = ?1
       ORDER BY kind, item`,
    )
    .bind("e5-order")
    .all<{ kind: string; item: string; body: string }>();
  return {
    calls,
    records: results.map((r) => `${r.kind}\t${r.item}\t${r.body}`),
    end,
  };
}

describe("E5 orders keep the texts they started with (PR 5)", () => {
  it("keeps E5's own copy of the three texts, as main had them", () => {
    expect({
      rules: sha256(E5_WRITING_RULES),
      gold: sha256(E5_GOLD_EXAMPLE),
      frame: sha256(E5_SHEET_FRAME),
    }).toEqual(TEXTS_AT_51E78C4);
  });

  it("reads only that copy, never the shared recipe-texts.ts", () => {
    const source = readFileSync(
      "src/lib/clinic-report/recipe-report.ts",
      "utf8",
    );
    expect(source).toContain('from "./recipe-texts-e5"');
    expect(source).not.toMatch(/from "\.\/recipe-texts"/);
  });

  it("runs every E5 report step, from the plan to the saved report", async () => {
    const { calls, records, end } = await runE5();
    expect(end).toEqual({ kind: "report_done" });
    expect(
      calls.map((c) => (JSON.parse(c) as { purpose: string }).purpose),
    ).toEqual([
      "r-l1-plan",
      "r-l1-sheet-1",
      "r-l1-sheet-2",
      "r-l2-check",
      "r-l2-check",
      "r-l2-fix",
      "r-l2-recheck",
      "r-l2-recheck",
      "r-l2-fix-2",
      "r-l2-recheck-2",
      "r-l2-recheck-2",
      "r-l3-write-1",
      "r-l3-write-2",
      "r-l4-check",
      "r-l4-check",
      "r-l5-edit",
      "r-l6-check",
      "r-l6-check",
    ]);
    expect(records.some((r) => r.startsWith("report\t"))).toBe(true);
  });

  it("sends every prompt and saves every record byte for byte as main did before PR 5", async () => {
    const { calls, records } = await runE5();
    expect({
      calls: sha256(calls.join("\n")),
      records: sha256(records.join("\n")),
    }).toEqual(MAIN_BEFORE_PR5);
  });
});
