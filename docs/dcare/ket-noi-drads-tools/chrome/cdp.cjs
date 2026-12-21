// Điều khiển Chrome hiện trên màn hình qua DevTools Protocol (cổng 9555), không cần thư viện.
// node cdp.cjs <lệnh> [tham số]   — TAB=<chuỗi trong url> để chọn tab (mặc định tab đầu)
//  tabs | new <url> | nav <url> | eval <js> | shot <file> | click <text|css> [index]
//  type <text> | key <Enter|Tab|Escape|Backspace> | wait <ms> | text [maxChars]
const PORT = 9555;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const [cmd, ...args] = process.argv.slice(2);

async function targets() {
  return (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).filter((t) => t.type === 'page');
}
async function connect() {
  const ts = await targets();
  const want = process.env.TAB;
  const t = (want && ts.find((x) => x.url.includes(want))) || ts[0];
  if (!t) throw new Error('không có tab');
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const pend = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.method === 'Page.javascriptDialogOpening') { console.log('dialog:', d.params.type, d.params.message); ws.send(JSON.stringify({ id: 999999, method: 'Page.handleJavaScriptDialog', params: { accept: true } })); } if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r, j) => { const i = ++id; pend.set(i, (d) => d.error ? j(new Error(d.error.message)) : r(d.result)); ws.send(JSON.stringify({ id: i, method, params })); });
  await fetch(`http://127.0.0.1:${PORT}/json/activate/${t.id}`);
  return { send, ws, t };
}
async function ev(send, js) {
  const r = await send('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
const FIND = (q, idx) => `(() => {
  const q = ${JSON.stringify(q)}; const idx = ${idx || 0};
  let els = [];
  try { els = [...document.querySelectorAll(q)]; } catch (e) {}
  if (!els.length) {
    const all = [...document.querySelectorAll('button,a,[role=button],[role=tab],[role=option],[role=menuitem],li,span,div,td,label,input,.ant-select-item-option')];
    els = all.filter((e) => { const t = (e.innerText || e.value || e.placeholder || '').trim(); return t === q; });
    if (!els.length) els = all.filter((e) => (e.innerText || '').trim().includes(q) && e.children.length < 4);
  }
  els = els.filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
  const e = els[idx]; if (!e) return null;
  e.scrollIntoView({ block: 'center' });
  const r = e.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, n: els.length, tag: e.tagName, txt: (e.innerText || '').slice(0, 60) };
})()`;
(async () => {
  if (cmd === 'tabs') { for (const t of await targets()) console.log(t.id.slice(0, 6), t.url); return; }
  if (cmd === 'new') { await fetch(`http://127.0.0.1:${PORT}/json/new?${args[0]}`, { method: 'PUT' }); await sleep(2500); return console.log('ok'); }
  const { send, ws } = await connect();
  try {
    if (cmd === 'nav') { await send('Page.navigate', { url: args[0] }); await sleep(Number(args[1] || 3500)); console.log(await ev(send, 'location.href')); }
    else if (cmd === 'eval') console.log(JSON.stringify(await ev(send, args[0])));
    else if (cmd === 'text') console.log((await ev(send, 'document.body.innerText')).replace(/\n+/g, ' | ').slice(0, Number(args[0] || 1500)));
    else if (cmd === 'shot') { const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 70 }); require('fs').writeFileSync(args[0], Buffer.from(r.data, 'base64')); console.log('saved', args[0]); }
    else if (cmd === 'clickaccept') { await send('Page.enable'); const p2 = await ev(send, FIND(args[0], Number(args[1] || 0))); if (!p2) throw new Error('không thấy: ' + args[0]); for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) send('Input.dispatchMouseEvent', { type, x: p2.x, y: p2.y, button: 'left', clickCount: 1 }).catch(()=>{}); await sleep(Number(args[2] || 6000)); console.log('clicked+accepted', p2.txt); }
    else if (cmd === 'click') {
      const p = await ev(send, FIND(args[0], Number(args[1] || 0)));
      if (!p) throw new Error('không thấy: ' + args[0]);
      await sleep(250);
      const p2 = await ev(send, FIND(args[0], Number(args[1] || 0)));
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p2.x, y: p2.y, button: 'left', clickCount: 1 });
      console.log('clicked', p2.tag, JSON.stringify(p2.txt), 'of', p2.n);
    }
    else if (cmd === 'xy') { const [x, y] = args.map(Number); for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); console.log('clicked', x, y); }
    else if (cmd === 'type') { await send('Input.insertText', { text: args[0] }); console.log('typed'); }
    else if (cmd === 'key') {
      const K = { Enter: [13, '\r'], Tab: [9, '\t'], Escape: [27, ''], Backspace: [8, ''], ArrowDown: [40, ''] }[args[0]];
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: args[0], code: args[0], windowsVirtualKeyCode: K[0], text: K[1] || undefined });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: args[0], code: args[0], windowsVirtualKeyCode: K[0] });
      console.log('key', args[0]);
    }
    else if (cmd === 'dialog') { send('Page.enable').catch(()=>{}); await sleep(500); console.log(JSON.stringify(await send('Page.handleJavaScriptDialog', { accept: args[0] !== 'no' }).catch(e=>e.message))); }
    else if (cmd === 'vshot') { // vshot <w> <h> <file> [js chạy trước khi chụp]: chụp ở khổ màn hình giả lập
      const [w, h, file, js] = args; await send('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: 1, mobile: +w < 768 });
      await sleep(1200); if (js) { console.log(JSON.stringify(await ev(send, js))); await sleep(1500); }
      const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); require('fs').writeFileSync(file, Buffer.from(r.data, 'base64'));
      console.log('overflowX', await ev(send, 'document.documentElement.scrollWidth + "/" + innerWidth'));
      await send('Emulation.clearDeviceMetricsOverride'); console.log('saved', file); }
    else if (cmd === 'wait') await sleep(Number(args[0]));
    else throw new Error('lệnh lạ ' + cmd);
  } finally { ws.close(); }
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
