/**
 * 微信小程序鉴权（Token 认证）
 *
 * 小程序真机不走浏览器的 Cookie 语义，express-session 那套在这里不可靠，
 * 因此为 /api/mp/* 单独提供一套 Bearer Token 认证：
 *   1. 登录时签发随机 token，落 mp_tokens 表（30 天有效）
 *   2. 请求头带 Authorization: Bearer <token>（或 X-Mp-Token: <token>）
 *   3. 校验通过后把 req.mpUser / req.username / req.site 挂好
 *
 * 隔离原则：本模块不读不写 req.session；/api/mp/* 在 server.js 中挂载于
 * session 与 csrfProtection 之前，Web 端现有鉴权链路完全不受影响。
 */
const crypto = require('node:crypto');
const db = require('../db/mysql');
const config = require('../config');

// token 有效期 30 天（与 Web 端"记住我"对齐）
const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

// 小程序默认站点：小江同学确认只做英语，故固定 grammar。
// 若账号无权访问（如老账号只开了 C 站），回落到其可访问的第一个站点，避免直接 403。
const DEFAULT_MP_SITE = process.env.MP_SITE_KEY || 'grammar';

function pad2(n) {
  return String(n).padStart(2, '0');
}

/** Date → MySQL DATETIME 字符串（连接池开了 dateStrings，两端格式保持一致） */
function toSqlDateTime(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} `
    + `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

/** 客户端传来的 token：优先 Authorization: Bearer，其次 X-Mp-Token */
function extractToken(req) {
  const auth = String(req.get('authorization') || '').trim();
  const m = /^Bearer\s+(.+)$/i.exec(auth);
  if (m) return m[1].trim();
  const raw = req.get('x-mp-token');
  return raw ? String(raw).trim() : '';
}

/** 签发并落库 */
async function issueToken(username) {
  const token = crypto.randomBytes(32).toString('hex'); // 64 hex chars
  const expires = new Date(Date.now() + TOKEN_TTL_MS);
  await db.run(
    'INSERT INTO mp_tokens (token, username, expires_at) VALUES (?, ?, ?)',
    [token, username, toSqlDateTime(expires)]
  );
  return { token, expiresAt: expires.toISOString() };
}

async function revokeToken(token) {
  if (!token) return;
  await db.run('DELETE FROM mp_tokens WHERE token = ?', [token]);
}

/** 清空某账号全部 token（改密码、后台踢人等场景） */
async function revokeUserTokens(username) {
  if (!username) return;
  await db.run('DELETE FROM mp_tokens WHERE username = ?', [username]);
}

/** 清理过期 token：随登录顺带执行，避免为此引入定时任务 */
async function purgeExpired() {
  try {
    await db.run('DELETE FROM mp_tokens WHERE expires_at < NOW()');
  } catch (_) { /* 清理失败不影响登录 */ }
}

/**
 * 复用 authRouter 的账号加载与 bcrypt 比对，避免两套逻辑漂移。
 * 延迟 require：规避模块加载顺序带来的潜在循环依赖。
 */
function authHelpers() {
  return require('../routes/authRouter');
}

/** 登录校验：支持用户名或邮箱 + 密码 */
async function verifyCredentials(login, password) {
  if (typeof login !== 'string' || typeof password !== 'string') return null;
  if (!login.trim() || !password) return null;
  const { findUser } = authHelpers();
  return findUser(login, password);
}

/** 按用户名读取账号（token 续期时用） */
async function getAccountByUsername(username) {
  const key = String(username || '').trim().toLowerCase();
  if (!key) return null;
  const { liveUsers } = authHelpers();
  const users = await liveUsers();
  return users.find((u) => u.username && u.username.toLowerCase() === key) || null;
}

/** 把 session.user 形状转成 token 场景下的携带信息（保持与 /api/auth/me 一致） */
function normalizeUser(src) {
  return {
    username: src.username,
    displayName: src.displayName || src.username,
    avatar: src.avatar || null,
    signature: src.signature || '',
    email: src.email || '',
    role: src.role || '学习者',
    allowedSites: config.visibleSitesFor(src),
  };
}

/** token → 账号对象 */
async function resolveToken(token) {
  if (!token) return null;
  const row = await db.get(
    'SELECT username, expires_at FROM mp_tokens WHERE token = ?',
    [token]
  );
  if (!row) return null;

  const expires = new Date(String(row.expires_at).replace(' ', 'T'));
  if (isNaN(expires.getTime()) || expires.getTime() < Date.now()) {
    await revokeToken(token); // 顺手清掉过期行
    return null;
  }

  const user = await getAccountByUsername(row.username);
  if (!user) {
    await revokeToken(token); // 账号已删除
    return null;
  }
  return normalizeUser(user);
}

/** 解析小程序当前站点：优先 grammar，无权访问时回落到第一个可访问站点 */
function resolveSiteFor(user) {
  const allowed = config.visibleSitesFor(user || {});
  if (!allowed.length) return null;
  let key = DEFAULT_MP_SITE;
  if (!allowed.includes(key)) {
    key = allowed[0];
    console.warn(`[mpAuth] 账号 ${user && user.username} 无权访问 ${DEFAULT_MP_SITE}，回落到 ${key}`);
  }
  return config.siteByKey[key] || null;
}

/** 公开站点信息（小程序端展示用，字段与 Web 端 /api/site/config 对齐的子集） */
function publicSite(site) {
  if (!site) return null;
  const featureRegistry = require('../config/features');
  return {
    key: site.key,
    name: site.name,
    subtitle: site.subtitle,
    theme: site.theme,
    logoText: site.logoText,
    logo: site.logo,
    targetDate: site.targetDate,
    features: featureRegistry.expandSiteFeatures(site.features, site.featureCustom),
    featureGroupOrder: site.featureGroupOrder || [],
  };
}

/** 鉴权中间件 */
async function requireMpAuth(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({ error: '未登录', code: 'NO_TOKEN' });
    }
    const user = await resolveToken(token);
    if (!user) {
      return res.status(401).json({ error: '登录已过期，请重新登录', code: 'TOKEN_INVALID' });
    }
    const site = resolveSiteFor(user);
    if (!site) {
      return res.status(403).json({ error: '该账号未开通任何站点', code: 'NO_SITE' });
    }
    req.mpToken = token;
    req.mpUser = user;
    req.username = user.username;
    req.site = site;
    next();
  } catch (err) {
    console.error('[mpAuth]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
}

/** 请求内取 token（登出用） */
function tokenOf(req) {
  return extractToken(req);
}

module.exports = {
  DEFAULT_MP_SITE,
  issueToken,
  revokeToken,
  revokeUserTokens,
  purgeExpired,
  verifyCredentials,
  resolveToken,
  resolveSiteFor,
  normalizeUser,
  publicSite,
  requireMpAuth,
  tokenOf,
};
