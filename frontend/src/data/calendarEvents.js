/**
 * 主页签到日历 · 特殊日期数据（唯一事实源）
 *
 * 事件对象：
 *   ymd   'YYYY-MM-DD'（区间考试只放首日，区间写在 full/备注）
 *   name  格内简称（≤3 字，超长截断）
 *   full  全称（气泡/tooltip）
 *   type  'festival' | 'exam' | 'term'
 *   tone  色调：red | blue | violet | green | gold | cyan | purple
 *   span  可选，区间考试的天数说明
 *
 * ⚠️ 考试日期以教育部/考试院当年公告为准，发布前按公告校准。
 * 节日按国务院当年放假安排微调（调休上班日不进格子）。
 */
const E = (ymd, name, full, type, tone, extra) => ({ ymd, name, full, type, tone, ...(extra || {}) });

export const EVENTS = [
  // ===== 2026 节日 =====
  E('2026-01-01', '元旦', '元旦', 'festival', 'red'),
  E('2026-02-17', '春节', '春节（正月初一）', 'festival', 'red'),
  E('2026-02-18', '初二', '春节假期', 'festival', 'red'),
  E('2026-03-03', '元宵', '元宵节（正月十五）', 'festival', 'purple'),
  E('2026-04-05', '清明', '清明节', 'festival', 'green'),
  E('2026-05-01', '劳动', '劳动节', 'festival', 'red'),
  E('2026-06-19', '端午', '端午节（五月初五）', 'festival', 'green'),
  E('2026-08-19', '七夕', '七夕节', 'festival', 'purple'),
  E('2026-09-25', '中秋', '中秋节（八月十五）', 'festival', 'purple'),
  E('2026-10-01', '国庆', '国庆节', 'festival', 'red'),
  E('2026-10-18', '重阳', '重阳节', 'festival', 'gold'),
  E('2026-12-21', '冬至', '冬至', 'term', 'cyan'),
  E('2026-12-24', '平安', '平安夜', 'festival', 'green'),
  E('2026-12-25', '圣诞', '圣诞节', 'festival', 'red'),
  // ===== 2027 节日 =====
  E('2027-01-01', '元旦', '元旦', 'festival', 'red'),
  E('2027-02-06', '春节', '春节（正月初一）', 'festival', 'red'),
  E('2027-02-07', '初二', '春节假期', 'festival', 'red'),
  E('2027-02-20', '元宵', '元宵节（正月十五）', 'festival', 'purple'),
  E('2027-04-05', '清明', '清明节', 'festival', 'green'),
  E('2027-05-01', '劳动', '劳动节', 'festival', 'red'),
  E('2027-06-09', '端午', '端午节（五月初五）', 'festival', 'green'),
  E('2027-08-08', '七夕', '七夕节', 'festival', 'purple'),
  E('2027-09-15', '中秋', '中秋节（八月十五）', 'festival', 'purple'),
  E('2027-10-01', '国庆', '国庆节', 'festival', 'red'),
  E('2027-10-08', '重阳', '重阳节', 'festival', 'gold'),
  E('2027-12-22', '冬至', '冬至', 'term', 'cyan'),

  // ===== 考试（含站点学习者强相关的 408 / 二级 C / 四六级）=====
  // 全国计算机等级考试 NCRE（二级 C 语言在此）—— 大致 3 月底 / 9 月底
  E('2026-03-28', '等考', '全国计算机等级考试（NCRE）', 'exam', 'violet', { span: '3月28-30日' }),
  E('2026-09-26', '等考', '全国计算机等级考试（NCRE）', 'exam', 'violet', { span: '9月26-28日' }),
  E('2027-03-27', '等考', '全国计算机等级考试（NCRE）', 'exam', 'violet', { span: '约3月底' }),
  E('2027-09-25', '等考', '全国计算机等级考试（NCRE）', 'exam', 'violet', { span: '约9月底' }),
  // CET-4/6 —— 大致 6 月中 / 12 月中
  E('2026-06-13', '四六级', '大学英语四六级考试（CET）', 'exam', 'blue', { span: '6月13日前后' }),
  E('2026-12-12', '四六级', '大学英语四六级考试（CET）', 'exam', 'blue', { span: '12月12日前后' }),
  E('2027-06-12', '四六级', '大学英语四六级考试（CET）', 'exam', 'blue', { span: '约6月中' }),
  E('2027-12-11', '四六级', '大学英语四六级考试（CET）', 'exam', 'blue', { span: '约12月中' }),
  // 考研初试（408 计算机学科专业基础在此）—— 大致 12 月倒数第二个周末
  E('2026-12-19', '考研', '全国硕士研究生招生考试初试（含 408）', 'exam', 'red', { span: '12月19-20日' }),
  E('2027-12-18', '考研', '全国硕士研究生招生考试初试（含 408）', 'exam', 'red', { span: '约12月中下旬' }),
  // 软考 —— 大致 5 月下 / 11 月上
  E('2026-05-23', '软考', '计算机技术与软件专业技术资格（软考）', 'exam', 'cyan', { span: '约5月下旬' }),
  E('2026-11-07', '软考', '计算机技术与软件专业技术资格（软考）', 'exam', 'cyan', { span: '约11月上旬' }),
  E('2027-05-22', '软考', '计算机技术与软件专业技术资格（软考）', 'exam', 'cyan', { span: '约5月下旬' }),
  E('2027-11-06', '软考', '计算机技术与软件专业技术资格（软考）', 'exam', 'cyan', { span: '约11月上旬' }),
];

