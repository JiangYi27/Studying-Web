/**
 * 经验系统核心（服务端权威）
 *
 * 设计要点：
 *  - 经验只在此处发放（POST /progress、/user-data、/note 入口调用），前端仅展示
 *  - awarded 记录已发放过经验的小节，防"勾了取消再勾"重复刷
 *  - 每日上限 400（约认真学 2 小时的量），防肝帝碾压排行榜
 *  - expLog 流水保留最近 60 条，供顶栏详情弹窗展示
 *  - 曲线（v3 · 十级制，2026-11-24）：按旧 5 级并 1 级，老用户按 totalExp 自然映射，
 *          不掉级、不跳级；满级难度与旧 50 级制一致。
 *          各级需求 = 旧 5 级累计：300 / 450 / 650 / 900 / 1200 / 1500 / 2000 / 2000 / 2500 / 2500，
 *          10 级封顶（与前端 hud/levels.js 一致）
 *    节奏目标：与旧版相同（原来到 Lv50 ≈ 累计 13500，现在到 Lv10 同样 ≈ 累计 13500）
 */

// ==================== 规则常量 ====================
const RULES = {
  SECTION_DONE: 20,        // 完成小节（每小节仅首次）
  DAILY_FIRST: 12,         // 每日首次学习
  NOTE_FIRST: 8,           // 每日首篇笔记（内容非空才算）
  STREAK_BONUS_MAX: 45,    // 连续打卡加成上限（实际 = min(streak*3, 45)）
  DAILY_CAP: 400,          // 每日经验上限
};
const LEVEL_CAP = 10;
const LOG_LIMIT = 60;

/**
 * 各级升到下一级所需经验（按旧 5 级并 1 级累计，与前端 hud/levels.js 同源）
 * 旧 1-5→新1 / 6-10→新2 / 11-15→新3 / 16-20→新4 / 21-25→新5 /
 * 26-30→新6 / 31-35→新7 / 36-40→新8 / 41-45→新9 / 46-50→新10
 */
const EXP_NEEDS = [300, 450, 650, 900, 1200, 1500, 2000, 2000, 2500, 2500];
function getExpForLevel(lv) {
  const i = Math.max(1, Math.min(LEVEL_CAP, lv | 0)) - 1;
  return EXP_NEEDS[i];
}

/** 按累计经验重算等级（老数据迁移 / 发放后调用） */
function calcLevel(totalExp) {
  let lv = 1, rest = Math.max(0, totalExp | 0);
  while (lv < LEVEL_CAP && rest >= getExpForLevel(lv)) {
    rest -= getExpForLevel(lv);
    lv += 1;
  }
  return { level: lv, exp: lv >= LEVEL_CAP ? 0 : rest };
}

// ==================== 工具 ====================
function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** 今日已发放经验总和（从流水统计，防重复发放） */
function todayGained(data) {
  const log = Array.isArray(data.expLog) ? data.expLog : [];
  const t = todayKey();
  return log.reduce((s, e) => (e && e.date === t ? s + (e.amount || 0) : s), 0);
}

/** 追加流水（截断保留最近 LOG_LIMIT 条） */
function pushLog(data, source, amount, label) {
  if (!Array.isArray(data.expLog)) data.expLog = [];
  data.expLog.unshift({ date: todayKey(), ts: Date.now(), source, amount, label: label || '' });
  if (data.expLog.length > LOG_LIMIT) data.expLog.length = LOG_LIMIT;
}

/**
 * 发放经验的统一入口（含每日上限裁剪）
 *
 * @param {number} [cap] 每日上限；不传则用全局默认 RULES.DAILY_CAP。
 *   ⚠️ 由调用方按账号档位传入（`vipModel.dailyExpCapFor`）—— 本模块保持**纯函数**，
 *      不自己去查库，否则这个"服务端权威"的核心逻辑就没法单测了。
 * @returns {number} 实际发放数额（可能被上限截断为 0）
 */
function grant(data, source, amount, label, cap) {
  if (!amount || amount <= 0) return 0;
  const capV = Number(cap) > 0 ? Number(cap) : RULES.DAILY_CAP;
  const remain = capV - todayGained(data);
  if (remain <= 0) return 0;
  const real = Math.min(amount, remain);
  data.exp = num(data.exp) + real;
  data.totalExp = num(data.totalExp) + real;
  pushLog(data, source, real, label);
  return real;
}

function num(v, d = 0) {
  const n = typeof v === 'number' ? v : parseFloat(v);
  return isFinite(n) ? n : d;
}

/**
 * 完成小节：首次完成发 SECTION_DONE（awarded 防重）
 * @returns {{granted:number, leveledUp:boolean, before:number, after:number}}
 */
