/**
 * 顶栏经验值（LV + 经验条）共享状态
 *
 * 所有页面共用同一个壳（AppShell），登录后从 /api/user-data 读取 level/exp，
 * 供顶栏 HUD 的徽章、经验条与升级脉冲使用。
 *
 * 2026-11-24 改为十级制：等级资料与经验曲线统一来自 hud/levels.js，
 * 服务端权威为 models/expModel.js（旧 5 级并 1 级，老用户按 totalExp 自然映射）。
 */
import { ref, reactive, computed } from 'vue';
import { LEVEL_CAP, LEVELS, levelInfo, getExpForLevel } from './levels.js';

export { LEVEL_CAP, getExpForLevel };

/**
 * 段位表 = 十级资料，保持 tier* 命名以兼容现有调用方。
 * min = max = level：一级一段，不再有「一级跨五级」的概念。
 */
export const TIERS = computed(() => LEVELS.map((l) => ({
  ...l,
  key: l.level,
  min: l.level,
  max: l.level,
  zh: l.short,
  desc: l.note,
  accent: l.color,
  c1: l.color,
  c2: l.center,
})));

/** 等级 → 段位对象（十级制下即该级资料） */
export function tierOf(level) {
  const lv = Math.max(1, Math.min(LEVEL_CAP, Number(level) || 1));
  const l = levelInfo(lv);
  return {
    ...l,
    key: l.level,
    min: l.level,
    max: l.level,
    zh: l.short,
    desc: l.note,
    accent: l.color,
    c1: l.color,
    c2: l.center,
  };
}

// 当前站点 key（保留接口，十级称号不再按站点变化）
const siteKey = ref('grammar');
function setSite(k) { siteKey.value = k || 'grammar'; }

/** 等级 → 段位序号（1-10），用于进度指示 */
export function tierIndex(level) {
  return tierOf(level).level;
}

// 模块级单例：跨页面共享（但每页都会重新挂载壳，实际以 localStorage 持久化为主）
const state = reactive({
  level: 1,
  exp: 0,
  totalExp: 0,
  // 升级脉冲标记（由触发升级的操作置位，壳内监听后自行清除）
  pulsing: false,
  // 升级庆祝信息（{from, to, tier}），壳内浮层展示后清除
  levelUpInfo: null,
  // 最近一次经验获得（供 +N 浮条）
  gain: null, // { amount, label }
  // 经验流水（来自服务端 expLog，详情弹窗用）
  expLog: [],
  todayGained: 0,
  dailyCap: 400,
});

/** 当前等级的经验条进度（0-100） */
const expPct = computed(() => {
  // 满级时服务端把 exp 归零（models/expModel.js finish()），这里若照算会得到 0% 空经验条
  if (state.level >= LEVEL_CAP) return 100;
  const need = getExpForLevel(state.level);
  return Math.min(100, Math.max(0, (state.exp / need) * 100));
});

/** 当前等级升到下一级所需经验 */
const expNeed = computed(() => getExpForLevel(state.level));

/** 当前段位（十级制下即该级资料） */
const tier = computed(() => tierOf(state.level));

/** 是否已封顶 */
const isMax = computed(() => state.level >= LEVEL_CAP);

/** 用 /api/user-data 的结果同步经验/等级 */
function loadExp(userData) {
  const d = userData || {};
  if (typeof d.level === 'number') state.level = Math.max(1, Math.min(LEVEL_CAP, d.level || 1));
  if (typeof d.exp === 'number') state.exp = d.exp || 0;
  if (typeof d.totalExp === 'number') state.totalExp = d.totalExp || 0;
}

/** 用 /progress、/user-data 返回的 exp 信息同步（含流水 + 升级检测） */
function applyExpInfo(info) {
  if (!info) return;
  const before = state.level;
  loadExp(info);
  if (Array.isArray(info.expLog)) state.expLog = info.expLog;
  if (typeof info.todayGained === 'number') state.todayGained = info.todayGained;
  if (typeof info.dailyCap === 'number') state.dailyCap = info.dailyCap;
  // 升级检测：触发脉冲 + 庆祝浮层（4 秒后自动清除）
  if (state.level > before || info.leveledUp) {
    state.levelUpInfo = { from: before, to: state.level, tier: tierOf(state.level) };
    triggerLevelUp();
    setTimeout(() => { state.levelUpInfo = null; }, 4000);
  }
}

/** 触发升级脉冲动画（外部在检测到升级时调用） */
function triggerLevelUp() {
  state.pulsing = true;
  setTimeout(() => { state.pulsing = false; }, 1000);
}

/** 触发 +N 浮条（经验获得时调用） */
function showGain(amount, label) {
  if (!amount) return;
  state.gain = { amount, label: label || '', ts: Date.now() };
  setTimeout(() => {
    // 只清除仍是本次的浮条
    if (state.gain && Date.now() - state.gain.ts >= 1900) state.gain = null;
  }, 2000);
}

/**
 * 返回 reactive 包装的 HUD 对象：
 * 模板里可直接 `exp.expPct` / `exp.tier.name` 访问（computed 自动解包），
 * 也保留 `exp.state.level` 等原有用法。
 */
export function useExp() {
  return reactive({
    state, expPct, expNeed, tier, isMax,
    loadExp, applyExpInfo, triggerLevelUp, showGain, getExpForLevel,
    setSite,
    LEVEL_CAP, TIERS, tierOf, tierIndex,
  });
}
