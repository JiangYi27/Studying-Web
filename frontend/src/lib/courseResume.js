/**
 * 课程「读到哪儿」的断点（单一出口）
 *
 * 解决的问题（2026-10-07 用户报的）：
 *   「继续学习」以前取的是**全库第一个没勾完成的小节**，不是"上次读到哪一节"。
 *   于是他勾了 7 节散在各章、偏偏第 1 节的「导读/如何使用本库」没勾过 ——
 *   首页那个「接着学「…」」就永远指回第一章第一节，看起来像"失效了"。
 *   同理，从侧边栏「课程学习」进来也总是打开第一章第一节。
 *
 * 现在的语义（用户的原话：「我读到哪一章，第二次点进来就该指向那一章」）：
 *   - **记住"上次打开的那一节"**，按模块分别记（切到翻译再切回来，各自回到各自的断点）。
 *   - 断点只在**用户自己走到那一节**时写入：点目录 / 带 ?sec= 进来 / 点正文内链。
 *     ⛔ 页面**默认自动打开第一节**不写断点 —— 否则每次进来都把断点冲成第一节，等于没有断点。
 *   - 读取时若断点指向的小节已不存在（改过目录/文件名），调用方退回"第一节"。
 *
 * 存两份（**服务端权威 + 本地兜底**，`at` 大者胜）：
 *   ① 服务端 `data.lastSection`（`/api/last-section` 写、`/api/user-data` 读）
 *      —— 换设备/换浏览器也记得住，且 `at` 由服务端盖章，多端比新旧同一个时钟；
 *   ② `localStorage['cstudy:course:resume']` —— 即时生效、离线也能用，
 *      不让"翻一页就发一次网"成为目录切换的前置条件。
 *   写入时两份都写；读时合并取 `at` 大的那条。
 *
 * ⚠️ 与 courseModules.js 的分工：那边管「模块 ↔ 路由」，这边管「模块内的位置」。
 *    所有「去课程」的入口都用 useCourseEntry()，别在各页面各读一次 localStorage。
 *
 * ⚠️ 为什么需要 revive 这个计数（上一轮同类 bug 的教训）：
 *   浏览器**后退**走 bfcache —— DOM 是离开时冻结的快照，渲染期算出来的值不会重算。
 *   实测「读到某节 → 返回 → 点课程学习」会落到旧位置。监听 pageshow 的 persisted 自增一次，
 *   依赖它的 computed 即刻重算；rememberSection / adoptServerResume 也自增，让同页其它入口即时跟上。
 */
import { ref, computed } from 'vue';
import http from '@/api/http';
import { COURSE_MODULES, DEFAULT_COURSE_PATH, lastModule, pathForModule, modulesForSite } from '@/data/courseModules';
import { useSiteStore } from '@/stores/siteStore';

/**
 * 当前站点 key（断点、入口都要按站点隔离 —— 2026-10-17 加 C 语言站点后，
 * 「语法」和「C语言」的模块名不共享一个站点，混着取会把入口指到别的站点的路由上）。
 *
 * ⚠️ 取不到（Pinia 还没装 / 非组件环境）时返回 '' —— 调用方按"不按站点过滤"处理，
 *    等价于旧行为，不会抛错。
 */
function currentSiteKey() {
  try {
    return useSiteStore().siteKey || '';
  } catch (_) {
    return '';
  }
}

export const RESUME_KEY = 'cstudy:course:resume';

/** 断点变化的信号量（bfcache 恢复 / 新断点写入 / 服务端那份到位 → 相关 computed 重算） */
export const revive = ref(0);

if (typeof window !== 'undefined') {
  window.addEventListener('pageshow', (e) => { if (e.persisted) revive.value++; });
}

// ---------------- 读取 ----------------

/** 本地那份（localStorage）；坏数据一律当空 */
function readLocal() {
  try {
    const raw = localStorage.getItem(RESUME_KEY);
    if (!raw) return {};
    const o = JSON.parse(raw);
    return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
  } catch (_) { return {}; }
}

