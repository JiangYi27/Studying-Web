/**
 * 数据访问层（异步 MySQL 实现）
 *
 * 原实现基于 better-sqlite3（同步），本次迁移后统一走 MySQL（mysql2/promise，异步）。
 * 对外导出的函数名保持与旧版一致，仅返回值由同步改为 Promise。
 * 表：accounts / user_data / study_records / audit_log（结构见 db/mysql.js）。
 */

const path = require('path');
const fs = require('fs');
const mysql = require('./mysql');

// ==================== 工具 ====================
function num(v, d = 0) {
  const n = typeof v === 'number' ? v : parseFloat(v);
  return isFinite(n) ? n : d;
}

/** 从站点学习数据 JSON 提取反规范化统计字段（供排行榜/后台统计使用） */
function computeStats(data) {
  data = data || {};
  const cs = (data.completedSections && typeof data.completedSections === 'object')
    ? data.completedSections
    : (data.progress || {});
  let completedCount = 0;
  for (const k in cs) if (cs[k]) completedCount++;
  const badges = Array.isArray(data.badges) ? data.badges : [];
  return {
    exp: num(data.exp),
    total_exp: num(data.totalExp),
    level: num(data.level, 1),
    total_study_time: num(data.totalStudyTime),
    streak: num(data.streak),
    total_days: num(data.totalDays),
    completed_count: completedCount,
    badge_count: badges.length,
    last_study_date: data.lastStudyDate || null,
  };
}

// ==================== 等级经验曲线 ====================
// 直接复用服务端权威 models/expModel.js，避免三处镜像曲线各自漂移。
// 十级制（2026-11-24，旧 5 级并 1 级），用于后台"调整等级"时推算 exp/totalExp。
const expEngine = require('../models/expModel');
const EXP_LEVEL_CAP = expEngine.LEVEL_CAP;
function expForLevel(lv) {
  return expEngine.getExpForLevel(Number(lv) || 1);
}
/** 达到 level 之前（不含本级）所需累计经验。用于后台调整等级时推算 totalExp */
function cumulativeUpToExclusive(level) {
  let total = 0;
  const n = Math.max(1, Math.min(EXP_LEVEL_CAP, Number(level) || 1));
  for (let l = 1; l < n; l++) total += expForLevel(l);
  return total;
}

// ==================== 账号操作 ====================
async function listAccounts() {
  return mysql.query('SELECT * FROM accounts ORDER BY created_at DESC, id DESC');
}

async function getAccount(username) {
  return mysql.get('SELECT * FROM accounts WHERE LOWER(username) = LOWER(?)', [username]);
}

