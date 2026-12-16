import {
  perluDilihat,
  type KasusCek,
} from "../../src/lib/clinic-report/cek-fakta";
import {
  formatIndonesianDate,
  formatShortIndonesianDate,
  type CasePack,
  type EvidenceStore,
} from "./case-pack";
import {
  validateCardReport,
  type CardViolation,
  type ValidationResult,
} from "./guard";
import type {
  BarChartBlock,
  CardReportJson,
  FindingCard,
  PriorityStep,
  QuoteBlock,
  ReadyCopyBox,
} from "./prompts";

const REPORT_CSS = `:root{
  color-scheme:light;
  --ink:#16222e;--ink-2:#44515e;--ink-3:#66717d;
  --paper:#f3f0e9;--card:#fffdfa;--soft:#f8f6f0;--on-dark:#fdfaf3;--line:#e3ded3;
  --navy:#12233a;--navy-2:#1d3856;
  --teal:#1a6661;--teal-bg:#e6f1ef;--teal-line:#c9dfdb;
  --rust:#a2452a;--rust-bg:#f8ebe4;--rust-line:#ecd2c6;
  --gold:#b58a3a;--gold-ink:#8a6620;--gold-bg:#f8f1e0;
  --radius:16px;--fs-xs:.76rem;--fs-sm:.88rem;--fs-lg:1.12rem;--fs-h3:1.26rem;
  --fs-quote:clamp(1.26rem,2.6vw,1.6rem);--fs-num:clamp(1.8rem,4.4vw,2.6rem);
  --serif:"Iowan Old Style","Palatino Linotype",Palatino,"Book Antiqua",Georgia,serif;
  --sans:system-ui,-apple-system,"Segoe UI","Helvetica Neue","Noto Sans",sans-serif;
}
*,*::before,*::after{box-sizing:border-box}
html{font-size:106.25%;-webkit-text-size-adjust:100%;text-size-adjust:100%}
body{margin:0;background:var(--paper);color:var(--ink);font:400 1rem/1.6 var(--sans);font-variant-numeric:lining-nums;-webkit-font-smoothing:antialiased;overflow-wrap:break-word}
.page{max-width:1060px;margin:0 auto;padding:28px 20px 56px}
p{margin:0 0 .85em}
p:last-child{margin-bottom:0}
h1,h2,h3{font-family:var(--serif);font-weight:600;letter-spacing:-.012em;margin:0;text-wrap:balance}
b,strong{font-weight:650}
.nb{white-space:nowrap}
.cover{background:linear-gradient(145deg,var(--navy) 0%,var(--navy-2) 100%);color:var(--on-dark);border-radius:20px;padding:clamp(24px,4.6vw,54px);display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:clamp(22px,3.6vw,46px);align-items:end}
.cover.single{grid-template-columns:minmax(0,1fr)}
.lede{display:flex;flex-direction:column;justify-content:space-between;align-self:stretch}
.brand{font:600 var(--fs-xs)/1.3 var(--sans);letter-spacing:.14em;text-transform:uppercase;color:#dcc592;margin:0 0 clamp(18px,3vw,30px);display:flex;flex-wrap:wrap;gap:6px 14px;align-items:baseline}
.brand span{color:#b9c6d4;letter-spacing:.08em}
.cover h1{font-size:clamp(1.95rem,4.3vw,2.85rem);line-height:1.16;margin-bottom:.5em}
.dek{color:#d6dee7;font-size:var(--fs-lg);line-height:1.55;max-width:34em}
.meta{grid-column:1 / -1;list-style:none;margin:0;padding:18px 0 0;border-top:1px solid rgba(255,255,255,.16);display:flex;flex-wrap:wrap;gap:8px}
.meta li{border:1px solid rgba(255,255,255,.22);border-radius:999px;padding:6px 14px;font-size:var(--fs-xs);line-height:1.35;color:#e6edf4}
.decision{background:#fcf9f2;color:var(--ink);border-radius:14px;padding:24px 24px 22px;box-shadow:0 0 0 1px rgba(220,197,146,.6),0 22px 44px -28px rgba(0,0,0,.65)}
.label{font:600 var(--fs-xs)/1.3 var(--sans);letter-spacing:.1em;text-transform:uppercase;color:var(--gold-ink);margin:0 0 10px}
.decision .q{font-family:var(--serif);font-style:italic;color:var(--ink-2);font-size:1rem;line-height:1.45;margin-bottom:.9em}
.decision .a{font-family:var(--serif);font-weight:600;font-size:var(--fs-quote);line-height:1.3;margin-bottom:.55em}
.decision .why{font-size:var(--fs-sm);color:var(--ink-2);line-height:1.5}
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);padding:clamp(22px,4vw,46px);margin-top:22px;box-shadow:0 1px 2px rgba(22,34,46,.04),0 10px 26px -20px rgba(22,34,46,.22)}
.eyebrow{font:600 var(--fs-xs)/1.4 var(--sans);letter-spacing:.11em;text-transform:uppercase;color:var(--ink-3);margin:0 0 12px;display:flex;align-items:baseline;gap:10px}
.eyebrow b{font-family:var(--serif);font-size:1rem;font-weight:600;letter-spacing:.02em;color:var(--gold-ink)}
h2{font-size:clamp(1.42rem,2.9vw,2rem);line-height:1.3;max-width:27em;margin-bottom:clamp(18px,3vw,30px)}
.grid{display:grid;gap:clamp(20px,3.4vw,42px);align-items:start}
.g-5-7{grid-template-columns:minmax(0,5fr) minmax(0,7fr)}
.g-6-6{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
.card > p{max-width:38em}
.kicker,.card > .kicker{position:relative;font-family:var(--serif);font-size:var(--fs-h3);line-height:1.36;color:var(--ink);margin:clamp(20px,3vw,28px) 0 0;padding-top:16px;max-width:32em}
.kicker::before{content:"";position:absolute;left:0;top:0;width:44px;height:2px;background:var(--rust)}
.kicker.calm::before{background:var(--teal)}
.ai{margin:0;border:1px solid var(--line);border-radius:12px;background:var(--soft);padding:18px 20px 16px}
.ai figcaption{font:600 var(--fs-xs)/1.4 var(--sans);color:var(--ink-3);margin-bottom:10px;padding-left:16px;position:relative}
.ai figcaption::before{content:"";position:absolute;left:0;top:.42em;width:8px;height:8px;border-radius:50%;background:var(--src,#3f74c7)}
.ai.chatgpt{--src:var(--teal)}
.ai.site{--src:var(--gold)}
.ai blockquote{margin:0;font-family:var(--serif);font-size:var(--fs-lg);line-height:1.5}
.ai .note{font-size:var(--fs-sm);line-height:1.45;color:var(--ink-2);margin-top:12px;padding-top:10px;border-top:1px dashed var(--line)}
.xl{font-family:var(--sans);font-weight:700;font-size:1.5em;line-height:1;letter-spacing:-.03em;color:var(--rust);font-variant-numeric:lining-nums tabular-nums;white-space:nowrap}
.ai + p{margin-top:14px}
p + .ai{margin-top:4px}
.trace{list-style:none;margin:18px 0 0;padding:0;border-left:2px solid var(--line)}
.trace li{position:relative;padding:0 0 16px 22px;line-height:1.55}
.trace li:last-child{padding-bottom:0}
.trace li::before{content:"";position:absolute;left:-7px;top:.3em;width:12px;height:12px;border-radius:50%;background:var(--card);border:2px solid var(--gold)}
.trace li:last-child::before{background:var(--rust);border-color:var(--rust)}
.when{display:block;font:600 var(--fs-xs)/1.35 var(--sans);letter-spacing:.07em;text-transform:uppercase;color:var(--ink-3);margin-bottom:2px}
.bars{margin:0}
.bars figcaption{font:600 var(--fs-sm)/1.4 var(--sans);color:var(--ink-3);margin-bottom:10px}
.bar{display:grid;grid-template-columns:minmax(0,11.5em) minmax(0,1fr) auto;gap:12px;align-items:center;font-size:var(--fs-sm);padding:5px 0}
.track{height:12px;background:#eceeef;border-radius:3px;overflow:hidden}
.fill{display:block;height:100%;width:var(--w);background:#9ba8b5;border-radius:3px}
.val{font-variant-numeric:lining-nums tabular-nums;text-align:right;white-space:nowrap}
.bar.me{font-weight:650;color:var(--rust)}
.bar.me .fill{background:var(--rust)}
.versus{margin-top:clamp(20px,3vw,30px);padding-top:clamp(18px,2.6vw,24px);border-top:1px solid var(--line)}
.versus .bar{grid-template-columns:minmax(0,12em) minmax(0,1fr) auto;font-size:1rem}
.versus .track{height:16px}
.tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border-top:1px solid var(--line);border-bottom:1px solid var(--line);margin-bottom:clamp(22px,3.4vw,36px)}
.tile{padding:18px 20px 18px 0}
.tile + .tile{border-left:1px solid var(--line);padding-left:20px}
.tile .num{font-family:var(--sans);font-weight:700;font-size:var(--fs-num);line-height:1.3;letter-spacing:-.035em;margin:-.1em 0 2px;white-space:nowrap;font-variant-numeric:lining-nums tabular-nums}
.tile .num span{font-size:.44em;font-weight:500;letter-spacing:0;color:var(--ink-3);margin-left:.1em}
.tile p{font-size:var(--fs-sm);line-height:1.45;color:var(--ink-2);margin:0}
.tile.hot .num,.tile.hot .num span{color:var(--rust)}
.tile.hot p{color:var(--ink)}
.duel{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:clamp(10px,2.4vw,26px);align-items:center;margin-bottom:clamp(20px,3vw,32px)}
.side{border-radius:12px;padding:18px 18px 16px;background:var(--teal-bg);border:1px solid var(--teal-line);text-align:center}
.side.alt{background:var(--rust-bg);border-color:var(--rust-line)}
.side .label{color:var(--ink);margin-bottom:2px}
.hours{font-family:var(--sans);font-weight:700;font-size:var(--fs-num);line-height:1.3;margin:0;white-space:nowrap;font-variant-numeric:lining-nums tabular-nums;letter-spacing:-.03em}
.side.alt .hours{color:var(--rust)}
.side .sub{font-size:var(--fs-sm);color:var(--ink);margin:2px 0 0}
.neq{font-family:var(--serif);font-size:var(--fs-num);color:var(--ink-3);line-height:1.3}
.pull{margin:0 0 14px;padding:clamp(20px,3.4vw,36px);background:var(--navy);color:var(--on-dark);border-radius:14px}
.pull blockquote{margin:0;font-family:var(--serif);font-size:var(--fs-quote);line-height:1.36;max-width:30em}
.pull blockquote::before{content:"\\201C"}
.pull blockquote::after{content:"\\201D"}
.pull figcaption{margin-top:12px;font-size:var(--fs-sm);color:#c7d2dd}
.score{list-style:none;margin:0 0 clamp(22px,3.2vw,32px);padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px 28px}
.score li{position:relative;padding:0 0 0 32px;font-size:var(--fs-sm);line-height:1.4;color:var(--ink-2)}
.score li b{display:block;color:var(--ink);font-size:1rem}
.score li::before{content:"";position:absolute;left:0;top:3px;width:20px;height:20px;border-radius:50%;background:var(--c)}
.score li::after{content:"";position:absolute}
.score .ok{--c:var(--teal)}
.score .ok::after{left:7px;top:7px;width:6px;height:10px;border:solid var(--on-dark);border-width:0 2px 2px 0;transform:rotate(45deg)}
.score .no{--c:var(--rust)}
.score .no::after{left:4px;top:7px;width:12px;height:12px;background:linear-gradient(45deg,transparent 42%,var(--on-dark) 42%,var(--on-dark) 58%,transparent 58%),linear-gradient(-45deg,transparent 42%,var(--on-dark) 42%,var(--on-dark) 58%,transparent 58%)}
.score .mid{--c:var(--gold)}
.score .mid::after{left:5px;top:12px;width:10px;height:2px;background:var(--on-dark)}
.win{background:var(--teal-bg);border:1px solid var(--teal-line);border-radius:12px;padding:18px 22px;margin-top:clamp(18px,3vw,26px)}
.win .label{color:var(--teal)}
.win p:last-child{font-family:var(--serif);font-size:var(--fs-lg);line-height:1.45;max-width:38em}
.bullets{margin:12px 0 0;padding-left:20px;color:var(--ink-2)}
.bullets li{margin-bottom:6px}
.t{width:100%;border-collapse:collapse;font-size:var(--fs-sm);line-height:1.5}
.t th{font:600 var(--fs-xs)/1.3 var(--sans);letter-spacing:.08em;text-transform:uppercase;color:var(--ink-3);text-align:left;vertical-align:bottom;padding:0 18px 10px 0;border-bottom:2px solid var(--ink)}
.t td{padding:12px 18px 12px 0;border-bottom:1px solid var(--line);vertical-align:top}
.t tbody tr:last-child td{border-bottom:0}
.t th:last-child,.t td:last-child{padding-right:0}
.t .q{font-style:italic}
.t.match td:first-child{font-weight:600}
.t.copy td:first-child{font-weight:650;width:9.5em}
.t.check td:first-child{width:31%}
.chip{display:inline-block;border-radius:999px;padding:5px 12px;font:600 var(--fs-xs)/1.4 var(--sans);white-space:nowrap}
.chip.ok{background:var(--teal-bg);color:var(--teal)}
.chip.no{background:var(--rust-bg);color:var(--rust)}
.chip.mid{background:var(--gold-bg);color:#73551a}
.t + p{margin-top:16px}
.prio{border-top:1px solid var(--line);padding-top:clamp(18px,2.6vw,26px)}
.prio.first{border-top:2px solid var(--ink);margin-bottom:clamp(24px,3.4vw,36px)}
.prio-head{display:grid;grid-template-columns:auto minmax(0,1fr);column-gap:16px;margin-bottom:16px}
.prio .n{grid-row:1 / span 2;align-self:start;width:44px;height:44px;border-radius:50%;background:var(--ink);color:var(--on-dark);text-align:center;font:700 var(--fs-h3)/44px var(--sans);font-variant-numeric:lining-nums}
.prio.first .n{background:var(--gold-ink)}
.prio h3{font-size:var(--fs-h3);line-height:1.3}
.chips{list-style:none;padding:0;margin:10px 0 0;display:flex;flex-wrap:wrap;gap:6px}
.chips li{font:500 var(--fs-xs)/1.4 var(--sans);color:var(--ink-2);background:#f1eee6;border-radius:999px;padding:5px 12px}
.ready{background:var(--teal-bg);border:1.5px dashed #9cc4be;border-radius:12px;padding:16px 18px}
.ready .label{color:var(--teal);margin-bottom:8px}
.ready .copy{font-family:var(--serif);font-size:var(--fs-lg);line-height:1.6;margin:0;color:var(--ink)}
.ready .hint{font:400 var(--fs-sm)/1.45 var(--sans);color:#33514e;margin:12px 0 0;padding-top:10px;border-top:1px dashed #9cc4be}
mark{background:#fbe6a2;color:inherit;padding:.1em .35em;border-radius:3px;-webkit-box-decoration-break:clone;box-decoration-break:clone}
.prio .ready{margin:14px 0}
.prio .grid .ready{margin:0}
.card.muted{background:#f9f6ef}
.later{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px clamp(20px,3.4vw,40px)}
.later > div{border-top:1px solid #d8d2c5;padding-top:14px}
.later h3{font-family:var(--sans);font-size:1rem;font-weight:650;line-height:1.4;letter-spacing:0;margin:0 0 4px}
.later p{color:var(--ink-2)}
.timeline{list-style:none;margin:8px 0 clamp(24px,3.6vw,36px);padding:0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}
.timeline li{position:relative;border-top:2px solid var(--line);padding:18px 18px 0 0;font-size:var(--fs-sm);line-height:1.45;color:var(--ink-2)}
.timeline li::before{content:"";position:absolute;top:-7px;left:0;width:12px;height:12px;border-radius:50%;background:var(--ink)}
.timeline li.key::before{background:var(--rust);box-shadow:0 0 0 4px var(--rust-bg)}
.timeline .when{color:var(--ink)}
.limit{background:var(--gold-bg);border:1px solid #eadbb4;border-radius:10px;padding:14px 18px;margin-top:18px}
.foot{margin-top:26px;padding:0 6px;font-size:var(--fs-sm);line-height:1.55;color:var(--ink-2);display:grid;grid-template-columns:minmax(0,3fr) minmax(0,1fr);gap:28px}
.foot p:first-child{max-width:42em}
.foot p:last-child{text-align:right}
@media screen and (max-width:820px){
  .cover,.g-5-7,.g-6-6,.foot{grid-template-columns:minmax(0,1fr)}
  .tiles{grid-template-columns:repeat(2,minmax(0,1fr))}
  .tile{padding:16px 14px 16px 0}
  .tile + .tile{border-left:0;padding-left:0}
  .tile:nth-child(even){border-left:1px solid var(--line);padding-left:16px}
  .tile:nth-child(n+3){border-top:1px solid var(--line)}
  .score{grid-template-columns:minmax(0,1fr)}
  .foot{gap:8px}
  .foot p:last-child{text-align:left}
}
@media screen and (max-width:720px){
  html{font-size:100%}
  .page{padding:14px 12px 40px}
  .later{grid-template-columns:minmax(0,1fr)}
  .timeline{grid-template-columns:minmax(0,1fr);border-left:2px solid var(--line);margin-left:6px}
  .timeline li{border-top:0;padding:0 0 16px 22px}
  .timeline li:last-child{padding-bottom:0}
  .timeline li::before{top:.3em;left:-7px}
  .t thead{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
  .t,.t tbody,.t tr,.t td{display:block;width:auto}
  .t{font-size:1rem}
  .t tr{border-top:1px solid var(--line);padding:14px 0}
  .t tbody tr:first-child{border-top:2px solid var(--ink)}
  .t tbody tr:last-child{padding-bottom:0}
  .t td,.t.copy td:first-child,.t.check td:first-child{width:auto;padding:0 0 10px;border:0}
  .t td:last-child{padding-bottom:0}
  .t td::before{content:attr(data-label);display:block;font:600 var(--fs-xs)/1.35 var(--sans);letter-spacing:.08em;text-transform:uppercase;color:var(--ink-3);margin-bottom:2px}
}
@media screen and (max-width:560px){
  .bar,.versus .bar{grid-template-columns:minmax(0,1fr) auto;gap:3px 12px;padding:6px 0}
  .bar .track{grid-column:1 / -1;grid-row:2}
  .duel{grid-template-columns:minmax(0,1fr);gap:6px}
  .neq{justify-self:center}
  .tile .num{white-space:normal}
  .tile .num span{display:block;font-size:var(--fs-sm);line-height:1.3;margin:2px 0 0}
  .ai{padding:16px 16px 14px}
  .prio-head{column-gap:12px}
  .prio .n{width:38px;height:38px;line-height:38px;font-size:var(--fs-lg)}
}
@media print{
  @page{size:A4;margin:13mm}
  *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  html{font-size:10.5pt}
  body{background:transparent}
  .page{max-width:none;padding:0}
  .card{box-shadow:none;margin-top:12pt}
  .cover,.ai,.tile,.duel,.pull,.score,.win,.prio,.ready,.bars,.limit,.t tr,.later > div,.timeline{break-inside:avoid}
  h2,.eyebrow{break-after:avoid}
}`;

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escWithNbHours(s: string): string {
  return esc(s).replace(
    /\b(\d{2}\.\d{2}[–-]\d{2}\.\d{2})\b/g,
    '<span class="nb">$1</span>',
  );
}

