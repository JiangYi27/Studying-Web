#!/usr/bin/env node
/**
 * 检查 Vue Options-API 组件的「模板引用 × setup() return 暴露面」是否对齐。
 *
 * 为什么需要它
 * ------------
 * options setup() 写法**没有编译期校验**。setup() 里 return 的符号漏了一个，
 * 模板拿到的就是 undefined —— 按钮点不动、列表渲染成空、图标不显示，
 * 而 `npm run build` 和 lint **全绿**，只有肉眼点一遍才能发现。
 * 项目里现在没有 eslint / vue-tsc，没有任何机器手段能兜住这件事。
 *
 * 做法
 * ----
 * 1. 用 @vue/compiler-sfc 解析 .vue，用 @vue/compiler-dom 把 <template> 编成 AST，
 *    走一遍收集所有「标识符引用」（跳过 v-for 的局部变量、字符串字面量、属性名）。
 * 2. 用 @babel/parser 解析 <script>，找到 `setup()` 里的 `return { ... }`，
 *    取出实际暴露的键名。
 * 3. 交叉比对：
 *    - 模板用了但 return 里没有 → **静默 undefined**（严重）
 *    - return 里有但模板没用   → 多余暴露（提示，可选清理）
 *
 * 用法
 * ----
 *   node tools/check-vue-expose.cjs <文件.vue>            单个文件
 *   node tools/check-vue-expose.cjs --all                 扫 frontend/src 下所有 .vue
 *   node tools/check-vue-expose.cjs <文件.vue> --verbose  额外列出「多余暴露」
 *
 * 退出码：发现静默 undefined 时为 1，否则为 0（可接进 npm script 当护栏）。
 */

const fs = require('fs');
const path = require('path');

// 这两个是 vite 的依赖，项目里已装（node_modules/@vue/compiler-sfc 等）
const { parse: parseSfc } = require('@vue/compiler-sfc');
const { baseParse, NodeTypes } = require('@vue/compiler-dom');
const babel = require('@babel/parser');

// 模板里出现但不是 setup() 暴露的标识符：HTML/SVG 标签、全局对象、内置组件
const JS_GLOBALS = new Set([
  'undefined', 'NaN', 'Infinity', 'Math', 'Number', 'String', 'Boolean', 'Array',
  'Object', 'Date', 'JSON', 'parseInt', 'parseFloat', 'isNaN', 'isFinite',
  'console', 'window', 'document', 'globalThis', 'Promise', 'Set', 'Map',
  'RegExp', 'Error', 'Symbol', 'BigInt', 'Intl', 'navigator', 'location',
  'localStorage', 'sessionStorage', 'fetch', 'setTimeout', 'setInterval',
  'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame',
]);

const KNOWN_GLOBALS = new Set([
  // JS 全局
  'true', 'false', 'null', 'undefined', 'NaN', 'Infinity',
  'Math', 'Number', 'String', 'Boolean', 'Array', 'Object', 'Date', 'JSON',
  'parseInt', 'parseFloat', 'isNaN', 'isFinite', 'console', 'window', 'document',
  // Vue 内置
  'component', 'slot', 'template', 'transition', 'transition-group',
  'keep-alive', 'teleport', 'suspense',
]);

// Vue 模板编译后会加的运行时辅助（不会出现在源码里，兜底用）
const COMPILER_HELPERS = new Set([
  '$event', // Vue 内置的事件对象
  'openBlock', 'createBlock', 'createElementBlock', 'createElementVNode',  'createVNode', 'createCommentVNode', 'createTextVNode', 'Fragment', 'Text',
  'withCtx', 'renderList', 'renderSlot', 'createSlots', 'toDisplayString',
  'normalizeClass', 'normalizeStyle', 'normalizeProps', 'guardReactiveProps',
  'resolveComponent', 'resolveDynamicComponent', 'withModifiers', 'withKeys',
  'vShow', 'vModelText', 'vModelCheckbox', 'vModelRadio', 'vModelSelect',
  'vModelDynamic', 'useCssVars', 'useCssModule', 'useAttrs', 'useSlots',
  'mergeProps', 'cloneVNode', 'isRef', 'unref', 'toHandlers', 'toHandlerKey',
  'toNumber', 'capitalize', 'camelize', 'hyphenate', 'looseEqual', 'looseIndexOf',
  'toRaw', 'markRaw', 'shallowRef', 'triggerRef', 'customRef', 'shallowReactive',
  'readonly', 'shallowReadonly', 'toRef', 'toRefs', 'computed', 'watch',
  'watchEffect', 'onMounted', 'onUpdated', 'onUnmounted', 'onBeforeMount',
  'onBeforeUpdate', 'onBeforeUnmount', 'onErrorCaptured', 'onActivated',
  'onDeactivated', 'onServerPrefetch', 'provide', 'inject', 'defineComponent',
  'defineAsyncComponent', 'h', 'nextTick', 'reactive', 'ref', 'effectScope',
  'getCurrentScope', 'onScopeDispose', 'setBlockTracking', 'openBlock',
  'createApp', 'createSSRApp', 'useModel', 'useTemplateRef',
]);

