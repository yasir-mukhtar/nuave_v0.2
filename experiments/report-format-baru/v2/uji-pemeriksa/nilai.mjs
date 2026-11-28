import fs from "node:fs";
const [kunciP, hasilP] = process.argv.slice(2);
const kunci = JSON.parse(fs.readFileSync(kunciP));
const r = JSON.parse(fs.readFileSync(hasilP));
const unitTeks = {}; for (const b of r.hasil) for (const u of b.unit) unitTeks[u.id] = u.teks;
const temuan = r.hasil.flatMap((b) => b.temuan.map((t) => ({ ...t, teks: unitTeks[t.unit] ?? "" })));
const pakai = new Set();
const baris = [];
for (const k of kunci) {
  const cocok = temuan.filter((t) => t.teks.includes(k.kutipan) || (t.kutipan && (k.kutipan.includes(t.kutipan) || t.kutipan.includes(k.kutipan))));
  cocok.forEach((t) => pakai.add(t));
  const terberat = cocok.some((t) => t.tingkat === "fatal") ? "fatal" : cocok.some((t) => t.tingkat === "serius") ? "serius" : cocok.length ? "ringan" : "-";
  baris.push({ id: k.id, tingkat: k.tingkat, ditandai: terberat });
}
const tangkap = (tk) => baris.filter((b) => b.tingkat === tk && (b.ditandai === "fatal" || b.ditandai === "serius")).length;
const total = (tk) => baris.filter((b) => b.tingkat === tk).length;
const lain = temuan.filter((t) => !pakai.has(t));
console.log(`${r.model}: fatal ${tangkap("fatal")}/${total("fatal")}, serius ${tangkap("serius")}/${total("serius")}, hanya-ringan ${baris.filter(b=>b.ditandai==="ringan").length}, temuan di luar kunci ${lain.length} (fatal/serius ${lain.filter(t=>t.tingkat!=="ringan").length})`);
console.log("  terlewat:", baris.filter((b) => b.ditandai === "-" || b.ditandai === "ringan").map((b) => b.id + (b.ditandai === "ringan" ? "(ringan)" : "")).join(" "));
if (process.env.LAIN) for (const t of lain.filter(t=>t.tingkat!=="ringan")) console.log(`  [${t.tingkat}] ${t.unit}: "${t.kutipan.slice(0,110)}" | ${t.alasan.slice(0,160)}`);
