#!/usr/bin/env node
/**
 * 内容检查词表 · 导入工具
 *
 * 从开源词库（`Sensitive-lexicon-dev/Vocabulary/`）生成 `config/content-guard/*.txt`。
 *
 * 为什么要有这个脚本，而不是手工整理一份词表：
 *   ① 词表会更新，手工整理一次就再也对不上了；
 *   ② 导入过程有一堆机械规则（去重、长度过滤、短词护栏），脚本化才能复现；
 *   ③ **它只做格式转换和过滤，不"创作"任何一个词** —— 词条来源始终是可追溯的原始词库。
 *
 * 用法：
 *   node scripts/import-lexicon.cjs            # 生成词表
 *   node scripts/import-lexicon.cjs --dry      # 只统计，不写文件
 *
 * ⛔ 刻意**不导入**的源文件及其理由（原方案文档已归档，要点即下列各条）：
 *   · 政治类型 / 反动词库 / 民生词库 / 贪腐词库 / GFW补充词库 / COVID-19词库 / 零时-Tencent
 *     → 该词库 README 的致谢里列有**境外机构**；国内运营产品的内容审核责任在运营者，
 *       这类词表应当走正规渠道获取，不由本项目代生成、也不从该来源引入。
 *   · 非法网址.txt        → 它是**域名黑名单**，不是文本词表；混进来会让含这些字符串的
 *                          任何文本都被命中。要用得单走一路域名匹配。
 *   · 网易前端过滤敏感词库 → 为"宁可错杀"的前端体验场景设计，后端直接采用误伤率极高。
 * 要启用其中某个源，自行把它加进下面的 SOURCES 并评估风险。
 */
const fs = require('node:fs');
const path = require('node:path');
const { normalize } = require('../utils/contentGuard/normalize');

const ROOT = path.join(__dirname, '..');
const SRC_DIR = path.join(ROOT, 'Sensitive-lexicon-dev', 'Vocabulary');
const DEFAULT_OUT = path.join(ROOT, 'config', 'content-guard');

/** 源文件 → 分类映射（只取评估过可用的那部分） */
const SOURCES = [
  { file: '广告类型.txt', cat: 'adlaw', level: 'mask', note: '干净，最长 6 字，直接采用' },
  { file: '色情词库.txt', cat: 'porn', level: 'block' },
  { file: '色情类型.txt', cat: 'porn', level: 'block' },
  { file: '暴恐词库.txt', cat: 'violence', level: 'block' },
  { file: '涉枪涉爆.txt', cat: 'contraband', level: 'block' },
  { file: '补充词库.txt', cat: 'custom', level: 'mask' },
  { file: '其他词库.txt', cat: 'custom', level: 'mask' },
  // 2026-10-10 追加：辱骂类（abuse）之前是 **0 条** —— 源词库里没有独立的辱骂分类文件，
  // 于是"他妈的"这类词一条都没进来。网易这份是**通用内容过滤**词库（不是政治专项），
  // 在 observe 阶段纳入是安全的：observe 不拦不改，宽词表成本为零，
  // 正好用来收集"假如用它拦会有多少误伤" —— 这是唯一能指导后续收紧的依据。
  //
  // ⚠️ `useDeny: true` 只标在它身上：剔除集只该用来剔"通用过滤词库里混着的政治词"。
  //    对所有源都套一遍会误伤 —— 实测 `民生词库`/`GFW补充` 里混着大量普通词，
  //    全量套用会把 `广告类型` 从 123 条削到 29 条（2026-10-10 踩过）。
  { file: '网易前端过滤敏感词库.txt', cat: 'abuse', level: 'mask', useDeny: true },
];

