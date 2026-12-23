/**
 * VIP 会员 · 业务逻辑（服务端权威）
 *
 * 三层优先级：**管理员 > VIP > 普通**。
 *  - 管理员**豁免一切 VIP 限制**（小江同学自己就是 ADMIN 静态账号，
 *    否则他自测时会被自己设的规则挡住）。
 *  - 总闸关闭 = **全站免费**：所有 VIP 权益直接对所有人开放，**限制全部解除**；
 *    授予记录保留不删，重开即恢复按授予判定。
 *    ⛔ 2026-11-18 修正：旧语义是"总闸关 → 非管理员一律退回普通档"，
 *       等于「把 VIP 身份抹掉、限制一条不减」—— 后台把总闸一关，用户端什么都没变，
 *       于是被当成"开关坏了、关不掉"。关掉会员功能应该是**不需要会员也能用**。
 *
 * VIP 状态永远 **读时聚合 + 懒判定**：取该用户名下「未撤销 + 未过期」里最优的一条。
 * ⛔ 不写进 user-data 的 data JSON —— 那是用户自己的数据，POST /api/user-data 会整份写回，
 *    会把管理员授予的权威状态污染掉。VIP 只走账号层（vip_grants 表）。
 */

const configUsers = require('../config/users');
const store = require('../config/store');
const db = require('../db/database');
const { getVipConfig } = require('../config/vip');
const { BENEFIT, isBenefitKey } = require('../config/vip-benefits');

/**
 * 管理员在状态里的 level 值。
 * ⚠️ 这是个**展示用的占位常量，不参与任何判定**（判定只看 isAdmin）。
 *    以前直接写裸的 99，看代码的人会以为"等级 99 有特殊待遇" —— 具名 + 注释。
 */
const ADMIN_LEVEL = 99;

// 静态账号（config/users.js 声明的，不在 MySQL accounts 表里）
const STATIC_NAMES = new Set(
  (configUsers.users || []).map((u) => String(u.username || '').toLowerCase())
);

function isStaticAccount(username) {
  return STATIC_NAMES.has(String(username || '').toLowerCase());
}

/**
 * 判管理员：优先用调用方传进来的 role 快照（来自 session，省一次查库）；
 * 没传时才查库，查不到再回落到静态账号名单。
 */
async function isAdmin(username, roleHint) {
  if (roleHint) return roleHint === '管理员';
  try {
    const acc = await store.getAccount(username);
    if (acc) return acc.role === '管理员';
  } catch (_) { /* 落到静态账号兜底 */ }
  return isStaticAccount(username);
}

/** 行 → 业务对象 */
function normalizeGrant(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    // ⚠️ vip_level 目前是**预留字段**，不参与任何判定（判定只看 isAdmin / 是否生效）。
    //    留着它只是为了将来要分档时不用改表结构；现在别拿它做任何 if。
    level: Number(row.vip_level) || 1,
    source: row.source || 'manual',
    grantedBy: row.granted_by || '',
    grantedAt: row.granted_at || null,
    expiresAt: row.expires_at || null,
    permanent: !row.expires_at,
    note: row.note || '',
  };
}

/**
 * 某条权益在**配置层面**是否开启（不看具体用户）。
 *
 * ⛔ 这是 `benefits.*` 的唯一读取点。
 *    2026-10-10 修：以前 `expCap` / `appearancePro` 这两条**从来没被读过** ——
 *    后台把开关关掉，VIP 照样能用，等于"开关是假的"。所有权益判断都必须过这里。
 */
function benefitOn(cfg, key) {
  // 未注册的 key 一律当"未启用"——防止代码里写错 key 却悄悄放行
  if (!isBenefitKey(key)) return false;
  return !!(cfg && cfg.benefits && cfg.benefits[key]);
}

/**
 * 某个账号的 VIP 状态 —— **唯一的权威判定入口**。
 * 所有门控（接口、页面、经验上限）都必须走它，不要各自读表。
 *
 * @param {string} username
 * @param {string} [roleHint] 会话里的 role 快照（'管理员' / '学习者'）
 * @returns {Promise<{
 *   enabled:boolean, isAdmin:boolean, isVip:boolean, level:number,
 *   expiresAt:string|null, permanent:boolean,
 *   benefits:Object, dailyExpCap:number, source:string
 * }>}
 */
