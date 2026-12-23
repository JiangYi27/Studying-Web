/**
 * 用户管理路由（用户 CRUD；登录/登出/状态已拆分至 auth.js）
 * 依赖：bcrypt, config, store, staticUsersConfig, middleware/requireAdmin
 * 统一响应契约：成功 ok(res, data)、失败 fail(res, status, code, msg)
 */
const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');
const config = require('../../config');
const store = require('../../config/store');
const staticUsersConfig = require('../../config/users');
const db = require('../../db/database');          // 审计日志 addAuditLog
const expEngine = require('../../models/expModel'); // 等级上限与经验曲线（服务端权威）
const { clearUsersCache } = require('../authRouter'); // 写账号后清登录缓存，让可访问站点立即生效
const { requireAdmin } = require('../../middleware/requireAdmin');
const { ok, fail } = require('../../utils/response');

const VALID_ROLES = ['学习者', '管理员'];

/** 是否为静态白名单账号（config/users.js 中定义，完全只读） */
function isStaticAccount(username) {
  return staticUsersConfig.users.some(
    (u) => u.username && u.username.toLowerCase() === String(username).toLowerCase()
  );
}

/** 当前登录的管理员用户名 */
function currentAdminName(req) {
  return (req.session && (req.session.admin?.username || req.session.user?.username)) || null;
}

/** 查询账号在 DB 中的角色（静态账号返回 null） */
async function dbRoleOf(username) {
  try {
    const acc = await store.getAccount(username);
    return acc ? (acc.role || '学习者') : null;
  } catch (_) { return null; }
}

/** 站点 key 集合（用于校验 allowedSites 合法性） */
const knownSiteKeys = new Set((config.sites || []).map((s) => s.key));


// ==================== 获取所有用户 ====================
// 路由挂在 /users 前缀下（/api/admin/users），避免根路径 /:username 通配吞掉其他单段路径
router.get('/users', requireAdmin, async (req, res) => {
  try {
    const accounts = await store.listAccounts();
    const users = accounts.map((u) => ({
      username: u.username,
      displayName: u.displayName || u.username,
      role: u.role || '学习者',
      createdAt: u.createdAt,
      allowedSites: u.allowedSites || [],
      // 列表页要显示真实头像：原来只给首字符占位，管理员看不出谁是谁（2026-11-30）
      avatar: u.avatar || null,
      // 注册邮箱：后台列表/详情都要能看到用户注册时填的邮箱（2026-12-02）
      email: u.email || '',
    }));
    ok(res, { users });
  } catch (err) {
    console.error('[admin/users]', err);
    fail(res, 500, 'INTERNAL', '获取用户列表失败');
  }
});

// ==================== 获取单个用户 ====================
router.get('/users/:username', requireAdmin, async (req, res) => {
  const { username } = req.params;
  let account;
  try {
    account = await store.getAccount(username);
  } catch (err) {
    console.error('[admin/users-get]', err);
    return fail(res, 500, 'INTERNAL', '获取用户失败');
  }
  if (!account) {
    return fail(res, 404, 'NOT_FOUND', '用户不存在');
  }
  ok(res, {
    user: {
      username: account.username,
      displayName: account.displayName || account.username,
      role: account.role || '学习者',
      createdAt: account.createdAt,
      allowedSites: account.allowedSites || [],
      avatar: account.avatar || null,
    },
  });
});

