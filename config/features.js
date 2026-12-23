/**
 * 统一功能注册表（单一事实源）
 *
 * 前端侧边栏、后台「功能管理」、独立页路由守卫 全部引用这份表。
 * 新增功能只需在这里加一条 + 提供对应的独立页面入口，无需再改多个地方。
 *
 * 字段说明：
 *  - key      功能唯一标识（与 sites[key].id 一致，用于启停）
 *  - label    界面显示名
 *  - page     独立页面路径（Vite 多页产物，或历史独立页）
 *  - group    侧边栏分组（学习知识 / C 语言刷题 / 日常工具 / 成就与系统）
 *  - order    组内排序（从小到大）
 *  - icon     sprite 图标 key（i-<icon>）
 *  - required 是否强制启用（true 时后台不允许关闭，防止把用户锁在空壳里）
 *  - standalone 是否为独立页面入口（不走 SPA 内嵌），默认 true
 */
module.exports = [
  { key: 'home',       label: '主页',     page: '/home.html',           group: '学习知识', order: 1, icon: 'home',  required: true },
  { key: 'course',     label: '课程学习', page: '/course.html',          group: '学习知识', order: 2, icon: 'book-open', required: true },
  // 翻译课程：与「课程学习」同一个 CourseView 组件，靠路由 meta.courseModule 区分模块。
  // ⚠️ page 只用来算 SPA 路由（AppSidebar.pageToRoute 去 .html）→ /translation，
  //    所以**不需要**为它建 MPA 入口、也不进 vite 的 rollupOptions.input。
  //    standalone: false 表示走 SPA 内嵌（不跳独立页）。
  // ⚠️ 2026-10-06 起翻译并入课程学习，侧边栏**不再单开入口** → 没有任何站点的
  //    features 数组引用它，注册表里留着也无害。
  // ⚠️ 这一条**线上已有、本地曾被删过**（2026-10-17 用 diff-remote 发现）。
  //    删掉再推配置会把线上这行冲掉，所以保留。
  { key: 'translation', label: '翻译课程', page: '/translation.html',     group: '学习知识', order: 3, icon: 'language', standalone: false },
  // 2026-12-02：C 语言刷题三件套合并为「C 语言刷题」分组，排在侧栏最上方。
  // choice/fill 是 public/exam/clang/ 下的静态试卷（按 clang 授权放行，server.js 有静态守卫），
  // external:true 让侧栏用 <a href> 直链而非 router-link，避免生成不存在的 SPA 路由。
  { key: 'clang-choice', label: '选择题', page: '/exam/clang/choice.html', group: 'C 语言刷题', order: 1, icon: 'list-check', external: true },
  { key: 'clang-fill',   label: '填空题', page: '/exam/clang/fill.html',   group: 'C 语言刷题', order: 2, icon: 'pen-to-square', external: true },
  // C 编程训练：只挂在 clang 站点，CLANG_SITE_PATHS 含 /ctrain → 管理员或已授权 clang 用户可见
  { key: 'ctrain',     label: 'C编程训练', page: '/ctrain.html',       group: 'C 语言刷题', order: 3, icon: 'laptop-code' },
  { key: 'extension',  label: '拓展知识', page: '/extension.html',      group: '学习知识', order: 4, icon: 'layer-group' },
  // 2026-12-01：一分钟单词 —— 「词缀串联」短片式记忆（一族 5~8 个词，60 秒动画）。
  // 纯 SPA（frontend/src/pages/wordflash/），无静态 html、无静态守卫。
  // 只挂 grammar 站点；面向普通学习者（不在 ADMIN_ONLY_PATHS 里）。
  { key: 'wordflash',  label: '一分钟单词', page: '/wordflash.html',   group: '学习知识', order: 3, icon: 'clapperboard' },
  // 2026-12-14：思维导图从 SPA 迁移为独立静态页 public/mindmap.html（external 走 <a> 同标签 + hover 预取）
  { key: 'mindmap',    label: '思维导图', page: '/mindmap.html',          group: '学习知识', order: 5, icon: 'diagram-project', external: true },
  { key: 'tasks',      label: '任务清单', page: '/tasks.html',          group: '日常工具', order: 1, icon: 'clipboard-list', external: true },
  { key: 'dashboard',  label: '学习记录', page: '/dashboard.html',      group: '日常工具', order: 2, icon: 'chart-column' },
  { key: 'ai_qa',      label: 'AI答疑',   page: '/aiqa.html',             group: '日常工具', order: 3, icon: 'robot' },
  { key: 'vocabulary', label: '背单词',   page: '/vocabulary.html',     group: '学习知识', order: 40, icon: 'chalkboard-user' },
  // 2026-12-21：固定搭配 30 天突破（独立静态页 public/collocations.html，1200 条 / 30 天）。
  //   external:true → 侧栏 <a> 同标签跳转；数据在 public/collocations-data.js，
  //   进度存 localStorage（english-collocations.cn.v1），登录后同步到 /api/user-data 的 collocations 字段。
  { key: 'collocations', label: '固定搭配', page: '/collocations.html', group: '学习知识', order: 45, icon: 'collocations', external: true },
  { key: 'ranking',    label: '排行榜',   page: '/ranking.html',          group: '成就与系统', order: 1, icon: 'ranking-star' },
  { key: 'badges',     label: '我的成就', page: '/badges.html',             group: '成就与系统', order: 2, icon: 'medal' },
  { key: 'settings',   label: '设置',     page: '/settings.html',        group: '成就与系统', order: 3, icon: 'gear', required: true },
];

// 默认分组显示顺序（新增分组未列出时依此兜底；后台可在每站点用 featureGroupOrder 覆盖）
const DEFAULT_GROUP_ORDER = ['C 语言刷题', '学习知识', '日常工具', '成就与系统'];

// 辅助：key -> 定义 的映射，便于后端按站点 features（key 列表）展开元数据
const byKey = new Map(module.exports.map((f) => [f.key, f]));
function getFeatureMeta(key) {
  return byKey.get(key) || null;
}
// 根据站点启用的 key 列表，返回带有完整元数据的 features（含分组/排序/图标/页面）
// overrides：{ [key]: { order?, group? } }，用于后台可视化调整某站点的排序/分组（未提供项沿用默认）
function expandSiteFeatures(siteFeatureKeys, overrides) {
  return (Array.isArray(siteFeatureKeys) ? siteFeatureKeys : [])
    .map((k) => {
      const meta = getFeatureMeta(k);
      if (!meta) return null;
      const ov = (overrides && overrides[k]) || {};
      return {
        ...meta,
        order: ov.order != null && ov.order !== '' ? Number(ov.order) : meta.order,
        group: ov.group || meta.group,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.order - b.order);
}

module.exports.getFeatureMeta = getFeatureMeta;
module.exports.expandSiteFeatures = expandSiteFeatures;
module.exports.byKey = byKey;
module.exports.DEFAULT_GROUP_ORDER = DEFAULT_GROUP_ORDER;
