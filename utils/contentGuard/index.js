/**
 * 内容安全检查 · 对外接口
 *
 * 设计原则（改这个文件前先读）：
 *
 * ① **它永远不会抛错**。检查失败一律放行 —— 内容审核是附加能力，
 *    绝不能因为它挂了导致用户提交不了反馈。所以对外方法内部全部 try/catch，
 *    调用方不需要（也不应该）再包一层。这一点由模块自己保证，不靠调用方自觉。
 *
 * ② **P0 是"观察模式"**：配置里渠道 `mode: 'observe'` 时，`guard()` 只记日志、
 *    原样返回文本。等攒够真实命中数据再逐渠道切 `enforce`。
 *
 * ③ **词表在内存里**：首次调用时加载并建 AC 自动机，之后常驻。
 *    改词表文件后调 `reload()` 重建（热更新，不用重启服务）。
 *
 * ④ 词表**不能通过任何 HTTP 接口暴露**。用户端连"查某个词是否违规"都不提供 ——
 *    那等于送他一本测试字典。
 */
const fs = require('node:fs');
const path = require('node:path');
const { normalize } = require('./normalize');
const ac = require('./automaton');
const cfg = require('../../config/content-guard');

const ROOT = path.join(__dirname, '..', '..');
/**
 * 词表目录。**抽成函数而不是常量**：验证脚本要把词表读写指到临时目录，
 * 免得测试把真实词表改坏（写入是这个模块里唯一有副作用的部分）。
 */
const cfgDir = () => path.join(ROOT, cfg.dir || 'config/content-guard');

/** 级别从松到紧 */
const LEVEL_RANK = { log: 0, mask: 1, review: 2, block: 3 };
const MASK = '***';
const EMPTY = { matched: false, level: null, hits: [], norm: null };

let compiled = null;

/**
 * 短词护栏：防误伤最有效的一条。
 * 1 字词误伤率极高（"杀"在"杀掉这段冗余代码"里是清白的），词表里写了高档也不认。
 */
function applyShortGuard(level, wordLen) {
  const safe = LEVEL_RANK[level] === undefined ? 'log' : level;
  if (!cfg.shortWordGuard) return safe;
  const cap = wordLen === 1 ? 'log' : (wordLen === 2 ? 'mask' : null);
  if (!cap) return safe;
  return LEVEL_RANK[safe] > LEVEL_RANK[cap] ? cap : safe;
}

/** 读全部词表文件。格式：一行一条，`词` 或 `词<TAB>级别`；`#` 注释；空行忽略 */
function loadWords() {
  const entries = [];
  const perCategory = {};
  for (const [cat, c] of Object.entries(cfg.categories || {})) {
    // 每个分类读**两个**文件：`file` 由导入脚本整份生成，`extra` 由后台/手工维护、
    // 导入脚本不碰 —— 分开之后"机器管的"和"人管的"互不覆盖（见 config 里的说明）。
    let n = 0;
    for (const name of [c.file, c.extra]) {
      if (!name) continue;
      let raw = '';
      try {
        raw = fs.readFileSync(path.join(cfgDir(), name), 'utf8');
      } catch (_) {
        continue;   // 不存在不是错误：extra 是按需创建的
      }
      for (const line of raw.split(/\r?\n/)) {
        const row = line.trim();
        if (!row || row.startsWith('#')) continue;
        const [w, lv] = row.split('\t');
        // ⚠️ 词表里也统一归一化一次（幂等）：保证"文件里写的词"和"运行时要匹配的形态"一致
        const word = normalize((w || '').trim()).text;
        if (!word) continue;
        const level = applyShortGuard(String(lv || c.level || 'log').trim().toLowerCase(), [...word].length);
        entries.push({ word, raw: (w || '').trim(), level, category: cat });
        n += 1;
      }
    }
    perCategory[cat] = n;
  }
  return { entries, perCategory };
}

/** 懒加载 + 缓存。同一词出现在多个分类时保留**更严格**的那条 */
function ensure() {
  if (compiled) return compiled;
  const { entries, perCategory } = loadWords();
  const byWord = new Map();
  for (const it of entries) {
    const prev = byWord.get(it.word);
    if (!prev || LEVEL_RANK[it.level] > LEVEL_RANK[prev.level]) byWord.set(it.word, it);
  }
  const words = [...byWord.keys()];
  compiled = {
    automaton: ac.build(words),
    byWord,
    perCategory,
    wordCount: words.length,
    loadedAt: Date.now(),
  };
  return compiled;
}