// ==================== 创建用户 ====================
router.post('/users', requireAdmin, async (req, res) => {
  const { username, password, displayName, role, allowedSites } = req.body || {};

  if (!username || !password) {
    return fail(res, 400, 'BAD_REQUEST', '用户名和密码不能为空');
  }

  if (password.length < 6) {
    return fail(res, 400, 'BAD_REQUEST', '密码至少6位');
  }

  const finalRole = role || '学习者';
  if (!VALID_ROLES.includes(finalRole)) {
    return fail(res, 400, 'BAD_REQUEST', '无效的角色类型');
  }

  // 站点白名单校验（前端可多选；未传或非法则回退为默认站点）
  let finalSites = Array.isArray(allowedSites) && allowedSites.length
    ? allowedSites.filter((s) => knownSiteKeys.has(s))
    : (config.sites ? config.sites.map((s) => s.key) : ['grammar']);
  if (!finalSites.length) finalSites = config.sites ? config.sites.map((s) => s.key) : ['grammar'];

  let exists;
  try {
    exists = await store.getAccount(username);
  } catch (err) {
    console.error('[admin/users-create-check]', err);
    return fail(res, 500, 'INTERNAL', '创建用户失败');
  }
  if (exists) {
    return fail(res, 409, 'CONFLICT', '用户已存在');
  }

  const staticExists = config.users.some(
    (u) => u.username && u.username.toLowerCase() === username.trim().toLowerCase()
  );
  if (staticExists) {
    return fail(res, 409, 'CONFLICT', '用户名已存在');
  }

  const hash = bcrypt.hashSync(password, 10);
  let account;
  try {
    account = await store.addAccount({
      username: username.trim(),
      displayName: displayName && displayName.trim() ? displayName.trim() : username.trim(),
      passwordHash: hash,
      role: finalRole,
      allowedSites: finalSites,
    });
  } catch (err) {
    console.error('[admin/users-create]', err);
    return fail(res, 500, 'INTERNAL', '创建用户失败');
  }

  if (!account) {
    return fail(res, 500, 'INTERNAL', '创建用户失败');
  }

  ok(res, {
    user: {
      username: account.username,
      displayName: account.displayName,
      role: account.role,
      createdAt: account.createdAt,
    },
  });
  clearUsersCache(); // 新账号立即可见
});

// ==================== 更新用户 ====================
router.put('/users/:username', requireAdmin, async (req, res) => {
  const { username } = req.params;
  const { displayName, password, role, allowedSites } = req.body || {};

  // 静态白名单账号（config/users.js）完全只读：不可通过接口修改
  if (isStaticAccount(username)) {
    return fail(res, 403, 'FORBIDDEN', '静态管理员账号（config/users.js）不可通过后台修改');
  }

  let account;
  try {
    account = await store.getAccount(username);
  } catch (err) {
    console.error('[admin/users-put-check]', err);
    return fail(res, 500, 'INTERNAL', '更新用户失败');
  }
  if (!account) {
    return fail(res, 404, 'NOT_FOUND', '用户不存在');
  }

  const updates = {};

  if (displayName !== undefined && displayName.trim()) {
    updates.displayName = displayName.trim();
  }

  // 角色变更校验：
  //  - 目标账号是管理员 → 禁止降权（避免后台访问被误删/被攻击移除）
  //  - 目标账号是自己 → 禁止修改自己的角色（防自锁）
  if (role !== undefined) {
    if (!VALID_ROLES.includes(role)) {
      return fail(res, 400, 'BAD_REQUEST', '无效的角色类型');
    }
    const targetIsAdmin = (account.role || '学习者') === '管理员';
    const isSelf = currentAdminName(req) && currentAdminName(req).toLowerCase() === username.trim().toLowerCase();
    if (targetIsAdmin && role !== '管理员') {
      return fail(res, 403, 'FORBIDDEN', '管理员账号不可降级为学习者');
    }
    if (isSelf && role !== (account.role || '学习者')) {
      return fail(res, 403, 'FORBIDDEN', '不能修改自己的角色，请在 config/users.js 或数据库层调整');
    }
    updates.role = role;
  }

  if (password && password.length >= 6) {
    updates.passwordHash = bcrypt.hashSync(password, 10);
  }

  // 保存可访问站点（此前被静默丢弃的 bug）
  if (Array.isArray(allowedSites)) {
    const validSites = allowedSites.filter((s) => knownSiteKeys.has(s));
    if (validSites.length) updates.allowedSites = validSites;
  }

  if (Object.keys(updates).length === 0) {
    return fail(res, 400, 'BAD_REQUEST', '没有有效的更新字段');
  }

  let updated;
  try {
    updated = await store.updateAccount(username, updates);
  } catch (err) {
    console.error('[admin/users-put]', err);
    return fail(res, 500, 'INTERNAL', '更新用户失败');
  }
  if (!updated) {
    return fail(res, 500, 'INTERNAL', '更新用户失败');
  }

  ok(res, {
    user: {
      username: updated.username,
      displayName: updated.displayName,
      role: updated.role,
      allowedSites: updated.allowedSites || [],
    },
  });
  clearUsersCache(); // 站点/角色变更后清缓存，登录与已登录 /me 立即读取最新配置
});