/** 同日多事件时的优先级（数字小的赢）：考试 > 节日 > 节气 */
const TYPE_RANK = { exam: 0, festival: 1, term: 2 };

const BY_YMD = (() => {
  const m = new Map();
  for (const e of EVENTS) {
    if (!m.has(e.ymd)) m.set(e.ymd, []);
    m.get(e.ymd).push(e);
  }
  for (const arr of m.values()) {
    arr.sort((a, b) => (TYPE_RANK[a.type] ?? 9) - (TYPE_RANK[b.type] ?? 9));
  }
  return m;
})();

/** 该日所有事件（按优先级排序） */
export function eventsOf(ymd) {
  return BY_YMD.get(ymd) || [];
}

/**
 * 该日格子上显示的那一个事件（优先级：考试 > 节日 > 节气）。
 * 用户目标日由 HomeView 单独合成，优先级更高。
 */
export function mainEventOf(ymd) {
  return BY_YMD.get(ymd)?.[0] || null;
}

/** 从某日起（含当日）最近的考试事件，用于底部「下个考试」胶囊（按日期取最早，不按数组顺序） */
export function nextExamFrom(ymd) {
  let best = null;
  for (const e of EVENTS) {
    if (e.type === 'exam' && e.ymd >= ymd && (!best || e.ymd < best.ymd)) best = e;
  }
  return best;
}

/** 格子事件名的色调类：ev-red / ev-blue / …（历史 tone，细粒度） */
export function toneClass(tone) {
  return tone ? `ev-${tone}` : '';
}

/**
 * 格子/气泡/胶囊实际用的事件色类 —— 只三支 + 目标金。
 * 2026-12-11：原先按 tone 开了七色彩虹（红/蓝/紫/绿/金/青），一眼 AI。
 * 真日历靠「类型」分色就够：节日暖红 / 考试蓝 / 节气青灰，目标日单独金。
 * ⛔ 别再退回按 tone 上色 —— cyan 同时给了冬至（节气）和软考（考试），语义会串。
 */
export function evTypeCls(ev) {
  if (!ev) return '';
  return ev.type === 'exam' ? 'ev-exam' : ev.type === 'term' ? 'ev-term' : 'ev-fest';
}

/** 事件类型的短标签（气泡里用） */
export function typeLabel(type) {
  return type === 'exam' ? '考试' : type === 'term' ? '节气' : '节日';
}
