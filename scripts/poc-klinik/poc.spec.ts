import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { build } from "esbuild";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cekFakta, type KasusCek } from "../../src/lib/clinic-report/cek-fakta";
import { buildLaporanDasar, renderTabelProfil } from "./assemble";
import { createBlindPackage, normalizeForBlindRead } from "./blind";
import {
  buildCaseArtifacts,
  MAX_CASE_PACK_BYTES,
  type CasePack,
  type EvidenceStore,
} from "./case-pack";
import {
  computeGlmActualUsd,
  PreSendError,
  UncertainCallError,
  type ModelClient,
} from "./models";
import {
  convertPageJsonToNdjson,
  CutRecordError,
  sanitizeOrderJsonText,
} from "./prepare";
import {
  createMemoryR2Client,
  createR2Client,
  LEDGER_KEY,
  readLedgerStrict,
  updateLedgerEntry,
} from "./r2";
import { cleanGoldExample } from "./prompts";
import { runPocOrder } from "./runner";

const CRED_KEYS = [
  "NUAVE_ANTHROPIC_API_KEY",
  "NUAVE_ANTHROPIC_WORKSPACE_ID",
  "CHEAPERINFERENCE_API_KEY",
  "NUAVE_POC_R2_ACCOUNT_ID",
  "NUAVE_POC_R2_BUCKET",
  "NUAVE_POC_R2_ACCESS_KEY_ID",
  "NUAVE_POC_R2_SECRET_ACCESS_KEY",
  "OPENAI_API_KEY",
];

const savedEnv: Record<string, string | undefined> = {};
const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function wrapResults(results: unknown[]): string {
  return JSON.stringify([{ results, success: true }]);
}

