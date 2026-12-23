/**
 * 微信小程序 API（/api/mp/*）
 *
 * 设计原则：
 *  - 只做"薄适配层"：业务逻辑全部复用 models/* 与 middleware/mpAuth，
 *    不复制 Web 端 apiRouter 里已有的规则（经验发放、站点过滤等）。
 *  - 一期只服务英语（grammar）站点，接口按小程序的使用习惯做聚合
 *    （如 GET /home 一次返回站点+经验+进度，减少移动端往返）。
 *  - 认证走 Bearer Token，不用 Cookie；本路由在 server.js 中挂载于
 *    session / csrfProtection 之前，Web 端链路完全不受影响。
 */
const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const fs = require('node:fs');
const path = require('node:path');

const contentModel = require('../models/contentModel');
const userModel = require('../models/userDataModel');
const extensionModel = require('../models/extensionModel');
const vipModel = require('../models/vipModel');
const noticeModel = require('../models/noticeModel');
const expEngine = require('../models/expModel');
const mpAuth = require('../middleware/mpAuth');
const mpRender = require('../utils/mpHtml');
const bcrypt = require('bcryptjs');
const crypto = require('node:crypto');
const store = require('../config/store');
const { sendWelcomeEmail, sendResetEmail } = require('../config/mailer');
const authRouter = require('./authRouter');
// user-data 的合并规则与 Web 端共用，保证两端写入结果一致
const {
  num,
  applyServerOwned,
  INDEPENDENT_FIELDS,
  mergeStudyStats,
  mergeVocab,
  mergeBadges,
} = require('../utils/studyDataMerge');

// 登录限流：与 Web 端同档，防暴力破解
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: '操作过于频繁，请 15 分钟后再试' },
});

// ---------- 工具 ----------
function noStore(res) {
  res.set('Cache-Control', 'no-store');
}

/** 章节树去掉服务端文件路径（sourceFile 是绝对路径，绝不下发） */
function publicChapters(chapters, completedSet) {
  return chapters.map((ch) => {
    const sections = ch.sections.map((s) => ({
      id: s.id,
      title: s.title,
      chapterId: s.chapterId,
      done: completedSet.has(s.id),
    }));
    return {
      id: ch.id,
      title: ch.title,
      folder: ch.folder,
      total: sections.length,
      done: sections.filter((s) => s.done).length,
      sections,
    };
  });
}

