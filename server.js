const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('node:crypto');
const session = require('express-session');
const MySQLStore = require('express-mysql-session')(session);
const helmet = require('helmet');
const config = require('./config');
const mysql = require('./db/mysql');
const db = require('./db/database');
const apiRouter = require('./routes/apiRouter');
const authRouter = require('./routes/authRouter');
const adminRouter = require('./routes/adminRouter');
const mpRouter = require('./routes/mpRouter');
const requestLogger = require('./middleware/requestLogger');
const { wrapRouterAsync } = require('./middleware/wrapAsyncRouter');

// 静态资源压缩（需要运行: npm install compression）
// const compression = require('compression');
// app.use(compression()); // 60-80% 传输大小减少

const app = express();

// Trust reverse proxy (Nginx): otherwise req.secure won't see HTTPS,
// and session's secure cookie is rejected by express-session, breaking CSRF after login.
app.set('trust proxy', 1);


// 生产构建产物：SPA 只有一个入口 dist/index.html。
// 原先的三级回退（public/index.prod.html → public/index.html → dist/home.html）
// 三个路径**全都已不存在**（public 下没有 html，dist 也不再产出 home.html），
// 真正生效的是下面 index.html 那条；这里直接写死，不再留着永不命中的判断。
const distDir = path.join(__dirname, 'dist');
const htmlFile = path.join(distDir, 'index.html');

// EJS 模板引擎（登录前独立页）
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// ==================== 安全响应头（Helmet） ====================
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "https://cdn.jsdelivr.net", "https://cdnjs.cloudflare.com"],
      scriptSrcAttr: ["'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://cdn.jsdelivr.net", "https://cdnjs.cloudflare.com", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "data:", "https://cdnjs.cloudflare.com", "https://fonts.gstatic.com", "https://fonts.googleapis.com"],
      imgSrc: ["'self'", "data:", "blob:", "https:"],
      mediaSrc: ["'self'"],
      connectSrc: ["'self'", "https://cdn.jsdelivr.net"],
      // 关闭 upgrade-insecure-requests：纯 HTTP 阶段避免浏览器把资源强制升级为 https 导致加载失败；
      // 后续配置 Nginx + HTTPS 后由反向代理统一处理，无需此指令。
      upgradeInsecureRequests: null,
    },
  },
  crossOriginEmbedderPolicy: false, // 允许加载跨域视频
}));

// 搜索引擎收录：2026-12-02 起允许正常抓取（配合前端 index.html 的 index,follow）。
// 后台 admin.html 自己带 noindex meta，不会被收录。
// 放在 Helmet 之后、所有业务路由之前。
app.use((req, res, next) => {
  res.setHeader('X-Robots-Tag', 'index, follow');
  next();
});

// ==================== 网络探测（极轻，必须绕过 session / CSRF / 日志） ====================
// 前端网络状态机用这个接口区分「真的断网」和「某个业务接口出错」。
// ⛔ 不要挪到 session / csrfProtection 之后：断网恢复瞬间常常还没有有效 session，
//    探测器一旦碰 session store 就会变慢甚至失败，等于自己把自己探挂了。
// 放在 requestLogger 之前也避免每 5~30 秒一次的探测把日志刷满。
app.get('/api/ping', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ ok: true, t: Date.now() });
});

app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: false }));
app.use(requestLogger);

// ==================== 微信小程序 API（/api/mp） ====================
// 必须在 express-session 与 csrfProtection 之前挂载，两个原因：
//   1) 小程序用 Bearer Token 认证（见 middleware/mpAuth.js），不依赖 Cookie，
//      提前挂载可避免每个小程序请求都白跑一次 session store 读写；
//   2) 因此天然不经过 CSRF 校验——CSRF 只对"基于 Cookie 的会话"有意义，
//      小程序请求不带 Cookie，不存在跨站伪造场景。
// 好处：Web 端现有 session / CSRF 逻辑一行都不用改，两侧彻底隔离。
app.use('/api/mp', mpRouter);

