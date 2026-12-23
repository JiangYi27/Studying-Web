/* ══════════════════════════════════════════════════════════════════════
   exam-sync.js —— 三套 C 语言试卷共用的「存档 + 复习」层
   ──────────────────────────────────────────────────────────────────────
   解决两件事：
   1. 关掉页面 / 换设备 / 清缓存后，做过的题还在（本地 localStorage + 云端 user_data）
   2. 能看到自己「一直在错哪些题」（交卷记录累积成错题榜）

   加载顺序：本文件必须在页面自己的 <script> 之前引入（同步脚本，不要 defer）。
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var API = '/api/exam-state';
  var CSRF_URL = '/api/csrf-token';
  var csrf = null;
  var csrfPending = null;

  /* ---------- 网络 ---------- */
  function getCsrf() {
    if (csrf) return Promise.resolve(csrf);
    if (csrfPending) return csrfPending;
    csrfPending = fetch(CSRF_URL, { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        csrf = (j && j.csrfToken) || null;
        csrfPending = null;
        return csrf;
      })
      .catch(function () { csrfPending = null; return null; });
    return csrfPending;
  }

  function remoteGet() {
    return fetch(API, { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }

  function remotePost(paper, key, payload) {
    return getCsrf().then(function (token) {
      if (!token) return { ok: false, status: 0 };
      return fetch(API, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': token },
        body: JSON.stringify({ paper: paper, key: key, payload: payload }),
      }).then(function (r) {
        // token 过期（session 重启）→ 丢掉缓存，下一次重新取
        if (r.status === 403) csrf = null;
        if (!r.ok) return { ok: false, status: r.status };
        return r.json().then(function (j) { return { ok: true, data: j }; })
                       .catch(function () { return { ok: false, status: r.status }; });
      });
    }).catch(function () { return { ok: false, status: -1 }; });
  }

  /* ---------- 本地存储：键必须带用户命名空间 ----------
     历史坑：早先键名只有「卷号」（cq_ans_v1、cq_ans_v1:B），而 localStorage 是同一浏览器
     同源共享的。于是换账号登录会直接读到上一个人的作答；页面又有一段「云端没这卷、
     本地有作答就补传」的逻辑，把这份作答写进新账号的云端存档 —— 表现就是
     「我做的题，别人打开显示一样、做不了」。
     现在键统一为 base@用户名[:卷号]，用户名由服务端注入 window.__CS_USER__（同步可得）。
     未登录/注入失败时落到 @anon，绝不回退去读旧的无命名空间键（那正是串号的来源）。
     旧键里的数据不再被页面读取，需要时用复习本里的「存档迁移」（recover.html）手动搬到账号。 */
  var NS = (function () {
    try {
      var u = (typeof window !== 'undefined' && window.__CS_USER__) ? String(window.__CS_USER__) : '';
      return u.trim().toLowerCase();
    } catch (e) { return ''; }
  })();

  function keyOf(base, paper) {
    var ns = '@' + (NS || 'anon');
    return base + ns + (paper && paper !== 'A' ? ':' + paper : '');
  }
  /** 旧格式（无用户命名空间）。仅供「存档迁移」页扫描本机历史存档，页面运行时不使用。 */
  function legacyKeyOf(base, paper) {
    return paper && paper !== 'A' ? base + ':' + paper : base;
  }
  function lsGet(base, paper, fallback) {
    try {
      var raw = localStorage.getItem(keyOf(base, paper));
      if (raw == null) return fallback;
      return JSON.parse(raw);
    } catch (e) { return fallback; }
  }
  function lsSet(base, paper, val) {
    try { localStorage.setItem(keyOf(base, paper), JSON.stringify(val)); } catch (e) {}
  }
  function lsGetLegacy(base, paper, fallback) {
    try {
      var raw = localStorage.getItem(legacyKeyOf(base, paper));
      if (raw == null) return fallback;
      return JSON.parse(raw);
    } catch (e) { return fallback; }
  }

  /* ---------- 同步节流：答题时 1.5s 内的连续改动只推一次 ---------- */
  var timer = null;
  var pending = null;
  var syncing = false;
  // 上行结果要能被页面看见 —— 之前 POST 失败是静默的，用户以为存上了
  var hooks = { onStatus: null, onFail: null };

  function schedule(opt) {
    pending = opt;
    if (timer) clearTimeout(timer);
    timer = setTimeout(flush, 1500);
  }

  function flush() {
    if (timer) { clearTimeout(timer); timer = null; }
    if (!pending || syncing) return Promise.resolve(null);
    var opt = pending;
    pending = null;
    syncing = true;
    var payload = opt.getPayload();
    if (!payload) { syncing = false; return Promise.resolve(null); }
    return remotePost(opt.paper, payload.key, payload).then(function (res) {
      syncing = false;
      if (res && res.ok) { if (hooks.onStatus) hooks.onStatus('cloud'); }
      else { if (hooks.onFail) hooks.onFail(res); }
      if (pending) setTimeout(flush, 200);
      return res;
    }, function () { syncing = false; if (hooks.onFail) hooks.onFail({ status: -1 }); return null; });
  }

  /* ---------- 启动：本地先渲染，云端更新则覆盖 ---------- */
  function init(opt) {
    // opt = { paper, applyDoc, onStatus, onFail }
    var paper = opt.paper;
    hooks.onStatus = opt.onStatus || hooks.onStatus;
    hooks.onFail = opt.onFail || hooks.onFail;

    // 页面关闭前把没推上去的改动补一刀（sendBeacon 带不了自定义头，所以走同步 XHR）
    window.addEventListener('pagehide', function () {
      if (!pending) return;
      var payload = pending.getPayload && pending.getPayload();
      if (!payload || !csrf) return;
      try {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', API, false);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.setRequestHeader('x-csrf-token', csrf);
        xhr.send(JSON.stringify({ paper: paper, key: payload.key, payload: payload }));
      } catch (e) {}
    });

    return remoteGet().then(function (res) {
      // 请求成功（哪怕这个账号还没有存档）就说明云端通道是通的
      if (!res) { if (opt.onStatus) opt.onStatus('off'); return null; }
      if (opt.onStatus) opt.onStatus('cloud');
      // ⚠️ 云端没有这一卷时也要把空对象传下去：页面靠它判断「本地有、云端没有 → 该补传」
      return (res.doc && res.doc[paper]) || {};
    }).then(function (doc) {
      if (opt.applyDoc) opt.applyDoc(doc);
      return doc;
    }).catch(function () { return null; });
  }

  function push(opt) {
    if (!opt || !opt.getPayload) return Promise.resolve(null);
    var payload = opt.getPayload();
    if (!payload) return Promise.resolve(null);
    return remotePost(opt.paper, payload.key, payload).then(function (res) {
      if (res && res.ok) { if (hooks.onStatus) hooks.onStatus('cloud'); }
      else { if (hooks.onFail) hooks.onFail(res); }
      return res;
    });
  }

  /* ---------- 复习本 ---------- */
  var CSS = [
    '.rv-mask{position:fixed;inset:0;background:rgba(15,20,32,.42);opacity:0;pointer-events:none;transition:opacity .18s;z-index:60}',
    '.rv-mask.on{opacity:1;pointer-events:auto}',
    '.rv{position:fixed;top:0;right:0;bottom:0;width:min(460px,92vw);background:var(--surface,#fff);border-left:1px solid var(--border,#e6e9f0);',
    '  transform:translateX(102%);transition:transform .22s cubic-bezier(.4,0,.2,1);z-index:61;display:flex;flex-direction:column;',
    '  box-shadow:-18px 0 40px rgba(20,30,60,.10)}',
    '.rv.open{transform:none}',
    '.rv-head{display:flex;align-items:center;gap:10px;padding:16px 18px 12px;border-bottom:1px solid var(--border,#eef1f6)}',
    '.rv-head h3{margin:0;font-size:16px;font-weight:700}',
    '.rv-head .rv-sub{font-size:12px;color:var(--text-sub,#8a93a5);flex:1}',
    '.rv-x{border:0;background:transparent;font-size:22px;line-height:1;cursor:pointer;color:var(--text-sub,#8a93a5);padding:2px 4px}',
    '.rv-body{flex:1;overflow-y:auto;padding:14px 18px 28px;font-size:13.5px}',
    '.rv-sec{margin:16px 0 6px;font-size:12px;font-weight:700;color:var(--text-sub,#8a93a5);letter-spacing:.04em}',
    '.rv-sec:first-child{margin-top:0}',
    '.rv-row{display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px dashed var(--border,#f0f2f7)}',
    '.rv-row .t{flex:1;min-width:0}',
    '.rv-row .t b{font-weight:600}',
    '.rv-row .t i{font-style:normal;color:var(--text-sub,#8a93a5);font-size:12px;margin-left:6px}',
    '.rv-btn{border:1px solid var(--accent,#4f5bd5);color:var(--accent,#4f5bd5);background:transparent;border-radius:8px;',
    '  font-size:12px;padding:4px 9px;cursor:pointer;white-space:nowrap}',
    '.rv-btn:hover{background:var(--accent,#4f5bd5);color:#fff}',
    '.rv-empty{color:var(--text-sub,#8a93a5);text-align:center;padding:34px 0;font-size:13px;line-height:1.9}',
    '.rv-tools{display:flex;gap:8px;padding:12px 18px;border-top:1px solid var(--border,#eef1f6);flex-wrap:wrap}',
    '.rv-tools button{flex:1;min-width:110px;border:1px solid var(--border,#e2e6ef);background:transparent;border-radius:9px;',
    '  padding:8px 10px;font-size:12.5px;cursor:pointer;color:var(--text-sub,#5b6376)}',
    '.rv-tools button:hover{border-color:var(--accent,#4f5bd5);color:var(--accent,#4f5bd5)}',
    '.rv-chip{display:inline-block;font-size:11px;padding:1px 7px;border-radius:999px;background:rgba(79,91,213,.10);',
    '  color:var(--accent,#4f5bd5);margin-left:6px;vertical-align:1px}',
    '.rv-err{display:inline-block;font-size:11px;color:#c0392b;margin-left:6px}',
  ].join('');

  function injectCss() {
    if (document.getElementById('rv-style')) return;
    var s = document.createElement('style');
    s.id = 'rv-style';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function fmtTime(ts) {
    var d = new Date(ts);
    var p = function (n) { return n < 10 ? '0' + n : '' + n; };
    return (d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  /* opt = {
       mount: 容器（默认 body）,
       papers: [{ key, name, Q }],             // 用来把 id 翻成题号
       logs: { A: [...], B: [...] },           // 本地累积的交卷记录
       jump: function (paperKey, id) {},        // 点「去复习」
       onExport, onImport                      // 备份按钮（可选）
     } */
  var rv = { mask: null, panel: null, opts: null };

  function buildReview(opt) {
    if (rv.mask) return;
    injectCss();
    var mask = document.createElement('div');
    mask.className = 'rv-mask';
    var panel = document.createElement('div');
    panel.className = 'rv';
    panel.innerHTML =
      '<div class="rv-head"><h3>复习本</h3><span class="rv-sub" id="rvSub"></span>' +
      '<button class="rv-x" title="关闭">×</button></div>' +
      '<div class="rv-body" id="rvBody"></div>' +
      '<div class="rv-tools">' +
        '<button id="rvExport">导出备份</button>' +
        '<button id="rvImport">导入备份</button>' +
        '<button id="rvRecover">存档迁移</button>' +
      '</div>';
    document.body.appendChild(mask);
    document.body.appendChild(panel);

    mask.addEventListener('click', closeReview);
    panel.querySelector('.rv-x').addEventListener('click', closeReview);

    panel.querySelector('#rvExport').addEventListener('click', function () {
      if (opt.onExport) opt.onExport();
    });
    panel.querySelector('#rvImport').addEventListener('click', function () {
      if (opt.onImport) opt.onImport();
    });
    // 换设备 / 旧数据在另一个浏览器时用：那一页能扫本机存档并推到账号
    panel.querySelector('#rvRecover').addEventListener('click', function () {
      window.open('./recover.html', '_blank', 'noopener');
    });
    panel.addEventListener('click', function (e) {
      var b = e.target.closest('[data-jump]');
      if (!b) return;
      closeReview();
      if (opt.jump) opt.jump(b.dataset.jump, b.dataset.id);
    });

    rv.mask = mask;
    rv.panel = panel;
  }

  /* 汇总错题：同一道题错几次，跨所有交卷记录 */
  function collect(opt) {
    var out = [];
    (opt.papers || []).forEach(function (p) {
      var qmap = {};
      p.Q.forEach(function (q) { qmap[q.id] = q; });
      var hit = {};
      (opt.logs[p.key] || []).forEach(function (rec) {
        (rec.wrong || []).forEach(function (id) {
          var e = hit[id] || (hit[id] = { id: id, n: 0, last: 0 });
          e.n += 1;
          if (rec.at > e.last) e.last = rec.at;
        });
      });
      Object.keys(hit).forEach(function (id) {
        var q = qmap[id];
        if (!q) return;
        out.push({ paper: p.key, paperName: p.name, id: id, no: q.no, tag: q.tag, n: hit[id].n, last: hit[id].last });
      });
    });
    out.sort(function (a, b) { return b.n - a.n || b.last - a.last; });
    return out;
  }

  function renderReview() {
    var opt = rv.opts;
    var body = rv.panel.querySelector('#rvBody');
    var sub = rv.panel.querySelector('#rvSub');

    var totalLog = 0;
    (opt.papers || []).forEach(function (p) { totalLog += (opt.logs[p.key] || []).length; });
    var rows = collect(opt);

    sub.textContent = totalLog ? '共 ' + totalLog + ' 次交卷' : '还没有交卷记录';

    var html = '';

    if (!totalLog) {
      html += '<div class="rv-empty">交卷一次之后，这里会开始记：<br>哪几道题反复错、每次错多少。<br><br>' +
              '记录会跟着账号走，换电脑也还在。</div>';
    } else {
      html += '<div class="rv-sec">一直在错的题（按错次排序，前 20）</div>';
      if (!rows.length) {
        html += '<div class="rv-empty">目前没有错题，保持住。</div>';
      } else {
        rows.slice(0, 20).forEach(function (r) {
          html += '<div class="rv-row"><span class="t"><b>' + esc(r.paperName) + ' · 第 ' + r.no + ' 题</b>' +
                  '<i>' + esc(r.tag || '') + '</i><span class="rv-chip">错 ' + r.n + ' 次</span></span>' +
                  '<button class="rv-btn" data-jump="' + r.paper + '" data-id="' + r.id + '">去复习</button></div>';
        });
      }

      html += '<div class="rv-sec">交卷记录</div>';
      var all = [];
      (opt.papers || []).forEach(function (p) {
        (opt.logs[p.key] || []).forEach(function (rec) {
          all.push({ paper: p.key, name: p.name, rec: rec });
        });
      });
      all.sort(function (a, b) { return b.rec.at - a.rec.at; });
      all.slice(0, 12).forEach(function (x) {
        var pct = x.rec.total ? Math.round((x.rec.right / x.rec.total) * 100) : 0;
        html += '<div class="rv-row"><span class="t"><b>' + esc(x.name) + '</b>' +
                '<i>' + fmtTime(x.rec.at) + '</i></span>' +
                '<span style="color:var(--text-sub,#8a93a5);font-size:12.5px">' + pct + '%　没拿到 ' +
                (x.rec.wrong || []).length + '</span></div>';
      });
    }

    body.innerHTML = html;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function openReview(opt) {
    rv.opts = opt || rv.opts;
    buildReview(rv.opts);
    renderReview();
    rv.mask.classList.add('on');
    rv.panel.classList.add('open');
  }
  function closeReview() {
    if (!rv.mask) return;
    rv.mask.classList.remove('on');
    rv.panel.classList.remove('open');
  }

  /* ---------- 备份（兜底：没登录 / 换浏览器时靠文件搬） ---------- */
  function download(name, obj) {
    var blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  }

  window.ExamSync = {
    init: init,
    push: push,
    schedule: schedule,
    flush: flush,
    remoteGet: remoteGet,
    keyOf: keyOf,
    legacyKeyOf: legacyKeyOf,
    lsGet: lsGet,
    lsSet: lsSet,
    lsGetLegacy: lsGetLegacy,
    ns: NS,
    openReview: openReview,
    closeReview: closeReview,
    download: download,
  };
})();
