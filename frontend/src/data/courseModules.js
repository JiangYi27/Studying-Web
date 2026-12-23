/**
 * 课程模块注册表（单一事实源）
 *
 * 「课程学习」是**一个侧边栏入口**，下面挂着多个互相独立的模块（语法 / 翻译）。
 * 每个模块 = 一条 SPA 路由 + 同一份 CourseView 组件，靠路由 `meta.courseModule` 区分；
 * 用户在课程页「目录」旁的**当前课程按钮**里点开选择层（带封面的卡片）来切换 ——
 * 既不为每个模块占一行侧边栏，也不再平铺成一排按钮（课程一多就挤不下）。
 *
 * 字段：
 *  - module    模块名（要过滤章节用）
 *  - label     显示名（按钮 / 选择层卡片标题）
 *  - path      该模块的 SPA 路由（保持稳定，旧收藏/外链/刷新都靠它）
 *  - routeName 路由名（AppShell 的 FULL_WIDTH_ROUTES 等按名字判页面时用）
 *  - site      所属站点 key（2026-10-17 加）。**必填**：模块列表要按当前站点过滤，
 *              否则语法站的课程切换器里会冒出「C语言」、点进去筛出 0 章。
 *  - desc      选择层卡片上的一句话说明
 *  - cover     卡片封面参数（**数据驱动**，样式在 course.css 的 .cp-cover）：
 *              不引外部图片 → 跟 dist 上线，加模块不用改部署清单；
 *              换配色/换字只改这里，不用重画图。
 *
 * ⚠️ module 的值必须与 knowledge 下各章 _meta.md 的 `module:` 字段一致，
 *    也等于 models/contentModel.js 的 DEFAULT_MODULE（仅当该站章节**没写** module 时兜底），
 *    对不上会筛出 0 章。
 * ⚠️ 新增模块：这里加一条（带 site）+ router.js 自动生成路由即可，侧边栏不用动。
 */
import { readPref, writePref } from '@/lib/userPrefs';

export const COURSE_MODULES = [
  {
    module: '语法',
    label: '语法',
    site: 'grammar',
    path: '/course',
    routeName: 'course',
    desc: '词法 · 句法 · 时态，按章循序渐进',
    cover: {
      tone: '#2b3a72',   // 封面主色
      deep: '#161f42',   // 封面渐深（底）
      icon: 'book-open', // 目录按钮上的小图标
      script: 'ENGLISH', // 封面顶部西文小字
      main: '语法',       // 封面大字
      latin: 'GRAMMAR',  // 分隔线下的西文
      glyph: 'G',        // 背景水印字母
    },
  },
  {
    module: '翻译',
    label: '翻译',
    site: 'grammar',
    path: '/translation',
    routeName: 'translation',
    desc: '四六级汉译英，从抓主干到成篇',
    cover: {
      tone: '#7c3a2c',
      deep: '#451c14',
      icon: 'language',
      script: 'CET 四六级',
      main: '翻译',
      latin: 'TRANSLATION',
      glyph: 'T',
    },
  },
  {
    // C 语言站点（2026-10-17 新建）：章节目录在 knowledge/clang，
    // 每章 _meta.md 必须写 `module: C语言`，否则会归到 DEFAULT_MODULE('语法')。
    module: 'C语言',
    label: 'C语言',
    site: 'clang',
    path: '/c',
    routeName: 'c-course',
    desc: '从第一个程序到指针与文件，按章过一遍',
    cover: {
      tone: '#1e40af',
      deep: '#0f2350',
      icon: 'code',
      script: 'C LANGUAGE',
      main: 'C语言',
      latin: 'ANSI C',
      glyph: 'C',
    },
  },
];

/**
 * 某个站点下的课程模块（按表内顺序）。
 *
 * ⚠️ 站点 key 缺失（接口还没回来 / 旧会话）时返回**全量** ——
 *    宁可多显示一个模块，也不能让课程页白屏（模块名对不上会筛出 0 章）。
 */
export function modulesForSite(siteKey) {
  if (!siteKey) return COURSE_MODULES;
  const mine = COURSE_MODULES.filter((m) => m.site === siteKey);
  return mine.length ? mine : COURSE_MODULES;
}

/** 路由名列表（AppShell 判「有独立侧边栏的全宽页」用） */
export const COURSE_ROUTE_NAMES = COURSE_MODULES.map((m) => m.routeName);

/** 兜底模块：模块名对不上时落回第一个（语法） */
export const DEFAULT_COURSE_PATH = COURSE_MODULES[0].path;

/** 模块名 → 注册表条目（按钮 / 选择层要用它的 label 与 cover） */
export function moduleInfo(module) {
  return COURSE_MODULES.find((m) => m.module === module) || COURSE_MODULES[0];
}

/** 模块名 → 路由路径 */
export function pathForModule(module) {
  return moduleInfo(module).path;
}

/**
 * 「上次在读的模块」——让侧边栏的单一「课程学习」入口**回到用户上次那一档**。
 *
 * 背景（2026-10-07 用户报的 bug）：切换模块走 router.replace（同页换标签，不压历史），
 * 所以「返回」会正常退出课程页；但用户离开课程页后再点侧边栏「课程学习」，
 * 入口写死指向 /course（= 语法），他会觉得"切到翻译没被保存"。
 * 这里把选择记在 localStorage，入口读它 —— 与模块↔路由的单一事实源放在一起。
 */
/**
 * 上次在读的模块名。
 * 2026-10-08 起走 `userPrefs` 双写（本地即时 + 云端同步）—— 换设备后能接着上次的模块，
 * 不再只留在本机 localStorage 里。云端字段 `lastCourseModule`。
 */

/** 记住当前模块（CourseView 挂载/切换时调用）。模块名非法则不写。 */
export function rememberModule(module) {
  if (COURSE_MODULES.some((m) => m.module === module)) {
    writePref('lastCourseModule', module);
  }
}

/**
 * 上次在读的**模块名**；没记录或记录已失效则回默认（该站点第一个模块）。
 *
 * @param {string} [siteKey] 当前站点。**调用方应传**（侧边栏 / 课程入口），
 *   否则会读到别的站点的模块名 → 入口指向不属于当前站点的路由。
 *   不传时退回全量池（兼容 verify-user-prefs.mjs 这类无站点的单测）。
 */
export function lastModule(siteKey) {
  const saved = readPref('lastCourseModule', null);
  const pool = modulesForSite(siteKey);
  const hit = pool.find((m) => m.module === saved);
  return hit ? hit.module : pool[0].module;
}

/** 上次在读模块的路由；没记录或记录已失效则回默认 */
export function lastCoursePath(siteKey) {
  return pathForModule(lastModule(siteKey));
}

/**
 * 小节 id（"章目录/文件名.md"）→ 带定位的完整路由。
 *
 * 章节对象里带 `module` 字段（见 models/contentModel.js 的 buildStructure），
 * 据此决定该落在哪个模块的路由 —— 否则「学习记录」的收藏、「首页」的继续学习
 * 点到翻译小节时会被送进 /course，而那一节在语法模块里查不到，
 * CourseView 只会**静默**打开第一节，看起来像"点错了"。
 *
 * @param {string} sectionId
 * @param {Array<{module?:string, sections?:Array<{id:string}>}>} chapters 不传 module 参数取到的**全量**章节
 */
export function pathForSection(sectionId, chapters) {
  const owner = (chapters || []).find((c) =>
    (c.sections || []).some((s) => s.id === sectionId)
  );
  const path = owner ? pathForModule(owner.module) : DEFAULT_COURSE_PATH;
  return `${path}?sec=${encodeURIComponent(sectionId)}`;
}
