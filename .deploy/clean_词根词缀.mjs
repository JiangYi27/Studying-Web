import fs from 'node:fs';

const raw = fs.readFileSync('knowledge/_extract_词根词缀.txt', 'utf8');

// 匹配"括号完全闭合"的平衡状态
const balanced = 0;

// ---------- 逐行预处理 ----------
const lines = raw.split(/\r?\n/);
const cleaned = []; // 合并后的"词条/杂行"列表

let pending = null; // 暂存未闭合括号的词条
for (const line of lines) {
  const l = line.trim();
  if (!l) continue;

  // 页标记 / 页眉 / 纯页码
  if (/^===== PAGE \d+ =====$/.test(l)) continue;
  if (/Nico\s*老师外刊双/.test(l)) continue;
  if (/^\d+$/.test(l)) continue;

  // 未闭合括号 → 与下一行拼接到一起（合并折行），跨页遇到页眉时由上面的过滤跳过
  if (pending) {
    pending += l;
    if (countParen(pending) === balanced) {
      pending = normalize(pending);
      if (pending) cleaned.push(pending);
      pending = null;
    }
    continue;
  }

  // 独立闭合括号或无边括号
  if (countParen(l) === balanced) {
    const n = normalize(l);
    if (n) cleaned.push(n);
  } else {
    // 跨行开始
    pending = l;
  }
}

fs.writeFileSync('knowledge/_词根词缀.md', buildMdn(cleaned), 'utf8');
console.log('词根词缀 词条数:', cleaned.length);

// ---------- 工具 ----------
function countParen(s) {
  let open = 0, close = 0;
  for (const ch of s) {
    if (ch === '(' || ch === '（') open++;
    else if (ch === ')' || ch === '）') close++;
  }
  return open - close;
}

// 规范化一条词句
function normalize(s) {
  let t = s;
  // 压缩连续空格为单空格
  t = t.replace(/[ \t　]{2,}/g, ' ');
  // 中文与中文之间的空格去掉
  t = t.replace(/([\u4e00-\u9fa5])\s+([\u4e00-\u9fa5])/g, '$1$2');
  // '+' 两侧去空格；箭头两侧去多余空格
  t = t.replace(/\s*\+\s*/g, '+');
  t = t.replace(/\s*(→)\s*/g, ' $1 ');
  // 中文字符两侧的多余空格去掉（中文与中文、中文与全角标点之间）
  t = t.replace(/([\u4e00-\u9fa5])\s+(?=[\u4e00-\u9fa5，、；：！？）])/g, '$1');
  t = t.replace(/(?<=[（，、；：！？【])\s+/g, '');
  t = t.replace(/\s+\)/g, ')');
  // 半角括号补全、全角括号统一成半角用于解析，然后还原
  t = t.replace(/[（]/g, '(').replace(/[）]/g, ')');
  // 单个英文词（含缩写 a./n./v. 等）复制空格
  return t.trim();
}

function buildMdn(list) {
  const parts = [];
  parts.push('# 词根词缀高频版');
  parts.push('');
  parts.push('> 来源：Nico 老师外刊双 A 课 · 已去除页眉等无效信息，按原书顺序整理。');
  parts.push('');
  let i = 0;
  for (const item of list) {
    i++;
    parts.push(`${i}. ${renderItem(item)}`);
  }
  parts.push('');
  return parts.join('\n');
}

// 渲染单条 → 加粗主词，词源括号保留
function renderItem(item) {
  // 匹配 "(...)" 词源部分
  const m = item.match(/^(.*?)\s*(\(.*\))\s*$/);
  if (!m) return item;
  const head = m[1].trim();
  const etym = m[2];
  // head 分离英文主体（单词/词组+词性）与中文释义：英文主体直到最后一个中文字符前的英文段
  const idx = head.search(/[\u4e00-\u9fa5]/);
  let word, rest;
  if (idx === -1) {
    word = head;
    rest = '';
  } else {
    word = head.slice(0, idx).trim();
    rest = head.slice(idx).trim();
  }
  const headStr = rest ? `**${word}**　${rest}` : `**${word}**`;
  return `${headStr}  <sup>${etym}</sup>`;
}