/**
 * ⛔ 剔除名单：政治专项词库。
 *
 * 两个作用，都要说清楚：
 *   ① 它们**本身不导入**（来源合规，责任在运营者，这类词表应走正规渠道）；
 *   ② 它们同时作为**减法集合** —— 从其它源里过滤掉"也出现在这些文件里的词"。
 *      这样"通用过滤词库"里混着的政治词会被机械剔除，
 *      **不需要我（或任何模型）逐条判定语义**，规则可复现、可审计。
 *
 * ⚠️ 只用**内容明确的政治专项**这三份。别把 `GFW补充`(6414) / `民生`(571) / `贪腐`(244)
 *    也塞进来 —— 它们是**混合**词库，里面混着大量辱骂词和普通词，
 *    拿它们当剔除集会把"他妈的"这类词一起剔掉（2026-10-10 实测：原来那版把
 *    三个探针词全剔了，等于白导）。
 * ⚠️ 也刻意**不含 `零时-Tencent.txt`**：53k 条、内容庞杂，当剔除集会把大量通用词误剔。
 *    它本身也不在 SOURCES 里（不导入）。
 *
 * ⚠️ **这套减法是"机械规则处理语义问题"，做不到完美**：网易那份里如果混着
 *    "这三份表都没收录"的政治词，仍会漏进 abuse。观察期后按命中记录人工清理，
 *    是唯一的兜底手段。
 */
const DENY_SOURCES = [
  '政治类型.txt', '反动词库.txt', 'COVID-19词库.txt',
];

/** 超过这个码点长度的一律丢弃 —— 原始词库里混进了正文（实测有 107 字的"词条"） */
const MAX_LEN = 30;
/** 短词护栏（与 utils/contentGuard/index.js 保持一致）：1 字 → log，2 字 → mask */
const SHORT_GUARD = { 1: 'log', 2: 'mask' };
const RANK = { log: 0, mask: 1, review: 2, block: 3 };

function guardLevel(level, len) {
  const cap = SHORT_GUARD[len];
  if (!cap) return level;
  return RANK[level] > RANK[cap] ? cap : level;
}