function writeMinimalExport(
  dir: string,
  opts: {
    orderId: string;
    pageCount: number;
    pageHtmlChars: number;
    withCutRow?: boolean;
    withPiiEmail?: boolean;
  },
): void {
  const intake = {
    pipeline: "clinic-v1",
    name: "Klinik Gigi Sintetis",
    website: "https://sintetisdental.example",
    area: { key: "depok", name: "Depok" },
    recipe: "emas",
    answers: {
      services: ["Behel", "Scaling"],
      decision: {
        choice: "Memperbarui halaman layanan di situs",
        note: "Fokus halaman behel dulu.",
      },
    },
  };
  const orderRow: Record<string, unknown> = {
    id: opts.orderId,
    business_name: "Klinik Gigi Sintetis",
    website: "https://sintetisdental.example",
    started_at: "2026-12-10T01:00:00.000Z",
    intake_json: JSON.stringify(intake),
    ...(opts.withPiiEmail
      ? {
          email: "rahasia-pemesan@example.test",
          link_hash: "secret-hash-123",
          paid_transaction_id: "tx-secret-999",
        }
      : {}),
  };
  writeFileSync(join(dir, "order.json"), wrapResults([orderRow]), "utf8");

  const questions = [
    { code: "T1", text: "klinik gigi bagus di Depok", named: false },
    { code: "H1", text: "harga pasang behel di Depok", named: false },
    { code: "N1", text: "Klinik Gigi Sintetis bagus tidak?", named: true },
  ];
  writeFileSync(
    join(dir, "questions.json"),
    wrapResults([
      {
        item: "",
        body: JSON.stringify({ questions }),
        created_at: "2026-12-10T01:01:00.000Z",
      },
    ]),
    "utf8",
  );

  const cgRows = [
    {
      item: "T1-1",
      created_at: "2026-12-10T01:02:00.000Z",
      body: JSON.stringify({
        result: {
          markdown:
            "Pesaing Alpha Dental sering direkomendasikan di Depok. Rating 4,9 dari 500 ulasan.",
          sources: [{ url: "https://alphadental.example/depok" }],
        },
      }),
    },
    {
      item: "H1-1",
      created_at: "2026-12-10T01:02:10.000Z",
      body: JSON.stringify({
        result: {
          markdown:
            "Harga pasang behel di Depok mulai Rp3.000.000 di Pesaing Alpha Dental.",
          sources: [{ url: "https://alphadental.example/harga-behel" }],
        },
      }),
    },
    {
      item: "N1-1",
      created_at: "2026-12-10T01:02:20.000Z",
      body: JSON.stringify({
        result: {
          markdown:
            "Klinik Gigi Sintetis dikenal untuk perawatan behel dan scaling di Depok.",
          sources: [{ url: "https://sintetisdental.example/behel" }],
        },
      }),
    },
  ];
  writeFileSync(join(dir, "ask-chatgpt.json"), wrapResults(cgRows), "utf8");

  const ggRows = [
    {
      item: "T1-1",
      created_at: "2026-12-10T01:03:00.000Z",
      body: JSON.stringify({ result: { items: [] } }),
    },
    {
      item: "H1-1",
      created_at: "2026-12-10T01:03:10.000Z",
      body: JSON.stringify({
        result: {
          items: [
            {
              type: "ai_overview",
              markdown: "Harga pasang behel di Depok berkisar Rp3.000.000.",
            },
          ],
        },
      }),
    },
    {
      item: "N1-1",
      created_at: "2026-12-10T01:03:20.000Z",
      body: JSON.stringify({
        result: {
          items: [
            {
              type: "ai_overview",
              markdown:
                "Klinik Gigi Sintetis menyediakan layanan behel di Depok.",
            },
          ],
        },
      }),
    },
  ];
  writeFileSync(join(dir, "ask-google.json"), wrapResults(ggRows), "utf8");

  writeFileSync(
    join(dir, "brands.json"),
    wrapResults([
      {
        item: "",
        created_at: "2026-12-10T01:04:00.000Z",
        body: JSON.stringify({
          own: "klinik\\s*gigi\\s*sintetis",
          brands: [
            { brand: "Klinik Gigi Sintetis", pattern: "klinik\\s*gigi\\s*sintetis" },
            { brand: "Alpha Dental", pattern: "alpha\\s*dental" },
          ],
        }),
      },
    ]),
    "utf8",
  );

  writeFileSync(
    join(dir, "profiles.json"),
    wrapResults([
      {
        item: "",
        created_at: "2026-12-10T01:04:10.000Z",
        body: JSON.stringify([
          {
            name: "Klinik Gigi Sintetis",
            own: true,
            profile: {
              title: "Klinik Gigi Sintetis Depok",
              rating: { value: 4.8, votes_count: 120 },
              address: "Jl. Margonda Raya No. 1, Depok",
            },
          },
        ]),
      },
    ]),
    "utf8",
  );

  writeFileSync(
    join(dir, "recipe-pages.json"),
    wrapResults([
      {
        item: "",
        created_at: "2026-12-10T01:04:20.000Z",
        body: JSON.stringify({
          urls: ["https://sintetisdental.example/behel"],
        }),
      },
    ]),
    "utf8",
  );
  writeFileSync(
    join(dir, "recipe-page.json"),
    wrapResults([
      {
        item: "https://sintetisdental.example/behel",
        created_at: "2026-12-10T01:04:30.000Z",
        body: JSON.stringify({
          markdown: "Layanan behel di Klinik Gigi Sintetis Depok. Konsultasi tiap hari.",
        }),
      },
    ]),
    "utf8",
  );
  writeFileSync(
    join(dir, "site-map.json"),
    wrapResults([
      {
        item: "",
        created_at: "2026-12-10T01:04:40.000Z",
        body: JSON.stringify({
          pages: ["https://sintetisdental.example/", "https://sintetisdental.example/behel"],
        }),
      },
    ]),
    "utf8",
  );

  const filler = "<div>" + "a".repeat(Math.max(10, opts.pageHtmlChars - 80)) + "</div>";
  const pageRows = Array.from({ length: opts.pageCount }, (_, i) => ({
    item: String(i).padStart(3, "0"),
    created_at: "2026-12-10T01:00:30.000Z",
    body:
      opts.withCutRow && i === 0
        ? JSON.stringify({ cut: true, start: '{"url":"https://cut.example"' })
        : JSON.stringify({
            url: `https://sintetisdental.example/halaman-${i}`,
            plain: `<html><body><img alt="Promo behel ${i}" />${filler}</body></html>`,
            rendered: `Halaman ${i} Klinik Gigi Sintetis Depok layanan behel dan scaling.`,
          }),
  }));
  writeFileSync(join(dir, "page.json"), wrapResults(pageRows), "utf8");
}