/** 热更新：重建自动机（改完词表文件调一次即可，不用重启） */
function reload() {
  compiled = null;
  const a = ensure();
  return { wordCount: a.wordCount, categories: a.perCategory };
}

/**
 * 检查一段文本。
 * @param {*} text
 * @param {{ channel?: string }} [opts]
 * @returns {{ matched: boolean, level: string|null, hits: Array, norm: object|null }}
 */
function check(text, opts = {}) {
  try {
    if (!cfg.enabled) return EMPTY;
    const src = String(text == null ? '' : text);
    if (!src) return EMPTY;

    const norm = normalize(src);
    if (!norm.text) return EMPTY;

    const a = ensure();
    const raw = ac.match(a.automaton, norm.text);
    if (!raw.length) return EMPTY;

    const channel = opts.channel || 'default';
    const chCfg = (cfg.channels && cfg.channels[channel]) || (cfg.channels && cfg.channels.default) || {};
    const maxLevel = chCfg.maxLevel || 'log';

    const hits = [];
    let level = 'log';
    for (const h of raw) {
      const meta = a.byWord.get(h.word);
      if (!meta) continue;
      // 渠道上限：超出的一律压到上限（"只有自己看"的地方不该按最严处理）
      const lv = LEVEL_RANK[meta.level] > LEVEL_RANK[maxLevel] ? maxLevel : meta.level;
      if (LEVEL_RANK[lv] > LEVEL_RANK[level]) level = lv;
      hits.push({
        word: meta.raw || h.word, category: meta.category, level: lv, start: h.start, end: h.end,
      });
    }
    if (!hits.length) return EMPTY;
    return { matched: true, level, hits, norm, channel };
  } catch (e) {
    console.warn('[contentGuard] check 失败，按未命中放行：', e && e.message);
    return EMPTY;
  }
}

/** 该不该拦、该不该改。observe 模式下永远返回 allow */
function decide(hit, channel) {
  try {
    if (!hit || !hit.matched) return 'allow';
    const key = channel || hit.channel || 'default';
    const chCfg = (cfg.channels && cfg.channels[key]) || (cfg.channels && cfg.channels.default) || {};
    if (chCfg.mode !== 'enforce') return 'allow';   // P0：只观察
    if (hit.level === 'block') return 'block';
    if (hit.level === 'mask') return 'mask';
    // review / log 都不改内容（review 需要待审队列，P2 再做）
    return 'allow';
  } catch (_) {
    return 'allow';
  }
}

/**
 * 打码：把命中的原串片段换成 ***。
 * ⚠️ 关键是 `posMap` —— 归一化去掉干扰符之后下标已经错开，
 *    必须映射回原串再替换，否则会改到别的字上（这是本模块最容易错的地方）。
 * 从后往前替换，避免前面替换导致后面下标位移。
 */
function applyMask(text, hit) {
  try {
    if (!hit || !hit.matched || !hit.norm) return text;
    const { posMap, kept } = hit.norm;
    if (!posMap || !kept || !kept.length) return text;

    const spans = [];
    for (const h of hit.hits) {
      const s = h.start; const e = h.end;
      if (s < 0 || e <= s || e > kept.length) continue;
      spans.push([posMap[s], posMap[e - 1] + kept[e - 1].length]);
    }
    if (!spans.length) return text;

    spans.sort((a, b) => a[0] - b[0]);
    const merged = [spans[0]];
    for (let i = 1; i < spans.length; i += 1) {
      const last = merged[merged.length - 1];
      if (spans[i][0] <= last[1]) last[1] = Math.max(last[1], spans[i][1]);
      else merged.push(spans[i]);
    }

    let out = text;
    for (let i = merged.length - 1; i >= 0; i -= 1) {
      out = out.slice(0, merged[i][0]) + MASK + out.slice(merged[i][1]);
    }
    return out;
  } catch (e) {
    console.warn('[contentGuard] applyMask 失败，返回原文：', e && e.message);
    return text;
  }
}