/** 服务端那份（/api/user-data 的 lastSection，由 adoptServerResume 灌进来） */
const serverResume = ref(null);

/**
 * 逻辑时钟下限：本机时钟可能比服务端**慢**（设备时间没同步），
 * 那么"刚写的那一条"会带着偏小的 at，被判成旧的、被服务端旧条目压下去。
 * 记住见过的最大服务端戳，本机写入取 max(本机时钟, 下限+1) —— 单调，不受时钟偏差影响。
 */
let clockFloor = 0;

/** 只留结构正确的条目（防脏数据让下面 find 崩掉） */
function pickValid(map) {
  const out = {};
  if (!map || typeof map !== 'object' || Array.isArray(map)) return out;
  Object.entries(map).forEach(([k, v]) => {
    if (v && v.sectionId && typeof v.sectionId === 'string') {
      out[k] = {
        sectionId: v.sectionId,
        chTitle: v.chTitle || '',
        secTitle: v.secTitle || '',
        at: typeof v.at === 'number' ? v.at : 0,
      };
    }
  });
  return out;
}

/** 合并两份：同一模块取 at 大的那条（服务端 at 由服务端盖章，本地 at 为浏览器时钟） */
function merged() {
  const out = pickValid(serverResume.value);
  const local = pickValid(readLocal());
  Object.entries(local).forEach(([k, v]) => {
    const cur = out[k];
    if (!cur || (v.at || 0) > (cur.at || 0)) out[k] = v;
  });
  return out;
}

/** 某个模块的断点；没有则 null */
export function resumeOf(module) {
  const hit = merged()[module];
  return (hit && hit.sectionId) ? hit : null;
}

/** 最近一次断点（**当前站点内**跨模块取 at 最大的）；没有则 null —— 首页「继续学习」用它 */
export function resumeLatest(siteKey) {
  let best = null;
  for (const m of modulesForSite(siteKey)) {
    const hit = merged()[m.module];
    if (hit && hit.sectionId && (!best || (hit.at || 0) > (best.at || 0))) best = hit;
  }
  return best;
}

/**
 * 采纳服务端那份断点（`/api/user-data` 拿到 data.lastSection 后调一次）。
 * 首页 / 学习记录 / 课程页三处都要调，否则"换设备"这条路径不生效。
 */
export function adoptServerResume(map) {
  const clean = pickValid(map);
  // 抬高逻辑时钟下限：服务端戳比本机时钟大时，本机后续写入要排在它之后
  Object.values(clean).forEach((v) => { clockFloor = Math.max(clockFloor, v.at || 0); });
  serverResume.value = clean;
  revive.value++; // 让首页 CTA / 入口 href 立刻用上（可能刚从别处读来）
}

/** 单个模块的采纳（POST /api/last-section 的响应回灌，用服务端 at 替换本地的浏览器时钟） */
function adoptOne(module, entry) {
  const one = pickValid({ [module]: entry });
  if (!one[module]) return;
  clockFloor = Math.max(clockFloor, one[module].at || 0);
  serverResume.value = { ...pickValid(serverResume.value), ...one };
  revive.value++;
}

// ---------------- 写入 ----------------

/** 把断点推给服务端（失败静默：本地那份仍然生效，下次读 /api/user-data 会合回来） */
function pushToServer(module, entry) {
  try {
    http('/api/last-section', {
      method: 'POST',
      body: { module, sectionId: entry.sectionId, chTitle: entry.chTitle, secTitle: entry.secTitle },
    })
      .then((r) => { if (r && r.lastSection) adoptOne(module, r.lastSection); })
      .catch(() => { /* 离线 / 未登录 / 接口异常：本地断点兜住 */ });
  } catch (_) { /* fetch 不可用等极端情况 */ }
}

