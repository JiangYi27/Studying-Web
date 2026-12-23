/**
 * 把「主题注入」从 Behavior 改成显式调用（默认 dry-run，加 --apply 才落盘）
 *
 * 背景：Behavior 那条路不生效 —— Page 构造器的 behaviors 里，
 * 顶层写的页面生命周期会被静默忽略（详见 utils/theme.js 里 attach() 的注释）。
 * 结果就是「只有手动 setData 过的那一页能变色」。
 *
 * 每个页面做四件事：
 *   1. 删掉 `const themeBehavior = require('../../behaviors/theme');`
 *   2. 删掉 `behaviors: [themeBehavior],`
 *   3. 确保有 `const theme = require('../../utils/theme');`
 *   4. 在 onLoad 与 onShow 的函数体第一行插 `theme.attach(this);`
 *      （页面没有 onShow 就在 onLoad 块之后补一个）
 */
const fs = require('fs');
const path = require('path');

const APPLY = process.argv.includes('--apply');
const MP = path.join(__dirname, '..', 'miniprogram');
const PAGES = fs.readdirSync(path.join(MP, 'pages')).filter((p) => p !== 'login');

/** 从某个索引处的 `{` 开始，找到配对的 `}`（跳过字符串与注释，够用即可） */
function matchBrace(src, openIdx) {
  let depth = 0;
  for (let i = openIdx; i < src.length; i++) {
    const c = src[i];
    if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** 在形如 `  onLoad(...) {` 的方法体第一行插入一行 */
function inject(src, method, line, indent) {
  const re = new RegExp('^[ \\t]*' + method + '\\([^)]*\\)[ \\t]*\\{', 'm');
  const m = re.exec(src);
  if (!m) return null;
  const openIdx = m.index + m[0].length - 1;
  const nl = src.indexOf('\n', openIdx);
  if (nl < 0) return null;
  return src.slice(0, nl + 1) + indent + line + '\n' + src.slice(nl + 1);
}

const log = [];
let failures = 0;

for (const p of PAGES) {
  const file = path.join(MP, 'pages', p, 'index.js');
  let src = fs.readFileSync(file, 'utf8');
  const before = src;

  // 1. 删 behavior 的 require
  src = src.replace(/^[ \t]*const themeBehavior = require\([^)]*behaviors\/theme[^)]*\);[ \t]*\n/m, '');

  // 2. 删 behaviors 声明
  src = src.replace(/^[ \t]*behaviors: \[themeBehavior\],[ \t]*\n(\s*\n)?/m, '');

  // 3. 确保有 theme 的 require（插到最后一个 require 之后）
  if (!/require\([^)]*utils\/theme[^)]*\)/.test(src)) {
    const reqs = [...src.matchAll(/^const .*require\(.*\);[ \t]*\n/gm)];
    if (!reqs.length) { log.push('✗ ' + p + '：找不到 require，需人工'); failures++; continue; }
    const last = reqs[reqs.length - 1];
    const at = last.index + last[0].length;
    src = src.slice(0, at) + "const theme = require('../../utils/theme');\n" + src.slice(at);
  }

  // 4. onLoad 注入
  const NL = '    theme.attach(this);';
  const afterLoad = inject(src, 'onLoad', NL, '    ');
  if (!afterLoad) { log.push('✗ ' + p + '：onLoad 没命中，需人工'); failures++; continue; }
  src = afterLoad;

  // 5. onShow：有就注入，没有就补一个（补在 onLoad 块之后）
  const hasShow = /^[ \t]*onShow\([^)]*\)[ \t]*\{/m.test(src);
  if (hasShow) {
    const afterShow = inject(src, 'onShow', NL, '    ');
    if (!afterShow) { log.push('✗ ' + p + '：onShow 没命中，需人工'); failures++; continue; }
    src = afterShow;
  } else {
    const re = /^([ \t]*)onLoad\([^)]*\)[ \t]*\{/m;
    const m = re.exec(src);
    const openIdx = m.index + m[0].length - 1;
    const closeIdx = matchBrace(src, openIdx);
    if (closeIdx < 0) { log.push('✗ ' + p + '：onLoad 括号没配平'); failures++; continue; }
    // 定位 onLoad 块结束那一整行
    let end = src.indexOf('\n', closeIdx);
    if (end < 0) end = src.length;
    // 结尾可能带逗号：onLoad(){...},
    const rest = src.slice(closeIdx, end);
    const insertAt = rest.indexOf(',') >= 0 ? closeIdx + rest.indexOf(',') + 1 : end;
    const pad = m[1];
    const newShow = '\n\n' + pad + 'onShow() {\n' + pad + '  // 返回本页时刷新主题（在设置页改完主题后切回来）\n' + pad + '  theme.attach(this);\n' + pad + '},';
    src = src.slice(0, insertAt) + newShow + src.slice(insertAt);
  }

  if (src === before) { log.push('· ' + p + '：无变化（可能已迁移过）'); continue; }

  const n = (src.match(/theme\.attach\(this\)/g) || []).length;
  log.push('✓ ' + p + '：注入 ' + n + ' 处' + (hasShow ? '' : '（新补了 onShow）'));
  if (APPLY) fs.writeFileSync(file, src, 'utf8');
}

console.log(APPLY ? '===== 落盘 =====' : '===== DRY-RUN（加 --apply 落盘）=====');
log.forEach((l) => console.log(l));
console.log('\n失败 ' + failures + ' 个');
