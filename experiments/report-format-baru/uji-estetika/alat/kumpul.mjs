// Collect ChatGPT (real app, via DataForSEO scraper) and Google (mobile, Central Jakarta) answers.
// Usage: node kumpul.mjs chatgpt|google
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
const auth = "Basic " + Buffer.from(`${process.env.DATAFORSEO_LOGIN}:${process.env.DATAFORSEO_PASSWORD}`).toString("base64");
const API = "https://api.dataforseo.com/v3";
const LIMIT = Number(process.env.LIMIT_USD ?? 12);
const Q = JSON.parse(readFileSync("pertanyaan.json", "utf8"));
const stage = process.argv[2];
mkdirSync(`raw/${stage}`, { recursive: true });
let spent = 0;
async function post(path, body) {
  for (let a = 0; a < 3; a++) {
    try {
      const r = await fetch(API + path, { method: "POST", headers: { Authorization: auth, "Content-Type": "application/json" }, body: JSON.stringify([body]) });
      const j = await r.json(); spent += Number(j.cost ?? 0);
      if (j.tasks?.[0]?.status_code === 20000) return j;
      console.log("retry", path, j.tasks?.[0]?.status_code, j.tasks?.[0]?.status_message);
    } catch (e) { console.log("err", e.message); }
    await new Promise((r) => setTimeout(r, 5000));
  }
  return null;
}
const jobs = [];
for (const q of Q) {
  const n = stage === "chatgpt" ? (q.bernama ? 2 : 3) : 3;
  for (let i = 1; i <= n; i++) jobs.push({ ...q, i });
}
async function run(job) {
  const file = `raw/${stage}/${job.kode}-${job.i}.json`;
  if (existsSync(file)) return;
  if (spent >= LIMIT) { console.log("LIMIT reached, skip", file); return; }
  const t0 = Date.now();
  const j = stage === "chatgpt"
    ? await post("/ai_optimization/chat_gpt/llm_scraper/live/advanced", { keyword: job.q, location_code: 2360, language_code: "id", force_web_search: true })
    : await post("/serp/google/organic/live/advanced", { keyword: job.q, location_code: 9072594, language_code: "id", device: "mobile", os: "android", load_async_ai_overview: true, depth: 10 });
  if (j) writeFileSync(file, JSON.stringify({ kode: job.kode, ulang: job.i, q: job.q, waktu: new Date().toISOString(), detik: (Date.now() - t0) / 1000, hasil: j.tasks[0].result?.[0] ?? null, cost: j.cost }));
  console.log(file, j ? "ok" : "FAILED", ((Date.now() - t0) / 1000).toFixed(0) + "s", "spent", spent.toFixed(3));
}
const POOL = stage === "chatgpt" ? 5 : 3;
let k = 0;
await Promise.all(Array.from({ length: POOL }, async () => { while (k < jobs.length) await run(jobs[k++]); }));
console.log("DONE", stage, "spent", spent.toFixed(3));
