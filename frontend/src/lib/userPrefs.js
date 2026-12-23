/**
 * 跨设备用户偏好 / 停靠点 —— 本地即时 + 云端同步。
 *
 * 背景（2026-10-08）：站点里一批"上次停在哪 / 界面偏好"只写了 localStorage，
 * 换设备、清缓存后全部丢失。这些数据量都很小，直接借道**已有的 user-data** 存，
 * 不新开接口、后端一行都不用改（`POST /api/user-data` 是 `{...old, ...incoming}`，
 * 只提交自己的字段，其他字段会被保留）。
 *
 * 存储结构（本地与云端**同一形状**，方便直接互抄）：
 *   { v: <值>, at: <毫秒时间戳> }
 *
 * 读取策略：
 *   - `readPref()` 同步读本地 —— 首屏/离线都能立刻拿到
 *   - `initPrefs()` 在启动时跑一次，从云端把**比本地新**的条目补下来
 *     （换设备后本地为空 → 全部采纳；同设备本地更新 → 不动）
 *
 * ⚠️ 为什么带 `at` 而不是"云端有值就用云端"：本机刚改完、云端还没写上去的那一小段，
 *    如果无条件采纳云端，会把用户刚做的改动顶回去。
 *
 * ⚠️ 这些字段**不登记**进 `utils/studyDataMerge.js` 的 `INDEPENDENT_FIELDS`：
 *    那个列表的语义是"只能由专用接口修改，user-data 提交一律丢弃"。
 *    风险是"读回来→改一个字段→整份 POST"的页面（PracticeView / SettingsView）
 *    在**开了很久的标签页**里可能拿旧快照盖掉新值 —— 已评估为可接受
 *    （那两处都是"读→改→立刻写"，快照很新）。
 */
import http from '@/api/http';

const PREFIX = 'c_pref_';

/** 走这套同步机制的键（云端字段名与这里完全一致） */
export const SYNCED_PREFS = [
  'lastCourseModule',   // 课程：上次在看哪个模块
  'lastExtensionDoc',   // 拓展知识：上次读到哪一篇 { cat, id }
  'vocabLayout',        // 背单词：A / B 版式
  'noisePrefs',         // 白噪音：音源、音量、循环方式
  'noticeSeen',         // 公告已读（累积型，见 addNoticeSeen）
  'taskReminder',       // 任务提醒：站内弹窗 / 提示音 / 系统通知 { toast, sound, system }
  'taskViewPrefs',      // 任务清单：视图/筛选/排序/分组偏好
];

function readEntry(key) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const o = JSON.parse(raw);
    return (o && typeof o === 'object' && 'v' in o) ? o : null;
  } catch (_) { return null; }
}

function writeEntry(key, v, at) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify({ v, at })); } catch (_) { /* 隐私模式忽略 */ }
}

/**
 * 老键一次性迁移。
 * 这几项原来各写各的 localStorage 键，改到统一结构后**不能直接把旧值丢掉** ——
 * 用户已经设过的东西凭空消失，比"没上云"更让人恼火。
 * 只在本地补写，**不推云端**（读函数里发请求太重；用户下次改动时会推上去）。
 * ⚠️ 形状/站点相关的两项（lastExtensionDoc / noisePrefs）不做迁移：旧值结构不同，
 *    强转会出错，而且重建成本极低。
 */
const LEGACY_READERS = {
  lastCourseModule: () => { try { return localStorage.getItem('cstudy:course:last-module'); } catch (_) { return null; } },
  vocabLayout: () => { try { return localStorage.getItem('vocab_layout_ui'); } catch (_) { return null; } },
};

/** 同步读本地值；没有则返回 fallback */
export function readPref(key, fallback = null) {
  const o = readEntry(key);
  if (o) return o.v;
  const legacy = LEGACY_READERS[key];
  if (legacy) {
    const v = legacy();
    if (v !== null && v !== undefined && v !== '') {
      writeEntry(key, v, Date.now());
      return v;
    }
  }
  return fallback;
}

/**
 * 写：本地立刻生效（同步、离线可用），再异步推云端。
 * 云端失败**不影响本地**，只打一条 warn —— 偏好类数据不值得打断用户。
 */
export function writePref(key, value) {
  const at = Date.now();
  writeEntry(key, value, at);
  http('/api/user-data', { method: 'POST', body: { [key]: { v: value, at } } })
    .catch((e) => console.warn('[prefs] 同步失败：', key, e && e.message));
}

/** 启动时跑一次：把云端**更新**的条目补到本地。失败静默（离线/未登录照常用本地） */
export async function initPrefs() {
  let data;
  try { data = await http('/api/user-data'); } catch (_) { return; }
  if (!data || typeof data !== 'object') return;
  SYNCED_PREFS.forEach((key) => {
    const cloud = data[key];
    if (!cloud || typeof cloud !== 'object' || !('v' in cloud)) return;
    const local = readEntry(key);
    if (local && (local.at || 0) >= (cloud.at || 0)) return; // 本地不旧，别动
    writeEntry(key, cloud.v, cloud.at || 0);
  });
}

// ---------------- 公告已读（累积型，走同一套存储但合并方式不同） ----------------

/** 该公告（id@修订号）是否已读过 */
export function isNoticeSeen(seenKey) {
  const arr = readPref('noticeSeen', []);
  return Array.isArray(arr) && arr.includes(seenKey);
}

/**
 * 标记已读。累积型：**取并集**而不是整份替换 —— 否则另一台设备读过的公告
 * 会被这一台的列表覆盖掉，那边又会重新弹一次。
 */
export function addNoticeSeen(seenKey) {
  const arr = readPref('noticeSeen', []);
  const list = Array.isArray(arr) ? arr : [];
  if (list.includes(seenKey)) return;
  writePref('noticeSeen', list.concat(seenKey));
}
