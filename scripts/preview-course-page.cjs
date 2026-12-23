#!/usr/bin/env node
/**
 * 课程学习页离线预览（侧栏 + 正文），用真实渲染器 + 真实 CSS。
 *
 * 为什么需要它：课程页长什么样取决于 **contentModel 渲染出的 html**
 * （`<mark>` 高亮 + `:::quiz` 交互块）**和 course.css 的布局**，
 * 而这两样在浏览器里"登录后才看得到"，改内容时没有回归手段。
 * 这个脚本把 CourseView.vue 的结构复刻成静态 HTML（图标用字符代替 FontAwesome），
 * 数据全部来自 buildStructure / getSectionContent，**不是手画的示意**。
 *
 * ⚠️ 复刻的只有布局骨架；交互（点章节、答题、标记完成）不在这份 HTML 里。
 *
 * 用法：
 *   node scripts/preview-course-page.cjs                      # 课程学习（语法模块）
 *   node scripts/preview-course-page.cjs 翻译写对 翻译         # 指定章 + 指定模块
 *   node scripts/preview-course-page.cjs 词类 冠词.md 语法      # 「章」「节」「模块」三个位置参数
 *   node scripts/preview-course-page.cjs "" "" 语法 picker     # 第 5 位传 picker → 课程选择层展开
 *
 * ⚠️ 模块名必须与各章 _meta.md 里的 `module:` 字段一致（默认「语法」）。
 */
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const sites = require(path.join(ROOT, 'config', 'sites.js')).sites;
const site = sites.find((s) => s.key === 'grammar') || sites[0];
const contentModel = require(path.join(ROOT, 'models', 'contentModel.js'));

const chapterArg = process.argv[2] || '';
const sectionArg = process.argv[3] || '';
const moduleArg = process.argv[4] || '语法';
// 第 5 位传 picker：把「课程选择层」渲染成展开态（看封面/卡片排版用）
const showPicker = /^(picker|open|1)$/i.test(process.argv[5] || '');

const read = (p) => fs.readFileSync(path.join(ROOT, 'frontend', 'src', p), 'utf8');
const CSS = [read('base.css'), read('markdown.css'), read('pages/course/course.css')].join('\n');

