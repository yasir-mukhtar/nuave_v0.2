// usage: node rakit.mjs <dir> <n>  -> laporan-n.md, laporan-n.html
import fs from "node:fs";
import { marked } from "marked";
const [d, n] = process.argv.slice(2);
const teks = fs.readFileSync(`${d}/tulisan-${n}.md`, "utf8").replace(/^```(markdown)?\n|```\s*$/g, "");
const tabel = {};
for (const blok of fs.readFileSync(`${d}/tabel.md`, "utf8").split("@@").slice(1)) {
  const [id, ...isi] = blok.split("\n"); tabel[id.trim()] = isi.join("\n").trim();
}
const dipakai = [...teks.matchAll(/\{\{TABEL:(TB\d+)\}\}/g)].map(m => m[1]);
const hilang = Object.keys(tabel).filter(k => !dipakai.includes(k));
const kata = teks.replace(/\{\{TABEL:TB\d+\}\}/g, "").split(/\s+/).filter(Boolean).length;
const md = teks.replace(/\{\{TABEL:(TB\d+)\}\}/g, (_, id) => "\n" + (tabel[id] ?? `**[TABEL ${id} TIDAK ADA]**`) + "\n");
fs.writeFileSync(`${d}/laporan-${n}.md`, md);
const css = `:root{--bg:#fbfaf7;--fg:#1d1b18;--muted:#6b665e;--line:#e4e0d8;--acc:#5b3fd1;--box:#f2efe8}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#16151a;--fg:#ecebf0;--muted:#a19fab;--line:#2f2d36;--acc:#a996ff;--box:#211f27}}
:root[data-theme=dark]{--bg:#16151a;--fg:#ecebf0;--muted:#a19fab;--line:#2f2d36;--acc:#a996ff;--box:#211f27}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:17px/1.65 Georgia,"Iowan Old Style",serif}
main{max-width:720px;margin:0 auto;padding:28px 16px 80px}
h1{font:700 1.7rem/1.25 system-ui,sans-serif;margin:.2em 0 .4em}h2{font:700 1.25rem/1.3 system-ui,sans-serif;margin:2.2em 0 .6em;padding-top:1em;border-top:1px solid var(--line)}
h3{font:700 1.05rem/1.35 system-ui,sans-serif;margin:1.6em 0 .4em}p,li{margin:.5em 0}strong{font-weight:700}
blockquote{margin:1em 0;padding:.6em 1em;border-left:3px solid var(--acc);background:var(--box);border-radius:0 8px 8px 0}
.tbl{overflow-x:auto;margin:1em 0;border:1px solid var(--line);border-radius:8px}table{border-collapse:collapse;width:100%;font:14px/1.45 system-ui,sans-serif}
th,td{padding:8px 10px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}th{background:var(--box)}tr:last-child td{border-bottom:0}
em{color:var(--muted)}code{font-size:.9em}`;
const html = marked.parse(md).replace(/<table>/g, '<div class="tbl"><table>').replace(/<\/table>/g, "</table></div>");
fs.writeFileSync(`${d}/laporan-${n}.html`, `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Laporan bentuk baru</title><style>${css}</style></head><body><main>${html}</main></body></html>`);
console.log(`laporan-${n}: ${kata} kata prosa; tabel dipakai ${dipakai.join(",")}; tidak dipakai: ${hilang.join(",") || "-"}`);
