/**
 * 后台 · VIP 会员管理路由
 *
 * 挂载：adminRouter 里 `router.use('/vip', requireAdmin, vipRouter)`
 * ⚠️ 必须挂在 usersRouter **之前**（usersRouter 含 `/:username` 通配，
 *    虽然本路由带 /vip 前缀不会撞车，但保持与 content-guard 一致的顺序更稳）。
 *
 * 能力：
 *   GET    /                 总闸状态 + 配置 + 生效会员列表
 *   PUT    /switch           一键开 / 关整个 VIP 功能（写配置，不动数据）
 *   PUT    /config           改个别权益开关 / 默认有效期（窄口，只认白名单字段）
 *   GET    /members          生效中的会员列表（带昵称）
 *   PUT    /members/:username 授予（days / permanent / note / level）
 *   DELETE /members/:username 撤销（标记 revoked_at，不删行）
 *   POST   /self             给自己开 VIP（自测用：默认 3650 天）
 *
 * 统一响应契约：成功 ok(res, data)、失败 fail(res, status, code, msg)
 */
const express = require('express');
const router = express.Router();
const store = require('../../config/store');
const db = require('../../db/database');
const vipModel = require('../../models/vipModel');
const extensionModel = require('../../models/extensionModel');
const { getVipConfig, saveVipConfig } = require('../../config/vip');
const { BENEFIT_KEYS, normalizeBenefits, listBenefitDefs } = require('../../config/vip-benefits');
const { ok, fail } = require('../../utils/response');

const USERNAME_RE = /^[A-Za-z0-9_.@-]{1,64}$/;

/** 写审计日志（本文件独立实现，避免 require admin/index.js 造成循环依赖） */
async function audit(req, action, detail) {
  try {
    const who = (req.session && (req.session.admin?.username || req.session.user?.username)) || 'unknown';
    await db.addAuditLog(who, action, detail || '', req.ip || '');
  } catch (_) { /* 审计失败不阻断业务 */ }
}

/** 当前操作者用户名 */
function actor(req) {
  return (req.session && (req.session.admin?.username || req.session.user?.username)) || '';
}

/** 配置的对外快照（只暴露前端要用的字段） */
function configSnapshot() {
  const c = getVipConfig();
  return {
    enabled: !!c.enabled,
    defaultDays: Number(c.defaultDays) || 30,
    // 只回已注册的 key（配置里若有幽灵 key 会被这里剔掉）
    benefits: normalizeBenefits(c.benefits),
    // 权益定义（label/desc/icon）由注册表派生 —— 前端不再硬编码清单
    benefitDefs: listBenefitDefs(c),
    levels: {
      normal: c.levels.normal.dailyExpCap,
      vip: c.levels.vip.dailyExpCap,
      admin: c.levels.admin.dailyExpCap,
    },
    // 普通档每篇可读比例（0~1）。后台用它做"试读比例"的滑块/输入框
    extensionPreviewRatio: Number(c.extensionPreviewRatio) || 0.2,
    extensionFreeCategories: [...(c.extensionFreeCategories || [])],
    // 全部分类（供后台渲染多选框）；取自 extensionModel 的内存权威副本，不 require JSON（避免缓存落后）
    allExtensionCategories: extensionModel.getSiteCategories('grammar')
      .map((x) => ({ key: x.key, label: x.label })),
  };
}

/** 用户名 → 昵称（静态账号不在 accounts 表里，查不到就用用户名本身） */
async function nameMapOf() {
  const accounts = await store.listAccounts();
  return new Map(accounts.map((a) => [String(a.username).toLowerCase(), a.displayName || a.username]));
}

// ==================== 总览 ====================
router.get('/', async (req, res) => {
  try {
    const [members, history, nameMap] = await Promise.all([
      vipModel.listMembers(),
      vipModel.listHistory(100),
      nameMapOf(),
    ]);
    const withName = (m) => ({ ...m, displayName: nameMap.get(String(m.username).toLowerCase()) || m.username });
    ok(res, {
      config: configSnapshot(),
      members: members.map(withName),
      history: history.map(withName),
    });
  } catch (err) {
    console.error('[admin/vip-list]', err);
    fail(res, 500, 'INTERNAL', '获取会员信息失败');
  }
});

// ==================== 一键总闸 ====================
router.put('/switch', async (req, res) => {
  const { enabled } = req.body || {};
  if (typeof enabled !== 'boolean') {
    return fail(res, 400, 'BAD_REQUEST', 'enabled 必须是布尔值');
  }
  try {
    const next = saveVipConfig({ enabled });
    await audit(req, 'VIP 总闸', `${enabled ? '开启' : '关闭'}全站 VIP 功能`);
    // ⚠️ 关闸**不删任何授予记录** —— 重开即恢复。
    ok(res, { config: configSnapshot(), enabled: !!next.enabled });
  } catch (err) {
    console.error('[admin/vip-switch]', err);
    fail(res, 500, 'INTERNAL', '切换总闸失败');
  }
});

