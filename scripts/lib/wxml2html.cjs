/**
 * 极简 WXML → HTML 转写器（仅用于预览渲染，不是通用实现）
 *
 * 为什么要它：本项目没有通用的小程序预览工具链（`.workbuddy/` 下只剩 memory），
 * 而"手抄一份近似 HTML 再截图"是自欺 —— 图跟代码不是一回事。
 * 有了它，渲染台可以直接读**页面真实的 .wxml 片段**，图 = 实现。
 *
 * 覆盖范围（只做本项目用到的子集，够用即止）：
 *   · 标签映射 view→div / text→span / image→img（带 src 与 mode→object-fit）
 *   · {{ }} 插值（走 with 作用域求值）、内联 style 也插值
 *   · wx:if / wx:else（wx:elif 未实现，本项目没用到）
 *   · wx:for / wx:for-item / wx:for-index（支持与 wx:if 同元素，for 在外 if 在内）
 *   · 注释、自闭合标签
 *   · 其余属性（bind* / catch* / hover-* / data-* / mode）一律丢弃
 *
 * 已知坑（都踩过，别再踩）：
 *   1. 闭标签必须按**开标签时的 tag** 闭合。`<text>`→`<span>` 若只补 `</div>`，
 *      浏览器会在遇到下一个块级元素时把 span 自动截断 → 「span 里套 div」→ flex 塌掉，
 *      表现是"卡片被压窄"，极易误判成 CSS 写坏了。
 *   2. 自闭合标签（`<image wx:if/>`）没有闭标签来还 hidden 计数，
 *      对它 hidden++ 会把之后所有内容整段丢掉；而且 show 为假时**不能**输出开标签，
 *      否则截图里是个破图图标，看起来像"数据没传进来"。
 *   3. 类名交叉核对只能用 `(?<![\w-])class=` 匹配 —— 否则 `hover-class="x"`
 *      也会被匹配进来，而 hover-class 在预览里根本不渲染，会变成永远消不掉的假报警。
 */

function evalExpr(expr, scope) {
  try {
    return new Function('__s', 'with (__s) { return (' + expr + '); }')(scope);
  } catch (e) {
    return '';
  }
}

function interpolate(str, scope) {
  if (str.indexOf('{{') < 0) return str;
  return str.replace(/\{\{([\s\S]*?)\}\}/g, (_, e) => {
    const v = evalExpr(e.trim(), scope);
    return v === undefined || v === null || v === false ? '' : String(v);
  });
}

/** 标签映射。block / template 是外壳，不产出标签 */
const TAG_MAP = { view: 'div', text: 'span', image: 'img', block: null };

/** 生成一个开标签（属性插值 + image 的 src/mode 特判） */
function openTag(name, attrs, scope) {
  const tag = TAG_MAP[name];
  if (!tag) return '';
  const cls = attrs['class'] ? interpolate(attrs['class'], scope) : '';
  let style = attrs['style'] ? interpolate(attrs['style'], scope) : '';
  let extra = '';
  if (tag === 'img') {
    extra = ' src="' + interpolate(attrs.src || '', scope) + '"';
    if (attrs.mode === 'aspectFill') style += ';object-fit:cover';
    else if (attrs.mode === 'aspectFit') style += ';object-fit:contain';
  }
  return '<' + tag + (cls ? ' class="' + cls + '"' : '') + (style ? ' style="' + style + '"' : '') + extra + '>';
}

/** 找一个元素的匹配闭合标签位置。from = 开标签之后；返回 { start: 闭标签起点, after: 闭标签之后 } */
function findBlockEnd(src, from, name) {
  const re = new RegExp('<(/?)' + name + '(?=[\\s/>])', 'g');
  re.lastIndex = from;
  let depth = 0;
  let m;
  while ((m = re.exec(src))) {
    if (m[1] === '/') {
      if (depth === 0) {
        const gt = src.indexOf('>', m.index);
        return { start: m.index, after: gt < 0 ? src.length : gt + 1 };
      }
      depth--;
    } else {
      const gt = src.indexOf('>', m.index);
      const isSelf = gt >= 0 && /\/\s*$/.test(src.slice(m.index, gt));
      if (!isSelf) depth++;
    }
  }
  return { start: src.length, after: src.length };
}

