/**
 * 管理后台路由汇总入口
 * 挂载子路由，并导出 requireAdmin 中间件供 server.js 使用
 * 统一响应契约：成功 ok(res, data)、失败 fail(res, status, code, msg)
 */
const express = require('express');
const router = express.Router();
const store = require('../../config/store');    // 账号接口（listAccounts/getAccount），底层复用 db/database
const db = require('../../db/database');        // 审计日志 addAuditLog 等接口
const { requireAdmin } = require('../../middleware/requireAdmin');
const { ok, fail } = require('../../utils/response');

// 子路由
const authRouter = require('./auth');            // 管理员登录/登出/状态（公开）
const usersRouter = require('./users');          // 用户管理（内部自带 requireAdmin）
const contentRouter = require('./content');
const sitesRouter = require('./sites');
const extensionsRouter = require('./extensions');
const systemRouter = require('./system');
const noticesRouter = require('./notices');       // 功能更新公告管理
const contentGuardRouter = require('./content-guard'); // 内容安全检查（词表 / 命中记录 / 试跑）
const vipRouter = require('./vip');                   // VIP 会员管理（总闸 / 授予 / 撤销）
const appearanceRouter = require('./appearance');     // 站点默认外观（新用户初始主题）
const inviteRouter = require('./invite');             // 注册邀请码

// 挂载顺序说明：usersRouter 含 /:username 通配路由，必须挂载在最后，
// 否则 /sites、/stats 等单段路径会被通配路由吞掉（返回"用户不存在"）。
// usersRouter 内的公开路由（login/logout/status）均为精确路径，挂后面不影响匹配。

// /admin/knowledge/:siteKey 及子路由
router.use('/knowledge', requireAdmin, contentRouter);

// /admin/sites 及子路由
router.use('/sites', requireAdmin, sitesRouter);

// /admin/extension/upload, /admin/extension/:fileName, /admin/extension/preview/:fileName
router.use('/extension', requireAdmin, extensionsRouter);

// /admin/notices 及子路由（功能更新公告）
router.use('/notices', requireAdmin, noticesRouter);

// /admin/content-guard 及子路由（内容安全检查：词表 / 命中记录 / 在线试跑）
// ⛔ 这个路由返回的是**审核字典本身**和**用户原文片段** —— requireAdmin 绝不能漏。
// ⚠️ 必须挂在下面 usersRouter 之前（它含 /:username 通配，会吞掉单段路径）。
router.use('/content-guard', requireAdmin, contentGuardRouter);

// /admin/vip 及子路由（VIP 会员：总闸开关 / 授予 / 撤销）
// ⚠️ 同样必须挂在下面 usersRouter 之前（usersRouter 含 /:username 通配）。
router.use('/vip', requireAdmin, vipRouter);

// /admin/appearance（站点默认外观：新用户初始主题 / 欢迎区配色 / 字号 / 背景）
// ⚠️ 同样必须挂在下面 usersRouter 之前（usersRouter 含 /:username 通配）。
router.use('/appearance', requireAdmin, appearanceRouter);

// /admin/invite（注册邀请码：开关 / 查看 / 更换）
// ⚠️ 同样必须挂在下面 usersRouter 之前（usersRouter 含 /:username 通配）。
router.use('/invite', requireAdmin, inviteRouter);

// /admin/stats, /admin/stats/trends, /admin/stats/analytics, /admin/export, /admin/import, /admin/clear-data,
// /admin/content, /admin/audit-log, /admin/system-status, /admin/backup, /admin/recent-records
router.use('/system', requireAdmin, systemRouter);

