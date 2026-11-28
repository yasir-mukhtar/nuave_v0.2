// Putaran 2: menguji CARA pemeriksaan.
// usage:
//   node periksa-cara.mjs aturan <tambahan.txt> <model> <keluaran.json>
//        Pemeriksa chat per bagian, aturan dasar + tambahan (daftar periksa / arah balik / gabung).
//   node periksa-cara.mjs keputusan <model-decision> <keluaran.json>
//        Model Decision per bagian: satu pertanyaan ya/tidak per unit ("ada salah fatal atau serius?").
//   node periksa-cara.mjs saring <ambang> <suara> <tambahan.txt|-> <model> <keluaran.json> <decision1.json> [decision2.json ...]
//        Unit ditandai bila sedikitnya <suara> model Decision memberi peluang >= <ambang>.
//        Lalu model chat menilai ulang HANYA unit yang ditandai (per bagian, dengan seluruh bagian sebagai konteks).
import fs from "node:fs";

const API = "https://api.cheaperinference.com/v1";
const KEY = process.env.CHEAPERINFERENCE_API_KEY;
const DIR = new URL(".", import.meta.url).pathname;
// SET=<folder> memakai fakta/ dan laporan-jebakan.md dari folder set lain (mis. set-lentera).
const SET = process.env.SET ? process.env.SET.replace(/\/?$/, "/") : DIR;
const klaim = fs.readFileSync(`${SET}fakta/klaim.md`, "utf8");
const tabel = fs.readFileSync(`${SET}fakta/tabel.md`, "utf8").replace(/<!--[\s\S]*?-->/, "").replace(/@@(TB\d+)/g, "### Tabel $1");
const aturanDasar = fs.readFileSync(`${DIR}aturan.txt`, "utf8");
const laporan = fs.readFileSync(`${SET}laporan-jebakan.md`, "utf8");

const bagian = [];
{
  let kini = { judul: "(pembuka)", unit: [] };
  let n = 0;
  for (const blok of laporan.split(/\n\s*\n/)) {
    const baris = blok.split("\n").filter((b) => b.trim() && !b.includes("{{TABEL:") && !/^\s*\|/.test(b));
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
}
const jumlahUnit = bagian.reduce((s, b) => s + b.unit.length, 0);
const teksBagian = (b, k) => `Bagian ${k + 1} dari ${bagian.length}: ${b.judul}\n\n` + b.unit.map((u) => `[${u.id}] ${u.teks}`).join("\n\n");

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
function ambilJSON(teks) {
  const t = teks.replace(/^```(json)?\s*|```\s*$/g, "").trim();
  try { return JSON.parse(t); } catch {}
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch {} }
  return null;
}
const FORMAT = `

Jawab HANYA dengan satu objek JSON, tanpa teks lain, dengan bentuk:
{"temuan":[{"unit":"U12","tingkat":"fatal|serius|ringan","kutipan":"...","alasan":"...","pengganti":"..."}]}
Kalau tidak ada masalah, jawab {"temuan":[]}.`;
const sistemChat = (tambahan) => `${aturanDasar}${tambahan}${FORMAT}\n\n# Daftar klaim\n\n${klaim}\n\n# Tabel (dibuat sistem)\n\n${tabel}`;

async function chat(model, sistem, isi) {
  const j = await kirim("/chat/completions", { model, max_tokens: 32000, reasoning_effort: "medium", messages: [{ role: "system", content: sistem }, { role: "user", content: isi }] });
  const data = ambilJSON(j.choices?.[0]?.message?.content ?? "");
  return { biaya: biayaDari(j), gagalUrai: !data, temuan: data?.temuan ?? [] };
}

async function perBagian(fn) {
  const hasil = [];
  let i = 0;
  async function pekerja() { while (i < bagian.length) { const k = i++; hasil[k] = { bagian: bagian[k].judul, unit: bagian[k].unit, ...(await fn(bagian[k], k)) }; } }
  await Promise.all([pekerja(), pekerja(), pekerja(), pekerja()]);
  return hasil;
}

const [MODE, ...arg] = process.argv.slice(2);
const t0 = Date.now();
let out;

