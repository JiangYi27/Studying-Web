/**
 * 线上复验：拓展在线编辑「防写空」
 * 直接打 https://yanxishi.cn 的后台接口，确认防线在生产环境生效。
 *
 * 做法：临时靶文件放进线上真实分类目录 translation/，结束必删。
 */
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { Client } = require('ssh2');
const cfg = require('./deploy-config.json');

const BASE = 'https://yanxishi.cn';
const SITE = 'grammar';
const CAT = 'translation';
const FILE = '__e2e_safewrite__.md';
const REMOTE_DIR = `/var/www/cstudy/knowledge/extension/${CAT}`;
const REMOTE_FILE = `${REMOTE_DIR}/${FILE}`;
const ORIGINAL = '# 线上靶文件\n\n漏传参数时这段不能被清掉。\n';

let pass = 0, fail = 0;
const ok = (c, l) => { c ? (pass++, console.log('  ✓', l)) : (fail++, console.log('  ✗', l)); };

function ssh(cmd) {
  return new Promise((resolve, reject) => {
    const conn = new Client();
    let out = '';
    conn.on('ready', () => {
      conn.exec(cmd, (err, stream) => {
        if (err) { conn.end(); return reject(err); }
        stream.on('data', d => out += d.toString());
        stream.stderr.on('data', d => out += d.toString());
        stream.on('close', code => { conn.end(); resolve({ code, out }); });
      });
    }).on('error', reject).connect({ host: cfg.host, port: 22, username: cfg.user, password: cfg.password, readyTimeout: 20000 });
  });
}
// 用 base64 传内容，避免引号/换行在 ssh 命令里被吞
const writeRemote = async (content) => {
  const b64 = Buffer.from(content, 'utf8').toString('base64');
  return ssh(`echo ${b64} | base64 -d > ${REMOTE_FILE}`);
};
const readRemote = async () => {
  const r = await ssh(`cat ${REMOTE_FILE} 2>/dev/null | base64 -w0`);
  const line = (r.out || '').split('\n').map(s => s.trim()).filter(Boolean).pop() || '';
  try { return Buffer.from(line, 'base64').toString('utf8'); } catch (e) { return null; }
};

const mergeCookies = (jar, sc) => {
  for (const raw of sc) {
    if (!raw) continue;
    const pair = String(raw).split(';')[0];
    const eq = pair.indexOf('=');
    if (eq < 0) continue;
    jar[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
  }
  return jar;
};
const jarToHeader = (jar) => Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
const getSC = (r) => (r.headers.getSetCookie ? r.headers.getSetCookie() : [r.headers.get('set-cookie')]);

async function login() {
  const jar = {};
  const r1 = await fetch(`${BASE}/api/csrf-token`);
  const d1 = await r1.json();
  mergeCookies(jar, getSC(r1));
  const r2 = await fetch(`${BASE}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': d1.csrfToken, Cookie: jarToHeader(jar) },
    body: JSON.stringify({ username: 'ADMIN', password: process.env.USER_PASSWORD_ADMIN }),
  });
  const d2 = await r2.json();
  if (!r2.ok) throw new Error('登录失败: ' + JSON.stringify(d2));
  mergeCookies(jar, getSC(r2));
  return { cookie: jarToHeader(jar), csrf: d2.csrfToken };
}

async function put(sess, body) {
  const res = await fetch(`${BASE}/api/admin/extension/content/${encodeURIComponent(FILE)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': sess.csrf, Cookie: sess.cookie },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

(async () => {
  const sess = await login();
  await writeRemote(ORIGINAL);
  const seeded = await readRemote();
  ok(seeded === ORIGINAL, '线上靶文件已就位');

  // ① 漏传 content —— 线上必须拒
  let r = await put(sess, { site: SITE });
  ok(r.status >= 400, `① 漏传 content → 被拒（HTTP ${r.status}）`);
  ok((await readRemote()) === ORIGINAL, '   ① 线上原文完好（没被清空）');

  // ② null
  r = await put(sess, { site: SITE, content: null });
  ok(r.status >= 400, `② content=null → 被拒（HTTP ${r.status}）`);
  ok((await readRemote()) === ORIGINAL, '   ② 线上原文完好');

  // ③ 正常保存
  const NEW = '# 改过的\n\n线上新正文。\n';
  r = await put(sess, { site: SITE, content: NEW });
  ok(r.status === 200 && r.data.success, `③ 正常保存 → 成功（HTTP ${r.status}）`);
  ok((await readRemote()) === NEW, '   ③ 线上磁盘内容已更新');

  // ④ 有意清空仍允许
  r = await put(sess, { site: SITE, content: '' });
  ok(r.status === 200 && r.data.success, `④ 显式空串 → 允许（HTTP ${r.status}）`);

  // 清理
  await ssh(`rm -f ${REMOTE_FILE}`);
  const after = await ssh(`test -f ${REMOTE_FILE} && echo EXISTS || echo GONE`);
  ok(/GONE/.test(after.out), '线上靶文件已清理');

  console.log(`\n通过 ${pass}/${pass + fail}`);
  process.exit(pass === pass + fail ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
