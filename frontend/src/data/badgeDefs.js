/**
 * 徽章系统定义（迁移自旧版 public/js/data/chapters.js）
 *
 * 数据来源：
 *  - 章节结构：/api/chapters（返回 [{id,title,sections:[{id,title}]}]，小节 id 形如 folder/file.md）
 *  - 用户状态：/api/user-data（C 站会迁移旧版 user_data.json，含 completedSections / completedDates /
 *    notes / bookmarks / streak / level / quizStats / totalStudyTime / totalDays / studiedEarly /
 *    studiedAtNight / dailyGoalCompleteDays / darkMode / fontSize / focusMode / themeColor / autoMark
 *    / studyReminder / badges 等字段）
 *
 * 每条徽章用一个纯函数 condition(ctx) 判定，ctx 由页面构造：
 *   { userData, chapters, doneSet, totalSections, completedCount }
 *
 * icon 为 Font Awesome 类名（与全站图标体系统一）。
 * 命名规则：普通级直白、稀有级带匠气、传说级用程序员才懂的梗。
 */

// 稀有度展示文案与颜色
export const RARITY_LABELS = {
  common: '普通', uncommon: '优秀', rare: '稀有', epic: '史诗', legendary: '传说',
};
export const RARITY_COLORS = {
  common: '#94a3b8', uncommon: '#10b981', rare: '#3b82f6', epic: '#8b5cf6', legendary: '#fbbf24',
};
export const RARITY_ORDER = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4 };

export const BADGE_CATEGORY_LABELS = {
  progress: '进度', chapter: '章节', streak: '打卡', level: '等级',
  quiz: '测验', collection: '收藏', activity: '活跃', explore: '探索',
  task: '任务', vocab: '词汇',
};

/**
 * 分类 → 展示分组（2026-10-02：筛选从 11 类合并为 5 组）
 *
 * 徽章定义里的 `category` 一律不动 —— 判定条件 / 稀有度 / 阈值两端必须一致，
 * 动 category 等于动定义。这里只在**展示层**把细分类归到粗分组：
 * 筛选条用 5 个粗分组，详情弹窗继续显示细分类（粗筛 + 精读，两不误）。
 *
 * ⚠️ 与小程序 miniprogram/utils/badgeDefs.js 的 CATEGORY_GROUPS 必须保持一致。
 *
 * 归并理由：进度/章节/等级 都是"学到哪了"（且「语法老手=完成全部小节」与
 * 「大圆满=完成所有章节」几乎重复）；打卡/活跃 都是"坚持"；测验/错题 都是"做题"；
 * 收藏/词汇/任务 都是"攒下的东西"；探索是"用过哪些功能"，语义独立。
 */
export const BADGE_CATEGORY_GROUPS = {
  progress: 'study', chapter: 'study', level: 'study',
  streak: 'keep', activity: 'keep',
  quiz: 'quizset',
  collection: 'collect', vocab: 'collect', task: 'collect',
  explore: 'feature',
};

/** 分组展示名（other 是兜底：新增细分类忘了登记时，别让它从筛选条里消失） */
export const BADGE_GROUP_LABELS = {
  all: '全部', study: '学习', keep: '坚持',
  quizset: '做题', collect: '积累', feature: '功能',
  other: '其他',
};

// 页面顶部分类筛选（「全部」+ 5 个粗分组）
export const CATEGORY_FILTERS = [
  { key: 'all', label: '全部', icon: 'border-all' },
  { key: 'study', label: '学习', icon: 'book-open' },
  { key: 'keep', label: '坚持', icon: 'fire' },
  { key: 'quizset', label: '做题', icon: 'flask' },
  { key: 'collect', label: '积累', icon: 'bookmark' },
  { key: 'feature', label: '功能', icon: 'compass' },
];

// 进度里程碑（按站点），达标小节约数不同；语法站总小节较少，阈值缩水
const PROGRESS_BADGES = {
  grammar: [
    { id: 'first_step', name: '扬帆起航', desc: '完成第一个小节', icon: 'book-atlas', rarity: 'common', target: 1 },
    { id: 'five_done', name: '初窥门径', desc: '完成5个小节', icon: 'seedling', rarity: 'common', target: 5 },
    { id: 'ten_done', name: '学海无涯', desc: '完成10个小节', icon: 'book-open', rarity: 'uncommon', target: 10 },
    { id: 'twenty_done', name: '渐入佳境', desc: '完成15个小节', icon: 'tree', rarity: 'uncommon', target: 15 },
    { id: 'thirty_done', name: '小有所成', desc: '完成20个小节', icon: 'graduation-cap', rarity: 'rare', target: 20 },
    { id: 'forty_done', name: '半壁江山', desc: '完成25个小节', icon: 'building-columns', rarity: 'rare', target: 25 },
    { id: 'fifty_done', name: '语法老手', desc: '完成全部小节', icon: 'trophy', rarity: 'epic', target: 25 },
  ],
};

