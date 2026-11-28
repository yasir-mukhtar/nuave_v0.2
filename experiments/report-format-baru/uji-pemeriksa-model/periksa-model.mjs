// Uji pemeriksa: satu model memeriksa laporan terhadap fakta (klaim + tabel).
// usage: node periksa-model.mjs <model> <cara> <laporan.md> <keluaran.json> [effort]
//   cara: bagian   = satu panggilan per bagian laporan (unit bernomor), seperti pemeriksa Opus sekarang
//         utuh     = seluruh laporan dalam satu panggilan
//         keputusan = model Decision: satu pertanyaan pilihan per unit (bersih/ringan/serius/fatal)
// Semua lewat Cheaper Inference (CHEAPERINFERENCE_API_KEY). Aturan sama untuk semua model (aturan.txt).
import fs from "node:fs";

const [MODEL, CARA, laporanP, keluaran, EFFORT = "medium"] = process.argv.slice(2);
const API = "https://api.cheaperinference.com/v1";
const KEY = process.env.CHEAPERINFERENCE_API_KEY;
const DIR = new URL(".", import.meta.url).pathname;

const klaim = fs.readFileSync(`${DIR}fakta/klaim.md`, "utf8");
const tabel = fs.readFileSync(`${DIR}fakta/tabel.md`, "utf8").replace(/<!--[\s\S]*?-->/, "").replace(/@@(TB\d+)/g, "### Tabel $1");
const aturan = fs.readFileSync(`${DIR}aturan.txt`, "utf8");
const laporan = fs.readFileSync(laporanP, "utf8");

