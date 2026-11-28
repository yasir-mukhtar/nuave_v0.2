// Menilai hasil periksa-model.mjs terhadap kunci jebakan.
// usage: node nilai.mjs <hasil.json> [hasil2.json ...]
//   Tertangkap = ada temuan fatal atau serius di unit tempat jebakan ditanam.
//   Alarm palsu = temuan fatal atau serius di unit yang tidak berisi jebakan (dibaca manual sesudahnya).
import fs from "node:fs";
const DIR = new URL(".", import.meta.url).pathname;
const SET = process.env.SET ? process.env.SET.replace(/\/?$/, "/") : DIR;
const kunci = JSON.parse(fs.readFileSync(`${SET}kunci.json`, "utf8"));
const baris = [];
for (const p of process.argv.slice(2)) {
  const r = JSON.parse(fs.readFileSync(p, "utf8"));
  const units = r.hasil.flatMap((h) => h.unit);
  const unitJebakan = {};
  for (const k of kunci) {
    const u = units.find((x) => x.teks.includes(k.kutipan));
    if (!u) throw new Error(`kutipan ${k.id} tidak ditemukan di unit mana pun`);
    unitJebakan[u.id] = k;
  }
  // Untuk model Decision, AMBANG (mis. 0.7) memakai peluang serius+fatal, bukan pilihan teratas.
  const ambang = process.env.AMBANG ? Number(process.env.AMBANG) : null;
  const berat = (t) => (ambang != null && t.peluang ? (t.peluang.serius ?? 0) + (t.peluang.fatal ?? 0) >= ambang : t.tingkat === "fatal" || t.tingkat === "serius");
  const temuan = r.hasil.flatMap((h) => h.temuan).filter(berat);
  const ditandai = new Set(temuan.map((t) => t.unit));
  const tangkap = kunci.filter((k) => Object.entries(unitJebakan).some(([u, kk]) => kk.id === k.id && ditandai.has(u)));
  const palsuUnit = [...ditandai].filter((u) => !unitJebakan[u]);
  const lewat = kunci.filter((k) => !tangkap.includes(k)).map((k) => k.id);
  const f = (tk) => `${tangkap.filter((k) => k.tingkat === tk).length}/${kunci.filter((k) => k.tingkat === tk).length}`;
  baris.push({ berkas: p.split("/").pop(), model: r.model, cara: r.cara, effort: r.effort, fatal: f("fatal"), serius: f("serius"), total: `${tangkap.length}/${kunci.length}`, alarmPalsu: palsuUnit.length, gagalUrai: r.gagalUrai, biaya: r.biaya.toFixed(4), detik: Math.round(r.detik), terlewat: lewat.join(" ") });
  if (process.env.PALSU) for (const t of temuan.filter((t) => !unitJebakan[t.unit])) console.log(`  [${r.model}] ${t.tingkat} ${t.unit}: ${(units.find((u) => u.id === t.unit)?.teks ?? "").slice(0, 120)} | ${(t.alasan ?? "").slice(0, 160)}`);
}
console.table(baris);