function wxmlToHtml(src, scope) {
  let out = '';
  let i = 0;
  const stack = [];
  let hidden = 0;   // >0 = 当前处在一个 wx:if 为假的分支里，整段丢弃

  while (i < src.length) {
    const lt = src.indexOf('<', i);
    if (lt < 0) { out += hidden ? '' : interpolate(src.slice(i), scope); break; }
    if (!hidden) out += interpolate(src.slice(i, lt), scope);

    if (src.startsWith('<!--', lt)) {
      const end = src.indexOf('-->', lt);
      i = end < 0 ? src.length : end + 3;
      continue;
    }

    const gt = src.indexOf('>', lt);
    if (gt < 0) break;
    const raw = src.slice(lt + 1, gt);
    const selfClose = /\/$/.test(raw);
    const body = raw.replace(/\/$/, '').trim();
    const isClose = body.startsWith('/');
    const name = body.replace(/^\//, '').split(/[\s]/)[0];
    i = gt + 1;

    if (isClose) {
      const st = stack.pop();
      if (st && st.emitted) out += '</' + st.tag + '>';
      if (st && st.hide) hidden = Math.max(0, hidden - 1);
      continue;
    }

    const attrs = {};
    const re = /([a-zA-Z0-9:_-]+)\s*=\s*"([^"]*)"/g;
    let m;
    const attrStr = body.slice(name.length);
    while ((m = re.exec(attrStr))) attrs[m[1]] = m[2];

    // ---- wx:for：先展开，别进正常流程 ----
    // ⚠️ 展开时必须连**元素自身的开闭标签**一起产出，只渲染内层内容是错的：
    //    那个元素自己的 class（本项目里正是 `.th`）会整个消失，
    //    表现是"循环项的样式全没了"。这条是类名交叉核对抓出来的。
    // ⚠️ 自闭合标签（`<image wx:for="{{list}}" />`）**不能去找闭合标签**：
    //    它压根没有，findBlockEnd 会一路扫到文件尾，把后面所有内容整段吃掉。
    //    实测表现是"某个列表之后的内容全不见了"，同样由类名交叉核对发现。
    if (attrs['wx:for'] !== undefined) {
      const list = evalExpr(attrs['wx:for'].replace(/^\{\{|\}\}$/g, '').trim(), scope) || [];
      const itemName = attrs['wx:for-item'] || 'item';
      const idxName = attrs['wx:for-index'] || 'index';
      const ifExpr = attrs['wx:if'] !== undefined
        ? attrs['wx:if'].replace(/^\{\{|\}\}$/g, '').trim() : null;
      const tag = TAG_MAP[name];
      let acc = '';

      if (selfClose) {
        // 没有内层内容，重复产出开标签即可（i 已在开标签之后，不用跳）
        for (let k = 0; k < list.length; k++) {
          const child = Object.create(scope);
          child[itemName] = list[k];
          child[idxName] = k;
          if (ifExpr && !evalExpr(ifExpr, child)) continue;
          acc += openTag(name, attrs, child);
        }
        if (!hidden) out += acc;
        continue;
      }

      const end = findBlockEnd(src, i, name);
      const inner = src.slice(i, end.start);   // 内层内容（不含自身的开闭标签）
      for (let k = 0; k < list.length; k++) {
        const child = Object.create(scope);   // 原型链继承：with 能查到外层变量
        child[itemName] = list[k];
        child[idxName] = k;
        if (ifExpr && !evalExpr(ifExpr, child)) continue;
        const innerHtml = wxmlToHtml(inner, child);
        if (!tag) { acc += innerHtml; continue; }                       // block 外壳：只出内容
        acc += openTag(name, attrs, child) + innerHtml + '</' + tag + '>';
      }
      if (!hidden) out += acc;
      i = end.after;
      continue;
    }

    // ---- wx:if / wx:else ----
    let show = true;
    if (attrs['wx:if'] !== undefined) {
      show = !!evalExpr(attrs['wx:if'].replace(/^\{\{|\}\}$/g, '').trim(), scope);
      stack.ifState = show;
    } else if (attrs['wx:else'] !== undefined) {
      show = stack.ifState === false;
    }

    const counted = !show && !selfClose;
    if (counted) hidden++;

    const tag = TAG_MAP[name];
    const emitted = !hidden && !!tag && show;
    if (!selfClose) stack.push({ tag: tag || 'frag', emitted: emitted, hide: counted });

    if (!emitted) continue;
    out += openTag(name, attrs, scope);
  }
  return out;
}

/** 类名交叉核对用：取源码里所有（真正会渲染的）class 值 */
const CLASS_RE = /(?<![\w-])class="([^"]*)"/g;

/** wxml 侧出现的类名（含 {{}} 插值后的结果） */
function classesInWxml(src, scope) {
  const set = new Set();
  let m;
  CLASS_RE.lastIndex = 0;
  while ((m = CLASS_RE.exec(src))) {
    interpolate(m[1], scope).split(/\s+/).filter(Boolean).forEach((c) => set.add(c));
  }
  return set;
}

/** HTML 侧出现的类名 */
function classesInHtml(html) {
  const set = new Set();
  let m;
  CLASS_RE.lastIndex = 0;
  while ((m = CLASS_RE.exec(html))) {
    m[1].split(/\s+/).filter(Boolean).forEach((c) => set.add(c));
  }
  return set;
}

module.exports = { evalExpr, interpolate, wxmlToHtml, findBlockEnd, classesInWxml, classesInHtml };
