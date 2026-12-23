/**
 * 通用网页截图（CDP 通道）
 *
 * 为什么不用 chrome --headless --screenshot：
 *   本机实测那条路会「静默失败」—— Chrome 起得来、user-data-dir 也建了，
 *   但既不出图也不报错。走了 CDP 才稳，而且能精确控视口。
 *
 * 用法：
 *   node scripts/shot.cjs <url|文件路径> <输出.png> [宽] [高] [可选: 整页高度] [--eval=脚本文件]
 *   例：node scripts/shot.cjs .workbuddy/preview/x.html out.png 1200 1180 1700
 *       （整页高度给了就用 captureBeyondViewport 截整页）
 *   --eval=脚本文件：截图前在同一页面执行该脚本（须返回 Promise），
 *       结果打印成 `EVAL: "<json>"`。用来量真实盒模型（getBoundingClientRect），
 *       ⛔ 不能传内联 JS —— 这里 readFileSync 的是**文件路径**。
 *
 * 只用 Node 内置能力（fetch + WebSocket，Node 21+ 自带），不装任何依赖。
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const CHROME = 'C:\\Users\\JiangYi\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9333 + Math.floor(Math.random() * 400);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitPort(port, timeout = 12000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (r.ok) return true;
    } catch (e) { /* 还没起来 */ }
    await sleep(120);
  }
  throw new Error('Chrome 调试端口没起来（port ' + port + '）');
}

async function shoot(src, outPath, width, height, fullHeight, evalFile) {
  const url = /^https?:\/\//.test(src)
    ? src
    : 'file:///' + path.resolve(src).replace(/\\/g, '/');

  const workDir = path.join(os.tmpdir(), 'shot-cdp-' + PORT);
  fs.mkdirSync(workDir, { recursive: true });

  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    '--disable-extensions', '--no-first-run', '--no-default-browser-check',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${workDir}`,
    'about:blank',
  ], { stdio: 'ignore' });

  let ws;
  try {
    await waitPort(PORT);

    // 新一点的 Chrome 要求 /json/new 用 PUT，用 GET 会 405
    const r = await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' });
    const target = await r.json();

    ws = new WebSocket(target.webSocketDebuggerUrl);
    let id = 0;
    const pending = new Map();
    const events = [];
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result);
      } else if (msg.method) events.push(msg.method);
    };
    const send = (method, params) => new Promise((res, rej) => {
      const myId = ++id;
      pending.set(myId, { res, rej });
      ws.send(JSON.stringify({ id: myId, method, params: params || {} }));
    });

    await send('Page.enable');
    // 视口是「截图窗口」，整页模式要把高度放大到内容高
    await send('Emulation.setDeviceMetricsOverride', {
      width, height: fullHeight || height, deviceScaleFactor: 1, mobile: false,
    });

    // 等首屏渲染完（load 事件 + 一点余量，确保字体与背景图落定）
    await send('Runtime.evaluate', { expression: 'new Promise(function(r){ if (document.readyState === "complete") r(1); else window.addEventListener("load", function(){r(1)}); })', awaitPromise: true });
    await sleep(500);

    // --eval=脚本文件：截图前同页执行，结果打印成 EVAL: "<json>"
    if (evalFile) {
      const code = fs.readFileSync(path.resolve(evalFile), 'utf8');
      const res = await send('Runtime.evaluate', {
        expression: code, awaitPromise: true, returnByValue: true,
      });
      const v = res && res.result ? res.result.value : undefined;
      console.log('EVAL: ' + JSON.stringify(v === undefined ? null : v));
    }

    const shotRes = await send('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: !!fullHeight,
    });

    fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
    fs.writeFileSync(outPath, Buffer.from(shotRes.data, 'base64'));
    console.log('OK ' + outPath + '  ' + fs.statSync(outPath).size + ' bytes');
  } finally {
    try { if (ws) ws.close(); } catch (e) { /* 忽略 */ }
    try { chrome.kill(); } catch (e) { /* 忽略 */ }
  }
}

const args = process.argv.slice(2);
const evalArg = args.find((a) => a.startsWith('--eval='));
const evalFile = evalArg ? evalArg.slice('--eval='.length) : '';
const [src, out, w, h, fh] = args.filter((a) => !a.startsWith('--'));
if (!src || !out) {
  console.error('用法: node scripts/shot.cjs <url|文件> <输出.png> [宽=375] [高=812] [整页高] [--eval=脚本文件]');
  process.exit(1);
}
shoot(src, out, Number(w) || 375, Number(h) || 812, fh ? Number(fh) : 0, evalFile)
  .catch((e) => { console.error('FAIL: ' + e.message); process.exit(1); });
