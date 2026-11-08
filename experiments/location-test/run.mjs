// One-off test: does Google's AI Overview pick a random Indonesian city when
// asked from "Indonesia" (2360), and does asking from Jakarta (1007716) or
// writing "online" questions change that? One business per config file.
//
//   node experiments/location-test/run.mjs experiments/location-test/masryef.json
//   node experiments/location-test/run.mjs experiments/location-test/sozo.json
//
// Needs DATAFORSEO_LOGIN / DATAFORSEO_PASSWORD. Stops before any paid call
// once the run has spent RUN_LIMIT_USD. Raw answers go to RAW_DIR (outside
// the repository: they hold other businesses' phone numbers); only the AI
// Overview text, phone numbers removed, is saved as results-<name>.json.
//
// With RETRY_FAILED=1, only the checks that failed in the saved results are
// asked again, and their rows are replaced.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const API = "https://api.dataforseo.com/v3";
const RUN_LIMIT_USD = 0.3;

const configPath = process.argv[2];
if (!configPath) {
  console.error("Usage: node run.mjs <config.json>");
  process.exit(1);
}
const config = JSON.parse(await readFile(configPath, "utf8"));
const name = basename(configPath, ".json");
const RAW_DIR = join(process.env.RAW_DIR ?? "/tmp/location-test-raw", name);
const OUT = join(HERE, `results-${name}.json`);
const OWN = config.ownNames.map((n) => n.toLowerCase());

const { DATAFORSEO_LOGIN: login, DATAFORSEO_PASSWORD: password } = process.env;
if (!login || !password) {
  console.error("DATAFORSEO_LOGIN / DATAFORSEO_PASSWORD are not set.");
  process.exit(1);
}
const auth = "Basic " + Buffer.from(`${login}:${password}`).toString("base64");

const RUNS = [
  { id: "indonesia-1", label: "Indonesia (1)", code: 2360 },
  { id: "indonesia-2", label: "Indonesia (2)", code: 2360 },
  { id: "jakarta", label: "Jakarta", code: 1007716 },
];

// City names to look for in the answers: every city in the place snapshot,
// minus place names that are also everyday words ("negara", "sumber",
// "batu", "metro", "salam") and would be counted by mistake.
const snapshot = JSON.parse(
  await readFile(join(HERE, "../../src/lib/discovery/places-id.json"), "utf8"),
);
const NOT_CITIES = new Set(["negara", "sumber", "batu", "metro", "salam"]);
const EXTRA = [
  "Jabodetabek",
  "Jawa Barat",
  "Jawa Timur",
  "Jawa Tengah",
  "Bali",
  "Sumatera",
  "Kalimantan",
  "Sulawesi",
];
const CITY_NAMES = [
  ...new Set([...snapshot.places.map((p) => p.display), ...EXTRA]),
].filter((n) => n.length >= 4 && !NOT_CITIES.has(n.toLowerCase()));

const plain = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
function citiesIn(text) {
  const words = ` ${plain(text)} `;
  return CITY_NAMES.filter((city) => words.includes(` ${plain(city)} `));
}

const stripPhones = (s) =>
  s.replace(/(\+?\d[\d\s().-]{7,}\d)/g, "[nomor dihapus]");

let spent = 0;
async function serp(keyword, code) {
  if (spent >= RUN_LIMIT_USD) return { skipped: true };
  const res = await fetch(API + "/serp/google/organic/live/advanced", {
    method: "POST",
    headers: { Authorization: auth, "Content-Type": "application/json" },
    body: JSON.stringify([
      {
        keyword,
        location_code: code,
        language_code: "id",
        device: "mobile",
        load_async_ai_overview: true,
      },
    ]),
  });
  const json = await res.json().catch(() => ({ status_code: res.status }));
  spent += Number(json?.cost ?? 0);
  return json;
}

function readAnswer(json) {
  const task = json?.tasks?.[0];
  const items = task?.result?.[0]?.items ?? [];
  const aio = items.find((i) => i.type === "ai_overview");
  let text = "";
  const refs = new Set();
  if (aio) {
    text =
      (aio.markdown ?? "").trim() ||
      (aio.items ?? [])
        .map((e) => e.markdown || e.text || "")
        .filter(Boolean)
        .join("\n\n");
    const walk = (n) => {
      if (!n || typeof n !== "object") return;
      if (n.type === "ai_overview_reference" && n.url) refs.add(n.url);
      Object.values(n).forEach(walk);
    };
    walk(aio);
  }
  const localPack = items
    .filter((i) => i.type === "local_pack")
    .map((i) => i.title)
    .filter(Boolean);
  const organic = items
    .filter((i) => i.type === "organic")
    .map((i) => i.domain)
    .filter(Boolean);
  const pageText = JSON.stringify(items).toLowerCase();
  const lower = text.toLowerCase();
  return {
    status: task?.status_code ?? json?.status_code,
    statusMessage: task?.status_message ?? json?.status_message,
    aioShown: Boolean(aio && text),
    text: stripPhones(text),
    references: [...refs],
    citiesInAio: citiesIn(text),
    localPack,
    organic: organic.slice(0, 10),
    ownInAio: OWN.some(
      (o) => lower.includes(o) || [...refs].some((r) => r.includes(o)),
    ),
    ownOnPage: OWN.some((o) => pageText.includes(o)),
  };
}

const previous =
  process.env.RETRY_FAILED === "1"
    ? JSON.parse(await readFile(OUT, "utf8"))
    : null;
const failed = new Set(
  (previous?.rows ?? [])
    .filter((r) => r.status !== 20000)
    .map((r) => `${r.q} ${r.run}`),
);

await mkdir(RAW_DIR, { recursive: true });
const rows = [];
for (const q of config.questions) {
  for (const run of RUNS) {
    const key = `${q.id} ${run.id}`;
    if (previous && !failed.has(key)) {
      rows.push(previous.rows.find((r) => `${r.q} ${r.run}` === key));
      continue;
    }
    const json = await serp(q.text, run.code);
    if (json.skipped) {
      rows.push({ q: q.id, run: run.id, skipped: true });
      continue;
    }
    await writeFile(
      join(RAW_DIR, `${q.id}-${run.id}.json`),
      JSON.stringify(json, null, 2),
    );
    const a = readAnswer(json);
    rows.push({
      q: q.id,
      style: q.style,
      question: q.text,
      run: run.id,
      place: run.label,
      ...a,
    });
    console.log(
      `${q.id} ${run.id.padEnd(12)} status=${a.status} aio=${a.aioShown} cities=[${a.citiesInAio.join(", ")}] localPack=${a.localPack.length} own=${a.ownInAio}/${a.ownOnPage}`,
    );
  }
}

await writeFile(
  OUT,
  JSON.stringify(
    {
      business: config.business,
      ranAt: new Date().toISOString(),
      spentUsd: (previous?.spentUsd ?? 0) + spent,
      rows,
    },
    null,
    2,
  ),
);
console.log(`\nSpent USD ${spent.toFixed(4)} this run. Saved ${OUT}`);
