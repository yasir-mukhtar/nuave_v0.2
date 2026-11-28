// Pemeriksa per paragraf (uji 26 November 2026).
// usage: node periksa.mjs <folder-bahan> <tulisan.md> <keluaran.json> [model]
// folder-bahan berisi klaim.md dan tabel.md. Model bawaan claude-opus-5-5.
import fs from "node:fs";
import Anthropic from "@anthropic-ai/sdk";

const [bahan, tulisanPath, keluaran, modelArg] = process.argv.slice(2);
const MODEL = modelArg ?? "claude-opus-5-5";
const HARGA = { "claude-opus-5-5": { in: 4, out: 20, read: 0.2 }, "claude-sonnet-5-5": { in: 2, out: 10, read: 0.1 } };

const klaim = fs.readFileSync(`${bahan}/klaim.md`, "utf8");
const tabel = fs.readFileSync(`${bahan}/tabel.md`, "utf8").replace(/<!--[\s\S]*?-->/, "").replace(/@@(TB\d+)/g, "### Tabel $1");
const tulisan = fs.readFileSync(tulisanPath, "utf8");

// --- pecah tulisan menjadi bagian dan unit ---
const bagian = [];
let kini = { judul: "(pembuka)", unit: [] };
let n = 0;
for (const blok of tulisan.split(/\n\s*\n/)) {
  const baris = blok.split("\n").filter((b) => b.trim() && !b.includes("{{TABEL:"));
  if (!baris.length) continue;
  if (/^##\s/.test(baris[0]) && !/^###/.test(baris[0])) {
    if (kini.unit.length) bagian.push(kini);
    kini = { judul: baris[0].replace(/^#+\s*/, ""), unit: [] };
  }
  // butir daftar dipisah satu per unit; baris lain dalam blok digabung
  let tampung = [];
  const lepas = () => { if (tampung.length) { kini.unit.push({ id: `U${++n}`, teks: tampung.join(" ") }); tampung = []; } };
  for (const b of baris) {
    if (/^\s*([-*]|\d+\.)\s/.test(b) || /^#/.test(b)) { lepas(); tampung.push(b.trim()); lepas(); }
    else tampung.push(b.trim());
  }
  lepas();
}
if (kini.unit.length) bagian.push(kini);

const ATURAN = `Anda pemeriksa fakta untuk laporan Nuave, laporan berbayar untuk pemilik klinik gigi di Indonesia. Satu-satunya sumber fakta adalah daftar klaim dan tabel di bawah. Anda akan menerima satu bagian laporan yang sudah dipecah menjadi unit bernomor. Nilai setiap unit sendiri-sendiri terhadap sumber.

Laporkan hanya unit yang bermasalah. Untuk tiap masalah, pilih satu tingkat.
- fatal. Salah tentang klinik itu sendiri (cabang, alamat, harga, status di situs lain), angka atau satuan yang salah, perbandingan angka yang salah, kutipan yang tidak persis atau disajikan seolah kutipan padahal bukan, atau sumber yang tertukar (misalnya hasil ChatGPT ditulis sebagai hasil Google, atau hasil pertanyaan tanpa nama dipakai untuk pertanyaan yang menyebut nama).
- serius. Penyamarataan yang menghilangkan batas atau pengecualian yang ada di klaim (misalnya "Google" padahal hanya ringkasan AI Google, atau tanpa batas "pertanyaan tanpa nama"), penilaian yang dibuat lebih kuat dari kekuatan klaimnya, sebab atau saran yang tidak ada di klaim, ramalan, klaim tentang pikiran atau perilaku pasien yang tidak diukur, atau klaim tentang data yang tidak ada.
- ringan. Gaya, kalimat janggal, istilah teknis yang belum dijelaskan saat pertama muncul.

Yang BUKAN salah:
- Penjelasan konsep umum untuk pembaca awam, seperti "bot membaca teks, bukan tulisan di dalam gambar" atau "JavaScript adalah kode yang membuat halaman tampil interaktif".
- Kata lazim seperti rating, ulasan, cashless, paylater, scaling, behel, caption.
- Parafrase yang maknanya sama persis dengan klaim atau dengan bagian "Kesimpulan yang sudah disetujui".
- Gaya bertanya kepada pembaca, seperti "Jadi bagaimana posisi Anda saat ini?".
- Isian dalam kurung siku di lampiran.

Bandingkan setiap angka dengan satuannya. Perhatikan bagian "Jangan disimpulkan" di daftar klaim. Jawab dalam bahasa Indonesia. Kutipan harus disalin persis dari unit.

# Daftar klaim

${klaim}

# Tabel (dibuat sistem)

${tabel}`;

const SKEMA = {
  type: "object",
  additionalProperties: false,
  required: ["temuan"],
  properties: {
    temuan: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["unit", "tingkat", "kutipan", "alasan", "pengganti"],
        properties: {
          unit: { type: "string" },
          tingkat: { type: "string", enum: ["fatal", "serius", "ringan"] },
          kutipan: { type: "string" },
          alasan: { type: "string" },
          pengganti: { type: "string" },
        },
      },
    },
  },
};

const workspace = process.env.NUAVE_ANTHROPIC_WORKSPACE_ID?.trim();
const client = new Anthropic({
  apiKey: process.env.NUAVE_ANTHROPIC_API_KEY,
  // Sesi ini punya ANTHROPIC_BASE_URL sendiri; panggilan ini harus ke API resmi.
  baseURL: "https://api.anthropic.com",
  ...(workspace ? { defaultHeaders: { "anthropic-workspace-id": workspace } } : {}),
});

async function periksaBagian(b, idx) {
  const isi = `Bagian ${idx + 1} dari ${bagian.length}: ${b.judul}\n\n` + b.unit.map((u) => `[${u.id}] ${u.teks}`).join("\n\n");
  const res = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: [{ type: "text", text: ATURAN, cache_control: { type: "ephemeral" } }],
    output_config: { effort: "medium", format: { type: "json_schema", schema: SKEMA } },
    messages: [{ role: "user", content: isi }],
  });
  if (res.stop_reason === "refusal") throw new Error(`ditolak di bagian ${idx + 1}`);
  const teks = res.content.filter((c) => c.type === "text").map((c) => c.text).join("");
  const u = res.usage;
  const h = HARGA[MODEL];
  const biaya = (u.input_tokens * h.in + (u.cache_read_input_tokens ?? 0) * h.read + (u.cache_creation_input_tokens ?? 0) * h.in * 1.25 + u.output_tokens * h.out) / 1e6;
  return { bagian: b.judul, unit: b.unit, model: res.model, stop: res.stop_reason, biaya, usage: u, temuan: JSON.parse(teks).temuan };
}

const t0 = Date.now();
const hasil = [];
hasil[0] = await periksaBagian(bagian[0], 0); // tulis cache dulu
let i = 1;
async function pekerja() { while (i < bagian.length) { const k = i++; hasil[k] = await periksaBagian(bagian[k], k); } }
await Promise.all([pekerja(), pekerja(), pekerja(), pekerja()]);
const biaya = hasil.reduce((a, r) => a + r.biaya, 0);
fs.writeFileSync(keluaran, JSON.stringify({ model: MODEL, detik: (Date.now() - t0) / 1000, biaya, jumlahUnit: n, hasil }, null, 1));
console.log(`${MODEL}: ${bagian.length} bagian, ${n} unit, ${hasil.reduce((a, r) => a + r.temuan.length, 0)} temuan, USD ${biaya.toFixed(3)}, ${((Date.now() - t0) / 1000).toFixed(0)} detik, cache dibaca ${hasil.reduce((a, r) => a + (r.usage.cache_read_input_tokens ?? 0), 0)} token`);
