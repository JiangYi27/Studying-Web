/**
 * 词汇页的纯逻辑（2026-12-23 从 VocabularyView.vue 的 setup() 抽出）。
 *
 * 判据：入参 → 返回值，**不读任何响应式状态、不写 storage、不碰 DOM**。
 * 只有满足这条的函数才放这里；`highlightExample` / `barHeight` / `settingStep`
 * 这类要读 `currentWord` / `maxCount` / `settings` 的仍留在 setup() 里当薄壳。
 *
 * ⚠️ 改这里等于改线上判题与释义口径，改完跑：
 *      node tools/check-vue-expose.cjs --all
 */
import { MASTERY_LEVEL, FAMILIAR_LEVEL, SETTING_RANGE, dateKey, today } from './vocabConfig';

/* ── 设置范围 ───────────────────────────────────────────────────────── */

/** 某项设置的最小值（模板里加减按钮的 :disabled 靠它）。 */
export function settingMin(key) { return SETTING_RANGE[key].lo; }
/** 某项设置的最大值。 */
export function settingMax(key) { return SETTING_RANGE[key].hi; }

/* ── 词条解析 ───────────────────────────────────────────────────────── */

/**
 * 词书 JSON 的原始词条 → 页面用的词条对象。
 *
 * ⚠️ 与后端 routes/mpRouter.js 的 parseVocabWord 是**同一套字段口径**，改一处要同步另一处。
 * ⚠️ id 统一用小写单词本身 —— 换书后同一个词的进度 / 收藏才能共享。
 */
export function parseWord(w) {
  if (!w || !w.w) return null;
  const defs = Array.isArray(w.defs) ? w.defs : [];

  // 词书 JSON 里混着 HTML 实体（如 achieve one&#39;s goals），
  // 不解码会原样显示成 "&#39;"。只解实体，不动标签。
  const decode = (v) => String(v == null ? '' : v)
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
  const allTrans = defs
    .filter((d) => Array.isArray(d) && d[1])
    .map((d) => ({ pos: d[0] || '', def: decode(d[1]) }));
  const first = allTrans[0] || { pos: w.pos || '', def: '' };

  // 例句带 <em> 标目标词，但卡片已有 highlightExample 自己高亮，这里剥掉标签
  const ex = w.ex || {};
  const stripEm = (v) => decode(String(v || '').replace(/<\/?em>/g, ''));

  // 短语是「英文 中文」整条字符串，按第一个汉字切开（英文短语本身可能含空格）
  const phrases = (Array.isArray(w.phrases) ? w.phrases : [])
    .slice(0, 5)
    .map((v) => {
      const t = decode(String(v || '')).trim();
      const m = /[\u3400-\u9fff]/.exec(t);
      if (!m) return { phrase: t, meaning: '' };
      return { phrase: t.slice(0, m.index).trim(), meaning: t.slice(m.index).trim() };
    })
    .filter((p) => p.phrase);

  const synonyms = (Array.isArray(w.syn) ? w.syn : [])
    .filter((v) => typeof v === 'string' && v).slice(0, 6);

  // 词族是 [[词, 释义]] 扁平数组，包成一组以兼容旧的按词性分组结构
  const fam = (Array.isArray(w.family) ? w.family : []).filter((f) => Array.isArray(f) && f[0]);
  const wordFamily = fam.length
    ? [{ pos: '', words: fam.map((f) => ({ word: f[0], def: f[1] || '' })) }]
    : [];

  return {
    id: String(w.w).toLowerCase(),
    word: w.w,
    phonetic: String(w.ph || '').replace(/^\/|\/$/g, ''),
    phoneticUs: String(w.phUs || '').replace(/^\/|\/$/g, ''),
    definition: first.def,
    allTrans,
    pos: first.pos || w.pos || '',
    example: stripEm(ex.en),
    exampleCn: stripEm(ex.cn),
    phrases,
    synonyms,
    remMethod: w.mem || '',
    wordFamily,
  };
}

/** 词条的完整释义串（词库列表 / 结算页那一行）。 */
export function formatAllTrans(w) {
  if (w.allTrans && w.allTrans.length) return w.allTrans.map((t) => (t.pos ? t.pos + ' ' : '') + t.def).join('；');
  return w.definition || '';
}

/* ── 掌握度口径 ─────────────────────────────────────────────────────── */

/**
 * 状态判定的**唯一入口**：徽标、筛选、计数三处都从这里取，避免口径不一致。
 */
export function levelToState(level) {
  const lv = level || 0;
  if (lv >= MASTERY_LEVEL) return 'mastered';
  if (lv >= FAMILIAR_LEVEL) return 'familiar';
  if (lv > 0) return 'learning';
  return 'pending';
}

export const STATE_META = {
  new: { text: '新词', cls: 'new' },
  pending: { text: '待巩固', cls: 'pending' },
  learning: { text: '学习中', cls: 'learning' },
  familiar: { text: '熟悉', cls: 'familiar' },
  mastered: { text: '已掌握', cls: 'mastered' },
};

/**
 * 待复习判定（**全站唯一口径**）：到期 + 未掌握。
 *
 * ⚠️ 不能只看 lastReview === 昨天：每次判题都会把 lastReview 刷成今天，
 *    那样昨天的词今天复习后又变成「昨天复习过」，会永远循环；
 *    而且已掌握（level >= MASTERY_LEVEL）的词也不该再进复习队列。
 * ⚠️ 与手机端 buildQueues / dueReviewCount 的口径保持一致。
 */
export function isDueForReview(rec) {
  if (!rec) return false;
  const t = today();
  return !!(rec.nextReview && rec.nextReview <= t && (rec.level || 0) < MASTERY_LEVEL);
}

/* ── 日期 ───────────────────────────────────────────────────────────── */

export function yesterdayKey() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return dateKey(d);
}

/* ── 队列 ───────────────────────────────────────────────────────────── */

/** 原地洗牌并返回同一个数组（调用方依赖这个「就地改」语义，别改成返回新数组）。
 *
 * ⚠️ 入参非数组时返回空数组而不是抛错：调用方（buildQueues / v2BuildQueue / refillReviewQueue）
 *    拿到的队列为空只会显示「今天没有要背的词」，而抛错会让整个背单词页白屏。
 */
export function shuffle(arr) {
  if (!Array.isArray(arr)) return [];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/* ── 例句高亮 ───────────────────────────────────────────────────────── */

/** HTML 转义。模板用 v-html 渲染，任何拼接前都必须过这一道。 */
export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

/**
 * 把例句里的目标词（含常见屈折变化）包成 <span class="target-word">。
 *
 * ⚠️ 返回值是 **HTML 字符串**，每一段拼接前都必须过 esc，
 *    否则词库里的原始文本会把标签直接注进页面。
 * @param {string} text 例句原文
 * @param {string} word 目标词（来自 currentWord.word）
 */
export function highlightWord(text, word) {
  if (!text || !word) return esc(text);
  const pattern = new RegExp('\\b(' + word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:s|es|ed|ing|d|ly|er|est|ment|ness|tion|able|ible)?)\\b', 'gi');
  return text.split(pattern).map((seg, i) => i % 2 === 1 ? '<span class="target-word">' + esc(seg) + '</span>' : esc(seg)).join('');
}