function awardSectionDone(data, sectionId, sectionTitle, cap) {
  data.awarded = data.awarded || {};
  data.awarded.sections = data.awarded.sections || {};
  const res = { granted: 0, leveledUp: false, before: num(data.level, 1), after: num(data.level, 1) };
  if (data.awarded.sections[sectionId]) return res; // 已发放过，不重复
  data.awarded.sections[sectionId] = true;
  const got = grant(data, 'section', RULES.SECTION_DONE, sectionTitle || '完成小节', cap);
  res.granted = got;
  finish(data, res);
  return res;
}

/**
 * 学习时长保存时：每日首次学习 + 打卡加成
 * 由 POST /user-data 在检测到"今天第一次出现学习记录"时调用
 */
function awardDailyStudy(data, streak, cap) {
  const res = { granted: 0, leveledUp: false, before: num(data.level, 1), after: num(data.level, 1) };
  let got = grant(data, 'daily', RULES.DAILY_FIRST, '每日首次学习', cap);
  // 连续打卡加成：min(streak*3, 45)，打卡 1 天起算
  const s = num(streak);
  if (s >= 1) {
    got += grant(data, 'streak', Math.min(s * 3, RULES.STREAK_BONUS_MAX), `连续打卡 ${s} 天加成`, cap);
  }
  res.granted = got;
  finish(data, res);
  return res;
}

/** 今日指定来源是否已发放过（防笔记防抖保存重复触发） */
function hasTodayGrant(data, source) {
  const log = Array.isArray(data.expLog) ? data.expLog : [];
  const t = todayKey();
  return log.some((e) => e && e.date === t && e.source === source);
}

/**
 * 保存笔记：每日首篇（内容非空）发 NOTE_FIRST
 * 由 POST /note 调用；同一天后续保存不再发放
 */
function awardNoteWrite(data, cap) {
  const res = { granted: 0, leveledUp: false, before: num(data.level, 1), after: num(data.level, 1) };
  if (hasTodayGrant(data, 'note')) return res; // 今天已发过笔记经验
  const got = grant(data, 'note', RULES.NOTE_FIRST, '每日首篇笔记', cap);
  res.granted = got;
  finish(data, res);
  return res;
}

/**
 * 幸运刮刮乐：服务端抽中结果后发放附赠经验。
 * 一天一次由调用方用 hasTodayGrant(data, 'scratch') + data.scratch.date 双重判定；
 * 这里再用来源流水兜底，避免任何路径绕过前端重复发放。
 */
function awardScratch(data, amount, label, cap) {
  const res = { granted: 0, leveledUp: false, before: num(data.level, 1), after: num(data.level, 1) };
  if (hasTodayGrant(data, 'scratch')) return res;
  const got = grant(data, 'scratch', num(amount), label || '幸运刮刮乐', cap);
  res.granted = got;
  finish(data, res);
  return res;
}

/** 发放后统一：重算等级、检测升级 */
function finish(data, res) {
  const { level, exp } = calcLevel(num(data.totalExp));
  res.after = level;
  res.leveledUp = level > res.before;
  data.level = level;
  data.exp = exp;
}

/**
 * 读取时的惰性迁移：level 与 totalExp 不匹配（老数据/导入数据）则重算
 * @returns {boolean} 是否发生了修正
 */
function migrateIfNeeded(data) {
  if (!data || typeof data !== 'object') return false;
  const { level } = calcLevel(num(data.totalExp));
  if (num(data.level, 1) !== level) {
    data.level = level;
    data.exp = calcLevel(num(data.totalExp)).exp;
    return true;
  }
  return false;
}

/** 组装返回给前端的经验状态 */
function expInfo(data, extra = {}) {
  const { level, exp } = calcLevel(num(data.totalExp));
  // cap 从 extra 里抽出来单独处理（其余字段原样透传），避免它作为一个多余字段漏进返回值
  const { cap, ...rest } = extra || {};
  return {
    level,
    exp,
    totalExp: num(data.totalExp),
    expNeed: getExpForLevel(level),
    todayGained: todayGained(data),
    // 回传**本账号档位**的上限：前端顶栏显示"今日 X / N"直接用它，不写死 400
    dailyCap: Number(cap) > 0 ? Number(cap) : RULES.DAILY_CAP,
    rules: RULES,
    expLog: (data.expLog || []).slice(0, 20),
    ...rest,
  };
}

module.exports = {
  RULES,
  LEVEL_CAP,
  getExpForLevel,
  calcLevel,
  awardSectionDone,
  awardDailyStudy,
  awardNoteWrite,
  awardScratch,
  hasTodayGrant,
  todayGained,
  migrateIfNeeded,
  expInfo,
  todayKey,
};