/**
 * 记下断点。模块名非法 / 无 sectionId 则忽略（不写脏数据）。
 * 两份都写：localStorage 立即生效（切页不掉），服务端一份供换设备用。
 * @param {string} sectionId 形如「目录/文件名.md」
 * @param {{module?:string, chTitle?:string, secTitle?:string}} info
 */
export function rememberSection(sectionId, info = {}) {
  const module = info.module;
  if (!sectionId) return;
  if (!COURSE_MODULES.some((m) => m.module === module)) return;

  const entry = {
    sectionId,
    chTitle: info.chTitle || '',
    secTitle: info.secTitle || '',
    // 仅本地兜底用；服务端那份会用自己的 at 回灌覆盖。
    // 取 max(本机时钟, 下限+1) —— 见 clockFloor 的注释（防本机时钟偏慢）
    at: Math.max(Date.now(), clockFloor + 1),
  };
  try {
    const all = readLocal();
    all[module] = entry;
    localStorage.setItem(RESUME_KEY, JSON.stringify(all));
    revive.value++; // 通知同页其它入口（首页快捷 chip / 侧边栏）
  } catch (_) { /* 隐私模式 / 存储被禁用：只走服务端那份 */ }

  pushToServer(module, entry);
}

// ---------------- 入口 ----------------

/**
 * 「去课程」的完整落点 = 上次在的模块 + 该模块的断点。
 * 断点属于别的模块时不带 ?sec=（避免把语法的小节塞进翻译页 → 那一节查不到会被静默打开第一节）。
 */
export function courseEntryPath(siteKey) {
  const module = lastModule(siteKey);
  const hit = resumeOf(module);
  const path = pathForModule(module) || DEFAULT_COURSE_PATH;
  return hit ? `${path}?sec=${encodeURIComponent(hit.sectionId)}` : path;
}

/** 响应式入口路径（侧边栏「课程学习」/ 首页快捷 chip / 各页 CTA 共用） */
export function useCourseEntry() {
  return computed(() => { void revive.value; return courseEntryPath(currentSiteKey()); });
}

/** 响应式「最近断点」（首页 CTA 的文案与落点） */
export function useResumeLatest() {
  return computed(() => { void revive.value; return resumeLatest(currentSiteKey()); });
}

/**
 * 没有断点时的兜底位置（纯函数，首页与验证脚本共用）。
 *
 * 旧口径是「全库顺序里第一个没勾完成的小节」——它会卡在第 1 节的导读页上：
 * 导读是「如何使用本库 / 易混易错总索引」，谁都不会去勾它，
 * 于是勾完成勾得散的用户永远被指回第一章第一节（用户 2026-10-07 报的正是这个）。
 *
 * 现在改成：**以最后一个已完成小节为起点**往后找第一个没学完的。
 *   - 一节都没勾过（真新用户 / 刚清过数据）→ 起点 0，等价于旧口径（第一节）；
 *   - 勾得散（比如各章都勾了几节）→ 从**进度最靠后**的那一节继续，不再指回第一章。
 * 这层兜底用**已完成进度**（服务端同步）而不是断点，所以换浏览器/换设备也成立。
 *
 * @param {Array<{sections?:Array<{id:string}>}>} chapters 全量章节
 * @param {(id:string)=>boolean} isDone
 * @returns {object|null} 建议打开的小节（章节表为空时 null）
 */
export function guessSection(chapters, isDone) {
  const flat = [];
  for (const ch of chapters || []) for (const s of (ch && ch.sections) || []) flat.push(s);
  if (!flat.length) return null;

  let lastDone = -1;
  for (let i = 0; i < flat.length; i++) if (isDone(flat[i].id)) lastDone = i;

  for (let i = Math.max(lastDone, 0); i < flat.length; i++) {
    if (!isDone(flat[i].id)) return flat[i];
  }
  // 起点之后都学完了 → 回头补前面漏掉的；实在全完成就回第一节
  return flat.find((s) => !isDone(s.id)) || flat[0];
}
