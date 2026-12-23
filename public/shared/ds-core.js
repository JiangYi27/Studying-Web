/* ============================================================================
 * ds-core.js —— 数据结构栏目公共脚本
 * ----------------------------------------------------------------------------
 * 干四件事（全部失败可降级，任何一环炸掉都不影响正文可读）：
 *   1. 滚动显现：section 淡入上移；不支持 IntersectionObserver / 出错 / 一个都没显现
 *      → 直接全部可见（宁可没动画，不可白屏）
 *   2. 阅读进度条：顶部 3px 渐变条
 *   3. 固定导航条：目录 / 上一节 / 下一节 / 第 N / M 讲
 *   4. 页内目录高亮：滚到哪一节，nav 里对应项点亮
 *   5. 真机性能探针：地址加 ?perf=1 才出现（左下角小面板，量 FPS/掉帧/长任务），
 *      平时完全不创建 DOM、不跑 rAF —— 平板卡不卡，用这个量，别猜。
 *
 * 页面只需在 <body> 上声明（缺哪个就少哪个按钮，不会报错）：
 *   data-ds-lecture="5"  data-ds-total="5"
 *   data-ds-prev="Day04-单链表.html"  data-ds-prev-name="单链表"
 *   data-ds-next="Day06-循环链表.html" data-ds-next-name="循环链表"
 * ==========================================================================*/
