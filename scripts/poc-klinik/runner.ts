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
  type ModelResponse,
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
  type GlobalLedger,
  type R2Client,
} from "./r2";

/** Step 1 passed real Nirmala at ~640 output tokens (medium effort); 6,000 keeps ample headroom. */
export const STEP1_MAX_TOKENS = 6_000;
/** Step 2 needs ~12k–15k Indonesian chars + medium adaptive thinking (up to ~18k tokens at M3 Opus ratio). */
export const STEP2_MAX_TOKENS = 18_000;
/** Step 3 (GLM 5.3 Flash, 0.6 tok/char) needs ~22.6k tokens at full 5,100-word gold-example length; 28k adds margin. */
export const STEP3_MAX_TOKENS = 28_000;

export const STEP1_TIMEOUT_MS = 90_000;
export const STEP2_TIMEOUT_MS = 210_000;
export const STEP3_TIMEOUT_MS = 300_000;
export const CACHE_WARM_WINDOW_MS = 4.5 * 60 * 1_000;

export const DEFAULT_RUN_LIMIT_USD: Readonly<Record<VariantName, number>> = {
  opus: 0.95,
  sonnet: 0.5,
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
  status:
    | "kering_ok"
    | "selesai"
    | "fallback_temuan"
    | "fallback_dasar"
    | "tertahan_ragu";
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

const caseKey = (orderId: string, file: string) => `cases/${orderId}/${file}`;
const runKey = (orderId: string, variant: VariantName, file: string) =>
  `runs/${orderId}/${variant}/${file}`;
const validStop = (stop: string | null) =>
  stop === "end_turn" || stop === "stop" || stop === "stop_sequence";

async function loadCaseFile(
  r2: R2Client,
  orderId: string,
  localCaseDir: string,
  fileName: string,
): Promise<string> {
  const localPath = join(localCaseDir, fileName);
  if (existsSync(localPath)) return readFileSync(localPath, "utf8");
  const res = await r2.get(caseKey(orderId, fileName));
  if (res.status !== 200 || res.body === null) {
    throw new Error(
      `Berkas case tidak ditemukan di lokal maupun R2: ${caseKey(orderId, fileName)} (HTTP ${res.status}).`,
    );
  }
  mkdirSync(localCaseDir, { recursive: true });
  writeFileSync(localPath, res.body, "utf8");
  return res.body;
}

async function uploadR2(
  r2: R2Client,
  key: string,
  body: string,
  contentType: string,
): Promise<void> {
  const res = await r2.put(key, body, { contentType });
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Gagal mengunggah ke R2: ${key} (HTTP ${res.status}).`);
  }
}

async function readCheckpoint(r2: R2Client, key: string): Promise<string | null> {
  const res = await r2.get(key);
  if (res.status === 200 && res.body !== null) return res.body;
  if (res.status === 404) return null;
  throw new Error(`Gagal memeriksa checkpoint R2 ${key} (HTTP ${res.status}).`);
}

type StepAttemptResult<T> =
  | { kind: "ok"; value: T; spentUsd: number }
  | { kind: "uncertain"; spentUsd: number }
  | { kind: "exhausted"; spentUsd: number };

async function executeGuardedStep<T>(input: {
  r2: R2Client;
  ledger: GlobalLedger;
  orderId: string;
  variant: VariantName;
  stepName: string;
  modelName: string;
  runLimitUsd: number;
  allowRetryStep: boolean;
  now: () => Date;
  warnings: string[];
  computeReserve: () => number;
  invoke: (reservedUsd: number) => Promise<ModelResponse>;
  accept: (res: ModelResponse) => { value: T; serialized: string } | null;
  checkpointKey: string;
  checkpointPath: string;
  contentType: string;
}): Promise<StepAttemptResult<T>> {
  const blocked = input.ledger.entries.some(
    (e) =>
      e.orderId === input.orderId &&
      e.variant === input.variant &&
      e.step === input.stepName &&
      e.status === "reserved" &&
      e.uncertain === true,
  );
  if (blocked && !input.allowRetryStep) {
    input.warnings.push(
      `Langkah ${input.stepName} tertahan karena percobaan sebelumnya putus tanpa data usage; butuh --ulang-langkah.`,
    );
    return { kind: "uncertain", spentUsd: 0 };
  }

  let spentUsd = 0;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const reservedUsd = input.computeReserve();
    const entryId = `${input.orderId}:${input.variant}:${input.stepName}:${randomUUID().slice(0, 8)}`;
    await reserveInLedger({
      r2: input.r2,
      entry: {
        id: entryId,
        orderId: input.orderId,
        variant: input.variant,
        step: input.stepName,
        model: input.modelName,
        reservedUsd,
      },
      runLimitUsd: input.runLimitUsd,
      now: input.now,
    });

    try {
      const res = await input.invoke(reservedUsd);
      spentUsd = roundUsd(spentUsd + res.costUsd);
      const accepted = input.accept(res);
      if (accepted) {
        writeFileSync(input.checkpointPath, accepted.serialized, "utf8");
        await uploadR2(
          input.r2,
          input.checkpointKey,
          accepted.serialized,
          input.contentType,
        );
        await updateLedgerEntry({
          r2: input.r2,
          entryId,
          status: "settled",
          actualUsd: res.costUsd,
          now: input.now,
        });
        return { kind: "ok", value: accepted.value, spentUsd };
      }

      await updateLedgerEntry({
        r2: input.r2,
        entryId,
        status: "settled",
        actualUsd: res.costUsd,
        reason: `${input.stepName} tidak valid (stop: ${res.stopReason ?? "null"}, panjang: ${res.text.trim().length})`,
        now: input.now,
      });
      input.warnings.push(
        `${input.stepName} percobaan ${attempt} ditolak (stop: ${res.stopReason ?? "null"}, panjang: ${res.text.trim().length}).`,
      );
    } catch (err) {
      if (err instanceof PreSendError) {
        await updateLedgerEntry({
          r2: input.r2,
          entryId,
          status: "released",
          actualUsd: 0,
          reason: err.message,
          now: input.now,
        });
        input.warnings.push(
          `${input.stepName} percobaan ${attempt} batal pra-kirim: ${err.message}`,
        );
        if (!err.retryable) break;
        continue;
      }
      if (err instanceof UncertainCallError) {
        await updateLedgerEntry({
          r2: input.r2,
          entryId,
          status: "reserved",
          uncertain: true,
          reason: err.message,
          now: input.now,
        });
        input.warnings.push(`${input.stepName} putus tanpa usage: ${err.message}`);
        return { kind: "uncertain", spentUsd };
      }
      throw err;
    }
  }
  return { kind: "exhausted", spentUsd };
}

export async function runPocOrder(opts: RunOptions): Promise<RunOutcome> {
  if (!opts.skipGitCheck) assertGitIgnored(".clinic-fixtures/poc-cache");
  const now = opts.now ?? (() => new Date());
  const cacheRoot = opts.cacheRoot ?? defaultCacheRoot();
  const localCaseDir = join(cacheRoot, "cases", opts.orderId);
  const localRunDir = join(cacheRoot, "runs", opts.orderId, opts.variant);
  mkdirSync(localCaseDir, { recursive: true });
  mkdirSync(localRunDir, { recursive: true });

  const warnings: string[] = [];
  const runLimitUsd = opts.runLimitUsd ?? DEFAULT_RUN_LIMIT_USD[opts.variant];

  const casePackJson = await loadCaseFile(
    opts.r2,
    opts.orderId,
    localCaseDir,
    "case-pack.json",
  );
  const evidenceStoreJson = await loadCaseFile(
    opts.r2,
    opts.orderId,
    localCaseDir,
    "evidence-store.json",
  );
  const cekKasusJson = await loadCaseFile(
    opts.r2,
    opts.orderId,
    localCaseDir,
    "cek-kasus.json",
  );

  const casePack = JSON.parse(casePackJson) as CasePack;
  const evidenceStore = JSON.parse(evidenceStoreJson) as EvidenceStore;
  const cekKasus = JSON.parse(cekKasusJson) as KasusCek;

  const laporanDasar = buildLaporanDasar(casePack, evidenceStore);
  const lampiran = buildLampiran(casePack, evidenceStore);
  const laporanDasarPath = join(localCaseDir, "laporan-dasar.md");
  writeFileSync(laporanDasarPath, laporanDasar, "utf8");
  writeFileSync(join(localCaseDir, "lampiran.md"), lampiran, "utf8");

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

  if (!opts.models) throw new Error("Mode --bayar memerlukan klien model.");
  const models = opts.models;
  const { ledger } = await readLedgerStrict(opts.r2);

  await uploadR2(
    opts.r2,
    caseKey(opts.orderId, "laporan-dasar.md"),
    laporanDasar,
    "text/markdown",
  );
  await uploadR2(
    opts.r2,
    caseKey(opts.orderId, "lampiran.md"),
    lampiran,
    "text/markdown",
  );

  const startedAt = now().getTime();
  let totalSpentUsd = 0;
  const stepMetrics: Record<string, { costUsd: number; durationMs: number; fromCache: boolean }> = {};
  const stopOutcome = (
    status: "tertahan_ragu" | "fallback_dasar",
  ): RunOutcome => ({
    status,
    orderId: opts.orderId,
    variant: opts.variant,
    warnings,
    laporanDasarPath,
    laporanAkhirPath: null,
    perluDilihatPath: null,
    totalSpentUsd,
  });

  // Step 1: 01-rencana.json
  const step1Key = runKey(opts.orderId, opts.variant, "01-rencana.json");
  const step1Path = join(localRunDir, "01-rencana.json");
  let step1Data: Step1Checkpoint | null = null;
  const saved1 = await readCheckpoint(opts.r2, step1Key);
  if (saved1) {
    step1Data = JSON.parse(saved1) as Step1Checkpoint;
    // If an earlier run uploaded 01-rencana.json but failed before settling its ledger row, settle it now.
    const unsettled = ledger.entries.find(
      (e) =>
        e.orderId === opts.orderId &&
        e.variant === opts.variant &&
        e.step === "01-rencana" &&
        e.status === "reserved" &&
        !e.uncertain,
    );
    if (unsettled) {
      await updateLedgerEntry({
        r2: opts.r2,
        entryId: unsettled.id,
        status: "settled",
        actualUsd: step1Data.costUsd,
        now,
      });
    }
    stepMetrics["01-rencana"] = {
      costUsd: step1Data.costUsd,
      durationMs: step1Data.durationMs,
      fromCache: true,
    };
    writeFileSync(step1Path, saved1, "utf8");
  } else {
    const t1 = now().getTime();
    const r1 = await executeGuardedStep<Step1Checkpoint>({
      r2: opts.r2,
      ledger,
      orderId: opts.orderId,
      variant: opts.variant,
      stepName: "01-rencana",
      modelName: VARIANT_MODELS[opts.variant],
      runLimitUsd,
      allowRetryStep: !!opts.allowRetryStep,
      now,
      warnings,
      computeReserve: () => step1ReservedUsd,
      invoke: (reservedUsd) =>
        models.callClaude({
          variant: opts.variant,
          system: s1Prompt.system,
          cached: s1Prompt.cached,
          user: s1Prompt.user,
          maxTokens: STEP1_MAX_TOKENS,
          timeoutMs: STEP1_TIMEOUT_MS,
          useCacheControl: true,
          reservedUsd,
        }),
      accept: (res) => {
        const plan = validStop(res.stopReason) ? parseStep1Plan(res.text) : null;
        if (!plan) return null;
        const cp: Step1Checkpoint = {
          plan,
          savedAt: now().toISOString(),
          costUsd: res.costUsd,
          durationMs: res.durationMs,
        };
        return { value: cp, serialized: JSON.stringify(cp, null, 2) };
      },
      checkpointKey: step1Key,
      checkpointPath: step1Path,
      contentType: "application/json",
    });
    totalSpentUsd = roundUsd(totalSpentUsd + r1.spentUsd);
    if (r1.kind === "uncertain") return stopOutcome("tertahan_ragu");
    if (r1.kind === "exhausted") return stopOutcome("fallback_dasar");
    step1Data = r1.value;
    stepMetrics["01-rencana"] = {
      costUsd: r1.spentUsd,
      durationMs: now().getTime() - t1,
      fromCache: false,
    };
  }

  // Step 2: 02-temuan.md
  const step2Key = runKey(opts.orderId, opts.variant, "02-temuan.md");
  const step2Path = join(localRunDir, "02-temuan.md");
  let temuanMd: string | null = await readCheckpoint(opts.r2, step2Key);
  if (temuanMd) {
    stepMetrics["02-temuan"] = { costUsd: 0, durationMs: 0, fromCache: true };
    writeFileSync(step2Path, temuanMd, "utf8");
  } else {
    const t2 = now().getTime();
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
    const isWarm = () => {
      const elapsed = now().getTime() - Date.parse(step1Data!.savedAt || "");
      return !Number.isNaN(elapsed) && elapsed >= 0 && elapsed <= CACHE_WARM_WINDOW_MS;
    };
    const r2Step = await executeGuardedStep<string>({
      r2: opts.r2,
      ledger,
      orderId: opts.orderId,
      variant: opts.variant,
      stepName: "02-temuan",
      modelName: VARIANT_MODELS[opts.variant],
      runLimitUsd,
      allowRetryStep: !!opts.allowRetryStep,
      now,
      warnings,
      computeReserve: () =>
        reserveClaudeUsd({
          variant: opts.variant,
          cachedChars: s2Prompt.system.length + s2Prompt.cached.length,
          uncachedChars: s2Prompt.user.length,
          maxTokens: STEP2_MAX_TOKENS,
          cacheMode: isWarm() ? "read" : "cold",
        }),
      invoke: (reservedUsd) =>
        models.callClaude({
          variant: opts.variant,
          system: s2Prompt.system,
          cached: s2Prompt.cached,
          user: s2Prompt.user,
          maxTokens: STEP2_MAX_TOKENS,
          timeoutMs: STEP2_TIMEOUT_MS,
          useCacheControl: isWarm(),
          reservedUsd,
        }),
      accept: (res) =>
        validStop(res.stopReason) && res.text.trim().length > 0
          ? { value: res.text.trim(), serialized: res.text.trim() }
          : null,
      checkpointKey: step2Key,
      checkpointPath: step2Path,
      contentType: "text/markdown",
    });
    totalSpentUsd = roundUsd(totalSpentUsd + r2Step.spentUsd);
    if (r2Step.kind === "uncertain") return stopOutcome("tertahan_ragu");
    if (r2Step.kind === "exhausted") return stopOutcome("fallback_dasar");
    temuanMd = r2Step.value;
    stepMetrics["02-temuan"] = {
      costUsd: r2Step.spentUsd,
      durationMs: now().getTime() - t2,
      fromCache: false,
    };
  }

  // Step 3: 03-draf.md
  const step3Key = runKey(opts.orderId, opts.variant, "03-draf.md");
  const step3Path = join(localRunDir, "03-draf.md");
  let drafMd: string | null = await readCheckpoint(opts.r2, step3Key);
  let fallbackToTemuan = false;

  if (drafMd) {
    stepMetrics["03-draf"] = { costUsd: 0, durationMs: 0, fromCache: true };
    writeFileSync(step3Path, drafMd, "utf8");
  } else {
    const t3 = now().getTime();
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

    const r3 = await executeGuardedStep<string>({
      r2: opts.r2,
      ledger,
      orderId: opts.orderId,
      variant: opts.variant,
      stepName: "03-draf",
      modelName: GLM_MODEL,
      runLimitUsd,
      allowRetryStep: !!opts.allowRetryStep,
      now,
      warnings,
      computeReserve: () => actualStep3Reserved,
      invoke: (reservedUsd) =>
        models.callGlm({
          user: step3User,
          maxTokens: STEP3_MAX_TOKENS,
          timeoutMs: STEP3_TIMEOUT_MS,
          reservedUsd,
        }),
      accept: (res) =>
        validStop(res.stopReason) && res.text.trim().length > 0
          ? { value: res.text.trim(), serialized: res.text.trim() }
          : null,
      checkpointKey: step3Key,
      checkpointPath: step3Path,
      contentType: "text/markdown",
    });
    totalSpentUsd = roundUsd(totalSpentUsd + r3.spentUsd);
    if (r3.kind === "uncertain") return stopOutcome("tertahan_ragu");
    if (r3.kind === "exhausted") {
      fallbackToTemuan = true;
      warnings.push(
        "Langkah 3 (GLM) gagal setelah 2 percobaan; laporan dirakit dari 02-temuan.md ditambah tabel kode.",
      );
    } else {
      drafMd = r3.value;
    }
    stepMetrics["03-draf"] = {
      costUsd: r3.spentUsd,
      durationMs: now().getTime() - t3,
      fromCache: false,
    };
  }

  // Assemble final report + cekFakta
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

  await uploadR2(
    opts.r2,
    runKey(opts.orderId, opts.variant, "laporan-akhir.md"),
    assembled.laporanAkhir,
    "text/markdown",
  );
  await uploadR2(
    opts.r2,
    runKey(opts.orderId, opts.variant, "perlu-dilihat.md"),
    assembled.perluDilihatMd,
    "text/markdown",
  );
  await uploadR2(
    opts.r2,
    runKey(opts.orderId, opts.variant, "ringkasan-run.json"),
    JSON.stringify(
      {
        orderId: opts.orderId,
        variant: opts.variant,
        status: fallbackToTemuan ? "fallback_temuan" : "selesai",
        totalSpentUsd,
        totalDurationMs: now().getTime() - startedAt,
        steps: stepMetrics,
        cekFaktaRingkas: assembled.hasilCek.ringkas,
        cekFaktaTanda: assembled.hasilCek.tanda.length,
        warnings,
        savedAt: now().toISOString(),
      },
      null,
      2,
    ),
    "application/json",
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