/**
 * 从表达式源码里收集标识符引用。
 * 用 babel 解析成 AST，只取「被读取的变量名」，跳过：
 *   - 对象属性名（{ a: b } 里的 a）
 *   - 成员访问的属性（x.y 里的 y）
 *   - 字符串/数字字面量
 *   - 局部声明（v-for 的 (item, i) in list）
 */
function collectIdents(code, locals, out) {
  if (!code || typeof code !== 'string') return;
  const trimmed = code.trim();
  if (!trimmed) return;

  // Vue 模板里允许写**多语句**表达式（如 `@click="status = f.key; page = 1"`）。
  // 直接包成 `(${code})` 会被 babel 当成逗号表达式而解析失败，
  // 退回正则提取就会把成员访问的属性名（`f.key` 的 `key`）也误当成引用。
  // 所以：单表达式用 `(...)`，含分号的多语句用 `{ ... }` 块。
  const isMultiStatement = /;/.test(trimmed.replace(/'[^']*'|"[^"]*"|`[^`]*`/g, ''));
  const wrapped = isMultiStatement ? `{\n${trimmed}\n}` : `(${trimmed})`;

  let ast;
  try {
    ast = babel.parse(wrapped, {
      sourceType: 'module',
      plugins: ['jsx'],
      errorRecovery: true,
    });
  } catch {
    // 仍解析不了（模板里偶尔有 babel 不认的写法）→ 退回宽松的正则提取。
    // ⚠️ 这个 fallback 会把成员访问的属性名也算进来（宁可多报不可漏报），
    //    所以出现可疑的短标识符时，先确认它是不是 fallback 造成的。
    const re = /\b([A-Za-z_$][\w$]*)\b/g;
    let m;
    while ((m = re.exec(trimmed))) {
      if (!locals.has(m[1]) && !KNOWN_GLOBALS.has(m[1])) out.add(m[1]);
    }
    return;
  }

  walkBabel(ast.program, locals, out);
}

function walkBabel(node, locals, out) {
  if (!node || typeof node !== 'object') return;

  if (Array.isArray(node)) {
    for (const n of node) walkBabel(n, locals, out);
    return;
  }

  switch (node.type) {
    case 'Identifier':
      if (!locals.has(node.name) && !KNOWN_GLOBALS.has(node.name)) out.add(node.name);
      return;

    case 'MemberExpression':
    case 'OptionalMemberExpression':
      // 只走 object（x.y 里的 y 是属性名，不是引用）
      walkBabel(node.object, locals, out);
      if (node.computed) walkBabel(node.property, locals, out);
      return;

    case 'ObjectProperty':
    case 'ObjectMethod':
    case 'ClassProperty':
    case 'ClassMethod':
      // 键名不算引用；简写 { foo } 的 value 是 Identifier，要算
      if (node.computed) walkBabel(node.key, locals, out);
      walkBabel(node.value, locals, out);
      return;

    case 'FunctionDeclaration':
    case 'FunctionExpression':
    case 'ArrowFunctionExpression': {
      const inner = new Set(locals);
      for (const p of node.params || []) collectPatternNames(p, inner);
      if (node.id && node.id.name) inner.add(node.id.name);
      walkBabel(node.body, inner, out);
      return;
    }

    case 'BlockStatement': {
      const inner = new Set(locals);
      for (const st of node.body || []) {
        if (st.type === 'VariableDeclaration') {
          for (const d of st.declarations || []) {
            walkBabel(d.init, inner, out);
            collectPatternNames(d.id, inner);
          }
        } else if (
          st.type === 'FunctionDeclaration' && st.id
        ) {
          inner.add(st.id.name);
          walkBabel(st.body, inner, out);
        } else {
          walkBabel(st, inner, out);
        }
      }
      return;
    }

    case 'CatchClause': {
      const inner = new Set(locals);
      if (node.param) collectPatternNames(node.param, inner);
      walkBabel(node.body, inner, out);
      return;
    }

    default:
      break;
  }

  for (const key of Object.keys(node)) {
    if (key === 'loc' || key === 'start' || key === 'end' || key === 'leadingComments'
      || key === 'trailingComments' || key === 'innerComments' || key === 'extra') continue;
    const v = node[key];
    if (v && typeof v === 'object') walkBabel(v, locals, out);
  }
}

function collectPatternNames(node, set) {
  if (!node || typeof node !== 'object') return;
  switch (node.type) {
    case 'Identifier':
      set.add(node.name);
      break;
    case 'ObjectPattern':
      for (const p of node.properties || []) {
        if (p.type === 'RestElement') collectPatternNames(p.argument, set);
        else collectPatternNames(p.value, set);
      }
      break;
    case 'ArrayPattern':
      for (const e of node.elements || []) collectPatternNames(e, set);
      break;
    case 'AssignmentPattern':
      collectPatternNames(node.left, set);
      break;
    case 'RestElement':
      collectPatternNames(node.argument, set);
      break;
    default:
      break;
  }
}

/**
 * 从入口文件读出 `app.config.globalProperties.xxx = ...` 注册的全局属性。
 *
 * ⚠️ 这一步**必须有**，否则会持续误报：
 * `main.js` 里挂了 `app.config.globalProperties.iconHref = iconHref`，
 * Options API 组件的模板可以直接用 `iconHref()`，**不需要**写进 setup() 的 return。
 * 不知道这件事的话，9 个页面都会被误报「iconHref 未暴露、静默 undefined」。
 *
 * 不硬编码而是真去读 —— 入口改了注册项，工具自动跟上。
 */
function readGlobalProperties(rootDir) {
  const globals = new Set();
  const candidates = [
    path.join(rootDir, 'frontend/src/main.js'),
    path.join(rootDir, 'frontend/src/pages/vocabulary/main.js'),
    path.join(rootDir, 'frontend/src/pages/admin/main.js'),
  ];
  for (const f of candidates) {
    if (!fs.existsSync(f)) continue;
    const src = fs.readFileSync(f, 'utf8');
    // 匹配 app.config.globalProperties.NAME = ...
    const re = /globalProperties\.([A-Za-z_$][\w$]*)\s*=/g;
    let m;
    while ((m = re.exec(src))) globals.add(m[1]);
  }
  return globals;
}

/**
 * 走模板 AST，收集标识符引用。
 * v-for / v-slot 会引入局部变量，用 locals 集合排除。
 */
function collectFromTemplate(ast, out) {
  function walk(nodes, locals) {
    for (const node of nodes || []) {
      if (!node) continue;

      // v-for="(item, i) in list" → item/i 是局部变量，list 是引用
      if (node.type === NodeTypes.ELEMENT) {
        // ⚠️ 必须**先**扫一遍 v-for / v-slot 把本元素的局部变量定下来，
        // 再解析其它 prop —— 因为 `v-for="w in words" :class="w.cls"` 里，
        // `:class` 用的是同一个 `w`，它必须在解析时就已经是局部变量。
        // （分两遍：先收集局部，再解析引用）
        let inner = new Set(locals);
        const directives = (node.props || []).filter((p) => p.type === NodeTypes.DIRECTIVE);

        for (const prop of directives) {
          if (prop.name === 'for' && prop.exp) {
            const content = prop.exp.content;
            const m = /^\s*\(([^)]*)\)\s+(?:in|of)\b/.exec(content)
              || /^\s*([\w$]+)\s+(?:in|of)\b/.exec(content);
            if (m) {
              for (const part of m[1].split(',')) {
                const nm = part.split('=')[0].trim().replace(/^[{[]|[}\]]$/g, '').trim();
                if (nm) inner.add(nm);
              }
            }
          } else if (prop.name === 'slot' && prop.exp) {
            const m = /\{([^}]*)\}/.exec(prop.exp.content);
            if (m) {
              for (const part of m[1].split(',')) {
                const nm = part.split(':')[0].split('=')[0].trim();
                if (nm) inner.add(nm);
              }
            }
          }
        }

        // 静态 `ref="xxx"` 的值是模板 ref 名（script 侧靠同名 ref() 接收），
        // 不来自 return 暴露面 —— 跳过，否则会误报「vocabNavEl 未暴露」。
        // 注意：只有**静态** ref 属性要跳过；`:ref="动态表达式"` 仍要检查。
        for (const prop of node.props || []) {
          if (prop.type === NodeTypes.ATTRIBUTE && prop.name === 'ref' && prop.value) {
            const content = prop.value.content;
            if (content) inner.add(content.trim());
          }
        }

        // 第二遍：解析引用。此时 inner 已包含本元素的全部局部变量。
        for (const prop of directives) {
          if (prop.name === 'for' && prop.exp) {
            // v-for 只解析 `in`/`of` **右侧**（被迭代的数据源）；
            // 左侧已全部是局部变量，不能当引用收走。
            // ⚠️ 不能把整个表达式丢进解析器 —— `in` 在 JS 里是运算符，
            // babel 会把 `g in bookGroups` 的两侧都当标识符。
            const content = prop.exp.content;
            const rhs = content.replace(/^\s*(\([^)]*\)|[\w$]+)\s+(?:in|of)\s+/, '');
            collectIdents(rhs, locals, out);
            continue;
          }

          if (prop.name === 'slot' && prop.exp) {
            collectIdents(prop.exp.content, locals, out);
            continue;
          }

          if (prop.exp) {
            // `key` / `ref` / `slot` 这类**特殊属性**的值不是普通的组件状态引用：
            //   :key="r.key"  → 成员访问的属性名（r 是局部变量，key 只是它的字段）
            //   ref="vocabNavEl" → 模板 ref 名字符串，script 侧靠同名 ref() 接收
            // 它们的标识符**不来自 setup() 的 return**，当成缺失会误报。
            const isSpecial = prop.name === 'bind' && prop.arg
              && prop.arg.type === NodeTypes.SIMPLE_EXPRESSION
              && (prop.arg.content === 'key' || prop.arg.content === 'ref');
            if (isSpecial) continue;
            collectIdents(prop.exp.content, inner, out);
          }
        }

        // 子节点用**本层**的 locals（v-for / v-slot 的局部变量在这里生效）。
        // 只在这里 walk 一次 —— 各 directive 分支不要再单独 walk，否则重复遍历。
        walk(node.children, inner);
        continue;
      }

      if (node.type === NodeTypes.INTERPOLATION) {
        collectIdents(node.content.content, locals, out);
        continue;
      }

      if (node.type === NodeTypes.COMPOUND_EXPRESSION) {
        for (const c of node.children || []) {
          if (typeof c === 'string') continue;
          if (c && c.type === NodeTypes.SIMPLE_EXPRESSION) collectIdents(c.content, locals, out);
          else walk([c], locals);
        }
        continue;
      }

      if (node.type === NodeTypes.TEXT) continue;

      if (node.children) walk(node.children, locals);
    }
  }
  walk(ast.children, new Set());
}