/** Escapes all HTML except balanced <mark>...</mark> tags. */
function renderSafeMarkHtml(text: string): string {
  const parts = text.split(/(<\/?mark>)/gi);
  let out = "";
  for (const part of parts) {
    if (/^<mark>$/i.test(part)) out += "<mark>";
    else if (/^<\/mark>$/i.test(part)) out += "</mark>";
    else out += escWithNbHours(part);
  }
  return out;
}

function formatIdNumber(n: number): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function formatBarValue(satuan: BarChartBlock["satuan"], nilai: number, custom?: string): string {
  if (custom?.trim()) return esc(custom.trim());
  if (satuan === "rp") return `Rp${formatIdNumber(nilai)}`;
  if (satuan === "ulasan") return `${formatIdNumber(nilai)} ulasan`;
  return `${formatIdNumber(nilai)} jawaban`;
}

export function computeRecheckDates(askedDateIso: string | null): {
  full: string;
  short: string;
} {
  if (!askedDateIso || Number.isNaN(Date.parse(askedDateIso))) {
    return { full: "6 minggu ke depan", short: "Minggu ke-6" };
  }
  const target = new Date(Date.parse(askedDateIso) + 42 * 24 * 60 * 60 * 1_000);
  return {
    full: formatIndonesianDate(target),
    short: formatShortIndonesianDate(target),
  };
}

