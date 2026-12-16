import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { KasusCek } from "../../src/lib/clinic-report/cek-fakta";
import {
  assembleReportHtml,
  buildLampiran,
  buildLaporanDasarHtml,
} from "./assemble";
import type { CasePack, EvidenceStore } from "./case-pack";
import { applyRepairPatch, validateCardReport } from "./guard";
import {
  estimateOpusActualUsd,
  OPUS_MODEL,
  PreSendError,
  reserveOpusUsd,
  UncertainCallError,
  type ModelClient,
  type ModelResponse,
} from "./models";
import { assertGitIgnored, defaultCacheRoot } from "./prepare";
import {
  buildRepairPrompt,
  buildStep1Prompt,
  buildStep2Prompt,
  filterEvidenceIds,
  MAX_EVIDENCE_IDS,
  MAX_STEP2_EVIDENCE_TOTAL_CHARS,
  parseCardReportJson,
  parseRepairPatch,
  parseStep1Plan,
  type CardReportJson,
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

export const RUN_VARIANT = "opus-v2";
export const STEP1_MAX_TOKENS = 4_000;
export const STEP2_MAX_TOKENS = 12_000;
export const REPAIR_MAX_TOKENS = 4_000;

export const STEP1_TIMEOUT_MS = 90_000;
export const STEP2_TIMEOUT_MS = 210_000;
export const REPAIR_TIMEOUT_MS = 90_000;
export const CACHE_WARM_WINDOW_MS = 4.5 * 60 * 1_000;

export const DEFAULT_RUN_LIMIT_USD = 0.75;

export interface RunOptions {
  orderId: string;
  mode: "kering" | "bayar";
  runLimitUsd?: number;
  allowRetryStep?: boolean;
  r2: R2Client;
  models?: ModelClient;
  cacheRoot?: string;
  skipGitCheck?: boolean;
  now?: () => Date;
}

export interface DryRunReport {
  orderId: string;
  model: string;
  casePackBytes: number;
  step1ReservedUsd: number;
  step1EstimatedActualUsd: number;
  step2WarmReservedUsd: number;
  step2WarmEstimatedActualUsd: number;
  step2ColdReservedUsd: number;
  estimatedActualWarmUsd: number;
  warmPeakReserveUsd: number;
  warmWorstSumUsd: number;
  runLimitUsd: number;
  fitsWarmLimit: boolean;
}

export interface RunOutcome {
  status: "kering_ok" | "selesai" | "fallback_dasar" | "tertahan_ragu";
  orderId: string;
  warnings: string[];
  droppedCardIds: string[];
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
const runKey = (orderId: string, file: string) =>
  `runs/${orderId}/${RUN_VARIANT}/${file}`;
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
  stepName: string;
  runLimitUsd: number;
  allowRetryStep: boolean;
  maxAttempts?: number;
  now: () => Date;
  warnings: string[];
  computeReserve: () => number;
  invoke: (reservedUsd: number) => Promise<ModelResponse>;
  accept: (res: ModelResponse) => { value: T; serialized: string } | null;
  checkpointKey?: string;
  checkpointPath?: string;
  contentType?: string;
}): Promise<StepAttemptResult<T>> {
  const blocked = input.ledger.entries.some(
    (e) =>
      e.orderId === input.orderId &&
      e.variant === RUN_VARIANT &&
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
  const maxAttempts = input.maxAttempts ?? 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const reservedUsd = input.computeReserve();
    const entryId = `${input.orderId}:${RUN_VARIANT}:${input.stepName}:${randomUUID().slice(0, 8)}`;
    await reserveInLedger({
      r2: input.r2,
      entry: {
        id: entryId,
        orderId: input.orderId,
        variant: RUN_VARIANT,
        step: input.stepName,
        model: OPUS_MODEL,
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
        if (input.checkpointPath) {
          writeFileSync(input.checkpointPath, accepted.serialized, "utf8");
        }
        if (input.checkpointKey) {
          await uploadR2(
            input.r2,
            input.checkpointKey,
            accepted.serialized,
            input.contentType ?? "application/json",
          );
        }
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
  const localRunDir = join(cacheRoot, "runs", opts.orderId, RUN_VARIANT);
  mkdirSync(localCaseDir, { recursive: true });
  mkdirSync(localRunDir, { recursive: true });

  const warnings: string[] = [];
  const runLimitUsd = opts.runLimitUsd ?? DEFAULT_RUN_LIMIT_USD;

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

  const laporanDasarHtml = buildLaporanDasarHtml(casePack, evidenceStore);
  const lampiran = buildLampiran(casePack, evidenceStore);
  const laporanDasarPath = join(localCaseDir, "laporan-dasar.html");
  writeFileSync(laporanDasarPath, laporanDasarHtml, "utf8");
  writeFileSync(join(localCaseDir, "lampiran.md"), lampiran, "utf8");

  const s1Prompt = buildStep1Prompt(casePackJson);
  const s1PrefixChars = s1Prompt.system.length + s1Prompt.cached.length;
  const step1ReservedUsd = reserveOpusUsd({
    cachedChars: s1PrefixChars,
    uncachedChars: s1Prompt.user.length,
    maxTokens: STEP1_MAX_TOKENS,
    cacheMode: "write5m",
  });
  const step1EstimatedActualUsd = estimateOpusActualUsd({
    cachedChars: s1PrefixChars,
    uncachedChars: s1Prompt.user.length,
    expectedOutputTokens: 1_100,
    cacheMode: "write5m",
  });

  // Step 2 uncached input: evidence budget (44k max, ~28k typical) + schema/plan (~4.5k)
  const step2MaxUncachedChars = MAX_STEP2_EVIDENCE_TOTAL_CHARS + 4_500;
  const step2TypicalUncachedChars = 28_000 + 4_500;
  const step2WarmReservedUsd = reserveOpusUsd({
    cachedChars: s1PrefixChars,
    uncachedChars: step2MaxUncachedChars,
    maxTokens: STEP2_MAX_TOKENS,
    cacheMode: "read",
  });
  const step2ColdReservedUsd = reserveOpusUsd({
    cachedChars: s1PrefixChars,
    uncachedChars: step2MaxUncachedChars,
    maxTokens: STEP2_MAX_TOKENS,
    cacheMode: "cold",
  });
  const step2WarmEstimatedActualUsd = estimateOpusActualUsd({
    cachedChars: s1PrefixChars,
    uncachedChars: step2TypicalUncachedChars,
    expectedOutputTokens: 9_500,
    cacheMode: "read",
  });

  const estimatedActualWarmUsd = roundUsd(
    step1EstimatedActualUsd + step2WarmEstimatedActualUsd,
  );
  const warmPeakReserveUsd = roundUsd(
    step1EstimatedActualUsd + step2WarmReservedUsd,
  );
  const warmWorstSumUsd = roundUsd(step1ReservedUsd + step2WarmReservedUsd);

  const dryRun: DryRunReport = {
    orderId: opts.orderId,
    model: OPUS_MODEL,
    casePackBytes: Buffer.byteLength(casePackJson, "utf8"),
    step1ReservedUsd,
    step1EstimatedActualUsd,
    step2WarmReservedUsd,
    step2WarmEstimatedActualUsd,
    step2ColdReservedUsd,
    estimatedActualWarmUsd,
    warmPeakReserveUsd,
    warmWorstSumUsd,
    runLimitUsd,
    fitsWarmLimit: warmPeakReserveUsd <= runLimitUsd + 1e-9,
  };

  if (opts.mode === "kering") {
    return {
      status: "kering_ok",
      orderId: opts.orderId,
      warnings,
      droppedCardIds: [],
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
    caseKey(opts.orderId, "laporan-dasar.html"),
    laporanDasarHtml,
    "text/html",
  );
  await uploadR2(
    opts.r2,
    caseKey(opts.orderId, "lampiran.md"),
    lampiran,
    "text/markdown",
  );

  const startedAt = now().getTime();
  let totalSpentUsd = 0;
  const stepMetrics: Record<
    string,
    { costUsd: number; durationMs: number; fromCache: boolean }
  > = {};
  const stopOutcome = (
    status: "tertahan_ragu" | "fallback_dasar",
    droppedCardIds: string[] = [],
  ): RunOutcome => ({
    status,
    orderId: opts.orderId,
    warnings,
    droppedCardIds,
    laporanDasarPath,
    laporanAkhirPath: null,
    perluDilihatPath: null,
    totalSpentUsd,
  });

  // Step 1: 01-rencana.json
  const step1Key = runKey(opts.orderId, "01-rencana.json");
  const step1Path = join(localRunDir, "01-rencana.json");
  let step1Data: Step1Checkpoint | null = null;
  const saved1 = await readCheckpoint(opts.r2, step1Key);
  if (saved1) {
    step1Data = JSON.parse(saved1) as Step1Checkpoint;
    const unsettled = ledger.entries.find(
      (e) =>
        e.orderId === opts.orderId &&
        e.variant === RUN_VARIANT &&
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
      stepName: "01-rencana",
      runLimitUsd,
      allowRetryStep: !!opts.allowRetryStep,
      now,
      warnings,
      computeReserve: () => step1ReservedUsd,
      invoke: (reservedUsd) =>
        models.callOpus({
          system: s1Prompt.system,
          cached: s1Prompt.cached,
          user: s1Prompt.user,
          maxTokens: STEP1_MAX_TOKENS,
          timeoutMs: STEP1_TIMEOUT_MS,
          effort: "medium",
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

  // Step 2: 02-kartu.json
  const step2Key = runKey(opts.orderId, "02-kartu.json");
  const step2Path = join(localRunDir, "02-kartu.json");
  let reportJson: CardReportJson | null = null;
  const saved2 = await readCheckpoint(opts.r2, step2Key);
  if (saved2) {
    reportJson = JSON.parse(saved2) as CardReportJson;
    stepMetrics["02-kartu"] = { costUsd: 0, durationMs: 0, fromCache: true };
    writeFileSync(step2Path, saved2, "utf8");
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
      pack: casePack,
      plan: step1Data.plan,
      evidenceIds: filtered.valid,
      store: evidenceStore,
    });
    const isWarm = () => {
      const elapsed = now().getTime() - Date.parse(step1Data!.savedAt || "");
      return !Number.isNaN(elapsed) && elapsed >= 0 && elapsed <= CACHE_WARM_WINDOW_MS;
    };

    const r2Step = await executeGuardedStep<CardReportJson>({
      r2: opts.r2,
      ledger,
      orderId: opts.orderId,
      stepName: "02-kartu",
      runLimitUsd,
      allowRetryStep: !!opts.allowRetryStep,
      now,
      warnings,
      computeReserve: () =>
        reserveOpusUsd({
          cachedChars: s2Prompt.system.length + s2Prompt.cached.length,
          uncachedChars: s2Prompt.user.length,
          maxTokens: STEP2_MAX_TOKENS,
          cacheMode: isWarm() ? "read" : "cold",
        }),
      invoke: (reservedUsd) =>
        models.callOpus({
          system: s2Prompt.system,
          cached: s2Prompt.cached,
          user: s2Prompt.user,
          maxTokens: STEP2_MAX_TOKENS,
          timeoutMs: STEP2_TIMEOUT_MS,
          effort: "medium",
          useCacheControl: isWarm(),
          reservedUsd,
        }),
      accept: (res) => {
        const parsed = validStop(res.stopReason)
          ? parseCardReportJson(res.text)
          : null;
        if (!parsed) return null;
        return { value: parsed, serialized: JSON.stringify(parsed, null, 2) };
      },
      checkpointKey: step2Key,
      checkpointPath: step2Path,
      contentType: "application/json",
    });
    totalSpentUsd = roundUsd(totalSpentUsd + r2Step.spentUsd);
    if (r2Step.kind === "uncertain") return stopOutcome("tertahan_ragu");
    if (r2Step.kind === "exhausted") return stopOutcome("fallback_dasar");
    reportJson = r2Step.value;
    stepMetrics["02-kartu"] = {
      costUsd: r2Step.spentUsd,
      durationMs: now().getTime() - t2,
      fromCache: false,
    };
  }

  // Step 3 (code-only guard, plus at most 1 small repair call if any card fails)
  const initialCheck = validateCardReport({
    report: reportJson,
    pack: casePack,
    store: evidenceStore,
    cekKasus,
  });

  if (!initialCheck.ok) {
    const tRep = now().getTime();
    const citedIds = step1Data.plan.minta_bukti
      .filter((id) => evidenceStore[id]?.status === "terambil")
      .slice(0, 6);
    const repairPrompt = buildRepairPrompt({
      report: reportJson,
      failedCardIds: initialCheck.failedCardIds,
      violations: initialCheck.violations,
      evidenceSnippets: citedIds.map((id) => ({
        id,
        label: evidenceStore[id].label,
        text: evidenceStore[id].text,
      })),
    });

    const rRep = await executeGuardedStep<Record<string, unknown>>({
      r2: opts.r2,
      ledger,
      orderId: opts.orderId,
      stepName: "02b-perbaikan",
      runLimitUsd,
      allowRetryStep: !!opts.allowRetryStep,
      maxAttempts: 1,
      now,
      warnings,
      computeReserve: () =>
        reserveOpusUsd({
          cachedChars: 0,
          uncachedChars: repairPrompt.system.length + repairPrompt.user.length,
          maxTokens: REPAIR_MAX_TOKENS,
          cacheMode: "cold",
        }),
      invoke: (reservedUsd) =>
        models.callOpus({
          system: repairPrompt.system,
          cached: "",
          user: repairPrompt.user,
          maxTokens: REPAIR_MAX_TOKENS,
          timeoutMs: REPAIR_TIMEOUT_MS,
          effort: "low",
          useCacheControl: false,
          reservedUsd,
        }),
      accept: (res) => {
        const patch = validStop(res.stopReason)
          ? parseRepairPatch(res.text)
          : null;
        if (!patch) return null;
        return { value: patch, serialized: JSON.stringify(patch, null, 2) };
      },
    });
    totalSpentUsd = roundUsd(totalSpentUsd + rRep.spentUsd);
    if (rRep.kind === "uncertain") return stopOutcome("tertahan_ragu");
    if (rRep.kind === "ok") {
      reportJson = applyRepairPatch(reportJson, rRep.value);
      writeFileSync(step2Path, JSON.stringify(reportJson, null, 2), "utf8");
      await uploadR2(
        opts.r2,
        step2Key,
        JSON.stringify(reportJson, null, 2),
        "application/json",
      );
    }
    stepMetrics["02b-perbaikan"] = {
      costUsd: rRep.spentUsd,
      durationMs: now().getTime() - tRep,
      fromCache: false,
    };
  }

  // Final assembly: drop any non-core card that still fails after 1 repair
  const assembled = assembleReportHtml({
    pack: casePack,
    store: evidenceStore,
    cekKasus,
    report: reportJson,
    dropFailedCards: true,
  });

  if (!assembled.ok || !assembled.html) {
    warnings.push(
      "Kartu inti gagal pengaman sesudah 1 kali perbaikan; jatuh aman ke laporan-dasar.html.",
    );
    return stopOutcome("fallback_dasar", assembled.droppedCardIds);
  }

  if (assembled.droppedCardIds.length) {
    warnings.push(
      `Kartu dibuang karena tetap gagal cek sesudah 1 kali perbaikan: ${assembled.droppedCardIds.join(", ")}.`,
    );
  }

  const laporanAkhirPath = join(localRunDir, "laporan-akhir.html");
  const perluDilihatPath = join(localRunDir, "perlu-dilihat.md");
  writeFileSync(laporanAkhirPath, assembled.html, "utf8");
  writeFileSync(perluDilihatPath, assembled.perluDilihatMd, "utf8");

  const summaryJson = JSON.stringify(
    {
      orderId: opts.orderId,
      variant: RUN_VARIANT,
      model: OPUS_MODEL,
      status: "selesai",
      totalSpentUsd,
      totalDurationMs: now().getTime() - startedAt,
      steps: stepMetrics,
      droppedCardIds: assembled.droppedCardIds,
      violationCount: assembled.validation.violations.length,
      cekFaktaTanda: assembled.validation.hasilCek.tanda.length,
      warnings,
      finishedAt: now().toISOString(),
    },
    null,
    2,
  );
  writeFileSync(join(localRunDir, "ringkasan-run.json"), summaryJson, "utf8");

  await uploadR2(
    opts.r2,
    runKey(opts.orderId, "laporan-akhir.html"),
    assembled.html,
    "text/html",
  );
  await uploadR2(
    opts.r2,
    runKey(opts.orderId, "perlu-dilihat.md"),
    assembled.perluDilihatMd,
    "text/markdown",
  );
  await uploadR2(
    opts.r2,
    runKey(opts.orderId, "ringkasan-run.json"),
    summaryJson,
    "application/json",
  );

  return {
    status: "selesai",
    orderId: opts.orderId,
    warnings,
    droppedCardIds: assembled.droppedCardIds,
    laporanDasarPath,
    laporanAkhirPath,
    perluDilihatPath,
    totalSpentUsd,
  };
}