/** 收集解构模式里的所有绑定名（const { a, b: c } = ... / const [x, y] = ...）。 */
function collectPatternNames(node, out) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'Identifier') { out.add(node.name); return; }
  if (node.type === 'ObjectPattern') {
    for (const p of node.properties || []) {
      if (p.type === 'RestElement') collectPatternNames(p.argument, out);
      else collectPatternNames(p.value, out);
    }
    return;
  }
  if (node.type === 'ArrayPattern') {
    for (const el of node.elements || []) collectPatternNames(el, out);
    return;
  }
  if (node.type === 'AssignmentPattern') { collectPatternNames(node.left, out); return; }
  if (node.type === 'RestElement') { collectPatternNames(node.argument, out); return; }
}

/**
 * 收集整个 <script> 里声明过的名字（import / const / let / var / function / class）。
 * 用途：验证 setup() return 对象里的每个键**真的定义过**。
 * 为什么需要：options setup() 没有编译期校验，return 里写了个不存在的标识符
 * （典型成因：块注释漏了闭合的 `*\/`，把紧跟着的函数吞掉了）→ setup 直接抛
 * ReferenceError，整个组件挂掉、页面白屏，而构建与既有护栏全绿。
 */
function collectDeclared(ast) {
  const declared = new Set();
  function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const n of node) visit(n); return; }
    switch (node.type) {
      case 'ImportDeclaration':
        for (const s of node.specifiers || []) if (s.local) declared.add(s.local.name);
        return;
      case 'VariableDeclarator':
        collectPatternNames(node.id, declared);
        break;
      case 'FunctionDeclaration':
      case 'ClassDeclaration':
        if (node.id) declared.add(node.id.name);
        break;
      case 'CatchClause':
        if (node.param) collectPatternNames(node.param, declared);
        break;
      default:
        break;
    }
    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'start' || key === 'end' || key === 'extra') continue;
      const v = node[key];
      if (v && typeof v === 'object') visit(v);
    }
  }
  visit(ast.program);
  return declared;
}

