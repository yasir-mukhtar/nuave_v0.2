import { writeFileSync } from "node:fs";
const auth = "Basic " + Buffer.from(`${process.env.DATAFORSEO_LOGIN}:${process.env.DATAFORSEO_PASSWORD}`).toString("base64");
const areas = [["Jakarta Selatan","-6.2615,106.8106,13z"],["Jakarta Barat","-6.1683,106.7589,13z"],["Jakarta Timur","-6.2250,106.9004,13z"],["Jakarta Utara","-6.1381,106.8636,13z"],["Jakarta Pusat","-6.1865,106.8341,14z"]];
let cost = 0; const all = [];
for (const [name, coord] of areas) {
  const res = await fetch("https://api.dataforseo.com/v3/serp/google/maps/live/advanced", { method: "POST", headers: { Authorization: auth, "Content-Type": "application/json" },
    body: JSON.stringify([{ keyword: "klinik gigi", location_coordinate: coord, language_code: "id", depth: 100 }]) });
  const j = await res.json(); cost += j.cost ?? 0;
  for (const it of j.tasks?.[0]?.result?.[0]?.items ?? []) all.push({ area: name, title: it.title, domain: it.domain, url: it.url, rating: it.rating?.value, reviews: it.rating?.votes_count, category: it.category, address: it.address, cid: it.cid });
}
writeFileSync("maps.json", JSON.stringify(all, null, 1));
console.log("cost", cost.toFixed(4), "items", all.length);
