// Simpan teks, tautan, dan data terstruktur halaman setelah JavaScript berjalan.
// usage: node ambil.mjs <url...>  (keluaran di situs/)
import { chromium } from 'playwright';
import fs from 'node:fs';
(async () => {
  const urls = process.argv.slice(2);
  const b = await chromium.launch();
  const ctx = await b.newContext({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36', locale: 'id-ID' });
  for (const u of urls) {
    const p = await ctx.newPage();
    try {
      const r = await p.goto(u, { waitUntil: 'networkidle', timeout: 60000 });
      const text = await p.evaluate(() => document.body.innerText);
      const links = await p.evaluate(() => [...new Set([...document.querySelectorAll('a[href]')].map(a => a.href))]);
      const ld = await p.evaluate(() => [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => s.textContent));
      const name = u.replace(/https?:\/\//, '').replace(/[^a-z0-9]+/gi, '_').slice(0, 80);
      fs.writeFileSync(`situs/${name}.txt`, `URL ${u}\nSTATUS ${r && r.status()}\nTITLE ${await p.title()}\n\n${text}\n\n--- LINKS\n${links.join('\n')}\n\n--- LDJSON\n${ld.join('\n')}`);
      console.log(u, r && r.status(), text.length, links.length, 'ld', ld.length);
    } catch (e) { console.log(u, 'ERR', e.message.split('\n')[0]); }
    await p.close();
  }
  await b.close();
})();