// 通用徽章
const COMMON_BADGES = [
  // ---- 百分比进度（按当前站点自动适配） ----
  { id: 'all_rounder', name: '登堂入室', desc: '完成80%的学习内容', icon: 'door-open', category: 'progress', rarity: 'epic', condition: (ctx) => ctx.completedCount >= Math.ceil(ctx.totalSections * 0.8) },
  { id: 'all_done', name: '大圆满', desc: '完成所有章节', icon: 'star', category: 'progress', rarity: 'legendary', condition: (ctx) => ctx.totalSections > 0 && ctx.completedCount >= ctx.totalSections },
  { id: 'first_half', name: '行至半程', desc: '完成50%的学习内容', icon: 'flag-checkered', category: 'progress', rarity: 'rare', condition: (ctx) => ctx.completedCount >= Math.ceil(ctx.totalSections * 0.5) },

  // ---- 连续打卡 ----
  { id: 'streak_3', name: '星星之火', desc: '连续打卡3天', icon: 'fire', category: 'streak', rarity: 'common', condition: (ctx) => (ctx.userData.streak || 0) >= 3 },
  { id: 'streak_7', name: '七日之约', desc: '连续打卡7天', icon: 'calendar-days', category: 'streak', rarity: 'uncommon', condition: (ctx) => (ctx.userData.streak || 0) >= 7 },
  { id: 'streak_14', name: '半月之誓', desc: '连续打卡14天', icon: 'moon', category: 'streak', rarity: 'rare', condition: (ctx) => (ctx.userData.streak || 0) >= 14 },
  { id: 'streak_30', name: '月度之星', desc: '连续打卡30天', icon: 'star', category: 'streak', rarity: 'epic', condition: (ctx) => (ctx.userData.streak || 0) >= 30 },
  { id: 'streak_50', name: '五十天长跑', desc: '连续打卡50天', icon: 'meteor', category: 'streak', rarity: 'epic', condition: (ctx) => (ctx.userData.streak || 0) >= 50 },
  { id: 'streak_100', name: '百日筑基', desc: '连续打卡100天', icon: 'gem', category: 'streak', rarity: 'legendary', condition: (ctx) => (ctx.userData.streak || 0) >= 100 },

  // ---- 等级成就 ----
  // 2026-11-24 十级制：阈值按旧 5 级并 1 级映射为 2/4/6/8/10。
  // ⚠️ id 保持 level_5/10/15/20/30 不变 —— id 是已解锁记录的 key，改 id 会清空用户进度。
  { id: 'level_5', name: '初露锋芒', desc: '达到LV2', icon: 'bolt', category: 'level', rarity: 'common', condition: (ctx) => (ctx.userData.level || 0) >= 2 },
  { id: 'level_10', name: '从入门到 re 入门', desc: '达到LV4', icon: 'rotate-right', category: 'level', rarity: 'rare', condition: (ctx) => (ctx.userData.level || 0) >= 4 },
  { id: 'level_15', name: '进阶行者', desc: '达到LV6', icon: 'rocket', category: 'level', rarity: 'epic', condition: (ctx) => (ctx.userData.level || 0) >= 6 },
  { id: 'level_20', name: '学识渊博', desc: '达到LV8', icon: 'scroll', category: 'level', rarity: 'epic', condition: (ctx) => (ctx.userData.level || 0) >= 8 },
  { id: 'level_30', name: '代码宗师', desc: '达到LV10', icon: 'wand-magic-sparkles', category: 'level', rarity: 'legendary', condition: (ctx) => (ctx.userData.level || 0) >= 10 },

  // ---- 测验战绩 ----
  { id: 'quiz_beginner', name: '挑战者', desc: '完成第一场测验', icon: 'flask', category: 'quiz', rarity: 'common', condition: (ctx) => !!ctx.qStats && ctx.qStats.attempts >= 1 },
  { id: 'quiz_veteran', name: '身经百战', desc: '完成20场测验', icon: 'khanda', category: 'quiz', rarity: 'rare', condition: (ctx) => !!ctx.qStats && ctx.qStats.attempts >= 20 },
  { id: 'quiz_specialist', name: 'S级传说', desc: '获得S等级排名', icon: 'gem', category: 'quiz', rarity: 'epic', condition: (ctx) => !!ctx.qStats && ctx.qStats.bestRank === 'S' },
  { id: 'combo_king', name: '十连斩', desc: '答题连击10题', icon: 'fire-flame-curved', category: 'quiz', rarity: 'epic', condition: (ctx) => !!ctx.qStats && ctx.qStats.bestStreak >= 10 },
  { id: 'quiz_scholar', name: '满分学霸', desc: '在一次测验中获得S级评价', icon: 'graduation-cap', category: 'quiz', rarity: 'uncommon', condition: (ctx) => !!ctx.qStats && ctx.qStats.sCount >= 1 },
  { id: 'quiz_whiz', name: '三十连斩', desc: '单场测验连击30题', icon: 'bolt-lightning', category: 'quiz', rarity: 'legendary', condition: (ctx) => !!ctx.qStats && ctx.qStats.bestStreak >= 30 },
  { id: 'quiz_ab', name: '稳如磐石', desc: '10次测验获得A级及以上评价', icon: 'shield-halved', category: 'quiz', rarity: 'epic', condition: (ctx) => !!ctx.qStats && ctx.qStats.aCount >= 10 },

  // ---- 收藏笔记 ----
  { id: 'bookmark_collector', name: '收藏家', desc: '添加5个书签', icon: 'bookmark', category: 'collection', rarity: 'uncommon', condition: (ctx) => (ctx.userData.bookmarks || []).length >= 5 },
  { id: 'bookmark_master', name: '典籍馆藏', desc: '添加20个书签', icon: 'book', category: 'collection', rarity: 'rare', condition: (ctx) => (ctx.userData.bookmarks || []).length >= 20 },
  { id: 'note_taker', name: '笔记达人', desc: '为10个小节添加笔记', icon: 'pen-nib', category: 'collection', rarity: 'uncommon', condition: (ctx) => ctx.notesCount >= 10 },
  { id: 'note_master', name: '笔记等身', desc: '为30个小节添加笔记', icon: 'book-bookmark', category: 'collection', rarity: 'epic', condition: (ctx) => ctx.notesCount >= 30 },

  // ---- 活动时段 ----
  { id: 'marathon', name: '学贵有恒', desc: '累计学习10小时', icon: 'book-open-reader', category: 'activity', rarity: 'rare', condition: (ctx) => (ctx.userData.totalStudyTime || 0) >= 600 },
  { id: 'centurion', name: '日不落学者', desc: '累计学习24小时', icon: 'hourglass-half', category: 'activity', rarity: 'epic', condition: (ctx) => (ctx.userData.totalStudyTime || 0) >= 1440 },
  { id: 'early_bird', name: '早起的鸟儿', desc: '在早上5-7点学习', icon: 'sun', category: 'activity', rarity: 'uncommon', condition: (ctx) => !!ctx.userData.studiedEarly },
  { id: 'night_owl', name: '夜猫子', desc: '在22点后学习', icon: 'crow', category: 'activity', rarity: 'uncommon', condition: (ctx) => !!ctx.userData.studiedAtNight },
  { id: 'full_moon', name: '终身学习 while(1)', desc: '累计学习30天', icon: 'infinity', category: 'activity', rarity: 'epic', condition: (ctx) => (ctx.userData.totalDays || 0) >= 30 },
  { id: 'first_week', name: '七日之始', desc: '累计学习7天', icon: 'calendar-check', category: 'activity', rarity: 'uncommon', condition: (ctx) => (ctx.userData.totalDays || 0) >= 7 },
  { id: 'daily_champion', name: '目标达成者', desc: '完成每日学习目标7天', icon: 'bullseye', category: 'activity', rarity: 'rare', condition: (ctx) => (ctx.userData.dailyGoalCompleteDays || 0) >= 7 },

  // ---- 探索与功能 ----
  { id: 'dark_knight', name: '暗夜骑士', desc: '开启深色模式', icon: 'moon', category: 'explore', rarity: 'uncommon', condition: (ctx) => ctx.userData.darkMode === true },
  { id: 'focus_seeker', name: '专注探索', desc: '开启聚焦模式', icon: 'magnifying-glass', category: 'explore', rarity: 'common', condition: (ctx) => ctx.userData.focusMode === true },
  { id: 'style_curator', name: '审美达人', desc: '更换过主题色', icon: 'palette', category: 'explore', rarity: 'uncommon', condition: (ctx) => !!ctx.userData.themeColor && ctx.userData.themeColor !== (ctx.accent || '#3b82f6') },
  { id: 'reader', name: '阅读专家', desc: '调整过字体大小', icon: 'font', category: 'explore', rarity: 'common', condition: (ctx) => (ctx.userData.fontSize || 16) !== 16 },
  { id: 'automation_master', name: '效率专家', desc: '开启自动标记完成', icon: 'robot', category: 'explore', rarity: 'uncommon', condition: (ctx) => ctx.userData.autoMark === true },
  { id: 'planner', name: '规划大师', desc: '开启学习提醒', icon: 'bell', category: 'explore', rarity: 'uncommon', condition: (ctx) => ctx.userData.studyReminder === true },

  // ---- 任务清单（两站通用，数据在 localStorage c_task_list_<site>） ----
  { id: 'task_first', name: '说到做到', desc: '完成第1个任务', icon: 'list-check', category: 'task', rarity: 'common', condition: (ctx) => (ctx.taskDone || 0) >= 1 },
  { id: 'task_10', name: '执行力', desc: '累计完成10个任务', icon: 'bullseye', category: 'task', rarity: 'uncommon', condition: (ctx) => (ctx.taskDone || 0) >= 10 },
  { id: 'task_30', name: '高效行动派', desc: '累计完成30个任务', icon: 'rocket', category: 'task', rarity: 'epic', condition: (ctx) => (ctx.taskDone || 0) >= 30 },

  // ---- 词汇（仅语法站点生效，数据在 localStorage vocab7_<list>_*） ----
  { id: 'vocab_20', name: '初具词量', desc: '掌握20个单词', icon: 'font', category: 'vocab', rarity: 'uncommon', onlyGrammar: true, condition: (ctx) => (ctx.vocabMastered || 0) >= 20 },
  { id: 'vocab_50', name: '词海拾贝', desc: '掌握50个单词', icon: 'book-open-reader', category: 'vocab', rarity: 'rare', onlyGrammar: true, condition: (ctx) => (ctx.vocabMastered || 0) >= 50 },
  { id: 'vocab_100', name: '词汇大师', desc: '掌握100个单词', icon: 'crown', category: 'vocab', rarity: 'epic', onlyGrammar: true, condition: (ctx) => (ctx.vocabMastered || 0) >= 100 },
];