function main() {
  const dry = process.argv.includes('--dry');
  const outIdx = process.argv.indexOf('--out');
  const OUT = outIdx > -1 ? path.resolve(process.argv[outIdx + 1]) : DEFAULT_OUT;

  if (!fs.existsSync(SRC_DIR)) {
    console.error(`找不到源词库目录：${SRC_DIR}`);
    console.error('（把开源词库克隆到项目根目录的 Sensitive-lexicon-dev/ 下再跑）');
    process.exit(1);
  }

  /** 分类 → Map<归一化后的词, { raw, level }>，跨源文件合并去重 */
  const buckets = new Map();
  const report = [];
  let rawTotal = 0; let droppedLong = 0; let droppedEmpty = 0; let downgraded = 0;
  let droppedDeny = 0;

  // 先构建剔除集（政治/社会专项词库的并集），再开始导 —— 见上面 DENY_SOURCES 的说明
  const denySet = new Set();
  for (const f of DENY_SOURCES) {
    const fp = path.join(SRC_DIR, f);
    if (!fs.existsSync(fp)) continue;
    for (const line of fs.readFileSync(fp, 'utf8').split(/\r?\n/)) {
      const w = normalize(line.trim().split('\t')[0]).text;
      if (w) denySet.add(w);
    }
  }
  console.log(`剔除集 ${denySet.size} 条（${DENY_SOURCES.length} 个政治专项词库的并集，只用于过滤、本身不导入）`);

  // 读 `_exclude.txt`：后台"删除"掉的导入词会记在这里。
  // ⚠️ 不加进去的话，用户在后台删的词下次重跑就全回来了 —— 那删除就成了摆设。
  const exFile = path.join(OUT, '_exclude.txt');
  if (fs.existsSync(exFile)) {
    let n = 0;
    for (const line of fs.readFileSync(exFile, 'utf8').split(/\r?\n/)) {
      const row = line.trim();
      if (!row || row.startsWith('#')) continue;
      const w = normalize(row.split('\t')[0]).text;
      if (w) { denySet.add(w); n += 1; }
    }
    console.log(`排除名单 _exclude.txt：${n} 条（后台删掉过的导入词，不会再进来）`);
  }

  for (const src of SOURCES) {
    const fp = path.join(SRC_DIR, src.file);
    if (!fs.existsSync(fp)) {
      report.push({ file: src.file, cat: src.cat, read: 0, kept: 0, miss: true });
      continue;
    }
    if (!buckets.has(src.cat)) buckets.set(src.cat, new Map());
    const bucket = buckets.get(src.cat);

    const lines = fs.readFileSync(fp, 'utf8').split(/\r?\n/);
    let kept = 0;
    for (const line of lines) {
      const row = line.trim();
      if (!row || row.startsWith('#')) { droppedEmpty += 1; continue; }
      rawTotal += 1;
      if ([...row].length > MAX_LEN) { droppedLong += 1; continue; }

      const word = normalize(row).text;
      if (!word) { droppedEmpty += 1; continue; }
      // 命中剔除集 → 跳过。**机械减法**，不做任何语义判断，所以规则可复现。
      // ⚠️ 只对声明了 useDeny 的源生效（见 SOURCES 里的说明）
      if (src.useDeny && denySet.has(word)) { droppedDeny += 1; continue; }

      const level = guardLevel(src.level, [...word].length);
      if (level !== src.level) downgraded += 1;

      const prev = bucket.get(word);
      // 同词重复出现时保留更严格的那条
      if (!prev || RANK[level] > RANK[prev.level]) bucket.set(word, { raw: row, level });
      kept += 1;
    }
    report.push({ file: src.file, cat: src.cat, read: lines.filter((l) => l.trim()).length, kept, miss: false });
  }

  // ---------- 输出 ----------
  const stamp = new Date().toISOString().slice(0, 10);

  // ⚠️ 这个脚本会**整份覆盖** config/content-guard/*.txt —— 后台「添加词条」加的词会一起丢。
  //    所以覆盖前先把现有的整目录备份一份，出问题能捞回来。
  if (!dry && fs.existsSync(OUT)) {
    const bdir = path.join(ROOT, 'data', 'content-guard', 'backup', `lexicon-${Date.now()}`);
    fs.mkdirSync(bdir, { recursive: true });
    let n = 0;
    for (const f of fs.readdirSync(OUT)) {
      if (f.endsWith('.txt')) { fs.copyFileSync(path.join(OUT, f), path.join(bdir, f)); n += 1; }
    }
    console.log(`\n⚠️ 本次会覆盖词表 —— 已先把现有 ${n} 个文件备份到 ${path.relative(ROOT, bdir)}`);
  }
  const results = [];
  for (const [cat, bucket] of buckets) {
    const words = [...bucket.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
    const lines = [
      `# ${cat} · 内容检查词表`,
      `# 由 scripts/import-lexicon.cjs 从开源词库（MIT）自动生成于 ${stamp} —— 不要手工编辑。`,
      `# 格式：词<TAB>级别（log|mask|review|block）。生产环境先跑 observe 模式观察，别急着收紧。`,
      `# 数量：${words.length}`,
      '',
      ...words.map(([, v]) => `${v.raw}\t${v.level}`),
      '',
    ];
    const dest = path.join(OUT, `${cat}.txt`);
    if (!dry) {
      fs.mkdirSync(OUT, { recursive: true });
      fs.writeFileSync(dest, lines.join('\n'), 'utf8');
    }
    results.push({ cat, count: words.length, dest });
  }

  // ---------- 报表 ----------
  console.log('\n源文件处理：');
  for (const r of report) {
    if (r.miss) { console.log(`  ⚠ ${r.file} —— 不存在，跳过`); continue; }
    console.log(`  ${r.file.padEnd(24)} → ${r.cat.padEnd(11)} 读 ${String(r.read).padStart(6)} 行，收 ${String(r.kept).padStart(6)}`);
  }
  console.log('\n产出词表：');
  let total = 0;
  for (const r of results) {
    total += r.count;
    console.log(`  ${r.cat.padEnd(11)} ${String(r.count).padStart(6)} 条   ${dry ? '(dry)' : path.relative(ROOT, r.dest)}`);
  }
  console.log(`\n合计唯一词条 ${total} 条`);
  console.log(`丢弃：超长(>${MAX_LEN}) ${droppedLong} · 空/注释 ${droppedEmpty} · 命中剔除集 ${droppedDeny} · 短词护栏降级 ${downgraded}`);
  if (dry) console.log('\n（--dry：没有写任何文件）');
}

main();
