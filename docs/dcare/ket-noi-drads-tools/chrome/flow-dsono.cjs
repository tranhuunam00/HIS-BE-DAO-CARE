// D-CARE link -> D-RADS (SSO) -> trang ca -> bấm D-SONO -> tab D-SONO (SSO) ; in URL, nội dung, request lỗi
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const [launchFile, caseId, shotDir] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const watch = (p, tag, bad) => {
  p.on('response', (r) => {
    if (r.status() >= 400) bad.push(`${tag} ${r.status()} ${r.request().method()} ${r.url().replace(/(code|sso)=[^&]*/g, '$1=***')}`);
  });
  p.on('pageerror', (e) => bad.push(`${tag} pageerror ${e.message}`));
  p.on('dialog', (d) => d.accept());
};
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9555', defaultViewport: { width: 1440, height: 900 } });
  const bad = [];
  const p = await b.newPage();
  watch(p, 'drads', bad);
  await p.bringToFront();
  await p.goto(fs.readFileSync(launchFile, 'utf8').trim(), { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(3000);
  console.log('drads landed', p.url());
  await p.goto(`http://localhost:5175/home/patients-diagnose/${caseId}`, { waitUntil: 'networkidle2' });
  await sleep(3000);
  const newTab = new Promise((resolve) => b.once('targetcreated', (t) => resolve(t)));
  const clicked = await p.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'D-SONO');
    if (btn) btn.click();
    return !!btn;
  });
  console.log('click D-SONO', clicked);
  const target = await Promise.race([newTab, sleep(15000).then(() => null)]);
  if (!target) throw new Error('Không thấy tab D-SONO mở ra');
  const d = await target.page();
  watch(d, 'dsono', bad);
  await sleep(9000);
  await d.bringToFront();
  console.log('dsono url', d.url().replace(/sso=[^&]*/, 'sso=***'));
  console.log((await d.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ').slice(0, 900));
  await d.screenshot({ path: `${shotDir}/dsono1.png` });
  console.log('bad', JSON.stringify(bad, null, 1));
  b.disconnect();
})().catch((e) => {
  console.error('ERR', e.message);
  process.exit(1);
});
