const { chromium } = require('playwright');
const fs = require('fs');
const RT = fs.readFileSync('/tmp/claude-0/s/768748525030/scratchpad/dcrt.js','utf8');
const boards = JSON.parse(fs.readFileSync('/home/user/ui/canvas.json')).boards;
(async () => {
  const b = await chromium.launch();
  for (const [f, v] of Object.entries(boards)) {
    const p = await b.newPage({ viewport: { width: v.w, height: Math.min(v.h, 1000) } });
    try { await p.goto('file:///tmp/claude-0/s/768748525030/scratchpad/uitmp/' + f, { waitUntil: 'networkidle', timeout: 20000 }); } catch (e) {}
    await p.evaluate(RT);
    await p.waitForTimeout(400);
    const H = Math.max(v.h, await p.evaluate(() => Math.min(document.body.scrollHeight, 6000)));
    const H2 = Math.min(H, v.h + 200);
    const slice = v.w < 600 ? 900 : 1600; let i = 0;
    for (let y = 0; y < H2 - 80; y += slice, i++) {
      await p.screenshot({ path: `uishots/${f.replace('.dc.html','')}_${i}.jpg`, type: 'jpeg', quality: 82, fullPage: true,
        clip: { x: 0, y, width: v.w, height: Math.min(slice, H2 - y) } });
    }
    await p.close();
  }
  await b.close();
})();
