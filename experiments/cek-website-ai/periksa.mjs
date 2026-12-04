// Pemeriksa "seberapa mudah AI membaca website" — prototipe.
import { chromium } from 'playwright';
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const BOTS = {
  'GPTBot': 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)',
  'OAI-SearchBot': 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot)',
  'ChatGPT-User': 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot',
  'ClaudeBot': 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)',
  'PerplexityBot': 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)',
  'Googlebot': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
};
const ROBOT_AGENTS = ['GPTBot','OAI-SearchBot','ChatGPT-User','ClaudeBot','Claude-SearchBot','PerplexityBot','Google-Extended','Googlebot','Bingbot','CCBot'];

async function get(url, ua, ms = 15000) {
  const t0 = Date.now();
  try {
    const r = await fetch(url, { headers: { 'user-agent': ua, 'accept': 'text/html,*/*' }, redirect: 'follow', signal: AbortSignal.timeout(ms) });
    const body = await r.text();
    return { status: r.status, url: r.url, body, ms: Date.now() - t0, type: r.headers.get('content-type') || '', server: r.headers.get('server') || '' };
  } catch (e) { return { status: 0, error: String(e.cause?.code || e.name), body: '', ms: Date.now() - t0 }; }
}

function parseRobots(txt) {
  const groups = []; let cur = null, lastWasUA = false;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim(); if (!line) continue;
    const m = line.match(/^([\w-]+)\s*:\s*(.*)$/); if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === 'user-agent') { if (!lastWasUA) { cur = { agents: [], rules: [] }; groups.push(cur); } cur.agents.push(v.toLowerCase()); lastWasUA = true; }
    else { lastWasUA = false; if (cur && (k === 'allow' || k === 'disallow')) cur.rules.push({ k, v }); }
  }
  return groups;
}
function rootAllowed(groups, agent) {
  const a = agent.toLowerCase();
  let g = groups.filter(g => g.agents.includes(a));
  let via = agent;
  if (!g.length) { g = groups.filter(g => g.agents.includes('*')); via = '*'; }
  if (!g.length) return { allowed: true, via: 'tidak ada aturan' };
  let best = null;
  for (const r of g.flatMap(g => g.rules)) {
    if (r.k === 'disallow' && r.v === '') continue;
    const p = r.v.replace(/\*$/, '').replace(/\$$/, '');
    if ('/'.startsWith(p) || p === '/') { if (!best || p.length > best.p.length || (p.length === best.p.length && r.k === 'allow')) best = { p, k: r.k }; }
  }
  return { allowed: !best || best.k === 'allow', via };
}

function textOf(html) {
  return html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}
const words = t => (t.match(/[\p{L}\p{N}]{2,}/gu) || []).length;

function facts(text, html) {
  const t = text;
  return {
    telepon: /(\+62|\b62|\b0)[\s.-]?8\d{1,2}[\s.-]?\d{3,4}[\s.-]?\d{3,5}|\(0\d{2,3}\)\s?\d{5,8}|\b0\d{2,3}[\s.-]\d{6,8}/.test(t) || /wa\.me\/|api\.whatsapp\.com/.test(html),
    alamat: /\b(Jl\.?|Jalan|Ruko|Kec\.|Kecamatan|Kel\.|Kelurahan|Kota|Kab\.)\s/i.test(t),
    jamBuka: /(senin|selasa|rabu|kamis|jumat|jum'at|sabtu|minggu)[^.]{0,40}\d{1,2}[.:]\d{2}|\b\d{1,2}[.:]\d{2}\s?[-–]\s?\d{1,2}[.:]\d{2}/i.test(t),
    harga: /Rp\.?\s?\d/i.test(t),
    layanan: /(layanan|perawatan|treatment|scaling|behel|kawat gigi|veneer|implan|bleaching|tambal|cabut gigi|facial|laser|konsultasi)/i.test(t),
    dokter: /\b(drg\.|dr\.|dokter|Sp\.\w+)/i.test(t),
  };
}

function jsonld(html) {
  const out = [];
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { const j = JSON.parse(m[1].trim()); const walk = x => { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') { if (x['@type']) out.push(x); if (x['@graph']) walk(x['@graph']); } }; walk(j); } catch { out.push({ '@type': 'RUSAK' }); }
  }
  return out;
}
const LOCAL = /LocalBusiness|MedicalClinic|Dentist|MedicalBusiness|Physician|HealthAndBeautyBusiness|BeautySalon|DaySpa|Organization|Store|Restaurant/;

function meta(html) {
  const pick = re => (html.match(re) || [])[1]?.trim() || '';
  return {
    title: pick(/<title[^>]*>([\s\S]*?)<\/title>/i),
    description: pick(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)/i) || pick(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description/i),
    lang: pick(/<html[^>]+lang=["']([^"']+)/i),
    h1: (html.match(/<h1[\s>]/gi) || []).length,
    ogTitle: !!pick(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']*)/i),
    noindex: /<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/i.test(html),
  };
}

async function rendered(url) {
  const b = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); const p = await b.newPage({ userAgent: BROWSER_UA });
  try { try { await p.goto(url, { waitUntil: 'networkidle', timeout: 25000 }); } catch { await p.waitForTimeout(3000); } return await p.evaluate(() => document.body?.innerText || ''); }
  catch { return ''; } finally { await b.close(); }
}

export async function check(input) {
  let url = input.trim(); if (!/^https?:/.test(url)) url = 'https://' + url;
  const origin = new URL(url).origin;
  const human = await get(url, BROWSER_UA);
  const bots = {};
  for (const [n, ua] of Object.entries(BOTS)) { const r = await get(url, ua); bots[n] = { status: r.status, words: words(textOf(r.body)), error: r.error }; }
  const robotsRes = await get(origin + '/robots.txt', BROWSER_UA);
  const robotsTxt = robotsRes.status === 200 && !/<html/i.test(robotsRes.body) ? robotsRes.body : '';
  const groups = parseRobots(robotsTxt);
  const robots = Object.fromEntries(ROBOT_AGENTS.map(a => [a, rootAllowed(groups, a)]));
  const sitemapInRobots = /^\s*sitemap\s*:/im.test(robotsTxt);
  const sm = await get(origin + '/sitemap.xml', BROWSER_UA);
  const llms = await get(origin + '/llms.txt', BROWSER_UA);
  const raw = textOf(human.body);
  const rend = await rendered(url);
  const ld = jsonld(human.body);
  const local = ld.filter(x => LOCAL.test([].concat(x['@type']).join(',')));
  const L = local[0] || {};
  return {
    input, finalUrl: human.url, status: human.status, ms: human.ms, kb: Math.round(human.body.length / 1024), server: human.server,
    bots, robotsFound: !!robotsTxt, robots, sitemap: sitemapInRobots || (sm.status === 200 && /<(urlset|sitemapindex)/i.test(sm.body)),
    llmsTxt: llms.status === 200 && !/<html/i.test(llms.body) && llms.body.length > 20,
    rawWords: words(raw), renderedWords: words(rend),
    factsRaw: facts(raw, human.body), factsRendered: facts(rend, ''),
    meta: meta(human.body),
    schemaTypes: ld.map(x => [].concat(x['@type']).join('/')),
    schemaLocal: local.length ? { name: !!L.name, address: !!L.address, telephone: !!L.telephone, openingHours: !!(L.openingHours || L.openingHoursSpecification), geo: !!L.geo, sameAs: !!L.sameAs } : null,
    rawSample: raw.slice(0, 600),
  };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  for (const u of process.argv.slice(2)) console.log(JSON.stringify(await check(u), null, 1));
}
