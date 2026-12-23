#!/usr/bin/env node
/**
 * 从现有词表里提取「候选核心词」+ 误伤预检
 *
 * ## 为什么需要它
 *
 * 开源词库收的是**长短语**（"某某+脏词"这种），单独出现时拦不住 ——
 * 这是"词库看着很大却没拦住"的最主要原因（2026-10-10 实测过）。
 * 核心短词人工列不完，也不该由模型凭空生成。所以**从数据里统计**：
 *
 *   某个 2~4 字片段，如果作为子串出现在 ≥N 个**不同**词条里，它很可能就是那个核心词。
 *
 * ## 误伤预检（这一步不能省）
 *
 * 拿站上**真实内容**跑一遍（`knowledge/` 下 134 篇课程正文，约 2.6MB 中文），
 * 在正常内容里命中过的候选一律算高风险、默认**不采用**。
 * 只有"零误伤"的候选才允许 `--apply` 写进词表。
 *
 * ## 两条纪律
 *
 * - ⚠️ 控制台**只打印统计**，候选明细写文件 —— 免得敏感内容满屏飞、进日志。
 * - ⚠️ 候选文件写在 `data/` 下（不进版本控制，且那个仓库是**公开**的）。
 *
 * 用法：
 *   node scripts/extract-core-words.cjs            只统计，把候选写成文件
 *   node scripts/extract-core-words.cjs --apply    把「零误伤」的候选并入 <cat>-extra.txt
 *   node scripts/extract-core-words.cjs --min 10   改出现次数阈值（默认 8）
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const cfg = require('../config/content-guard');
const contentGuard = require('../utils/contentGuard');
const { normalize } = require('../utils/contentGuard/normalize');

const ARGV = process.argv.slice(2);
const APPLY = ARGV.includes('--apply');
const minIdx = ARGV.indexOf('--min');
const MIN_COUNT = minIdx > -1 ? Math.max(2, parseInt(ARGV[minIdx + 1], 10) || 8) : 8;

/** 候选词组长度范围。1 字被护栏压成 log，收了也没用，所以从 2 开始 */
const MIN_LEN = 2;
const MAX_LEN = 4;

const CFG_DIR = path.join(ROOT, cfg.dir || 'config/content-guard');

// ---------- 读词表（只读"导入生成"的主文件，extra 里已有的不必再提）----------
function readCategory(cat) {
  const c = cfg.categories[cat];
  if (!c) return [];
  const fp = path.join(CFG_DIR, c.file);
  if (!fs.existsSync(fp)) return [];
  return fs.readFileSync(fp, 'utf8').split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => l.split('\t')[0].trim())
    .filter(Boolean);
}

/** 已经在工作词表里的词（含 extra）—— 已经有了就不用再提 */
const existing = new Set();
for (const cat of Object.keys(cfg.categories)) {
  for (const name of [cfg.categories[cat].file, cfg.categories[cat].extra]) {
    if (!name) continue;
    const fp = path.join(CFG_DIR, name);
    if (!fs.existsSync(fp)) continue;
    for (const l of fs.readFileSync(fp, 'utf8').split('\n')) {
      const t = l.trim();
      if (!t || t.startsWith('#')) continue;
      const k = normalize(t.split('\t')[0]).text;
      if (k) existing.add(k);
    }
  }
}

// ---------- 真实语料（误伤预检用）----------
/** 语料来源：站上**真实的中文**。多收几处是为了降低"过拟合到课程正文"的风险 ——
 *  只在一种语料上零误伤，不代表在别处也安全。 */
