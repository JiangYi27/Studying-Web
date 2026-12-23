const express = require('express');
const router = express.Router();
const contentModel = require('../models/contentModel');
const extensionModel = require('../models/extensionModel');
const userModel = require('../models/userDataModel');
const noticeModel = require('../models/noticeModel');
const messageModel = require('../models/messageModel');
const expEngine = require('../models/expModel');
// 幸运刮刮乐：奖池与抽签只在服务端（config/scratch-pool.js），前端不掌握权重
const scratchPool = require('../config/scratch-pool');
// 拓展知识「推荐」篇目（管理员后台可勾选，写入 config/extension-recommended.json）
const extensionRecommended = require('../config/extension-recommended');
const requireAuth = require('../middleware/requireAuth');
const config = require('../config');
const featureRegistry = require('../config/features');
// 内容安全检查（词表见 config/content-guard/，引擎见 utils/contentGuard/）
const contentGuard = require('../utils/contentGuard');
// isAdminUser 实时校验管理员身份所用（与 middleware/requireAdmin.js 同源）
const store = require('../config/store');
const staticUsersConfig = require('../config/users.js');
// VIP 会员：三层判定（管理员 > VIP > 普通）。课程模块门控 + 每日经验上限分档都读它。
const vipModel = require('../models/vipModel');
// 站点默认外观：新用户的初始主题/欢迎区配色/字号/背景（后台可配，按站点分记）
const siteDefaults = require('../config/site-defaults');
const { getVipConfig } = require('../config/vip');
// user-data 的合并规则（服务端权威字段、统计跨设备合并、vocab 按键合并）
// 与小程序端 /api/mp/user-data 共用，避免两端规则漂移
const {
  num,
  applyServerOwned,
  INDEPENDENT_FIELDS,
  mergeStudyStats,
  mergeVocab,
  mergeBadges,
} = require('../utils/studyDataMerge');