function renderQuoteFigure(q: QuoteBlock): string {
  const cls =
    q.sumberJenis === "chatgpt"
      ? "ai chatgpt"
      : q.sumberJenis === "site"
        ? "ai site"
        : "ai";
  let quoteHtml = escWithNbHours(q.kutipan);
  if (q.sorot) {
    const escapedSorot = escWithNbHours(q.sorot);
    if (quoteHtml.includes(escapedSorot)) {
      quoteHtml = quoteHtml.replace(
        escapedSorot,
        `<b class="xl">${escapedSorot}</b>`,
      );
    }
  }
  const noteHtml = q.catatan?.trim()
    ? `\n      <p class="note">${escWithNbHours(q.catatan)}</p>`
    : "";
  return `<figure class="${cls}">
      <figcaption>${esc(q.labelSumber)}</figcaption>
      <blockquote>${quoteHtml}</blockquote>${noteHtml}
    </figure>`;
}

/** Code computes every bar width percentage proportionally from the numeric values. */
function renderBarChart(chart: BarChartBlock, versus = false): string {
  const maxVal = Math.max(...chart.item.map((i) => i.nilai), 1);
  const rows = chart.item
    .map((it) => {
      const pct = Math.max(2, Math.round((it.nilai / maxVal) * 1000) / 10);
      const cls = it.milikKlinik ? "bar me" : "bar";
      const val = formatBarValue(chart.satuan, it.nilai, it.labelNilai);
      return `    <div class="${cls}"><span>${esc(it.nama)}</span> <span class="track"><span class="fill" style="--w:${pct}%"></span></span> <span class="val">${val}</span></div>`;
    })
    .join("\n");
  return `<figure class="bars${versus ? " versus" : ""}">
    <figcaption>${esc(chart.judul)}</figcaption>
${rows}
  </figure>`;
}