/** 取命中词附近 ±15 字的片段（日志**不存全文**，只存片段，少一份泄露面） */
function excerptOf(text, hit) {
  const src = String(text == null ? '' : text);
  try {
    const { posMap, kept } = (hit && hit.norm) || {};
    const first = hit && hit.hits && hit.hits[0];
    if (!first || !posMap || !kept || !kept.length) return src.slice(0, 60);
    const s = Math.max(0, first.start);
    const e = Math.min(kept.length - 1, first.end - 1);
    if (e < s) return src.slice(0, 60);
    const os = posMap[s];
    const oe = posMap[e] + kept[e].length;
    const a = Math.max(0, os - 15);
    const b = Math.min(src.length, oe + 15);
    return `${a > 0 ? '…' : ''}${src.slice(a, b)}${b < src.length ? '…' : ''}`;
  } catch (_) {
    return src.slice(0, 60);
  }
}

/**
 * 落命中日志（JSON Lines，按天分文件）。
 * ⚠️ 日志含**命中词和用户原文片段**，属于敏感数据，别外传、别放进静态目录。
 */
function record(info) {
  try {
    if (!cfg.logEnabled) return;
    const { channel, username, text, hit, action } = info || {};
    const line = {
      at: Date.now(),
      channel: channel || (hit && hit.channel) || 'unknown',
      username: username || null,
      level: hit ? hit.level : null,
      action: action || 'observe',
      hits: hit && hit.hits ? hit.hits.map((h) => `${h.category}:${h.word}`) : [],
      excerpt: hit ? excerptOf(text, hit) : null,
    };
    const dir = path.join(ROOT, cfg.logDir);
    fs.mkdirSync(dir, { recursive: true });
    const d = new Date();
    const p2 = (n) => String(n).padStart(2, '0');
    const file = path.join(dir, `hits-${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}.jsonl`);
    fs.appendFileSync(file, `${JSON.stringify(line)}\n`, 'utf8');
  } catch (e) {
    // 日志失败绝不能影响业务
    console.warn('[contentGuard] 日志写入失败：', e && e.message);
  }
}

/**
 * 业务路由用的一句话版本：检查 → 记日志 → 返回该怎么处理。
 * **永不抛错。**
 *
 * ⚠️ 返回值**必须带 `matched`**：`action` 在 observe 模式下永远是 `allow`，
 *    光看它区分不出"没命中"和"命中了但被允许"（2026-10-10 踩过）。
 * @returns {{ action: 'allow'|'mask'|'block', text: string, level: string|null,
 *             hits: Array, matched: boolean }}
 */
function guard(text, opts = {}) {
  try {
    const hit = check(text, opts);
    if (!hit.matched) {
      return { action: 'allow', text, level: null, hits: [], matched: false };
    }
    const action = decide(hit, opts.channel);
    const out = action === 'mask' ? applyMask(text, hit) : text;
    record({
      channel: opts.channel, username: opts.username, text, hit, action,
    });
    return {
      action, text: out, level: hit.level, hits: hit.hits, matched: true,
    };
  } catch (e) {
    console.warn('[contentGuard] guard 失败，放行：', e && e.message);
    return { action: 'allow', text, level: null, hits: [], matched: false };
  }
}

/** 词表统计（后台/自检用） */
function stats() {
  try {
    const a = ensure();
    return {
      enabled: cfg.enabled,
      wordCount: a.wordCount,
      categories: a.perCategory,
      loadedAt: a.loadedAt,
      guard: cfg.shortWordGuard,
      channels: Object.fromEntries(Object.entries(cfg.channels || {})
        .map(([k, v]) => [k, `${v.mode}/${v.maxLevel}`])),
    };
  } catch (e) {
    return { error: e && e.message };
  }
}

/**
 * 覆盖写一个词表文件：**先备份、再原子替换**（写临时文件 + rename）。
 * 为什么不能直接 `writeFileSync` 覆盖：写到一半进程挂了就是"词表残缺"，
 * 而残缺的词表会让检查**静默失灵**（不报错，只是漏词）—— 这类文件必须原子写。
 * 备份落在 `data/content-guard/backup/`（在 data/ 下，不会被 git 提交、也不会被 HTTP 访问）。
 */
function writeFileAtomic(file, content) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (fs.existsSync(file)) {
      const bdir = path.join(ROOT, cfg.logDir, 'backup');
      fs.mkdirSync(bdir, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      fs.copyFileSync(file, path.join(bdir, `${path.basename(file)}.${stamp}`));
    }
    const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
    fs.writeFileSync(tmp, content, 'utf8');
    fs.renameSync(tmp, file);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: `写入失败：${e && e.message}` };
  }
}

