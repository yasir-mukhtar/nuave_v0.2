#!/usr/bin/env bash
# Membuat orange.pdf dari orange.md: Pandoc ke HTML, lalu Chrome (Playwright) ke PDF A4.
set -euo pipefail
cd "$(dirname "$0")"
pandoc orange.md -s --embed-resources --css gaya.css -o orange.html
node -e '
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
  const p = await b.newPage();
  await p.goto("file://" + process.cwd() + "/orange.html");
  await p.pdf({ path: "orange.pdf", format: "A4", printBackground: true, displayHeaderFooter: false, preferCSSPageSize: true });
  await b.close();
})();'
pdfinfo orange.pdf | grep Pages
