const puppeteer = require('puppeteer-core');
const [url, shot] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9555', defaultViewport: { width: 1440, height: 900 } });
  const pages = await b.pages();
  const p = pages.find((x) => x.url().includes('localhost:5174')) || pages[pages.length - 1];
  await p.bringToFront();
  await p.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(3500);
  console.log('url', p.url());
  console.log((await p.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ').slice(0, 900));
  await p.screenshot({ path: shot });
  b.disconnect();
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
