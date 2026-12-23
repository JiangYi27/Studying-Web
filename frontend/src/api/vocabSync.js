/**
 * 背单词数据云同步（关键数据不再只存 localStorage）
 *
 * 词汇进度/打卡/收藏/统计原本散落在 localStorage（键 `vocab7_*`），
 * 换设备或清缓存即丢失。此模块把这些数据统一收进云端
 * `/api/user-data` 的 `data.vocab`，localStorage 仅作离线缓存兜底。
 *
 * 云端结构：user-data.vocab = { v:1, kv: { "<索引>": <数据> } }
 *   - 索引与本地键去掉 `vocab7_` 前缀后一一对应，
 *     例如 `cet4_progress`、`cet4_favs`、`checkins`、`todayStats`、`currentList`
 *   - 读优先用云端，写同时落本地 + 云端（防抖），关闭页面前强制 flush
 */
import http from '@/api/http';
import { getCsrfToken } from '@/api/http';

const NS = 'vocab7_';

// 模块级镜像：加载后作为云端的本地权威缓存；未加载时走 localStorage
let mirror = null; // { v:1, kv:{} }
let loaded = false;
let timer = null;
// ⚠️ vocabLoad() 拉云端期间用户可能已经答题：这期间的 kSet 先记在这里，
// 等云端响应回来后合并回去（以本地新写入为准），否则会被 { ...cloudKv } 整体覆盖丢进度。
let pendingWrites = null;

function lsKey(index) { return NS + index; }

function getLocalParsed(index) {
  let raw;
  try {
    raw = localStorage.getItem(lsKey(index));
    if (raw == null) return undefined;
    return JSON.parse(raw);
  } catch (_) {
    // raw 提升到 try 外层：getItem 抛错(存储被拦截)时为 undefined，
    // JSON.parse 失败时返回原字符串（历史兼容），绝不再引用块内越界变量
    return raw;
  }
}

/**
 * 值类型是否与 fallback 兼容。
 *
 * 🔴 2026-12-23 新增：线上背单词报 `Cannot read properties of undefined (reading 'length')`，
 *    根因是 kGet 只判 null/undefined、**不判类型**。两条路径都可能塞进类型不符的值：
 *      · getLocalParsed 在 JSON.parse 失败时返回**原始字符串**（历史兼容），
 *        于是 `favs` 可能变成字符串 —— 模板里 `favs.length` 不报错，但 `favs.map` 立刻炸；
 *      · 后端 utils/studyDataMerge.js 的 mergeVocab 只校验 `kv` 是对象，
 *        不校验每个键的值类型，云端脏数据会原样下发。
 *    一旦 favs/progress 变成 undefined 或 null，模板 `favs.length` 直接抛上面那个错。
 *
 * 规则：fallback 是数组 → 值必须是数组；fallback 是普通对象 → 值必须是非数组对象；
 * fallback 是 string / number / boolean → 值必须是同类型原始值。
 * fallback 为 null / undefined 时无法推断，原样放行（调用方自己负责，见 VocabularyView 的 loadSettings）。
 */
function typeMatches(value, fallback) {
  if (Array.isArray(fallback)) return Array.isArray(value);
  if (fallback === null || fallback === undefined) return true;
  if (typeof fallback === 'object') {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }
  return typeof value === typeof fallback;
}

/**
 * 读某个索引的值（返回解析后的对象/数组/字符串），无数据回退 fallback。
 * 云镜像就绪后以镜像为准，否则读本地缓存。
 *
 * ⚠️ 返回值类型与 fallback 一致：类型不符的脏数据一律回退 fallback，
 *    宁可少读一条也不要让 `favs.length` / `progress[id]` 这类访问在界面上炸。
 */
export function kGet(index, fallback) {
  let v;
  if (mirror && mirror.kv && Object.prototype.hasOwnProperty.call(mirror.kv, index)) {
    v = mirror.kv[index];
  } else {
    v = getLocalParsed(index);
  }
  if (v === undefined || v === null) return fallback;
  return typeMatches(v, fallback) ? v : fallback;
}

