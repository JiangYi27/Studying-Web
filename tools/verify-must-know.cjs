#!/usr/bin/env node
/**
 * 校验「必背知识 / 了解即可」两个分类的结构（2026-10-06 重组后的回归门）
 *
 * 盯六件事：
 *  1. 两个目录的篇数与约定一致（必背 14 / 了解 5），少一篇多一篇都报错；
 *  2. 每篇至少一张 Markdown 表格，且**每张表都有**匹配
 *     /中文|释义|翻译|词义|意思/ 的表头列 —— 否则"自测模式"在该表上失效，
 *     表现为"点了退出自测但中文没被遮住"，不报错、极难查；
 *  3. 每篇**标题之后的第一段必须是普通文字总结**（不是 `>` 引言、不是表格行）——
 *     extensionModel.extractDescription 靠它抽卡片简介；缺了卡片只有标题；
 *  4. **不许再出现 `> **适用**：` 这个旧标记**（小江同学 2026-10-06 明确要求去掉）；
 *  5. frontend/src/ext-favorite.js 的 FAVORITE_DOCS 覆盖全部 19 篇
 *     （漏注册 = 该篇收藏按钮静默消失；多注册 = 死代码）；
 *  6. 每篇在 ext-covers.js 里都有封面配置（缺了卡片会静默回落到紧凑样式）；
 *     并且分类配置里两个目录都在。
 *
 * 用法：node scripts/verify-must-know.cjs
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const EXT = path.join(ROOT, 'knowledge', 'extension');
const FAV = path.join(ROOT, 'frontend', 'src', 'lib', 'extFavorite.js');
const COVERS = path.join(ROOT, 'frontend', 'src', 'pages', 'extension', 'ext-covers.js');
const CATEGORIES = path.join(ROOT, 'config', 'extension-categories.json');

const EXPECTED = {
  'must-know': [
    '01_时间日期类.md', '02_数字类.md', '03_不规则动词.md', '04_名词复数不规则变化.md',
    '05_常考不可数名词.md', '06_比较级最高级不规则变化.md', '07_常见前后缀.md', '08_易混形近词.md',
    '09_同义替换.md', '10_逻辑连接词.md', '11_疑问词与感叹句.md', '12_系动词.md',
    '13_固定搭配与短语.md', '14_介词基本用法.md',
  ],
  'know-only': [
    '01_国家城市与人名.md', '02_组织缩写与品牌.md', '03_节日习俗与文化.md',
    '04_学术与专业词.md', '05_英美拼写差异.md',
  ],
};

const CN_HEAD_RE = /中文|释义|翻译|词义|意思/;
const problems = [];
const notes = [];
const allDocs = [];

for (const [dir, expected] of Object.entries(EXPECTED)) {
  const abs = path.join(EXT, dir);
  if (!fs.existsSync(abs)) { problems.push(`缺少分类目录：${dir}`); continue; }
  const actual = fs.readdirSync(abs, { withFileTypes: true })
    .filter((e) => e.isFile() && /\.md$/i.test(e.name))
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b, 'zh-Hans-CN', { numeric: true }));
  allDocs.push(...actual);

  const missing = expected.filter((f) => !actual.includes(f));
  const extra = actual.filter((f) => !expected.includes(f));
  if (missing.length) problems.push(`${dir} 缺少约定文件：${missing.join('、')}`);
  if (extra.length) problems.push(`${dir} 出现计划外文件：${extra.join('、')}`);
  notes.push(`[${dir}] 实有 ${actual.length} 篇（约定 ${expected.length} 篇）`);

  let totalRows = 0;
  for (const file of actual) {
    const content = fs.readFileSync(path.join(abs, file), 'utf8');
    const lines = content.split(/\r?\n/);

    // 4. 旧标记不许残留
    if (/^\s*>\s*\*\*适用\*\*/m.test(content)) {
      problems.push(`${dir}/${file}：仍残留「> **适用**：」旧标记`);
    }

    // 3. 标题之后第一段应是普通文字总结
    const firstContent = lines.find((l) => {
      const t = l.trim();
      return t && !/^#{1,6}\s/.test(t) && !/^\s*>/.test(t);
    });
    if (!firstContent) {
      problems.push(`${dir}/${file}：找不到标题后的总结段`);
    } else if (firstContent.trim().startsWith('|')) {
      problems.push(`${dir}/${file}：标题后直接是表格，缺总结段（卡片简介会为空）`);
    } else if (firstContent.trim().length > 60) {
      problems.push(`${dir}/${file}：总结段 ${firstContent.trim().length} 字，超过 60 字不够简洁`);
    }

    // 2. 表格 + 中文列
    let tables = 0; let rows = 0;
    for (let i = 0; i < lines.length - 1; i++) {
      const head = lines[i].trim();
      const sep = lines[i + 1].trim();
      if (!head.startsWith('|') || !/^\|[\s:|-]+\|$/.test(sep)) continue;
      tables++;
      const heads = head.replace(/^\||\|$/g, '').split('|').map((s) => s.trim());
      if (!heads.some((h) => CN_HEAD_RE.test(h))) {
        problems.push(`${dir}/${file}：第 ${i + 1} 行表头无「中文/释义/词义」列 → 自测模式对该表无效`);
      }
      for (let j = i + 2; j < lines.length && lines[j].trim().startsWith('|'); j++) rows++;
    }
    totalRows += rows;
    if (tables === 0) problems.push(`${dir}/${file}：没有任何 Markdown 表格（收藏按钮不会注入）`);
    notes.push(`  ${file}：表 ${tables} 张 / 数据行 ${rows}`);
  }
  notes.push(`  小计可收藏行（≈☆）：${totalRows}`);
}

