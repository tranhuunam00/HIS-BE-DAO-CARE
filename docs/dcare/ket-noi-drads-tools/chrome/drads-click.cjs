// Bấm 1 nút theo chữ trên tab form-drad-v3 mới nhất; tự đóng tab cũ, tự chấp nhận dialog/xác nhận
const puppeteer = require('puppeteer-core');
const [shot, clickText] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9555', defaultViewport: { width: 1440, height: 900 } });
  const tabs = (await b.pages()).filter((x) => x.url().includes('localhost:5174'));
  const p = tabs.filter((x) => x.url().includes('form-drad-v3')).pop();
  for (const t of tabs) if (t !== p) await t.close().catch(() => {});
  console.log('tab', p.url());
  p.on('dialog', async (d) => {
    console.log('dialog', d.type(), d.message());
    await d.accept();
  });
  const clicked = await p.evaluate((t) => {
    const btn = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === t);
    if (btn) btn.click();
    return !!btn;
  }, clickText);
  console.log('click', clickText, clicked);
  await sleep(2500);
  const modalText = await p.evaluate(() => [...document.querySelectorAll('.ant-modal-wrap:not([style*="none"]) .ant-modal-content')].map((m) => m.innerText).join(' || '));
  console.log('modal', modalText.replace(/\n+/g, ' | ').slice(0, 400));
  const confirmed = await p.evaluate(() => {
    const ok = [...document.querySelectorAll('.ant-modal-wrap button, .ant-popconfirm button, .ant-popover button')].find((x) =>
      /^(OK|Đồng ý|Xác nhận|Có|Duyệt)$/i.test(x.innerText.trim()),
    );
    if (ok) ok.click();
    return ok ? ok.innerText : null;
  });
  console.log('confirm', confirmed);
  await sleep(4000);
  const toasts = await p.evaluate(() => [...document.querySelectorAll('.Toastify__toast, .ant-message-notice')].map((x) => x.innerText));
  console.log('toasts', JSON.stringify(toasts));
  const buttons = await p.evaluate(() => [...document.querySelectorAll('button')].map((x) => x.innerText.trim()).filter(Boolean));
  console.log('buttons', JSON.stringify([...new Set(buttons)]));
  await p.screenshot({ path: shot });
  b.disconnect();
})().catch((e) => {
  console.error('ERR', e.message);
  process.exit(1);
});
