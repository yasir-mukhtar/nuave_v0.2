#!/usr/bin/env bash
# Membuat nirmala.pdf dari nirmala.md: Pandoc ke HTML, lalu Chrome (Playwright) ke PDF A4.
set -euo pipefail
cd "$(dirname "$0")"
pandoc nirmala.md -s --embed-resources --css gaya.css -o nirmala.html
node -e '
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
  const p = await b.newPage();
  await p.goto("file://" + process.cwd() + "/nirmala.html");
  await p.pdf({ path: "nirmala.pdf", format: "A4", printBackground: true, displayHeaderFooter: false, preferCSSPageSize: true });
  await b.close();
})();'
pdfinfo nirmala.pdf | grep Pages