function seedR2WithCase(
  orderId: string,
  caseDir: string,
  limitUsd = 3.0,
) {
  const initial: Record<string, string> = {
    [LEDGER_KEY]: JSON.stringify({ limitUsd, entries: [] }),
    [`cases/${orderId}/case-pack.json`]: readFileSync(
      join(caseDir, "case-pack.json"),
      "utf8",
    ),
    [`cases/${orderId}/evidence-store.json`]: readFileSync(
      join(caseDir, "evidence-store.json"),
      "utf8",
    ),
    [`cases/${orderId}/cek-kasus.json`]: readFileSync(
      join(caseDir, "cek-kasus.json"),
      "utf8",
    ),
  };
  return createMemoryR2Client(initial);
}

beforeEach(() => {
  for (const k of CRED_KEYS) {
    savedEnv[k] = process.env[k];
    delete process.env[k];
  }
  vi.stubGlobal("fetch", () => {
    throw new Error("Jaringan diblokir pada poc.spec.ts (tes wajib offline USD 0).");
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  for (const k of CRED_KEYS) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }
  while (tempDirs.length) {
    const d = tempDirs.pop()!;
    rmSync(d, { recursive: true, force: true });
  }
});

describe("Uji kegagalan 1: memori 48 MB, data terpotong, PII, dan kontrak cekFakta", () => {
  it("memproses 64 halaman x 400 KB HTML dalam heap 48 MB, case-pack <= 100 KB, dan cekFakta lulus", async () => {
    const work = makeTempDir("nuave-poc-mem-");
    const exportDir = join(work, "export");
    const outDir = join(work, "case");
    const { mkdirSync } = await import("node:fs");
    mkdirSync(exportDir, { recursive: true });

    // 64 pages * 400,000 chars = 25.6 million characters of HTML
    writeMinimalExport(exportDir, {
      orderId: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      pageCount: 64,
      pageHtmlChars: 400_000,
      withPiiEmail: true,
    });

    // Verify PII stripping on order.json
    const sanitized = sanitizeOrderJsonText(
      readFileSync(join(exportDir, "order.json"), "utf8"),
    );
    expect(sanitized).not.toContain("rahasia-pemesan@example.test");
    expect(sanitized).not.toContain("secret-hash-123");
    expect(sanitized).not.toContain("tx-secret-999");

    // Step A: one-time conversion to pages-clean.ndjson
    const conv = await convertPageJsonToNdjson(
      join(exportDir, "page.json"),
      join(exportDir, "pages-clean.ndjson"),
    );
    expect(conv.pages).toBe(64);
    // Delete 25.6 MB raw page.json so child process proves it never touches raw HTML
    rmSync(join(exportDir, "page.json"));

    // Step B: run case-pack.ts inside a strict 48 MB V8 heap subprocess
    const bundlePath = join(work, "child-case-pack.mjs");
    await build({
      stdin: {
        contents: `import { buildCaseArtifacts } from ${JSON.stringify(
          resolve(process.cwd(), "scripts/poc-klinik/case-pack.ts"),
        )};
const res = await buildCaseArtifacts({ exportDir: process.argv[2], outDir: process.argv[3] });
console.log(JSON.stringify({ bytes: res.casePackBytes, pages: res.casePack.summaryCounts.sitePagesTotal }));`,
        resolveDir: process.cwd(),
        loader: "ts",
      },
      bundle: true,
      format: "esm",
      platform: "node",
      target: "node22",
      outfile: bundlePath,
      logLevel: "silent",
    });

    const child = spawnSync(
      process.execPath,
      [
        "--max-old-space-size=48",
        "--max-semi-space-size=1",
        "--no-warnings",
        bundlePath,
        exportDir,
        outDir,
      ],
      { encoding: "utf8", timeout: 60_000 },
    );
    expect(child.status, child.stderr).toBe(0);
    const parsedOut = JSON.parse(child.stdout.trim()) as {
      bytes: number;
      pages: number;
    };
    expect(parsedOut.pages).toBe(64);
    expect(parsedOut.bytes).toBeLessThanOrEqual(MAX_CASE_PACK_BYTES);

    // Verify case-pack has zero PII and cekFakta runs cleanly on cek-kasus.json
    const packText = readFileSync(join(outDir, "case-pack.json"), "utf8");
    expect(packText).not.toContain("rahasia-pemesan@example.test");
    const pack = JSON.parse(packText) as CasePack;
    const store = JSON.parse(
      readFileSync(join(outDir, "evidence-store.json"), "utf8"),
    ) as EvidenceStore;
    const cekKasus = JSON.parse(
      readFileSync(join(outDir, "cek-kasus.json"), "utf8"),
    ) as KasusCek;

    const dasar = buildLaporanDasar(pack, store);
    expect(dasar).toContain("Cara kerja audit ini");
    expect(dasar).toContain("Klinik Gigi Sintetis");
    const hasil = cekFakta({ laporan: dasar, kasus: cekKasus });
    expect(hasil.ringkas.kalimat).toBeGreaterThan(0);
  });

  it("menolak tegas berkas ekspor yang memuat baris terpotong {cut:true}", async () => {
    const work = makeTempDir("nuave-poc-cut-");
    const exportDir = join(work, "export");
    const { mkdirSync } = await import("node:fs");
    mkdirSync(exportDir, { recursive: true });
    writeMinimalExport(exportDir, {
      orderId: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      pageCount: 2,
      pageHtmlChars: 500,
      withCutRow: true,
    });
    await expect(
      convertPageJsonToNdjson(
        join(exportDir, "page.json"),
        join(exportDir, "pages-clean.ndjson"),
      ),
    ).rejects.toThrow(CutRecordError);
  });
});

describe("Uji kegagalan 2: R2 mati, putus tanpa usage, ETag 412, dan pemulihan lintas-container", () => {
  async function prepareSmallFixture() {
    const work = makeTempDir("nuave-poc-r2-");
    const exportDir = join(work, "export");
    const caseDir = join(work, "case");
    const cacheRoot = join(work, "cache");
    const { mkdirSync } = await import("node:fs");
    mkdirSync(exportDir, { recursive: true });
    const orderId = "cccccccccccccccccccccccccccccccc";
    writeMinimalExport(exportDir, {
      orderId,
      pageCount: 2,
      pageHtmlChars: 400,
    });
    await convertPageJsonToNdjson(
      join(exportDir, "page.json"),
      join(exportDir, "pages-clean.ndjson"),
    );
    await buildCaseArtifacts({ exportDir, outDir: caseDir });
    return { work, orderId, caseDir, cacheRoot };
  }

  it("menolak --bayar dengan 0 panggilan model bila R2 ledger 404 atau gagal", async () => {
    const { orderId, caseDir, cacheRoot } = await prepareSmallFixture();
    const r2 = seedR2WithCase(orderId, caseDir);
    r2.setHooks({
      onGet: (key) =>
        key === LEDGER_KEY ? { status: 404, body: null, etag: null } : undefined,
    });
    let calls = 0;
    const models: ModelClient = {
      async callClaude() {
        calls += 1;
        throw new Error("should not call");
      },
      async callGlm() {
        calls += 1;
        throw new Error("should not call");
      },
    };
    await expect(
      runPocOrder({
        orderId,
        variant: "sonnet",
        mode: "bayar",
        runLimitUsd: 0.4,
        r2,
        models,
        cacheRoot,
        skipGitCheck: true,
      }),
    ).rejects.toThrow(/R2 ledger tidak siap/);
    expect(calls).toBe(0);
  });

  it("menahan cadangan saat putus tanpa usage, menolak ulang otomatis, dan memulihkan lintas-container", async () => {
    const { orderId, caseDir, cacheRoot } = await prepareSmallFixture();
    const r2 = seedR2WithCase(orderId, caseDir, 3.0);

    let s1Calls = 0;
    let s2Calls = 0;
    let s3Calls = 0;

    const validPlanJson = JSON.stringify({
      tesis: "Klinik Gigi Sintetis muncul pada pertanyaan bernama tetapi belum di tanpa nama.",
      judul_temuan: ["Halaman behel belum memuat harga pasti"],
      calon_saran: ["Tulis rentang harga behel di halaman behel"],
      id_gambar_google: "G-N1-1",
      minta_bukti: ["C-N1-1"],
    });

    // Run 1: Step 1 succeeds, Step 2 drops mid-stream without usage
    const modelsDrop: ModelClient = {
      async callClaude(input) {
        if (input.maxTokens === 6_000) {
          s1Calls += 1;
          return {
            text: validPlanJson,
            stopReason: "end_turn",
            usage: { inputTokens: 1000, outputTokens: 200 },
            costUsd: 0.05,
            costKnown: true,
            durationMs: 100,
          };
        }
        s2Calls += 1;
        throw new UncertainCallError("Koneksi putus di tengah stream.");
      },
      async callGlm() {
        s3Calls += 1;
        throw new Error("should not reach Step 3");
      },
    };

    const out1 = await runPocOrder({
      orderId,
      variant: "sonnet",
      mode: "bayar",
      runLimitUsd: 0.6,
      r2,
      models: modelsDrop,
      cacheRoot,
      skipGitCheck: true,
    });
    expect(out1.status).toBe("tertahan_ragu");
    expect(existsSync(out1.laporanDasarPath)).toBe(true);
    expect(s1Calls).toBe(1);
    expect(s2Calls).toBe(1);

    // Ledger must hold full Step 2 reservation as uncertain
    const { ledger } = await readLedgerStrict(r2);
    const uncertain = ledger.entries.find(
      (e) => e.step === "02-temuan" && e.status === "reserved" && e.uncertain,
    );
    expect(uncertain).toBeDefined();

    // Run 2 without --ulang-langkah: must refuse re-calling Step 2 and NOT re-call Step 1
    const out2 = await runPocOrder({
      orderId,
      variant: "sonnet",
      mode: "bayar",
      runLimitUsd: 0.6,
      r2,
      models: modelsDrop,
      cacheRoot,
      skipGitCheck: true,
    });
    expect(out2.status).toBe("tertahan_ragu");
    expect(s1Calls).toBe(1);
    expect(s2Calls).toBe(1);

    // Simulate brand-new container: wipe local cache completely + change Step 3 prompt + pass --ulang-langkah
    rmSync(cacheRoot, { recursive: true, force: true });
    const modelsComplete: ModelClient = {
      async callClaude(input) {
        if (input.maxTokens === 6_000) {
          s1Calls += 1;
          throw new Error("Step 1 must be recovered from R2, not re-called");
        }
        s2Calls += 1;
        return {
          text: "# Lembar temuan Klinik Gigi Sintetis\n\nKlinik Gigi Sintetis muncul di 1 dari 1 jawaban bernama.",
          stopReason: "end_turn",
          usage: { inputTokens: 1000, outputTokens: 300 },
          costUsd: 0.04,
          costKnown: true,
          durationMs: 120,
        };
      },
      async callGlm() {
        s3Calls += 1;
        return {
          text: "# Laporan AI Visibility Klinik Gigi Sintetis Depok\n\nAudit 10 Desember 2026\n\n[[tabel:pertanyaan]]\n\n[[tabel:merek]]\n\n[[tabel:situs]]\n\n[[tabel:profil]]",
          stopReason: "stop",
          usage: { inputTokens: 2000, outputTokens: 400 },
          costUsd: 0.002,
          costKnown: true,
          durationMs: 80,
        };
      },
    };

    // Inject one 412 conflict on settled update to verify ETag re-read retry (Review Note 4)
    let injected412 = false;
    r2.setHooks({
      onPut(key, body, opts) {
        if (!injected412 && key === LEDGER_KEY && opts?.ifMatch) {
          const parsed = JSON.parse(body) as { entries?: Array<{ step?: string; status?: string }> };
          const last = parsed.entries?.at(-1);
          if (last?.step === "02-temuan" && last?.status === "settled") {
            injected412 = true;
            return { status: 412, etag: null };
          }
        }
        return undefined;
      },
    });

    const out3 = await runPocOrder({
      orderId,
      variant: "sonnet",
      mode: "bayar",
      runLimitUsd: 0.8,
      allowRetryStep: true,
      r2,
      models: modelsComplete,
      cacheRoot,
      skipGitCheck: true,
      step3PromptOverride: (base) => `${base}\n\nTambahan versi prompt baru.`,
    });
    expect(out3.status).toBe("selesai");
    expect(s1Calls).toBe(1); // NEVER re-called across container wipe + Step 3 prompt change!
    expect(s2Calls).toBe(2);
    expect(s3Calls).toBe(1);
    expect(injected412).toBe(true);
    expect(out3.laporanAkhirPath && existsSync(out3.laporanAkhirPath)).toBe(true);

    // Also verify blind.ts writes strictly inside cacheRoot/tinjau-buta and uploads blind-map.json
    const blind = await createBlindPackage({
      r2,
      batchName: "uji-sintetis",
      candidates: [
        {
          sourceLabel: "sonnet",
          r2Key: `runs/${orderId}/sonnet/laporan-akhir.md`,
        },
      ],
      cacheRoot,
      skipGitCheck: true,
    });
    expect(blind.outDir).toContain(join("tinjau-buta", "uji-sintetis"));
    expect((await r2.head(blind.mapKey)).status).toBe(200);
  });

  it("mengulang baca ETag saat settled terkena 412", async () => {
    const r2 = createMemoryR2Client({
      [LEDGER_KEY]: JSON.stringify({
        limitUsd: 3.0,
        entries: [
          {
            id: "e1",
            orderId: "x",
            variant: "sonnet",
            step: "01-rencana",
            model: "claude-sonnet-5-5",
            status: "reserved",
            reservedUsd: 0.2,
            createdAt: "2026-12-15T00:00:00Z",
            updatedAt: "2026-12-15T00:00:00Z",
          },
        ],
      }),
    });
    let conflicts = 0;
    r2.setHooks({
      onPut(key) {
        if (key === LEDGER_KEY && conflicts < 2) {
          conflicts += 1;
          return { status: 412, etag: null };
        }
        return undefined;
      },
    });
    await updateLedgerEntry({
      r2,
      entryId: "e1",
      status: "settled",
      actualUsd: 0.11,
    });
    expect(conflicts).toBe(2);
    const { ledger } = await readLedgerStrict(r2);
    expect(ledger.entries[0].status).toBe("settled");
    expect(ledger.entries[0].actualUsd).toBe(0.11);

    // Weak ETag W/"..." returned by proxies must be normalized to strong ETag for If-Match
    let sentIfMatch = "";
    const fakeFetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const h = (init?.headers ?? {}) as Record<string, string>;
      if (init?.method === "PUT") sentIfMatch = h["if-match"] ?? "";
      return new Response("{}", {
        status: 200,
        headers: { etag: 'W/"abc123"' },
      });
    }) as unknown as typeof fetch;
    const liveLike = createR2Client(
      { accountId: "acc", bucket: "bkt", accessKeyId: "ak", secretAccessKey: "sk" },
      fakeFetch,
    );
    const g = await liveLike.get(LEDGER_KEY);
    expect(g.etag).toBe('"abc123"');
    await liveLike.put(LEDGER_KEY, "{}", { ifMatch: 'W/"abc123"' });
    expect(sentIfMatch).toBe('"abc123"');
  });
});