/**
 * 找出 setup() 里的 return { ... }，返回暴露的键名集合。
 * 用 babel 定位：找到 ObjectMethod 名为 setup 的节点，取其 body 里顶层 ReturnStatement。
 * 同时校验每个键的取值标识符是否在 <script> 里声明过 → undeclared。
 */
function collectExposed(scriptContent) {
  const exposed = new Set();
  const undeclared = new Set();
  const swallowed = [];
  let ast;
  try {
    ast = babel.parse(scriptContent, {
      sourceType: 'module',
      plugins: ['jsx'],
      errorRecovery: true,
    });
  } catch (e) {
    return { exposed, undeclared, swallowed, error: '脚本解析失败：' + e.message };
  }

  // 块注释里出现「像代码的行」= 大概率是 /* 忘了写 */，把后面的声明吞了
  for (const c of ast.comments || []) {
    if (c.type !== 'CommentBlock') continue;
    const codeLines = c.value.split('\n').filter(
      (l) => /^\s*(async\s+)?function\s+\w+|^\s*(const|let|var)\s+\w+\s*=|^\s*return\s+|^\s*export\s+|^\s*class\s+\w+\s*\{|^\s*if\s*\(/.test(l)
    );
    if (codeLines.length) {
      swallowed.push({
        line: scriptContent.slice(0, c.start).split('\n').length,
        sample: codeLines[0].trim(),
      });
    }
  }

  const declared = collectDeclared(ast);

  function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const n of node) visit(n); return; }

    if (node.type === 'ObjectMethod' && node.key && node.key.name === 'setup') {
      for (const st of node.body.body || []) {
        if (st.type === 'ReturnStatement' && st.argument
          && st.argument.type === 'ObjectExpression') {
          for (const p of st.argument.properties || []) {
            if (p.type === 'ObjectProperty') {
              let keyName = null;
              if (p.key.type === 'Identifier') keyName = p.key.name;
              else if (p.key.type === 'StringLiteral') keyName = p.key.value;
              if (keyName) exposed.add(keyName);
              // 取值是标识符（含 shorthand）时，必须真的声明过
              if (!p.computed && p.value && p.value.type === 'Identifier') {
                const v = p.value.name;
                if (!declared.has(v) && !KNOWN_GLOBALS.has(v) && !JS_GLOBALS.has(v)) {
                  undeclared.add(keyName && keyName !== v ? `${keyName}（= ${v}）` : v);
                }
              }
            } else if (p.type === 'ObjectMethod' && p.key.type === 'Identifier') {
              exposed.add(p.key.name);
            } else if (p.type === 'SpreadElement') {
              exposed.add('...spread');
            }
          }
        }
      }
      return;
    }

    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'start' || key === 'end' || key === 'extra') continue;
      const v = node[key];
      if (v && typeof v === 'object') visit(v);
    }
  }
  visit(ast.program);
  return { exposed, undeclared, swallowed, error: null };
}