// ==================== Session 配置（安全加固） ====================
// Secure cookie 仅在真正 HTTPS 下启用（通过配置项控制，而非简单依赖 NODE_ENV）
// 本地 HTTP 开发/部署时不要设 secure，否则浏览器拒收 cookie 导致 session 失效
const SESSION_SECURE = config.https === true || process.env.SESSION_SECURE === 'true';
// 会话有效期：30 天。原为 24 天(实际 24 小时)，导致每天都要重新登录。
// 与小程序 token 的 30 天、登录页默认勾选的「记住我」口径一致。
const SESSION_TTL = 30 * 24 * 60 * 60 * 1000;
const sessionStore = new MySQLStore({
  host: mysql.cfg.host,
  port: mysql.cfg.port,
  user: mysql.cfg.user,
  password: mysql.cfg.password,
  database: mysql.cfg.database,
  charset: 'utf8mb4',
  clearExpired: true,
  checkExpirationInterval: 15 * 60 * 1000,
  expiration: SESSION_TTL,
  createDatabaseTable: true,
  schema: {
    tableName: 'sessions',
    columnNames: {
      session_id: 'session_id',
      expires: 'expires',
      data: 'session_data',
    },
  },
});
app.use(session({
  secret: config.sessionSecret,
  resave: false,
  saveUninitialized: false,
  store: sessionStore,
  // rolling: 每次有请求就重写 cookie、把 30 天重新计时。
  // 少了这一条，即使你天天在用，cookie 也会在「登录那一刻 + 30 天」准点过期，
  // 表现就是固定某天突然掉线。配合 resave:false 使用，是官方推荐的续期方式。
  rolling: true,
  cookie: {
    httpOnly: true,
    secure: SESSION_SECURE,
    sameSite: 'lax',
    maxAge: SESSION_TTL,
  },
}));

// ==================== CSRF 防护 ====================
// 自定义 session-based CSRF token（csurf 已废弃，自实现）
function generateCsrfToken() {
  return crypto.randomBytes(32).toString('hex');
}

// CSRF 豁免路径（精确匹配）
// 仅豁免"持有 token 之前"发生的请求：登录/注册/找回密码。
// 注意：这里绝不能用 /api/admin 之类的前缀豁免——那会让后台的改密码、删用户、
// 写文件、导入导出全部失去 CSRF 保护（此前正是这么写的）。
const CSRF_EXEMPT = new Set([
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/send-code',
  '/api/auth/logout',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/admin/login',
]);

function csrfProtection(req, res, next) {
  // GET/HEAD/OPTIONS 不需要 CSRF 校验
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    if (!req.session.csrfToken) {
      req.session.csrfToken = generateCsrfToken();
    }
    return next();
  }

  // 豁免路径：精确匹配（后台登录同样受校验，仅 /api/admin/login 例外）
  if (CSRF_EXEMPT.has(req.path)) {
    return next();
  }

  const token = req.headers['x-csrf-token'] || (req.body && req.body._csrf);
  if (!token || token !== req.session.csrfToken) {
    return res.status(403).json({ error: 'CSRF 验证失败' });
  }
  next();
}

// 暴露 CSRF token 给前端
app.get('/api/csrf-token', (req, res) => {
  if (!req.session.csrfToken) {
    req.session.csrfToken = generateCsrfToken();
  }
  res.json({ csrfToken: req.session.csrfToken });
});

app.use(csrfProtection);

// 计算机类学习页（/ds、/cn、/co 下的 *.html）与 C 语言试卷（/exam/clang/）：
//   2026-12-02 起由「仅管理员」改为「管理员 或 已授权 clang 站点的用户」——
//   后台用户管理里给账号勾选了「C语言」站点的学习者也能访问这些独立静态页，
//   与前端 router.js 的 C 站路径守卫、SPA 内的站点授权保持同一口径。
//   /exam/clang 是独立静态页（/exam 本身被语法站 ExamView 占用，故用子目录）；
//   这些目录不经 Vue 构建，必须在服务端拦。
// ⚠️ 必须放在静态托管之前 —— express.static 会直接返回文件，守卫放在后面永远不执行。
app.use(['/ds', '/cn', '/co', '/os', '/exam/clang'], (req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  const { requireAdmin } = require('./middleware/requireAdmin');
  // 管理员直接放行
  if (req.session && (req.session.admin || (req.session.user && req.session.user.role === '管理员'))) {
    return requireAdmin(req, res, next);
  }
  // 普通用户：从权威源实时判定是否授权 clang（后台改授权后立即生效，不用重新登录）
  (async () => {
    const config = require('./config');
    if (req.session && req.session.user) {
      const who = req.session.user.username;
      try {
        const store = require('./config/store');
        const acc = await store.getAccount(who);
        const src = acc || req.session.user;
        if (config.visibleSitesFor(src).includes('clang')) {
          req.session.user.allowedSites = config.visibleSitesFor(src);
          return next();
        }
      } catch (_) {
        if (config.visibleSitesFor(req.session.user).includes('clang')) return next();
      }
    }
    return res.status(401).json({ success: false, code: 'UNAUTHORIZED', error: '未登录或无权限', message: '未登录或无权限' });
  })();
});

