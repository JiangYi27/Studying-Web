#!/usr/bin/env node
/**
 * 统一「必背知识 / 了解即可」文档的头部（2026-10-06 第二轮）
 *
 * 小江同学的要求：把每篇**最顶上那个「适用」标记去掉**（那套"专升本英语基础积累…"
 * 的套话不需要），但每篇必须有一句**清楚、简洁的总结**。
 *
 * 所以本脚本把头部规范成：
 *
 *     # 标题
 *
 *     一句话总结
 *
 *     ## 一、…
 *
 * 处理内容：
 *   · 删掉文件开头连续的 `>` 引言块（含其前后空行）
 *   · 删掉紧随其后的旧 H1（若在引言之后）
 *   · 删掉紧随其后、夹在标题与正文之间的非标题散句（如旧 03 里那句
 *     "136个不规则动词变化表"——它既不是标题也不是表格，留着会被
 *     extractDescription 当卡片简介）
 *   · 确保 `# 标题` 在最前，其后紧跟一句总结
 *
 * ⚠️ 幂等：已经是新格式的文件，重跑不会重复插入（会识别并跳过）。
 * ⚠️ extractDescription（models/extensionModel.js）跳过 `#` 标题、跳过 `|` 表格行、
 *    跳过 `>` 引言之后取到的第一段正文化作卡片简介 —— 所以总结必须是
 *    标题之后的第一段普通文字，且不能是表格行。
 *
 * 用法：node scripts/rewrite-doc-head.cjs [--dry]
 */
const fs = require('node:fs');
const path = require('node:path');

const DRY = process.argv.includes('--dry');
const ROOT = path.join(__dirname, '..');

// 目录 -> { 文件名: { title, summary } }
const SPEC = {
  'extension/must-know': {
    '01_时间日期类.md': {
      title: '时间日期类',
      summary: '月份、星期、季节、日期序数词、常见节日与时间读法，六张表一表一类。',
    },
    '02_数字类.md': {
      title: '数字类',
      summary: '基数、序数、分数、小数、百分比、年份、年代、价格、电话、温度，十张表。',
    },
    '03_不规则动词.md': {
      title: '不规则动词',
      summary: '136 个常见动词的原形、现在分词、过去式、过去分词与词义，按字母序排列。',
    },
    '04_名词复数不规则变化.md': {
      title: '名词复数不规则变化',
      summary: '元音交替、-en、单复数同形、-ves、-oes、外来词与复合名词，共八类。',
    },
    '05_常考不可数名词.md': {
      title: '常考不可数名词',
      summary: '高频不可数名词表、可数不可数辨析、量化词搭配，专治 advice 加不加 s。',
    },
    '06_比较级最高级不规则变化.md': {
      title: '比较级最高级不规则变化',
      summary: '不规则变化、规则变化、常考比较句式与七大易错点。',
    },
    '07_常见前后缀.md': {
      title: '常见前后缀',
      summary: '名词、形容词、动词、副词四类后缀，否定前缀与其他常用前缀，附词性转换规律。',
    },
    '08_易混形近词.md': {
      title: '易混形近词',
      summary: 'cont- 家族等 8 组形近词，一行一个词，先看词形差在哪再记中文。',
    },
    '09_同义替换.md': {
      title: '同义替换',
      summary: '阅读与写作的高频换词，按义项分组，每组由常见到高级排列。',
      // 09 的旧文里 `**目录**：…` 是导航行，要保留 —— 所以关掉「删散句」这一步
      step3: false,
    },
    '10_逻辑连接词.md': {
      title: '逻辑连接词',
      summary: '并列、转折、因果、目的、条件、选择、时间、举例、总结、比较、强调，共十一类。',
    },
    '11_疑问词与感叹句.md': {
      title: '疑问词与感叹句',
      summary: '疑问词与 how 短语的选用，what / how 感叹句的结构、互转与易错点。',
    },
    '12_系动词.md': {
      title: '系动词',
      summary: 'be、感官、变化、保持、貌似五类系动词，核心是后面接形容词不接副词。',
    },
    '13_固定搭配与短语.md': {
      title: '固定搭配与短语',
      summary: '动词+介词、动词+副词、形容词+介词、名词+介词四类搭配，附易混对照。',
    },
    '14_介词基本用法.md': {
      title: '介词基本用法',
      summary: 'in / on / at 表时间与地点、其他高频介词、易混对照与固定介词短语。',
    },
  },
  'extension/know-only': {
    '01_国家城市与人名.md': {
      title: '国家城市与人名',
      summary: '主要国家与首都、世界知名城市、常见英文人名与课本专名，能对上中文即可。',
    },
    '02_组织缩写与品牌.md': {
      title: '组织缩写与品牌',
      summary: '国际组织、考试证件、媒体机构、体育赛事、科技网络缩写与常见品牌。',
    },
    '03_节日习俗与文化.md': {
      title: '节日习俗与文化',
      summary: '西方主要节日、中国传统节日的英文说法、中外文化符号与跨文化礼仪。',
    },
    '04_学术与专业词.md': {
      title: '学术与专业词',
      summary: '学术研究高频词、学科名称、论文正式动词、态度形容词与社会科技热点词。',
    },
    '05_英美拼写差异.md': {
      title: '英美拼写差异',
      summary: '英式与美式拼写对照（colour/color 等），附统一用法的三条提示。',
    },
  },
};

let changed = 0;
let skipped = 0;

for (const [dirRel, files] of Object.entries(SPEC)) {
  const dir = path.join(ROOT, 'knowledge', dirRel);
  for (const [file, spec] of Object.entries(files)) {
    const full = path.join(dir, file);
    if (!fs.existsSync(full)) { console.log(`[缺失] ${file}`); continue; }
    const raw = fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n');
    const lines = raw.split('\n');

    let i = 0;
    const dropped = [];

    // ① 顶部引言块（> 开头）及其上的空行
    while (i < lines.length && (lines[i].trim() === '' || /^\s*>/.test(lines[i]))) {
      if (lines[i].trim() !== '') dropped.push(lines[i]);
      i++;
    }
    // ② 引言块之后的 H1
    while (i < lines.length && lines[i].trim() === '') i++;
    if (i < lines.length && /^#\s/.test(lines[i])) { dropped.push(lines[i]); i++; }
    // ③ 标题与正文之间的散句（非标题、非表格、非列表、非分隔线）
    while (spec.step3 !== false && i < lines.length) {
      const t = lines[i].trim();
      if (t === '') { i++; continue; }
      if (/^#{1,6}\s/.test(t) || t.startsWith('|') || /^[-*+]\s/.test(t) || /^(---|===|\*\*\*)/.test(t)) break;
      dropped.push(lines[i]); i++;
    }
    while (i < lines.length && lines[i].trim() === '') i++;

    const rest = lines.slice(i).join('\n').replace(/\s+$/, '');
    const next = `# ${spec.title}\n\n${spec.summary}\n\n${rest}\n`;

    if (next === raw.replace(/\r\n/g, '\n')) { skipped++; continue; }

    // 幂等保护：新头部已在最前时，只有正文不同才算改动；这里直接比对上面已覆盖
    if (!DRY) fs.writeFileSync(full, next, 'utf8');
    changed++;
    console.log(`[改写] ${dirRel}/${file}`);
    dropped.filter((l) => l.trim()).forEach((l) => console.log(`       − ${l.slice(0, 60)}`));
  }
}

console.log(`\n${DRY ? '（dry-run，未写盘）' : ''}改写 ${changed} 篇，跳过（已是新格式）${skipped} 篇`);