// ---------- 排行榜（全站汇总，仅需登录、不要求选站） ----------
// ?metric=exp|time|streak|sections&limit=100；返回全站排行 + 当前用户名次
router.get('/ranking', requireAuth.requireAuthNoSite, async (req, res) => {
  try {
    const db = require('../db/database');
    const metric = String(req.query.metric || 'exp');
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 1), 200);
    const ranking = await db.getRanking(metric, limit);
    let mine = null;
    try {
      mine = await db.getRankOf(req.username, metric);
    } catch (_) {}
    res.json({ success: true, ...ranking, mine });
  } catch (err) {
    console.error('[api/ranking]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

// ---------- 在线心跳 ----------
// 前端打开站点后每 60 秒打一次点，后台「当前在线」读它。
// 与学习行为解耦：登录/浏览/看列表都算"在线"，不再依赖是否在学。
// 挂在全局 requireAuth 之前（同排行榜/反馈），因为不要求选站。
router.post('/heartbeat', requireAuth.requireAuthNoSite, async (req, res) => {
  try {
    const db = require('../db/database');
    await db.touchOnline(req.username, (req.site && req.site.key) || '');
    res.json({ success: true });
  } catch (err) {
    // 心跳失败不影响任何用户体验，静默返回 ok 即可（前端也不提示）
    console.error('[api/heartbeat]', err.message);
    res.json({ success: false });
  }
});

// ---------- 用户反馈 ----------
// 设置页"提交反馈"入口；与站点无关，须挂在全局 requireAuth 之前（同排行榜）
const FEEDBACK_CATEGORIES = new Set(['功能建议', '问题反馈', '内容纠错', '其他']);
router.post('/feedback', requireAuth.requireAuthNoSite, async (req, res) => {
  try {
    const { category, content } = req.body || {};
    let text = String(content || '').trim();
    if (!text) return res.status(400).json({ error: '反馈内容不能为空' });
    if (text.length > 1000) return res.status(400).json({ error: '反馈内容不能超过 1000 字' });
    const cat = FEEDBACK_CATEGORIES.has(category) ? category : '其他';

    // 内容检查（2026-10-10 起）。当前是 **observe 模式**：只记命中日志、原样放行 ——
    // 先攒真实命中数据，再决定要不要收紧。切档只改 config/content-guard/index.js。
    // ⚠️ guard() 内部自己兜住所有异常（失败一律放行）：内容审核是附加能力，
    //    绝不能因为自身故障让用户提交不了反馈。所以这里不需要再包 try。
    const checked = contentGuard.guard(text, { channel: 'feedback', username: req.username });
    if (checked.action === 'block') {
      // ⛔ 绝不能把命中的词回显给用户 —— 那等于送他一本测试字典，他会照着试边界
      return res.status(422).json({ error: '内容含违规信息，请修改后重试' });
    }
    text = checked.text;

    const db = require('../db/database');
    await db.addFeedback(req.username, cat, text);
    res.status(201).json({ success: true });
  } catch (err) {
    console.error('[api/feedback]', err);
    res.status(500).json({ error: '提交失败，请稍后重试' });
  }
});

// ---------- 站内私信（收件箱） ----------
// 与站点无关，挂在全局 requireAuth 之前（同反馈/心跳）；管理员发信单独校验角色。
router.get('/messages/unread', requireAuth.requireAuthNoSite, async (req, res) => {
  try {
    const unread = await messageModel.unreadCount(req.username);
    res.json({ success: true, unread });
  } catch (err) {
    console.error('[api/messages/unread]', err);
    res.status(500).json({ error: '获取未读数失败' });
  }
});

router.get('/messages', requireAuth.requireAuthNoSite, async (req, res) => {
  try {
    const messages = await messageModel.listInbox(req.username);
    const unread = messages.filter((m) => !m.isRead).length;
    res.json({ success: true, messages, unread });
  } catch (err) {
    console.error('[api/messages]', err);
    res.status(500).json({ error: '获取收件箱失败' });
  }
});

// 可选收件人（仅管理员）：给写信弹窗的下拉框用
router.get('/messages/recipients', requireAuth.requireAuthNoSite, async (req, res) => {
  try {
    if (!(await isAdminUser(req))) return res.status(403).json({ error: '仅管理员可用' });
    const recipients = await messageModel.listRecipients(req.username);
    res.json({ success: true, recipients });
  } catch (err) {
    console.error('[api/messages/recipients]', err);
    res.status(500).json({ error: '获取收件人列表失败' });
  }
});

// 已发出的信（仅管理员）：反馈页据此标记「已回复」，避免重复回复
router.get('/messages/sent', requireAuth.requireAuthNoSite, async (req, res) => {
  try {
    if (!(await isAdminUser(req))) return res.status(403).json({ error: '仅管理员可用' });
    const sent = await messageModel.listSent(req.username);
    res.json({ success: true, sent });
  } catch (err) {
    console.error('[api/messages/sent]', err);
    res.status(500).json({ error: '获取发信记录失败' });
  }
});

// 管理员发信
router.post('/messages/send', requireAuth.requireAuthNoSite, async (req, res) => {
  try {
    if (!(await isAdminUser(req))) return res.status(403).json({ error: '仅管理员可用' });
    const { to, title, content } = req.body || {};
    const text = String(content || '').trim();
    if (!text) return res.status(400).json({ error: '信件内容不能为空' });
    if (text.length > messageModel.MAX_CONTENT) {
      return res.status(400).json({ error: `信件内容不能超过 ${messageModel.MAX_CONTENT} 字` });
    }
    // 内容安全检查（observe 模式，原样放行；block 时不回显命中词）
    const checked = contentGuard.guard(text, { channel: 'message', username: req.username });
    if (checked.action === 'block') return res.status(422).json({ error: '内容含违规信息，请修改后重试' });

    const message = await messageModel.send(req.username, to, title, checked.text);
    if (!message) return res.status(400).json({ error: '收件人不存在或内容为空' });
    res.status(201).json({ success: true, message });
  } catch (err) {
    console.error('[api/messages/send]', err);
    res.status(500).json({ error: '发送失败，请稍后重试' });
  }
});

// 用户端：标记已读 / 全部已读 / 删除（模型层按 to_user 限定，改不到别人的信）
router.post('/messages/read-all', requireAuth.requireAuthNoSite, async (req, res) => {
  try {
    await messageModel.markAllRead(req.username);
    res.json({ success: true });
  } catch (err) {
    console.error('[api/messages/read-all]', err);
    res.status(500).json({ error: '操作失败' });
  }
});

router.post('/messages/:id/read', requireAuth.requireAuthNoSite, async (req, res) => {
  try {
    await messageModel.markRead(req.params.id, req.username);
    res.json({ success: true });
  } catch (err) {
    console.error('[api/messages/read]', err);
    res.status(500).json({ error: '操作失败' });
  }
});

router.delete('/messages/:id', requireAuth.requireAuthNoSite, async (req, res) => {
  try {
    await messageModel.remove(req.params.id, req.username);
    res.json({ success: true });
  } catch (err) {
    console.error('[api/messages/delete]', err);
    res.status(500).json({ error: '删除失败' });
  }
});

// 整个 API 需要登录后才能访问（/api/auth/* 独立挂载，不受影响）
// ---------- C 语言试卷存档（选择题 / 填空题 / 说明题，A/B 卷） ----------
// 三套卷子是独立静态 HTML（/exam/clang/*.html），不走 Vue 的 user-data 全量写回，
// 因为那份是全量快照合并，旧设备一刷新就会把新数据顶掉。
// 这里单独做「按卷 LWW + 交卷记录并集」，落盘在 clang 站的 user_data.data.exam 下：
// 不新增 site_key，免得后台「用户总数 / 活跃站点」被多出来的一行污染。
const EXAM_PAPERS = new Set(['choice', 'fill', 'explain']);
const EXAM_KEYS = new Set(['A', 'B', 'C', 'D', 'E', 'F', 'G']);
const EXAM_MAX_LOG = 120;

function examLogMerge(a, b) {
  const out = [];
  const seen = new Set();
  (Array.isArray(a) ? a : []).concat(Array.isArray(b) ? b : []).forEach((it) => {
    if (!it || typeof it !== 'object') return;
    const at = num(it.at);
    if (!at || seen.has(at)) return;
    seen.add(at);
    out.push({
      at,
      right: num(it.right),
      total: num(it.total),
      // 错题只存 id（题号会随卷内顺序变，id 是稳定主键）
      wrong: Array.isArray(it.wrong) ? it.wrong.slice(0, 400).map(String) : [],
    });
  });
  out.sort((x, y) => x.at - y.at);
  return out.slice(-EXAM_MAX_LOG);
}

router.get('/exam-state', requireAuth.requireAuthNoSite, async (req, res) => {
  try {
    const db = require('../db/database');
    const ud = (await db.getUserData(req.username, 'clang')) || {};
    res.json({ success: true, doc: (ud.exam && typeof ud.exam === 'object') ? ud.exam : {} });
  } catch (err) {
    console.error('[api/exam-state-get]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

router.post('/exam-state', requireAuth.requireAuthNoSite, async (req, res) => {
  try {
    const body = req.body || {};
    const paper = String(body.paper || '');
    const key = String(body.key || 'A');
    const payload = body.payload;
    if (!EXAM_PAPERS.has(paper) || !EXAM_KEYS.has(key) || !payload || typeof payload !== 'object') {
      return res.status(400).json({ error: '参数不正确' });
    }

    const db = require('../db/database');
    const ud = (await db.getUserData(req.username, 'clang')) || {};
    const doc = (ud.exam && typeof ud.exam === 'object') ? ud.exam : {};
    if (!doc[paper] || typeof doc[paper] !== 'object') doc[paper] = {};
    const old = doc[paper][key] || null;

    const at = num(payload.at);
    const prevAt = old ? num(old.at) : 0;
    // 时间戳更旧的那份不覆盖本体（防止另一台设备打开着的旧页面倒灌），但交卷记录照样并集
    const base = (old && prevAt > at) ? old : payload;
    doc[paper][key] = {
      ans: (base.ans && typeof base.ans === 'object' && !Array.isArray(base.ans)) ? base.ans : {},
      fav: Array.isArray(base.fav) ? base.fav.slice(0, 400).map(String) : [],
      sub: !!base.sub,
      at: Math.max(prevAt, at),
      log: examLogMerge(old && old.log, payload.log),
    };

    await db.updateUserData(req.username, 'clang', { exam: doc });
    res.json({ success: true, doc });
  } catch (err) {
    console.error('[api/exam-state-post]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

router.use(requireAuth);

// ---------- 幸运刮刮乐 ----------
// 一天一次真实发经验：抽签、防重、发奖全在服务端；前端只拿结果演动画。
// 防重双保险：data.scratch.date + expLog 里 source='scratch'；并发用 per-user 串行锁兜住。
// 同一用户的所有 user_data 读-改-写（刮刮乐发奖、/user-data 快照写回）必须串行，
// 否则 /user-data 的旧快照会覆盖 draw 刚写入的 scratch.date 与经验流水，
// 造成"抽过奖又被回滚 → 当天可重复抽、经验被抹掉"。
const userDataLocks = new Map();
async function withUserDataLock(key, task) {
  const prev = userDataLocks.get(key) || Promise.resolve();
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const chain = prev.then(() => gate);
  userDataLocks.set(key, chain);
  try {
    await prev;
    return await task();
  } finally {
    release();
    if (userDataLocks.get(key) === chain) userDataLocks.delete(key);
  }
}
// 兼容旧调用点（刮刮乐）；两者共用同一把锁，才能真正互斥。
const withScratchLock = withUserDataLock;
function userDataLockKey(req) {
  return `${req.username}@${(req.site && req.site.key) || 'default'}`;
}
function scratchOfToday(data) {
  const today = expEngine.todayKey();
  if (!data || !data.scratch || data.scratch.date !== today) return null;
  const prize = scratchPool.normalize(data.scratch.prize);
  if (!prize) return null;
  return { used: true, prize, at: data.scratch.at || null };
}
async function scratchCapRemaining(req, data) {
  const st = await vipStatusOfReq(req).catch(() => null);
  const cap = st && Number(st.dailyExpCap) > 0 ? Number(st.dailyExpCap) : undefined;
  return { cap, remaining: cap === undefined ? Infinity : Math.max(0, cap - expEngine.todayGained(data)) };
}

router.get('/scratch/status', async (req, res) => {
  try {
    const data = await userModel.readData(req.username, req.site);
    const hit = scratchOfToday(data);
    const legacy = !hit && expEngine.hasTodayGrant(data, 'scratch');
    const { remaining } = await scratchCapRemaining(req, data);
    res.json({
      success: true,
      used: !!(hit || legacy),
      prize: hit ? hit.prize : null,
      at: hit ? hit.at : null,
      full: remaining <= 0,
    });
  } catch (err) {
    console.error('[api/scratch/status]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

router.post('/scratch/draw', async (req, res) => {
  const key = `${req.username}@${(req.site && req.site.key) || 'default'}`;
  try {
    await withScratchLock(key, async () => {
      const data = await userModel.readData(req.username, req.site);
      const hit = scratchOfToday(data);
      if (hit || expEngine.hasTodayGrant(data, 'scratch')) {
        return res.json({ success: false, code: 'used', used: true, prize: hit ? hit.prize : null });
      }
      const { cap, remaining } = await scratchCapRemaining(req, data);
      if (remaining <= 0) {
        return res.json({ success: false, code: 'cap', used: false, full: true });
      }
      const prize = scratchPool.draw();
      const result = expEngine.awardScratch(data, prize.bonus, `幸运刮刮乐 · ${prize.label}`, cap);
      prize.granted = result.granted;
      data.scratch = { date: expEngine.todayKey(), at: Date.now(), prize };
      await userModel.writeData(req.username, req.site, data);
      const info = expEngine.expInfo(data, {
        expGained: result.granted,
        leveledUp: result.leveledUp,
        cap,
      });
      res.json({ success: true, prize, exp: info, used: true, at: data.scratch.at });
    });
  } catch (err) {
    console.error('[api/scratch/draw]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

// ---------- 功能更新公告（用户端） ----------
// 返回当前站点可见的已发布公告；已读判定在前端按 `${id}@${revision}` 记本地
router.get('/notices', async (req, res) => {
  try {
    const siteKey = req.site ? req.site.key : '';
    const notices = await noticeModel.listPublished(siteKey);
    res.json({ success: true, notices });
  } catch (err) {
    console.error('[api/notices]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

// 辅助：将站点配置中以“前端需要的字段”返回
function publicSite(site) {
  return {
    key: site.key,
    name: site.name,
    subtitle: site.subtitle,
    contentRoot: site.contentRoot,
    chaptersKey: site.chaptersKey,
    theme: site.theme,
    logoText: site.logoText,
    logo: site.logo,
    targetDate: site.targetDate,
    // 展开当前站点启用的功能（含图标/分组/排序/页面路径），由统一注册表生成
    features: featureRegistry.expandSiteFeatures(site.features, site.featureCustom),
    // 分组显示顺序（分组名数组，顺序即侧边栏渲染顺序）；未配置为空数组
    featureGroupOrder: site.featureGroupOrder || [],
    // 需要 VIP 才能学的课程模块（前端据此给模块卡片上锁；清单不是秘密，拦截仍在服务端）
    vipCourseModules: getVipConfig().vipCourseModules || [],
    // 站点默认外观：**只对还没自定义过的用户生效**的初始主题（后台「外观设置」可配）。
    // 前端 collectPrefs 的回落链 = 用户自定义 > 这里的 siteDefaults > theme.js 的 DEFAULT_PREFS。
    // ⚠️ 未配置时为空对象 {}，前端照旧走代码默认 —— 不要在这里填默认值，
    //    否则"没配过"和"配成默认值"两种情况就分不出来了。
    siteDefaults: siteDefaults.getSiteDefaults(site.key),
  };
}

// ---------- 站点配置 ----------
// 返回当前站点的展示配置（标题、主题色、倒计时目标等）
router.get('/site/config', (req, res) => {
  res.json(publicSite(req.site));
});

// ---------- 内容 ----------
// 获取完整目录树（按当前站点）
// ?module=xxx 只要某个模块的章节（语法 / 翻译 …）；不传 = 全部
router.get('/chapters', async (req, res) => {
  try {
    let chapters = await contentModel.buildStructure(req.site, req.query.module);
    // VIP 课程门控：把本账号无权访问的模块章节从**返回值**里滤掉。
    // ⚠️ filter 产生的是新数组，**绝不改 cachedChapters**（那是全量缓存，各模块页面共用）。
    const denied = await deniedCourseModules(req);
    if (denied.length) chapters = chapters.filter((c) => !denied.includes(c.module));
    res.json(chapters);
  } catch (err) {
    console.error('[api/chapters]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

// 获取小节内容（按章节文件夹 + 小节名称，前端使用此接口）
router.get('/content/:folder/:section', async (req, res) => {
  try {
    const { folder, section } = req.params;
    // VIP 课程门控：只藏目录是不够的 —— 直接拼 URL 也能取正文，所以这里必须再拦一次
    if (await isSectionDenied(req, folder)) {
      return res.status(403).json({ error: '该课程为 VIP 专享' });
    }
    const sectionId = folder + '/' + section + '.md';
    // VIP 分档：课程高亮（`==…==`）整功能开关。普通档不渲染 <mark>，前端也不显示图例项。
    const highlightOn = await courseHighlightOn(req);
    const content = await contentModel.getSectionContent(sectionId, req.site, { highlight: highlightOn });
    res.json({ ...content, highlight: highlightOn });
  } catch (err) {
    res.status(404).json({ error: '小节未找到' });
  }
});

// 搜索（按当前站点；?module=xxx 限定在该模块内搜）
router.get('/search', async (req, res) => {
  const { q } = req.query;
  if (!q) return res.json([]);
  try {
    // VIP 课程门控：普通账号的搜索结果里不该出现 VIP 模块的小节（否则等于给了内容入口）
    const denyModules = await deniedCourseModules(req);
    const results = await contentModel.searchContent(q, req.site, req.query.module, { denyModules });
    res.json(results);
  } catch (err) {
    console.error('[api/search]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

// ---------- 进度 ----------
// 完成小节：服务端权威发放经验（首次完成 +15，防重复），返回经验状态供顶栏动画
router.post('/progress', async (req, res) => {
  const { sectionId, completed, sectionTitle } = req.body;
  if (!sectionId || typeof completed !== 'boolean') {
    return res.status(400).json({ error: '参数错误' });
  }
  try {
    await userModel.toggleProgress(req.username, req.site, sectionId, completed);
    let expResult = null;
    if (completed) {
      // 每日上限按账号档位取（普通 200 / VIP 400 / 管理员 400）
      const st = await vipStatusOfReq(req).catch(() => null);
      const cap = st ? st.dailyExpCap : undefined;
      // 发放经验：读-发-写（awarded 防重，重复完成不重复发）
      const data = await userModel.readData(req.username, req.site);
      const result = expEngine.awardSectionDone(data, sectionId, sectionTitle, cap);
      await userModel.writeData(req.username, req.site, data);
      expResult = expEngine.expInfo(data, {
        expGained: result.granted,
        leveledUp: result.leveledUp,
        cap,
      });
    }
    res.json({ success: true, exp: expResult });
  } catch (err) {
    console.error('[api/progress]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

router.get('/progress', async (req, res) => {
  try {
    const completed = await userModel.getCompletedSet(req.username, req.site);
    res.json({ completed });
  } catch (err) {
    console.error('[api/progress-get]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

// ---------- 上次读到哪一节（跨设备断点） ----------
// 首页「继续学习」/「课程学习」入口要回到"上次读到的那一节"。
// 服务端存一份是为了**换设备也成立**（前端另有 localStorage 做即时兜底）；
// at 由服务端盖章，多端比较新旧时才不会因浏览器时钟偏移出错。
// 读取不需要单独接口：GET /user-data 会把整份 data 带回去（含 lastSection）。
router.post('/last-section', async (req, res) => {
  const { module, sectionId, chTitle, secTitle } = req.body || {};
  if (!module || !sectionId) {
    return res.status(400).json({ error: '参数错误' });
  }
  try {
    const lastSection = await userModel.setLastSection(req.username, req.site, {
      module, sectionId, chTitle, secTitle,
    });
    res.json({ success: true, lastSection });
  } catch (err) {
    console.error('[api/last-section]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

// ---------- 用户数据（持久化进度、笔记等，按 用户×站点） ----------
// 读取时惰性迁移：level 与 totalExp 曲线不符（老数据/导入）则重算并写回
router.get('/user-data', async (req, res) => {
  try {
    const data = await userModel.readData(req.username, req.site);
    if (expEngine.migrateIfNeeded(data)) {
      await userModel.writeData(req.username, req.site, data);
    }
    res.json(data);
  } catch (err) {
    console.error('[api/user-data]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

router.post('/user-data', async (req, res) => {
  try {
    // 读-改-写全过程与刮刮乐/其它 user_data 写入串行，避免旧快照覆盖刚发的奖励
    await withUserDataLock(userDataLockKey(req), async () => {
    const incoming = req.body || {};
    const old = await userModel.readData(req.username, req.site);

    // 合并策略：经验/独立接口字段保留服务端；学习统计跨设备合并；其余以前端为准
    const merged = { ...old, ...incoming };
    // 服务端权威字段无条件以 old 为准（old 没有则用安全基线）。
    // ⚠️ 不能写成 if (old[f] !== undefined)：新账号尚未建行时 old={}，
    //    那样前端就能在首次写入时直接塞 totalExp/level/awarded 满级刷榜。
    applyServerOwned(merged, old);
    INDEPENDENT_FIELDS.forEach((f) => { if (old[f] !== undefined) merged[f] = old[f]; });
    Object.assign(merged, mergeStudyStats(old, incoming));
    const mergedVocab = mergeVocab(old, incoming);
    if (mergedVocab) merged.vocab = mergedVocab;
    // 徽章按 id 取并集：网站端提交的是「页面打开那一刻」的旧快照，整份写回（{...old, ...incoming}）
    // 会把小程序刚解锁的徽章抹掉。此处与小程序端 mpRouter 的合并口径保持一致。
    const mergedBadges = mergeBadges(old, incoming);
    if (mergedBadges) merged.badges = mergedBadges;

    // 检测"今日首次学习"：旧数据今天没记录、新数据今天有 → 发放每日经验 + 打卡加成
    let expResult = null;
    const today = expEngine.todayKey();
    const oldToday = num(old.studyRecords && old.studyRecords[today]);
    const newToday = num(merged.studyRecords && merged.studyRecords[today]);
    if (newToday > 0 && !(oldToday > 0)) {
      // 每日上限按账号档位取（与 /progress 同一口径）
      const st = await vipStatusOfReq(req).catch(() => null);
      const cap = st ? st.dailyExpCap : undefined;
      const result = expEngine.awardDailyStudy(merged, merged.streak, cap);
      expResult = expEngine.expInfo(merged, {
        expGained: result.granted,
        leveledUp: result.leveledUp,
        cap,
      });
    }

    await userModel.writeData(req.username, req.site, merged);

    // 记录真实学习时长 → study_records（后台「当前在线 / 今日学习 / 活跃热力 / 章节排行」的数据源）。
    // 前端每满 1 分钟上报一次；用 totalStudyTime 的增量作为本次时长，落到当前小节。
    // 故意放在 writeData 之后、且失败不影响主流程：统计是附加能力，
    // 绝不能因为写统计失败让用户的学习进度写不进去。
    try {
      const delta = num(merged.totalStudyTime) - num(old.totalStudyTime);
      if (delta > 0) {
        const db = require('../db/database');
        await db.recordStudyTime(req.username, incoming.currentSection || 'unknown', delta);
      }
    } catch (e) {
      console.error('[api/user-data-post] 记录学习时长失败:', e.message);
    }

    res.json({ success: true, exp: expResult });
    }); // end withUserDataLock
  } catch (err) {
    console.error('[api/user-data-post]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

// ---------- 任务清单（按用户+站点存储，跨设备同步） ----------
router.get('/tasks', async (req, res) => {
  try {
    const data = await userModel.readData(req.username, req.site);
    res.json(Array.isArray(data.tasks) ? data.tasks : []);
  } catch (err) {
    console.error('[api/tasks]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

router.post('/tasks', async (req, res) => {
  try {
    const arr = req.body;
    if (!Array.isArray(arr)) return res.status(400).json({ error: '数据格式错误' });
    // 越界/异常任务数据防御：限制条数与字段长度，剔除非对象项
    if (arr.length > 500) return res.status(400).json({ error: '任务数量过多' });
    const clean = arr
      .filter((t) => t && typeof t === 'object')
      .map((t) => {
        const o = { ...t };
        if (typeof o.text !== 'string' || o.text.length > 200) o.text = String(o.text || '').slice(0, 200);
        return o;
      });
    const data = await userModel.readData(req.username, req.site);
    data.tasks = clean;
    await userModel.writeData(req.username, req.site, data);
    res.json({ success: true });
  } catch (err) {
    console.error('[api/tasks-post]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

// ---------- 新手引导偏好（按用户存储，跨设备同步） ----------
router.get('/tour', async (req, res) => {
  try {
    const data = await userModel.readData(req.username, req.site);
    const t = (data.tour && typeof data.tour === 'object') ? data.tour : {};
    res.json({ showCount: Number(t.showCount) || 0, disabled: !!t.disabled });
  } catch (err) {
    console.error('[api/tour]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

router.post('/tour', async (req, res) => {
  try {
    const body = (req.body && typeof req.body === 'object') ? req.body : {};
    const data = await userModel.readData(req.username, req.site);
    data.tour = {
      showCount: Number(body.showCount) || 0,
      disabled: !!body.disabled,
    };
    await userModel.writeData(req.username, req.site, data);
    res.json({ success: true });
  } catch (err) {
    console.error('[api/tour-post]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

// ---------- 笔记（改用查询参数避免路径问题） ----------
router.get('/note', async (req, res) => {
    const { sectionId } = req.query;
    if (!sectionId) return res.status(400).json({ error: '缺少 sectionId' });
    try {
        const note = await userModel.getNote(req.username, req.site, sectionId);
        res.json(note);
    } catch (err) {
        console.error('[api/note-get]', err);
        res.status(500).json({ error: '服务器内部错误，请稍后重试' });
    }
});

router.post('/note', async (req, res) => {
    const { sectionId, content } = req.body;
    if (!sectionId) return res.status(400).json({ error: '缺少 sectionId' });
    if (String(content || '').length > 5000) {
      return res.status(400).json({ error: '笔记内容不能超过 5000 字' });
    }
    try {
        // 读-发-写一体：保存笔记 + 每日首篇笔记经验（内容非空才算）
        const data = await userModel.readData(req.username, req.site);
        if (!data.notes) data.notes = {};
        // 空内容 = 删除这条笔记（用户清空即删），不再写入 content:'' 的空记录。
        // 否则「最近笔记」会出现"没写过却有一条空的"。
        if (content && String(content).trim()) {
            data.notes[sectionId] = { content, updatedAt: new Date().toISOString() };
        } else {
            delete data.notes[sectionId];
        }
        let expResult = null;
        if (content && String(content).trim()) {
            const st = await vipStatusOfReq(req).catch(() => null);
            const cap = st ? st.dailyExpCap : undefined;
            const result = expEngine.awardNoteWrite(data, cap);
            expResult = expEngine.expInfo(data, { expGained: result.granted, leveledUp: result.leveledUp, cap });
        }
        await userModel.writeData(req.username, req.site, data);
        res.json({ success: true, exp: expResult });
    } catch (err) {
        console.error('[api/note-post]', err);
        res.status(500).json({ error: '服务器内部错误，请稍后重试' });
    }
});

// ---------- 拓展知识（按站点分目录） ----------
/**
 * 判断是否管理员。
 *
 * 原实现只读 session 里的 role，管理员被降权后旧会话仍然有效，
 * 与 middleware/requireAdmin.js（实时查 DB）标准不一致。这里对齐 requireAdmin：
 *   1) session.role 先做快速否定，省掉非管理员的查库开销
 *   2) 命中后实时查 accounts 表确认未被降权
 *   3) 查库失败或账号尚未入库（migrateFromJson 未成功）时，按 config 静态账号兜底
 * 注意：这是 async，调用处必须 await。
 */
async function isAdminUser(req) {
  const u = req.session && req.session.user;
  if (!u || !u.username || u.role !== '管理员') return false;
  try {
    const acc = await store.getAccount(u.username);
    // 查到记录就以 DB 为准（可正确反映降权）；查不到才走静态兜底
    if (acc) return acc.role === '管理员';
  } catch (_) { /* 落到下面的静态账号兜底 */ }
  return staticUsersConfig.users.some(
    (x) => x.username
      && x.username.toLowerCase() === String(u.username).toLowerCase()
      && (!x.role || x.role === '管理员')
  );
}

/** 会话里的角色快照（省一次查库） */
function sessionRole(req) {
  return (req.session && req.session.user && req.session.user.role) || '';
}

/**
 * 本账号的 VIP 状态 —— 一次请求内只算一次（缓存 Promise 挂在 req 上）。
 * 三层判定的细节全在 vipModel 里。
 */
function vipStatusOfReq(req) {
  if (!req.__vipStatus) req.__vipStatus = vipModel.vipStatusOf(req.username, sessionRole(req));
  return req.__vipStatus;
}

/**
 * 本账号被挡下的课程模块清单（空数组 = 不挡）。
 * ⚠️ 判定实现在 `vipModel.deniedCourseModules` —— 这里只是"加个请求级缓存"的薄封装，
 *    业务逻辑不要往这个文件里搬（否则小程序端要再抄一份）。
 */
function deniedCourseModules(req) {
  if (!req.__deniedModules) req.__deniedModules = vipModel.deniedCourseModules(req.username, sessionRole(req));
  return req.__deniedModules;
}

/** 某小节所属的章节是否属于被挡下的模块（用于 /content 直取拦截） */
async function isSectionDenied(req, folder) {
  const denied = await deniedCourseModules(req);
  if (!denied.length) return false;
  try {
    const all = await contentModel.buildStructure(req.site); // 只读，绝不改缓存
    const owner = (Array.isArray(all) ? all : []).find((c) => c.id === folder);
    return !!(owner && denied.includes(owner.module));
  } catch (_) {
    return false;
  }
}

/**
 * 课程高亮（`==…==`）是否对该账号开放。
 * 普通档关掉 → 后端不渲染 <mark>、前端也不显示图例项（整个功能消失）。
 * ⚠️ 判定实现在 `vipModel.hasBenefit(status, 'courseHighlight')`。
 */
async function courseHighlightOn(req) {
  if (req.__courseHighlight == null) {
    try {
      const st = await vipStatusOfReq(req);
      req.__courseHighlight = vipModel.hasBenefit(st, 'courseHighlight');
    } catch (_) {
      req.__courseHighlight = false; // 判定失败按关闭处理（宁少不多）
    }
  }
  return req.__courseHighlight;
}

/** 拓展文档收藏（☆）是否对该账号开放（VIP 权益 extFavorite）。 */
async function extFavoriteOn(req) {
  if (req.__extFavorite == null) {
    try {
      const st = await vipStatusOfReq(req);
      req.__extFavorite = vipModel.hasBenefit(st, 'extFavorite');
    } catch (_) {
      req.__extFavorite = false;
    }
  }
  return req.__extFavorite;
}

/**
 * 拓展知识的档位试读占比。
 * @returns {Promise<number>} 1 = 全文（管理员 / 有 extensionFull 权益）；<1 = 只能看前 N（如 0.2）
 *
 * ⚠️ 判定实现在 `vipModel.extensionPreviewRatio`，这里只做请求级缓存。
 * ⚠️ 总闸关闭 = 全站免费：`extensionPreviewRatio` 会因为 hasBenefit 直接给 1（全文）。
 *    （2026-11-18 修正：旧语义是"关闸 → 人人退回试读档"，那让总闸看起来完全无效。）
 */
function extensionPreviewRatioFor(req) {
  if (req.__extPreviewRatio == null) req.__extPreviewRatio = vipModel.extensionPreviewRatio(req.username, sessionRole(req));
  return req.__extPreviewRatio;
}

/**
 * 把占比（<1 = 试读）挂到列表结果上，供前端渲染遮罩/角标。
 * ⛔ 只在 <1 时改写成新对象，全文档原样返回（不动 admin 的 library 等结构）。
 */
function attachPreviewRatio(data, ratio) {
  if (!Number.isFinite(ratio) || ratio >= 1) return data;
  if (Array.isArray(data)) return data.map((d) => ({ ...d, previewRatio: ratio }));
  if (data && typeof data === 'object') {
    if (Array.isArray(data.docs)) return { ...data, previewRatio: ratio, docs: data.docs.map((d) => ({ ...d, previewRatio: ratio })) };
    return { ...data, previewRatio: ratio };
  }
  return data;
}

// 获取某站点拓展知识文档列表（?site=siteKey；?all=true 获取所有站点）
router.get('/extension', async (req, res) => {
  try {
    // VIP 分档：普通档每篇只能试读前 N%（占比见 config/vip.js 的 extensionPreviewRatio）。
    // 列表本身不再隐藏分类（都可看），只把占比下发给前端做遮罩。
    const previewRatio = await extensionPreviewRatioFor(req);
    const opts = { previewRatio };
    if (req.query.all === 'true') {
      const items = await extensionModel.listAll(req.username, opts);
      return res.json(attachPreviewRatio(items, previewRatio));
    }
    const site = req.site.key;
    const items = await extensionModel.list(site, req.username, undefined, opts);
    res.json(attachPreviewRatio(items, previewRatio));
  } catch (err) {
    console.error('[api/extension]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

// 拓展知识「推荐」篇目 id 列表（管理员在后台勾选，前端据此排序+显示角标）。
// 注意：必须在 /extension/* 通配路由之前注册，否则会被通配路由拦截。
// 只下发 id，不涉及用户数据；站点取当前站点，与 /api/extension 保持一致。
router.get('/extension/recommended', (req, res) => {
  try {
    res.json({ ids: extensionRecommended.list(req.site.key) });
  } catch (err) {
    console.error('[api/ext-recommended]', err);
    res.json({ ids: [] }); // 配置损坏时退回原顺序，不能让列表页整个挂掉
  }
});

// 拓展文档收藏：读取当前用户在某文档的收藏集合 {itemKey: true, ...}
// 注意：必须在 /extension/* 通配路由之前注册，否则会被通配路由拦截
router.get('/extension/favorites', async (req, res) => {
  try {
    const doc = String(req.query.doc || '').trim();
    if (!doc) return res.status(400).json({ error: '缺少文档标识' });
    const favorites = await userModel.getExtFavorites(req.username, req.site, doc);
    res.json({ success: true, favorites });
  } catch (err) {
    console.error('[api/ext-favs-get]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

// 拓展文档收藏：设置/取消某文档某词条的收藏状态
router.post('/extension/favorites', async (req, res) => {
  try {
    // 收藏是 VIP 权益（extFavorite）：普通档即便前端藏了按钮，直接打接口也不该放行。
    if (!(await extFavoriteOn(req))) {
      return res.status(403).json({ error: '文档收藏为 VIP 权益，开通后即可使用' });
    }
    const { doc, itemKey, faved } = req.body || {};
    if (!doc || !itemKey) return res.status(400).json({ error: '参数错误' });
    await userModel.setExtFavorite(req.username, req.site, String(doc), String(itemKey), !!faved);
    res.json({ success: true });
  } catch (err) {
    console.error('[api/ext-favs-post]', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

// 获取单个拓展知识的 HTML 正文（?site=siteKey 可指定站点，默认当前站点）
router.get('/extension/*', async (req, res) => {
  try {
    const id = decodeURIComponent(req.params[0]);
    const site = req.query.site || req.site.key;
    // VIP 分档：正文也按档试读（只藏分类 Tab 的话，直接拼 id 就能取到全文）
    const previewRatio = await extensionPreviewRatioFor(req);
    const opts = { previewRatio };
    const html = await extensionModel.getHtml(id, site, req.username, undefined, opts);
    // 把占比一并回给前端，供渲染底部"试读结束"遮罩（<1 才有意义）
    res.json({ id, html, previewRatio: Number.isFinite(previewRatio) ? previewRatio : 1 });
  } catch (err) {
    res.status(404).json({ error: '拓展知识未找到' });
  }
});

module.exports = router;