async function vipStatusOf(username, roleHint) {
  const cfg = getVipConfig();
  const admin = await isAdmin(username, roleHint);
  // 经验上限这一条要**看配置开关**：关掉"经验上限提高" → 管理员也退回普通档数值。
  // （权益开关 = 该权益全站停用，管理员不豁免；见 hasBenefit 的说明）
  const capOn = benefitOn(cfg, BENEFIT.expCap);
  const gateOff = !cfg.enabled;

  // 管理员：豁免"总闸"与"授予记录"，但**不豁免单条权益开关**
  if (admin) {
    return {
      enabled: !!cfg.enabled,
      freeForAll: gateOff,
      isAdmin: true,
      isVip: true,
      level: ADMIN_LEVEL,
      expiresAt: null,
      permanent: true,
      benefits: { ...cfg.benefits },
      dailyExpCap: capOn ? cfg.levels.admin.dailyExpCap : cfg.levels.normal.dailyExpCap,
      source: 'admin',
    };
  }

  const base = {
    enabled: !!cfg.enabled,
    // 总闸关闭 = 全站免费。前端拿它显示"全站免费中"，别显示成"未开通 + 权益全生效"那种自相矛盾
    freeForAll: gateOff,
    isAdmin: false,
    isVip: false,
    level: 0,
    expiresAt: null,
    permanent: false,
    // ⚠️ 这里必须带配置值：hasBenefit 要先看"这条权益有没有被下线"，
    //    以前给 {} 会让"总闸关 = 全站免费"直接失效（每条都判成未启用）
    benefits: { ...cfg.benefits },
    // 总闸关 → 按 VIP 档发经验（全站免费时不该还卡着普通档额度）
    dailyExpCap: capOn ? (gateOff ? cfg.levels.vip.dailyExpCap : cfg.levels.normal.dailyExpCap) : cfg.levels.normal.dailyExpCap,
    source: '',
  };

  // 总闸关闭：全站免费，不需要查授予
  if (gateOff) return base;

  let grant = null;
  try {
    grant = await db.getActiveVipGrant(username);
  } catch (_) {
    return base; // 查库失败按普通处理，不要因此让整个请求 500
  }
  if (!grant) return base;

  const g = normalizeGrant(grant);
  return {
    ...base,
    isVip: true,
    level: g.level,
    expiresAt: g.expiresAt,
    permanent: g.permanent,
    benefits: { ...cfg.benefits },
    dailyExpCap: capOn ? cfg.levels.vip.dailyExpCap : cfg.levels.normal.dailyExpCap,
    source: g.source,
  };
}

/**
 * 是否享有某项权益。
 *
 * 三层语义（⭐ 2026-11-18 重定，修掉"总闸关不掉"）：
 *   ① **单条权益开关优先**：`benefits[key] === false` → 该权益**全站停用**，管理员也不给。
 *      （"我要临时下线翻译课程"必须对所有人生效，否则没法验证下线效果。）
 *   ② **总闸关闭 = 全站免费**：`enabled=false` 时该权益对**所有人**开放（管理员豁免与否已无意义）。
 *      ⛔ 旧语义是"关闸 → 非管理员退回普通档"，限制一条不减，后台看起来像"开关是坏的"。
 *      关掉会员功能的产品含义是"不需要会员也能用"，不是"取消所有人的会员身份"。
 *   ③ 其余：管理员恒真；普通人 = 总闸开 且 有生效授予。
 */
function hasBenefit(status, key) {
  if (!status) return false;
  if (!status.benefits || !status.benefits[key]) return false; // ① 单条权益下线
  if (status.isAdmin) return true;                             // ② 管理员
  if (!status.enabled) return true;                            // ②' 总闸关 = 全站免费
  return !!status.isVip;                                       // ③ 有授予才算
}

/** 有效每日经验上限（经验发放点用它） */
async function dailyExpCapFor(username, roleHint) {
  const s = await vipStatusOf(username, roleHint);
  return s.dailyExpCap;
}

/* ==================== 门控（业务逻辑，路由层只做薄封装） ====================
 *
 * 这两个函数是"某账号能看什么"的**唯一实现**。
 * 放这里而不是散在路由里，是为了：
 *   ① 以后小程序端（mpRouter）要接分档时直接复用，不会再抄一份；
 *   ② 能脱离 HTTP 单测。
 * ⚠️ 判定失败一律**按未授权**处理（门控宁可少给，不能多给）。
 */

/**
 * 该账号**被挡下**的课程模块清单（空数组 = 不挡）。
 * 模块清单来自 `config/vip.js` 的 `vipCourseModules`。
 */
async function deniedCourseModules(username, roleHint) {
  const cfg = getVipConfig();
  const mods = Array.isArray(cfg.vipCourseModules) ? cfg.vipCourseModules : [];
  if (!mods.length) return [];
  let status = null;
  try { status = await vipStatusOf(username, roleHint); } catch (_) { status = null; }
  return hasBenefit(status, BENEFIT.translationCourse) ? [] : mods.slice();
}