// ==================== 删除用户 ====================
router.delete('/users/:username', requireAdmin, async (req, res) => {
  const { username } = req.params;

  if (isStaticAccount(username)) {
    return fail(res, 403, 'FORBIDDEN', '无法删除静态账号（定义在 config/users.js 中）');
  }

  let account;
  try {
    account = await store.getAccount(username);
  } catch (err) {
    console.error('[admin/users-del-check]', err);
    return fail(res, 500, 'INTERNAL', '删除失败');
  }
  if (!account) {
    return fail(res, 404, 'NOT_FOUND', '用户不存在');
  }

  // 管理员账号不可删除（防止后台访问被移除 / 误删管理员）
  if ((account.role || '学习者') === '管理员') {
    return fail(res, 403, 'FORBIDDEN', '管理员账号不可删除');
  }

  try {
    const deleted = await store.deleteAccount(username);
    if (!deleted) {
      return fail(res, 500, 'INTERNAL', '删除失败：数据库操作未生效');
    }
    // 同步删除用户本地 JSON 数据目录（学习进度、时长、徽章等文件数据）
    const userDataDir = path.join(__dirname, '..', '..', 'data', 'users', username);
    if (fs.existsSync(userDataDir)) {
      try { fs.rmSync(userDataDir, { recursive: true, force: true }); }
      catch (rmErr) { console.warn('[admin/delete-user] 清理用户数据目录失败:', rmErr.message); }
    }
    ok(res, {});
    clearUsersCache(); // 删除后清缓存，避免幽灵账号短暂残留
  } catch (err) {
    console.error('[admin/delete-user]', err);
    fail(res, 500, 'INTERNAL', '删除失败：' + (err.message || '未知错误'));
  }
});

// ==================== 重置用户密码 ====================
router.post('/users/:username/reset-password', requireAdmin, async (req, res) => {
  const { username } = req.params;
  const { newPassword } = req.body || {};

  if (!newPassword || newPassword.length < 6) {
    return fail(res, 400, 'BAD_REQUEST', '密码至少6位');
  }

  // 静态管理员密码来自 .env / config，不可通过接口重置
  if (isStaticAccount(username)) {
    return fail(res, 403, 'FORBIDDEN', '静态管理员账号（config/users.js）密码不可通过后台重置');
  }

  let account;
  try {
    account = await store.getAccount(username);
  } catch (err) {
    console.error('[admin/users-reset-check]', err);
    return fail(res, 500, 'INTERNAL', '重置密码失败');
  }
  if (!account) {
    return fail(res, 404, 'NOT_FOUND', '用户不存在');
  }

  const hash = bcrypt.hashSync(newPassword, 10);
  let updated;
  try {
    updated = await store.updateAccount(username, { passwordHash: hash });
  } catch (err) {
    console.error('[admin/users-reset]', err);
    return fail(res, 500, 'INTERNAL', '重置密码失败');
  }

  if (!updated) {
    return fail(res, 500, 'INTERNAL', '重置密码失败');
  }

  clearUsersCache(); // 同 /reset-password：缓存里含 passwordHash，不清则新密码最长 30 秒内登不上
  ok(res, { message: '密码重置成功' });
});