function loadCorpus() {
  const out = [];
  const push = (raw) => {
    const body = raw
      .replace(/^---[\s\S]*?---/, '')       // front-matter
      .replace(/```[\s\S]*?```/g, '')       // 代码块
      .replace(/```[\s\S]*$/g, '');
    for (const seg of body.split(/\n{2,}/)) {
      const t = normalize(seg).text;
      if (t.length >= 8) out.push(t);
    }
  };
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (/\.md$/i.test(e.name)) push(fs.readFileSync(p, 'utf8'));
    }
  };
  walk(path.join(ROOT, 'knowledge'));      // 课程 + 拓展（教学中文）
  walk(path.join(ROOT, 'docs'));           // 项目文档（技术中文）
  for (const f of fs.readdirSync(ROOT)) {  // 根目录的 README / MEMORY 之类
    if (/\.md$/i.test(f)) push(fs.readFileSync(path.join(ROOT, f), 'utf8'));
  }
  return out;
}

const corpus = loadCorpus();
console.log(`误伤语料：${corpus.length} 个段落（来自 knowledge/ 的课程正文）`);

// ---------- 统计：片段 → 出现在多少个不同词条里 ----------
/** @type {Map<string, {count:number, cat:string}>} */
const frags = new Map();
const perCat = {};

for (const cat of Object.keys(cfg.categories)) {
  const words = readCategory(cat);
  perCat[cat] = { words: words.length, cand: 0, clean: 0, risky: 0 };
  for (const w of words) {
    const chars = [...w];
    const seen = new Set();               // 同一条词里同一个片段只算一次
    for (let i = 0; i < chars.length; i += 1) {
      for (let len = MIN_LEN; len <= MAX_LEN && i + len <= chars.length; len += 1) {
        const frag = chars.slice(i, i + len).join('');
        if ([...frag].length !== len) continue;
        if (seen.has(frag)) continue;
        seen.add(frag);
        const cur = frags.get(frag);
        if (cur) cur.count += 1;
        else frags.set(frag, { count: 1, cat });
      }
    }
  }
}

// ---------- 筛候选 ----------
const candidates = [];
for (const [frag, meta] of frags) {
  if (meta.count < MIN_COUNT) continue;
  if (existing.has(frag)) continue;                    // 已经有了
  if ([...frag].length < MIN_LEN) continue;
  candidates.push({ frag, cat: meta.cat, count: meta.count, fp: 0 });
}
console.log(`粗筛出候选 ${candidates.length} 条，开始误伤预检…`);

// ---------- 误伤预检 ----------
// ⚠️ 把所有候选建成**一个** AC 自动机，扫一遍语料就够。
//    写成"逐候选 × 逐段落 includes"是 O(候选 × 语料) —— 几千 × 几万 = 几千万次，会卡死。
const ac = require('../utils/contentGuard/automaton');
const auto = ac.build(candidates.map((c) => c.frag));
const fpCount = new Map();
for (const seg of corpus) {
  for (const h of ac.match(auto, seg)) {
    fpCount.set(h.word, (fpCount.get(h.word) || 0) + 1);
  }
}
for (const c of candidates) c.fp = fpCount.get(c.frag) || 0;

// ---------- 报表（只统计，不打印词）----------
console.log(`\n阈值：出现在 ≥${MIN_COUNT} 个不同词条里　长度 ${MIN_LEN}~${MAX_LEN} 字`);
const byCat = {};
for (const c of candidates) {
  byCat[c.cat] = byCat[c.cat] || { total: 0, clean: 0, risky: 0, byLen: {}, byCount: {} };
  const b = byCat[c.cat];
  b.total += 1;
  if (c.fp === 0) b.clean += 1; else b.risky += 1;
  const L = [...c.frag].length;
  b.byLen[L] = (b.byLen[L] || 0) + 1;
  const bucket = c.count >= 30 ? '≥30' : (c.count >= 15 ? '15-29' : 'threshold+');
  b.byCount[bucket] = (b.byCount[bucket] || 0) + 1;
}
console.log('\n=== 候选统计 ===');
for (const [cat, b] of Object.entries(byCat)) {
  console.log(`  ${cat}：候选 ${b.total}（零误伤 ${b.clean} / 有误伤 ${b.risky}）`);
  console.log(`     长度 ${JSON.stringify(b.byLen)}　出现次数 ${JSON.stringify(b.byCount)}`);
}

// ---------- 候选明细写文件（放 data/ 下：不进版本控制）----------
const outDir = path.join(ROOT, 'data', 'content-guard');
fs.mkdirSync(outDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outFile = path.join(outDir, `core-candidates-${stamp}.txt`);
const lines = [
  '# 核心词候选（由 scripts/extract-core-words.cjs 统计生成）',
  `# 生成于 ${stamp}　阈值：出现在 ≥${MIN_COUNT} 个不同词条里，长度 ${MIN_LEN}~${MAX_LEN} 字`,
  '# 列：片段 <TAB> 分类 <TAB> 出现词条数 <TAB> 在真实内容里命中段数（0 = 零误伤）',
  '',
  ...candidates
    .sort((a, b) => (b.fp - a.fp) || (b.count - a.count))
    .map((c) => `${c.frag}\t${c.cat}\t${c.count}\t${c.fp}`),
  '',
];
fs.writeFileSync(outFile, lines.join('\n'), 'utf8');
console.log(`\n候选明细 → ${path.relative(ROOT, outFile)}`);
console.log('  ⚠️ 这个文件含敏感词，且放在 data/ 下（不进版本控制）—— 别往外发。');

// ---------- 可选：把零误伤的并入 extra ----------
const cleanList = candidates.filter((c) => c.fp === 0);
if (!APPLY) {
  console.log(`\n（未写入词表。零误伤候选中 ${cleanList.length} 条 —— 想并入就加 --apply）`);
} else {
  console.log(`\n开始并入：${cleanList.length} 条零误伤候选 → 各自的 <分类>-extra.txt`);
  const counters = {};
  for (const c of cleanList) {
    const r = contentGuard.addWord({ word: c.frag, level: 'mask', category: c.cat });
    if (r.ok) counters[c.cat] = (counters[c.cat] || 0) + 1;
  }
  console.log('  写入结果：', JSON.stringify(counters));
  console.log('  （写入走的是 addWord → 原子写 + 热重载，不用重启服务）');
}
