// Liệt kê lựa chọn của các ô select trên màn đọc ca D-RADS (tab đang mở cổng 5174)
const puppeteer = require('puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9555', defaultViewport: { width: 1440, height: 900 } });
  const p = (await b.pages()).filter((x) => x.url().includes('form-drad-v3')).pop();
  await p.bringToFront();
  const sels = await p.$$('.ant-select-selector');
  for (let i = 0; i < sels.length; i++) {
    const ph = await p.evaluate((el) => el.innerText, sels[i]);
    await p.evaluate((el) => el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })), sels[i]);
    await sleep(800);
    const opts = await p.evaluate(() =>
      [...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].map((o) => o.innerText),
    );
    console.log(i, JSON.stringify(ph), '->', JSON.stringify(opts.slice(0, 8)), opts.length);
    await p.keyboard.press('Escape');
    await sleep(300);
  }
  b.disconnect();
})().catch((e) => {
  console.error('ERR', e.message);
  process.exit(1);
});