// ==================== 调整用户等级 ====================
// 统一写入该用户全部可用站点（用户决策：两站同一等级）；经验按等级曲线自动推算。
// 写 data.level / data.exp / data.totalExp，db.updateUserData 会自动刷新反规范化列（user_data.level 等），
// 段位/经验条/排行榜/后台详情据此全部自动同步。
router.put('/users/:username/level', requireAdmin, async (req, res) => {
  const { username } = req.params;
  const { level } = req.body || {};

  // 静态账号完全只读（与资料编辑一致）
  if (isStaticAccount(username)) {
    return fail(res, 403, 'FORBIDDEN', '静态管理员账号（config/users.js）不可通过后台修改');
  }

  // 校验等级范围（十级制，与 db.expForLevel / 前端 LEVEL_CAP 同源）
  const lv = Number(level);
  if (!Number.isInteger(lv) || lv < 1 || lv > expEngine.LEVEL_CAP) {
    return fail(res, 400, 'BAD_REQUEST', '等级需为 1-10 的整数');
  }

  let account;
  try {
    account = await store.getAccount(username);
  } catch (err) {
    console.error('[admin/user-level-check]', err);
    return fail(res, 500, 'INTERNAL', '调整等级失败');
  }
  if (!account) {
    return fail(res, 404, 'NOT_FOUND', '用户不存在');
  }

  // 规整可用站点（来源 config/sites.js），与 detail 端点保持一致
  const siteList = (config.sites && config.sites.length) ? config.sites : [{ key: 'grammar', name: '英语语法' }];
  let allowedSites = account.allowedSites;
  if (typeof allowedSites === 'string') {
    try { allowedSites = JSON.parse(allowedSites); } catch (_) { allowedSites = allowedSites.split(',').map((s) => s.trim()); }
  }
  if (!Array.isArray(allowedSites)) allowedSites = [];
  const targetKeys = allowedSites.length
    ? allowedSites.filter((k) => siteList.some((s) => s.key === k))
    : siteList.map((s) => s.key);
  if (!targetKeys.length) targetKeys.push('grammar');

  // 经验自动推算：当前级内 exp 取本级需求的一半（经验条约 50%），totalExp 为历史累计 + 当前级内
  const curNeed = db.expForLevel(lv);
  const expInside = Math.round(curNeed / 2);
  const totalExp = db.cumulativeUpToExclusive(lv) + expInside;

  try {
    // 逐站点写回（浅合并 data 字段，updateUserData 会刷新反规范化列）
    for (const siteKey of targetKeys) {
      await db.updateUserData(username, siteKey, { level: lv, exp: expInside, totalExp });
    }
  } catch (err) {
    console.error('[admin/user-level-write]', err);
    return fail(res, 500, 'INTERNAL', '调整等级失败');
  }

  clearUsersCache(); // /me 与登录态立即读取最新等级
  ok(res, { level: lv, sites: targetKeys, exp: expInside, totalExp });
});