// C 语言试卷页：把当前登录用户名注入到页面（window.__CS_USER__）。
// 为什么必须这么做 —— exam-sync.js 把作答记录写在 localStorage，键名原本只有「卷号」，
// 同一浏览器换个账号登录就会读到上一个人的作答，页面还会把这份作答「补传」进新账号的云端存档，
// 造成 A 做的题 B 打开就是已做完、做不了。前端靠这个变量给存储键加用户命名空间。
// 只注入白名单页面；内容含用户名，所以 ETag 天然按人区分，并显式标 private 防中间层缓存串号。
const EXAM_INJECT_PAGES = new Set(['choice.html', 'fill.html', 'explain.html', 'recover.html']);
const examPageCache = new Map(); // 绝对路径 -> { mtimeMs, html }，避免每次请求都读 274K 的文件
app.use('/exam/clang', (req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  const name = path.basename(req.path || '');
  if (!EXAM_INJECT_PAGES.has(name)) return next();
  const abs = path.join(__dirname, 'public', 'exam', 'clang', name);
  fs.stat(abs, (err, st) => {
    if (err) return next();
    const send = (html) => {
      const who = (req.session && req.session.user && req.session.user.username) || '';
      const tag = '\n<script>window.__CS_USER__=' + JSON.stringify(who) + ';</script>\n';
      res.type('html');
      res.set('Cache-Control', 'private, max-age=0, must-revalidate');
      res.send(html.replace(/<\/head>/i, tag + '</head>'));
    };
    const hit = examPageCache.get(abs);
    if (hit && hit.mtimeMs === st.mtimeMs) return send(hit.html);
    fs.readFile(abs, 'utf8', (e2, html) => {
      if (e2) return next();
      examPageCache.set(abs, { mtimeMs: st.mtimeMs, html });
      send(html);
    });
  });
});

// /video/*.mp4 统一长缓存：季节视频 14~23MB，过渡视频 17MB，
// 每次回源重校验都会让首屏卡。所有视频 URL 均带 ?v= 版本号（单一源 frontend/src/transferVideo.js），
// 换片时必须改 VERSION，否则老用户会一直播旧片。
app.use('/video', (req, res, next) => {
  if (!/\.mp4$/i.test(req.path)) return next();
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  next();
});

// 静态文件（public 目录下的所有文件可直接访问）
// redirect: false 防止目录名（如 /exam）被重定向到 /exam/，避免破坏 SPA 路由
app.use(express.static(path.join(__dirname, 'public'), { index: false, redirect: false }));

// 构建产物资源：Vite 以绝对路径 /assets/... 引用，实际位于 dist/assets/
// （未登录时兜底路由会 302 到登录页，导致模块脚本 MIME 错误白屏，故显式映射）
// Vite 产物文件名带内容 hash，可永久缓存：省掉每次导航对几十个资源的 304 协商。
// （html 本身不缓存，hash 变了自然拉新文件）
app.use('/assets', express.static(path.join(__dirname, 'dist', 'assets'), {
  immutable: true,
  maxAge: '1y',
}));

// ⛔ Express 4 不捕获 async handler 的 rejected promise：routes 里有上百个
// `router.get('/x', async ...)`，一旦 throw 请求会一直挂着，前端只能等 15s 超时。
// 在挂载前统一包一层，让错误走下面的全局错误中间件。
// ⚠️ 必须在 app.use 之前包装（挂载后再改 layer 不会重新分派）。
wrapRouterAsync(authRouter);
wrapRouterAsync(adminRouter);
wrapRouterAsync(apiRouter);
wrapRouterAsync(mpRouter);

// 登录鉴权路由（须在 apiRouter 之前挂载）
app.use('/api/auth', authRouter);

// 管理后台 API 路由
app.use('/api/admin', adminRouter);

// API 路由
app.use('/api', apiRouter);

// 未匹配的 /api/* 一律 404 JSON，不被 SPA 兜底吞成 HTML
app.use('/api', (req, res) => res.status(404).json({ error: '接口不存在' }));

// 判断是否已登录
function isLoggedIn(req) {
  return !!(req.session && req.session.user);
}