// ==================== 管理员自助操作 ====================
// 修改管理员自身密码（必须在 usersRouter 之前挂载，避免被 /:username 吞路径）
const bcrypt = require('bcryptjs');
const rootConfig = require('../../config');
// 命名区分：本文件顶部已有 `authRouter = require('./auth')`（后台登录路由，第 14 行），
// 这里是主站 authRouter，仅借用它导出的 clearUsersCache。
const mainAuthRouter = require('../authRouter');
router.post('/self/change-password', requireAdmin, async (req, res) => {
  const { oldPassword, newPassword } = req.body || {};
  if (typeof oldPassword !== 'string' || typeof newPassword !== 'string') {
    return fail(res, 400, 'BAD_REQUEST', '参数不完整');
  }
  if (newPassword.length < 6) return fail(res, 400, 'BAD_REQUEST', '新密码至少 6 位');

  const sessionAdmin = req.session.admin || req.session.user;
  if (!sessionAdmin) return fail(res, 401, 'UNAUTHORIZED', '未登录');
  const username = sessionAdmin.username;

  // 1) 静态账号（config/users.js 声明的账号）：校验并更新 passwordHash
  //    密码由 config/index.js 从环境变量 USER_PASSWORD_<用户名> 哈希后注入 passwordHash，
  //    config/users.js 里并没有 password 字段，直接读会拿到 undefined 并抛 TypeError。
  const staticIdx = (rootConfig.users || []).findIndex(
    (u) => u.username && u.username.toLowerCase() === username.toLowerCase()
  );
  if (staticIdx >= 0) {
    const staticUser = rootConfig.users[staticIdx];
    // 未配置环境变量密码时没有 hash，无从校验原密码，拒绝自助改密
    if (!staticUser.passwordHash) {
      return fail(res, 400, 'NO_PASSWORD', '该账号未配置密码，无法自助修改');
    }
    let passwordOk = false;
    try {
      passwordOk = bcrypt.compareSync(oldPassword, staticUser.passwordHash);
    } catch (_) {
      passwordOk = false;
    }
    if (!passwordOk) return fail(res, 400, 'BAD_PASSWORD', '原密码不正确');

    const newHash = bcrypt.hashSync(newPassword, 10);
    // 进程内立即生效：登录校验（routes/authRouter.js 的 liveUsers）读的就是这份
    rootConfig.users[staticIdx].passwordHash = newHash;
    rootConfig.users[staticIdx]._envPassword = null;

    // 持久化到 MySQL；静态账号未入库时降级为仅内存生效，并如实告知调用方
    let persisted = false;
    try {
      persisted = !!(await store.updateAccount(username, { passwordHash: newHash }));
    } catch (err) {
      console.error('[admin/self/change-password] 静态账号落库失败:', err);
    }
    // 清掉 30 秒账号缓存，否则旧 hash 仍会被用于登录校验
    try { mainAuthRouter.clearUsersCache(); } catch (_) {}

    await auditAction(req, '修改自身密码',
      `[静态账号] ${username} 修改密码${persisted ? '' : '（仅内存，未落库）'}`);
    return ok(res, {
      persisted,
      message: persisted
        ? '密码已更新'
        : '密码已在当前进程更新；该账号不在数据库中，服务重启后会回退到环境变量配置的密码',
    });
  }

  // 2) 数据库账号（注册账号 / 已入库账号）
  const acc = await store.getAccount(username);
  if (!acc) return fail(res, 404, 'NOT_FOUND', '账号不存在');
  let dbPasswordOk = false;
  if (acc.passwordHash) {
    try {
      dbPasswordOk = bcrypt.compareSync(oldPassword, acc.passwordHash);
    } catch (_) {
      dbPasswordOk = false;
    }
  }
  if (!dbPasswordOk) return fail(res, 400, 'BAD_PASSWORD', '原密码不正确');

  const updated = await store.updateAccount(username, { passwordHash: bcrypt.hashSync(newPassword, 10) });
  if (!updated) return fail(res, 500, 'INTERNAL', '保存失败');
  try { mainAuthRouter.clearUsersCache(); } catch (_) {}
  await auditAction(req, '修改自身密码', `${username} 修改密码成功`);
  return ok(res, { persisted: true, message: '密码已更新' });
});

// 公开鉴权路由（/admin/login, /admin/logout, /admin/status）
// 无前缀挂载；挂在 usersRouter 之前，避免单段路径被 /users... 依次解析时产生歧义
router.use(authRouter);

// 最后挂载 usersRouter（用户管理）
// /admin/users, /admin/users/:username, /admin/users/:username/detail, /admin/users/:username/reset-password
router.use(usersRouter);

// ==================== 审计日志辅助 ====================
async function auditAction(req, action, detail) {
  try {
    const db = require('../../db/database');
    const adminUser = req.session.admin || req.session.user;
    await db.addAuditLog(adminUser ? adminUser.username : 'unknown', action, detail, req.ip || '');
  } catch (e) {}
}

module.exports = router;
module.exports.requireAdmin = requireAdmin;
module.exports.auditAction = auditAction;