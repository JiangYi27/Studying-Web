/**
 * user-data 的合并规则（Web 端 /api/user-data 与小程序端 /api/mp/user-data 共用）
 *
 * 抽出来的原因：这套规则很细（哪些字段服务端权威、统计怎么跨设备合并、
 * vocab 怎么按键合并），两端各写一份必然漂移，导致同一次写入在网页端
 * 和小程序端得到不同结果。
 */

function num(v, d = 0) {
  const n = typeof v === 'number' ? v : parseFloat(v);
  return isFinite(n) ? n : d;
}

// 统计字段一律非负：合并前 {...old, ...incoming} 会把 incoming 的负值带进 merged，
// 而下面"只取较大值"的逻辑不会纠正它，导致负数污染排行榜 SUM 与后台分桶。
function nonNeg(v) { return Math.max(0, num(v)); }

function localDateKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * 按学习记录逐日回溯计算当前连击（今天未记录从昨天起算，昨天也没有则 0）。
 * Web 首页 / 课程页、合并逻辑、小程序都按这一口径，Calendar 与「连击」数字才能对上。
 */
function calcStreakFromRecords(records, todayKey) {
  const rec = records || {};
  const has = (k) => num(rec[k]) > 0;
  const parts = String(todayKey).split('-').map(Number);
  const cursor = new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
  if (!has(todayKey)) cursor.setDate(cursor.getDate() - 1);
  let n = 0;
  while (has(localDateKey(cursor))) {
    n += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return n;
}

// 服务端权威字段：不允许前端覆盖（防篡改经验）。
// ⚠️ 无条件使用服务端值：新账号首次写入时 old={}，若只在 old[f] !== undefined
//    时才保护，前端就能在"第一次 POST /user-data"时直接塞 totalExp/level 满级。
//    这里统一以 old 为准；old 没有该键时给安全基线（而不是沿用 incoming）。
const SERVER_OWNED_FIELDS = ['exp', 'level', 'totalExp', 'awarded', 'expLog'];
const SERVER_OWNED_DEFAULTS = { exp: 0, level: 1, totalExp: 0, awarded: {}, expLog: [] };

/** 取服务端权威字段的值：old 有则用 old，否则用安全基线，绝不读 incoming */
function serverOwnedValue(oldData, field) {
  return oldData[field] !== undefined ? oldData[field] : SERVER_OWNED_DEFAULTS[field];
}

/**
 * 把服务端权威字段无条件写回 merged（调用方在 {...old, ...incoming} 之后调用）。
 * Web /user-data 与小程序 /user-data 必须都调用，口径由本模块统一。
 */
function applyServerOwned(merged, oldData) {
  SERVER_OWNED_FIELDS.forEach((f) => { merged[f] = serverOwnedValue(oldData, f); });
  return merged;
}

// 独立接口管理的字段：由 /api/progress、/api/note、/api/ext-fav、/api/last-section 等专门读写，
// user-data 全量写回时保留服务端值，避免旧设备快照覆盖新写入的数据
// （lastSection 尤其重要：它是"上次读到哪一节"，旧设备的快照里那份是旧的，
//   整份写回会把新设备刚记的断点顶掉）
const INDEPENDENT_FIELDS = ['progress', 'completedSections', 'notes', 'extFavorites', 'lastSection', 'scratch'];

// 学习统计跨设备合并：旧设备快照写回时，不回退、不覆盖其他设备的增量
function mergeStudyStats(oldData, incoming) {
  const out = {};
  // 只增不减的数值（两侧都钳到非负，避免注入负值污染排行榜）
  ['totalStudyTime', 'streak', 'totalDays'].forEach((k) => {
    const b = nonNeg(incoming[k]);
    const a = nonNeg(oldData[k]);
    // 总是输出钳后的较大值：既保证 incoming 负值不穿透 spread，也顺手修正 old 里的历史负值
    out[k] = Math.max(a, b);
  });
  // 键级对象：日期→分钟 / 小节→分钟，逐键取较大值（同样钳非负）
  ['studyRecords', 'sectionStudyTime'].forEach((k) => {
    const ov = (oldData[k] && typeof oldData[k] === 'object') ? oldData[k] : {};
    const iv = (incoming[k] && typeof incoming[k] === 'object') ? incoming[k] : {};
    const merged = {};
    Object.entries(ov).forEach(([key, val]) => { merged[key] = nonNeg(val); });
    Object.entries(iv).forEach(([key, val]) => {
      const n = nonNeg(val);
      if (n > num(merged[key])) merged[key] = n;
    });
    if (Object.keys(merged).length) out[k] = merged;
  });
  // 连击以 studyRecords 为唯一事实源重算：断签或历史脏数据不会让「连击」虚高
  if (out.studyRecords && Object.keys(out.studyRecords).length) {
    out.streak = calcStreakFromRecords(out.studyRecords, localDateKey(new Date()));
  }
  // 布尔标记：任一设备触发过即为真
  ['studiedEarly', 'studiedAtNight'].forEach((k) => {
    if (incoming[k]) out[k] = true;
  });
  // 连击基准日：取较新
  if (oldData.lastStudyDate && incoming.lastStudyDate &&
      String(incoming.lastStudyDate) > String(oldData.lastStudyDate)) {
    out.lastStudyDate = incoming.lastStudyDate;
  }
  return out;
}

// 词汇数据按 key 逐键合并：离线/旧设备的快照只带自己有的键，
// 整体覆盖会抹掉云端其他设备已同步的进度，因此云端独有键一律保留。
//
// ⚠️ 2026-12-23：这里原来只校验 kv 是对象，**不校验每个键的值类型**。
//    一旦某端写进类型不符的值（favs 变成字符串、progress 变成数组），
//    合并后原样下发，前端模板 `favs.length` 直接抛
//    `Cannot read properties of undefined (reading 'length')` —— 线上背单词页白屏。
//    现在按「已知键的期望类型」过滤，类型不符的键直接丢弃（宁可不合并也不要污染云端）。
const VOCAB_KV_TYPES = {
  favs: 'array',      // 收藏生词本
  progress: 'object', // 学习进度表（key = 单词）
  checkins: 'object', // 打卡记录
  settings: 'object', // 学习量设置
  todayStats: 'object',
  currentList: 'string',
};
function vocabValueOk(key, value) {
  const want = VOCAB_KV_TYPES[key];
  // 未知键（含 dayStats_<date> 这类动态键）不做类型约束，原样保留以免误伤
  if (!want) return true;
  if (want === 'array') return Array.isArray(value);
  if (want === 'object') return !!value && typeof value === 'object' && !Array.isArray(value);
  if (want === 'string') return typeof value === 'string';
  return true;
}
function mergeVocab(oldData, incoming) {
  const iv = incoming && incoming.vocab;
  if (!iv || typeof iv !== 'object') return null;
  const ov = oldData && oldData.vocab;
  const oKv = (ov && ov.kv && typeof ov.kv === 'object') ? ov.kv : {};
  const iKv = (iv.kv && typeof iv.kv === 'object') ? iv.kv : {};
  const merged = {};
  for (const src of [oKv, iKv]) {
    for (const k of Object.keys(src)) {
      if (vocabValueOk(k, src[k])) merged[k] = src[k];
    }
  }
  return { v: 1, kv: merged };
}

/**
 * 徽章按 id 取并集：徽章一旦解锁永久保留，
 * 任一端已记录的 id 都不能被另一端的快照抹掉。
 * 返回 null 表示本次没带 badges 字段，调用方应保持原值。
 */
function mergeBadges(oldData, incoming) {
  const ib = incoming && incoming.badges;
  if (!Array.isArray(ib)) return null;
  const ob = Array.isArray(oldData && oldData.badges) ? oldData.badges : [];
  const seen = new Set();
  const out = [];
  // 先收云端已有（保持原有解锁时间），再补本次新增
  ob.concat(ib).forEach((b) => {
    if (!b || !b.id || seen.has(b.id)) return;
    seen.add(b.id);
    out.push({ id: b.id, date: b.date || new Date().toISOString() });
  });
  return out;
}

module.exports = {
  num,
  SERVER_OWNED_FIELDS,
  SERVER_OWNED_DEFAULTS,
  serverOwnedValue,
  applyServerOwned,
  INDEPENDENT_FIELDS,
  mergeStudyStats,
  mergeVocab,
  mergeBadges,
};