// 登录前页面：未登录返回 SPA 入口（Vue 的 LoginView 组件处理登录），
// 已登录进应用。
// 登录页已迁移为 Vue SPA 组件；独立 EJS 模板登录页已于 2026-10-04（去 C 语言改造）删除，
// 这里不再回退到视图，避免视图缺失时报错。
const spaHtmlPath = path.join(__dirname, 'dist', 'index.html');
function renderLogin(req, res) {
  if (fs.existsSync(spaHtmlPath)) {
    return res.sendFile(spaHtmlPath);
  }
  res.status(503).send('前端尚未构建，请先执行 npm run build');
}
app.get(['/', '/login', '/login.html'], (req, res) => {
  if (isLoggedIn(req)) {
    // 已登录：统一重定向到 SPA 入口首页
    return res.redirect('/home');
  }
  renderLogin(req, res);
});

// 密码重置页面
app.get('/reset-password', (req, res) => {
  res.render('reset-password', { token: req.query.token || '' });
});

// 管理后台页面：Vue 多页入口（dist/admin.html，未构建时提示）
// /admin/* 深链接同样返回后台壳（前端为 hash 路由，不依赖路径）
// 【安全说明】：/admin 页面（含登录表单）对访客可见（登录页必须可访问），
// 但后台真实数据受 API 层 requireAdmin 保护。前端 booting 阶段会遮罩，
// 未登录时仅渲染登录表单，后台主框架通过 v-if 完全隔离。
app.get(['/admin', '/admin.html', '/admin/*'], (req, res) => {
  const adminHtmlPath = path.join(__dirname, 'dist', 'admin.html');
  if (fs.existsSync(adminHtmlPath)) {
    return res.sendFile(adminHtmlPath);
  }
  res.status(404).send('管理后台未构建，请先执行 npm run build');
});

// 应用页：未登录回登录页，未选站点回功能首页，已登录重定向到 SPA 首页
app.get('/app', (req, res) => {
  if (!isLoggedIn(req)) {
    return res.redirect('/');
  }
  return res.redirect('/home');
});

// 2026-12-14：任务清单/思维导图已从 SPA 迁移为独立静态页，旧 SPA 链接 301 到新静态页（兼容书签/分享链接）
app.get(['/tasks', '/mindmap'], (req, res) => {
  return res.redirect(301, req.path + '.html');
});

// SPA 入口 — 处理所有非 API、非管理员页面路径
// 旧版 .html 路径重定向到无后缀版本（兼容书签/分享链接）
app.get('*', (req, res) => {
  if (!isLoggedIn(req)) {
    return res.redirect('/');
  }
  // 旧版 .html 路径 → 重定向到无后缀 SPA 路由（仅限根级，兼容旧书签）
  if (req.path.endsWith('.html') && !req.path.startsWith('/admin')) {
    // ⛔ 子目录下的 .html 如果走到这里，说明 express.static 没命中 = 文件不存在。
    // 直接 404，别再 302 到 SPA —— 否则静态页文件名写错会被 SPA 静默吞掉，
    // 表现为「页面能打开但内容是首页」，排查时极难发现。
    if (req.path.indexOf('/', 1) !== -1) {
      return res.status(404).type('text/plain; charset=utf-8').send('页面不存在');
    }
    const spaPath = req.path.replace(/\.html$/, '');
    return res.redirect(spaPath || '/home');
  }
  // 构建产物 SPA 入口
  const spaHtmlPath = path.join(__dirname, 'dist', 'index.html');
  if (fs.existsSync(spaHtmlPath)) {
    return res.sendFile(spaHtmlPath);
  }
  // 兜底：回退到旧的 home.html
  res.sendFile(htmlFile);
});

// ==================== 全局错误中间件 ====================
// 必须放在所有路由（含上面的 SPA 兜底）之后：Express 靠 4 个参数识别错误处理器。
// 配合 middleware/wrapAsyncRouter.js，async 路由抛错也会落到这里，
// 而不是让请求一直挂着等前端 15s 超时。
app.use((err, req, res, next) => {
  console.error('[HTTP] 未处理错误', req.method, req.originalUrl, (err && err.stack) || err);
  if (res.headersSent) return next(err);
  if (req.path === '/api' || req.path.indexOf('/api/') === 0) {
    return res.status(500).json({ error: '服务器开小差了，请稍后重试' });
  }
  res.status(500).type('text/plain; charset=utf-8').send('服务器出错，请刷新页面重试');
});

// ==================== 进程级错误处理 ====================
// unhandledRejection：绝大多数是单个请求的异步错误，记日志即可。
// Node 15+ 默认会因此退出进程，这里显式接管，避免一个坏请求带走整站。
process.on('unhandledRejection', (reason) => {
  console.error('[FATAL] unhandledRejection:', (reason && reason.stack) || reason);
});

