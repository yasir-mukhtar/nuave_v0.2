import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { KasusCek } from "../../src/lib/clinic-report/cek-fakta";
import {
  assembleFinalReport,
  buildLampiran,
  buildLaporanDasar,
} from "./assemble";
import type { CasePack, EvidenceStore } from "./case-pack";
import {
  GLM_MODEL,
  PreSendError,
  UncertainCallError,
  VARIANT_MODELS,
  reserveClaudeUsd,
  reserveGlmUsd,
  type ModelClient,
  type VariantName,
} from "./models";
import { assertGitIgnored, defaultCacheRoot } from "./prepare";
import {
  buildStep1Prompt,
  buildStep2Prompt,
  buildStep3Prompt,
  filterEvidenceIds,
  MAX_EVIDENCE_CHARS,
  MAX_EVIDENCE_IDS,
  MAX_STEP3_INPUT_CHARS,
  parseStep1Plan,
  type Step1Plan,
} from "./prompts";
import {
  readLedgerStrict,
  reserveInLedger,
  roundUsd,
  updateLedgerEntry,
  type R2Client,
} from "./r2";

/** Review Note 1: 6,000 tokens prevents adaptive thinking from cutting Step 1 JSON while staying inside $0.80 warm peak. */
export const STEP1_MAX_TOKENS = 6_000;
export const STEP2_MAX_TOKENS = 8_000;
export const STEP3_MAX_TOKENS = 10_000;

export const STEP1_TIMEOUT_MS = 90_000;
export const STEP2_TIMEOUT_MS = 150_000;
export const STEP3_TIMEOUT_MS = 150_000;

export const CACHE_WARM_WINDOW_MS = 4.5 * 60 * 1_000; // conservative under 5m ephemeral TTL

export const DEFAULT_RUN_LIMIT_USD: Readonly<Record<VariantName, number>> = {
  opus: 0.8,
  sonnet: 0.4,
};

export interface RunOptions {
  orderId: string;
  variant: VariantName;
  mode: "kering" | "bayar";
  runLimitUsd?: number;
  allowRetryStep?: boolean;
  r2: R2Client;
  models?: ModelClient;
  cacheRoot?: string;
  skipGitCheck?: boolean;
  now?: () => Date;
  /** Optional hook for tests to override Step 3 prompt text and prove Step 1 checkpoint reuse. */
  step3PromptOverride?: (basePrompt: string) => string;
}

export interface DryRunReport {
  orderId: string;
  variant: VariantName;
  casePackBytes: number;
  step1ReservedUsd: number;
  step2WarmReservedUsd: number;
  step2ColdReservedUsd: number;
  step3ReservedUsd: number;
  step3InputChars: number;
  warmPeakUsd: number;
  coldPeakEstimateUsd: number;
  runLimitUsd: number;
  fitsWarmLimit: boolean;
}

export interface RunOutcome {
  status: "kering_ok" | "selesai" | "fallback_temuan" | "fallback_dasar" | "tertahan_ragu";
  orderId: string;
  variant: VariantName;
  warnings: string[];
  laporanDasarPath: string;
  laporanAkhirPath: string | null;
  perluDilihatPath: string | null;
  totalSpentUsd: number;
  dryRun?: DryRunReport;
}

interface Step1Checkpoint {
  plan: Step1Plan;
  savedAt: string;
  costUsd: number;
  durationMs: number;
}

function caseKey(orderId: string, file: string): string {
  return `cases/${orderId}/${file}`;
}

function runKey(orderId: string, variant: VariantName, file: string): string {
  return `runs/${orderId}/${variant}/${file}`;
}

