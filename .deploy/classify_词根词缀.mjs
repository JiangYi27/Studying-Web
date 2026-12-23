import fs from 'node:fs';

const src = fs.readFileSync('knowledge/词根词缀高频版.md', 'utf8');

// ---------- 前缀：同化变体 → 词族名 ----------
const PRE_FAMILY = {
  'ab':'ab-', 'abs':'ab-',
  'ad':'ad-', 'ac':'ad-', 'af':'ad-', 'ag':'ad-', 'al':'ad-', 'an':'ad-',
  'ap':'ad-', 'ar':'ad-', 'as':'ad-', 'at':'ad-',
  'ante':'ante-', 'anti':'anti-',
  'be':'be-', 'bene':'bene-', 'bi':'bi-',
  'circum':'circum-',
  'co':'co-', 'col':'co-', 'com':'co-', 'con':'co-', 'cor':'co-',
  'contra':'contra-', 'counter':'contra-',
  'de':'de-',
  'di':'dis-', 'dif':'dis-', 'dis':'dis-',
  'e':'e-', 'ef':'e-', 'ex':'e-',
  'em':'en-', 'en':'en-', 'epi':'epi-',
  'extra':'extra-', 'fore':'fore-', 'homo':'homo-',
  'il':'in-', 'im':'in-', 'in':'in-', 'ir':'in-', 'intro':'intro-',
  'mal':'mal-', 'male':'mal-',
  'ob':'ob-', 'oc':'ob-', 'of':'ob-', 'op':'ob-',
  'per':'per-', 'pre':'pre-', 'pro':'pro-',
  're':'re-', 'red':'re-', 'se':'se-',
  'sub':'sub-', 'suc':'sub-', 'suf':'sub-', 'sup':'sub-', 'sur':'sub-',
  'sym':'syn-', 'syn':'syn-', 'tra':'trans-', 'trans':'trans-',
};

// 词族显示顺序 + 词义
const PRE_ORDER = [
  ['ab-','离开；去掉；相反'],
  ['ad-','朝向；加强'],
  ['anti-','反对；相对'],
  ['be-','使成为；加以；周围'],
  ['bene-','好；善'],
  ['bi-','两；双'],
  ['circum-','环绕；周围'],
  ['co-','共同；一起'],
  ['contra-','相反；相对'],
  ['de-','向下；去除；使坏'],
  ['dis-','分开；不；去除'],
  ['e-','出；向外'],
  ['en-','进入；使'],
  ['epi-','在…上；旁边；附加'],
  ['extra-','超出；在…之外'],
  ['fore-','预先；在前'],
  ['homo-','相同；同'],
  ['in-','进入；使 / 不；无'],
  ['intro-','向内；引入'],
  ['mal-','坏；恶'],
  ['ob-','朝向；遮；阻'],
  ['per-','贯穿；全部；到处'],
  ['pre-','预先；在前'],
  ['pro-','向前；提前'],
  ['re-','返回；再次'],
  ['se-','分开；离开'],
  ['sub-','在下；下面'],
  ['trans-','越过；转变；转移'],
];

// ---------- 词根：词根头词 → 归并的词族（按词根本义） ----------
const ROOT_FAM = {
  // 做 fac/fect/fig/fict...
  'effect':'做','efficacy':'做','effection':'做','fac':'做','fact':'做','faction':'做',
  'fash':'做','fashion':'做','feas':'做','feat':'做','fict':'做','fig':'做',
  'affect':'做','affection':'做','confection':'做','infect':'做','disaffect':'做',
  'perfect':'做','profit':'做','suffice':'做','defeat':'做','facility':'做','facile':'做',
  // 引导 duct/duce
  'duct':'引导','conduct':'引导','induce':'引导','product':'引导','educate':'引导','educt':'引导',
  // 带 fer
  'fer':'带','fert':'带','fertile':'带','fertilize':'带','infer':'带','confer':'带',
  'defer':'带','deference':'带','differ':'带','differernt':'带','offer':'带','prefer':'带',
  'refer':'带','suffer':'带','transfer':'带','redeem':'带',
  // 水 aqu
  'aque':'水','aqui':'水',
  // 说 dict
  'addict':'说',
  // 神圣
  'sacri':'神圣',
  // 手
  'manu':'手',
  // 产生
  'genner':'产生',
};

const ROOT_ORDER = [
  ['做','做'],
  ['引导','引导'],
  ['带','带'],
  ['说','说'],
  ['水','水'],
  ['神圣','神圣'],
  ['手','手'],
  ['产生','产生'],
  ['其他','其他'],
];

