// Đọc ca trên D-FORM v3 (tab form-drad-v3): chọn mẫu đọc + mẫu in, liệt kê nút; tuỳ chọn bấm 1 nút theo chữ
const puppeteer = require('puppeteer-core');
const [shot, clickText] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function pick(p, selIndex, optionText) {
  const sels = await p.$$('.ant-select-selector');
  await p.evaluate((el) => el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })), sels[selIndex]);
  await sleep(800);
  const ok = await p.evaluate((t) => {
    const o = [...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(
      (x) => !t || x.innerText.trim() === t,
    );
    if (o) o.click();
    return o ? o.innerText : null;
  }, optionText);
  await sleep(1500);
  return ok;
}
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9555', defaultViewport: { width: 1440, height: 900 } });
  const p = (await b.pages()).filter((x) => x.url().includes('form-drad-v3')).pop();
  await p.bringToFront();
  const msgs = [];
  p.on('response', (r) => {
    if (r.request().method() !== 'GET' && r.url().includes(':3001')) msgs.push(`${r.status()} ${r.request().method()} ${r.url()}`);
  });
  if (!clickText) {
    await p.reload({ waitUntil: 'networkidle2' });
    await sleep(3000);
    console.log('mẫu đọc:', await pick(p, 3, 'XQ Ngực thẳng - bình thường'));
    console.log('mẫu in:', await pick(p, 4, null));
  } else {
    const clicked = await p.evaluate((t) => {
      const btn = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === t);
      if (btn) btn.click();
      return !!btn;
    }, clickText);
    console.log('click', clickText, clicked);
    await sleep(2500);
    // Xác nhận hộp thoại (nếu có)
    const confirmed = await p.evaluate(() => {
      const ok = [...document.querySelectorAll('.ant-modal-root button, .ant-popconfirm button, .ant-popover button')].find((x) =>
        /^(OK|Đồng ý|Xác nhận|Có)$/i.test(x.innerText.trim()),
      );
      if (ok) ok.click();
      return ok ? ok.innerText : null;
    });
    if (confirmed) console.log('confirm', confirmed);
    await sleep(3000);
  }
  const buttons = await p.evaluate(() => [...document.querySelectorAll('button')].map((x) => x.innerText.trim()).filter(Boolean));
  console.log('buttons', JSON.stringify([...new Set(buttons)]));
  const toasts = await p.evaluate(() => [...document.querySelectorAll('.Toastify__toast, .ant-message-notice')].map((x) => x.innerText));
  console.log('toasts', JSON.stringify(toasts));
  console.log('writes', JSON.stringify(msgs));
  await p.screenshot({ path: shot, fullPage: false });
  b.disconnect();
})().catch((e) => {
  console.error('ERR', e.message);
  process.exit(1);
});
