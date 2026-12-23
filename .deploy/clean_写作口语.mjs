import fs from 'node:fs';

const raw = fs.readFileSync('knowledge/_extract_写作口语.txt', 'utf8');

const CJK = /[\u4e00-\u9fa5]/;
// 中文或中文字符后的全角括号，均应视为"中文部分"起点
const ZH_BOUND = /[\u4e00-\u9fa5（]/;
const hasEn = (s) => /[A-Za-z]/.test(s);
// 视为"中文译文"行：含中文 且 不含英文（纯中文判断）
const isZhLine = (s) => CJK.test(s) && !/[A-Za-z]/.test(s);
const squeeze = (s) => s.replace(/[ \t　]/g, ' ').replace(/ {2,}/g, ' ').trim();

// ---------- 解析状态 ----------
const sections = [];
let curSection = null;
let curItem = null;
let phase = 'idle';

function closeItem() { if (curItem && curSection) curSection.items.push(curItem); curItem = null; }

function flushContent(line) {
  // 素材包条目已建立，把附属的英文例句/中文解释挂到末条 extra
  const it = curItem;
  if (!it || !it.matEntries.length) return;
  const last = it.matEntries[it.matEntries.length - 1];
  last.extra.push(line);
}

for (const rawLine of raw.split(/\r?\n/)) {
  const l = rawLine.trim();
  if (!l) continue;

  // 末尾"必备写作口语表达"速查表（分栏提取凌乱，非主题正文化内容）→ 截断丢弃
  if (/^必备写作口语表达/.test(l)) {
    closeItem();
    break;
  }

  // 页眉 / 页码 / 页标记 —— 丢弃
  if (/^===== PAGE \d+ =====$/.test(l)) continue;
  if (/Nico\s*老师外刊双/.test(l)) continue;
  if (/地道高频口语写作表达/.test(l)) continue;
  if (/^\d+$/.test(l)) continue;

  // Topic 大标题
  const t = l.match(/^Topic\s+(One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|Eleven|Twelve|Thirteen|Fourteen|Fifteen|Sixteen)\s+(.+)$/);
  if (t) {
    closeItem();
    curSection = { title: squeeze(l), items: [] };
    sections.push(curSection);
    phase = 'idle';
    continue;
  }

  // 编号条目起止
  const num = l.match(/^(\d+)\.\s*(.*)$/);
  if (num && curSection) {
    closeItem();
    curItem = {
      num: num[1],
      phrase: '', zh: '',
      meaning: '', meaningZh: '',
      example: '', exampleZh: '',
      matEntries: [],
    };
    const sp = splitEnZh(num[2]);
    curItem.phrase = sp.en;
    curItem.zh = sp.zh;
    phase = 'idle';
    continue;
  }

  if (!curItem) continue;

  // 字段标记（允许文字间有空格，并抽取标记之后的剩余内容）
  const meaningM = l.match(/^\[\s*英\s*文\s*释\s*义\s*\]\s*(.*)$/);
  if (meaningM) { phase = 'meaning'; if (meaningM[1]) handleBody(meaningM[1]); continue; }
  const exampleM = l.match(/^\[\s*例\s*句\s*\]\s*(.*)$/);
  if (exampleM) { phase = 'example'; if (exampleM[1]) handleBody(exampleM[1]); continue; }
  const matM = l.match(/^\[\s*写\s*作\s*素\s*材\s*包\s*\]\s*(.*)$/);
  if (matM) { phase = 'mat'; if (matM[1]) handleBody(matM[1]); continue; }

  // 素材包条目（1）（2）...
  const mi = l.match(/^\s*[（(]\s*(\d+)\s*[）)]\s*(.*)$/);
  if (mi && phase === 'mat') {
    const sp = splitEnZh(mi[2]);
    curItem.matEntries.push({ num: mi[1], en: sp.en, zh: sp.zh, extra: [] });
    continue;
  }

  handleBody(l);
}

function handleBody(line) {
  const it = curItem;
  switch (phase) {
    case 'meaning': {
      // 含英文 → 释义；否则为释义词衔接
      if (isZhLine(line)) { it.meaningZh += (it.meaningZh ? '' : '') + line; }
      else it.meaning += (it.meaning ? ' ' : '') + line;
      break;
    }
    case 'example':
      if (isZhLine(line)) { phase = 'example_zh'; it.exampleZh += (it.exampleZh ? '' : '') + line; }
      else it.example += (it.example ? ' ' : '') + line;
      break;
    case 'example_zh':
      it.exampleZh += (it.exampleZh ? '' : '') + line;
      break;
    case 'mat':
      flushContent(line);
      break;
    default:
      break;
  }
}

closeItem();

// ---------- 输出 Markdown ----------
const lines = [];
for (const sec of sections) {
  lines.push('', `## ${sec.title}`, '');
  for (const it of sec.items) {
    let zh = it.zh;
    if (!zh && it.meaningZh) zh = it.meaningZh;
    const head = `${it.num}. **${it.phrase}**` + (zh ? `　${zh}` : '');
    lines.push(`### ${head}`);

    if (it.meaning) {
      const sp = splitEnZh(it.meaning);
      lines.push('');
      lines.push(`- **释义** ${sp.en}`);
      if (sp.zh) lines.push(`- 　${sp.zh}`);
    }
    if (it.example) {
      lines.push('');
      lines.push(`- **例句** ${squeezeEng(it.example)}`);
    }
    if (it.exampleZh) {
      lines.push(`- 　译文　${it.exampleZh}`);
    }
    if (it.matEntries.length) {
      lines.push('');
      lines.push('**素材包：**');
      for (const e of it.matEntries) {
        let row = `- （${e.num}）${e.en ? ` **${e.en}**` : ''}`;
        if (e.zh) row += `　${e.zh}`;
        lines.push(row);
        // 素材包内的例句（英文）与译文（中文）
        let exEn = [], exZh = [];
        for (const ex of e.extra) {
          const s = ex.trim();
          if (!s) continue;
          if (isZhLine(s)) exZh.push(s);
          else exEn.push(s);
        }
        if (exEn.length) lines.push(`  - 例句：${exEn.map(squeezeEng).join(' ')}`);
        if (exZh.length) lines.push(`  - 译文：${exZh.join('')}`);
      }
    }
  }
}

const out = [
  '# 写作口语高频短语', '',
  '> 来源：Nico 老师外刊双 A 课 · 已去除页眉、页码等无效信息，并按 Topic 分节整理。', '',
  ...lines, ''
].join('\n');
fs.writeFileSync('knowledge/_写作口语.md', out, 'utf8');
let cnt = 0;
for (const s of sections) cnt += s.items.length;
console.log('写作口语 Topic 数:', sections.length, ' 条目数:', cnt);

// ---------- 工具 ----------
function squeezeEng(s) {
  // 英文句：压缩连续空格到单空格
  return s.replace(/[ \t　]+/g, ' ').trim();
}
function splitEnZh(s) {
  const idx = s.search(ZH_BOUND);
  if (idx === -1) return { en: squeeze(s), zh: '' };
  const en = squeeze(s.slice(0, idx));
  let zh = s.slice(idx).replace(/[ \t　]+/g, ' ').replace(/ {2,}/g, ' ').trim();
  return { en, zh };
}