/**
 * 后台功能注册表（key / 名称 / 图标 / 分组 / 站内路径）
 *
 * 必须与后端 config/features.js 保持一致。站点编辑页与公告编辑页共用这一份，
 * 避免两处各写一份导致「新增功能后后台看不到」的漂移。
 */

// 历史 key 的中文名（含已下线功能，仅用于回显旧数据）
export const FEATURE_NAMES = {
  home: '主页', tasks: '任务清单', course: '课程学习', extension: '拓展知识', dashboard: '学习记录',
  vocabulary: '背单词', ai_qa: 'AI答疑', badges: '我的成就',
  settings: '设置', streak: '连续打卡', ranking: '排行榜', notes: '学习笔记', quiz: '题库',
  daily: '每日一题', community: '社区', mindmap: '思维导图',
  // 2026-11-30 补齐：站点的 features 只存 key，这里缺一条就会在「站点管理」卡片上
  // 直接显示 ctrain / ds 这种英文 key（与 config/features.js 的 label 对齐）
  translation: '翻译课程', hub408: '408 总目录', ds: '数据结构', co: '计算机组成原理',
  cn: '计算机网络', os: '操作系统', kb: '计算机基础知识',
  ctrain: 'C编程训练',
  // 2026-12-02：侧栏「C 语言刷题」分组的静态试卷入口
  'clang-choice': '选择题', 'clang-fill': '填空题',
  // 2026-12-21：固定搭配 30 天突破（独立静态页 /collocations.html，只挂英语站）
  'collocations': '固定搭配',
};
export const featureName = (f) => FEATURE_NAMES[f] || f;

export const ALL_FEATURES = [
  { key: 'home', name: '主页', icon: 'house', group: '学习知识', order: 1 },
  { key: 'course', name: '课程学习', icon: 'book-open', group: '学习知识', order: 2 },
  { key: 'extension', name: '拓展知识', icon: 'layer-group', group: '学习知识', order: 4 },
  { key: 'mindmap', name: '思维导图', icon: 'diagram-project', group: '学习知识', order: 5 },
  { key: 'vocabulary', name: '背单词', icon: 'chalkboard-user', group: '学习知识', order: 40 },
  // external:true → 不进公告跳转下拉；图标 i-collocations 已在 sprite
  { key: 'collocations', name: '固定搭配', icon: 'collocations', group: '学习知识', order: 45, external: true },
  { key: 'clang-choice', name: '选择题', icon: 'list-check', group: 'C 语言刷题', order: 1, external: true },
  { key: 'clang-fill', name: '填空题', icon: 'pen-to-square', group: 'C 语言刷题', order: 2, external: true },
  { key: 'ctrain', name: 'C编程训练', icon: 'laptop-code', group: 'C 语言刷题', order: 3 },
  { key: 'tasks', name: '任务清单', icon: 'list-check', group: '日常工具', order: 1 },
  { key: 'dashboard', name: '学习记录', icon: 'chart-column', group: '日常工具', order: 2 },
  { key: 'ai_qa', name: 'AI答疑', icon: 'robot', group: '日常工具', order: 3 },
  { key: 'ranking', name: '排行榜', icon: 'ranking-star', group: '成就与系统', order: 1 },
  { key: 'badges', name: '我的成就', icon: 'medal', group: '成就与系统', order: 2 },
  { key: 'settings', name: '设置', icon: 'gear', group: '成就与系统', order: 3 },
];

// 功能 key → 用户端 SPA 路径（绝大多数是 /{key}，个别历史路径不一致）
const ROUTE_OVERRIDES = { ai_qa: '/aiqa' };
export const featureRoute = (key) => ROUTE_OVERRIDES[key] || '/' + key;

// 公告按钮可选的跳转目标：站内功能页 + 几个固定页
const EXTRA_ROUTES = [
  { label: '反馈信箱', to: '/mailbox', group: '其他' },
  { label: '登录页', to: '/login', group: '其他' },
];

const GROUP_ORDER = ['C 语言刷题', '学习知识', '日常工具', '成就与系统', '其他'];
const GROUP_LABEL = { 'C 语言刷题': 'C 语言刷题', 学习知识: '学习知识', 日常工具: '日常工具', 成就与系统: '成就与系统', 其他: '其他' };

/** 公告按钮下拉用：按分组归好的站内路径 */
export const ROUTE_GROUPS = (() => {
  const all = [
    // 静态试卷是外链，不是 SPA 路由，不进公告跳转下拉
    ...ALL_FEATURES.filter((f) => !f.external).map((f) => ({ label: f.name, to: featureRoute(f.key), group: f.group })),
    ...EXTRA_ROUTES,
  ];
  return GROUP_ORDER.map((g) => ({
    label: GROUP_LABEL[g],
    items: all.filter((r) => r.group === g),
  })).filter((g) => g.items.length);
})();

/** 公告更新点的图标选择器：功能图标 + 常用通用图标 */
export const PICKER_ICONS = (() => {
  const extra = [
    ['check', '对勾'], ['circle-check', '完成'], ['star', '星标'],
    ['bolt', '加速'], ['sliders', '可调设置'], ['infinity', '不限量'],
    ['rotate-right', '可重来'], ['magnifying-glass', '可搜索'], ['bell', '提醒'],
    ['bullhorn', '公告'], ['lightbulb', '小技巧'], ['wrench', '修复'],
    ['shield-halved', '稳定'], ['rocket', '新上线'], ['gauge-high', '更快'],
    ['database', '数据'], ['code', '代码'], ['palette', '界面'],
    ['clock', '省时间'], ['gift', '福利'], ['thumbs-up', '好评'],
  ];
  const fromFeatures = ALL_FEATURES.map((f) => [f.icon, f.name]);
  const seen = new Set();
  return [...fromFeatures, ...extra]
    .filter(([icon]) => {
      if (seen.has(icon)) return false;
      seen.add(icon);
      return true;
    })
    .map(([icon, label]) => ({ icon, label }));
})();
