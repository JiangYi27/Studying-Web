/**
 * 统一管理员鉴权中间件（P1 基建）
 * 原来在 routes/admin/index.js 与 routes/admin/users.js 各有一份，现已收敛到此处，
 * 供 admin 路由汇总(index)、用户管理(users)、自助操作等共用。
 *
 * 校验逻辑：
 *  1) req.session.admin  —— 显式后台登录，确认为静态白名单/DB 管理员
 *  2) req.session.user   —— 复用主站会话，严格校验 role === '管理员' 并实时查 DB
 */
const staticUsersConfig = require('../config/users.js');
const store = require('../config/store');
const db = require('../db/database');

async function requireAdmin(req, res, next) {
  if (!req.session) {
    return res.status(401).json({ success: false, code: 'UNAUTHORIZED', error: '未登录或无权限', message: '未登录或无权限' });
  }

  // 路径 1：显式后台登录（session.admin）—— 一定是管理员
  if (req.session.admin) {
    const who = req.session.admin.username;
    const stillStatic = staticUsersConfig.users.some(
      u => u.username && u.username.toLowerCase() === String(who).toLowerCase()
    );
    if (stillStatic) return next();
    try {
      const dbAcc = await store.getAccount(who);
      if (dbAcc && dbAcc.role === '管理员') return next();
    } catch (_) {}
    req.session.admin = null;
    return res.status(401).json({ success: false, code: 'UNAUTHORIZED', error: '管理员权限已失效，请重新登录', message: '管理员权限已失效，请重新登录' });
  }

  // 路径 2：复用主站登录会话（严格校验 role === '管理员'，并实时查 DB 确认未降权）
  if (req.session.user) {
    if (req.session.user.role === '管理员') {
      const who = req.session.user.username;
      try {
        const dbAcc = await store.getAccount(who);
        if (dbAcc && dbAcc.role === '管理员') return next();
      } catch (_) {}
      const stillStatic = staticUsersConfig.users.some(
        u => u.username && u.username.toLowerCase() === String(who).toLowerCase()
          && (!u.role || u.role === '管理员')
      );
      if (stillStatic) return next();
      req.session.user = null;
      return res.status(401).json({ success: false, code: 'UNAUTHORIZED', error: '管理员权限已失效，请重新登录', message: '管理员权限已失效，请重新登录' });
    }
    // 普通学习者尝试访问后台：审计日志
    try {
      await db.addAuditLog('SYSTEM', '未授权访问后台',
        `用户 ${req.session.user.username}(${req.session.user.role}) 尝试访问 ${req.method} ${req.originalUrl}`,
        req.ip || '');
    } catch (_) {}
  }
  return res.status(401).json({ success: false, code: 'UNAUTHORIZED', error: '未登录或无权限', message: '未登录或无权限' });
}

module.exports = { requireAdmin };