/**
 * 写某个索引：立即落本地（保离线可用），同步进云镜像，并调度防抖推送云端。
 */
export function kSet(index, value) {
  if (!loaded && pendingWrites) pendingWrites[index] = value;
  if (!mirror) mirror = { v: 1, kv: {} };
  mirror.kv[index] = value;
  try { localStorage.setItem(lsKey(index), JSON.stringify(value)); } catch (_) { /* 隐私模式忽略 */ }
  scheduleFlush();
}

function scheduleFlush() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(flushNow, 500);
}

/** 立即把镜像推送到云端（keepalive，供关闭页面前兜底调用） */
export function flushNow() {
  if (!mirror || !Object.keys(mirror.kv || {}).length) return;
  if (timer) { clearTimeout(timer); timer = null; }
  try {
    const headers = { 'Content-Type': 'application/json' };
    const tok = getCsrfToken();
    if (tok) headers['X-CSRF-Token'] = tok;
    fetch('/api/user-data', {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify({ vocab: mirror }),
      keepalive: true,
    }).catch(() => { /* 离线/未登录忽略，本地缓存仍在 */ });
  } catch (_) { /* ignore */ }
}

function seedFromLocal(cloudKeys) {
  // 把本地存在、云端缺失的键并入镜像（老版本"按词库分散"数据的一次性迁移）
  // 存储被拦截(安全限制)时跳过，绝不抛出：迁移只是增量补足，非必需
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(NS)) continue;
      const index = k.slice(NS.length);
      if (!index || Object.prototype.hasOwnProperty.call(mirror.kv, index)) continue;
      mirror.kv[index] = getLocalParsed(index);
    }
  } catch (_) { /* 隐私/拦截模式忽略 */ }
}

/**
 * 初始化：从云端拉取词汇数据，与本地缓存对账。
 * - 云端有数据 → 以云端为准，写回本地缓存（跨浏览器首访落地）
 * - 云端为空 → 用本地缓存灌入镜像并推送到云端（首次/老版本迁移）
 * 幂等，可安全多次调用。
 */
export async function vocabLoad() {
  if (loaded) return;
  pendingWrites = {};
  let cloudKv = null;
  let cloudReachable = false;
  try {
    const ud = await http('/api/user-data');
    cloudReachable = true;
    const kv = ud && ud.vocab && ud.vocab.kv;
    if (kv && typeof kv === 'object' && Object.keys(kv).length) cloudKv = kv;
  } catch (_) { /* 离线/超时：走本地缓存 */ }

  const dirty = pendingWrites || {};
  if (cloudKv) {
    mirror = { v: 1, kv: { ...cloudKv, ...dirty } };
    // 云端 → 本地缓存落地（加载期间写过的键以本地为准，不要被云端旧值覆盖）
    for (const idx in mirror.kv) {
      try { localStorage.setItem(lsKey(idx), JSON.stringify(mirror.kv[idx])); } catch (_) { /* ignore */ }
    }
    if (Object.keys(dirty).length) scheduleFlush();
  } else {
    mirror = { v: 1, kv: { ...dirty } };
    seedFromLocal();
    // 只有确认云端可达且确实为空时才把本地数据补推上去。
    // 拉取失败(离线/超时/401)时本地可能只是残缺快照，推上去会把云端
    // 其他设备的进度整体覆盖掉 —— 这种情况保持只读，等下次成功加载再对账。
    if (cloudReachable) flushNow();
  }
  pendingWrites = null;
  loaded = true;

  // 关闭页面/切后台前强制推送，避免防抖窗口内的数据丢失
  const onUnload = () => flushNow();
  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', onUnload);
    window.addEventListener('pagehide', onUnload);
  }
}

/** 组件卸载前主动 flush 一次 */
export function vocabFlushOnLeave() { flushNow(); }