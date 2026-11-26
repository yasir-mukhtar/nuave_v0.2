// Ide 2: Opus menulis draf datar -> GLM menulis ulang per unit -> Opus memeriksa pasangan.
// usage: node ide2.mjs <folder-v3>
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import Anthropic from "@anthropic-ai/sdk";
const d = process.argv[2];
const klaim = fs.readFileSync(`${d}/klaim.md`, "utf8");
const tabel = fs.readFileSync(`${d}/tabel.md`, "utf8").replace(/<!--[\s\S]*?-->/, "").replace(/@@(TB\d+)/g, "### Tabel $1");
const ws = process.env.NUAVE_ANTHROPIC_WORKSPACE_ID?.trim();
const client = new Anthropic({ apiKey: process.env.NUAVE_ANTHROPIC_API_KEY, baseURL: "https://api.anthropic.com", ...(ws ? { defaultHeaders: { "anthropic-workspace-id": ws } } : {}) });
let biaya = 0;
const harga = (u) => (u.input_tokens * 4 + (u.cache_read_input_tokens ?? 0) * 0.2 + (u.cache_creation_input_tokens ?? 0) * 5 + u.output_tokens * 20) / 1e6;
async function opus(system, user, schema) {
  const r = await client.beta.messages.create({ model: "claude-opus-5-5", max_tokens: 16000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
    system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
    output_config: { effort: "medium", ...(schema ? { format: { type: "json_schema", schema } } : {}) },
    messages: [{ role: "user", content: user }] });
  if (r.stop_reason === "refusal") throw new Error("ditolak");
  biaya += harga(r.usage);
  return r.content.filter((c) => c.type === "text").map((c) => c.text).join("");
}
function glm(prompt) {
  fs.writeFileSync(`${d}/ide2-glm.req.json`, JSON.stringify({ model: "glm-5.3-flash", messages: [{ role: "user", content: prompt }], max_tokens: 16000, reasoning_effort: "medium" }));
  const out = execFileSync("curl", ["-sS", "--max-time", "900", "https://api.cheaperinference.com/v1/chat/completions", "-H", "Content-Type: application/json", "-H", `Authorization: Bearer ${process.env.CHEAPERINFERENCE_API_KEY}`, "--data-binary", `@${d}/ide2-glm.req.json`], { maxBuffer: 1e8 }).toString();
  const j = JSON.parse(out); biaya += j.usage?.cost ?? 0; return j.choices[0].message.content;
}
// 1. draf datar
const sumber = `# Daftar klaim\n\n${klaim}\n\n# Tabel\n\n${tabel}`;
const drafA = await opus(`Anda menulis draf laporan yang akurat dan datar dari sumber berikut. Setiap kalimat pendek, satu fakta per kalimat, sumber selalu disebut (ChatGPT atau ringkasan AI Google), batas "pertanyaan tanpa nama" dipertahankan, tanpa sebab, saran, atau ramalan yang tidak ada di sumber. Jangan memakai titik dua di dalam kalimat (boleh untuk mengantar daftar butir) dan jangan memakai tanda pisah panjang. Bahasa Indonesia, sapa pembaca "Anda", sebut Nuave "kami". Abaikan S9 karena masih menunggu keputusan.\n\n${sumber}`,
`Tulis dua bagian saja, dalam Markdown:\n1. Bagian "## [judul berupa kesimpulan]" tentang harga dan cicilan (makna S7), diakhiri paragraf "**Artinya buat Anda.**" 2 sampai 3 kalimat. Jelaskan ringkasan AI Google dan marketplace kesehatan saat pertama muncul.\n2. "### Lampiran A. Teks untuk halaman Asuransi": catatan miring bahwa daftar dibaca dari gambar dan harus dicocokkan dengan tim kerja sama asuransi, kalimat situs persis, daftar nama mitra dari gambar sebagai butir, satu kalimat bahwa untuk halaman cabang hanya mitra yang dikonfirmasi berlaku di cabang itu yang dicantumkan, lalu "**Cara memeriksa:**" dua butir tanpa janji hasil.\nTulis isinya saja.`);
fs.writeFileSync(`${d}/ide2-drafA.md`, drafA);
// 2. pecah per unit (baris tidak kosong), lalu GLM menulis ulang
const unit = drafA.split("\n").filter((l) => l.trim());
const nomor = unit.map((u, i) => `[${i + 1}] ${u}`).join("\n");
const hasilGlm = glm(`Tulis ulang setiap baris bernomor di bawah dengan gaya bahasa Indonesia yang lebih mengalir dan enak dibaca, untuk pemilik klinik gigi yang sibuk.\n\nAturan:\n- Pertahankan nomor. Satu nomor masuk, satu nomor keluar. Satu baris boleh menjadi dua kalimat pendek.\n- Makna harus sama persis. Jangan menambah atau membuang fakta, angka, batas, sumber, sebab, saran, atau penilaian.\n- Angka, nama, dan teks dalam tanda petik disalin persis.\n- Pertahankan penanda Markdown di awal baris (#, -, *, **) dan baris daftar nama mitra jangan diubah.\n- Gaya: satu poin per kalimat pendek, kata sambung yang pas, tanpa titik dua di dalam kalimat, tanpa tanda pisah panjang.\n\nKeluarkan hanya baris bernomor.\n\n${nomor}`);
fs.writeFileSync(`${d}/ide2-glm-raw.md`, hasilGlm);
const B = {}; for (const m of hasilGlm.matchAll(/^\[(\d+)\]\s?(.*)$/gm)) B[+m[1]] = m[2];
// 3. Opus memeriksa pasangan
const pasangan = unit.map((a, i) => ({ no: i + 1, a, b: B[i + 1] ?? "(hilang)" }));
const skema = { type: "object", additionalProperties: false, required: ["hasil"], properties: { hasil: { type: "array", items: { type: "object", additionalProperties: false, required: ["no", "sama", "alasan"], properties: { no: { type: "integer" }, sama: { type: "boolean" }, alasan: { type: "string" } } } } } };
const cek = JSON.parse(await opus("Anda membandingkan pasangan kalimat. A adalah versi yang sudah diperiksa. B adalah tulisan ulang. Untuk setiap pasangan, tentukan apakah makna B sama persis dengan A, yaitu tidak ada fakta, angka, sumber, batas, sebab, saran, penilaian, atau kekuatan klaim yang ditambah, dibuang, atau diubah. Perbedaan gaya, urutan kata, atau pemecahan kalimat boleh. Jawab untuk setiap nomor.",
  pasangan.map((p) => `[${p.no}]\nA: ${p.a}\nB: ${p.b}`).join("\n\n"), skema));
const beda = new Set(cek.hasil.filter((h) => !h.sama).map((h) => h.no));
const final = pasangan.map((p) => (beda.has(p.no) || p.b === "(hilang)" ? p.a : p.b));
// rapikan baris kosong: kembalikan pemisah paragraf mengikuti draf A
let out = ""; let k = 0;
for (const l of drafA.split("\n")) { out += l.trim() ? final[k++] + "\n" : "\n"; }
fs.writeFileSync(`${d}/ide2-final.md`, out);
fs.writeFileSync(`${d}/ide2-cek-pasangan.json`, JSON.stringify({ biaya, beda: [...beda], cek: cek.hasil, pasangan }, null, 1));
console.log(`unit ${unit.length}, dikembalikan ke A: ${beda.size} (${[...beda].join(",")}), biaya USD ${biaya.toFixed(3)}`);