function checkFile(file, globalProps) {
  const src = fs.readFileSync(file, 'utf8');
  const { descriptor, errors } = parseSfc(src, { filename: file });

  if (errors && errors.length) {
    return { file, fatal: 'SFC 解析失败：' + errors[0].message };
  }
  if (!descriptor.template) {
    return { file, skipped: '无 <template>' };
  }
  if (!descriptor.script && !descriptor.scriptSetup) {
    return { file, skipped: '无 <script>' };
  }

  // <script setup> 不需要 return，天然对齐
  if (descriptor.scriptSetup) {
    return { file, skipped: '<script setup>（自动暴露，无需校验）' };
  }

  // 直接用 compiler-sfc 已经解析好的模板 AST。
  // ⚠️ 不要对 descriptor.template.content 再调一次 baseParse —— 模板里有未转义的
  //    `>`（如 `v-if="a > b"`）时，单独解析会报 "Element is missing end tag"，
  //    而 SFC 整体解析是好的（compiler-sfc 会正确处理 <template> 内的内容）。
  const ast = descriptor.template.ast;
  if (!ast) return { file, fatal: '模板 AST 缺失' };
  const used = new Set();
  collectFromTemplate(ast, used);

  const scriptContent = descriptor.script ? descriptor.script.content : '';
  const { exposed, undeclared, swallowed, error } = collectExposed(scriptContent);
  if (error) return { file, fatal: error };

  // 若 setup() 没有 return 对象（纯 <script> 无 setup），跳过
  if (exposed.size === 0) {
    return { file, skipped: 'setup() 无 return 对象（非 options setup 写法）' };
  }

  // 全局属性（app.config.globalProperties.xxx）模板可直接用，不需要写进 return
  const missing = [...used].filter(
    (n) => !exposed.has(n) && !COMPILER_HELPERS.has(n) && !globalProps.has(n)
  ).sort();

  const unused = [...exposed].filter((n) => !used.has(n)).sort();

  return { file, used, exposed, missing, unused, undeclared, swallowed };
}