// --- pecah laporan menjadi bagian dan unit (sama dengan pemeriksa Opus) ---
const bagian = [];
let kini = { judul: "(pembuka)", unit: [] };
let n = 0;
for (const blok of laporan.split(/\n\s*\n/)) {
  const baris = blok.split("\n").filter((b) => b.trim() && !b.includes("{{TABEL:"));
  if (!baris.length) continue;
  if (/^##\s/.test(baris[0]) && !/^###/.test(baris[0])) {
    if (kini.unit.length) bagian.push(kini);
    kini = { judul: baris[0].replace(/^#+\s*/, ""), unit: [] };
  }
  let tampung = [];
  const lepas = () => { if (tampung.length) { kini.unit.push({ id: `U${++n}`, teks: tampung.join(" ") }); tampung = []; } };
  for (const b of baris) {
    if (/^\s*([-*]|\d+\.)\s/.test(b) || /^#/.test(b)) { lepas(); tampung.push(b.trim()); lepas(); }
    else tampung.push(b.trim());
  }
  lepas();
}
if (kini.unit.length) bagian.push(kini);
const semuaUnit = bagian.flatMap((b) => b.unit);

const FORMAT = `

Jawab HANYA dengan satu objek JSON, tanpa teks lain, dengan bentuk:
{"temuan":[{"unit":"U12","tingkat":"fatal|serius|ringan","kutipan":"...","alasan":"...","pengganti":"..."}]}
Kalau tidak ada masalah, jawab {"temuan":[]}.`;
const SISTEM = `${aturan}${FORMAT}\n\n# Daftar klaim\n\n${klaim}\n\n# Tabel (dibuat sistem)\n\n${tabel}`;

function ambilJSON(teks) {
  const t = teks.replace(/^```(json)?\s*|```\s*$/g, "").trim();
  try { return JSON.parse(t); } catch {}
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch {} }
  return null;
}

async function kirim(path, body) {
  for (let coba = 1; coba <= 3; coba++) {
    try {
      const r = await fetch(API + path, { method: "POST", headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json();
      if (j.error) throw new Error(JSON.stringify(j.error).slice(0, 300));
      return j;
    } catch (e) {
      if (coba === 3) throw e;
      await new Promise((s) => setTimeout(s, 4000 * coba));
    }
  }
}
const biayaDari = (j) => Number(j.usage?.cost ?? j.billing?.billed_cost_usd ?? 0);

async function chat(isi) {
  const body = { model: MODEL, max_tokens: 32000, messages: [{ role: "system", content: SISTEM }, { role: "user", content: isi }] };
  if (EFFORT !== "none") body.reasoning_effort = EFFORT;
  const j = await kirim("/chat/completions", body);
  const teks = j.choices?.[0]?.message?.content ?? "";
  const data = ambilJSON(teks);
  return { biaya: biayaDari(j), usage: j.usage, model: j.model, gagalUrai: !data, mentah: data ? undefined : teks.slice(0, 2000), temuan: data?.temuan ?? [] };
}

async function caraBagian() {
  const hasil = [];
  let i = 0;
  async function pekerja() {
    while (i < bagian.length) {
      const k = i++;
      const b = bagian[k];
      const isi = `Bagian ${k + 1} dari ${bagian.length}: ${b.judul}\n\n` + b.unit.map((u) => `[${u.id}] ${u.teks}`).join("\n\n");
      hasil[k] = { bagian: b.judul, unit: b.unit, ...(await chat(isi)) };
    }
  }
  await Promise.all([pekerja(), pekerja(), pekerja(), pekerja()]);
  return hasil;
}

async function caraUtuh() {
  const isi = "Seluruh laporan, dipecah per bagian dan unit bernomor:\n\n" + bagian.map((b, k) => `## Bagian ${k + 1}: ${b.judul}\n\n` + b.unit.map((u) => `[${u.id}] ${u.teks}`).join("\n\n")).join("\n\n");
  return [{ bagian: "(utuh)", unit: semuaUnit, ...(await chat(isi)) }];
}

async function caraKeputusan() {
  const input = `${aturan}\n\n# Daftar klaim\n\n${klaim}\n\n# Tabel (dibuat sistem)\n\n${tabel}\n\n# Laporan yang diperiksa, per unit\n\n` + semuaUnit.map((u) => `[${u.id}] ${u.teks}`).join("\n\n");
  const pilihan = [
    { value: "bersih", description: "tidak ada masalah, atau hanya penjelasan konsep umum" },
    { value: "ringan", description: "hanya masalah gaya" },
    { value: "serius", description: "penyamarataan, batas hilang, penilaian terlalu kuat, sebab atau saran tambahan, ramalan, klaim tentang pasien" },
    { value: "fatal", description: "angka, perbandingan, kutipan, tanggal, atau fakta tentang klinik yang salah, atau sumber tertukar" },
  ];
  const hasil = [];
  // dibagi per 40 unit agar satu permintaan tidak terlalu besar
  for (let a = 0; a < semuaUnit.length; a += 40) {
    const potong = semuaUnit.slice(a, a + 40);
    const j = await kirim("/decisions", {
      model: MODEL, input,
      questions: potong.map((u) => ({ type: "choice", name: u.id, instructions: `Menurut aturan pemeriksaan di atas, bagaimana tingkat masalah unit [${u.id}] terhadap daftar klaim dan tabel?`, choices: pilihan })),
    });
    const temuan = (j.answers ?? []).map((ans, k) => {
      const p = Object.fromEntries((ans.choices ?? ans.probabilities ?? []).map((c) => [c.value, c.probability]));
      return { unit: potong[k].id, tingkat: ans.value ?? ans.choice ?? "?", peluang: p, kutipan: "", alasan: "" };
    }).filter((t) => t.tingkat !== "bersih");
    hasil.push({ bagian: `unit ${a + 1}-${a + potong.length}`, unit: potong, biaya: biayaDari(j), usage: j.usage, model: j.model, contohJawaban: (j.answers ?? [])[0], temuan });
  }
  return hasil;
}

const t0 = Date.now();
const hasil = CARA === "bagian" ? await caraBagian() : CARA === "utuh" ? await caraUtuh() : await caraKeputusan();
const biaya = hasil.reduce((s, r) => s + (r.biaya || 0), 0);
const out = { model: MODEL, cara: CARA, effort: EFFORT, detik: (Date.now() - t0) / 1000, biaya, jumlahUnit: n, gagalUrai: hasil.filter((r) => r.gagalUrai).length, hasil };
fs.writeFileSync(keluaran, JSON.stringify(out, null, 1));
console.log(`${MODEL} ${CARA} ${EFFORT}: ${n} unit, ${hasil.reduce((s, r) => s + r.temuan.length, 0)} temuan, gagal urai ${out.gagalUrai}, USD ${biaya.toFixed(4)}, ${out.detik.toFixed(0)} detik`);
