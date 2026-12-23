/**
 * 幸运刮刮乐奖池（服务端唯一权威）
 *
 * - 主奖权重合计 1000：称号 12%（120）、签文 88%（880）
 * - 经验不独立抽取，只作为主奖的附赠：签文 +5/8/10/12/15，称号 +20/22/25/30/40
 * - 服务端抽签 + 服务端发经验，前端只负责展示刮开动画
 * - 2026-12-10 语录改版：签文从 8 条扩到 16 条，均分改成三档权重（80/50/25）；
 *   第二版改成「求签」口吻（上上大吉 / 锦鲤附体 / 今日宜读…），像幸运刮刮乐，
 *   而不是学习鸡汤。仍保持短句 ≤18 字。
 *   ⚠️ id 只增不改：normalize() 靠 id 认历史记录，改 id 会让旧记录失效。
 *   ⚠️ 权重合计与称号占比不能动：期望经验 12.09 是按 12% × 27.4 + 88% × 10 算出来的。
 */
const crypto = require('node:crypto');

const POOL = [
  // ── 称号：120 / 1000 ──
  { id: 't1', kind: 'title', tier: 'rare', weight: 45, icon: 'fa-medal', label: '晨光打卡人', sub: '天亮翻开书页，一天的节奏就定了', bonus: [20, 22, 25, 30, 40] },
  { id: 't2', kind: 'title', tier: 'rare', weight: 30, icon: 'fa-bullseye', label: '语法细心人', sub: '空格前后的线索，你都看得见', bonus: [20, 22, 25, 30, 40] },
  { id: 't3', kind: 'title', tier: 'epic', weight: 20, icon: 'fa-book', label: '词库积累者', sub: '不追一天背完，只求每天多一个', bonus: [20, 22, 25, 30, 40] },
  { id: 't4', kind: 'title', tier: 'epic', weight: 15, icon: 'fa-pen', label: '错题收纳家', sub: '错过的题收好，下次就少错一道', bonus: [20, 22, 25, 30, 40] },
  { id: 't5', kind: 'title', tier: 'legend', weight: 10, icon: 'fa-trophy', label: '研习室·常青树', sub: '慢慢来的人，反而走得最远', bonus: [20, 22, 25, 30, 40] },

  // ── 签文：880 / 1000，按「常见 80 × 6 / 中等 50 × 6 / 少见 25 × 4」分配 ──
  { id: 'f1', kind: 'fortune', tier: 'fortune', weight: 80, icon: 'fa-pen', label: '上上大吉', sub: '今天写什么，什么都顺手', bonus: [5, 8, 10, 12, 15] },
  { id: 'f2', kind: 'fortune', tier: 'fortune', weight: 80, icon: 'fa-bullseye', label: '锦鲤附体', sub: '不会的题，刚好昨天看过', bonus: [5, 8, 10, 12, 15] },
  { id: 'f3', kind: 'fortune', tier: 'fortune', weight: 80, icon: 'fa-book', label: '福星高照', sub: '先写会的，剩下的交给运气', bonus: [5, 8, 10, 12, 15] },
  { id: 'f4', kind: 'fortune', tier: 'fortune', weight: 80, icon: 'fa-arrow-trend-up', label: '时来运转', sub: '从这一题开始，手感就回来', bonus: [5, 8, 10, 12, 15] },
  { id: 'f5', kind: 'fortune', tier: 'fortune', weight: 80, icon: 'fa-eye', label: '灵光乍现', sub: '卡住的那个空，忽然想起来', bonus: [5, 8, 10, 12, 15] },
  { id: 'f6', kind: 'fortune', tier: 'fortune', weight: 80, icon: 'fa-mug-hot', label: '转运有方', sub: '把错题翻一遍，运气跟着来', bonus: [5, 8, 10, 12, 15] },

  { id: 'f7', kind: 'fortune', tier: 'fortune', weight: 50, icon: 'fa-star', label: '天降好运', sub: '翻开书，正好是会的那页', bonus: [5, 8, 10, 12, 15] },
  { id: 'f8', kind: 'fortune', tier: 'fortune', weight: 50, icon: 'fa-medal', label: '喜从天降', sub: '该来的分数，正在路上', bonus: [5, 8, 10, 12, 15] },
  { id: 'f9', kind: 'fortune', tier: 'fortune', weight: 50, icon: 'fa-book', label: '星运加身', sub: '第一感觉，这次多半是对的', bonus: [5, 8, 10, 12, 15] },
  { id: 'f10', kind: 'fortune', tier: 'fortune', weight: 50, icon: 'fa-pen', label: '紫气东来', sub: '早读十分钟，一整天都顺', bonus: [5, 8, 10, 12, 15] },
  { id: 'f11', kind: 'fortune', tier: 'fortune', weight: 50, icon: 'fa-bullseye', label: '吉人天相', sub: '问出口的那题，刚好有人会', bonus: [5, 8, 10, 12, 15] },
  { id: 'f12', kind: 'fortune', tier: 'fortune', weight: 50, icon: 'fa-eye', label: '好运翻倍', sub: '多记一个搭配，明天多一分', bonus: [5, 8, 10, 12, 15] },

  { id: 'f13', kind: 'fortune', tier: 'fortune', weight: 25, icon: 'fa-arrow-trend-up', label: '柳暗花明', sub: '卡住的题，放一放自己会通', bonus: [5, 8, 10, 12, 15] },
  { id: 'f14', kind: 'fortune', tier: 'fortune', weight: 25, icon: 'fa-star', label: '今日宜读', sub: '宜：翻书十页；忌：刷手机一小时', bonus: [5, 8, 10, 12, 15] },
  { id: 'f15', kind: 'fortune', tier: 'fortune', weight: 25, icon: 'fa-mug-hot', label: '今日宜写', sub: '宜：动笔；忌：只看不写', bonus: [5, 8, 10, 12, 15] },
  { id: 'f16', kind: 'fortune', tier: 'fortune', weight: 25, icon: 'fa-medal', label: '平安是福', sub: '不慌不忙，今天也不会差', bonus: [5, 8, 10, 12, 15] },
];

const TOTAL_WEIGHT = POOL.reduce((s, p) => s + p.weight, 0);
const BY_ID = new Map(POOL.map((p) => [p.id, p]));

/** 按权重抽主奖，再等概率抽一个附赠经验值（crypto.randomInt，无取模偏差） */
function draw() {
  let r = crypto.randomInt(0, TOTAL_WEIGHT);
  let hit = POOL[POOL.length - 1];
  for (const p of POOL) {
    r -= p.weight;
    if (r < 0) { hit = p; break; }
  }
  return {
    id: hit.id,
    kind: hit.kind,
    tier: hit.tier,
    icon: hit.icon,
    label: hit.label,
    sub: hit.sub,
    bonus: hit.bonus[crypto.randomInt(0, hit.bonus.length)],
  };
}

/** 把已抽中的结果规范化（读历史记录时用，防止旧数据缺字段） */
function normalize(prize) {
  if (!prize || !BY_ID.has(prize.id)) return null;
  const p = BY_ID.get(prize.id);
  return {
    id: p.id,
    kind: p.kind,
    tier: p.tier,
    icon: p.icon,
    label: p.label,
    sub: p.sub,
    bonus: Number(prize.bonus) || 0,
    granted: Number(prize.granted) || 0,
  };
}

module.exports = { POOL, TOTAL_WEIGHT, draw, normalize };