// ==================== 获取用户详情 ====================
router.get('/users/:username/detail', requireAdmin, async (req, res) => {
  try {
    const { username } = req.params;
    const account = await store.getAccount(username);
    if (!account) return fail(res, 404, 'NOT_FOUND', '用户不存在');

    // 站点列表单一数据源（config/sites.js），账户可见站点在此规整成数组
    const siteList = (config.sites && config.sites.length) ? config.sites : [{ key: 'grammar', name: '英语语法' }];
    let allowedSites = account.allowedSites;
    if (typeof allowedSites === 'string') {
      try { allowedSites = JSON.parse(allowedSites); } catch (_) { allowedSites = allowedSites.split(',').map(s => s.trim()); }
    }
    if (!Array.isArray(allowedSites)) allowedSites = [];
    const targetKeys = allowedSites.length
      ? allowedSites.filter(k => siteList.some(s => s.key === k))
      : siteList.map(s => s.key);
    if (!targetKeys.length) targetKeys.push('grammar');

    // 动态统计 knowledge/<site> 目录下小节总数（md 文件个数）
    function countSections(siteKey) {
      const siteDir = path.join(__dirname, '..', '..', 'knowledge', siteKey);
      if (!fs.existsSync(siteDir)) return 0;
      let count = 0;
      const dirs = fs.readdirSync(siteDir, { withFileTypes: true }).filter(d => d.isDirectory());
      dirs.forEach(dir => {
        const files = fs.readdirSync(path.join(siteDir, dir.name)).filter(f => f.endsWith('.md') && f !== '_meta.md');
        count += files.length;
      });
      return count;
    }

    // 真实学习数据在 MySQL user_data（按 username × site_key），逐站点聚合而非读 c.json
    const perSite = [];
    const agg = { completedCount: 0, totalSections: 0, studyMinutes: 0, totalDays: 0, exp: 0, level: 1, streak: 0, lastStudyDate: null };
    const badgeMap = new Map();
    const activityItems = [];

    for (const siteKey of targetKeys) {
      const ud = await db.getUserData(username, siteKey) || {};
      const total = countSections(siteKey);
      const comps = (ud && typeof ud.completedSections === 'object') ? Object.values(ud.completedSections).filter(v => v).length : 0;
      const minutes = ud.totalStudyTime || 0;
      const bd = Array.isArray(ud.badges) ? ud.badges : [];
      (bd).forEach(b => badgeMap.set(b, true));

      perSite.push({
        key: siteKey,
        name: (siteList.find(s => s.key === siteKey) || {}).name || siteKey,
        completedSections: comps,
        totalSections: total,
        completionRate: total > 0 ? Math.round((comps / total) * 100) : 0,
        totalStudyTime: Math.floor(minutes / 60),
        streak: ud.streak || 0,
        totalDays: ud.totalDays || 0,
        exp: ud.totalExp || ud.exp || 0,
        level: ud.level || 1,
        lastStudyDate: ud.lastStudyDate || null,
        badges: bd,
      });

      agg.completedCount += comps;
      agg.totalSections += total;
      agg.studyMinutes += minutes;
      agg.totalDays += (ud.totalDays || 0);
      agg.exp += (ud.totalExp || ud.exp || 0);
      agg.level = Math.max(agg.level, ud.level || 1);
      agg.streak = Math.max(agg.streak, ud.streak || 0);
      if (ud.lastStudyDate && (!agg.lastStudyDate || ud.lastStudyDate > agg.lastStudyDate)) agg.lastStudyDate = ud.lastStudyDate;

      if (ud.sectionStudyTime) {
        Object.entries(ud.sectionStudyTime).forEach(([sec, t]) => activityItems.push({ section: sec, time: t }));
      }
    }

    activityItems.sort((a, b) => (b.time || 0) - (a.time || 0));
    const recentActivity = activityItems.slice(0, 5).map(a => ({
      section: a.section.split('/').pop().replace('.md', ''),
      time: a.time,
    }));

    ok(res, {
      detail: {
        username: account.username,
        displayName: account.displayName || account.username,
        email: account.email || '',
        role: account.role || '学习者',
        createdAt: account.createdAt,
        allowedSites: targetKeys,
        avatar: account.avatar || null,
        stats: {
          completedSections: agg.completedCount,
          totalSections: agg.totalSections,
          completionRate: agg.totalSections > 0 ? Math.round((agg.completedCount / agg.totalSections) * 100) : 0,
          totalStudyTime: Math.floor(agg.studyMinutes / 60),
          streak: agg.streak,
          totalDays: agg.totalDays,
          exp: agg.exp,
          level: agg.level,
          lastStudyDate: agg.lastStudyDate,
        },
        badges: Array.from(badgeMap.keys()),
        // 新增：逐站点学习明细，前端详情抽屉展示，便于多站点口径核对
        sites: perSite,
        recentActivity: recentActivity,
      },
    });
  } catch (err) {
    console.error('[admin/user-detail]', err);
    fail(res, 500, 'INTERNAL', '获取用户详情失败');
  }
});

module.exports = router;