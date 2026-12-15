const { chromium } = require('playwright');
(async () => {
  const [,, html, pdf, nums] = process.argv;
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('file://' + html, { waitUntil: 'load' });
  const footer = '<div style="font-family:Arial;font-size:10pt;width:100%;text-align:center;color:#000"><span class="pageNumber"></span></div>';
  await p.pdf({ path: pdf, format: 'Letter', margin: { top: '1in', bottom: '1in', left: '1in', right: '1in' },
    displayHeaderFooter: nums === '1', headerTemplate: '<div></div>', footerTemplate: footer, printBackground: true });
  await b.close();
})();