// 语法站章节徽章
const GRAMMAR_CHAPTER_BADGES = [
  { id: 'g_lexicon', name: '词类巧匠', desc: '通关第1章 词性与词类', icon: 'spell-check', category: 'chapter', rarity: 'common', chapterIndex: 0 },
  { id: 'g_tense', name: '时态掌控', desc: '通关第2章 时态与语态', icon: 'clock', category: 'chapter', rarity: 'common', chapterIndex: 1 },
  { id: 'g_syntax', name: '句法建构', desc: '通关第3章 句法结构', icon: 'sitemap', category: 'chapter', rarity: 'uncommon', chapterIndex: 2 },
  { id: 'g_clause', name: '从句纵横', desc: '通关第4章 从句', icon: 'link', category: 'chapter', rarity: 'uncommon', chapterIndex: 3 },
  { id: 'g_nonfinite', name: '非谓语行家', desc: '通关第5章 非谓语动词', icon: 'pen-fancy', category: 'chapter', rarity: 'rare', chapterIndex: 4 },
];

// 站点专属命名覆盖：按站点改写通用徽章的显示名/图标（当前用于英语站）
const GRAMMAR_OVERRIDES = {
  first_step: { name: '扬帆起航', icon: 'book-atlas' },
  level_10:   { name: '融会贯通', icon: 'arrows-rotate' },
  level_30:   { name: '语言大师', icon: 'award' },
  marathon:   { name: '学贵有恒', icon: 'book-open-reader' },
  full_moon:  { name: '学无止境', icon: 'infinity' },
};