(function () {
  'use strict';

  var root = document.documentElement;

  /* ---------- 1. 滚动显现 ---------- */
  var revealed = false;
  function revealAll() {
    var list = document.querySelectorAll('section');
    for (var i = 0; i < list.length; i++) list[i].classList.add('in');
    root.classList.remove('ds-anim');   // 双保险：把「先藏」的状态整个摘掉
    revealed = true;
  }

  function initReveal() {
    var list = document.querySelectorAll('section');
    if (!list.length) return;

    if (!('IntersectionObserver' in window)) { revealAll(); return; }

    root.classList.add('ds-anim');
    var seen = 0;
    try {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (!e.isIntersecting) return;
          e.target.classList.add('in');
          seen++;
          io.unobserve(e.target);
        });
      }, { threshold: 0.08 });
      for (var i = 0; i < list.length; i++) io.observe(list[i]);
    } catch (err) { revealAll(); return; }

    // 兜底：3 秒后一个都没显现 → 说明观察器没生效（异常滚动容器 / 极端尺寸），全放出来
    setTimeout(function () { if (!seen) revealAll(); }, 3000);

    /* 点页内目录跳远节时，目标节还没显现（opacity:0），跳过去会先白 0.7 秒再淡入。
       这里直接把它标成已显现，并跳过过渡 —— 跳转是"我要马上看这一节"，不该等动画。 */
    function revealTarget(el) {
      if (el && el.tagName === 'SECTION' && el.classList) {
        el.classList.add('in', 'jump');
      }
    }
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href^="#"]') : null;
      if (!a) return;
      var id = a.getAttribute('href').slice(1);
      if (!id) return;
      var el = document.getElementById(id);
      if (!el) return;
      revealTarget(el);
      if (!el.tagName || el.tagName !== 'SECTION') return;   // 只接管"跳到某节"，别的锚点交给浏览器

      /* ⚡ 远距离跳转改成瞬移：全局是 scroll-behavior:smooth，从第 1 节跳到第 9 节要滑 1.6 秒，
         一路上每节都要淡入 + 光栅化，又慢又卡（平板尤其明显）。近处仍保留平滑。 */
      var dist = Math.abs(el.getBoundingClientRect().top);
      if (dist < innerHeight * 1.2) return;
      e.preventDefault();
      var de = document.documentElement;
      var prev = de.style.scrollBehavior;
      de.style.scrollBehavior = 'auto';                       /* 覆盖 CSS 的 smooth，让这次瞬移 */
      el.scrollIntoView({ block: 'start' });
      de.style.scrollBehavior = prev;
      if (history.replaceState) history.replaceState(null, '', '#' + id);
    });
    if (location.hash.length > 1) revealTarget(document.getElementById(location.hash.slice(1)));
  }

  // 页面自身的脚本报错时，别再让 section 停在 opacity:0
  window.addEventListener('error', function () { if (!revealed) revealAll(); });

  /* ---------- 2. 阅读进度条 ---------- */
  function initProgress() {
    var bar = document.createElement('div');
    bar.className = 'ds-progress';
    document.body.appendChild(bar);

    /* ⚡ 性能：scrollHeight / innerHeight 每帧读一次就是一次强制布局。
       滚动时只读缓存值，尺寸变化（resize / 图片加载完）再重新量。 */
    var maxScroll = 0;
    function measure() {
      maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    }

    var ticking = false;
    function update() {
      var p = maxScroll > 0 ? (window.pageYOffset / maxScroll) : 0;
      bar.style.width = (p > 1 ? 100 : p < 0 ? 0 : p * 100) + '%';
      ticking = false;
    }
    function onScroll() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame ? window.requestAnimationFrame(update) : setTimeout(update, 16);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', function () { measure(); onScroll(); });
    window.addEventListener('load', function () { measure(); update(); });
    measure();
    update();
  }

  /* ---------- 3. 固定导航条 ---------- */
  function esc(s) { return String(s == null ? '' : s); }

  function initNavbar() {
    var d = document.body.dataset || {};
    // 有顺序声明就插；只声明了 data-ds-lecture（第一讲：既无 prev 也无 next）也要插，
    // 否则第一讲连「目录」按钮都没有。
    if (!d.dsPrev && !d.dsNext && !d.dsLecture) return;

    var bar = document.createElement('div');
    bar.className = 'ds-navbar';

    var home = document.createElement('a');
    home.className = 'nb-home';
    home.href = d.dsHome || '/ds';        /* 别的系列（如 /cn）用自己的目录页 */
    home.innerHTML = '<span aria-hidden="true">☰</span> 目录';
    bar.appendChild(home);

    var sep1 = document.createElement('span');
    sep1.className = 'nb-sep';
    bar.appendChild(sep1);

    if (d.dsPrev) {
      var prev = document.createElement('a');
      prev.href = d.dsPrev;
      prev.innerHTML = '← 上一节' + (d.dsPrevName ? ' <span class="nb-name">' + esc(d.dsPrevName) + '</span>' : '');
      bar.appendChild(prev);
    } else {
      var offL = document.createElement('span');
      offL.className = 'nb-off';
      offL.innerHTML = '← 上一节';
      bar.appendChild(offL);
    }

    if (d.dsNext) {
      var next = document.createElement('a');
      next.href = d.dsNext;
      next.innerHTML = '下一节' + (d.dsNextName ? ' <span class="nb-name">' + esc(d.dsNextName) + '</span>' : '') + ' →';
      bar.appendChild(next);
    } else {
      var offR = document.createElement('span');
      offR.className = 'nb-off';
      offR.title = '后续讲次还在写';
      offR.innerHTML = '下一节 →';
      bar.appendChild(offR);
    }

    if (d.dsLecture) {
      var sep2 = document.createElement('span');
      sep2.className = 'nb-sep';
      bar.appendChild(sep2);
      var cnt = document.createElement('span');
      cnt.className = 'nb-count';
      cnt.textContent = d.dsLecture + ' / ' + (d.dsTotal || '?');
      // 讲次计数点开 = 本专栏全部讲次（省得为了跳到第 1 讲先退回目录页）
      if (Number(d.dsTotal) > 1) {
        cnt.className = 'nb-count nb-more';
        cnt.title = '展开本专栏目录';
        cnt.setAttribute('role', 'button');
        cnt.setAttribute('tabindex', '0');
        cnt.textContent = '☰ ' + d.dsLecture + ' / ' + d.dsTotal;
        var open = function () { openLecturePanel(d.dsHome, d.dsLecture); };
        cnt.addEventListener('click', open);
        cnt.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
        });
      }
      bar.appendChild(cnt);
    }

    document.body.appendChild(bar);
  }

  /* ---------- 4. 页内目录高亮 ---------- */
  function initTocHighlight() {
    var links = [].slice.call(document.querySelectorAll('nav a[href^="#"]'));
    if (!links.length) return;

    var secs = links.map(function (a) {
      return document.getElementById(a.getAttribute('href').slice(1));
    });

    /* ⚡ 性能：以前每帧读 8 个 offsetTop —— 每次都是强制重排，滚起来就像拖泥。
       现在只在加载/resize 时量一次，滚动里纯比较数字。 */
    var tops = [];
    function measure() {
      tops = secs.map(function (s) { return s ? s.offsetTop : Infinity; });
    }

    var ticking = false;
    function update() {
      var line = window.pageYOffset + 140;   // 视线基准线
      var idx = -1;
      for (var i = 0; i < tops.length; i++) {
        if (tops[i] <= line) idx = i;
      }
      for (var j = 0; j < links.length; j++) links[j].classList.toggle('on', j === idx);
      ticking = false;
    }
    function onScroll() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame ? window.requestAnimationFrame(update) : setTimeout(update, 16);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', function () { measure(); onScroll(); });
    window.addEventListener('load', function () { measure(); update(); });

    measure();
    update();
  }

  /* ---------- 5. 真机性能探针（?perf=1 才启用，平时零开销） ----------
     ⛔ 为什么要有它：无头 Chrome 里这些页面预热后是 55~60fps、滚动期 layout <20ms，
        桌面端根本复现不出「平板上卡」。真机的手感只能真机量 —— 让用户自己开这个开关，
        把左下角那块读数（可以点一下复制）发回来，比猜十次都准。 */
  function initPerfProbe() {
    if (!/[?&]perf=1/.test(location.search)) return;

    var box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:2147483000;'
      + 'font:11.5px/1.55 Consolas,Menlo,monospace;color:#e8eefc;background:rgba(17,24,39,.88);'
      + 'padding:8px 10px;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.28);'
      + 'max-width:270px;white-space:pre-wrap;cursor:pointer;user-select:none';
    box.title = '点一下复制报告';
    document.body.appendChild(box);

    var frames = [], last = performance.now(), worst = 0, jank = 0;
    var jankScroll = 0, jankIdle = 0, worstAt = null, lastY = window.pageYOffset;
    var slow = 0;   // >20ms 的帧：120Hz 屏上 33ms 才叫卡已经太粗，20ms 开始就有拖影
    var ltN = 0, ltMs = 0, ltOK = false;
    try {
      new PerformanceObserver(function (l) {
        var es = l.getEntries();
        for (var i = 0; i < es.length; i++) { ltN++; ltMs += es[i].duration; }
      }).observe({ entryTypes: ['longtask'] });
      ltOK = true;
    } catch (e) { /* 老浏览器没有 longtask，忽略 */ }

    function report() {
      var sum = 0;
      for (var i = 0; i < frames.length; i++) sum += frames[i];
      var avg = frames.length ? sum / frames.length : 16.7;
      return {
        fps: Math.round(1000 / (avg || 16.7)),
        worstFrameMs: Math.round(worst),
        jankFrames: jank,
        slowFrames: slow,
        jankScrolling: jankScroll,      // 滚动过程中掉帧
        jankIdle: jankIdle,             // 页面没在滚（多半是交互/首次光栅）
        worstAt: worstAt,               // { ms, section, scrolling }
        longTaskCount: ltN,
        longTaskMs: Math.round(ltMs),
        nodes: document.getElementsByTagName('*').length,
        pageHeight: document.documentElement.scrollHeight,
        dpr: Math.round((window.devicePixelRatio || 1) * 100) / 100,
        viewport: innerWidth + 'x' + innerHeight,
        url: location.pathname,
        ua: navigator.userAgent.slice(0, 100)
      };
    }

    /** 当前视口中心落在哪个 section（只在卡顿帧调用，避免平时强制布局） */
    function sectionAtViewport() {
      var all = document.querySelectorAll('section');
      var mid = innerHeight * 0.4;
      var last = null;
      for (var i = 0; i < all.length; i++) {
        var r = all[i].getBoundingClientRect();
        if (r.top <= mid) last = all[i];              // 记最后一个「已经越过视线基准线」的
        if (r.top <= mid && r.bottom >= mid) return labelOf(all[i]);
      }
      if (last) return labelOf(last);
      return window.pageYOffset < 200 ? '页面顶部' : '';
    }
    function labelOf(el) {
      if (el.id) return '#' + el.id;
      var h = el.querySelector('h2');
      return h ? '「' + h.textContent.replace(/\s+/g, '').slice(0, 8) + '」' : '';
    }
    function render() {
      var r = report();
      var at = r.worstAt ? ('  @' + (r.worstAt.section || '?') + (r.worstAt.scrolling ? ' 滚动中' : ' 静止时')) : '';
      box.textContent = 'FPS ' + r.fps + '   最差 ' + r.worstFrameMs + 'ms' + at
        + '\n卡顿 ' + r.jankFrames + '（滚 ' + r.jankScrolling + ' / 静 ' + r.jankIdle + '）'
        + '   慢帧 ' + r.slowFrames
        + '\n长任务 ' + (ltOK ? r.longTaskCount + ' 个 / ' + r.longTaskMs + 'ms' : '不支持')
        + '\n节点 ' + r.nodes + '   页高 ' + r.pageHeight + '   DPR ' + r.dpr
        + '\n点一下复制报告';
    }
    function tick() {
      var now = performance.now(), d = now - last;
      last = now;
      if (d > 0 && d < 2000) {
        frames.push(d);
        if (frames.length > 90) frames.shift();
        var y = window.pageYOffset;
        var moved = Math.abs(y - lastY) > 2;
        lastY = y;
        if (d > 20) slow++;
        if (d > 34) {
          jank++;
          if (moved) jankScroll++; else jankIdle++;
          if (d > worst) {
            worst = d;
            worstAt = { ms: Math.round(d), section: sectionAtViewport(), scrolling: moved };
          }
        } else if (d > worst) {
          worst = d;
        }
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);

    var timer = setInterval(render, 500);
    box.addEventListener('click', function () {
      var txt = JSON.stringify(report(), null, 1);
      var done = function () {
        box.textContent = '已复制 ✓';
        setTimeout(render, 900);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(done, function () { window.prompt('复制下面的报告', txt); });
      } else {
        window.prompt('复制下面的报告', txt);
      }
    });
    window.addEventListener('beforeunload', function () { clearInterval(timer); });
    render();
  }

  /* ---------- 本专栏目录浮层 ----------
     数据来自 public/shared/408-index.json（`.workbuddy/sync-408.mjs --index` 生成）。
     ⛔ 懒加载：第一次点开才 fetch，失败就什么都不做 —— 正文可读性不能依赖它。 */
  var lectIndex = null;
  var lectPanel = null;

  function closeLecturePanel() {
    if (lectPanel && lectPanel.parentNode) lectPanel.parentNode.removeChild(lectPanel);
    lectPanel = null;
    document.removeEventListener('keydown', onPanelKey);
  }
  function onPanelKey(e) { if (e.key === 'Escape') closeLecturePanel(); }

  function openLecturePanel(home, curNo) {
    if (lectPanel) { closeLecturePanel(); return; }   // 再点一次=收起

    var build = function (data) {
      var col = null;
      for (var i = 0; i < data.columns.length; i++) {
        if (data.columns[i].route === (home || '/ds')) { col = data.columns[i]; break; }
      }
      if (!col) return;

      var wrap = document.createElement('div');
      wrap.className = 'ds-lect-wrap';

      var mask = document.createElement('div');
      mask.className = 'ds-lect-mask';
      mask.addEventListener('click', closeLecturePanel);
      wrap.appendChild(mask);

      var panel = document.createElement('div');
      panel.className = 'ds-lect-panel';
      var head = document.createElement('div');
      head.className = 'lp-head';
      head.innerHTML = '<b>' + esc(col.name) + '</b><em>共 ' + col.lectures.length + ' 讲</em>';
      var x = document.createElement('button');
      x.type = 'button';
      x.className = 'lp-x';
      x.setAttribute('aria-label', '关闭');
      x.innerHTML = '×';
      x.addEventListener('click', closeLecturePanel);
      head.appendChild(x);
      panel.appendChild(head);

      for (var j = 0; j < col.lectures.length; j++) {
        var lec = col.lectures[j];
        var a = document.createElement('a');
        a.className = 'lp-item' + (String(lec.no) === String(curNo) ? ' is-cur' : '');
        a.href = lec.file;
        a.innerHTML = '<span class="lp-no">第 ' + lec.no + ' 讲</span>'
          + '<span class="lp-t">' + esc(lec.title) + '</span>'
          + '<span class="lp-m">' + (lec.min || '') + '′</span>';
        panel.appendChild(a);
      }

      wrap.appendChild(panel);
      document.body.appendChild(wrap);
      lectPanel = wrap;
      document.addEventListener('keydown', onPanelKey);
    };

    if (lectIndex) { build(lectIndex); return; }
    try {
      fetch('/shared/408-index.json', { credentials: 'same-origin' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) { if (data && data.columns) { lectIndex = data; build(data); } })
        .catch(function () { /* 拿不到就当作没这个功能 */ });
    } catch (e) { /* 老浏览器没有 fetch，忽略 */ }
  }

  /* ---------- 0. 真机 A/B 开关（?flat=1 / ?cv=1 / ?ns=1） ----------
     为什么要有它：平板上的卡顿到底是「背景重绘」还是「某个效果」还是「光栅量」，
     只有在真机上逐项关掉才看得出来。这些都是**诊断开关**，默认全关，
     查到哪一项真的有用，再把它变成默认样式（并删掉这里）。
     ?flat=1 纯色背景（去掉满屏固定渐变）
     ?cv=1   section 分节渲染（content-visibility）
     ?ns=1   去掉所有阴影
     可与 ?perf=1 组合。 */
  function initDebugFlags() {
    var q = location.search;
    if (q.indexOf('flat=1') >= 0) root.classList.add('flat-bg');
    if (q.indexOf('cv=1') >= 0) root.classList.add('cv-on');
    if (q.indexOf('ns=1') >= 0) root.classList.add('no-shadow');
  }

  /* ---------- 目录栏高度 → CSS 变量 ----------
     顶部 nav 是 sticky，窄屏会折成两行。锚点偏移写死就会有一档被盖住，
     所以把实测高度写进 --ds-navh，让 section 的 scroll-margin-top 跟着走。
     ⚠️ 只在 nav 存在时设；没有 nav 的页面（如 extension 页）保留 CSS 里的默认值。 */
  function syncNavHeight() {
    var nav = document.querySelector('nav');
    if (!nav) return;
    var h = Math.round(nav.getBoundingClientRect().height);
    if (h > 0) document.documentElement.style.setProperty('--ds-navh', h + 'px');
  }

  function boot() {
    try { initDebugFlags(); } catch (e) {}   // 必须在其它 init 之前：cv 会影响首次测量
    try { initReveal(); } catch (e) { revealAll(); }
    try { initProgress(); } catch (e) {}
    try { initNavbar(); } catch (e) {}
    try { initTocHighlight(); } catch (e) {}
    try { syncNavHeight(); } catch (e) {}
    // 折行与否取决于宽度，窗口一变就得重测（防抖，别每帧读布局）
    var navHResize = null;
    window.addEventListener('resize', function () {
      if (navHResize) clearTimeout(navHResize);
      navHResize = setTimeout(function () { try { syncNavHeight(); } catch (e) {} }, 150);
    });
    try { initPerfProbe(); } catch (e) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