/**
 * 拓展知识：普通档每篇可读的**正文比例**（0~1）。
 * @returns {number} 1 = 全量（管理员 / 有 extensionFull / 比例配成 ≥1）；否则为配置的试读比例
 *
 * ⚠️ 2026-10-10 语义变更：旧机制是"按分类放行"（extensionFreeCategories），
 *    现改为"**每篇按字数试读前 N%**" —— 普通档任何分类都只能看前面一部分。
 */
async function extensionPreviewRatio(username, roleHint) {
  let status = null;
  try { status = await vipStatusOf(username, roleHint); } catch (_) { status = null; }
  if (hasBenefit(status, BENEFIT.extensionFull)) return 1;
  const cfg = getVipConfig();
  const r = Number(cfg.extensionPreviewRatio);
  if (!Number.isFinite(r) || r < 0) return 0.2;   // 配置坏了 → 退回默认 20%，宁少不多
  return Math.min(1, r);
}

/**
 * 拓展知识：该账号是否**受限**（需要遮罩提示升级）。
 * 便捷封装 —— 路由/前端都读它决定是否注入试读遮罩。
 */
async function extensionRestricted(username, roleHint) {
  return (await extensionPreviewRatio(username, roleHint)) < 1;
}

/**
 * 普通档的**外观锁定**：颜色类偏好强制值。
 * @returns {object|null} null = 不锁（管理员 / 有 appearancePro）；否则返回要强制的键值
 *
 * ⚠️ 只锁**颜色**（background / heroTheme / themeColor），字号、透明度、磨砂等仍由用户自定。
 *    键名与 `frontend/src/theme.js` 的 PREFS 对齐，改配置即可，不用改前端。
 */
async function normalAppearanceLock(username, roleHint) {
  let status = null;
  try { status = await vipStatusOf(username, roleHint); } catch (_) { status = null; }
  if (hasBenefit(status, BENEFIT.appearancePro)) return null;
  const cfg = getVipConfig();
  const lock = cfg.normalAppearance;
  if (!lock || typeof lock !== 'object' || Array.isArray(lock)) return null;
  return { ...lock };
}

/**
 * 汇总当前账号的**生效权益**，一次给前端（避免前端逐个 key 猜语义）。
 * @returns {object} 各权益的布尔生效值 + 试读占比 + 外观锁定
 *
 * ⚠️ 这里是"前端唯一该读的档位出口"。前端不要自己去 `benefits[key] && isVip` 拼逻辑 ——
 *    那等于把 hasBenefit 的三层语义抄一遍，漏掉"总闸/管理员/单条停用"任何一层都会错。
 */
async function entitlementsOf(username, roleHint) {
  let status = null;
  try { status = await vipStatusOf(username, roleHint); } catch (_) { status = null; }
  const previewRatio = await extensionPreviewRatio(username, roleHint).catch(() => 0.2);
  const appearanceLock = await normalAppearanceLock(username, roleHint).catch(() => null);
  return {
    isAdmin: !!status && !!status.isAdmin,
    isVip: !!status && !!status.isVip,
    vipEnabled: !!status && !!status.enabled,
    // 总闸关闭 = 全站免费：前端显示"全站免费中"，不要显示"未开通"（那会让用户以为还有锁）
    freeForAll: !!status && !status.enabled,
    level: status ? status.level : 0,
    extensionFull: hasBenefit(status, BENEFIT.extensionFull),
    extensionPreviewRatio: previewRatio,
    courseHighlight: hasBenefit(status, BENEFIT.courseHighlight),
    extFavorite: hasBenefit(status, BENEFIT.extFavorite),
    translationCourse: hasBenefit(status, BENEFIT.translationCourse),
    appearancePro: hasBenefit(status, BENEFIT.appearancePro),
    expCap: hasBenefit(status, BENEFIT.expCap),
    appearanceLock, // null = 不锁（颜色偏好自由）；对象 = 强制这些键的值
  };
}

/**
 * 拓展知识：该账号在**普通档**可看的分类清单。
 * @returns {string[]|null} null = 不过滤（管理员 / 有 extensionFull）
 *
 * @deprecated 2026-10-10：旧"按分类放行"机制已被 `extensionPreviewRatio`（按字数试读）取代。
 *   已全量迁移，**新代码不要再用它**。
 */

/* ==================== 授予 / 撤销 ==================== */

