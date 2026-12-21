// Mở link D-RADS trong Chrome thật, ghi mọi request lỗi (>=400) và URL cuối
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const [launchFile, shot] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9555', defaultViewport: { width: 1440, height: 900 } });
  const p = await b.newPage();
  await p.bringToFront();
  const bad = [];
  p.on('response', (r) => {
    if (r.status() >= 400) bad.push(`${r.status()} ${r.request().method()} ${r.url().replace(/code=.*/, 'code=***')}`);
  });
  p.on('requestfailed', (r) => bad.push(`FAILED ${r.url()} ${r.failure()?.errorText}`));
  await p.goto(fs.readFileSync(launchFile, 'utf8').trim(), { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(6000);
  console.log('url', p.url().replace(/code=.*/, 'code=***'));
  console.log((await p.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ').slice(0, 700));
  console.log('bad', JSON.stringify(bad, null, 1));
  await p.screenshot({ path: shot });
  b.disconnect();
})().catch((e) => {
  console.error('ERR', e.message);
  process.exit(1);
});