/**
 * 构建当前站点生效的徽章列表
 * @param {string} siteKey 站点 key（当前仅有 'grammar'）
 */
export function buildBadgeDefs(siteKey) {
  const key = siteKey || 'grammar';
  const milestones = (PROGRESS_BADGES[key] || PROGRESS_BADGES.grammar).map((m) => ({
    id: m.id, name: m.name, desc: m.desc, icon: m.icon,
    category: 'progress', rarity: m.rarity, target: m.target,
    condition: (ctx) => ctx.completedCount >= m.target,
  }));
  const chapters = GRAMMAR_CHAPTER_BADGES;
  const chapterDefs = chapters.map((c) => ({
    id: c.id, name: c.name, desc: c.desc, icon: c.icon,
    category: 'chapter', rarity: c.rarity, chapterIndex: c.chapterIndex,
    condition: (ctx) => {
      const ch = ctx.chapters[c.chapterIndex];
      return !!ch && !!ctx.doneSet && ch.sections.length > 0 && ch.sections.every((s) => ctx.doneSet.has(s.id));
    },
  }));
  const common = COMMON_BADGES
    .filter((b) => !b.onlyGrammar || key === 'grammar')
    .map((b) => ({ ...b }));
  const merged = milestones.concat(common, chapterDefs);
  if (key === 'grammar') {
    return merged.map((d) => (GRAMMAR_OVERRIDES[d.id] ? { ...d, ...GRAMMAR_OVERRIDES[d.id] } : d));
  }
  return merged;
}