/**
 * 授予 / **续期** VIP。
 *
 * 语义（2026-10-10 修）：
 *  · 已有生效记录 → **在它上面顺延**，不再插新行（否则后台列表重复列同一人）；
 *  · 现有是**永久** → **保持永久**（只更新等级/备注）。⚠️ 绝不能走"顺延"分支 ——
 *    那会把永久记录降级成限时（2026-10-10 修掉的次生 bug）；
 *  · 请求 `permanent` → 把该行 `expires_at` 置 NULL；
 *  · 到期时间一律**在 SQL 端算**（`DATE_ADD(NOW(), …)`、`GREATEST(现有, NOW())`），
 *    避免 Node 与 MySQL 时区不一致时提前/延后到期。
 *
 * @param {string} username
 * @param {{days?:number, level?:number, by?:string, note?:string, permanent?:boolean, source?:string}} opts
 */
async function grant(username, opts = {}) {
  const cfg = getVipConfig();
  const permanent = !!opts.permanent;
  const days = Number(opts.days) > 0 ? Number(opts.days) : cfg.defaultDays;
  const level = Number(opts.level) > 0 ? Number(opts.level) : 1;
  const by = opts.by || '';
  const note = opts.note || '';

  let cur = null;
  try { cur = await db.getActiveVipGrant(username); } catch (_) { /* 查不到就当新建 */ }

  if (cur) {
    // ① 已是永久 → 保持永久，只改元数据
    if (!cur.expires_at) {
      return normalizeGrant(await db.updateVipGrant(cur.id, { level, grantedBy: by, note }));
    }
    // ② 请求改永久 → 清空到期时间
    if (permanent) {
      return normalizeGrant(await db.updateVipGrant(cur.id, { expiresAt: null, level, grantedBy: by, note }));
    }
    // ③ 续期 → SQL 端顺延
    return normalizeGrant(await db.extendVipGrant(cur.id, { days, level, grantedBy: by, note }));
  }

  // 没有生效记录 → 新建（到期时间同样交给 SQL 算）
  return normalizeGrant(await db.addVipGrant({
    username, level, source: opts.source || 'manual', grantedBy: by, days, permanent, note,
  }));
}

/** 撤销：把该用户所有生效中的授予标记 revoked_at（**不删行**，历史保留） */
async function revokeAll(username) {
  return db.revokeVipGrants(username);
}

/** 生效中的会员列表（后台页用） */
async function listMembers() {
  const rows = await db.listActiveVipGrants();
  return rows.map(normalizeGrant);
}

/**
 * 全量授予历史（含已过期 / 已撤销）。
 * state 由 SQL 算好（active / revoked / expired），这里只做行数限制与归一化。
 */
async function listHistory(limit) {
  const rows = await db.listVipHistory(limit);
  return rows.map((r) => ({ ...normalizeGrant(r), state: r.state || 'active', revokedAt: r.revoked_at || null }));
}

/**
 * 批量授予。
 *
 * ⚠️ **逐条处理、不中途停**：某个用户名不存在只记 failed，其余照常授予 ——
 *    批量操作最忌讳"一半成功一半没动还只报一个错"，所以返回逐条明细。
 *
 * @param {string[]} usernames
 * @param {{days?:number, permanent?:boolean, note?:string, by?:string}} opts
 * @returns {Promise<{granted:Object[], failed:{username:string, reason:string}[]}>}
 */
async function grantMany(usernames, opts = {}) {
  const list = (Array.isArray(usernames) ? usernames : [])
    .map((u) => String(u || '').trim())
    .filter(Boolean);
  // 去重（保序）：同一次粘贴里重复的名字不该授予两次（续期语义下会被顺延两次）
  const seen = new Set();
  const uniq = list.filter((u) => {
    const k = u.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  const granted = [];
  const failed = [];
  for (const u of uniq) {
    try {
      granted.push(await grant(u, opts));
    } catch (err) {
      failed.push({ username: u, reason: (err && err.message) || '授予失败' });
    }
  }
  return { granted, failed };
}

/**
 * 账号是否存在（静态账号 或 注册账号）。
 * ⚠️ 授予前的存在性校验 —— 否则会给不存在的用户名留下**孤儿授予记录**。
 */
async function accountExists(username) {
  if (isStaticAccount(username)) return true;
  try {
    return !!(await store.getAccount(username));
  } catch (_) {
    return false;
  }
}

module.exports = {
  ADMIN_LEVEL,
  isStaticAccount,
  isAdmin,
  accountExists,
  vipStatusOf,
  hasBenefit,
  benefitOn,
  dailyExpCapFor,
  deniedCourseModules,
  extensionPreviewRatio,
  extensionRestricted,
  normalAppearanceLock,
  entitlementsOf,
  grant,
  grantMany,
  revokeAll,
  listMembers,
  listHistory,
  normalizeGrant,
};
