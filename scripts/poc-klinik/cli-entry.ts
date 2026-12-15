import { join } from "node:path";
import { createBlindPackage } from "./blind";
import { buildCaseArtifacts } from "./case-pack";
import { createLiveModelClient, type VariantName } from "./models";
import {
  checkPrereqs,
  defaultCacheRoot,
  prepareOrderFromR2,
} from "./prepare";
import { createR2Client, readR2Config } from "./r2";
import { runPocOrder } from "./runner";

function flagValue(args: string[], name: string): string | undefined {
  const idx = args.indexOf(name);
  return idx >= 0 ? args[idx + 1] : undefined;
}

export async function main(argv = process.argv.slice(2)): Promise<void> {
  const cmd = argv[0];
  if (!cmd || cmd === "--help" || cmd === "-h") {
    console.log(
      [
        "Pakai: node scripts/poc-klinik/cli.mjs <perintah> [opsi]",
        "Perintah:",
        "  check-prereqs",
        "  prepare <orderId>",
        "  case-pack <orderId>",
        "  run <orderId> --varian <opus|sonnet> [--kering | --bayar --batas-usd <n>] [--ulang-langkah]",
        "  blind <batchName> --item <label=r2Key> [--item ...] [--mulai <A|D>]",
      ].join("\n"),
    );
    return;
  }

  if (cmd === "check-prereqs") {
    const res = checkPrereqs();
    console.log(JSON.stringify(res, null, 2));
    if (!res.ok) process.exitCode = 1;
    return;
  }

  const r2Cfg = readR2Config();
  if (!r2Cfg) {
    throw new Error(
      "Konfigurasi R2 (NUAVE_POC_R2_*) belum disetel di lingkungan. Operasi dibatalkan.",
    );
  }
  const r2 = createR2Client(r2Cfg);
  const cacheRoot = defaultCacheRoot();

  if (cmd === "prepare") {
    const orderId = argv[1];
    if (!orderId) throw new Error("Sebutkan <orderId>.");
    const out = await prepareOrderFromR2({ r2, orderId, cacheRoot });
    console.log(JSON.stringify(out, null, 2));
    return;
  }

  if (cmd === "case-pack") {
    const orderId = argv[1];
    if (!orderId) throw new Error("Sebutkan <orderId>.");
    const exportDir = join(cacheRoot, "exports", orderId);
    const outDir = join(cacheRoot, "cases", orderId);
    const built = await buildCaseArtifacts({ exportDir, outDir });
    // Upload case artifacts to R2
    for (const [name, p] of [
      ["case-pack.json", built.paths.casePackPath],
      ["evidence-store.json", built.paths.evidenceStorePath],
      ["cek-kasus.json", built.paths.cekKasusPath],
    ] as const) {
      const { readFileSync } = await import("node:fs");
      const put = await r2.put(
        `cases/${orderId}/${name}`,
        readFileSync(p, "utf8"),
        { contentType: "application/json" },
      );
      if (put.status < 200 || put.status >= 300) {
        throw new Error(`Gagal mengunggah cases/${orderId}/${name} (HTTP ${put.status}).`);
      }
    }
    console.log(
      JSON.stringify(
        {
          orderId,
          casePackBytes: built.casePackBytes,
          summaryCounts: built.casePack.summaryCounts,
          paths: built.paths,
        },
        null,
        2,
      ),
    );
    return;
  }

  if (cmd === "run") {
    const orderId = argv[1];
    if (!orderId) throw new Error("Sebutkan <orderId>.");
    const rawVariant = flagValue(argv, "--varian");
    if (rawVariant !== "opus" && rawVariant !== "sonnet") {
      throw new Error("Wajib --varian opus atau --varian sonnet.");
    }
    const variant: VariantName = rawVariant;
    const isPay = argv.includes("--bayar");
    const rawLimit = flagValue(argv, "--batas-usd");
    let runLimitUsd: number | undefined;
    if (isPay) {
      if (!rawLimit) {
        throw new Error("Mode --bayar wajib menyertakan --batas-usd <angka>.");
      }
      const parsed = Number(rawLimit);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        throw new Error(`Nilai --batas-usd tidak valid: ${rawLimit}`);
      }
      runLimitUsd = parsed;
    } else if (rawLimit) {
      const parsed = Number(rawLimit);
      if (Number.isFinite(parsed) && parsed > 0) runLimitUsd = parsed;
    }

    const outcome = await runPocOrder({
      orderId,
      variant,
      mode: isPay ? "bayar" : "kering",
      runLimitUsd,
      allowRetryStep: argv.includes("--ulang-langkah"),
      r2,
      models: isPay ? createLiveModelClient() : undefined,
      cacheRoot,
    });
    console.log(JSON.stringify(outcome, null, 2));
    if (outcome.status === "tertahan_ragu" || outcome.status === "fallback_dasar") {
      process.exitCode = 1;
    }
    return;
  }

  if (cmd === "blind") {
    const batchName = argv[1];
    if (!batchName) throw new Error("Sebutkan <batchName>.");
    const candidates: Array<{ sourceLabel: string; r2Key: string }> = [];
    for (let i = 2; i < argv.length; i++) {
      if (argv[i] === "--item" && argv[i + 1]) {
        const pair = argv[i + 1];
        const eq = pair.indexOf("=");
        if (eq <= 0) throw new Error(`Format --item salah: ${pair}`);
        candidates.push({
          sourceLabel: pair.slice(0, eq),
          r2Key: pair.slice(eq + 1),
        });
        i += 1;
      }
    }
    if (!candidates.length) throw new Error("Wajib minimal satu --item <label=r2Key>.");
    const res = await createBlindPackage({
      r2,
      batchName,
      candidates,
      cacheRoot,
      startCodeChar: flagValue(argv, "--mulai") ?? "A",
    });
    // Never print blind-map source labels to stdout so blind review stays intact.
    console.log(
      JSON.stringify(
        {
          outDir: res.outDir,
          mapKey: res.mapKey,
          files: res.mapping.map((m) => `${m.code}.md`),
        },
        null,
        2,
      ),
    );
    return;
  }

  throw new Error(`Perintah tidak dikenal: ${cmd}`);
}