/**
 * 改一个分类的词表（增/改/批量都走它）：读 → 改内存 → 排序重建 → 原子写 → reload。
 *
 * ⚠️ **只改 `extra` 文件（人管的），绝不碰 `file`（导入脚本生成的）** ——
 *    否则下次重跑 `import-lexicon.cjs` 会把后台加的词整份冲掉。
 *    重建时保留 `#` 注释行，其余按词排序。
 */
function mutateCategory(cat, mutator) {
  const c = cfg.categories[cat];
  if (!c) return { ok: false, error: `分类「${cat}」不存在` };
  try {
    const name = c.extra || `${cat}-extra.txt`;
    const file = path.join(cfgDir(), name);
    const existing = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    const comments = [];
    const rows = new Map();
    for (const line of existing.split('\n')) {
      const row = line.trim();
      if (!row) continue;
      if (row.startsWith('#')) { comments.push(row); continue; }
      const [w, lv] = row.split('\t');
      const key = normalize((w || '').trim()).text;
      if (!key) continue;
      rows.set(key, {
        raw: (w || '').trim(),
        level: String(lv || c.level || 'log').trim().toLowerCase(),
      });
    }

    const res = mutator(rows, c);
    if (!res || res.ok !== true) return res || { ok: false, error: '内部错误' };

    const body = [...rows.entries()]
      .sort((a, b) => (a[0] < b[0] ? -1 : 1))
      .map(([, v]) => `${v.raw}\t${v.level}`);
    const head = comments.length ? comments : [
      `# ${cat} · **人工维护**的词表（后台「添加词条」写的就是这里）`,
      '# 与同名的主词表分开：主词表由 scripts/import-lexicon.cjs 整份生成，重跑会覆盖；',
      '# 这个文件导入脚本不碰，所以手工加的词不会丢。',
      '# 格式：词<TAB>级别（log|mask|review|block）。',
    ];
    const w = writeFileAtomic(file, `${[...head, '', ...body, ''].join('\n')}`);
    if (!w.ok) return w;
    reload();
    return {
      ...res, total: rows.size, category: cat, file: name,
    };
  } catch (e) {
    return { ok: false, error: e && e.message };
  }
}

/**
 * 新增 / 修改一个词。
 * ⚠️ 目标级别被**短词护栏**压低时，返回里带 `downgraded: true` 与 `wantLevel` ——
 *    必须如实告诉调用方，否则用户以为设了 block、实际只是 log（这就是误伤/漏拦的来源）。
 */
function addWord(input = {}) {
  const raw = String(input.word || '').trim();
  if (!raw) return { ok: false, error: '词不能为空' };
  const len = [...raw].length;
  if (len > 30) return { ok: false, error: `词太长（${len} 字）—— 超过 30 字基本是误粘贴了正文` };

  const cat = cfg.categories[input.category] ? input.category : null;
  if (!cat) return { ok: false, error: '请选择分类' };

  const key = normalize(raw).text;
  if (!key) return { ok: false, error: '归一化后为空（只有标点或空白）' };

  const want = String(input.level || cfg.categories[cat].level || 'log').trim().toLowerCase();
  const wantSafe = LEVEL_RANK[want] === undefined ? 'log' : want;
  const applied = applyShortGuard(wantSafe, [...key].length);

  // 已在别的分类 → 不重复加。同一个词散在两个文件里，会让"它到底算哪一类"变模糊
  const exist = ensure().byWord.get(key);
  if (exist && exist.category !== cat) {
    return {
      ok: false,
      error: `该词已存在于「${exist.category}」（级别 ${exist.level}），请先在那儿删掉再添加`,
    };
  }

  const res = mutateCategory(cat, (rows) => {
    rows.set(key, { raw, level: applied });
    return { ok: true };
  });
  if (!res.ok) return res;
  return {
    ok: true,
    action: exist ? 'updated' : 'added',
    word: raw,
    category: cat,
    level: applied,
    wantLevel: wantSafe,
    downgraded: applied !== wantSafe,
    total: res.total,
  };
}

/**
 * 把词记进 `_exclude.txt`（导入脚本会读它并跳过）。
 * 这是"永久排除导入词"的机制 —— 光删文件没用，下次重跑导入就回来了。
 */