// 解析一行（兼容 `1. **word**` 与 `- **word**`）
function parse(line) {
  const w = line.match(/^(?:\d+\.\s+|\-\s+)\*\*([^*]+)\*\*/);
  if (!w) return null;
  let word = w[1].replace(/\s+/g, ' ').trim();
  // 轻量 OCR 还原：去掉词内英文间的空格（c ooperation→cooperation，be nevolent→benevolent）
  word = word.replace(/([A-Za-z])\s(?=[A-Za-z])/g, '$1');
  // 还原"词性标记"（v./n./a./adj./adv.…）与其前单词之间的空格（affectv.→affect v.）
  word = word.replace(/([A-Za-z])\s*((?:adj|adv|prep|vt|vi|aux|int|num|pron|conj|v|n|a))\s*\.$/i, '$1 $2.');
  const rest0 = line.slice(w[0].length);
  let rest = rest0;
  let zh = '';
  let etym = '';
  const sup = rest.match(/<sup>\(([\s\S]*?)\)<\/sup>\s*$/);
  if (sup) {
    etym = sup[1].replace(/^[\s]+/g, '').trim();
    zh = rest.slice(0, rest.indexOf('<sup>')).trim().replace(/[\s\u3000]+$/g, '');
  }
  zh = zh.replace(/\s+$/g, '').trim();
  return { word, zh, etym };
}

const rows = [];
for (const raw of src.split(/\r?\n/)) {
  const line = raw.trim();
  const p = parse(line);
  if (p) rows.push(p);
}

// 首英文 token
function firstToken(etym) {
  if (!etym) return '';
  const k = etym.match(/[A-Za-z][A-Za-z'’-]*/);
  return k ? k[0].toLowerCase() : '';
}

// 决定分组
function decide(r) {
  const token = firstToken(r.etym);
  if (token && PRE_FAMILY[token]) return { type: 'prefix', fam: PRE_FAMILY[token], token };
  return { type: 'root', fam: ROOT_FAM[token] || '其他', token };
}

const groups = new Map();
for (const r of rows) {
  const d = decide(r);
  const key = d.type + '|' + d.fam;
  if (!groups.has(key)) groups.set(key, { fam: d.fam, type: d.type, list: [] });
  groups.get(key).list.push(r);
}

const prefixGroups = PRE_ORDER
  .map(([fam]) => groups.get(`prefix|${fam}`))
  .filter(Boolean);
const rootGroups = ROOT_ORDER
  .map(([fam]) => groups.get(`root|${fam}`))
  .filter(Boolean);

// ---------- 输出 ----------
const rr = [];
rr.push('# 词根词缀高频版（按词源分类整理）', '');
rr.push('> 词条按其构词词源归类：');
rr.push('> - **前缀**按同化变体归并为词族（如 ac- ~ at- 同属 ad-，col-/com-/con-/cor- 同属 co-），同族便于对比记忆；');
rr.push('> - **词根**把零散派生词按词根本义归并（如 fac/fact/fect/fig… 同属「做」，fer 及其变体同属「拿/带」），单条无从归并的收进「其他词根」。');
rr.push('');

// 目录
let anchor = 1;
const sec = [['前缀词族', prefixGroups], ['词根词族', rootGroups]];
function record(g) { g.anchor = `c${anchor++}`; }
for (const [, list] of sec) list.forEach(record);

rr.push('### 前缀词族', '');
for (const g of prefixGroups) rr.push(`- [前缀 ${g.fam}（${g.list.length}）](#${g.anchor})`);
rr.push('', '### 词根词族', '');
for (const g of rootGroups) rr.push(`- [词根 ${g.fam}（${g.list.length}）](#${g.anchor})`);
rr.push('', '---', '');

const preMean = new Map(PRE_ORDER);
const rootMean = new Map(ROOT_ORDER);
for (const [tag, list] of sec) {
  for (const g of list) {
    const meaning = tag === '前缀词族' ? preMean.get(g.fam) : rootMean.get(g.fam);
    const head = meaning && meaning !== g.fam ? `${g.fam}（${meaning}）` : g.fam;
    rr.push(`### <span id="${g.anchor}"></span>${tag==='前缀词族'?'前缀 ':'词根 '}${head} · ${g.list.length}`, '');
    for (const it of g.list) {
      let body = `- **${it.word}**`;
      if (it.zh) body += `　${it.zh}`;
      if (it.etym) body += `  <sup>(${it.etym})</sup>`;
      rr.push(body);
    }
    rr.push('');
  }
}

fs.writeFileSync('knowledge/词根词缀高频版.md', rr.join('\n'), 'utf8');
console.log('前缀组:', prefixGroups.length, ' 词根组:', rootGroups.length, ' 词条:', rows.length);
for (const g of prefixGroups) console.log(`  [前缀] ${g.fam}(${g.list.length})`);
for (const g of rootGroups) console.log(`  [词根] ${g.fam}(${g.list.length})`);