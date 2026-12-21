// Tải lại tab D-SONO (cổng 6002), ghi lại các request /api/his và lỗi
const puppeteer = require('puppeteer-core');
const [shot] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9555', defaultViewport: { width: 1440, height: 900 } });
  const d = (await b.pages()).filter((x) => x.url().includes('localhost:6002')).pop();
  const log = [];
  d.on('response', async (r) => {
    if (r.url().includes('/api/')) log.push(`${r.status()} ${r.request().method()} ${r.url().replace('http://localhost:6002', '')}`);
  });
  d.on('dialog', (x) => x.accept());
  await d.bringToFront();
  await d.reload({ waitUntil: 'networkidle2' });
  await sleep(8000);
  console.log('url', d.url());
  console.log((await d.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ').slice(0, 600));
  console.log(JSON.stringify(log.filter((l) => /his|worklist|auth/.test(l)), null, 1));
  await d.screenshot({ path: shot });
  b.disconnect();
})().catch((e) => {
  console.error('ERR', e.message);
  process.exit(1);
});