/**
 * 计算可量化徽章的解锁进度 {current, target}，不可量化返回 null
 */
export function getBadgeProgress(def, ctx) {
  const sectionsDone = ctx.completedCount || 0;
  // 进度里程碑徽章：直接用内置阈值
  if (typeof def.target === 'number' && def.category === 'progress') {
    return { current: sectionsDone, target: def.target };
  }
  // 章节徽章：章节内已完成小节 / 总小节
  if (def.chapterIndex !== undefined) {
    const ch = ctx.chapters[def.chapterIndex];
    if (!ch || !ch.sections.length) return null;
    const done = ch.sections.filter((s) => ctx.doneSet && ctx.doneSet.has(s.id)).length;
    return { current: done, target: ch.sections.length };
  }
  const s = ctx.userData || {};
  const q = ctx.qStats;
  const total = ctx.totalSections || 0;
  switch (def.id) {
    case 'all_rounder': return { current: sectionsDone, target: Math.ceil(total * 0.8) };
    case 'first_half': return { current: sectionsDone, target: Math.ceil(total * 0.5) };
    case 'streak_3': case 'streak_7': case 'streak_14': case 'streak_30': case 'streak_50': case 'streak_100':
      return { current: s.streak || 0, target: parseInt(def.id.split('_')[1], 10) };
    case 'level_5': case 'level_10': case 'level_15': case 'level_20': case 'level_30':
      // 十级制阈值映射（id 是历史 key，不能从 id 里解析目标值了）
      return { current: s.level || 0, target: { level_5: 2, level_10: 4, level_15: 6, level_20: 8, level_30: 10 }[def.id] };
    case 'quiz_beginner': return { current: (q && q.attempts) || 0, target: 1 };
    case 'quiz_veteran': return { current: (q && q.attempts) || 0, target: 20 };
    case 'combo_king': return { current: (q && q.bestStreak) || 0, target: 10 };
    case 'quiz_whiz': return { current: (q && q.bestStreak) || 0, target: 30 };
    case 'quiz_ab': return { current: (q && q.aCount) || 0, target: 10 };
    case 'bookmark_collector': return { current: (s.bookmarks || []).length, target: 5 };
    case 'bookmark_master': return { current: (s.bookmarks || []).length, target: 20 };
    case 'note_taker': return { current: ctx.notesCount || 0, target: 10 };
    case 'note_master': return { current: ctx.notesCount || 0, target: 30 };
    case 'marathon': return { current: s.totalStudyTime || 0, target: 600 };
    case 'centurion': return { current: s.totalStudyTime || 0, target: 1440 };
    case 'full_moon': return { current: s.totalDays || 0, target: 30 };
    case 'first_week': return { current: s.totalDays || 0, target: 7 };
    case 'daily_champion': return { current: s.dailyGoalCompleteDays || 0, target: 7 };
    // 任务清单
    case 'task_first': return { current: ctx.taskDone || 0, target: 1 };
    case 'task_10': return { current: ctx.taskDone || 0, target: 10 };
    case 'task_30': return { current: ctx.taskDone || 0, target: 30 };
    // 词汇
    case 'vocab_20': return { current: ctx.vocabMastered || 0, target: 20 };
    case 'vocab_50': return { current: ctx.vocabMastered || 0, target: 50 };
    case 'vocab_100': return { current: ctx.vocabMastered || 0, target: 100 };
    default: return null;
  }
}