// 5. 收藏白名单
const favSrc = fs.readFileSync(FAV, 'utf8');
const block = favSrc.match(/FAVORITE_DOCS\s*=\s*\[([\s\S]*?)\];/);
if (!block) {
  problems.push('ext-favorite.js：未找到 FAVORITE_DOCS 数组');
} else {
  const listed = [...block[1].matchAll(/'([^']+\.md)'/g)].map((m) => m[1]);
  const notRegistered = allDocs.filter((f) => !listed.includes(f));
  if (notRegistered.length) problems.push(`FAVORITE_DOCS 未注册（收藏按钮会消失）：${notRegistered.join('、')}`);
  notes.push(`FAVORITE_DOCS 共 ${listed.length} 条，覆盖必背/了解 ${allDocs.length} 篇`);
}

// 6. 封面 + 分类配置
const coverSrc = fs.readFileSync(COVERS, 'utf8');
const noCover = allDocs.filter((f) => !coverSrc.includes(`'${f}'`));
if (noCover.length) problems.push(`ext-covers.js 缺封面（卡片会回落成紧凑样式）：${noCover.join('、')}`);
else notes.push(`封面齐全：${allDocs.length} 篇都有配置`);

const cfg = JSON.parse(fs.readFileSync(CATEGORIES, 'utf8'));
const dirs = (cfg.grammar || []).map((c) => c.dir);
for (const d of Object.keys(EXPECTED)) {
  if (!dirs.includes(d)) problems.push(`config/extension-categories.json 里没有 ${d} 分类`);
}
notes.push(`分类顺序：${(cfg.grammar || []).map((c) => c.label + '(' + c.dir + ')').join(' → ')}`);

// 附加：小程序覆盖文件的文件名必须对得上
const MP = path.join(ROOT, 'knowledge', 'extension-mp', 'must-know');
let mpFiles = [];
try { mpFiles = fs.readdirSync(MP).filter((f) => /\.md$/i.test(f)); } catch (_) { /* 无 */ }
const mpOrphan = mpFiles.filter((f) => !allDocs.includes(f));
if (mpOrphan.length) problems.push(`小程序覆盖目录下有对不上的文件（永远不生效）：${mpOrphan.join('、')}`);
if (mpFiles.length) notes.push(`extension-mp 覆盖文件：${mpFiles.join('、')}`);

// ---- 输出 ----
console.log('— 检查明细 —');
notes.forEach((n) => console.log(n));
console.log('');
if (problems.length) {
  console.log('❌ 发现 ' + problems.length + ' 个问题：');
  problems.forEach((p) => console.log('  · ' + p));
  process.exit(1);
}
console.log('✅ 全部通过');