function addToExclude(key, raw) {
  try {
    const file = path.join(cfgDir(), '_exclude.txt');
    const cur = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    const dup = cur.split('\n').some((l) => {
      const t = l.trim();
      return t && !t.startsWith('#') && normalize(t.split('\t')[0]).text === key;
    });
    if (dup) return;
    const head = cur.trim() ? '' : '# 排除名单：这些词**永不导入**。\n'
      + '# 通常是"导入生成的词被后台删掉"之后自动记进来的，也可以手写。一行一个。\n\n';
    fs.appendFileSync(file, `${head}${raw}\n`, 'utf8');
  } catch (e) {
    console.warn('[contentGuard] 写 _exclude.txt 失败：', e && e.message);
  }
}

/**
 * 删除一个词。跨所有分类的**两个文件**（`file` 与 `extra`）都查、都删。
 *
 * ⚠️ 如果词来自**导入生成**的主词表，光删文件不够 —— 下次重跑 `import-lexicon.cjs`
 *    会把它整份恢复。所以同时记进 `_exclude.txt`，导入脚本会读它并跳过。
 *    这才是"永久排除"。
 */
function removeWord(input = {}) {
  const raw = String(input.word || '').trim();
  if (!raw) return { ok: false, error: '词不能为空' };
  const key = normalize(raw).text;
  if (!key) return { ok: false, error: '归一化后为空' };

  const removedFrom = [];
  let fromGenerated = false;
  for (const [cat, c] of Object.entries(cfg.categories)) {
    for (const [kind, name] of [['extra', c.extra], ['导入生成', c.file]]) {
      if (!name) continue;
      const file = path.join(cfgDir(), name);
      if (!fs.existsSync(file)) continue;
      const kept = [];
      let hit = 0;
      for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
        const row = line.trim();
        if (row && !row.startsWith('#')) {
          const w = normalize(row.split('\t')[0].trim()).text;
          if (w === key) { hit += 1; continue; }
        }
        kept.push(line);
      }
      if (hit) {
        const w = writeFileAtomic(file, kept.join('\n'));
        if (!w.ok) return w;
        removedFrom.push(`${cat}（${kind}）`);
        if (kind === '导入生成') fromGenerated = true;
      }
    }
  }
  if (!removedFrom.length) return { ok: false, error: '词表里没有这个词' };

  if (fromGenerated) addToExclude(key, raw);
  reload();
  return {
    ok: true,
    action: 'removed',
    word: raw,
    removedFrom,
    excluded: fromGenerated,
    note: fromGenerated ? '已记入 _exclude.txt，重跑导入也不会再出现' : null,
  };
}

/**
 * 批量导入。每行 `词` 或 `词<分隔>级别`（Tab / 逗号 / 中文逗号）。
 * 一次处理完再写文件 —— 逐行调 addWord 会写 N 次文件、reload N 次。
 */