function splitXy(xy: string): { x: string; y: string } {
  const m = /^(\d+)\s+dari\s+(\d+)$/i.exec(xy.trim());
  if (m) return { x: m[1], y: `dari ${m[2]}` };
  return { x: xy, y: "" };
}

function renderCodeTiles(
  pack: CasePack,
  notes?: {
    bernama?: string;
    chatgptUmum?: string;
    googleUmum?: string;
    konteksTabel?: string;
  },
): string {
  const s = pack.summaryCounts;
  const named = splitXy(s.namedCombinedOwn);
  const cg = splitXy(s.chatgptUnnamedOwn);
  const gg = splitXy(s.googleUnnamedOwn);
  const topComp = pack.brands.find((b) => !b.brand.includes("(klinik Anda)"));
  const compNote = topComp
    ? ` (${topComp.brand} muncul ${topComp.chatgptUnnamed} kali)`
    : "";

  const t1Note =
    notes?.bernama?.trim() ||
    `Muncul setiap kali calon pasien mengetik langsung nama ${pack.clinic.name} di ChatGPT maupun Google.`;
  const t2Note =
    notes?.chatgptUmum?.trim() ||
    `Muncul di ChatGPT untuk pertanyaan umum tanpa menyebut nama klinik${compNote}.`;
  const t3Note =
    notes?.googleUmum?.trim() ||
    "Muncul di kotak rangkuman AI Google untuk pertanyaan umum tanpa menyebut nama klinik.";

  const hotTile =
    s.unnamedOwnTotal > 0 && s.unnamedOwnTableOnlyCount > 0
      ? {
          x: String(s.unnamedOwnTableOnlyCount),
          y: `dari ${s.unnamedOwnTotal}`,
          note:
            notes?.konteksTabel?.trim() ||
            `Dari gabungan kemunculan tanpa nama di atas, ${s.unnamedOwnTableOnlyCount} di antaranya hanya tercantum di baris tabel tarif.`,
        }
      : {
          x: String(
            pack.brands.find((b) => b.brand.includes("(klinik Anda)"))
              ?.chatgptQuestions ?? 0,
          ),
          y: `dari ${s.questionsUnnamed}`,
          note:
            notes?.konteksTabel?.trim() ||
            "Jumlah pertanyaan umum tanpa menyebut nama klinik yang memunculkan klinik Anda di ChatGPT.",
        };

  return `<div class="tiles">
    <div class="tile"><p class="num">${esc(named.x)} <span>${esc(named.y)}</span></p><p>${escWithNbHours(t1Note)}</p></div>
    <div class="tile"><p class="num">${esc(cg.x)} <span>${esc(cg.y)}</span></p><p>${escWithNbHours(t2Note)}</p></div>
    <div class="tile"><p class="num">${esc(gg.x)} <span>${esc(gg.y)}</span></p><p>${escWithNbHours(t3Note)}</p></div>
    <div class="tile hot"><p class="num">${esc(hotTile.x)} <span>${esc(hotTile.y)}</span></p><p>${escWithNbHours(hotTile.note)}</p></div>
  </div>`;
}