if (MODE === "aturan") {
  const [tambahanP, model, keluaran] = arg;
  const sistem = sistemChat(fs.readFileSync(tambahanP, "utf8"));
  const hasil = await perBagian((b, k) => chat(model, sistem, teksBagian(b, k)));
  out = { keluaran, model, cara: `bagian+${tambahanP.replace(/^.*aturan-|\.txt$/g, "")}`, hasil };
} else if (MODE === "keputusan") {
  const [model, keluaran] = arg;
  const konteks = `${aturanDasar}\n\n# Daftar klaim\n\n${klaim}\n\n# Tabel (dibuat sistem)\n\n${tabel}\n\n# Bagian laporan yang diperiksa\n\n`;
  const hasil = await perBagian(async (b, k) => {
    const j = await kirim("/decisions", {
      model, input: konteks + teksBagian(b, k),
      questions: b.unit.map((u) => ({ type: "predicate", name: u.id, instructions: `Menurut aturan pemeriksaan di atas, apakah unit [${u.id}] mengandung salah fatal atau serius terhadap daftar klaim dan tabel?` })),
    });
    const temuan = b.unit.map((u, x) => {
      const p = j.answers?.[x]?.probability ?? 0;
      return { unit: u.id, tingkat: p >= 0.5 ? "serius" : "bersih", peluang: { fatal: p }, kutipan: "", alasan: "" };
    });
    return { biaya: biayaDari(j), gagalUrai: (j.answers ?? []).some((a) => a.type === "refusal"), temuan };
  });
  out = { keluaran, model, cara: "keputusan-bagian", hasil };
} else if (MODE === "saring") {
  const [ambangS, suaraS, tambahanP, model, keluaran, ...decisionP] = arg;
  const ambang = Number(ambangS), suara = Number(suaraS);
  const peluang = {}; // unit -> jumlah model yang menandai
  for (const p of decisionP) for (const h of JSON.parse(fs.readFileSync(p, "utf8")).hasil) for (const t of h.temuan) if (((t.peluang?.fatal ?? 0) + (t.peluang?.serius ?? 0)) >= ambang) peluang[t.unit] = (peluang[t.unit] ?? 0) + 1;
  const ditandai = new Set(Object.keys(peluang).filter((u) => peluang[u] >= suara));
  const sistem = sistemChat(tambahanP === "-" ? "" : fs.readFileSync(tambahanP, "utf8"));
  const hasil = await perBagian(async (b, k) => {
    const sasaran = b.unit.filter((u) => ditandai.has(u.id)).map((u) => u.id);
    if (!sasaran.length) return { biaya: 0, gagalUrai: false, temuan: [], sasaran };
    const isi = teksBagian(b, k) + `\n\nPenyaring otomatis menandai unit berikut sebagai mungkin bermasalah: ${sasaran.join(", ")}. Penyaring itu sering salah menandai kalimat yang benar. Nilai HANYA unit-unit itu, dan laporkan hanya yang memang bermasalah.`;
    const r = await chat(model, sistem, isi);
    return { ...r, sasaran, temuan: r.temuan.filter((t) => sasaran.includes(t.unit)) };
  });
  out = { keluaran, model, cara: `saring(a${ambang},s${suara},${decisionP.length} model)+${tambahanP === "-" ? "dasar" : tambahanP.replace(/^.*aturan-|\.txt$/g, "")}`, ditandai: ditandai.size, hasil };
} else {
  throw new Error("mode tidak dikenal");
}

out.detik = (Date.now() - t0) / 1000;
out.biaya = out.hasil.reduce((s, r) => s + (r.biaya || 0), 0);
out.jumlahUnit = jumlahUnit;
out.gagalUrai = out.hasil.filter((r) => r.gagalUrai).length;
out.effort = "medium";
fs.writeFileSync(out.keluaran, JSON.stringify(out, null, 1));
console.log(`${out.model} ${out.cara}: ${out.hasil.reduce((s, r) => s + r.temuan.filter((t) => t.tingkat === "fatal" || t.tingkat === "serius").length, 0)} temuan berat${out.ditandai != null ? `, ${out.ditandai} unit disaring` : ""}, gagal ${out.gagalUrai}, USD ${out.biaya.toFixed(4)}, ${out.detik.toFixed(0)} detik`);