// ==================== 个别权益开关 / 默认有效期（窄口） ====================
router.put('/config', async (req, res) => {
  const body = req.body || {};
  const patch = {};

  // 只认**注册表里已注册**的权益 key（写错 key 会被静默丢弃，而不是写进配置装样子）
  if (body.benefits && typeof body.benefits === 'object' && !Array.isArray(body.benefits)) {
    const b = {};
    for (const k of BENEFIT_KEYS) {
      if (typeof body.benefits[k] === 'boolean') b[k] = body.benefits[k];
    }
    if (Object.keys(b).length) patch.benefits = b;
  }
  if (body.defaultDays !== undefined) {
    const d = Number(body.defaultDays);
    if (!Number.isInteger(d) || d < 1 || d > 36500) {
      return fail(res, 400, 'BAD_REQUEST', '默认有效期需为 1-36500 的整数天');
    }
    patch.defaultDays = d;
  }
  // 普通档每篇试读比例（0~1）。允许 1 = 全量开放，相当于"拓展知识不再限 VIP"
  if (body.extensionPreviewRatio !== undefined) {
    const r = Number(body.extensionPreviewRatio);
    if (!Number.isFinite(r) || r < 0 || r > 1) {
      return fail(res, 400, 'BAD_REQUEST', '试读比例需为 0~1 之间的小数');
    }
    patch.extensionPreviewRatio = r;
  }
  // 普通档可看的拓展分类：只保留**真实存在**的分类 key，避免写出幽灵分类
  // ⚠️ 2026-11-18：这套"按分类放行"已被 extensionPreviewRatio（按字数试读）取代，
  //    保留写入是为了兼容旧配置字段，后台已不再提供勾选界面（勾了也不生效，别再加回去）。
  if (Array.isArray(body.extensionFreeCategories)) {
    const known = new Set(extensionModel.getSiteCategories('grammar').map((c) => c.key));
    patch.extensionFreeCategories = body.extensionFreeCategories
      .map((k) => String(k))
      .filter((k) => known.has(k));
  }
  if (!Object.keys(patch).length) {
    return fail(res, 400, 'BAD_REQUEST', '没有有效的配置字段');
  }

  try {
    saveVipConfig(patch);
    await audit(req, 'VIP 配置', JSON.stringify(patch));
    ok(res, { config: configSnapshot() });
  } catch (err) {
    console.error('[admin/vip-config]', err);
    fail(res, 500, 'INTERNAL', '保存配置失败');
  }
});

// ==================== 会员列表 ====================
router.get('/members', async (req, res) => {
  try {
    const members = await vipModel.listMembers();
    const accounts = await store.listAccounts();
    const nameMap = new Map(accounts.map((a) => [String(a.username).toLowerCase(), a.displayName || a.username]));
    ok(res, {
      members: members.map((m) => ({
        ...m,
        displayName: nameMap.get(String(m.username).toLowerCase()) || m.username,
      })),
    });
  } catch (err) {
    console.error('[admin/vip-members]', err);
    fail(res, 500, 'INTERNAL', '获取会员列表失败');
  }
});

// ==================== 授予 ====================
router.put('/members/:username', async (req, res) => {
  const { username } = req.params;
  if (!USERNAME_RE.test(String(username || ''))) {
    return fail(res, 400, 'BAD_REQUEST', '用户名不合法');
  }
  const { days, permanent, note, level } = req.body || {};

  // 账号必须存在（静态账号或注册账号）——避免给不存在的用户名开 VIP 留下孤儿记录
  if (!(await vipModel.accountExists(username))) {
    return fail(res, 404, 'NOT_FOUND', '账号不存在');
  }

  try {
    const g = await vipModel.grant(username, {
      days: Number(days) || undefined,
      permanent: !!permanent,
      level: Number(level) || undefined,
      note: typeof note === 'string' ? note.slice(0, 200) : '',
      by: actor(req),
    });
    await audit(req, '授予 VIP', `${username} ${g.permanent ? '永久' : `至 ${g.expiresAt}`}`);
    // 清账号缓存：/me 与登录态立即反映（VIP 本身不走缓存，但保持一致）
    try { require('../authRouter').clearUsersCache(); } catch (_) {}
    ok(res, { member: g });
  } catch (err) {
    console.error('[admin/vip-grant]', err);
    fail(res, 500, 'INTERNAL', '授予失败');
  }
});

