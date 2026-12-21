// Tab D-SONO: liệt kê nút; nếu truyền chữ thì bấm nút đó (khớp chứa), chấp nhận dialog, in nút + toast sau đó
const puppeteer = require('puppeteer-core');
const [shot, clickText] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9555', defaultViewport: { width: 1440, height: 900 } });
  const d = (await b.pages()).filter((x) => x.url().includes('localhost:6002')).pop();
  const log = [];
  d.on('response', (r) => {
    if (r.url().includes('/api/') && r.request().method() !== 'GET') log.push(`${r.status()} ${r.request().method()} ${r.url().replace('http://localhost:6002', '')}`);
  });
  d.on('dialog', async (x) => {
    log.push(`dialog ${x.type()}: ${x.message()}`);
    await x.accept();
  });
  await d.bringToFront();
  if (clickText) {
    const ok = await d.evaluate((t) => {
      const btn = [...document.querySelectorAll('button')].find((x) => x.innerText.replace(/\s+/g, ' ').trim().includes(t) && !x.disabled);
      if (btn) btn.click();
      return btn ? btn.innerText.replace(/\s+/g, ' ').trim() : null;
    }, clickText);
    console.log('click', JSON.stringify(ok));
    await sleep(5000);
  }
  console.log('url', d.url());
  const buttons = await d.evaluate(() => [...document.querySelectorAll('button')].filter((x) => x.offsetParent).map((x) => x.innerText.replace(/\s+/g, ' ').trim()).filter(Boolean));
  console.log('buttons', JSON.stringify([...new Set(buttons)].slice(0, 60)));
  console.log('text', (await d.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ').slice(0, 500));
  console.log('log', JSON.stringify(log, null, 1));
  await d.screenshot({ path: shot });
  b.disconnect();
})().catch((e) => {
  console.error('ERR', e.message);
  process.exit(1);
});