async function loadOrSyncCaseFile(input: {
  r2: R2Client;
  orderId: string;
  localCaseDir: string;
  fileName: string;
}): Promise<string> {
  const localPath = join(input.localCaseDir, input.fileName);
  if (existsSync(localPath)) return readFileSync(localPath, "utf8");
  const res = await input.r2.get(caseKey(input.orderId, input.fileName));
  if (res.status !== 200 || res.body === null) {
    throw new Error(
      `Berkas case tidak ditemukan di lokal maupun R2: ${caseKey(input.orderId, input.fileName)} (HTTP ${res.status}).`,
    );
  }
  mkdirSync(input.localCaseDir, { recursive: true });
  writeFileSync(localPath, res.body, "utf8");
  return res.body;
}

async function uploadCheckpoint(
  r2: R2Client,
  key: string,
  body: string,
  contentType: string,
): Promise<void> {
  const res = await r2.put(key, body, { contentType });
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Gagal mengunggah checkpoint ke R2: ${key} (HTTP ${res.status}).`);
  }
}

async function readCheckpoint(
  r2: R2Client,
  key: string,
): Promise<string | null> {
  const res = await r2.get(key);
  if (res.status === 200 && res.body !== null) return res.body;
  if (res.status === 404) return null;
  throw new Error(`Gagal memeriksa checkpoint R2 ${key} (HTTP ${res.status}).`);
}

function validStop(stop: string | null): boolean {
  return stop === "end_turn" || stop === "stop" || stop === "stop_sequence";
}

export async function runPocOrder(opts: RunOptions): Promise<RunOutcome> {
  if (!opts.skipGitCheck) assertGitIgnored(".clinic-fixtures");
  const now = opts.now ?? (() => new Date());
  const cacheRoot = opts.cacheRoot ?? defaultCacheRoot();
  const localCaseDir = join(cacheRoot, "cases", opts.orderId);
  const localRunDir = join(cacheRoot, "runs", opts.orderId, opts.variant);
  mkdirSync(localCaseDir, { recursive: true });
  mkdirSync(localRunDir, { recursive: true });

  const warnings: string[] = [];
  const runLimitUsd = opts.runLimitUsd ?? DEFAULT_RUN_LIMIT_USD[opts.variant];

  // Load case artifacts (local cache or R2)
  const casePackJson = await loadOrSyncCaseFile({
    r2: opts.r2,
    orderId: opts.orderId,
    localCaseDir,
    fileName: "case-pack.json",
  });
  const evidenceStoreJson = await loadOrSyncCaseFile({
    r2: opts.r2,
    orderId: opts.orderId,
    localCaseDir,
    fileName: "evidence-store.json",
  });
  const cekKasusJson = await loadOrSyncCaseFile({
    r2: opts.r2,
    orderId: opts.orderId,
    localCaseDir,
    fileName: "cek-kasus.json",
  });

  const casePack = JSON.parse(casePackJson) as CasePack;
  const evidenceStore = JSON.parse(evidenceStoreJson) as EvidenceStore;
  const cekKasus = JSON.parse(cekKasusJson) as KasusCek;

  // Always produce USD 0 baseline report and appendix first
  const laporanDasar = buildLaporanDasar(casePack, evidenceStore);
  const lampiran = buildLampiran(casePack, evidenceStore);
  const laporanDasarPath = join(localCaseDir, "laporan-dasar.md");
  const lampiranPath = join(localCaseDir, "lampiran.md");
  writeFileSync(laporanDasarPath, laporanDasar, "utf8");
  writeFileSync(lampiranPath, lampiran, "utf8");

  // Dry run sizing check
  const s1Prompt = buildStep1Prompt(casePackJson);
  const s1PrefixChars = s1Prompt.system.length + s1Prompt.cached.length;
  const step1ReservedUsd = reserveClaudeUsd({
    variant: opts.variant,
    cachedChars: s1PrefixChars,
    uncachedChars: s1Prompt.user.length,
    maxTokens: STEP1_MAX_TOKENS,
    cacheMode: "write5m",
  });
  const step2MaxExtraChars = MAX_EVIDENCE_IDS * MAX_EVIDENCE_CHARS + 3_000;
  const step2WarmReservedUsd = reserveClaudeUsd({
    variant: opts.variant,
    cachedChars: s1PrefixChars,
    uncachedChars: step2MaxExtraChars,
    maxTokens: STEP2_MAX_TOKENS,
    cacheMode: "read",
  });
  const step2ColdReservedUsd = reserveClaudeUsd({
    variant: opts.variant,
    cachedChars: s1PrefixChars,
    uncachedChars: step2MaxExtraChars,
    maxTokens: STEP2_MAX_TOKENS,
    cacheMode: "cold",
  });
  const sampleStep3 = buildStep3Prompt({
    temuanMarkdown: "x".repeat(10_000),
    clinicName: casePack.clinic.name,
    area: casePack.clinic.area,
    auditDate: casePack.askedDates[0] ?? "-",
  });
  const step3ReservedUsd = reserveGlmUsd({
    inputChars: Math.max(sampleStep3.user.length, MAX_STEP3_INPUT_CHARS),
    maxTokens: STEP3_MAX_TOKENS,
  });

  const warmPeakUsd = roundUsd(step1ReservedUsd + step2WarmReservedUsd);
  // Realistic Step 1 actual (1.85 chars/token, ~2k out) + cold Step 2 reservation
  const estS1Actual = roundUsd(
    ((s1PrefixChars / 1.85) * (opts.variant === "opus" ? 5 : 2.5) +
      2_000 * (opts.variant === "opus" ? 20 : 10)) /
      1_000_000,
  );
  const coldPeakEstimateUsd = roundUsd(estS1Actual + step2ColdReservedUsd);

  const dryRun: DryRunReport = {
    orderId: opts.orderId,
    variant: opts.variant,
    casePackBytes: Buffer.byteLength(casePackJson, "utf8"),
    step1ReservedUsd,
    step2WarmReservedUsd,
    step2ColdReservedUsd,
    step3ReservedUsd,
    step3InputChars: sampleStep3.user.length,
    warmPeakUsd,
    coldPeakEstimateUsd,
    runLimitUsd,
    fitsWarmLimit: warmPeakUsd <= runLimitUsd + 1e-9,
  };

  if (opts.mode === "kering") {
    return {
      status: "kering_ok",
      orderId: opts.orderId,
      variant: opts.variant,
      warnings,
      laporanDasarPath,
      laporanAkhirPath: null,
      perluDilihatPath: null,
      totalSpentUsd: 0,
      dryRun,
    };
  }

  if (!opts.models) {
    throw new Error("Mode --bayar memerlukan klien model.");
  }

  // Mandatory R2 ledger check BEFORE any paid call
  const { ledger } = await readLedgerStrict(opts.r2);

  // Persist baseline report & appendix to R2 before paid calls
  await uploadCheckpoint(
    opts.r2,
    caseKey(opts.orderId, "laporan-dasar.md"),
    laporanDasar,
    "text/markdown",
  );
  await uploadCheckpoint(
    opts.r2,
    caseKey(opts.orderId, "lampiran.md"),
    lampiran,
    "text/markdown",
  );

  let totalSpentUsd = 0;

  const hasUncertainBlock = (stepName: string) =>
    ledger.entries.some(
      (e) =>
        e.orderId === opts.orderId &&
        e.variant === opts.variant &&
        e.step === stepName &&
        e.status === "reserved" &&
        e.uncertain === true,
    );

  // ---------------- STEP 1: 01-rencana.json ----------------
  const step1Key = runKey(opts.orderId, opts.variant, "01-rencana.json");
  let step1Data: Step1Checkpoint | null = null;
  const savedStep1 = await readCheckpoint(opts.r2, step1Key);
  if (savedStep1) {
    step1Data = JSON.parse(savedStep1) as Step1Checkpoint;
    writeFileSync(join(localRunDir, "01-rencana.json"), savedStep1, "utf8");
  } else {
    if (hasUncertainBlock("01-rencana") && !opts.allowRetryStep) {
      warnings.push(
        "Langkah 01-rencana tertahan karena percobaan sebelumnya putus tanpa data usage; jalankan ulang dengan --ulang-langkah bila ingin mencoba lagi.",
      );
      return {
        status: "tertahan_ragu",
        orderId: opts.orderId,
        variant: opts.variant,
        warnings,
        laporanDasarPath,
        laporanAkhirPath: null,
        perluDilihatPath: null,
        totalSpentUsd,
      };
    }

    for (let attempt = 1; attempt <= 2; attempt++) {
      const entryId = `${opts.orderId}:${opts.variant}:01-rencana:${randomUUID().slice(0, 8)}`;
      await reserveInLedger({
        r2: opts.r2,
        entry: {
          id: entryId,
          orderId: opts.orderId,
          variant: opts.variant,
          step: "01-rencana",
          model: VARIANT_MODELS[opts.variant],
          reservedUsd: step1ReservedUsd,
        },
        runLimitUsd,
        now,
      });

      try {
        const res = await opts.models.callClaude({
          variant: opts.variant,
          system: s1Prompt.system,
          cached: s1Prompt.cached,
          user: s1Prompt.user,
          maxTokens: STEP1_MAX_TOKENS,
          timeoutMs: STEP1_TIMEOUT_MS,
          useCacheControl: true,
          reservedUsd: step1ReservedUsd,
        });

        totalSpentUsd = roundUsd(totalSpentUsd + res.costUsd);
        const parsed = validStop(res.stopReason)
          ? parseStep1Plan(res.text)
          : null;

        if (parsed) {
          step1Data = {
            plan: parsed,
            savedAt: now().toISOString(),
            costUsd: res.costUsd,
            durationMs: res.durationMs,
          };
          const serialized = JSON.stringify(step1Data, null, 2);
          writeFileSync(
            join(localRunDir, "01-rencana.json"),
            serialized,
            "utf8",
          );
          await uploadCheckpoint(
            opts.r2,
            step1Key,
            serialized,
            "application/json",
          );
          await updateLedgerEntry({
            r2: opts.r2,
            entryId,
            status: "settled",
            actualUsd: res.costUsd,
            now,
          });
          break;
        }

        await updateLedgerEntry({
          r2: opts.r2,
          entryId,
          status: "settled",
          actualUsd: res.costUsd,
          reason: `JSON Langkah 1 rusak atau terpotong (${res.stopReason ?? "tanpa_alasan"})`,
          now,
        });
        warnings.push(
          `Langkah 1 percobaan ${attempt} gagal urai JSON (stop: ${res.stopReason ?? "null"}).`,
        );
      } catch (err) {
        if (err instanceof PreSendError) {
          await updateLedgerEntry({
            r2: opts.r2,
            entryId,
            status: "released",
            actualUsd: 0,
            reason: err.message,
            now,
          });
          warnings.push(`Langkah 1 percobaan ${attempt} batal pra-kirim: ${err.message}`);
          if (!err.retryable) break;
          continue;
        }
        if (err instanceof UncertainCallError) {
          await updateLedgerEntry({
            r2: opts.r2,
            entryId,
            status: "reserved",
            uncertain: true,
            reason: err.message,
            now,
          });
          warnings.push(`Langkah 1 putus tanpa usage: ${err.message}`);
          return {
            status: "tertahan_ragu",
            orderId: opts.orderId,
            variant: opts.variant,
            warnings,
            laporanDasarPath,
            laporanAkhirPath: null,
            perluDilihatPath: null,
            totalSpentUsd,
          };
        }
        throw err;
      }
    }

    if (!step1Data) {
      warnings.push(
        "Langkah 1 gagal menghasilkan rencana valid setelah 2 percobaan; berhenti aman dengan laporan-dasar.md utuh.",
      );
      return {
        status: "fallback_dasar",
        orderId: opts.orderId,
        variant: opts.variant,
        warnings,
        laporanDasarPath,
        laporanAkhirPath: null,
        perluDilihatPath: null,
        totalSpentUsd,
      };
    }
  }

  // ---------------- STEP 2: 02-temuan.md ----------------
  const step2Key = runKey(opts.orderId, opts.variant, "02-temuan.md");
  let temuanMd: string | null = await readCheckpoint(opts.r2, step2Key);
  if (temuanMd) {
    writeFileSync(join(localRunDir, "02-temuan.md"), temuanMd, "utf8");
  } else {
    if (hasUncertainBlock("02-temuan") && !opts.allowRetryStep) {
      warnings.push(
        "Langkah 02-temuan tertahan karena percobaan sebelumnya putus tanpa data usage; butuh --ulang-langkah.",
      );
      return {
        status: "tertahan_ragu",
        orderId: opts.orderId,
        variant: opts.variant,
        warnings,
        laporanDasarPath,
        laporanAkhirPath: null,
        perluDilihatPath: null,
        totalSpentUsd,
      };
    }

    const filtered = filterEvidenceIds(
      step1Data.plan.minta_bukti,
      evidenceStore,
      MAX_EVIDENCE_IDS,
    );
    if (filtered.ignored.length) {
      warnings.push(
        `ID bukti tidak ditemukan di evidence-store dan disaring keluar: ${filtered.ignored.join(", ")}.`,
      );
    }

    const s2Prompt = buildStep2Prompt({
      step1Prompt: { system: s1Prompt.system, cached: s1Prompt.cached },
      plan: step1Data.plan,
      evidenceIds: filtered.valid,
      store: evidenceStore,
    });

    for (let attempt = 1; attempt <= 2; attempt++) {
      const elapsedSinceS1 =
        now().getTime() - Date.parse(step1Data.savedAt || "");
      const cacheWarm =
        !Number.isNaN(elapsedSinceS1) &&
        elapsedSinceS1 >= 0 &&
        elapsedSinceS1 <= CACHE_WARM_WINDOW_MS;
      const step2ReservedUsd = reserveClaudeUsd({
        variant: opts.variant,
        cachedChars: s2Prompt.system.length + s2Prompt.cached.length,
        uncachedChars: s2Prompt.user.length,
        maxTokens: STEP2_MAX_TOKENS,
        cacheMode: cacheWarm ? "read" : "cold",
      });

      const entryId = `${opts.orderId}:${opts.variant}:02-temuan:${randomUUID().slice(0, 8)}`;
      await reserveInLedger({
        r2: opts.r2,
        entry: {
          id: entryId,
          orderId: opts.orderId,
          variant: opts.variant,
          step: "02-temuan",
          model: VARIANT_MODELS[opts.variant],
          reservedUsd: step2ReservedUsd,
        },
        runLimitUsd,
        now,
      });

      try {
        const res = await opts.models.callClaude({
          variant: opts.variant,
          system: s2Prompt.system,
          cached: s2Prompt.cached,
          user: s2Prompt.user,
          maxTokens: STEP2_MAX_TOKENS,
          timeoutMs: STEP2_TIMEOUT_MS,
          // Never write a new cache if cold
          useCacheControl: cacheWarm,
          reservedUsd: step2ReservedUsd,
        });
        totalSpentUsd = roundUsd(totalSpentUsd + res.costUsd);

        if (validStop(res.stopReason) && res.text.trim().length > 0) {
          temuanMd = res.text.trim();
          writeFileSync(join(localRunDir, "02-temuan.md"), temuanMd, "utf8");
          await uploadCheckpoint(opts.r2, step2Key, temuanMd, "text/markdown");
          await updateLedgerEntry({
            r2: opts.r2,
            entryId,
            status: "settled",
            actualUsd: res.costUsd,
            now,
          });
          break;
        }

        await updateLedgerEntry({
          r2: opts.r2,
          entryId,
          status: "settled",
          actualUsd: res.costUsd,
          reason: `Langkah 2 tidak tuntas (${res.stopReason ?? "kosong"})`,
          now,
        });
        warnings.push(
          `Langkah 2 percobaan ${attempt} tidak tuntas (stop: ${res.stopReason ?? "null"}).`,
        );
      } catch (err) {
        if (err instanceof PreSendError) {
          await updateLedgerEntry({
            r2: opts.r2,
            entryId,
            status: "released",
            actualUsd: 0,
            reason: err.message,
            now,
          });
          warnings.push(`Langkah 2 percobaan ${attempt} batal pra-kirim: ${err.message}`);
          if (!err.retryable) break;
          continue;
        }
        if (err instanceof UncertainCallError) {
          await updateLedgerEntry({
            r2: opts.r2,
            entryId,
            status: "reserved",
            uncertain: true,
            reason: err.message,
            now,
          });
          warnings.push(`Langkah 2 putus tanpa usage: ${err.message}`);
          return {
            status: "tertahan_ragu",
            orderId: opts.orderId,
            variant: opts.variant,
            warnings,
            laporanDasarPath,
            laporanAkhirPath: null,
            perluDilihatPath: null,
            totalSpentUsd,
          };
        }
        throw err;
      }
    }

    if (!temuanMd) {
      warnings.push(
        "Langkah 2 tidak berhasil selesai; berhenti aman dengan laporan-dasar.md utuh.",
      );
      return {
        status: "fallback_dasar",
        orderId: opts.orderId,
        variant: opts.variant,
        warnings,
        laporanDasarPath,
        laporanAkhirPath: null,
        perluDilihatPath: null,
        totalSpentUsd,
      };
    }
  }

  // ---------------- STEP 3: 03-draf.md ----------------
  const step3Key = runKey(opts.orderId, opts.variant, "03-draf.md");
  let drafMd: string | null = await readCheckpoint(opts.r2, step3Key);
  let fallbackToTemuan = false;

  if (drafMd) {
    writeFileSync(join(localRunDir, "03-draf.md"), drafMd, "utf8");
  } else {
    if (hasUncertainBlock("03-draf") && !opts.allowRetryStep) {
      warnings.push(
        "Langkah 03-draf tertahan karena percobaan sebelumnya putus tanpa data usage; butuh --ulang-langkah.",
      );
      return {
        status: "tertahan_ragu",
        orderId: opts.orderId,
        variant: opts.variant,
        warnings,
        laporanDasarPath,
        laporanAkhirPath: null,
        perluDilihatPath: null,
        totalSpentUsd,
      };
    }

    const baseStep3 = buildStep3Prompt({
      temuanMarkdown: temuanMd,
      clinicName: casePack.clinic.name,
      area: casePack.clinic.area,
      auditDate: casePack.askedDates[0] ?? "-",
    }).user;
    const step3User = opts.step3PromptOverride
      ? opts.step3PromptOverride(baseStep3)
      : baseStep3;
    const actualStep3Reserved = reserveGlmUsd({
      inputChars: step3User.length,
      maxTokens: STEP3_MAX_TOKENS,
    });

    for (let attempt = 1; attempt <= 2; attempt++) {
      const entryId = `${opts.orderId}:${opts.variant}:03-draf:${randomUUID().slice(0, 8)}`;
      await reserveInLedger({
        r2: opts.r2,
        entry: {
          id: entryId,
          orderId: opts.orderId,
          variant: opts.variant,
          step: "03-draf",
          model: GLM_MODEL,
          reservedUsd: actualStep3Reserved,
        },
        runLimitUsd,
        now,
      });

      try {
        const res = await opts.models.callGlm({
          user: step3User,
          maxTokens: STEP3_MAX_TOKENS,
          timeoutMs: STEP3_TIMEOUT_MS,
          reservedUsd: actualStep3Reserved,
        });
        totalSpentUsd = roundUsd(totalSpentUsd + res.costUsd);

        const finished = validStop(res.stopReason) && res.text.trim().length > 0;
        if (finished) {
          drafMd = res.text.trim();
          writeFileSync(join(localRunDir, "03-draf.md"), drafMd, "utf8");
          await uploadCheckpoint(opts.r2, step3Key, drafMd, "text/markdown");
          await updateLedgerEntry({
            r2: opts.r2,
            entryId,
            status: "settled",
            actualUsd: res.costUsd,
            now,
          });
          break;
        }

        await updateLedgerEntry({
          r2: opts.r2,
          entryId,
          status: "settled",
          actualUsd: res.costUsd,
          reason: `GLM terpotong atau kosong (finish_reason: ${res.stopReason ?? "null"}, panjang: ${res.text.trim().length})`,
          now,
        });
        warnings.push(
          `Langkah 3 percobaan ${attempt} ditolak (finish_reason: ${res.stopReason ?? "null"}, panjang: ${res.text.trim().length}).`,
        );
      } catch (err) {
        if (err instanceof PreSendError) {
          await updateLedgerEntry({
            r2: opts.r2,
            entryId,
            status: "released",
            actualUsd: 0,
            reason: err.message,
            now,
          });
          warnings.push(`Langkah 3 percobaan ${attempt} batal pra-kirim: ${err.message}`);
          if (!err.retryable) break;
          continue;
        }
        if (err instanceof UncertainCallError) {
          await updateLedgerEntry({
            r2: opts.r2,
            entryId,
            status: "reserved",
            uncertain: true,
            reason: err.message,
            now,
          });
          warnings.push(`Langkah 3 putus tanpa usage: ${err.message}`);
          return {
            status: "tertahan_ragu",
            orderId: opts.orderId,
            variant: opts.variant,
            warnings,
            laporanDasarPath,
            laporanAkhirPath: null,
            perluDilihatPath: null,
            totalSpentUsd,
          };
        }
        throw err;
      }
    }

    if (!drafMd) {
      fallbackToTemuan = true;
      warnings.push(
        "Langkah 3 (GLM) gagal setelah 2 percobaan; laporan dirakit dari 02-temuan.md ditambah tabel kode.",
      );
    }
  }

  // ---------------- ASSEMBLE + CEK FAKTA ----------------
  const assembled = assembleFinalReport({
    pack: casePack,
    cekKasus,
    modelMarkdown: fallbackToTemuan ? temuanMd : drafMd!,
    ...(fallbackToTemuan
      ? {
          fallbackNote:
            "Dirakit dari lembar temuan (Langkah 2) dan tabel kode karena penulis Langkah 3 tidak tuntas.",
        }
      : {}),
  });

  const laporanAkhirPath = join(localRunDir, "laporan-akhir.md");
  const perluDilihatPath = join(localRunDir, "perlu-dilihat.md");
  writeFileSync(laporanAkhirPath, assembled.laporanAkhir, "utf8");
  writeFileSync(perluDilihatPath, assembled.perluDilihatMd, "utf8");

  await uploadCheckpoint(
    opts.r2,
    runKey(opts.orderId, opts.variant, "laporan-akhir.md"),
    assembled.laporanAkhir,
    "text/markdown",
  );
  await uploadCheckpoint(
    opts.r2,
    runKey(opts.orderId, opts.variant, "perlu-dilihat.md"),
    assembled.perluDilihatMd,
    "text/markdown",
  );

  return {
    status: fallbackToTemuan ? "fallback_temuan" : "selesai",
    orderId: opts.orderId,
    variant: opts.variant,
    warnings,
    laporanDasarPath,
    laporanAkhirPath,
    perluDilihatPath,
    totalSpentUsd,
  };
}