// ==================== 撤销 ====================
router.delete('/members/:username', async (req, res) => {
  const { username } = req.params;
  if (!USERNAME_RE.test(String(username || ''))) {
    return fail(res, 400, 'BAD_REQUEST', '用户名不合法');
  }
  try {
    const n = await vipModel.revokeAll(username);
    await audit(req, '撤销 VIP', `${username}（${n} 条生效记录被标记撤销）`);
    try { require('../authRouter').clearUsersCache(); } catch (_) {}
    ok(res, { revoked: n });
  } catch (err) {
    console.error('[admin/vip-revoke]', err);
    fail(res, 500, 'INTERNAL', '撤销失败');
  }
});

// ==================== 批量授予 ====================
// 用法：粘贴一堆用户名（逗号 / 空格 / 换行分隔都行），一次性授予。
// ⚠️ 走 POST + /batch（不是 /members/:username），避免与单条授予的路径解析纠缠。
// ⚠️ 逐条处理、返回明细：部分失败也要让管理员知道**哪几个没成功**，而不是只报一个错。
router.post('/batch', async (req, res) => {
  const body = req.body || {};
  const raw = Array.isArray(body.usernames)
    ? body.usernames
    : String(body.usernames || '').split(/[\s,，;；\n]+/);
  const names = raw.map((u) => String(u || '').trim()).filter(Boolean);

  if (!names.length) return fail(res, 400, 'BAD_REQUEST', '请填写至少一个用户名');
  if (names.length > 100) return fail(res, 400, 'BAD_REQUEST', '一次最多 100 个用户名');

  const bad = names.filter((u) => !USERNAME_RE.test(u));
  if (bad.length) {
    return fail(res, 400, 'BAD_REQUEST', `用户名不合法：${bad.slice(0, 5).join('、')}${bad.length > 5 ? ' 等' : ''}`);
  }

  // 存在性校验：批量更要防孤儿记录（粘贴一长串时最容易混进不存在的账号）
  const missing = [];
  for (const u of names) {
    if (!(await vipModel.accountExists(u))) missing.push(u);
  }
  if (missing.length) {
    return fail(res, 404, 'NOT_FOUND', `账号不存在：${missing.slice(0, 5).join('、')}${missing.length > 5 ? ' 等' : ''}`);
  }

  try {
    const r = await vipModel.grantMany(names, {
      days: Number(body.days) || undefined,
      permanent: !!body.permanent,
      note: typeof body.note === 'string' ? body.note.slice(0, 200) : '',
      by: actor(req),
    });
    await audit(req, '批量授予 VIP', `${r.granted.length} 成功 / ${r.failed.length} 失败 ${r.permanent ? '永久' : `${body.days || '默认'}天`}`);
    try { require('../authRouter').clearUsersCache(); } catch (_) {}
    ok(res, { granted: r.granted.length, failed: r.failed });
  } catch (err) {
    console.error('[admin/vip-batch]', err);
    fail(res, 500, 'INTERNAL', '批量授予失败');
  }
});

// ==================== 授予历史（含过期 / 撤销） ====================
router.get('/history', async (req, res) => {
  try {
    const history = await vipModel.listHistory(Number(req.query.limit) || 100);
    const nameMap = await nameMapOf();
    ok(res, {
      history: history.map((m) => ({
        ...m,
        displayName: nameMap.get(String(m.username).toLowerCase()) || m.username,
      })),
    });
  } catch (err) {
    console.error('[admin/vip-history]', err);
    fail(res, 500, 'INTERNAL', '获取历史失败');
  }
});

// ==================== 给自己开 VIP（自测用） ====================
// 目的：小江同学自测"非管理员视角"时，需要一个能一键给自己开/关的入口。
// ⚠️ 管理员本来就豁免一切限制，所以这个入口主要是给"给别的账号开"和"验证链路"用的。
router.post('/self', async (req, res) => {
  const me = actor(req);
  if (!me) return fail(res, 401, 'UNAUTHORIZED', '未登录');
  const permanent = !!(req.body && req.body.permanent);
  try {
    const g = await vipModel.grant(me, {
      days: permanent ? undefined : 3650,
      permanent,
      note: '管理员自测',
      by: me,
    });
    await audit(req, '授予 VIP（自测）', `${me} ${permanent ? '永久' : `至 ${g.expiresAt}`}`);
    ok(res, { member: g });
  } catch (err) {
    console.error('[admin/vip-self]', err);
    fail(res, 500, 'INTERNAL', '操作失败');
  }
});

module.exports = router;
