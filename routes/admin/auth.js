/**
 * 管理后台鉴权路由（P1 基建：从 routes/admin/users.js 独立拆分）
 * 职责：管理员登录 / 登出 / 状态查询。与用户管理(CRUD)彻底分离。
 * 均为公开路由，登录/登出无需鉴权。
 */
const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('node:crypto');
const rateLimit = require('express-rate-limit');
const config = require('../../config');             // config/index：含静态账号 passwordHash/_envPassword
const staticUsersConfig = require('../../config/users');
const store = require('../../config/store');
const { logout } = require('../../middleware/sessionHandlers');
const { ok, fail } = require('../../utils/response');

const router = express.Router();

// 后台登录限流：防暴力破解
const adminLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: '登录尝试次数过多，请 15 分钟后再试' },
});

// ==================== 管理员登录（带限流） ====================
router.post('/login', adminLoginLimiter, async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return fail(res, 400, 'BAD_REQUEST', '请输入账号和密码');
  }
  const uname = username.trim();

  /* ---------- 登录源 1：静态管理员白名单（config/users.js，仅这里定义的才允许登录后台） ---------- */
  const staticAdmin = staticUsersConfig.users.find(
    (u) => u.username && u.username.toLowerCase() === uname.toLowerCase()
  );
  if (staticAdmin) {
    if (staticAdmin.role && staticAdmin.role !== '管理员') {
      return fail(res, 403, 'FORBIDDEN', '该账号无后台登录权限');
    }
    // 密码校验：优先 config/index 注入的 passwordHash，其次兼容明文 password / 环境变量
    let valid = false;
    if (staticAdmin.passwordHash) valid = bcrypt.compareSync(password, staticAdmin.passwordHash);
    else if (typeof staticAdmin.password === 'string') valid = password === staticAdmin.password;
    else {
      const merged = config.users.find(u => u.username && u.username.toLowerCase() === uname.toLowerCase());
      if (merged?.passwordHash) valid = bcrypt.compareSync(password, merged.passwordHash);
      else if (typeof merged?._envPassword === 'string') valid = password === merged._envPassword;
    }
    if (!valid) return fail(res, 401, 'UNAUTHORIZED', '账号或密码错误');

    req.session.admin = {
      username: staticAdmin.username,
      displayName: staticAdmin.displayName || staticAdmin.username,
      role: '管理员',
    };
    // 防会话固定后必须重新种 CSRF token：regenerate 会清空 session，
    // 不补种的话登录后每一个后台写请求都会被 csrfProtection 拦成 403。
    const csrfToken = crypto.randomBytes(32).toString('hex');
    if (typeof req.session.regenerate === 'function') {
      return req.session.regenerate((err) => {
        if (err) return fail(res, 500, 'INTERNAL', '登录失败，请重试');
        req.session.admin = { username: staticAdmin.username, displayName: staticAdmin.displayName || staticAdmin.username, role: '管理员' };
        req.session.csrfToken = csrfToken;
        return ok(res, { admin: req.session.admin, csrfToken });
      });
    }
    req.session.csrfToken = csrfToken;
    return ok(res, { admin: req.session.admin, csrfToken });
  }

  /* ---------- 登录源 2：数据库管理员账号（accounts.role === '管理员'） ---------- */
  let dbAccount = null;
  try {
    dbAccount = await store.getAccount(uname);
  } catch (err) {
    console.error('[admin/login]', err);
    return fail(res, 500, 'INTERNAL', '服务器内部错误，请稍后重试');
  }
  if (dbAccount) {
    if (dbAccount.role !== '管理员') {
      return fail(res, 403, 'FORBIDDEN', '该账号无后台登录权限（仅管理员角色可进入）');
    }
    if (!dbAccount.passwordHash) return fail(res, 401, 'UNAUTHORIZED', '账号或密码错误');
    const valid = bcrypt.compareSync(password, dbAccount.passwordHash);
    if (!valid) return fail(res, 401, 'UNAUTHORIZED', '账号或密码错误');

    req.session.admin = {
      username: dbAccount.username,
      displayName: dbAccount.displayName || dbAccount.username,
      role: '管理员',
    };
    const csrfToken = crypto.randomBytes(32).toString('hex');
    if (typeof req.session.regenerate === 'function') {
      return req.session.regenerate((err) => {
        if (err) return fail(res, 500, 'INTERNAL', '登录失败，请重试');
        req.session.admin = { username: dbAccount.username, displayName: dbAccount.displayName || dbAccount.username, role: '管理员' };
        req.session.csrfToken = csrfToken;
        return ok(res, { admin: req.session.admin, csrfToken });
      });
    }
    req.session.csrfToken = csrfToken;
    return ok(res, { admin: req.session.admin, csrfToken });
  }

  // 以上都没找到
  return fail(res, 401, 'UNAUTHORIZED', '账号或密码错误');
});

// ==================== 退出管理员 ====================
router.post('/logout', logout);

// ==================== 获取管理员状态 ====================
router.get('/status', (req, res) => {
  if (req.session && req.session.admin) {
    return ok(res, { loggedIn: true, admin: req.session.admin });
  }
  if (req.session && req.session.user && req.session.user.role === '管理员') {
    return ok(res, { loggedIn: true, admin: req.session.user });
  }
  return ok(res, { loggedIn: false });
});

module.exports = router;