/** 本地日期键，与 expEngine.todayKey() 同一口径（都用服务器本地时区） */
function dateKeyOf(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** 按 studyRecords 逐日回溯算连击（口径同 Web 端 / utils/studyDataMerge） */
function calcStreakFromRecords(records, todayKey) {
  const rec = records || {};
  const has = (k) => num(rec[k]) > 0;
  const parts = String(todayKey).split('-').map(Number);
  const cursor = new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
  if (!has(todayKey)) cursor.setDate(cursor.getDate() - 1);
  let n = 0;
  while (has(dateKeyOf(cursor))) {
    n += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return n;
}

const WEEK_CN = ['日', '一', '二', '三', '四', '五', '六'];

/**
 * 首页统计。口径与 Web 端 HomeView 完全一致，两端数字必须能对上：
 *  - 今日学习分钟 = studyRecords[今天]
 *  - 每日目标分钟 = max(dailyGoal, 1) × 20（网站约定「一节 ≈ 20 分钟」）
 *  - 是否已打卡 = 今日分钟 > 0（Web 端「签到」就是给今天写一条记录，
 *    不是独立的签到表；小程序沿用同一语义，否则两端连击会各自为政）
 *  - 近 7 天趋势：label 用「周一…周日」，与 Web 端 miniTrend 一致
 */
function buildHomeStats(data) {
  const rec = (data && data.studyRecords) || {};
  const today = expEngine.todayKey();
  const todayMinutes = num(rec[today]);
  const dailyGoal = Math.max(num(data && data.dailyGoal, 1), 1);

  const recentDays = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    const key = dateKeyOf(d);
    recentDays.push({
      key,
      label: '周' + WEEK_CN[d.getDay()],
      minutes: num(rec[key]),
      isToday: i === 0,
    });
  }

  return {
    streak: calcStreakFromRecords(rec, today),
    totalStudyTime: num(data && data.totalStudyTime),
    todayMinutes,
    goalMinutes: dailyGoal * 20,
    dailyGoal,
    todaySigned: todayMinutes > 0,
    totalDays: num(data && data.totalDays),
    recentDays,
    // 日历要按天着色，必须知道历史上哪些天有记录。
    // 只回日期键、不回分钟数：键短（10 字符）且不含用户内容，体积可控。
    signedDays: Object.keys(rec).filter((k) => num(rec[k]) > 0).sort(),
  };
}

/** 读取用户数据并按需做等级惰性迁移（与 Web 端 /api/user-data 行为一致） */
async function readUserDataWithMigration(username, site) {
  const data = await userModel.readData(username, site);
  if (expEngine.migrateIfNeeded(data)) {
    await userModel.writeData(username, site, data);
  }
  return data;
}

// ==================== 登录 ====================
/**
 * POST /api/mp/login
 * body: { username, password }   username 支持用户名或邮箱
 * 返回: { token, expiresAt, user, site, exp }
 */
router.post('/login', loginLimiter, async (req, res) => {
  noStore(res);
  try {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string'
        || !username.trim() || !password) {
      return res.status(400).json({ error: '请输入账号和密码' });
    }

    const account = await mpAuth.verifyCredentials(username, password);
    if (!account) {
      // 不区分"账号不存在"与"密码错误"，避免账号枚举
      return res.status(401).json({ error: '账号或密码错误' });
    }

    const user = mpAuth.normalizeUser(account);
    const site = mpAuth.resolveSiteFor(user);
    if (!site) {
      return res.status(403).json({ error: '该账号未开通任何站点，请联系管理员' });
    }

    const { token, expiresAt } = await mpAuth.issueToken(account.username);
    mpAuth.purgeExpired(); // 顺带清理过期 token，失败不影响登录

    // 首次登录即返回站点与经验状态，小程序端省一次往返
    const data = await readUserDataWithMigration(account.username, site);

    res.json({
      success: true,
      token,
      expiresAt,
      user,
      site: mpAuth.publicSite(site),
      exp: expEngine.expInfo(data, { cap: await mpExpCap(req) }),
    });
  } catch (err) {
    console.error('[mp/login]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

// ==================== 注册 ====================
/* 与 Web 端 /api/auth/register 同逻辑：用户名 + 邮箱 + 密码，bcrypt 落盘。
   注册成功不自动登录（与 Web 端一致，避免多站点账号 site 错乱）。
   新账号默认仅开放英语站点（与 Web 端 REGISTER_DEFAULT_SITES 一致）。 */
router.post('/register', loginLimiter, async (req, res) => {
  noStore(res);
  try {
    const { username, password, email } = req.body || {};

    if (typeof username !== 'string' || !username.trim()) {
      return res.status(400).json({ error: '请输入账号' });
    }
    const uname = username.trim();

    if (typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ error: '密码至少 6 位' });
    }

    if (typeof email !== 'string' || !email.trim()
        || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ error: '请输入有效的邮箱地址' });
    }
    const emailClean = email.trim().toLowerCase();

    // 用户名/邮箱查重：与 Web 端一致，不暴露具体冲突原因，防枚举
    const users = await authRouter.liveUsers();
    if (users.some((u) => u.username && u.username.toLowerCase() === uname.toLowerCase())) {
      return res.status(400).json({ error: '注册失败，请稍后重试' });
    }
    if (await store.getAccountByEmail(emailClean)) {
      return res.status(400).json({ error: '注册失败，请稍后重试' });
    }

    const hash = bcrypt.hashSync(password, 10);
    const account = await store.addAccount({
      username: uname,
      displayName: uname,
      passwordHash: hash,
      allowedSites: ['grammar'],
      email: emailClean,
    });
    if (!account) {
      return res.status(400).json({ error: '注册失败，请稍后重试' });
    }
    authRouter.clearUsersCache();

    // 欢迎邮件异步发送，失败不阻塞注册
    sendWelcomeEmail(emailClean, uname).catch((err) => {
      console.error('[mp/register] 发送欢迎邮件失败:', err);
    });

    res.json({ success: true, message: '注册成功，请登录' });
  } catch (err) {
    console.error('[mp/register]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

// ==================== 忘记密码 ====================
/* 与 Web 端 /api/auth/forgot-password 同逻辑：向注册邮箱发送重置链接。
   无论邮箱是否存在都返回相同提示，防止账号枚举。 */
router.post('/forgot-password', loginLimiter, async (req, res) => {
  noStore(res);
  try {
    const { email } = req.body || {};
    if (!email || typeof email !== 'string' || !email.trim()) {
      return res.status(400).json({ error: '请输入邮箱地址' });
    }
    const emailClean = email.trim().toLowerCase();

    const account = await store.getAccountByEmail(emailClean);
    if (!account) {
      return res.json({ success: true, message: '如果该邮箱已注册，重置链接将发送到您的邮箱' });
    }

    const token = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 3600000).toISOString(); // 1 小时有效
    await store.updateAccount(account.username, {
      resetToken: token,
      resetTokenExpires: expires,
    });

    // 与 Web 端一致：重置页在网页端（/reset-password?token=…），邮件里给链接
    const resetLink = `${req.protocol}://${req.get('host')}/reset-password?token=${token}`;
    sendResetEmail(account.email || emailClean, resetLink).catch((err) => {
      console.error('[mp/forgot-password] 发送邮件失败:', err);
    });

    res.json({ success: true, message: '如果该邮箱已注册，重置链接将发送到您的邮箱' });
  } catch (err) {
    console.error('[mp/forgot-password]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

// ==================== 以下接口均需 Token ====================
router.use(mpAuth.requireMpAuth);

/**
 * POST /api/mp/heartbeat —— 在线心跳（后台「当前在线」的数据源）
 * 与网页端 /api/heartbeat 同一张 online_users 表、同一口径。
 * 失败静默：心跳是附加能力，不能影响用户体验。
 */
router.post('/heartbeat', async (req, res) => {
  noStore(res);
  try {
    const db = require('../db/database');
    await db.touchOnline(req.username, (req.site && req.site.key) || '');
    res.json({ success: true });
  } catch (err) {
    console.error('[mp/heartbeat]', err.message);
    res.json({ success: false });
  }
});

/**
 * POST /api/mp/logout
 * 撤销当前 token（服务端失效，不只是客户端清缓存）
 */
router.post('/logout', async (req, res) => {
  noStore(res);
  try {
    await mpAuth.revokeToken(req.mpToken);
    res.json({ success: true });
  } catch (err) {
    console.error('[mp/logout]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

/** GET /api/mp/me —— 登录态校验 + 站点信息（小程序启动时调用） */
router.get('/me', (req, res) => {
  noStore(res);
  res.json({
    success: true,
    user: req.mpUser,
    site: mpAuth.publicSite(req.site),
  });
});

/** GET /api/mp/site —— 站点展示配置 */
router.get('/site', (req, res) => {
  noStore(res);
  res.json(mpAuth.publicSite(req.site));
});

/**
 * GET /api/mp/home —— 首页聚合
 * 一次返回：站点 + 经验状态 + 总进度 + 章节进度
 */
router.get('/home', async (req, res) => {
  noStore(res);
  try {
    const [chapters, completed] = await Promise.all([
      contentModel.buildStructure(req.site),
      userModel.getCompletedSet(req.username, req.site),
    ]);
    const completedSet = new Set(completed);
    const data = await readUserDataWithMigration(req.username, req.site);

    const tree = publicChapters(chapters, completedSet);
    const total = tree.reduce((s, c) => s + c.total, 0);
    const done = tree.reduce((s, c) => s + c.done, 0);

    // 学习轨迹：按章节顺序收集已完成小节，反向取最近 4 条（与 Web 端 trail 同口径）
    const allDone = [];
    tree.forEach((ch) => ch.sections.forEach((s) => {
      if (s.done) allDone.push({ chTitle: ch.title, secTitle: s.title, secId: s.id });
    }));
    allDone.reverse();

    res.json({
      success: true,
      user: req.mpUser,
      site: mpAuth.publicSite(req.site),
      exp: expEngine.expInfo(data, { cap: await mpExpCap(req) }),
      progress: { total, done, percent: total ? Math.round((done / total) * 100) : 0 },
      stats: buildHomeStats(data),
      trail: allDone.slice(0, 4),
      chapters: tree,
    });
  } catch (err) {
    console.error('[mp/home]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

/**
 * POST /api/mp/signin —— 今日打卡签到
 *
 * Web 端的「签到」不是独立签到表，而是给 studyRecords[今天] 写一条 > 0 的记录
 * （见 HomeView.doSignin），打卡同时更新连击/累计天数并发放每日经验。
 * 小程序沿用同一语义 —— 两端必须用同一份 studyRecords，否则连击天数会各算各的。
 * 幂等：今天已有记录时直接返回，不重复发经验。
 */
router.post('/signin', async (req, res) => {
  noStore(res);
  try {
    const data = await readUserDataWithMigration(req.username, req.site);
    const today = expEngine.todayKey();
    const rec = Object.assign({}, data.studyRecords || {});

    // 已打卡：不重复发经验，但把统计回给前端，省掉它再拉一次首页
    if (num(rec[today]) > 0) {
      return res.json({
        success: true,
        alreadySigned: true,
        exp: expEngine.expInfo(data, { cap: await mpExpCap(req) }),
        stats: buildHomeStats(data),
      });
    }

    rec[today] = Math.max(1, num(rec[today]));
    data.studyRecords = rec;

    if (data.lastStudyDate !== today) {
      data.totalDays = num(data.totalDays) + 1;
      data.lastStudyDate = today;
    }
    data.streak = calcStreakFromRecords(rec, today);

    const cap = await mpExpCap(req);
    const result = expEngine.awardDailyStudy(data, data.streak, cap);
    await userModel.writeData(req.username, req.site, data);

    res.json({
      success: true,
      alreadySigned: false,
      exp: expEngine.expInfo(data, { expGained: result.granted, leveledUp: result.leveledUp, cap }),
      stats: buildHomeStats(data),
    });
  } catch (err) {
    console.error('[mp/signin]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

/** GET /api/mp/chapters —— 完整章节目录（含每节完成状态） */
router.get('/chapters', async (req, res) => {
  noStore(res);
  try {
    const [chapters, completed] = await Promise.all([
      contentModel.buildStructure(req.site),
      userModel.getCompletedSet(req.username, req.site),
    ]);
    res.json({ success: true, chapters: publicChapters(chapters, new Set(completed)) });
  } catch (err) {
    console.error('[mp/chapters]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

/**
 * GET /api/mp/content?sectionId=<folder/name.md>
 * 用查询参数而非路径参数：sectionId 含 "/" 与中文，走 path 容易被各层解码破坏。
 * 返回小程序可直接喂给 <rich-text> 的 HTML，以及原始 markdown 之外的元信息。
 */
router.get('/content', async (req, res) => {
  noStore(res);
  try {
    const sectionId = String(req.query.sectionId || '').trim();
    if (!sectionId) return res.status(400).json({ error: '缺少 sectionId' });
    // 防路径穿越：只允许 "目录/文件.md" 形式，禁止 ".."、反斜杠与绝对路径
    if (sectionId.includes('..') || sectionId.includes('\\')
        || !/^[^/\\]+\/[^/\\]+\.md$/.test(sectionId)) {
      return res.status(400).json({ error: '非法的 sectionId' });
    }

    // VIP 门控：课程 `==高亮==` 为 VIP 权益，普通档后端直接剥掉 <mark>（保留文字）
    const highlightOn = await mpCourseHighlightOn(req);
    const [content, completed] = await Promise.all([
      contentModel.getSectionContent(sectionId, req.site, { highlight: highlightOn }),
      userModel.getCompletedSet(req.username, req.site),
    ]);

    // 小节所属章节标题（面包屑用）
    const chapters = await contentModel.buildStructure(req.site);
    const folder = sectionId.split('/')[0];
    const chapter = chapters.find((c) => c.folder === folder);
    const index = chapter ? chapter.sections.findIndex((s) => s.id === sectionId) : -1;

    res.json({
      success: true,
      sectionId,
      title: content.title,
      chapterTitle: chapter ? chapter.title : '',
      index: index + 1,
      totalInChapter: chapter ? chapter.sections.length : 0,
      prevId: chapter && index > 0 ? chapter.sections[index - 1].id : null,
      nextId: chapter && index >= 0 && index < chapter.sections.length - 1
        ? chapter.sections[index + 1].id : null,
      done: completed.includes(sectionId),
      // false = 本账号无高亮权益（客户端不渲染高亮图例）
      highlight: highlightOn,
      html: mpRender.toMpHtml(content.html, { stripTitle: content.title }),
    });
  } catch (err) {
    if (String(err.message || '').includes('小节未找到')) {
      return res.status(404).json({ error: '小节未找到' });
    }
    console.error('[mp/content]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

/** GET /api/mp/progress —— 已完成小节 id 列表 */
router.get('/progress', async (req, res) => {
  noStore(res);
  try {
    const completed = await userModel.getCompletedSet(req.username, req.site);
    res.json({ success: true, completed });
  } catch (err) {
    console.error('[mp/progress-get]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

/**
 * POST /api/mp/progress
 * body: { sectionId, completed, sectionTitle }
 * 与 Web 端一致：服务端权威发放经验（首次完成防重），返回经验状态供前端动画
 */
router.post('/progress', async (req, res) => {
  noStore(res);
  try {
    const { sectionId, completed, sectionTitle } = req.body || {};
    if (!sectionId || typeof completed !== 'boolean') {
      return res.status(400).json({ error: '参数错误' });
    }
    await userModel.toggleProgress(req.username, req.site, String(sectionId), completed);

    let expResult = null;
    if (completed) {
      const data = await userModel.readData(req.username, req.site);
      const cap = await mpExpCap(req);
      const result = expEngine.awardSectionDone(data, String(sectionId), sectionTitle, cap);
      await userModel.writeData(req.username, req.site, data);
      expResult = expEngine.expInfo(data, {
        expGained: result.granted,
        leveledUp: result.leveledUp,
        cap,
      });
    }
    res.json({ success: true, exp: expResult });
  } catch (err) {
    console.error('[mp/progress-post]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

/** GET /api/mp/note?sectionId=xxx —— 读取某小节的笔记 */
router.get('/note', async (req, res) => {
  noStore(res);
  try {
    const sectionId = String(req.query.sectionId || '').trim();
    if (!sectionId) return res.status(400).json({ error: '缺少 sectionId' });
    const note = await userModel.getNote(req.username, req.site, sectionId);
    res.json({ success: true, note });
  } catch (err) {
    console.error('[mp/note-get]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

/** POST /api/mp/note —— 保存笔记（内容非空时发每日首篇笔记经验） */
router.post('/note', async (req, res) => {
  noStore(res);
  try {
    const { sectionId, content } = req.body || {};
    if (!sectionId) return res.status(400).json({ error: '缺少 sectionId' });
    if (String(content || '').length > 5000) {
      return res.status(400).json({ error: '笔记内容不能超过 5000 字' });
    }

    const data = await userModel.readData(req.username, req.site);
    if (!data.notes) data.notes = {};
    // 与网站端 /api/note 同口径：空内容 = 删除笔记，不写空记录
    if (content && String(content).trim()) {
      data.notes[String(sectionId)] = {
        content,
        updatedAt: new Date().toISOString(),
      };
    } else {
      delete data.notes[String(sectionId)];
    }

    let expResult = null;
    if (content && String(content).trim()) {
      const cap = await mpExpCap(req);
      const result = expEngine.awardNoteWrite(data, cap);
      expResult = expEngine.expInfo(data, { expGained: result.granted, leveledUp: result.leveledUp, cap });
    }
    await userModel.writeData(req.username, req.site, data);
    res.json({ success: true, exp: expResult });
  } catch (err) {
    console.error('[mp/note-post]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

// ==================== 任务清单 ====================
function normalizeTasks(arr) {
  if (!Array.isArray(arr)) return null;
  if (arr.length > 500) return null;
  return arr
    .filter((t) => t && typeof t === 'object')
    .map((t) => {
      const o = { ...t };
      if (typeof o.text !== 'string' || o.text.length > 200) {
        o.text = String(o.text == null ? '' : o.text).slice(0, 200);
      }
      return o;
    });
}

/** GET /api/mp/tasks */
router.get('/tasks', async (req, res) => {
  noStore(res);
  try {
    const data = await userModel.readData(req.username, req.site);
    res.json({ success: true, tasks: Array.isArray(data.tasks) ? data.tasks : [] });
  } catch (err) {
    console.error('[mp/tasks-get]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

/** POST /api/mp/tasks —— 整份替换（与 Web 端一致，客户端负责数组增删改） */
router.post('/tasks', async (req, res) => {
  noStore(res);
  try {
    const clean = normalizeTasks(req.body);
    if (!clean) return res.status(400).json({ error: '数据格式错误' });
    const data = await userModel.readData(req.username, req.site);
    data.tasks = clean;
    await userModel.writeData(req.username, req.site, data);
    res.json({ success: true, tasks: clean });
  } catch (err) {
    console.error('[mp/tasks-post]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

// ==================== 意见反馈 ====================
// 与 Web 端 POST /api/feedback 同表同校验，只是认证走 Token。
// 分类白名单必须与 apiRouter 保持一致，否则管理后台筛选会出现孤儿分类。
const FEEDBACK_CATEGORIES = new Set(['功能建议', '问题反馈', '内容纠错', '其他']);

/** POST /api/mp/feedback  body: { category, content } */
router.post('/feedback', async (req, res) => {
  noStore(res);
  try {
    const { category, content } = req.body || {};
    const text = String(content || '').trim();
    if (!text) return res.status(400).json({ error: '反馈内容不能为空' });
    if (text.length > 1000) return res.status(400).json({ error: '反馈内容不能超过 1000 字' });

    const database = require('../db/database');
    await database.addFeedback(
      req.username,
      FEEDBACK_CATEGORIES.has(category) ? category : '其他',
      text
    );
    res.status(201).json({ success: true });
  } catch (err) {
    console.error('[mp/feedback]', err);
    res.status(500).json({ error: '提交失败，请稍后重试' });
  }
});

// ==================== 排行榜 ====================
/** GET /api/mp/ranking?metric=exp|time|streak|sections&limit=50 */
// ==================== 排行榜 ====================
// ⚠️ withAvatar=false：头像是 base64 字符串（单人最大约 157KB），小程序排行榜
//    只用 avatarText 首字兜底渲染头像，不需要图片本身。带上它实测会让响应
//    从 1KB 涨到 226KB（limit=3 就有 2 个大头像）。网站端 RankingView.vue 要渲染
//    <img>，那边保持默认 true，别一起改。
router.get('/ranking', async (req, res) => {
  noStore(res);
  try {
    const database = require('../db/database'); // 延迟 require：与 apiRouter 保持一致
    const METRICS = new Set(['exp', 'time', 'streak', 'sections']);
    const metric = METRICS.has(String(req.query.metric)) ? String(req.query.metric) : 'exp';
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 100);

    const ranking = await database.getRanking(metric, limit, false);
    let mine = null;
    try { mine = await database.getRankOf(req.username, metric); } catch (_) { /* 无名次不致命 */ }
    // getRankOf 同样会带出自己的头像（只 1 份、体量可控），但列表里的一致性更重要：
    // 这里同步剥掉 mine.avatar，让小程序端「谁都没有图」而不是「只有我有」。
    if (mine && mine.avatar) { mine.avatar = null; }

    res.json({ success: true, metric, mine, ...ranking });
  } catch (err) {
    console.error('[mp/ranking]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

// ==================== 拓展知识 ====================
function isMpAdmin(req) {
  return !!(req.mpUser && req.mpUser.role === '管理员');
}

/**
 * 小程序端的角色快照（与网页端 apiRouter.sessionRole 同义）。
 * ⚠️ 小程序没有 express-session，角色挂在 mpAuth 注入的 req.mpUser 上。
 */
function mpRole(req) {
  return (req.mpUser && req.mpUser.role) || '';
}

/**
 * VIP 门控的**薄封装**（同网页端 apiRouter 的做法）：
 * 业务判定全在 `vipModel` 里，这里只加请求级缓存，不重复实现。
 * ⛔ 判定失败一律按"未授权/受限"处理（门控宁少不多）。
 */
function mpVipStatus(req) {
  if (req.__mpVipStatus === undefined) {
    req.__mpVipStatus = vipModel.vipStatusOf(req.username, mpRole(req)).catch(() => null);
  }
  return req.__mpVipStatus;
}

/**
 * 每日经验上限（与网页端 vipStatusOfReq(req).dailyExpCap 同一口径）。
 * ⚠️ expModel 的发放入口不传 cap 时会落到全局默认 400，
 *    普通账号（200 档）在小程序端就能拿双倍经验 —— 所有 award* 调用必须传这个值。
 */
async function mpExpCap(req) {
  try {
    const st = await mpVipStatus(req);
    return st ? st.dailyExpCap : undefined;
  } catch (_) {
    return undefined; // 判定失败交给 expModel 的保守默认，不放宽上限
  }
}

/** 拓展知识试读占比（1 = 全文；<1 = 只能看前 N%，如 0.2） */
async function mpExtensionPreviewRatio(req) {
  if (req.__mpExtRatio === undefined) {
    req.__mpExtRatio = vipModel.extensionPreviewRatio(req.username, mpRole(req)).catch(() => 0.2);
  }
  return req.__mpExtRatio;
}

/** 课程高亮（`==…==`）是否对该账号开放 */
async function mpCourseHighlightOn(req) {
  if (req.__mpHighlight === undefined) {
    try {
      const st = await mpVipStatus(req);
      req.__mpHighlight = vipModel.hasBenefit(st, 'courseHighlight');
    } catch (_) {
      req.__mpHighlight = false;
    }
  }
  return req.__mpHighlight;
}

/** GET /api/mp/extension —— 拓展文档列表（资料库分类仅管理员可见）
 *  variant='mp'：若 <extension-mp>/<同名文件> 存在则用手机版那份（更多说明见 extensionModel）。
 *  返回的每篇带 adapted 字段，表示"这篇已为手机端精简过"。
 *  VIP 门控：普通档每篇只可试读前 N%，列表挂 previewRatio 供客户端渲染底部遮罩。 */
router.get('/extension', async (req, res) => {
  noStore(res);
  try {
    const items = await extensionModel.list(req.site.key, req.username, 'mp');
    const visible = isMpAdmin(req) ? items : items.filter((d) => !d.library);
    const previewRatio = await mpExtensionPreviewRatio(req);
    const payload = Number.isFinite(previewRatio) && previewRatio < 1
      ? visible.map((d) => ({ ...d, previewRatio }))
      : visible;
    res.json({
      success: true,
      items: payload,
      previewRatio: Number.isFinite(previewRatio) ? previewRatio : 1,
    });
  } catch (err) {
    console.error('[mp/extension]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

// 注：此处原有 GET /api/mp/extension/file（小程序下载 PDF/Word 走系统预览）。
// 2026-09-30 决策：小程序不提供 PDF 预览 —— 且拓展知识目录（knowledge/extension）
// 内本来就没有 PDF/WORD 文档，该路由从未被真实使用。故连同小程序端的 openPdf 一并移除。
// 将来若确需支持这些格式，从 .workbuddy/backups/20260930/pdf/mpRouter.js.bak 恢复即可。

// 大文档分片缓存：单篇把 HTML 转内联样式 + 切片有开销（最长的文档 245KB），
// 用带 TTL 的小容量 LRU 避免每翻一片都重算；TTL 到期自动失效，兼顾后台改内容后的更新。
const EXT_CACHE_TTL_MS = 10 * 60 * 1000;
const EXT_CACHE_MAX = 8;
const extChunkCache = new Map(); // `${siteKey}|mp|${id}` -> { at, title, totalChars, chunks }

// 标题按**手机版**列表取：列表里被覆盖的文档与电脑版同名，所以标题一致；
// 传 'mp' 是为了将来万一手机版换了文件名，这里不会取到电脑版的标题。
async function findExtensionTitle(siteKey, username, id) {
  try {
    const cats = await extensionModel.list(siteKey, username, 'mp');
    for (const c of cats) {
      for (const d of (c.docs || [])) {
        if (d.id === id) return d.title || '';
      }
    }
  } catch (_) { /* 取不到标题不影响正文 */ }
  return '';
}

async function getExtensionChunks(siteKey, username, id, previewRatio) {
  // ⚠️ 缓存键必须带 'mp'：正文既分电脑版/手机版两套，键里不带变体就会串味
  // ⛔ 受限（试读）正文**绝不写缓存**：cacheKey 不含档位，写了会把截断稿串给 VIP；
  //    同时键里带档位后缀只是保险（真正决定的是下面 !restricted 才 set）。
  const restricted = Number.isFinite(previewRatio) && previewRatio > 0 && previewRatio < 1;
  const cacheKey = `${siteKey}|mp|${id}|${restricted ? 'r' + previewRatio : 'full'}`;
  const hit = extChunkCache.get(cacheKey);
  if (hit && Date.now() - hit.at < EXT_CACHE_TTL_MS) {
    extChunkCache.delete(cacheKey);
    extChunkCache.set(cacheKey, hit); // LRU 触达：移到队尾
    return hit;
  }

  // 手机版正文：优先 extension-mp 的同名文件，没有则回落电脑版
  const rawHtml = await extensionModel.getHtml(id, siteKey, username, 'mp', { previewRatio: restricted ? previewRatio : undefined });
  const html = mpRender.toMpHtml(rawHtml);
  // 纯文本长度作为"内容无损"的校验依据：
  // 分片会给续片补上重开的 <table> 等标签，所以各片拼接后的字符数必然大于原文，
  // 但标签剥离后的纯文本长度必须与原文完全一致 —— 客户端与测试都用这个做校验。
  const plainChars = html.replace(/<[^>]+>/g, '').length;

  const entry = {
    at: Date.now(),
    title: await findExtensionTitle(siteKey, username, id),
    totalChars: html.length,
    plainChars,
    restricted,
    chunks: mpRender.splitHtmlChunks(html),
  };

  // ⛔ 受限正文不写缓存（见上）
  if (!restricted) {
    extChunkCache.set(cacheKey, entry);
    while (extChunkCache.size > EXT_CACHE_MAX) {
      extChunkCache.delete(extChunkCache.keys().next().value);
    }
  }
  return entry;
}

/**
 * GET /api/mp/extension/content?id=xxx[&chunk=N]
 * 拓展文档正文。因单篇可能极大（最长 245KB HTML，rich-text 一次渲染会卡死真机），
 * 服务端按块级边界切成多片，客户端读到哪片请求哪片：
 *   不带 chunk 参数 → 返回第 0 片 + chunkCount，客户端据此决定后续还要拉几片
 */
router.get('/extension/content', async (req, res) => {
  noStore(res);
  try {
    const id = String(req.query.id || '').trim();
    if (!id) return res.status(400).json({ error: '缺少 id' });

    // id 的路径安全由 extensionModel.getHtml 内部校验（resolveDoc）
    // VIP 门控：普通档只可试读前 N%（与网页端 /api/extension/* 同口径）
    const previewRatio = await mpExtensionPreviewRatio(req);
    const entry = await getExtensionChunks(req.site.key, req.username, id, previewRatio);
    const chunkCount = entry.chunks.length;

    let index = parseInt(req.query.chunk, 10);
    if (!isFinite(index) || index < 0) index = 0;
    if (index >= chunkCount) return res.status(400).json({ error: '分片超出范围' });

    res.json({
      success: true,
      id,
      title: entry.title,
      chunkIndex: index,
      chunkCount,
      totalChars: entry.totalChars,
      plainChars: entry.plainChars,
      html: entry.chunks[index],
      // <1 = 试读档，客户端据此在最后一片后渲染"升级可看全文"遮罩
      previewRatio: Number.isFinite(previewRatio) ? previewRatio : 1,
    });
  } catch (err) {
    console.error('[mp/extension/content]', err);
    res.status(404).json({ error: '拓展知识未找到' });
  }
});

// ==================== 用户数据（vocab / badges / 学习统计） ====================
/**
 * GET /api/mp/user-data
 * 与 Web 端 /api/user-data 返回同一份数据（按 用户×站点 维度）。
 * 小程序用它读 vocab（背单词进度）、badges（已解锁徽章）、
 * studyRecords / sectionStudyTime（学习记录页的统计源）。
 */
router.get('/user-data', async (req, res) => {
  noStore(res);
  try {
    const data = await readUserDataWithMigration(req.username, req.site);
    res.json(data);
  } catch (err) {
    console.error('[mp/user-data-get]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

/**
 * POST /api/mp/user-data
 * 合并规则与 Web 端完全一致（见 utils/studyDataMerge）：
 * 服务端权威字段保留、学习统计跨设备取大、vocab 按键合并、badges 按 id 取并集。
 * 小程序只写自己关心的字段（vocab / badges），其余字段由服务端保留。
 */
router.post('/user-data', async (req, res) => {
  noStore(res);
  try {
    const incoming = req.body || {};
    const old = await userModel.readData(req.username, req.site);

    const merged = { ...old, ...incoming };
    // 与 Web 端一致：服务端权威字段无条件以 old 为准，新账号首次写入不能自带经验/等级
    applyServerOwned(merged, old);
    INDEPENDENT_FIELDS.forEach((f) => { if (old[f] !== undefined) merged[f] = old[f]; });
    Object.assign(merged, mergeStudyStats(old, incoming));

    const mergedVocab = mergeVocab(old, incoming);
    if (mergedVocab) merged.vocab = mergedVocab;

    const mergedBadges = mergeBadges(old, incoming);
    if (mergedBadges) merged.badges = mergedBadges;

    // 与 Web 端一致：今天第一次产生学习记录时发放每日经验 + 打卡加成
    let expResult = null;
    const today = expEngine.todayKey();
    const oldToday = num(old.studyRecords && old.studyRecords[today]);
    const newToday = num(merged.studyRecords && merged.studyRecords[today]);
    if (newToday > 0 && !(oldToday > 0)) {
      const cap = await mpExpCap(req);
      const result = expEngine.awardDailyStudy(merged, merged.streak, cap);
      expResult = expEngine.expInfo(merged, {
        expGained: result.granted,
        leveledUp: result.leveledUp,
        cap,
      });
    }

    await userModel.writeData(req.username, req.site, merged);

    // 记录真实学习时长 → study_records（与 Web 端 /api/user-data 同一口径）
    try {
      const delta = num(merged.totalStudyTime) - num(old.totalStudyTime);
      if (delta > 0) {
        const db = require('../db/database');
        await db.recordStudyTime(req.username, incoming.currentSection || 'unknown', delta);
      }
    } catch (e) {
      console.error('[mp/user-data-post] 记录学习时长失败:', e.message);
    }

    res.json({ success: true, exp: expResult });
  } catch (err) {
    console.error('[mp/user-data-post]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

// ==================== 个人资料（与网站端 PATCH /me 同一份数据） ====================
/**
 * POST /api/mp/profile   body: { displayName?, avatar?, signature? }
 *
 * 为什么需要它：小程序的昵称/头像原来只写本地 storage（`mp_me_profile`），
 * 顺手发的 `user-data.profile` 这个字段**后端从来没处理过**，等于发出去就被丢掉。
 * 而两端读取的都是同一张 `accounts` 表（`/api/mp/home` 的 user 来自 mpAuth 的
 * normalizeUser，源头就是 accounts）—— 读同源、写不落库，所以永远不同步。
 *
 * 字段名与校验**完全对齐网站端** `routes/authRouter.js` 的 PATCH /me：
 * 小程序用 nick，这里统一收 displayName，避免两套名字各存各的。
 * avatar 两端都是 data URI（accounts.avatar 是 LONGTEXT），形态天然一致，直接存。
 */
router.post('/profile', async (req, res) => {
  noStore(res);
  try {
    const { displayName, avatar, signature } = req.body || {};
    const updates = {};

    if (typeof displayName === 'string' && displayName.trim()) {
      updates.displayName = displayName.trim().slice(0, 20);   // 与设置页提示的 20 字一致
    }
    if (typeof signature === 'string') {
      updates.signature = signature.trim().slice(0, 50);       // 与网站端一致：最多 50 字
    }
    if (typeof avatar === 'string' && avatar.trim()) {
      const a = avatar.trim();
      // 只收可直接渲染的形态
      if (!/^data:image\//i.test(a) && !/^https:\/\//i.test(a)) {
        return res.status(400).json({ error: '头像格式不支持' });
      }
      // ⛔ 上限 600000 → 120000 字符（2026-10-02）
      //    头像最大显示就 40~80px，base64 存库放大 1.33 倍 —— 120KB 字符约合 90KB 图片，
      //    正常手机随手拍/截图的缩略头像远小于此，仍够用。
      //    旧上限 600KB 形同虚设：线上实测有个 157KB 的头像（21 万字符）就是这么进去的，
      //    再被排行榜原样透传给每个拉榜单的人 —— 一个人把所有人的响应拖到 200KB+。
      if (a.length > 120000) {
        return res.status(400).json({ error: '头像太大了，请换一张小一点的（限 90KB 内）' });
      }
      updates.avatar = a;
    }

    if (!Object.keys(updates).length) {
      return res.status(400).json({ error: '没有需要更新的内容' });
    }

    // 静态账号（config 里的账号不在 MySQL accounts 表）→ 与网站端一样存
    // user_data 的 __profile__ 保留行，否则这类账号改完仍然"只写在本地"。
    let next = await store.updateAccount(req.username, updates);
    if (!next) {
      await userModel.saveProfile(req.username, updates);
      next = Object.assign({ username: req.username }, (await userModel.getProfile(req.username)) || {});
    }

    // ⚠️ 必须清账号缓存。mpAuth 挂到 req.mpUser 上的资料来自 authRouter.liveUsers()，
    // 那里有 30 秒缓存 —— 不清的话，改完资料后 `/api/mp/home` 仍会返回旧昵称/头像，
    // 用户看到的就是"改了没生效"（端到端实测踩到过）。
    try { authRouter.clearUsersCache(); } catch (e) { /* 清不掉不影响本次已写入的数据 */ }

    res.json({
      success: true,
      user: {
        username: req.username,
        displayName: next.displayName || req.username,
        avatar: next.avatar || null,
        signature: next.signature || '',
      },
    });
  } catch (err) {
    console.error('[mp/profile]', err);
    res.status(500).json({ error: '保存失败，请稍后重试' });
  }
});

// ==================== 章节全文搜索 ====================
// 课程页的搜索框用它；与 Web 端 /api/search 同一实现（contentModel.searchContent）
router.get('/search', async (req, res) => {
  noStore(res);
  try {
    const q = String(req.query.q || '').trim();
    if (!q) return res.json([]);
    const results = await contentModel.searchContent(q, req.site);
    res.json(results);
  } catch (err) {
    console.error('[mp/search]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

// ==================== 背单词词库 ====================
// 词库本体在 public/wordbooks/（22 本 / 11 万词条，按学段分 7 组）：
//   index.json        词书元数据（id/title/group/star/count/coverage）
//   books/<id>.json    单本词库 { id,title,group,star,count,coverage,words[] }
//   covers/<id>.svg    封面（Nginx 直供；小程序 <image> 直接引用）
// 网页端直接 fetch 静态文件；小程序端没有这么大内存与解析预算，改由服务端解析后分页下发。
const VOCAB_DIR = path.join(__dirname, '..', 'public', 'wordbooks');
const VOCAB_BOOKS_DIR = path.join(VOCAB_DIR, 'books');
const VOCAB_INDEX_FILE = path.join(VOCAB_DIR, 'index.json');

// index.json 缓存带 mtime 校验：换书 / 改元数据后不用重启进程就能生效
let vocabIndexCache = { mtime: 0, data: null };

/** 读词书元数据列表（不加载词库本体，所以列表接口很轻） */
function loadVocabIndex() {
  const st = fs.statSync(VOCAB_INDEX_FILE);
  if (vocabIndexCache.data && vocabIndexCache.mtime === st.mtimeMs) return vocabIndexCache.data;
  const raw = JSON.parse(fs.readFileSync(VOCAB_INDEX_FILE, 'utf8'));
  const books = (Array.isArray(raw.books) ? raw.books : [])
    .filter((b) => b && b.id)
    .map((b) => ({
      key: b.id,
      name: b.title || b.id,
      group: b.group || '其他',
      star: !!b.star,
      count: Number(b.count) || 0,
      cover: '/wordbooks/covers/' + b.id + '.svg',
    }));
  vocabIndexCache = { mtime: st.mtimeMs, data: books };
  return books;
}

// 解析结果常驻内存：一本 8000 词解析后十几 MB，22 本全留会吃光内存 —— 只保留最近用过的 2 本。
// Map 保持插入顺序，队尾是最近用过的；超限就把队首（最久没用）删掉。
const VOCAB_CACHE_MAX = 2;
const vocabCache = new Map();

/** 词书 id 白名单校验：key 直接拼进文件名，不校验会被 ../../ 穿越读到任意文件 */
function isVocabBook(key) {
  if (!key || typeof key !== 'string') return false;
  try {
    return loadVocabIndex().some((b) => b.key === key);
  } catch (_) {
    return false;
  }
}

/** 词库里的一个词条 → 统一结构（字段与网页端 VocabularyView.parseWord 完全一致） */
function parseVocabWord(w) {
  if (!w || !w.w) return null;

  const defs = Array.isArray(w.defs) ? w.defs : [];
  const allTrans = defs
    .filter((d) => Array.isArray(d) && d[1])
    .map((d) => ({ pos: d[0] || '', def: d[1] }));
  const first = allTrans[0] || { pos: w.pos || '', def: '' };

  // 例句正文带 <em> 标出目标词：词库列表 / 复习卡等纯文本渲染处会露出标签，
  // 统一在解析层剥掉（高亮属于渲染层锦上添花，不值得让每个渲染点都感知标签）
  const ex = w.ex || {};
  const stripEm = (s) => String(s || '').replace(/<\/?em>/g, '');

  // 短语是「英文 中文」一整条字符串，按第一个汉字切开（英文短语本身可能含空格）
  const phrases = (Array.isArray(w.phrases) ? w.phrases : [])
    .slice(0, 5)
    .map((s) => {
      const t = String(s || '').trim();
      const m = /[\u3400-\u9fff]/.exec(t);
      if (!m) return { phrase: t, meaning: '' };
      return { phrase: t.slice(0, m.index).trim(), meaning: t.slice(m.index).trim() };
    })
    .filter((p) => p.phrase);

  const synonyms = (Array.isArray(w.syn) ? w.syn : [])
    .filter((s) => typeof s === 'string' && s)
    .slice(0, 6);

  // 词族是 [[词, 释义]] 扁平数组（释义自带词性），包成一组以兼容旧的按词性分组结构
  const fam = (Array.isArray(w.family) ? w.family : []).filter((f) => Array.isArray(f) && f[0]);
  const wordFamily = fam.length
    ? [{ pos: '', words: fam.map((f) => ({ word: f[0], def: f[1] || '' })) }]
    : [];

  return {
    id: String(w.w).toLowerCase(),   // id 用单词本身：换书后同一个词的学习进度可共享
    word: w.w,
    phonetic: w.ph || '',
    phoneticUs: w.phUs || '',
    definition: first.def,
    allTrans,
    pos: first.pos || w.pos || '',
    example: stripEm(ex.en),
    exampleCn: stripEm(ex.cn),
    phrases,
    synonyms,
    remMethod: w.mem || '',
    wordFamily,
  };
}

function loadVocabBook(key) {
  if (!isVocabBook(key)) return null;
  if (vocabCache.has(key)) {
    const hit = vocabCache.get(key);
    vocabCache.delete(key); vocabCache.set(key, hit);   // 提到队尾＝最近用过
    return hit;
  }
  const file = path.join(VOCAB_BOOKS_DIR, key + '.json');
  if (!fs.existsSync(file)) return null;

  let raw;
  try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return null; }
  const words = (Array.isArray(raw && raw.words) ? raw.words : [])
    .map(parseVocabWord)
    .filter(Boolean);

  vocabCache.set(key, words);
  while (vocabCache.size > VOCAB_CACHE_MAX) vocabCache.delete(vocabCache.keys().next().value);
  return words;
}

router.get('/vocab/books', (req, res) => {
  noStore(res);
  try {
    // 只读 index.json，不加载词库本体 —— 22 本书的列表接口也在几毫秒内返回
    res.json(loadVocabIndex());
  } catch (err) {
    console.error('[mp/vocab-books]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

// 分页下发：一次最多 100 词，避免首屏拖一个几千词的 JSON
router.get('/vocab/words', (req, res) => {
  noStore(res);
  try {
    const key = String(req.query.book || '');
    const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 40, 1), 100);
    const words = loadVocabBook(key);
    if (!words) return res.status(404).json({ error: '词书不存在或词库文件缺失' });
    res.json({
      book: key,
      total: words.length,
      offset,
      limit,
      words: words.slice(offset, offset + limit),
    });
  } catch (err) {
    console.error('[mp/vocab-words]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

/**
 * 只返回词 id 列表（不带音标/释义/例句）。
 *
 * 🔴 为什么需要它（2026-10-06）：换词书弹层要显示「每本已学 N 词」，
 * 而进度表 `progress` 是**全局一份、key 就是单词本身** ——
 * 要算「这本书里我学过多少」，必须拿到这本书的**全部词 id** 才能求交集。
 * 但走 /vocab/words 拉全量是 68MB（22 本 × 数千词，含音标释义例句），
 * 弹层里干这个显然不可接受。
 * 这个接口把单本压到「几个 KB 的纯字符串数组」：
 * 专升本 4265 词 → 约 4265 × 8 字节 ≈ 34KB，22 本全拉也才 700KB 左右。
 *
 * ⚠️ 词书已在 vocabCache 里（loadVocabBook 是 LRU 缓存），所以这里是纯内存切片，
 *    不产生额外磁盘 IO。
 */
router.get('/vocab/book-ids', (req, res) => {
  noStore(res);
  try {
    const key = String(req.query.book || '');
    const words = loadVocabBook(key);
    if (!words) return res.status(404).json({ error: '词书不存在或词库文件缺失' });
    res.json({ book: key, total: words.length, ids: words.map((w) => w.id) });
  } catch (err) {
    console.error('[mp/vocab-book-ids]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

// ==================== 思维导图（语法知识地图） ====================
// 数据是 public/mindmap.json —— 由 .workbuddy/extract-mindmap.js 从
// public/mind-map.html 内联的数据字面量抽出来（页面没有独立数据文件）。
// 整份下发（约 414KB，8 分支 / 106 分类节点 / 203 考点叶子），
// 小程序端一次拉取后缓存在本地，避免每次进页面都传大包。
//
// ⚠️ 缓存带 mtime 校验：重新抽取数据后**不用重启进程**就能生效。
// （models/extensionModel.js 曾因"缓存永不过期"踩过坑，这里不重蹈。）
const MINDMAP_FILE = path.join(__dirname, '..', 'public', 'mindmap.json');
let mindmapCache = { mtimeMs: 0, data: null };

function loadMindMap() {
  const st = fs.statSync(MINDMAP_FILE);
  if (mindmapCache.data && mindmapCache.mtimeMs === st.mtimeMs) return mindmapCache.data;
  const data = JSON.parse(fs.readFileSync(MINDMAP_FILE, 'utf8'));
  mindmapCache = { mtimeMs: st.mtimeMs, data };
  return data;
}

/** GET /api/mp/mindmap —— 语法知识地图（分支树 + 全部考点学习卡） */
router.get('/mindmap', async (req, res) => {
  noStore(res);
  try {
    const data = loadMindMap();
    res.json({
      success: true,
      version: data.version || 1,
      colors: data.colors || [],
      branches: data.branches || [],
    });
  } catch (err) {
    console.error('[mp/mindmap]', err);
    res.status(500).json({ error: '思维导图数据缺失或损坏' });
  }
});

// ==================== 功能更新公告 ====================
// 与网页端 /api/notices 共用同一张 notices 表、同一套字段
// （title / tag / summary / items / ctaLabel / ctaTo / tip / sites / revision）。
// 差别只在：这里走 Bearer 鉴权，站点取自 req.site.key。
//
// 已读判定按「各端本地各记一份」（产品决策）：小程序记在 wx.storage，
// 所以电脑上看过的公告，手机上仍会再弹一次。
// 将来要改成跨端同步，把 seen 挪进 user_data 即可（两端读同一份）。
router.get('/notices', async (req, res) => {
  noStore(res);
  try {
    const notices = await noticeModel.listPublished(req.site.key);
    res.json({ success: true, notices });
  } catch (err) {
    console.error('[mp/notices]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

// 兜底：/api/mp 下未匹配的路径直接 404，
// 避免请求继续流向 session / csrfProtection 后面的 Web 端路由造成语义混乱
router.use((req, res) => {
  res.status(404).json({ error: '接口不存在' });
});

module.exports = router;
