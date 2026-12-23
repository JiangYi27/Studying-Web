/**
 * 背单词页的常量表与纯函数（从 VocabularyView.vue 抽出，2026-12-23）。
 *
 * 这里的一切都**不依赖 Vue**（无 ref / computed / this），可以直接被单元测试或
 * 其它模块引用。改词库体系 / 学习量默认值 / 巩固文案只改这个文件。
 *
 * ⚠️ wordCache 是**模块级单例**，整页共用一份缓存 —— 别在别处再 new 一个。
 */

// ───────────────────────── 词库元数据 ─────────────────────────
// 词库元数据来自 /wordbooks/index.json（22 本 / 7 个学段）。
// 以前是 4 本写死在这里；现在动态加载，换书 / 加书只改数据文件，前端不用动。
export const VOCAB_INDEX_URL = '/wordbooks/index.json';
export const VOCAB_BOOK_URL = (id) => '/wordbooks/books/' + id + '.json';
export const GROUP_ORDER = ['初中', '高中', '高考', '四级', '六级', '考研', '专升本'];
export const GROUP_ICON = {
  初中: 'seedling',
  高中: 'school',
  高考: 'graduation-cap',
  四级: 'award',
  六级: 'medal',
  考研: 'fire',
  专升本: 'book-marked',
};

// 老用户的 currentList 是旧 4 本之一的 key（cet4/cet6/zsb/gaokao），新体系里已不存在 ——
// 用它认出「你原来在背哪本」，把人领到对应学段，免得以为进度丢了
export const LEGACY_BOOKS = {
  cet4: { name: '英语四级', group: '四级' },
  cet6: { name: '英语六级', group: '六级' },
  zsb: { name: '专升本', group: '专升本' },
  gaokao: { name: '高考词汇', group: '高考' },
};

// ───────────────────────── 词库数据缓存 ─────────────────────────
// 词库数据内存缓存：单本最大 8MB，切来切去不该反复下载+解析；
// 但 22 本全留会吃几百 MB —— 只保留最近用过的 3 本（Map 保持插入顺序，队首最旧）
export const WORD_CACHE_MAX = 3;
export const wordCache = new Map();

// ───────────────────────── 记忆档位 / 复习间隔 ─────────────────────────
export const MASTERY_LEVEL = 4;
export const FAMILIAR_LEVEL = 3;
// 复习间隔按「新档位」取，等级上限 MASTERY_LEVEL=4，所以只会用到 0~4 档。
// 原来第 6 个 30 是取不到的死档（level 5 永远不存在）。
export const SRS_INTERVALS = [1, 1, 3, 7, 14];
export const WRONG_DROP = 2;          // 答错降 2 档，不再清零
export const UNLIMITED = 0;           // newPerDay = 0 表示「不限量」
// 本轮内同一个词最多被「重排」几次（答模糊 / 不认识都算）→ 同一词本轮最多出现 MAX_REQUEUE+1 回。
// 原来是 1 次：第二次还不记得就被踢出本轮，得点「再来一轮」才捞得回来 ——
// 用户的感觉是「明明没记住，怎么就不问了」。现在给 2 次机会（2026-10-05）。
export const MAX_REQUEUE = 2;

// ───────────────────────── 学习量设置 ─────────────────────────
// 学习量默认值：用户可在「设置」里改，改完存本地
export const DEFAULT_SETTINGS = {
  batchSize: 20,    // 每轮新词数：一次坐下来背多少个
  newPerDay: 20,    // 每日新词上限，0 = 不限量
  reviewBatch: 40,  // 每轮复习词数上限
  checkinMin: 5,    // 打卡最低答题数
  autoSpeak: true,
};

export const SETTING_RANGE = {
  batchSize: { lo: 5, hi: 200 },
  newPerDay: { lo: 5, hi: 1000 },
  reviewBatch: { lo: 5, hi: 300 },
  checkinMin: { lo: 1, hi: 100 },
};

// 步进器步长随数值增大：固定步长 5 时把「每轮新词数」调到 200 要点 39 次
export function stepFor(key, value) {
  if (key === 'checkinMin') return 1;
  return value < 50 ? 5 : value < 100 ? 10 : 25;
}

// 改这些设置会影响队列规模，改完立刻按新规模重排队列
export const QUEUE_SETTINGS = { batchSize: 1, newPerDay: 1, reviewBatch: 1 };
export const VISIBLE_STEP = 200;      // 词库列表每次增量渲染的行数

// ───────────────────────── 巩固 / 自由练习 ─────────────────────────
// 巩固 / 自由练习的题源
export const CRAM_LABELS = {
  all: '整本重过一遍',
  unmastered: '只背没掌握的',
  today: '复习今天学过的',
  fav: '只背收藏的',
  wrong: '只背答错过的',
};

// 一组词全部铺开完时的结论文案（各题源口径不同，不能统一说"整本"）
export const CRAM_DONE_LABELS = {
  all: '整本词库已完整过完一遍',
  unmastered: '没掌握的词已过完一遍',
  today: '今天学过的词已过完一遍',
  fav: '收藏的词已过完一遍',
  wrong: '答错过的词已过完一遍',
};

// ───────────────────────── 数值工具 ─────────────────────────
export function clampNum(v, lo, hi, dflt) {
  const n = Number(v);
  if (!isFinite(n)) return dflt;
  return Math.min(hi, Math.max(lo, Math.round(n)));
}

// ───────────────────────── 本地日期 ─────────────────────────
// 本地时区日期 key（toISOString 是 UTC，东八区凌晨会把数据记到"昨天"）
export function dateKey(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

export function today() { return dateKey(new Date()); }