function addWordsBulk(input = {}) {
  const cat = cfg.categories[input.category] ? input.category : null;
  if (!cat) return { ok: false, error: '请选择分类' };
  const defaultLevel = String(input.level || cfg.categories[cat].level || 'log').trim().toLowerCase();

  const lines = String(input.text || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  if (!lines.length) return { ok: false, error: '没有可导入的内容' };

  const parsed = [];
  let tooLong = 0;
  for (const line of lines) {
    if (line.startsWith('#')) continue;
    const parts = line.split(/[\t,，]/).map((s) => s.trim()).filter(Boolean);
    const w = parts[0];
    if (!w) continue;
    if ([...w].length > 30) { tooLong += 1; continue; }
    const lv = String(parts[1] || defaultLevel).toLowerCase();
    parsed.push({ w, lv: LEVEL_RANK[lv] === undefined ? defaultLevel : lv });
  }
  if (!parsed.length) return { ok: false, error: '没有有效的词' };

  let added = 0; let updated = 0; let downgraded = 0; let skipped = 0;
  const res = mutateCategory(cat, (rows) => {
    const existing = ensure().byWord;   // ⚠️ 这里是 reload 之前的快照，正好用来判断"别处有没有"
    for (const { w, lv } of parsed) {
      const key = normalize(w).text;
      if (!key) { skipped += 1; continue; }
      const elsewhere = existing.get(key);
      if (elsewhere && elsewhere.category !== cat) { skipped += 1; continue; }
      const applied = applyShortGuard(lv, [...key].length);
      if (applied !== lv) downgraded += 1;
      if (rows.has(key)) updated += 1; else added += 1;
      rows.set(key, { raw: w, level: applied });
    }
    return { ok: true };
  });
  if (!res.ok) return res;
  return {
    ok: true,
    action: 'bulk',
    category: cat,
    added,
    updated,
    skipped,
    downgraded,
    tooLong,
    total: res.total,
  };
}

/**
 * 列出词表（**后台专用**）。
 * ⚠️ 它返回的就是审核字典本身 —— 只能在挂了 `requireAdmin` 的路由里调用。
 */
function listWords(opts = {}) {
  try {
    const {
      category, keyword = '', level, limit = 100, offset = 0,
    } = opts;
    const a = ensure();
    let rows = [...a.byWord.values()];
    if (category) rows = rows.filter((r) => r.category === category);
    if (level) rows = rows.filter((r) => r.level === level);
    const kw = String(keyword || '').trim().toLowerCase();
    if (kw) {
      rows = rows.filter((r) => r.word.includes(kw) || String(r.raw || '').toLowerCase().includes(kw));
    }
    rows.sort((x, y) => (x.category === y.category
      ? (x.word < y.word ? -1 : 1)
      : (x.category < y.category ? -1 : 1)));
    const start = Math.max(0, Number(offset) || 0);
    const size = Math.max(1, Number(limit) || 100);
    return {
      total: rows.length,
      rows: rows.slice(start, start + size).map((r) => ({
        word: r.raw || r.word, level: r.level, category: r.category, len: [...r.word].length,
      })),
    };
  } catch (e) {
    return { total: 0, rows: [], error: e && e.message };
  }
}

/** 有命中记录的日期（倒序） */
function logDates() {
  try {
    const dir = path.join(ROOT, cfg.logDir);
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir)
      .filter((f) => /^hits-\d{4}-\d{2}-\d{2}\.jsonl$/.test(f))
      .map((f) => f.slice(5, -6))
      .sort()
      .reverse();
  } catch (_) {
    return [];
  }
}

function summarize(rows) {
  const byChannel = {};
  const byWord = {};
  for (const r of rows || []) {
    byChannel[r.channel] = (byChannel[r.channel] || 0) + 1;
    for (const h of r.hits || []) byWord[h] = (byWord[h] || 0) + 1;
  }
  return {
    byChannel,
    topWords: Object.entries(byWord).sort((a, b) => b[1] - a[1]).slice(0, 20),
  };
}

/**
 * 读命中记录（**后台专用**）。不传 date 就是最新一天。
 * ⚠️ 记录里含**用户原文片段**（命中词 ±15 字）—— 敏感数据，只在挂 requireAdmin 的路由里返回。
 * 注意：文本本身很短时（< 31 字），"片段"会等于全文，这是设计的必然结果。
 */
function readHits(opts = {}) {
  try {
    const {
      date, channel, limit = 100, offset = 0,
    } = opts;
    const dates = logDates();
    const day = date || dates[0];
    if (!day) return { total: 0, rows: [], dates: [], day: null, summary: summarize([]) };
    const file = path.join(ROOT, cfg.logDir, `hits-${day}.jsonl`);
    if (!fs.existsSync(file)) {
      return { total: 0, rows: [], dates, day, summary: summarize([]) };
    }
    const rows = [];
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try { rows.push(JSON.parse(line)); } catch (_) { /* 坏行跳过，别让一条脏数据打挂后台 */ }
    }
    const filtered = channel ? rows.filter((r) => r.channel === channel) : rows;
    const summary = summarize(filtered);       // 统计基于**过滤后的全量**，不是当前页
    filtered.reverse();                        // 最新的在前
    const start = Math.max(0, Number(offset) || 0);
    const size = Math.max(1, Number(limit) || 100);
    return {
      total: filtered.length,
      rows: filtered.slice(start, start + size),
      dates,
      day,
      summary,
    };
  } catch (e) {
    return {
      total: 0, rows: [], dates: [], day: null, summary: summarize([]), error: e && e.message,
    };
  }
}

module.exports = {
  guard,
  check,
  decide,
  applyMask,
  record,
  reload,
  stats,
  excerptOf,
  listWords,
  readHits,
  logDates,
  addWord,
  removeWord,
  addWordsBulk,
  LEVEL_RANK,
};
