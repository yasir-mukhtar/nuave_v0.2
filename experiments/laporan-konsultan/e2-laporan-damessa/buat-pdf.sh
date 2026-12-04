#!/usr/bin/env bash
# Membuat damessa.pdf dari damessa.md: Pandoc ke HTML, lalu Chrome (Playwright) ke PDF A4.
set -euo pipefail
cd "$(dirname "$0")"
pandoc damessa.md -s --embed-resources --css gaya.css -o damessa.html
node -e '
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
  const p = await b.newPage();
  await p.goto("file://" + process.cwd() + "/damessa.html");
  await p.pdf({ path: "damessa.pdf", format: "A4", printBackground: true, displayHeaderFooter: false, preferCSSPageSize: true });
  await b.close();
})();'
pdfinfo damessa.pdf | grep Pages