function renderFindingCard(card: FindingCard, numStr: string, pack: CasePack): string {
  const safeId = card.id.replace(/[^a-z0-9_-]/gi, "-") || `kartu-${numStr}`;
  let inner = "";

  if (card.blok === "kutipan_jejak") {
    const traceHtml = card.jejak
      .map(
        (step) =>
          `        <li><span class="when">${esc(step.waktu)}</span> ${escWithNbHours(step.teks)}</li>`,
      )
      .join("\n");
    const versusHtml = card.bandingHarga
      ? `\n  ${renderBarChart(card.bandingHarga, true)}`
      : "";
    inner = `<div class="grid g-5-7">
    ${renderQuoteFigure(card.kutipan)}
    <div>
      <p>${escWithNbHours(card.pengantar)}</p>
      <ol class="trace">
${traceHtml}
      </ol>
    </div>
  </div>${versusHtml}`;
  } else if (card.blok === "ubin_dan_batang") {
    const paras = card.paragraf
      .map((p) => `      <p>${escWithNbHours(p)}</p>`)
      .join("\n");
    inner = `${renderCodeTiles(pack, card.catatanUbin)}
  <div class="grid g-6-6">
    ${renderBarChart(card.grafik, false)}
    <div>
${paras}
    </div>
  </div>`;
  } else if (card.blok === "duel_data") {
    const paras = card.paragraf
      .map((p) => `      <p>${escWithNbHours(p)}</p>`)
      .join("\n");
    const calmKicker = card.kesimpulanBawah
      ? `\n      <p class="kicker${card.kesimpulanTenang === false ? "" : " calm"}">${escWithNbHours(card.kesimpulanBawah)}</p>`
      : "";
    inner = `<div class="duel">
    <div class="side"><p class="label">${esc(card.kiri.label)}</p><p class="hours">${esc(card.kiri.nilaiUtama)}</p><p class="sub">${esc(card.kiri.keterangan)}</p></div>
    <div class="neq" aria-hidden="true">≠</div>
    <div class="side alt"><p class="label">${esc(card.kanan.label)}</p><p class="hours">${esc(card.kanan.nilaiUtama)}</p><p class="sub">${esc(card.kanan.keterangan)}</p></div>
  </div>
  <div class="grid g-6-6">
    ${renderQuoteFigure(card.kutipan)}
    <div>
${paras}${calmKicker}
    </div>
  </div>`;
  } else if (card.blok === "kutipan_dan_banding") {
    const scores = card.ukuran
      .map(
        (u) =>
          `    <li class="${u.status}"><b>${esc(u.judul)}</b> ${escWithNbHours(u.keterangan)}</li>`,
      )
      .join("\n");
    const [k1, k2, k3] = card.tabelBanding.kolom;
    const rows = card.tabelBanding.baris
      .map(
        (r) => `      <tr>
        <td data-label="${esc(k1)}">${esc(r.klinik)}</td>
        <td data-label="${esc(k2)}">${escWithNbHours(r.teksWebsite)}</td>
        <td data-label="${esc(k3)}">${escWithNbHours(r.teksAi)}</td>
      </tr>`,
      )
      .join("\n");
    const paras = card.paragraf.map((p) => `  <p>${escWithNbHours(p)}</p>`).join("\n");
    const winHtml = card.modalKuat
      ? `\n  <aside class="win"><p class="label">${esc(card.modalKuat.label)}</p><p>${escWithNbHours(card.modalKuat.teks)}</p></aside>`
      : "";
    inner = `<figure class="pull">
    <blockquote>${escWithNbHours(card.kutipanBesar.kutipan)}</blockquote>
    <figcaption>${esc(card.kutipanBesar.labelSumber)}</figcaption>
  </figure>
  <ul class="score">
${scores}
  </ul>
  <table class="t copy">
    <thead><tr><th scope="col">${esc(k1)}</th><th scope="col">${esc(k2)}</th><th scope="col">${esc(k3)}</th></tr></thead>
    <tbody>
${rows}
    </tbody>
  </table>
${paras}${winHtml}`;
  } else if (card.blok === "kutipan_dan_narasi") {
    const paras = card.paragraf
      .map((p) => `      <p>${escWithNbHours(p)}</p>`)
      .join("\n");
    const listHtml = card.poin?.length
      ? `\n      <ul class="bullets">${card.poin.map((pt) => `<li>${escWithNbHours(pt)}</li>`).join("")}</ul>`
      : "";
    inner = `<div class="grid g-5-7">
    ${renderQuoteFigure(card.kutipan)}
    <div>
${paras}${listHtml}
    </div>
  </div>`;
  } else {
    const paras = card.paragraf
      .map((p) => `      <p>${escWithNbHours(p)}</p>`)
      .join("\n");
    const winHtml = card.modalKuat
      ? `\n  <aside class="win"><p class="label">${esc(card.modalKuat.label)}</p><p>${escWithNbHours(card.modalKuat.teks)}</p></aside>`
      : "";
    inner = `<div class="grid g-6-6">
    ${renderBarChart(card.grafik, false)}
    <div>
${paras}
    </div>
  </div>${winHtml}`;
  }

  const bottomKicker =
    card.kesimpulanBawah && card.blok !== "duel_data"
      ? `\n  <p class="kicker${card.kesimpulanTenang ? " calm" : ""}">${escWithNbHours(card.kesimpulanBawah)}</p>`
      : "";

  return `<section class="card" id="${esc(safeId)}">
  <p class="eyebrow"><b>${numStr}</b> ${esc(card.labelKartu)}</p>
  <h2>${escWithNbHours(card.judul)}</h2>
  ${inner}${bottomKicker}
</section>`;
}

/** Code automatically appends the yellow-example warning whenever <mark> or punyaContohAngka is present. */
function renderReadyBox(box: ReadyCopyBox): string {
  const hasMark = /<mark>[\s\S]*?<\/mark>/i.test(box.teks);
  const hint =
    hasMark || box.punyaContohAngka
      ? '\n      <p class="hint">Bagian berwarna kuning hanyalah contoh untuk disesuaikan dengan tarif dan informasi resmi di klinik Anda. Pastikan tulisan ini diketik langsung sebagai teks di halaman website, jangan hanya ditempel dalam bentuk gambar brosur agar tetap terbaca oleh AI.</p>'
      : "";
  return `<div class="ready">
      <p class="label">${esc(box.label)}</p>
      <p class="copy">${renderSafeMarkHtml(box.teks)}</p>${hint}
    </div>`;
}