// 课程模块表取自前端的单一事实源（@/courseModules），**不另抄一份** ——
// 那个文件顶部只有这一个纯字面量数组，直接求值即可；改用了别的写法就退回默认。
const COURSE_MODULES = (() => {
  try {
    const src = read('courseModules.js');
    const hit = src.match(/export const COURSE_MODULES = (\[[\s\S]*?\]);/);
    return hit ? new Function('return ' + hit[1])() : [];
  } catch (e) { return []; }
})();
if (!COURSE_MODULES.length) {
  console.error('⚠️ 没能从 frontend/src/courseModules.js 读到模块表，切换器按空处理');
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

(async () => {
  const all = await contentModel.buildStructure(site);
  const chapters = await contentModel.buildStructure(site, moduleArg);
  if (!chapters.length) {
    console.error('模块「' + moduleArg + '」下没有章节。该模块下现有：'
      + [...new Set(all.map((c) => c.module))].join(' / '));
    process.exit(2);
  }

  // 选要渲染的那一节
  let targetChapter = chapters[0];
  if (chapterArg) {
    // 章节对象的 `id` 就是目录名（contentModel 的约定），`title` 是 _meta.md 里的 chapterTitle
    const hit = chapters.find((c) => c.id === chapterArg || c.title === chapterArg);
    if (!hit) { console.error('找不到章节：' + chapterArg + '\n可选：' + chapters.map((c) => c.id).join(' / ')); process.exit(2); }
    targetChapter = hit;
  }
  let targetSection = targetChapter.sections[0];
  if (sectionArg) {
    const hit = targetChapter.sections.find((s) => s.id.endsWith(sectionArg) || s.title === sectionArg);
    if (!hit) { console.error('找不到小节：' + sectionArg); process.exit(2); }
    targetSection = hit;
  }
  const detail = await contentModel.getSectionContent(targetSection.id, site);

  const totalSec = chapters.reduce((n, c) => n + c.sections.length, 0);

  // 当前模块的注册表条目（按钮 / 选择层要它的 label 与封面参数）
  const cur = COURSE_MODULES.find((m) => m.module === moduleArg) || COURSE_MODULES[0]
    || { label: moduleArg, desc: '', cover: {} };

  // 侧栏：默认展开前 2 章（与 CourseView 一致），当前章节强制展开
  const chHtml = chapters.map((c, i) => {
    const open = i < 2 || c.id === targetChapter.id;
    const head = `<button class="ch-head"><i class="fa-solid">${open ? '▾' : '▸'}</i>`
      + `<span class="ch-title">${esc(c.title)}</span>`
      + `<span class="ch-progress">0/${c.sections.length}</span></button>`;
    const secs = open ? '<div class="ch-sections">' + c.sections.map((s) => {
      const active = s.id === targetSection.id ? ' active' : '';
      return `<button class="sec-item${active}"><span class="sec-check"><i class="fa-solid">○</i></span>`
        + `<span class="sec-title">${esc(s.title)}</span></button>`;
    }).join('') + '</div>' : '';
    return `<div class="ch-item">${head}${secs}</div>`;
  }).join('');

  // 课程选择层（与 CourseView 模板同结构）。星/节数由全量章节现算，与页面的 moduleStat 同口径。
  const pickerHtml = !showPicker ? '' : `
    <div class="cp-overlay">
      <div class="cp-panel">
        <div class="cp-head">
          <div class="cp-head-text">
            <div class="cp-title">切换课程</div>
            <div class="cp-sub">当前在「${esc(cur.label)}」。切换后目录、搜索、进度都只算该课程 ——
              你已学过的小节不会丢，只是各课程分开计数。</div>
          </div>
          <button class="cp-close"><i class="fa-solid">✕</i></button>
        </div>
        <div class="cp-grid">
          ${COURSE_MODULES.map((m) => {
            const mine = all.filter((c) => c.module === m.module);
            const secs = mine.reduce((n, c) => n + c.sections.length, 0);
            const stat = mine.length ? `${mine.length} 章 · ${secs} 节` : '';
            const cov = m.cover || {};
            const on = m.module === moduleArg;
            return `<button class="cp-card${on ? ' active' : ''}">
              <span class="cp-cover" style="--tone:${esc(cov.tone || '')};--deep:${esc(cov.deep || '')}">
                <span class="cp-glyph">${esc(cov.glyph || '')}</span>
                <span class="cp-frame"></span>
                <span class="cp-script">${esc(cov.script || '')}</span>
                <span class="cp-mid">
                  <span class="cp-main">${esc(cov.main || m.label)}</span>
                  <span class="cp-rule"></span>
                  <span class="cp-latin">${esc(cov.latin || '')}</span>
                </span>
                ${on ? '<span class="cp-badge"><i class="fa-solid">✓</i> 在读</span>' : ''}
              </span>
              <span class="cp-name">${esc(m.label)}</span>
              <span class="cp-desc">${esc(m.desc || '')}</span>
              ${stat ? `<span class="cp-stat">${stat}</span>` : ''}
            </button>`;
          }).join('')}
        </div>
      </div>
    </div>`;

  const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"/>
<style>${CSS}
body{margin:0;background:#f4f6fa;font-family:-apple-system,"Segoe UI","Microsoft YaHei",sans-serif}
</style></head>
<body>
<div class="course-view">
  <aside class="tree-pane">
    <div class="tree-header">
      <button class="course-back">← 返回</button>
      <span class="tree-title">目录</span>
      <button class="course-cur" style="--tone:${esc((cur.cover || {}).tone || '')}">
        <span class="cc-chip"><i class="fa-solid">▤</i></span>
        <span class="cc-cur-name">${esc(cur.label)}</span>
        <i class="fa-solid cc-cur-caret">▾</i>
      </button>
      <span class="tree-count">${totalSec} 节</span>
    </div>
    <div class="tree-search"><i class="fa-solid">🔍</i><input placeholder="搜索章节 / 全文" disabled></div>
    <div class="tree-scroll"><div class="tree">${chHtml}</div></div>
  </aside>
  <section class="content-pane">
    <div class="content-head">
      <div>
        <h2 class="content-title">${esc(detail.title)}</h2>
        <span class="content-status"><i class="fa-solid">○</i> 未标记</span>
        <span class="study-chip"><i class="fa-solid">⏳</i> 本节已学 0 分钟</span>
      </div>
      <div class="head-actions">
        <button class="btn bookmark-toggle">☆ 收藏</button>
        <button class="btn btn-primary">✓ 标记完成</button>
      </div>
    </div>
    <article class="content-body markdown-body">${detail.html}</article>
  </section>
  ${pickerHtml}
</div>
</body></html>`;

  const out = path.join(ROOT, '.workbuddy', 'preview',
    showPicker ? 'course-picker.html' : 'course-page.html');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html, 'utf8');
  console.log('预览已生成：' + path.relative(ROOT, out) + (showPicker ? '（课程选择层已展开）' : ''));
  console.log('模块「' + moduleArg + '」→ 章节 ' + chapters.length + ' 章 / ' + totalSec + ' 节'
    + '（全站共 ' + all.length + ' 章，分属：'
    + [...new Set(all.map((c) => c.module))].join(' / ') + '）');
  console.log('当前节：' + targetSection.id + '  高亮=' + /<mark>/.test(detail.html)
    + '  交互题=' + (detail.html.match(/md-quiz/g) || []).length + ' 道');
  chapters.forEach((c) => console.log('   [' + c.module + '] ' + c.id + '（' + c.sections.length + ' 节）'));
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