// uncaughtException：进程状态可能已不可信，但**不能一有异常就整站断**。
// 策略：可恢复的连接类错误直接忽略；其余 90 秒内累计 3 次才退出交给 pm2 重启。
const IGNORABLE_CODES = new Set(['EPIPE', 'ECONNRESET', 'ETIMEDOUT', 'ECONNABORTED', 'ERR_STREAM_DESTROYED']);
let uncaughtCount = 0;
let uncaughtSince = 0;

process.on('uncaughtException', (err) => {
  const code = err && (err.code || (err.cause && err.cause.code));
  if (code && IGNORABLE_CODES.has(code)) {
    console.warn('[server] 忽略可恢复的连接异常:', code);
    return;
  }
  console.error('[FATAL] uncaughtException:', (err && err.stack) || err);
  const now = Date.now();
  if (!uncaughtSince || now - uncaughtSince > 90000) {
    uncaughtSince = now;
    uncaughtCount = 0;
  }
  uncaughtCount += 1;
  if (uncaughtCount >= 3) {
    console.error(`[FATAL] 90s 内第 ${uncaughtCount} 次未捕获异常，退出交由 pm2 重启`);
    shutdown(1);
  } else {
    console.warn(`[server] 已降级继续运行（${uncaughtCount}/3），请尽快排查上面的堆栈`);
  }
});

// 优雅退出：停止接收新连接 → 等在途请求收尾（最多 1.5s）→ 关 MySQL
let httpServer = null;
async function shutdown(code = 0) {
  console.log('\n[server] 正在关闭...');
  if (httpServer) {
    await new Promise((resolve) => {
      const t = setTimeout(resolve, 1500);
      try { httpServer.close(() => { clearTimeout(t); resolve(); }); } catch (e) { clearTimeout(t); resolve(); }
    });
  }
  try { await mysql.close(); } catch (e) {}
  process.exit(code);
}
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

(async () => {
  try {
    // 启动前初始化 MySQL（建库建表）；失败则明确报错退出，避免带病运行
    await mysql.ensureReady();
    // 将 config/users.js 中的静态账号（如 ADMIN）补入 accounts 表，
    // 否则这些账号无法更新头像/昵称等个人资料（PATCH /api/auth/me 会因查不到记录而失败）。
    await db.migrateFromJson();
    // 十级制（2026-11-24）：旧库 level 列最高 50，启动时按 total_exp 全量重算，
    // 否则排行榜 / 后台分布 / LV 文案会继续显示 Lv12、Lv40 这类已不存在的等级。
    await db.migrateLevelScale10();
  } catch (err) {
    console.error('[server] MySQL 初始化失败，请确认数据库已启动且 .env 配置正确。');
    console.error(err.message);
    process.exit(1);
  }
  httpServer = app.listen(config.port, () => {
    console.log(`运行在 http://localhost:${config.port}`);
  });
  startAutoBackup();
})();

/* ==================== 每日自动备份 ====================
   原来只有后台「立即备份」按钮 —— 实测最近一份停在 2026-10-14（46 天前），
   全靠人记得点。这里每小时检查一次：距最近一份超过 24 小时就自动建一份，
   只保留最近 10 份（多出来的删掉，避免 data/backups 无限长）。
   启动 60 秒后先跑一次，避免刚部署完就断电没有当日备份。 */
const AUTO_BACKUP_KEEP = 10;
const AUTO_BACKUP_DAY = 24 * 60 * 60 * 1000;

async function autoBackupTick() {
  try {
    const list = db.listBackups();
    const newest = list[0];
    if (newest && Date.now() - new Date(newest.date).getTime() < AUTO_BACKUP_DAY) return;
    const result = await db.backupDatabase();
    console.log('[auto-backup] 已创建', result.name);
    db.listBackups().slice(AUTO_BACKUP_KEEP).forEach((b) => {
      try {
        fs.unlinkSync(path.join(__dirname, 'data', 'backups', b.name));
        console.log('[auto-backup] 清理旧备份', b.name);
      } catch (e) {
        console.warn('[auto-backup] 旧备份删除失败', b.name, e.message);
      }
    });
  } catch (err) {
    console.error('[auto-backup] 失败', err.message);
  }
}

function startAutoBackup() {
  setTimeout(autoBackupTick, 60 * 1000);
  const timer = setInterval(autoBackupTick, 60 * 60 * 1000);
  if (timer.unref) timer.unref();   // 别因为定时器让进程无法退出
}