function renderPriorityStep(step: PriorityStep, num: number, first: boolean): string {
  const chips = step.tag.map((t) => `<li>${esc(t)}</li>`).join(" ");
  const head = `<div class="prio-head">
      <span class="n">${num}</span>
      <h3>${escWithNbHours(step.judul)}</h3>
      <ul class="chips">${chips}</ul>
    </div>`;

  if (first) {
    const leftParas = step.paragraf.map((p) => `<p>${escWithNbHours(p)}</p>`).join("\n      ");
    const quoteHtml = step.kutipanPesaing
      ? `\n      ${renderQuoteFigure({ ...step.kutipanPesaing, sumberJenis: "site" })}`
      : "";
    const afterParas = (step.paragrafSetelahKutipan ?? [])
      .map((p) => `\n      <p>${escWithNbHours(p)}</p>`)
      .join("");
    const rightBox = step.kotakSiapPakai ? renderReadyBox(step.kotakSiapPakai) : "";
    return `<article class="prio first">
    ${head}
    <div class="grid g-6-6">
      <div>
      ${leftParas}${quoteHtml}${afterParas}
      </div>
      ${rightBox}
    </div>
  </article>`;
  }

  const openParas = step.paragraf.map((p) => `      <p>${escWithNbHours(p)}</p>`).join("\n");
  const boxHtml = step.kotakSiapPakai ? `\n      ${renderReadyBox(step.kotakSiapPakai)}` : "";
  const closeParas = (step.paragrafPenutup ?? [])
    .map((p) => `\n      <p>${escWithNbHours(p)}</p>`)
    .join("");
  return `<article class="prio">
    ${head}
${openParas}${boxHtml}${closeParas}
  </article>`;
}