describe("Uji kegagalan 3: GLM kosong length, JSON rusak & ID asing, rem plafon, dan kemurnian modul", () => {
  async function prepareSmallFixture() {
    const work = makeTempDir("nuave-poc-f3-");
    const exportDir = join(work, "export");
    const caseDir = join(work, "case");
    const cacheRoot = join(work, "cache");
    const { mkdirSync } = await import("node:fs");
    mkdirSync(exportDir, { recursive: true });
    const orderId = "dddddddddddddddddddddddddddddddd";
    writeMinimalExport(exportDir, {
      orderId,
      pageCount: 2,
      pageHtmlChars: 400,
    });
    await convertPageJsonToNdjson(
      join(exportDir, "page.json"),
      join(exportDir, "pages-clean.ndjson"),
    );
    await buildCaseArtifacts({ exportDir, outDir: caseDir });
    return { orderId, caseDir, cacheRoot };
  }

  it("menolak GLM content kosong finish_reason length (ulang 1x lalu jatuh aman ke 02-temuan + tabel kode) dan menyaring ID asing", async () => {
    const { orderId, caseDir, cacheRoot } = await prepareSmallFixture();
    const r2 = seedR2WithCase(orderId, caseDir, 3.0);

    let glmCalls = 0;
    const models: ModelClient = {
      async callClaude(input) {
        if (input.maxTokens === 6_000) {
          return {
            text: JSON.stringify({
              tesis: "Klinik Gigi Sintetis muncul di pertanyaan bernama.",
              judul_temuan: ["Halaman behel belum mencantumkan harga"],
              calon_saran: ["Tambahkan harga behel"],
              id_gambar_google: "G-N1-1",
              // Includes unknown ID and prototype key that must be filtered without crash
              minta_bukti: ["C-N1-1", "C-PALSU-99", "__proto__"],
            }),
            stopReason: "end_turn",
            usage: { inputTokens: 800, outputTokens: 150 },
            costUsd: 0.03,
            costKnown: true,
            durationMs: 50,
          };
        }
        return {
          text: "# Lembar Temuan\n\nKlinik Gigi Sintetis disebut 1 dari 1 jawaban bernama.",
          stopReason: "end_turn",
          usage: { inputTokens: 900, outputTokens: 250 },
          costUsd: 0.03,
          costKnown: true,
          durationMs: 60,
        };
      },
      async callGlm() {
        glmCalls += 1;
        return {
          text: "",
          stopReason: "length",
          usage: { inputTokens: 1500, outputTokens: 10_000 },
          costUsd: 0.0085,
          costKnown: true,
          durationMs: 90,
        };
      },
    };

    const out = await runPocOrder({
      orderId,
      variant: "sonnet",
      mode: "bayar",
      runLimitUsd: 0.5,
      r2,
      models,
      cacheRoot,
      skipGitCheck: true,
    });
    expect(out.status).toBe("fallback_temuan");
    expect(glmCalls).toBe(2); // initial + 1 retry
    expect(out.warnings.some((w) => w.includes("C-PALSU-99"))).toBe(true);
    const finalMd = readFileSync(out.laporanAkhirPath!, "utf8");
    expect(finalMd).toContain("Lembar Temuan");
    expect(finalMd).toContain("Disebut di ChatGPT"); // code tables appended on fallback
  });

  it("menangani JSON Langkah 1 rusak (ulang 1x lalu berhenti aman di laporan-dasar) dan PreSendError 529 melepas cadangan", async () => {
    const { orderId, caseDir, cacheRoot } = await prepareSmallFixture();
    const r2 = seedR2WithCase(orderId, caseDir, 3.0);

    let s1Calls = 0;
    const models: ModelClient = {
      async callClaude() {
        s1Calls += 1;
        if (s1Calls === 1) {
          throw new PreSendError("Overloaded 529", true, 529);
        }
        return {
          text: "bukan json valid sama sekali",
          stopReason: "end_turn",
          usage: { inputTokens: 800, outputTokens: 50 },
          costUsd: 0.01,
          costKnown: true,
          durationMs: 40,
        };
      },
      async callGlm() {
        throw new Error("should not call GLM");
      },
    };

    const out = await runPocOrder({
      orderId,
      variant: "sonnet",
      mode: "bayar",
      runLimitUsd: 0.5,
      r2,
      models,
      cacheRoot,
      skipGitCheck: true,
    });
    expect(out.status).toBe("fallback_dasar");
    expect(existsSync(out.laporanDasarPath)).toBe(true);
    const { ledger } = await readLedgerStrict(r2);
    expect(ledger.entries[0].status).toBe("released");
    expect(ledger.entries[1].status).toBe("settled");
  });

  it("membatalkan pengiriman dengan 0 panggilan HTTP bila sisa saldo R2 di bawah cadangan, dan menghitung biaya GLM dari token", async () => {
    const { orderId, caseDir, cacheRoot } = await prepareSmallFixture();
    // Global limit $0.05 is far below Sonnet Step 1 reservation
    const r2 = seedR2WithCase(orderId, caseDir, 0.05);

    let calls = 0;
    const models: ModelClient = {
      async callClaude() {
        calls += 1;
        throw new Error("must not call");
      },
      async callGlm() {
        calls += 1;
        throw new Error("must not call");
      },
    };
    await expect(
      runPocOrder({
        orderId,
        variant: "sonnet",
        mode: "bayar",
        runLimitUsd: 0.4,
        r2,
        models,
        cacheRoot,
        skipGitCheck: true,
      }),
    ).rejects.toThrow(/Plafon global/);
    expect(calls).toBe(0);

    // Verify GLM token fallback billing when usage.cost is absent
    const fromTokens = computeGlmActualUsd({
      billedCostUsd: null,
      promptTokens: 20_000,
      completionTokens: 4_000,
      reservedUsd: 0.02,
    });
    expect(fromTokens.costKnown).toBe(true);
    expect(fromTokens.costUsd).toBeCloseTo(0.00806, 5);
  });

  it("memastikan seluruh impor (langsung dan transitif) scripts/poc-klinik/*.ts bersih dari @opennextjs/cloudflare dan next/server", () => {
    const pocDir = resolve(process.cwd(), "scripts/poc-klinik");
    const files = readdirSync(pocDir)
      .filter((f) => f.endsWith(".ts") && !f.endsWith(".spec.ts"))
      .map((f) => join(pocDir, f));

    const seen = new Set<string>();
    const forbiddenHits: string[] = [];

    const walk = (filePath: string) => {
      if (seen.has(filePath)) return;
      seen.add(filePath);
      const src = readFileSync(filePath, "utf8");
      const re = /(?:import|export)\s+(?:type\s+)?[\s\S]*?from\s+["']([^"']+)["']/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(src))) {
        const spec = m[1];
        if (
          spec.includes("@opennextjs/cloudflare") ||
          spec.includes("next/server")
        ) {
          forbiddenHits.push(`${filePath} -> ${spec}`);
        } else if (spec.startsWith(".")) {
          const base = resolve(dirname(filePath), spec);
          for (const cand of [`${base}.ts`, `${base}.tsx`, join(base, "index.ts")]) {
            if (existsSync(cand)) {
              walk(cand);
              break;
            }
          }
        }
      }
    };

    for (const f of files) walk(f);
    expect(forbiddenHits).toEqual([]);

    // Verify Carbon Gerbang A pre-flight rules: clean gold example, clean profile table, blind appendix strip
    const gold = cleanGoldExample();
    expect(gold).not.toContain("## 8. Cara kerja dan batasnya");
    expect(gold).not.toContain("**Isi laporan**");
    expect(gold).not.toContain("_Dikerjakan");
    expect(gold).not.toContain("ringkasan AI");

    const tbl = renderTabelProfil({
      profiles: [
        { id: "P-1", name: "Klinik A", own: true, status: "terambil", rating: 4.8, reviews: 100 },
        { id: "P-2", name: "Klinik B", own: false, status: "gagal", rating: null, reviews: null },
      ],
    } as CasePack);
    expect(tbl).not.toContain("| ID |");
    expect(tbl).not.toContain("P-1");
    expect(tbl).not.toContain("Klinik B");

    const stripped = normalizeForBlindRead(
      "> Catatan penyusunan: test\n\n# Judul\n\nIsi.\n\n---\n\n## Lampiran. Pertanyaan dan jawaban lengkap, per putaran\n\nMentah",
    );
    expect(stripped).toBe("# Judul\n\nIsi.\n");
  });
});
