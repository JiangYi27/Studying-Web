/**
 * 用户学习数据模型（异步 MySQL 实现）
 *
 * 数据按 用户×站点 存于 user_data 表（data 列为完整 JSON），
 * 写入时由 db/database.js 自动维护反规范化统计列（exp/level/时长/连击等），
 * 供排行榜与后台统计直接聚合，无需扫 JSON 文件。
 */
const db = require('../db/database');

function siteKeyOf(site) {
  return (site && site.key) || 'default';
}

async function readData(username, site) {
  const data = await db.getUserData(username, siteKeyOf(site));
  return data || {};
}

async function writeData(username, site, data) {
  await db.upsertUserData(username, siteKeyOf(site), data || {});
}

// 标记进度：status 为 1 已完成，0 未完成
async function toggleProgress(username, site, sectionId, status) {
  const data = await readData(username, site);
  if (!data.completedSections) data.completedSections = {};
  data.completedSections[sectionId] = !!status;
  // 完成日期（字段早就存在、仪表盘「完成日期」列一直读它，但这里从来没盖过章
  // → 真实用户的日期永远是空的，首页「学习轨迹」也没法按完成先后排）。
  // ⛔ 取消完成时要删掉日期，否则重新完成会显示旧日期。
  if (!data.completedDates) data.completedDates = {};
  if (status) {
    data.completedDates[sectionId] = new Date().toISOString().slice(0, 10);
  } else {
    delete data.completedDates[sectionId];
  }
  await writeData(username, site, data);
}

async function getCompletedSet(username, site) {
  const data = await readData(username, site);
  const map = (data.completedSections && Object.keys(data.completedSections).length > 0)
    ? data.completedSections
    : (data.progress || {});
  return Object.keys(map).filter(k => map[k]);
}

async function saveNote(username, site, sectionId, note) {
  const data = await readData(username, site);
  if (!data.notes) data.notes = {};
  data.notes[sectionId] = {
    content: note,
    updatedAt: new Date().toISOString()
  };
  await writeData(username, site, data);
}

async function getNote(username, site, sectionId) {
  const data = await readData(username, site);
  return (data.notes && data.notes[sectionId]) || null;
}

// ---------- 上次读到哪一节（跨设备断点） ----------
// 首页「继续学习」与侧边栏「课程学习」入口要回到"上次读到的那一节"。
// 前端另有 localStorage 做即时/离线兜底；这里存一份，**换设备**才成立。
// 结构：data.lastSection = { [模块名]: {sectionId, chTitle, secTitle, at} }
//   - 按模块分开存 → 语法/翻译各自记得自己的位置
//   - at 由**服务端**盖章：多端比较新旧时用同一个时钟，
//     否则浏览器时钟偏移会让"刚写的那一条"被判成旧的压掉
const LAST_SECTION_MODULES_MAX = 8; // 模块数上限：前端只发合法模块名，这里是防脏数据无限膨胀

async function setLastSection(username, site, entry) {
  const data = await readData(username, site);
  const map = (data.lastSection && typeof data.lastSection === 'object' && !Array.isArray(data.lastSection))
    ? data.lastSection
    : {};

  const module = String(entry.module).slice(0, 32);
  map[module] = {
    sectionId: String(entry.sectionId).slice(0, 200),
    chTitle: String(entry.chTitle || '').slice(0, 100),
    secTitle: String(entry.secTitle || '').slice(0, 100),
    at: Date.now(),
  };

  // 只保留最近写入的几个模块（越界的老模块直接丢，多端也不会再用到）
  const keys = Object.keys(map);
  if (keys.length > LAST_SECTION_MODULES_MAX) {
    const keep = keys.slice(-LAST_SECTION_MODULES_MAX);
    const pruned = {};
    keep.forEach((k) => { pruned[k] = map[k]; });
    data.lastSection = pruned;
  } else {
    data.lastSection = map;
  }

  await writeData(username, site, data);
  return data.lastSection[module];
}

// ---------- 拓展文档收藏（按 用户×站点，结构 extFavorites[docId][itemKey] = true） ----------
// 返回某文档的收藏集合 {itemKey: true, ...}
async function getExtFavorites(username, site, docId) {
  const data = await readData(username, site);
  const fav = (data && data.extFavorites) || {};
  return fav[String(docId)] || {};
}

// 设置/取消某文档某词条的收藏状态（faved=true 收藏，false 取消）
async function setExtFavorite(username, site, docId, itemKey, faved) {
  const data = await readData(username, site);
  if (!data.extFavorites) data.extFavorites = {};
  const docFav = (data.extFavorites[String(docId)] = data.extFavorites[String(docId)] || {});
  const key = String(itemKey);
  if (faved) docFav[key] = true;
  else delete docFav[key];
  if (!Object.keys(docFav).length) delete data.extFavorites[String(docId)];
  await writeData(username, site, data);
}

// ---------- 账号资料持久化（用于静态账号：config 里的账号不在 MySQL accounts 表，
// 其头像/昵称/签名保存在 user_data 表的 __profile__ 保留行，避免 PATCH /me 写库失败） ----------
const PROFILE_SITE = '__profile__';

async function getProfile(username) {
  const d = await db.getUserData(username, PROFILE_SITE);
  if (!d) return null;
  return {
    displayName: d.displayName,
    signature: d.signature,
    avatar: d.avatar,
  };
}

async function saveProfile(username, fields) {
  const d = (await db.getUserData(username, PROFILE_SITE)) || {};
  const next = {
    displayName: fields.displayName !== undefined ? fields.displayName : d.displayName,
    signature: fields.signature !== undefined ? fields.signature : d.signature,
    avatar: fields.avatar !== undefined ? fields.avatar : d.avatar,
  };
  await db.upsertUserData(username, PROFILE_SITE, next);
  return next;
}

module.exports = {
  toggleProgress,
  getCompletedSet,
  saveNote,
  getNote,
  getExtFavorites,
  setExtFavorite,
  setLastSection,
  readData,
  writeData,
  getProfile,
  saveProfile,
};
