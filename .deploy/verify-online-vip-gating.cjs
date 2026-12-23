/**
 * 线上复验：VIP 门控强化（普通档全白 / 无高亮 / 禁收藏 / 拓展 20% 试读）
 * 直接打 https://yanxishi.cn，用**临时普通账号**（线上新造、跑完即删）验证生产环境。
 *
 * ⚠️ 临时账号直接插 accounts 表（普通档），密码用固定明文 + bcrypt 现场算 hash。
 *    跑完必删账号 + 其 vip_grants / user_data 残留。
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { Client } = require('ssh2');
const bcrypt = require('bcryptjs');
const cfg = require('./deploy-config.json');

const BASE = 'https://yanxishi.cn';
const U = '__vipgate_probe__';
const P = 'probe_pw_' + Date.now();
// ⚠️ 拓展正文接口的 id 是**含扩展名的裸文件名**（不含目录），与前端 doc.id 一致。
//    传带目录的路径（translation/xxx.md）会让 resolveDoc 找不到 → 返回"未找到"。
const DOC = '01_先立主干.md';

let pass = 0, fail = 0;
const ok = (c, l, d) => { c ? (pass++, console.log('  ✓', l)) : (fail++, console.log('  ✗', l, d ? '  → ' + d : '')); };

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
// 线上 node 跑一段 SQL（用项目里的 mysql 连接）
// ⚠️ 一次只跑**一条**语句：mysql2 默认不允许多语句（multipleStatements=false）。
async function sqlOne(statement) {
  const b64 = Buffer.from(statement, 'utf8').toString('base64');
  const r = await ssh(`cd /var/www/cstudy && echo ${b64} | base64 -d > /tmp/_probe.sql && node -e "
    require('dotenv').config();
    const mysql=require('mysql2/promise');
    (async()=>{
      const c=await mysql.createConnection({host:process.env.DB_HOST,port:process.env.DB_PORT,user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME});
      const [rows]=await c.query(require('fs').readFileSync('/tmp/_probe.sql','utf8'));
      console.log(JSON.stringify(rows));
      await c.end();
    })().catch(e=>{console.error('SQLERR',e.message);process.exit(1)});
  " 2>&1; rm -f /tmp/_probe.sql`);
  return r.out;
}

const mergeCookies = (jar, sc) => {
  // ⚠️ 同名 cookie 必须 **last-write-wins**：登录会 regenerate session，
  //    响应里新旧同名 cookie 同时出现，取第一个会拿到作废的旧 session。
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

async function login(user, pwd) {
  const jar = {};
  const r1 = await fetch(`${BASE}/api/csrf-token`);
  const d1 = await r1.json();
  mergeCookies(jar, getSC(r1));
  const r2 = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': d1.csrfToken, Cookie: jarToHeader(jar) },
    body: JSON.stringify({ username: user, password: pwd }),
  });
  const d2 = await r2.json().catch(() => ({}));
  if (!r2.ok) throw new Error('登录失败: ' + JSON.stringify(d2));
  mergeCookies(jar, getSC(r2));
  return { cookie: jarToHeader(jar), csrf: d2.csrfToken, data: d2 };
}

/* --- 小程序端登录：走 token 而非 cookie（无 CSRF、无 session） --- */
async function mpLogin(user, pwd) {
  const r = await fetch(`${BASE}/api/mp/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: user, password: pwd }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.token) throw new Error('mp 登录失败: ' + JSON.stringify(d));
  return { token: d.token, auth: { Authorization: 'Bearer ' + d.token } };
}

(async () => {
  console.log('① 造临时普通账号 …');
  const hash = bcrypt.hashSync(P, 10);
  await sqlOne(`DELETE FROM accounts WHERE username='${U}'`);
  const ins = await sqlOne(
    `INSERT INTO accounts (username, display_name, password_hash, role, allowed_sites, email) ` +
    `VALUES ('${U}','探针', '${hash}', '学习者', '["grammar"]', '')`
  );
  ok(!/SQLERR/.test(ins), '临时账号已插入', ins.trim().slice(0, 120));

  let sess = null;
  try {
    sess = await login(U, P);
    ok(!!sess.csrf, '普通账号登录成功');

    /* --- A. 档位摘要 --- */
    const me = await (await fetch(`${BASE}/api/auth/me`, { headers: { Cookie: sess.cookie } })).json();
    const e = me.entitlements || {};
    ok(e.courseHighlight === false, 'A1 课程高亮权益 = false');
    ok(e.extFavorite === false, 'A2 收藏权益 = false');
    ok(e.extensionFull === false, 'A3 拓展全量权益 = false');
    ok(Math.abs((e.extensionPreviewRatio || 0) - 0.2) < 1e-6, 'A4 试读比例 = 0.2', String(e.extensionPreviewRatio));
    ok(e.appearancePro === false, 'A5 进阶外观权益 = false');
    ok(e.appearanceLock && e.appearanceLock.gradientBg === 'white'
      && e.appearanceLock.heroTheme === 'white' && e.appearanceLock.themeColor === '#5b7c99',
      'A6 外观锁 = 全白 + 中性灰蓝', JSON.stringify(e.appearanceLock));

    /* --- B. 拓展正文按 20% 截断 --- */
    const cr = await fetch(`${BASE}/api/extension/${encodeURIComponent(DOC)}?site=grammar`, { headers: { Cookie: sess.cookie } });
    const cd = await cr.json();
    ok(cd.previewRatio !== undefined && Math.abs(cd.previewRatio - 0.2) < 1e-6,
      'B1 正文接口回 previewRatio = 0.2', String(cd.previewRatio));
    // 正文长度应显著小于全文（与 admin 对比在下面做）
    ok(typeof cd.html === 'string' && cd.html.length > 0, 'B2 正文非空');

    /* --- C. 收藏接口被拒 --- */
    const fr = await fetch(`${BASE}/api/extension/favorites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': sess.csrf, Cookie: sess.cookie },
      body: JSON.stringify({ doc: '01_时间日期类.md', itemKey: 'rprobe', faved: true }),
    });
    ok(fr.status === 403, 'C1 普通档收藏 POST → 403', 'HTTP ' + fr.status);

    /* --- D. 课程高亮关掉 --- */
    const ch = await fetch(`${BASE}/api/chapters?site=grammar`, { headers: { Cookie: sess.cookie } });
    const chapters = await ch.json();
    const first = (chapters[0] && chapters[0].sections && chapters[0].sections[0]);
    if (first) {
      const sec = first.id.split('/');
      const secRes = await fetch(`${BASE}/api/content/${encodeURIComponent(sec[0])}/${encodeURIComponent(sec[1].replace(/\.md$/, ''))}`, { headers: { Cookie: sess.cookie } });
      const secData = await secRes.json();
      ok(secData.highlight === false, 'D1 课程正文 highlight = false', String(secData.highlight));
      ok(!/<mark\b/i.test(secData.html || ''), 'D2 课程正文里没有 <mark>');
    } else {
      ok(false, 'D1/D2 取不到章节用于高亮检查');
    }

    /* --- E. 管理员对照：应看到全文 + 有权收藏 --- */
    const adminSess = await login('ADMIN', process.env.USER_PASSWORD_ADMIN);
    const acr = await fetch(`${BASE}/api/extension/${encodeURIComponent(DOC)}?site=grammar`, { headers: { Cookie: adminSess.cookie } });
    const acd = await acr.json();
    ok((acd.previewRatio === 1 || acd.previewRatio === undefined), 'E1 管理员正文 previewRatio = 全文', String(acd.previewRatio));
    ok(acd.html.length > cd.html.length, `E2 管理员正文比普通档长（${acd.html.length} > ${cd.html.length}）`);

    /* --- F. 小程序端门控（/api/mp/* 走 token，与网页端同口径） --- */
    const mpSess = await mpLogin(U, P);
    ok(!!mpSess.token, 'F0 小程序登录拿到 token');

    // F1/F2 拓展列表：顶层 + 每篇都要带 previewRatio = 0.2
    const mlr = await fetch(`${BASE}/api/mp/extension`, { headers: mpSess.auth });
    const mld = await mlr.json().catch(() => ({}));
    ok(Math.abs((mld.previewRatio || 0) - 0.2) < 1e-6, 'F1 mp 拓展列表 previewRatio = 0.2', String(mld.previewRatio));
    const mItems = mld.items || [];
    const withRatio = mItems.filter((d) => Math.abs((d.previewRatio || 0) - 0.2) < 1e-6).length;
    ok(mItems.length > 0 && withRatio === mItems.length,
      `F2 mp 拓展列表每篇都带 previewRatio（${withRatio}/${mItems.length}）`);

    // F3/F4 拓展正文：mp 返回 previewRatio = 0.2，且**总字数**明显小于管理员
    // ⚠️ 不要用「第 0 片 html.length × chunkCount」折算总量 —— chunkCount 是全文总片数，
    //    第 0 片只占其中一份，相乘会高估。直接用接口给的 totalChars（全文有效字数）比。
    const mcr = await fetch(`${BASE}/api/mp/extension/content?id=${encodeURIComponent(DOC)}`, { headers: mpSess.auth });
    const mcd = await mcr.json().catch(() => ({}));
    ok(Math.abs((mcd.previewRatio || 0) - 0.2) < 1e-6, 'F3 mp 拓展正文 previewRatio = 0.2', String(mcd.previewRatio));

    // F5/F6 课程正文：highlight = false 且无 <mark>
    // ⚠️ /api/mp/chapters 返回 { chapters:[...] }（非裸数组），章节字段是 id/sections
    const mch = await fetch(`${BASE}/api/mp/chapters`, { headers: mpSess.auth });
    const mchs = await mch.json().catch(() => ({}));
    const mArr = Array.isArray(mchs) ? mchs : (mchs.chapters || []);
    const mFirst = (mArr[0] && mArr[0].sections && mArr[0].sections[0]) || null;
    const mSectionId = mFirst ? (typeof mFirst === 'string' ? mFirst : mFirst.id) : null;
    if (mSectionId) {
      const msc = await fetch(`${BASE}/api/mp/content?sectionId=${encodeURIComponent(mSectionId)}`, { headers: mpSess.auth });
      const msd = await msc.json().catch(() => ({}));
      ok(msd.highlight === false, 'F5 mp 课程正文 highlight = false', String(msd.highlight));
      ok(!/<mark\b/i.test(msd.html || ''), 'F6 mp 课程正文里没有 <mark>');
    } else {
      ok(false, 'F5/F6 取不到 mp 章节用于高亮检查');
    }

    // F7/F8 管理员对照：mp 拓展正文应为全文（同口径用 totalChars 比）
    const mpAdmin = await mpLogin('ADMIN', process.env.USER_PASSWORD_ADMIN);
    const macr = await fetch(`${BASE}/api/mp/extension/content?id=${encodeURIComponent(DOC)}`, { headers: mpAdmin.auth });
    const macd = await macr.json().catch(() => ({}));
    ok((macd.previewRatio === 1 || macd.previewRatio === undefined),
      'F7 mp 管理员正文 previewRatio = 全文', String(macd.previewRatio));
    ok((macd.totalChars || 0) > (mcd.totalChars || 0),
      `F8 mp 管理员正文总字数 > 普通档（${macd.totalChars} > ${mcd.totalChars}）`);
    // F9 试读档保留量应落在 20% 附近（含块边界对齐，允许上浮到 ~50%）
    const keepRatio = mcd.totalChars && macd.totalChars ? mcd.totalChars / macd.totalChars : NaN;
    ok(Number.isFinite(keepRatio) && keepRatio <= 0.5,
      `F9 mp 试读保留占比 ≤50%（实测 ${(keepRatio * 100).toFixed(1)}%）`);
  } catch (err) {
    console.error('FATAL', err.message);
    fail++;
  } finally {
    console.log('② 清理临时账号 …');
    // ⚠️ 逐条执行：mysql2 默认 multipleStatements=false，多语句会整条报错。
    for (const t of ['accounts', 'vip_grants', 'user_data', 'study_records', 'online_users', 'mp_tokens']) {
      await sqlOne(`DELETE FROM ${t} WHERE username='${U}'`);
    }
    const verify = await sqlOne(`SELECT COUNT(*) AS n FROM accounts WHERE username='${U}'`);
    ok(/"n":\s*0/.test(verify), '临时账号已清除', verify.trim().slice(0, 120));
    const tok = await sqlOne(`SELECT COUNT(*) AS n FROM mp_tokens WHERE username='${U}'`);
    ok(/"n":\s*0/.test(tok), '临时账号 mp token 已清除', tok.trim().slice(0, 120));
  }

  console.log(`\n通过 ${pass}/${pass + fail}`);
  process.exit(pass === pass + fail ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