function renderHtmlShell(title: string, bodyContent: string): string {
  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${esc(title)}</title>
<style>
${REPORT_CSS}
</style>
</head>
<body>
<div class="page">
${bodyContent}
</div>
</body>
</html>
`;
}

function renderFooter(pack: CasePack): string {
  const s = pack.summaryCounts;
  const repeats = s.questionsTotal > 0 ? Math.round(s.chatgptTotalAnswers / s.questionsTotal) : 5;
  return `<footer class="foot">
  <p><b>Cara kami melakukan pengecekan ini.</b> Kami menguji ${s.questionsTotal} pertanyaan yang lazim diketik calon pasien di ${esc(pack.clinic.area)}, terdiri atas ${s.questionsUnnamed} pertanyaan umum tanpa menyebut nama klinik (seperti cara pasien baru mencari layanan) dan ${s.questionsNamed} pertanyaan yang langsung menyebut ${esc(pack.clinic.name)}. Setiap pertanyaan diajukan ${repeats} kali ke ChatGPT (menghasilkan ${s.chatgptTotalAnswers} jawaban) serta ${repeats} kali ke Google (kotak rangkuman AI muncul pada ${s.googleTotalShown} dari ${s.googleTotalChecks} pencarian).</p>
  <p>Disusun oleh Nuave.</p>
</footer>`;
}

export interface AssembleHtmlResult {
  ok: boolean;
  html: string | null;
  validation: ValidationResult;
  droppedCardIds: string[];
  perluDilihatMd: string;
}

function buildPerluDilihatMarkdown(
  pack: CasePack,
  validation: ValidationResult,
  droppedCardIds: readonly string[],
): string {
  const judul = `${pack.clinic.name} · ${pack.clinic.area}`;
  const lines = [perluDilihat(validation.hasilCek, judul).trim()];
  if (validation.violations.length) {
    lines.push("", "## Pelanggaran pengaman kartu", "");
    for (const v of validation.violations) {
      lines.push(`- [${v.cardId}] (${v.code}): ${v.message}`);
    }
  }
  if (droppedCardIds.length) {
    lines.push("", `Kartu dibuang sesudah batas perbaikan: ${droppedCardIds.join(", ")}.`);
  }
  return `${lines.join("\n")}\n`;
}

export function assembleReportHtml(input: {
  pack: CasePack;
  store: EvidenceStore;
  cekKasus: KasusCek;
  report: CardReportJson;
  dropFailedCards?: boolean;
}): AssembleHtmlResult {
  const { pack, store, cekKasus, report, dropFailedCards = false } = input;
  const validation = validateCardReport({ report, pack, store, cekKasus });
  const failedSet = new Set(validation.failedCardIds);

  if (!validation.ok && !dropFailedCards) {
    return {
      ok: false,
      html: null,
      validation,
      droppedCardIds: [],
      perluDilihatMd: buildPerluDilihatMarkdown(pack, validation, []),
    };
  }

  // Core cover failure cannot be dropped
  if (failedSet.has("sampul")) {
    return {
      ok: false,
      html: null,
      validation,
      droppedCardIds: [],
      perluDilihatMd: buildPerluDilihatMarkdown(pack, validation, []),
    };
  }

  const droppedCardIds: string[] = [];
  const keptFindings = report.temuan.filter((_c, idx) => {
    const cid = `temuan:${idx}`;
    if (failedSet.has(cid)) {
      droppedCardIds.push(cid);
      return false;
    }
    return true;
  });

  if (!keptFindings.length) {
    return {
      ok: false,
      html: null,
      validation,
      droppedCardIds,
      perluDilihatMd: buildPerluDilihatMarkdown(pack, validation, droppedCardIds),
    };
  }

  const keepAkurasi = !failedSet.has("akurasi");
  if (!keepAkurasi) droppedCardIds.push("akurasi");
  const keepPrioritas = !failedSet.has("prioritas");
  if (!keepPrioritas) droppedCardIds.push("prioritas");
  const keepDitunda = !failedSet.has("ditunda");
  if (!keepDitunda) droppedCardIds.push("ditunda");
  const keepCekUlang = !failedSet.has("cekUlang");
  if (!keepCekUlang) droppedCardIds.push("cekUlang");

  const auditDate = pack.askedDates[0] ?? "-";
  const recheck = computeRecheckDates(pack.askedDateIso);
  const s = pack.summaryCounts;

  const decisionHtml = report.sampul.keputusan
    ? `<aside class="decision">
    <p class="label">Menjawab pertanyaan Anda</p>
    <p class="q">“${esc(report.sampul.keputusan.pertanyaan)}”</p>
    <p class="a">${escWithNbHours(report.sampul.keputusan.jawaban)}</p>
    <p class="why">${escWithNbHours(report.sampul.keputusan.alasan)}</p>
  </aside>`
    : "";

  const coverHtml = `<header class="cover${decisionHtml ? "" : " single"}">
  <div class="lede">
    <p class="brand">Laporan Audit Jawaban AI <span>${esc(pack.clinic.name)} · ${esc(pack.clinic.area)}</span></p>
    <div>
      <h1>${escWithNbHours(report.sampul.judul)}</h1>
      <p class="dek">${escWithNbHours(report.sampul.ringkasan)}</p>
    </div>
  </div>
  ${decisionHtml}
  <ul class="meta">
    <li>Dicek pada ${esc(auditDate)}</li>
    <li>${s.questionsTotal} pertanyaan calon pasien</li>
    <li>${s.chatgptTotalAnswers} jawaban ChatGPT</li>
    <li>${s.googleTotalShown} rangkuman AI di Google</li>
  </ul>
</header>`;

  let cardNum = 0;
  const nextNum = () => String((cardNum += 1)).padStart(2, "0");
  const sections: string[] = [];

  for (const card of keptFindings) {
    sections.push(renderFindingCard(card, nextNum(), pack));
  }

  if (keepAkurasi) {
    const rows = report.akurasi.baris
      .map(
        (r) => `      <tr>
        <td data-label="Info yang Disampaikan AI">${escWithNbHours(r.infoAi)}</td>
        <td data-label="Fakta di Website &amp; Profil Google Anda">${escWithNbHours(r.faktaKlinik)}</td>
        <td data-label="Status"><span class="chip ${r.status}">${esc(r.labelStatus)}</span></td>
      </tr>`,
      )
      .join("\n");
    sections.push(`<section class="card" id="akurasi">
  <p class="eyebrow"><b>${nextNum()}</b> Akurasi informasi klinik di AI</p>
  <h2>${escWithNbHours(report.akurasi.judul)}</h2>
  <table class="t match">
    <thead><tr><th scope="col">Info yang Disampaikan AI</th><th scope="col">Fakta di Website &amp; Profil Google Anda</th><th scope="col">Status</th></tr></thead>
    <tbody>
${rows}
    </tbody>
  </table>
</section>`);
  }

  if (keepPrioritas) {
    const [p1, p2, p3] = report.prioritas.langkah;
    const p1Html = p1 ? renderPriorityStep(p1, 1, true) : "";
    const p23Html = [p2 ? renderPriorityStep(p2, 2, false) : "", p3 ? renderPriorityStep(p3, 3, false) : ""]
      .filter(Boolean)
      .join("\n");
    sections.push(`<section class="card" id="prioritas">
  <p class="eyebrow"><b>${nextNum()}</b> Tiga langkah perbaikan utama</p>
  <h2>${escWithNbHours(report.prioritas.judul)}</h2>
  ${p1Html}
  <div class="grid g-6-6">
${p23Html}
  </div>
</section>`);
  }

  if (keepDitunda) {
    const items = report.ditunda.butir
      .map(
        (b) => `    <div>
      <h3>${escWithNbHours(b.judul)}</h3>
      <p>${escWithNbHours(b.penjelasan)}</p>
    </div>`,
      )
      .join("\n");
    sections.push(`<section class="card muted" id="ditunda">
  <p class="eyebrow"><b>${nextNum()}</b> Hal yang sebaiknya ditunda dulu</p>
  <h2>${escWithNbHours(report.ditunda.judul)}</h2>
  <div class="later">
${items}
  </div>
</section>`);
  }

  if (keepCekUlang) {
    const qLookup = new Map(pack.questions.map((q) => [q.code, q.text]));
    const timelineHtml = report.cekUlang.linimasa
      .map((step) => {
        const whenText = step.utama
          ? `Minggu ke-6 (${recheck.short})`
          : step.waktu;
        return `    <li${step.utama ? ' class="key"' : ""}><span class="when">${esc(whenText)}</span> ${escWithNbHours(step.teks)}</li>`;
      })
      .join("\n");
    const shortAudit = pack.askedDateIso
      ? `${formatShortIndonesianDate(new Date(pack.askedDateIso))} ${new Date(Date.parse(pack.askedDateIso) + 7 * 3600_000).getUTCFullYear()}`
      : auditDate;
    const rows = report.cekUlang.baris
      .map((r) => {
        const qText = qLookup.get(r.kodePertanyaan) ?? r.kodePertanyaan;
        return `      <tr>
        <td class="q" data-label="Pertanyaan yang Dicek Ulang">${esc(qText)}</td>
        <td data-label="Jawaban AI Saat Ini (${esc(shortAudit)})">${escWithNbHours(r.jawabanSaatIni)}</td>
        <td data-label="Tanda Perbaikan Sudah Terbaca AI">${escWithNbHours(r.tandaBerhasil)}</td>
      </tr>`;
      })
      .join("\n");
    sections.push(`<section class="card" id="cek-ulang">
  <p class="eyebrow"><b>${nextNum()}</b> Jadwal pengecekan ulang</p>
  <h2>Pengecekan ulang pada ${esc(recheck.full)} akan memperlihatkan perkembangan posisi ${esc(pack.clinic.name)} di jawaban AI.</h2>
  <ol class="timeline">
${timelineHtml}
  </ol>
  <table class="t check">
    <thead><tr><th scope="col">Pertanyaan yang Dicek Ulang</th><th scope="col">Jawaban AI Saat Ini (${esc(shortAudit)})</th><th scope="col">Tanda Perbaikan Sudah Terbaca AI</th></tr></thead>
    <tbody>
${rows}
    </tbody>
  </table>
  <p class="limit">Perlu diingat bahwa laporan ini merekam jawaban AI pada satu hari yang sama, sedangkan jawaban AI dapat berubah-ubah di setiap pencarian. Karena itu, saat melakukan pengecekan ulang nanti, lihatlah kecenderungan hasilnya dari beberapa kali pencarian untuk tiap pertanyaan, jangan hanya bertumpu pada satu kali percobaan.</p>
</section>`);
  }

  const body = `${coverHtml}\n\n<main>\n${sections.join("\n\n")}\n</main>\n\n${renderFooter(pack)}`;
  const title = `Laporan Audit Jawaban AI · ${pack.clinic.name} · ${auditDate}`;

  return {
    ok: true,
    html: renderHtmlShell(title, body),
    validation,
    droppedCardIds,
    perluDilihatMd: buildPerluDilihatMarkdown(pack, validation, droppedCardIds),
  };
}

/** Zero-cost code-only baseline HTML report matching the v2 card style. */
export function buildLaporanDasarHtml(pack: CasePack, store: EvidenceStore): string {
  const auditDate = pack.askedDates[0] ?? "-";
  const s = pack.summaryCounts;

  const qRows = pack.questions
    .map(
      (q) => `      <tr>
        <td data-label="Pertanyaan" class="q">${esc(q.text)}</td>
        <td data-label="Jenis">${q.named ? "Menyebut nama" : "Umum"}</td>
        <td data-label="ChatGPT">${esc(q.chatgptOwn)}</td>
        <td data-label="Ringkasan AI Google">${esc(q.googleOwn)}</td>
      </tr>`,
    )
    .join("\n");

  const topBrands = pack.brands.slice(0, 8);
  const brandChart: BarChartBlock = {
    judul: "Frekuensi kemunculan merek pada pertanyaan umum di ChatGPT",
    satuan: "jawaban",
    item: topBrands.map((b) => ({
      nama: b.brand.replace(" (klinik Anda)", ""),
      nilai: Math.max(b.chatgptUnnamed, 0),
      milikKlinik: b.brand.includes("(klinik Anda)"),
    })),
  };

  const fetchedProfiles = pack.profiles.filter((p) => p.status === "terambil");
  const profRows = fetchedProfiles
    .map(
      (p) => `      <tr>
        <td data-label="Klinik">${esc(p.name)}${p.own ? " (klinik Anda)" : ""}</td>
        <td data-label="Rating">${p.rating !== null && p.rating !== undefined ? String(p.rating).replace(".", ",") : "-"}</td>
        <td data-label="Ulasan">${p.reviews !== null && p.reviews !== undefined ? formatIdNumber(p.reviews) : "-"}</td>
      </tr>`,
    )
    .join("\n");

  const ownNeedles = pack.ownNameForms.map((f) => f.trim().toLowerCase()).filter(Boolean);
  const quoteFigures: string[] = [];
  for (const item of Object.values(store)) {
    if (quoteFigures.length >= 3) break;
    if ((item.kind !== "chatgpt" && item.kind !== "google") || item.status !== "terambil") continue;
    const hit = ownNeedles.find((n) => item.text.toLowerCase().includes(n));
    if (!hit) continue;
    const line = item.text
      .split("\n")
      .map((l) => l.trim())
      .find((l) => l.length >= 25 && l.toLowerCase().includes(hit));
    if (!line) continue;
    quoteFigures.push(
      renderQuoteFigure({
        buktiId: item.id,
        sumberJenis: item.kind === "chatgpt" ? "chatgpt" : "google",
        labelSumber: item.label,
        kutipan: line.slice(0, 220),
      }),
    );
  }

  const body = `<header class="cover single">
  <div class="lede">
    <p class="brand">Laporan Dasar Audit Jawaban AI <span>${esc(pack.clinic.name)} · ${esc(pack.clinic.area)}</span></p>
    <div>
      <h1>Ringkasan data posisi ${esc(pack.clinic.name)} di jawaban ChatGPT dan Google.</h1>
      <p class="dek">Laporan dasar ini disusun langsung dari buku fakta audit tanpa penulisan AI sebagai cadangan angka terverifikasi.</p>
    </div>
  </div>
  <ul class="meta">
    <li>Dicek pada ${esc(auditDate)}</li>
    <li>${s.questionsTotal} pertanyaan calon pasien</li>
    <li>${s.chatgptTotalAnswers} jawaban ChatGPT</li>
    <li>${s.googleTotalShown} rangkuman AI di Google</li>
  </ul>
</header>

<main>
<section class="card">
  <p class="eyebrow"><b>01</b> Ringkasan kemunculan</p>
  <h2>Hasil kemunculan ${esc(pack.clinic.name)} per pertanyaan.</h2>
  ${renderCodeTiles(pack)}
  <table class="t">
    <thead><tr><th scope="col">Pertanyaan</th><th scope="col">Jenis</th><th scope="col">ChatGPT</th><th scope="col">Ringkasan AI Google</th></tr></thead>
    <tbody>
${qRows}
    </tbody>
  </table>
</section>

<section class="card">
  <p class="eyebrow"><b>02</b> Pesaing &amp; profil Google Maps</p>
  <h2>Perbandingan kemunculan merek dan ringkasan profil Google Maps.</h2>
  <div class="grid g-6-6">
    ${renderBarChart(brandChart)}
    <div>
      <table class="t">
        <thead><tr><th scope="col">Klinik</th><th scope="col">Rating</th><th scope="col">Ulasan</th></tr></thead>
        <tbody>
${profRows || '<tr><td colspan="3">Data profil Google Maps belum tersedia.</td></tr>'}
        </tbody>
      </table>
    </div>
  </div>
</section>

${quoteFigures.length ? `<section class="card"><p class="eyebrow"><b>03</b> Cuplikan kutipan asli</p><h2>Contoh kalimat asli yang menyebut ${esc(pack.clinic.name)}.</h2><div class="grid g-6-6">${quoteFigures.join("\n")}</div></section>` : ""}
</main>

${renderFooter(pack)}`;

  return renderHtmlShell(`Laporan Dasar Audit Jawaban AI · ${pack.clinic.name} · ${auditDate}`, body);
}

/** Raw Q&A archive rendered deterministically from the evidence store. */
export function buildLampiran(pack: CasePack, store: EvidenceStore): string {
  const lines: string[] = [
    `# Lampiran Pertanyaan dan Jawaban Lengkap · ${pack.clinic.name}`,
    "",
    `Audit ${pack.askedDates.join(" dan ") || "-"}`,
    "",
  ];
  for (const eng of [
    { prefix: "C", title: "## ChatGPT" },
    { prefix: "G", title: "## Ringkasan AI Google" },
  ] as const) {
    lines.push(eng.title, "");
    for (let round = 1; round <= 5; round++) {
      const roundRows: string[] = [];
      for (const q of pack.questions) {
        const id = `${eng.prefix}-${q.code}-${round}`;
        const item = store[id];
        if (!item) continue;
        const body =
          item.status === "terambil"
            ? item.text.trim()
            : `(${item.status === "tidak_muncul" ? "Ringkasan AI Google tidak muncul" : "Gagal terambil"})`;
        roundRows.push(`#### ${id} · ${q.text}\n\n${body}\n`);
      }
      if (roundRows.length) lines.push(`### Putaran ${round}`, "", ...roundRows);
    }
  }
  return lines.join("\n");
}

export type { CardViolation };