async function addAccount({ username, displayName, passwordHash, role, allowedSites, email }) {
  try {
    await mysql.run(
      `INSERT INTO accounts (username, display_name, password_hash, role, allowed_sites, email)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        username,
        displayName || username,
        passwordHash || null,
        role || '学习者',
        JSON.stringify(allowedSites || ['grammar']),
        email || '',
      ]
    );
    return getAccount(username);
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY') return null;
    throw err;
  }
}

async function updateAccount(username, updates) {
  const account = await getAccount(username);
  if (!account) return null;

  const fields = [];
  const values = [];
  const colMap = {
    displayName: 'display_name',
    avatar: 'avatar',
    signature: 'signature',
    passwordHash: 'password_hash',
    role: 'role',
    email: 'email',
    resetToken: 'reset_token',
    resetTokenExpires: 'reset_token_expires',
    allowedSites: 'allowed_sites',
  };
  Object.entries(colMap).forEach(([key, col]) => {
    if (updates[key] === undefined) return;
    fields.push(`${col} = ?`);
    values.push(key === 'allowedSites' ? JSON.stringify(updates.allowedSites) : updates[key]);
  });

  if (fields.length === 0) return account;
  values.push(username);
  await mysql.run(
    `UPDATE accounts SET ${fields.join(', ')} WHERE LOWER(username) = LOWER(?)`,
    values
  );
  return getAccount(username);
}

async function deleteAccount(username) {
  const result = await mysql.run('DELETE FROM accounts WHERE LOWER(username) = LOWER(?)', [username]);
  // 清理子表数据（MySQL 无外键级联，显式清理）
  await mysql.run('DELETE FROM user_data WHERE username = ?', [username]);
  await mysql.run('DELETE FROM study_records WHERE username = ?', [username]);
  // VIP 授予记录也要清（否则留孤儿行：以后有人注册同名账号会"白捡"一个 VIP）
  await mysql.run('DELETE FROM vip_grants WHERE LOWER(username) = LOWER(?)', [username]);
  // 清理文件系统中遗留的用户数据目录（旧 JSON 文件）
  try {
    const userDir = path.join(__dirname, '..', 'data', 'users', username);
    if (fs.existsSync(userDir)) fs.rmSync(userDir, { recursive: true, force: true });
  } catch (e) {
    console.error('[DB] 清理用户数据目录失败:', username, e.message);
  }
  return result.affectedRows > 0;
}

async function getAccountByEmail(email) {
  return mysql.get('SELECT * FROM accounts WHERE LOWER(email) = LOWER(?)', [email]);
}

async function getAccountByResetToken(token) {
  return mysql.get('SELECT * FROM accounts WHERE reset_token = ?', [token]);
}

// ==================== 用户学习数据（用户 × 站点） ====================
/** 读取指定用户+站点的学习数据对象（data 列 JSON），无记录返回 null */
async function getUserData(username, siteKey = 'grammar') {
  const row = await mysql.get(
    'SELECT data FROM user_data WHERE username = ? AND site_key = ?',
    [username, siteKey]
  );
  if (!row) return null;
  try {
    return JSON.parse(row.data || '{}');
  } catch (_) {
    return {};
  }
}

/** 确保该 用户×站点 记录存在 */
async function initUserData(username, siteKey = 'grammar') {
  const exists = await mysql.get(
    'SELECT 1 AS x FROM user_data WHERE username = ? AND site_key = ?',
    [username, siteKey]
  );
  if (exists) return;
  await upsertUserData(username, siteKey, {});
}

/** 合并更新学习数据（updates 为 data 对象字段），并刷新反规范化统计列 */
async function updateUserData(username, siteKey = 'grammar', updates) {
  const current = (await getUserData(username, siteKey)) || {};
  const merged = Object.assign({}, current, updates || {});
  await upsertUserData(username, siteKey, merged);
  return merged;
}

/** 写入完整学习数据对象（含反规范化统计列） */
async function upsertUserData(username, siteKey, data) {
  const s = computeStats(data);
  const json = JSON.stringify(data || {});
  await mysql.run(
    `INSERT INTO user_data
       (username, site_key, data, exp, total_exp, level, total_study_time,
        streak, total_days, completed_count, badge_count, last_study_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       data = VALUES(data),
       exp = VALUES(exp), total_exp = VALUES(total_exp), level = VALUES(level),
       total_study_time = VALUES(total_study_time), streak = VALUES(streak),
       total_days = VALUES(total_days), completed_count = VALUES(completed_count),
       badge_count = VALUES(badge_count), last_study_date = VALUES(last_study_date)`,
    [
      username, siteKey, json,
      s.exp, s.total_exp, s.level, s.total_study_time,
      s.streak, s.total_days, s.completed_count, s.badge_count, s.last_study_date,
    ]
  );
}

/** 删除某用户全部站点学习数据 */
async function deleteUserData(username) {
  await mysql.run('DELETE FROM user_data WHERE username = ?', [username]);
}

// ==================== sectionId 迁移（改名/移动章节·小节后必须调用） ====================
/**
 * 为什么需要它：sectionId（形如 `<目录名>/<文件名>`）是**用户学习数据的 key** ——
 * 完成度、笔记、收藏时长、经验防重、断点全以它为键。后台"改名/移动"只做 `renameSync`，
 * 文件挪走了但这些 key 不会跟着变 → 学员的进度**静默归零**（不报错、界面上就是没学过）。
 *
 * 本函数把**所有以 sectionId 为 key 的存储**从 oldId 改写成 newId：
 *  1. `user_data.data`（JSON）内的 completedSections / progress / notes /
 *     sectionStudyTime / completedDates / awarded.sections / lastSection[*].sectionId
 *     改写后立即重算反规范化统计列（completed_count 等），保证排行榜/后台统计不漂。
 *  2. `study_records.section`（VARCHAR 列）→ 直接 UPDATE。
 *
 * @param {string} siteKey 站点 key（grammar）
 * @param {string} oldId   旧 sectionId（`<目录>/<文件.md>`）
 * @param {string} newId   新 sectionId
 * @returns {Promise<{users:number, records:number, keys:number}>} 受影响行数
 */
async function migrateSectionId(siteKey, oldId, newId) {
  if (!siteKey || !oldId || !newId || oldId === newId) return { users: 0, records: 0, keys: 0 };

  // 以 sectionId 为 key 的 JSON 字段（顶层对象：{ [sectionId]: 值 }）
  const ID_KEYED_FIELDS = ['completedSections', 'progress', 'notes', 'sectionStudyTime', 'completedDates'];
  let usersTouched = 0;
  let keysTouched = 0;

  const rows = await mysql.query(
    'SELECT username, data FROM user_data WHERE site_key = ?',
    [siteKey]
  );

  for (const row of rows) {
    let data;
    try { data = row.data ? JSON.parse(row.data) : {}; } catch (e) { continue; }
    if (!data || typeof data !== 'object') continue;

    let changed = false;

    for (const field of ID_KEYED_FIELDS) {
      const obj = data[field];
      if (obj && typeof obj === 'object' && !Array.isArray(obj) && Object.prototype.hasOwnProperty.call(obj, oldId)) {
        obj[newId] = obj[oldId];
        delete obj[oldId];
        changed = true;
        keysTouched++;
      }
    }

    // awarded.sections（经验防重复发放）
    if (data.awarded && data.awarded.sections && typeof data.awarded.sections === 'object'
        && Object.prototype.hasOwnProperty.call(data.awarded.sections, oldId)) {
      data.awarded.sections[newId] = data.awarded.sections[oldId];
      delete data.awarded.sections[oldId];
      changed = true;
      keysTouched++;
    }

    // lastSection：{ [模块]: { sectionId, ... } } —— 值里存的是 sectionId 字面量
    if (data.lastSection && typeof data.lastSection === 'object' && !Array.isArray(data.lastSection)) {
      for (const mod of Object.keys(data.lastSection)) {
        const entry = data.lastSection[mod];
        if (entry && typeof entry === 'object' && entry.sectionId === oldId) {
          entry.sectionId = newId;
          changed = true;
          keysTouched++;
        }
      }
    }

    if (changed) {
      // 复用 upsert → 统计列一并重算（completed_count 等），不会因删 key 而失真
      await upsertUserData(row.username, siteKey, data);
      usersTouched++;
    }
  }

  const rr = await mysql.run(
    'UPDATE study_records SET section = ? WHERE section = ?',
    [newId, oldId]
  );

  return { users: usersTouched, records: rr.affectedRows || 0, keys: keysTouched };
}

/**
 * 删除章节/小节后清理**孤儿进度 key**。
 *
 * 为什么需要：完成度/笔记这些是「JSON 里以 sectionId 为 key」存的，文件删了 key 不会消失。
 * 后果有两条，都是静默的：
 *  1. `completed_count` 由"JSON 里为真的 key 数量"算出 → 孤儿 key 让排行榜/后台统计**虚高**；
 *  2. 以后新建**同名**文件 → 学员凭空"白捡"一个完成度。
 *
 * ⚠️ 与迁移不同，删除是**破坏性**的，所以调用方必须是"确认删除"的路径。
 *
 * @param {string} siteKey
 * @param {string[]} ids 要清理的 sectionId 列表
 * @returns {Promise<{users:number, records:number, keys:number}>}
 */
async function purgeSectionIds(siteKey, ids) {
  const list = (Array.isArray(ids) ? ids : [ids]).filter((x) => x && typeof x === 'string');
  if (!siteKey || !list.length) return { users: 0, records: 0, keys: 0 };

  const ID_KEYED_FIELDS = ['completedSections', 'progress', 'notes', 'sectionStudyTime', 'completedDates'];
  const idSet = new Set(list);
  let usersTouched = 0;
  let keysTouched = 0;

  const rows = await mysql.query('SELECT username, data FROM user_data WHERE site_key = ?', [siteKey]);
  for (const row of rows) {
    let data;
    try { data = row.data ? JSON.parse(row.data) : {}; } catch (e) { continue; }
    if (!data || typeof data !== 'object') continue;

    let changed = false;
    for (const field of ID_KEYED_FIELDS) {
      const obj = data[field];
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) continue;
      for (const id of idSet) {
        if (Object.prototype.hasOwnProperty.call(obj, id)) {
          delete obj[id];
          changed = true;
          keysTouched++;
        }
      }
    }
    if (data.awarded && data.awarded.sections && typeof data.awarded.sections === 'object') {
      for (const id of idSet) {
        if (Object.prototype.hasOwnProperty.call(data.awarded.sections, id)) {
          delete data.awarded.sections[id];
          changed = true;
          keysTouched++;
        }
      }
    }
    // 断点：如果正停在被删的小节上，整条清掉（让它回落到"第一个未完成小节"）
    if (data.lastSection && typeof data.lastSection === 'object') {
      for (const mod of Object.keys(data.lastSection)) {
        const entry = data.lastSection[mod];
        if (entry && typeof entry === 'object' && idSet.has(entry.sectionId)) {
          delete data.lastSection[mod];
          changed = true;
          keysTouched++;
        }
      }
    }

    if (changed) {
      await upsertUserData(row.username, siteKey, data);
      usersTouched++;
    }
  }

  // 学习时长记录：删内容就一并删掉指向它的记录（保留会让"章节排行"里出现幽灵章节）
  let records = 0;
  for (const id of idSet) {
    const rr = await mysql.run('DELETE FROM study_records WHERE section = ?', [id]);
    records += rr.affectedRows || 0;
  }

  return { users: usersTouched, records, keys: keysTouched };
}

// ==================== 统计数据 ====================
/**
 * 真实账号判定（SQL 片段 = **"是真实账号"的条件**，直接放进 WHERE 用）。
 * 后台统计要排除造数据账号，否则：
 *  - 「注册用户」把 verify_* / rank_test_* / tester* 等造数据账号也算成真实学员；
 *  - 「本周新增」被 mp_selftest 之类的自测账号顶出一个假数字。
 * 命名约定来自历史遗留（见 .workbuddy/memory），一次性写在这里统一口径。
 * ⚠️ 语义是"**保留**哪些"（不是"排除哪些"）—— 别在外面套 NOT，非常容易搞反。
 * ⚠️ ADMIN 是管理员，属于真实用户，**必须计入**（在线/注册都要算他）。
 */
const REAL_ACCOUNT_SQL = `username NOT LIKE 'verify\\_%'
       AND username NOT LIKE 'rank\\_test\\_%'
       AND username NOT LIKE 'mock\\_%'
       AND username NOT LIKE '%\\_test'
       AND username NOT LIKE '%\\_selftest'
       AND username NOT LIKE 'tester%'
       AND username NOT LIKE 'vocab\\_sim%'`;

async function getStats() {
  const totalUsers = (await mysql.get(
    `SELECT COUNT(*) AS c FROM accounts WHERE ${REAL_ACCOUNT_SQL}`
  )).c;
  // 活跃用户：**近 7 天有过学习**（表驱动，与 hasStudyData 的判据保持一致）。
  // 之前依赖 user_data.last_study_date 且不排除测试号，线上恒为 0。
  const activeUsers = (await mysql.get(
    `SELECT COUNT(DISTINCT username) AS c FROM user_data
     WHERE last_study_date IS NOT NULL
       AND LEFT(last_study_date, 10) >= DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 7 DAY), '%Y-%m-%d')
       AND username IN (SELECT username FROM accounts WHERE ${REAL_ACCOUNT_SQL})`
  )).c;
  // 累计时长/徽章/经验只统计真实账号（排除造数据账号）
  const totalStudyTime = (await mysql.get(
    `SELECT COALESCE(SUM(total_study_time), 0) AS t FROM user_data
     WHERE username IN (SELECT username FROM accounts WHERE ${REAL_ACCOUNT_SQL})`
  )).t;
  const totalBadges = (await mysql.get(
    `SELECT COALESCE(SUM(badge_count), 0) AS t FROM user_data
     WHERE username IN (SELECT username FROM accounts WHERE ${REAL_ACCOUNT_SQL})`
  )).t;
  const totalExp = (await mysql.get(
    `SELECT COALESCE(SUM(total_exp), 0) AS t FROM user_data
     WHERE username IN (SELECT username FROM accounts WHERE ${REAL_ACCOUNT_SQL})`
  )).t;
  // 本周新增：改**自然周**口径（周一至今），配合前端「本周 +N」文案。
  // 原来是 NOW()-7天 的滚动窗口，与"本周"的字面含义不符。
  const newUsersThisWeek = (await mysql.get(
    `SELECT COUNT(*) AS c FROM accounts
     WHERE YEARWEEK(created_at, 1) = YEARWEEK(CURDATE(), 1)
       AND ${REAL_ACCOUNT_SQL}`
  )).c;
  // 今日学习总时长（分钟）
  const todayMinutes = (await mysql.get(
    `SELECT COALESCE(SUM(time_minutes), 0) AS t FROM study_records
     WHERE study_date = CURDATE()`
  )).t;
  // 当前在线：读心跳表（online_users），近 5 分钟有打点即在线。
  // 与学习行为解耦 —— 用户只要开着站点就会打点，不再依赖"是否在学"。
  const onlineUsers = (await mysql.get(
    `SELECT COUNT(*) AS c FROM online_users
     WHERE last_seen >= DATE_SUB(NOW(), INTERVAL 5 MINUTE)
       AND username IN (SELECT username FROM accounts WHERE ${REAL_ACCOUNT_SQL})`
  )).c;

  return { totalUsers, activeUsers, totalStudyTime, totalBadges, totalExp, newUsersThisWeek, todayMinutes, onlineUsers };
}

/**
 * 在线心跳：用户打开站点时定期调用，UPSERT 到 online_users（一人一行）。
 * @param {string} username
 * @param {string} [siteKey]
 */
async function touchOnline(username, siteKey) {
  if (!username) return;
  await mysql.run(
    `INSERT INTO online_users (username, last_seen, site_key)
     VALUES (?, NOW(), ?)
     ON DUPLICATE KEY UPDATE last_seen = NOW(), site_key = VALUES(site_key)`,
    [username, siteKey || '']
  );
}

/** 清理过期的在线记录（可选的维护动作，避免表无限增长） */
async function pruneOnline(maxAgeMinutes = 60) {
  await mysql.run(
    'DELETE FROM online_users WHERE last_seen < DATE_SUB(NOW(), INTERVAL ? MINUTE)',
    [maxAgeMinutes]
  );
}

/**
 * 记录一位用户在某小节的真实学习时长（供后台「在线/今日/热力/章节排行」统计）。
 * 由 /api/user-data 与 /api/mp/user-data 在检测到 totalStudyTime 增长时调用。
 * @param {string} username
 * @param {string} section 小节标识（sectionId，形如 `<目录名>/<文件名>`）
 * @param {number} minutes 本次增量（分钟，>0 才写入）
 */
async function recordStudyTime(username, section, minutes) {
  const m = Math.floor(num(minutes));
  if (!username || !section || m <= 0) return;
  await mysql.run(
    `INSERT INTO study_records (username, section, time_minutes, study_date)
     VALUES (?, ?, ?, CURDATE())`,
    [username, String(section).slice(0, 255), m]
  );
}

async function getRecentRecords(limit = 10) {
  return mysql.query(
    `SELECT sr.*, a.display_name
     FROM study_records sr
     LEFT JOIN accounts a ON sr.username = a.username
     ORDER BY sr.created_at DESC, sr.id DESC
     LIMIT ?`,
    [limit]
  );
}

/**
 * 获取最近 n 天的学习趋势数据
 * @returns {Array} 每天的 { date, activeUsers, studyTime, newUsers }
 */
async function getStudyTrends(days = 7) {
  const now = new Date();
  const dailyData = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000);
    const key = d.toISOString().slice(0, 10);
    dailyData.push({ date: key, activeUsers: 0, studyTime: 0, newUsers: 0 });
  }

  const dateRange = dailyData.map((r) => r.date);
  const placeholders = dateRange.map(() => '?').join(',');

  const userStats = await mysql.query(
    `SELECT LEFT(last_study_date, 10) AS study_date,
            COUNT(*) AS active_users,
            SUM(total_study_time) AS total_time
     FROM user_data
     WHERE last_study_date IS NOT NULL
       AND LEFT(last_study_date, 10) IN (${placeholders})
     GROUP BY LEFT(last_study_date, 10)`,
    dateRange
  );
  const userStatMap = {};
  userStats.forEach((s) => { userStatMap[s.study_date] = s; });
  dailyData.forEach((d) => {
    if (userStatMap[d.date]) {
      d.activeUsers = userStatMap[d.date].active_users;
      d.studyTime = Math.floor((userStatMap[d.date].total_time || 0) / 60);
    }
  });

  const newUsers = await mysql.query(
    `SELECT DATE(created_at) AS created_date, COUNT(*) AS cnt
     FROM accounts
     WHERE DATE(created_at) IN (${placeholders})
     GROUP BY DATE(created_at)`,
    dateRange
  );
  const newUserMap = {};
  newUsers.forEach((n) => { newUserMap[n.created_date] = n.cnt; });
  dailyData.forEach((d) => {
    if (newUserMap[d.date]) d.newUsers = newUserMap[d.date];
  });

  return dailyData;
}

/**
 * 后台分析聚合：增长曲线 / 活跃热力 / 时长分布 / 章节分布 / 等级分布
 * @param {string} [siteKey] 站点 key（grammar）。缺省为 grammar；
 *   heatmap / topChapters 按站点章节前缀过滤 study_records，
 *   durationBuckets / levelDist 按 site_key 过滤 user_data。
 */
async function getAnalytics(siteKey) {
  const result = { growth: [], heatmap: [], durationBuckets: [], topChapters: [], levelDist: [] };
  const key = siteKey || 'grammar';

  // 当前站点的顶层章节目录名，用于从 study_records.section 首段判断归属
  const root = path.join(__dirname, '..', 'knowledge', key);
  let prefixes = [];
  try {
    prefixes = fs.readdirSync(root, { withFileTypes: true })
      .filter(e => e.isDirectory())
      .map(d => d.name);
  } catch (_) {}
  const isInSite = (section) => {
    const first = String(section || '').split('/')[0];
    return first && prefixes.includes(first);
  };

  // ---- 1. 用户增长曲线（近 30 天，按注册日累计，全站口径）----
  const totalBefore = (await mysql.get(
    "SELECT COUNT(*) AS c FROM accounts WHERE DATE(created_at) < DATE_SUB(CURDATE(), INTERVAL 29 DAY)"
  )).c;
  const regRows = await mysql.query(
    `SELECT DATE(created_at) AS d, COUNT(*) AS cnt
     FROM accounts
     WHERE DATE(created_at) >= DATE_SUB(CURDATE(), INTERVAL 29 DAY)
     GROUP BY d ORDER BY d`
  );
  const regMap = {};
  regRows.forEach((r) => { regMap[r.d] = r.cnt; });
  let cumulative = totalBefore;
  for (let i = 29; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    cumulative += (regMap[d] || 0);
    result.growth.push({ date: d, newUsers: regMap[d] || 0, total: cumulative });
  }

  // ---- 2. 活跃时段热力（近 90 天，7 天 × 24 小时学习人次，仅当前站点）----
  const heatRows = await mysql.query(
    `SELECT section,
            (DAYOFWEEK(created_at) - 1) AS wd,
            HOUR(created_at) AS hr,
            COUNT(*) AS cnt
     FROM study_records
     WHERE created_at >= DATE_SUB(NOW(), INTERVAL 90 DAY)
     GROUP BY section, wd, hr`
  );
  const heatMap = {};
  let heatMax = 0;
  heatRows.forEach((r) => {
    if (!isInSite(r.section)) return;
    heatMap[r.wd + '-' + r.hr] = (heatMap[r.wd + '-' + r.hr] || 0) + r.cnt;
    if (heatMap[r.wd + '-' + r.hr] > heatMax) heatMax = heatMap[r.wd + '-' + r.hr];
  });
  for (let wd = 0; wd < 7; wd++) {
    for (let hr = 0; hr < 24; hr++) {
      result.heatmap.push({ wd, hr, cnt: heatMap[wd + '-' + hr] || 0 });
    }
  }
  result.heatMax = heatMax;

  // ---- 3. 用户学习时长分布（分桶，仅当前站点）----
  const timeRows = await mysql.query(
    'SELECT COALESCE(total_study_time, 0) AS t FROM user_data WHERE site_key = ?',
    [key]
  );
  const buckets = [
    { label: '未学习', min: 0, max: 0 },
    { label: '1小时内', min: 1, max: 60 },
    { label: '1-5小时', min: 61, max: 300 },
    { label: '5-15小时', min: 301, max: 900 },
    { label: '15小时以上', min: 901, max: Infinity },
  ];
  buckets.forEach((b) => {
    result.durationBuckets.push({
      label: b.label,
      count: timeRows.filter((r) => r.t >= b.min && r.t <= b.max).length,
    });
  });

  // ---- 4. 章节学习时长 TOP 8（study_records.section 首段，仅当前站点）----
  const chapterRows = await mysql.query(
    `SELECT section, username, time_minutes FROM study_records`
  );
  const chapterAgg = {}; // chapter -> { minutes, usersSet }
  chapterRows.forEach((r) => {
    if (!isInSite(r.section)) return;
    const chapter = String(r.section || '').split('/')[0] || '未知';
    if (!chapterAgg[chapter]) chapterAgg[chapter] = { minutes: 0, users: new Set() };
    chapterAgg[chapter].minutes += Number(r.time_minutes) || 0;
    if (r.username) chapterAgg[chapter].users.add(r.username);
  });
  result.topChapters = Object.entries(chapterAgg)
    .map(([chapter, a]) => ({ chapter, minutes: a.minutes, users: a.users.size }))
    .sort((x, y) => y.minutes - x.minutes)
    .slice(0, 8);

  // ---- 5. 用户等级分布（仅当前站点）----
  result.levelDist = await mysql.query(
    'SELECT level, COUNT(*) AS cnt FROM user_data WHERE site_key = ? GROUP BY level ORDER BY level',
    [key]
  );

  return result;
}

/**
 * 知识路径图谱：按真实学习数据统计每个章节的掌握状态
 * 章节状态规则（聚合所有学员的完成度）：
 *  - done  已掌握：学员对该章节的平均完成度 >= 60%
 *  - doing 进行中：平均完成度 > 0（或有人学习过），但未达 60%
 *  - todo  待学习：还没有任何学习/完成记录
 * @param {string} siteKey 站点 key（grammar）
 * @returns {Promise<{chapters:Array, done:number, doing:number, todo:number, total:number, pct:number}>}
 */
async function getKnowledgeMap(siteKey) {
  const key = siteKey || 'grammar';
  const root = path.join(__dirname, '..', 'knowledge', key);
  const result = { chapters: [], done: 0, doing: 0, todo: 0, total: 0, pct: 0 };

  // ---- 1. 读取章节目录与每个章节的小节数 ----
  const chapterInfo = {}; // folder -> { title, total }
  let dirs = [];
  try {
    dirs = fs.readdirSync(root, { withFileTypes: true })
      .filter(e => e.isDirectory())
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (e) { dirs = []; }

  for (const d of dirs) {
    let files = [];
    try {
      files = fs.readdirSync(path.join(root, d.name)).filter(f => f.endsWith('.md'));
    } catch (e) {}
    chapterInfo[d.name] = {
      title: d.name.replace(/^\d+[-_]*/, '').replace(/[_-]/g, ' ') || d.name,
      total: files.length,
    };
  }

  // ---- 2. 统计每个用户在各章节的完成度（完成小节数 / 章节小节数，封顶 100%）----
  const userRows = await mysql.query(
    'SELECT data FROM user_data WHERE site_key = ?',
    [key]
  );
  const totalUsers = userRows.length;
  const ratioSumPerChapter = {}; // folder -> 各用户完成度之和
  const completedDistinctPerChapter = {}; // folder -> Set(sectionId)
  for (const row of userRows) {
    let data = {};
    try { data = JSON.parse(row.data || '{}'); } catch (e) {}
    const cs = (data.completedSections && typeof data.completedSections === 'object')
      ? data.completedSections
      : (data.progress && typeof data.progress === 'object' ? data.progress : {});
    const doneSections = Object.keys(cs).filter(k => cs[k]);
    for (const folder of Object.keys(chapterInfo)) {
      const total = chapterInfo[folder].total;
      if (!total) continue;
      let done = 0;
      for (const sec of doneSections) {
        if (sec.indexOf(folder + '/') === 0) {
          done++;
          (completedDistinctPerChapter[folder] = completedDistinctPerChapter[folder] || new Set()).add(sec);
        }
      }
      ratioSumPerChapter[folder] = (ratioSumPerChapter[folder] || 0) + Math.min(done / total, 1);
    }
  }

  // ---- 3. 有学习记录的学员数（study_records.section 首段为章节目录）----
  const studiedPerChapter = {}; // folder -> Set(username)
  const studyRows = await mysql.query(
    'SELECT username, SUBSTRING_INDEX(CONCAT(section, \'/\'), \'/\', 1) AS folder FROM study_records'
  );
  for (const row of studyRows) {
    if (chapterInfo[row.folder]) {
      (studiedPerChapter[row.folder] = studiedPerChapter[row.folder] || new Set()).add(row.username);
    }
  }

  // ---- 4. 逐章节计算状态 ----
  const folders = Object.keys(chapterInfo).sort((a, b) => a.localeCompare(b));
  let ratioSum = 0;
  for (const folder of folders) {
    const info = chapterInfo[folder];
    const avgRatio = totalUsers ? (ratioSumPerChapter[folder] || 0) / totalUsers : 0;
    const studied = (studiedPerChapter[folder] || new Set()).size;
    const pct = Math.round(avgRatio * 100);
    let status = 'todo';
    if (avgRatio >= 0.6) status = 'done';
    else if (avgRatio > 0 || studied > 0) status = 'doing';

    ratioSum += avgRatio;
    result.chapters.push({
      folder,
      name: info.title,
      totalSections: info.total,
      completedSections: (completedDistinctPerChapter[folder] || new Set()).size,
      studiedUsers: studied,
      status,
      pct,
    });
    if (status === 'done') result.done++;
    else if (status === 'doing') result.doing++;
    else result.todo++;
  }
  result.total = folders.length;
  result.pct = folders.length ? Math.round((ratioSum / folders.length) * 100) : 0;
  return result;
}

async function addStudyRecord(username, section, timeMinutes) {
  await mysql.run(
    `INSERT INTO study_records (username, section, time_minutes, study_date)
     VALUES (?, ?, ?, CURDATE())`,
    [username, section, num(timeMinutes)]
  );
}

// ==================== 排行榜（全站汇总） ====================
const RANK_METRICS = {
  exp: { col: 'total_exp', label: '经验值' },
  time: { col: 'total_study_time', label: '学习时长' },
  streak: { col: 'streak', label: '连续打卡' },
  sections: { col: 'completed_count', label: '完成小节' },
};

/**
 * 全站排行榜：按 用户×站点 汇总聚合
 * @param {string} metric exp|time|streak|sections
 * @param {number} limit
 * @param {boolean} withAvatar 是否返回头像 base64（默认要）
 * @returns {Promise<{metric, list, updatedAt}>}
 *
 * ⚠️ 为什么要这个开关（2026-10-02）：
 *    头像是**base64 字符串**存在 accounts.avatar 里的，不是 URL。
 *    单人最大能到 21 万字符（约 157KB），榜单 50 人里只要有 2~3 个大头像，
 *    整个响应就会膨胀到 200KB+ —— 实测 limit=3 的一条响应就有 226KB，
 *    其中 99% 是 avatar。小程序排行榜不需要头像（前端已有 avatarText 首字兜底），
 *    所以它走 withAvatar=false：SQL 阶段就不 SELECT 这一列，省掉数据库→Node→网络整条链路。
 *
 *    ⛔ 网站端**必须**传 true：RankingView.vue 的领奖台与「我的排名」都渲染 <img :src>，
 *    去掉会直接破图。改这里前先确认调用方。
 */
async function getRanking(metric = 'exp', limit = 100, withAvatar = true) {
  const m = RANK_METRICS[metric] || RANK_METRICS.exp;
  const col = m.col;

  // 经验值/连续打卡按“最大值”更合理？这里统一策略：
  //  - exp / sections / time：全站累加（SUM）
  //  - streak：取各站点最大值（连续打卡只算最长连续）
  const aggCol = metric === 'streak' ? `MAX(${col})` : `SUM(${col})`;

  // 不要头像时连 SELECT / GROUP BY 里的列一起去掉 —— 省的是数据库出网流量，不只是响应体
  const avatarCol = withAvatar ? 'a.avatar,' : '';
  const avatarGroup = withAvatar ? ', a.avatar' : '';

  const rows = await mysql.query(
    `SELECT u.username,
            COALESCE(a.display_name, u.username) AS display_name,
            ${avatarCol}
            COALESCE(SUM(u.exp), 0) AS exp,
            COALESCE(SUM(u.total_exp), 0) AS total_exp,
            COALESCE(MAX(u.level), 1) AS level,
            COALESCE(SUM(u.total_study_time), 0) AS total_study_time,
            COALESCE(MAX(u.streak), 0) AS streak,
            COALESCE(SUM(u.total_days), 0) AS total_days,
            COALESCE(SUM(u.completed_count), 0) AS completed_count,
            COALESCE(MAX(u.last_study_date), NULL) AS last_study_date
     FROM user_data u
     LEFT JOIN accounts a ON u.username = a.username
     WHERE u.username IN (SELECT username FROM accounts WHERE ${REAL_ACCOUNT_SQL})
     GROUP BY u.username, a.display_name${avatarGroup}
     ORDER BY ${aggCol} DESC, u.username ASC
     LIMIT ?`,
    [limit]
  );

  const list = rows.map((r, i) => ({
    rank: i + 1,
    username: r.username,
    displayName: r.display_name || r.username,
    avatar: withAvatar ? (r.avatar || null) : null,
    exp: num(r.exp),
    totalExp: num(r.total_exp),
    level: num(r.level, 1),
    totalStudyTime: num(r.total_study_time),
    streak: num(r.streak),
    totalDays: num(r.total_days),
    completedCount: num(r.completed_count),
    lastStudyDate: r.last_study_date || null,
  }));

  // 上榜总人数 —— 口径必须与 list 一致（按 username 去重、跨站点汇总）。
  // ⚠️ 前端**不能**拿 list.length 当"共 N 人"：那个数组被上面的 LIMIT 截断了，
  //    全站 128 人时会显示成「共 100 人上榜」。这里单独 COUNT 一次。
  const totalRow = await mysql.get(
    `SELECT COUNT(DISTINCT u.username) AS c
     FROM user_data u
     WHERE u.username IN (SELECT username FROM accounts WHERE ${REAL_ACCOUNT_SQL})`
  );

  return {
    metric,
    metricLabel: m.label,
    list,
    total: num(totalRow && totalRow.c),
    updatedAt: new Date().toISOString(),
  };
}

/** 查询某用户在全站（指定维度）中的名次 */
async function getRankOf(username, metric = 'exp') {
  const m = RANK_METRICS[metric] || RANK_METRICS.exp;
  const col = m.col;
  const aggCol = metric === 'streak' ? `MAX(${col})` : `SUM(${col})`;
  const row = await mysql.get(
    `SELECT u.username,
            COALESCE(a.display_name, u.username) AS display_name,
            a.avatar,
            COALESCE(SUM(u.exp), 0) AS exp,
            COALESCE(SUM(u.total_exp), 0) AS total_exp,
            COALESCE(MAX(u.level), 1) AS level,
            COALESCE(SUM(u.total_study_time), 0) AS total_study_time,
            COALESCE(MAX(u.streak), 0) AS streak,
            COALESCE(SUM(u.total_days), 0) AS total_days,
            COALESCE(SUM(u.completed_count), 0) AS completed_count
     FROM user_data u
     LEFT JOIN accounts a ON u.username = a.username
     WHERE u.username = ?
     GROUP BY u.username, a.display_name, a.avatar`,
    [username]
  );
  if (!row) return null;

  // 统计得分高于该用户的用户数来推算名次（聚合列需在派生表中用 HAVING，不能直接 WHERE）
  const score = num(row[col]);
  const cnt = (await mysql.get(
    `SELECT COUNT(*) AS c FROM (
       SELECT u.username, ${aggCol} AS score
       FROM user_data u
       GROUP BY u.username
       HAVING score > ?
     ) t`,
    [score]
  )).c;

  return {
    username,
    displayName: row.display_name || row.username,
    avatar: row.avatar || null,
    rank: cnt + 1,
    exp: num(row.exp),
    totalExp: num(row.total_exp),
    level: num(row.level, 1),
    totalStudyTime: num(row.total_study_time),
    streak: num(row.streak),
    totalDays: num(row.total_days),
    completedCount: num(row.completed_count),
  };
}

// ==================== 审计日志 ====================
async function addAuditLog(username, action, detail, ip) {
  await mysql.run(
    'INSERT INTO audit_log (username, action, detail, ip) VALUES (?, ?, ?, ?)',
    [username, action, detail || '', ip || '']
  );
}

async function getAuditLogs(limit = 50) {
  return mysql.query('SELECT * FROM audit_log ORDER BY id DESC LIMIT ?', [limit]);
}

// ==================== 用户反馈 ====================
async function addFeedback(username, category, content) {
  await mysql.run(
    'INSERT INTO feedbacks (username, category, content) VALUES (?, ?, ?)',
    [username, category || '其他', content || '']
  );
}

async function getFeedbacks(limit = 100) {
  return mysql.query('SELECT * FROM feedbacks ORDER BY id DESC LIMIT ?', [limit]);
}

async function getUnreadFeedbackCount() {
  const r = await mysql.get('SELECT COUNT(*) AS c FROM feedbacks WHERE is_read = 0');
  return r ? r.c : 0;
}

async function markFeedbackRead(id) {
  await mysql.run('UPDATE feedbacks SET is_read = 1 WHERE id = ?', [id]);
}

async function markAllFeedbacksRead() {
  await mysql.run('UPDATE feedbacks SET is_read = 1 WHERE is_read = 0');
}

async function deleteFeedback(id) {
  await mysql.run('DELETE FROM feedbacks WHERE id = ?', [id]);
}

// ==================== 数据库备份（导出 JSON 快照） ====================
async function backupDatabase() {
  const backupDir = path.join(__dirname, '..', 'data', 'backups');
  if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupName = 'backup-' + timestamp + '.json';
  const backupPath = path.join(backupDir, backupName);

  // 四张表必须在同一事务快照里读，否则 accounts 与 user_data 可能跨时间点，
  // 恢复后出现"账号被删了但学习数据还在"之类的错位。
  // 同时改用异步写盘 + 临时文件 rename：避免大备份时 writeFileSync 阻塞整个事件循环。
  // 同连接/同事务内读取 = InnoDB 默认 REPEATABLE READ 的一致快照。
  // ⚠️ conn.query 返回 [rows, fields]，这里只取 rows；用 Promise.all 复用同一连接是安全的
  //    （mysql2 连接内部串行发包），四张表读到的都是同一事务视图。
  const rows = await mysql.transaction(async (conn) => {
    const [accounts, audit, userData, records] = await Promise.all([
      conn.query('SELECT * FROM accounts').then(([r]) => r),
      conn.query('SELECT * FROM audit_log').then(([r]) => r),
      conn.query('SELECT * FROM user_data').then(([r]) => r),
      conn.query('SELECT * FROM study_records').then(([r]) => r),
    ]);
    return { accounts, audit, userData, records };
  });
  const dump = {
    exportedAt: new Date().toISOString(),
    source: 'mysql',
    accounts: rows.accounts,
    audit_log: rows.audit,
    user_data: rows.userData,
    study_records: rows.records,
  };
  const tmpPath = backupPath + '.tmp';
  await fs.promises.writeFile(tmpPath, JSON.stringify(dump, null, 2), 'utf-8');
  await fs.promises.rename(tmpPath, backupPath);
  return { path: backupPath, name: backupName };
}

function listBackups() {
  const backupDir = path.join(__dirname, '..', 'data', 'backups');
  if (!fs.existsSync(backupDir)) return [];
  return fs.readdirSync(backupDir)
    .filter((f) => f.endsWith('.db') || f.endsWith('.json'))
    .map((f) => {
      const stat = fs.statSync(path.join(backupDir, f));
      return { name: f, size: stat.size, date: stat.mtime.toISOString() };
    })
    .sort((a, b) => new Date(b.date) - new Date(a.date));
}

// ==================== 徽章统计（从 data JSON 中聚合） ====================
async function getBadgeStats() {
  const rows = await mysql.query('SELECT data FROM user_data');
  const badgeCount = {};
  for (const row of rows) {
    try {
      const data = JSON.parse(row.data || '{}');
      const badges = Array.isArray(data.badges) ? data.badges : [];
      badges.forEach(b => {
        const key = typeof b === 'string' ? b : (b.id || b.name || '未知');
        badgeCount[key] = (badgeCount[key] || 0) + 1;
      });
    } catch (_) {}
  }
  return Object.entries(badgeCount)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
}

// ==================== 模拟数据生成 ====================
/**
 * 生成 N 个模拟用户 + 学习数据 + 学习记录
 * 模拟用户名以 "mock_" 前缀标识，便于识别和清理
 */
async function seedMockData(count = 50, siteKey = 'grammar') {
  const bcrypt = require('bcryptjs');
  const path = require('path');
  const fs = require('fs');

  // 1. 收集所有章节路径（用于生成学习记录）
  const knowledgeDir = path.join(__dirname, '..', 'knowledge', siteKey);
  const allSections = [];
  if (fs.existsSync(knowledgeDir)) {
    const chapters = fs.readdirSync(knowledgeDir, { withFileTypes: true }).filter(d => d.isDirectory());
    for (const ch of chapters) {
      const files = fs.readdirSync(path.join(knowledgeDir, ch.name)).filter(f => f.endsWith('.md'));
      for (const f of files) {
        allSections.push(ch.name + '/' + f);
      }
    }
  }
  const totalSections = allSections.length || 50;

  // 徽章定义
  const allBadges = [
    '初学乍练', '坚持不懈', '答题达人', '夜猫子', '早起鸟',
    '连续7天', '连续30天', '学富五车', '炉火纯青', '登峰造极',
    '全勤标兵', '知识探索者', '语法大师', '词汇王者', '刷题狂人'
  ];

  // 2. 生成用户
  const firstNames = ['张', '李', '王', '刘', '陈', '杨', '赵', '黄', '周', '吴', '徐', '孙', '马', '朱', '胡', '郭', '何', '高', '林', '罗'];
  const lastNames = ['伟', '芳', '娜', '敏', '静', '丽', '强', '磊', '军', '洋', '勇', '艳', '杰', '涛', '明', '超', '秀英', '华', '平', '刚'];
  const displayNames = ['学习达人', '语法达人', '夜猫子', '词汇新手', '长难句克星', '刷题狂人', '阅读小白', '写作爱好者', '学霸君', '努力的菜鸟', '追光者', '星河', '晨曦', '逐梦人', '青山'];

  let createdUsers = 0;
  let createdRecords = 0;

  for (let i = 0; i < count; i++) {
    const username = `mock_${Date.now().toString(36)}_${i}`;
    const displayName = displayNames[i % displayNames.length] + (i > 14 ? i : '');

    // 用户进度等级（分布：新手多，高手少）
    const rand = Math.random();
    let level, completedPct, totalStudyTime, exp, totalExp, streak, totalDays, badgeCount;
    // 十级制（2026-11-24）：原演示数据最高到 L16，会越过 LEVEL_CAP=10
    if (rand < 0.35) {
      // 新手：L1-L2，完成 0-20%
      level = 1 + Math.floor(Math.random() * 2);
      completedPct = 0.05 + Math.random() * 0.15;
      totalStudyTime = Math.floor(30 + Math.random() * 200);
      exp = Math.floor(60 + Math.random() * 240);
      totalExp = exp + Math.floor(Math.random() * 200);
      streak = Math.floor(Math.random() * 7);
      totalDays = Math.floor(3 + Math.random() * 15);
      badgeCount = Math.floor(Math.random() * 3);
    } else if (rand < 0.7) {
      // 进阶：L3-L5，完成 20-55%
      level = 3 + Math.floor(Math.random() * 3);
      completedPct = 0.2 + Math.random() * 0.35;
      totalStudyTime = Math.floor(200 + Math.random() * 600);
      exp = Math.floor(300 + Math.random() * 600);
      totalExp = exp + Math.floor(Math.random() * 800);
      streak = Math.floor(5 + Math.random() * 15);
      totalDays = Math.floor(15 + Math.random() * 30);
      badgeCount = 2 + Math.floor(Math.random() * 4);
    } else if (rand < 0.92) {
      // 资深：L6-L8，完成 55-85%
      level = 6 + Math.floor(Math.random() * 3);
      completedPct = 0.55 + Math.random() * 0.3;
      totalStudyTime = Math.floor(800 + Math.random() * 1500);
      exp = Math.floor(600 + Math.random() * 1400);
      totalExp = exp + Math.floor(Math.random() * 2000);
      streak = Math.floor(15 + Math.random() * 25);
      totalDays = Math.floor(40 + Math.random() * 60);
      badgeCount = 5 + Math.floor(Math.random() * 5);
    } else {
      // 精英：L9-L10，完成 85%+
      level = 9 + Math.floor(Math.random() * 2);
      completedPct = 0.85 + Math.random() * 0.15;
      totalStudyTime = Math.floor(2000 + Math.random() * 3000);
      exp = Math.floor(1200 + Math.random() * 1300);
      totalExp = exp + Math.floor(Math.random() * 2000);
      streak = Math.floor(30 + Math.random() * 40);
      totalDays = Math.floor(80 + Math.random() * 80);
      badgeCount = 8 + Math.floor(Math.random() * 7);
    }

    // 生成 completedSections
    const completedSections = {};
    const completedDates = {};
    const sectionStudyTime = {};
    const numCompleted = Math.floor(totalSections * completedPct);
    const shuffled = [...allSections].sort(() => Math.random() - 0.5);
    for (let j = 0; j < numCompleted && j < shuffled.length; j++) {
      completedSections[shuffled[j]] = true;
      // 随机日期（过去90天内）
      const daysAgo = Math.floor(Math.random() * 90);
      const d = new Date(Date.now() - daysAgo * 86400000);
      const dateStr = d.toISOString().slice(0, 10);
      completedDates[shuffled[j]] = dateStr;
      sectionStudyTime[shuffled[j]] = Math.floor(8 + Math.random() * 30);
    }

    // 生成徽章
    const badges = [];
    const shuffledBadges = [...allBadges].sort(() => Math.random() - 0.5);
    for (let j = 0; j < badgeCount && j < shuffledBadges.length; j++) {
      badges.push(shuffledBadges[j]);
    }

    // 最后学习日期（近7天内的概率较高）
    const lastStudyDaysAgo = Math.random() < 0.7
      ? Math.floor(Math.random() * 7)
      : Math.floor(Math.random() * 30);
    const lastStudyDate = new Date(Date.now() - lastStudyDaysAgo * 86400000).toISOString().slice(0, 10);

    const userData = {
      completedSections,
      completedDates,
      sectionStudyTime,
      lastStudyDate,
      streak,
      totalDays,
      totalStudyTime,
      exp,
      totalExp,
      level,
      badges,
      dailyGoalCompleteDays: Math.floor(totalDays * 0.6),
    };

    // 创建账号
    try {
      await mysql.run(
        `INSERT INTO accounts (username, display_name, password_hash, role, allowed_sites, created_at)
         VALUES (?, ?, ?, '学习者', ?, DATE_SUB(NOW(), INTERVAL ? DAY))`,
        [
          username,
          displayName,
          bcrypt.hashSync('123456', 6),
          JSON.stringify([siteKey]),
          Math.floor(30 + Math.random() * 150), // 注册天数
        ]
      );
      createdUsers++;
    } catch (e) {
      if (e.code !== 'ER_DUP_ENTRY') console.warn('[seed] 创建用户失败:', username, e.message);
      continue;
    }

    // 写入学习数据
    try {
      await upsertUserData(username, siteKey, userData);
    } catch (e) {
      console.warn('[seed] 写入学习数据失败:', username, e.message);
    }

    // 生成学习记录（分布在过去60天内）
    const recordCount = Math.floor(totalDays * (0.5 + Math.random() * 1.5));
    for (let j = 0; j < recordCount; j++) {
      const daysAgo = Math.floor(Math.random() * 60);
      const hour = Math.floor(Math.random() * 18) + 6; // 6-24点
      const minute = Math.floor(Math.random() * 60);
      const section = shuffled[Math.floor(Math.random() * Math.max(numCompleted, 1))] || allSections[0];
      const timeMin = Math.floor(5 + Math.random() * 45);
      const recordDate = new Date(Date.now() - daysAgo * 86400000);
      recordDate.setHours(hour, minute, 0, 0);

      try {
        await mysql.run(
          `INSERT INTO study_records (username, section, time_minutes, study_date, created_at)
           VALUES (?, ?, ?, ?, ?)`,
          [
            username,
            section,
            timeMin,
            recordDate.toISOString().slice(0, 10),
            recordDate.toISOString().slice(0, 19).replace('T', ' '),
          ]
        );
        createdRecords++;
      } catch (e) { /* 忽略重复 */ }
    }
  }

  return {
    createdUsers,
    createdRecords,
    totalSections,
    siteKey,
  };
}

/**
 * 清除所有模拟数据（mock_ 前缀的用户及其学习数据）
 */
async function clearMockData() {
  const userResult = await mysql.run(
    "DELETE FROM accounts WHERE username LIKE 'mock\\_%'"
  );
  const recordResult = await mysql.run(
    "DELETE FROM study_records WHERE username LIKE 'mock\\_%'"
  );
  const dataResult = await mysql.run(
    "DELETE FROM user_data WHERE username LIKE 'mock\\_%'"
  );
  return {
    deletedUsers: userResult.affectedRows || 0,
    deletedRecords: recordResult.affectedRows || 0,
    deletedUserData: dataResult.affectedRows || 0,
  };
}
/** 确保静态白名单账号存在于 MySQL（幂等），供启动/迁移调用 */
async function migrateFromJson() {
  const staticUsersConfig = require('../config/users');
  for (const user of staticUsersConfig.users) {
    const existing = await getAccount(user.username);
    if (!existing) {
      await addAccount({
        username: user.username,
        displayName: user.displayName || user.username,
        passwordHash: null,
        role: user.role || '管理员',
        allowedSites: user.allowedSites || ['grammar'],
      });
      console.log('[DB] 迁移静态账号:', user.username);
    }
  }
  console.log('[DB] 静态账号校验完成');
}

/**
 * 十级制迁移（2026-11-24，一次性）：旧库 user_data.level 最高到 50，
 * 反规范化列会直接喂给排行榜 / 后台等级分布 / LV 文案。仅靠 /api/user-data 的
 * 惰性迁移不够（只有本人访问才修），这里在启动时按 total_exp 全量重算 level/exp。
 * 只动 level > 10 的行；改的是派生列，不碰学习进度本身。
 */
async function migrateLevelScale10() {
  const rows = await mysql.query(
    'SELECT username, site_key, total_exp FROM user_data WHERE level > ?',
    [EXP_LEVEL_CAP]
  );
  let fixed = 0;
  for (const row of rows) {
    const { level, exp } = expEngine.calcLevel(num(row.total_exp));
    await mysql.run(
      'UPDATE user_data SET level = ?, exp = ? WHERE username = ? AND site_key = ?',
      [level, exp, row.username, row.site_key]
    );
    // JSON 里的 level/exp 是同一份数据的主体，也必须同步，否则下次写入会把旧值带回列里
    const data = await getUserData(row.username, row.site_key);
    if (data && (num(data.level) !== level || num(data.exp) !== exp)) {
      await updateUserData(row.username, row.site_key, { level, exp });
    }
    fixed++;
  }
  if (fixed) console.log(`[DB] 十级制迁移：已重算 ${fixed} 行用户等级`);
  return fixed;
}

// ==================== VIP 授予（vip_grants） ====================
// "当前生效"的口径集中在 SQL 里：未撤销 + （永久 或 未过期），到期最晚者优先。
// ⚠️ 懒判定：没有定时任务去"过期"行，读时比较即可 —— VIP 数据量极小，够用。
// ⚠️ 到期时间一律**在 SQL 端算**（DATE_ADD(NOW(), …)），不用 Node 的 new Date() ——
//    否则 Node 与 MySQL 时区不一致时会提前/延后到期。
async function addVipGrant({ username, level, source, grantedBy, days, permanent, note }) {
  // ⚠️ IF 的分支顺序：**永久 → NULL**，非永久 → NOW()+days。
  //    写反过一次（IF(永久, DATE_ADD, NULL)）→ 所有限时授予都变成永久，
  //    而且因为"永久记录不可降级"，后续续期全被当成永久记录跳过。线上探针抓到的。
  const res = await mysql.run(
    `INSERT INTO vip_grants (username, vip_level, source, granted_by, expires_at, note)
     VALUES (?, ?, ?, ?, IF(?, NULL, DATE_ADD(NOW(), INTERVAL ? DAY)), ?)`,
    [
      username,
      level || 1,
      source || 'manual',
      grantedBy || '',
      permanent ? 1 : 0,
      Number(days) || 0,
      note || '',
    ]
  );
  return mysql.get('SELECT * FROM vip_grants WHERE id = ?', [res.insertId]);
}

/**
 * 续期：把某条记录的到期时间**在 SQL 端顺延** days 天。
 * 基准 = GREATEST(现有到期日, NOW()) —— 已过期的从今天算，未到期的从原到期日接着加。
 * ⛔ 只对**非永久**行调用（永久行的 expires_at 是 NULL，这里会把 NULL 当 NOW() 用，
 *    等于把永久降级成限时）。
 */
async function extendVipGrant(id, { days, level, grantedBy, note } = {}) {
  await mysql.run(
    `UPDATE vip_grants
     SET expires_at = DATE_ADD(GREATEST(COALESCE(expires_at, NOW()), NOW()), INTERVAL ? DAY),
         vip_level = ?, granted_by = ?, note = ?
     WHERE id = ?`,
    [Number(days) || 0, level || 1, grantedBy || '', note || '', id]
  );
  return mysql.get('SELECT * FROM vip_grants WHERE id = ?', [id]);
}

/** 某账号当前生效的授予（未撤销 + 未过期），永久优先、其次到期最晚 */
async function getActiveVipGrant(username) {
  return mysql.get(
    `SELECT * FROM vip_grants
     WHERE LOWER(username) = LOWER(?)
       AND revoked_at IS NULL
       AND (expires_at IS NULL OR expires_at > NOW())
     ORDER BY (expires_at IS NULL) DESC, expires_at DESC, id DESC
     LIMIT 1`,
    [username]
  );
}

/** 所有生效中的授予（后台会员列表）。**按账号去重**：同一账号只留最后操作的那条 */
async function listActiveVipGrants() {
  // 正常情况下续期只维护一条记录，这里去重是兜住历史上"每次授予都插新行"留下的重复行。
  // 用 MAX(id)（最后操作的那条）而不是"到期最晚"，口径与 vipModel.grant 的续期一致。
  return mysql.query(
    `SELECT g.* FROM vip_grants g
     JOIN (
       SELECT username, MAX(id) AS mid
       FROM vip_grants
       WHERE revoked_at IS NULL
         AND (expires_at IS NULL OR expires_at > NOW())
       GROUP BY username
     ) t ON g.id = t.mid
     ORDER BY g.id DESC`
  );
}

/**
 * 更新一条授予记录（续期 / 改为永久 / 改等级或备注）。
 * expiresAt 传 null = 改为永久；传 Date = 该时间到期；**传 undefined = 不动这一列**。
 */
async function updateVipGrant(id, { expiresAt, level, grantedBy, note } = {}) {
  const fields = [];
  const values = [];
  if (expiresAt !== undefined) { fields.push('expires_at = ?'); values.push(expiresAt); }
  if (level !== undefined) { fields.push('vip_level = ?'); values.push(level); }
  if (grantedBy !== undefined) { fields.push('granted_by = ?'); values.push(grantedBy); }
  if (note !== undefined) { fields.push('note = ?'); values.push(note); }
  if (!fields.length) return mysql.get('SELECT * FROM vip_grants WHERE id = ?', [id]);
  values.push(id);
  await mysql.run(`UPDATE vip_grants SET ${fields.join(', ')} WHERE id = ?`, values);
  return mysql.get('SELECT * FROM vip_grants WHERE id = ?', [id]);
}

/** 某账号的全部授予记录（含已撤销/已过期，供详情查看） */
async function listVipGrants(username) {
  return mysql.query(
    'SELECT * FROM vip_grants WHERE LOWER(username) = LOWER(?) ORDER BY id DESC',
    [username]
  );
}

/**
 * 全量授予历史（后台"历史记录"用），含已过期与已撤销。
 *
 * ⚠️ 状态在 SQL 里算好（active / revoked / expired），前端不要再自己判断一遍 ——
 *    "过期"的口径只有一处（expires_at <= NOW()），分散判断迟早会不一致。
 * ⚠️ 只增不减：撤销也是标记 revoked_at，不删行 —— 历史与审计才有意义。
 */
async function listVipHistory(limit) {
  const n = Number.isInteger(limit) && limit > 0 && limit <= 500 ? limit : 100;
  return mysql.query(
    `SELECT *,
            CASE
              WHEN revoked_at IS NOT NULL THEN 'revoked'
              WHEN expires_at IS NULL THEN 'active'
              WHEN expires_at > NOW() THEN 'active'
              ELSE 'expired'
            END AS state
     FROM vip_grants
     ORDER BY id DESC
     LIMIT ${n}`
  );
}

/** 撤销全部生效中的授予：标记 revoked_at，**不删行**（历史/审计保留） */
async function revokeVipGrants(username) {
  const r = await mysql.run(
    'UPDATE vip_grants SET revoked_at = NOW() WHERE LOWER(username) = LOWER(?) AND revoked_at IS NULL',
    [username]
  );
  return r.affectedRows || 0;
}

module.exports = {
  getDb: mysql.getPool,
  listAccounts,
  getAccount,
  getAccountByEmail,
  getAccountByResetToken,
  addAccount,
  updateAccount,
  deleteAccount,
  getUserData,
  initUserData,
  updateUserData,
  upsertUserData,
  deleteUserData,
  migrateSectionId,
  purgeSectionIds,
  computeStats,
  expForLevel,
  cumulativeUpToExclusive,
  getStats,
  recordStudyTime,
  touchOnline,
  pruneOnline,
  getRecentRecords,
  getStudyTrends,
  getAnalytics,
  getKnowledgeMap,
  getBadgeStats,
  seedMockData,
  clearMockData,
  addStudyRecord,
  getRanking,
  getRankOf,
  addAuditLog,
  getAuditLogs,
  addFeedback,
  getFeedbacks,
  getUnreadFeedbackCount,
  markFeedbackRead,
  markAllFeedbacksRead,
  deleteFeedback,
  backupDatabase,
  listBackups,
  migrateFromJson,
  migrateLevelScale10,
  addVipGrant,
  extendVipGrant,
  getActiveVipGrant,
  listActiveVipGrants,
  listVipGrants,
  listVipHistory,
  updateVipGrant,
  revokeVipGrants,
};