function walkDir(dir, out) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walkDir(p, out);
    else if (ent.name.endsWith('.vue')) out.push(p);
  }
  return out;
}

function main() {
  const args = process.argv.slice(2);
  const verbose = args.includes('--verbose');
  const all = args.includes('--all');
  const targets = args.filter((a) => !a.startsWith('--'));

  let files;
  if (all) {
    files = walkDir(path.resolve('frontend/src'), []);
  } else if (targets.length) {
    files = targets.map((t) => path.resolve(t));
  } else {
    console.log('用法：node tools/check-vue-expose.cjs <文件.vue> [--verbose]');
    console.log('      node tools/check-vue-expose.cjs --all [--verbose]');
    process.exit(2);
  }

  let bad = 0;
  let checked = 0;
  let skipped = 0;

  // 读入口注册的全局属性（app.config.globalProperties.*）
  const globalProps = readGlobalProperties(process.cwd());
  if (verbose && globalProps.size) {
    console.log(`（已识别全局属性：${[...globalProps].join(', ')}）\n`);
  }

  for (const f of files) {
    if (!fs.existsSync(f)) {
      console.log(`✗ 文件不存在：${f}`);
      bad++;
      continue;
    }
    let r;
    try {
      r = checkFile(f, globalProps);
    } catch (e) {
      console.log(`✗ ${path.relative(process.cwd(), f)} 检查出错：${e.message}`);
      bad++;
      continue;
    }

    const rel = path.relative(process.cwd(), f).replace(/\\/g, '/');

    if (r.fatal) {
      console.log(`✗ ${rel}\n    ${r.fatal}`);
      bad++;
      continue;
    }
    if (r.skipped) {
      skipped++;
      if (verbose) console.log(`- ${rel}  跳过：${r.skipped}`);
      continue;
    }

    checked++;

    if (r.missing.length) {
      bad++;
      console.log(`✗ ${rel}`);
      console.log(`    模板引用了 ${r.missing.length} 个未暴露的符号（静默 undefined）：`);
      for (const n of r.missing) console.log(`      · ${n}`);
    } else if (verbose) {
      console.log(`✓ ${rel}  模板 ${r.used.size} 个引用全部已暴露`);
    }

    if (r.undeclared && r.undeclared.size) {
      bad++;
      console.log(`✗ ${rel}`);
      console.log(`    setup() return 里有 ${r.undeclared.size} 个**从未声明**的标识符（setup 会直接抛 ReferenceError，整页崩）：`);
      for (const n of [...r.undeclared].sort()) console.log(`      · ${n}`);
      console.log(`      常见成因：块注释漏了闭合的 *\\/，把紧跟着的声明吞掉了。`);
    }

    if (r.swallowed && r.swallowed.length) {
      bad++;
      console.log(`✗ ${rel}`);
      console.log(`    ${r.swallowed.length} 处块注释里包着代码（/* 没闭合，后面的声明被吞）：`);
      for (const s of r.swallowed) console.log(`      · 第 ${s.line} 行附近：${s.sample.slice(0, 70)}`);
    }

    if (verbose && r.unused.length) {
      console.log(`    （return 里多暴露了 ${r.unused.length} 个模板没用到的：${r.unused.join(', ')}）`);
    }
  }

  console.log('');
  console.log(`检查 ${checked} 个文件，跳过 ${skipped} 个，${bad ? '✗ ' + bad + ' 个有问题' : '✓ 全部对齐'}`);
  process.exit(bad ? 1 : 0);
}

main();
