const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const crypto = require('node:crypto');
const rateLimit = require('express-rate-limit');
const config = require('../config');
const store = require('../config/store');
const { sendWelcomeEmail, sendResetEmail, sendVerifyCodeEmail } = require('../config/mailer');
const invite = require('../config/invite');
const emailCodeStore = require('../utils/emailCodeStore');
const { logout } = require('../middleware/sessionHandlers');
const userModel = require('../models/userDataModel');
const vipModel = require('../models/vipModel');
const { getVipConfig } = require('../config/vip');
const { listBenefitDefs } = require('../config/vip-benefits');

/**
 * VIP 摘要 + 权益定义。
 * ⚠️ 权益的 label/desc/icon 由**注册表**派生后随摘要下发 —— 前端（设置页 / 后台页）
 *    不再硬编码权益清单，加一条权益只改 config/vip-benefits.js 一处。
 */
function vipPayload(status) {
  if (!status) return null;
  return { ...status, benefitDefs: listBenefitDefs(getVipConfig()) };
}

/**
 * 档位生效摘要（前端唯一该读的口径）。
 * ⚠️ 包一层 try：档位判定失败绝不能挡住登录 / 取用户信息，退化为 null（前端按最保守处理）。
 */
async function entitlementsPayload(username, role) {
  try {
    return await vipModel.entitlementsOf(username, role);
  } catch (err) {
    console.error('[entitlements] 判定失败（按空处理）:', err.message);
    return null;
  }
}

// 登录/注册/找回密码限流：防暴力破解与批量注册
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: '操作过于频繁，请 15 分钟后再试' },
});

// 新注册账号默认仅开放英语站点（C 语言站点仅管理员保留）
const REGISTER_DEFAULT_SITES = ['grammar'];

// ==================== 辅助 ====================
// 静态账号（config 里的账号，不在 MySQL accounts 表）判定：
// 它的资料无法写入 accounts 表，改存 user_data 的 __profile__ 行，登录时合并。
function isStatic(username) {
  if (typeof username !== 'string' || !username.trim()) return false;
  const u = username.trim().toLowerCase();
  return Array.isArray(config.users) &&
    config.users.some((x) => x.username && x.username.toLowerCase() === u);
}
// 用户列表缓存（避免每次请求都查询数据库）
let cachedUsers = null;
let cacheTime = 0;
const CACHE_TTL = 30000; // 30秒缓存

// 实时账号表：静态（config）+ 注册（store/MySQL）。
// 静态账号密码已在 config/index.js 启动时 bcrypt 哈希化，统一使用 passwordHash 比对。
async function liveUsers() {
  // 缓存有效期内直接返回
  if (cachedUsers && Date.now() - cacheTime < CACHE_TTL) {
    return cachedUsers;
  }
  const staticUsers = config.users;
  const registeredUsers = (await store.listAccounts()).map((u) => ({
    username: u.username,
    displayName: u.displayName,
    avatar: u.avatar || null,
    signature: u.signature || '',
    allowedSites: u.allowedSites,
    passwordHash: u.passwordHash || null,
    role: u.role || '学习者',
    email: u.email || '',
  }));
  const staticNames = new Set(staticUsers.map((u) => u.username));
  cachedUsers = staticUsers.concat(
    registeredUsers.filter((u) => !staticNames.has(u.username))
  );
  cacheTime = Date.now();
  return cachedUsers;
}

// 清除用户缓存（在用户注册/修改/删除时调用）
function clearUsersCache() {
  cachedUsers = null;
  cacheTime = 0;
}

// 统一 bcrypt 比对（不再支持明文密码比对）
async function findUser(login, password) {
  if (typeof login !== 'string' || typeof password !== 'string') return null;
  const trimmed = login.trim().toLowerCase();
  const users = await liveUsers();
  let user;

  if (trimmed.includes('@')) {
    // 通过邮箱查找
    const account = await store.getAccountByEmail(trimmed);
    if (!account) return null;
    user = users.find(
      (u) => u.username && u.username.toLowerCase() === account.username.toLowerCase()
    );
  } else {
    // 通过用户名查找
    user = users.find(
      (u) => u.username && u.username.toLowerCase() === trimmed
    );
  }

  if (!user || !user.passwordHash) return null;
  try {
    return bcrypt.compareSync(password, user.passwordHash) ? user : null;
  } catch (_) {
    return null;
  }
}

// 账号是否已存在（静态或注册，实时查）
async function userExists(username) {
  const users = await liveUsers();
  return users.some(
    (u) => u.username && u.username.toLowerCase() === String(username).toLowerCase()
  );
}

// 邮箱是否已被注册
async function emailExists(email) {
  if (!email) return false;
  return !!(await store.getAccountByEmail(String(email).trim().toLowerCase()));
}

// 会话中的可访问站点（始终以账号配置为准，防止越权；
// 普通用户经 visibleSitesFor 过滤，仅英语站点，C 站点仅管理员保留）
function allowedSitesOf(user) {
  return config.visibleSitesFor(user);
}

// 把站点 key 展开为对象（含 name / icon 等展示信息）
function expandSites(keys) {
  const keysArr = Array.isArray(keys) ? keys : [];
  return keysArr
    .map((k) => config.siteByKey[k])
    .filter(Boolean)
    .map((s) => ({
      key: s.key,
      name: s.name,
      subtitle: s.subtitle,
      theme: s.theme,
      logoText: s.logoText,
      logo: s.logo,
      targetDate: s.targetDate,
      features: s.features || [],
    }));
}

// ==================== 登录 ====================
/* 登录成功返回该账号可访问的站点列表；前端据此展示站点选择（>1 时）或直接进入默认站 */
router.post('/login', loginLimiter, async (req, res) => {
  const { username, password, site, remember } = req.body || {};

  // 校验参数存在
  if (typeof username !== 'string' || typeof password !== 'string' ||
      !username.trim() || !password.trim()) {
    return res.status(400).json({ error: '请输入账号和密码' });
  }

  let user;
  try {
    user = await findUser(username, password);
  } catch (err) {
    console.error('[login]', err);
    return res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
  if (!user) {
    return res.status(401).json({ error: '账号或密码错误' });
  }

  // 静态账号资料补全：config 账号无数据库记录，登录时合并 user_data 的 __profile__ 资料
  let displayName = user.displayName;
  let avatar = user.avatar || null;
  let signature = user.signature || '';
  if (isStatic(user.username)) {
    try {
      const prof = await userModel.getProfile(user.username);
      if (prof) {
        if (prof.displayName) displayName = prof.displayName;
        if (prof.avatar) avatar = prof.avatar;
        if (prof.signature !== undefined) signature = prof.signature;
      }
    } catch (err) {
      console.error('[login] 读取静态账号资料失败:', err);
    }
  }

  // VIP 摘要（三层判定：管理员 > VIP > 普通）。判定只走 vipModel 一处，前端只消费。
  // 判定失败绝不能挡住登录 —— 兜住异常，退化为"无 VIP"。
  let vip = null;
  try {
    vip = vipPayload(await vipModel.vipStatusOf(user.username, user.role || '学习者'));
  } catch (err) {
    console.error('[login] VIP 判定失败（按非 VIP 处理）:', err.message);
  }
  // 档位生效摘要（前端据此锁外观 / 关高亮 / 禁收藏 / 拓展试读）
  const entitlements = await entitlementsPayload(user.username, user.role || '学习者');

  // 防会话固定：重新生成 session id
  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ error: '登录失败，请重试' });

    // 不勾「记住我」也享受服务端 30 天会话（server.js 的 SESSION_TTL + rolling）；
    // 勾选则延长到 90 天，适合固定在自己设备上学习的情况。
    if (remember) {
      req.session.cookie.maxAge = 90 * 24 * 60 * 60 * 1000;
    }

    const allowed = allowedSitesOf(user);

    // 站点选择：优先用请求中的站点（需在允许范围内），否则用唯一站点，否则为空
    let chosenSite = null;
    if (site && typeof site === 'string' && allowed.includes(site)) {
      chosenSite = site;
    } else if (allowed.length === 1) {
      chosenSite = allowed[0];
    }

    req.session.user = {
      username: user.username,
      displayName: displayName,
      avatar: avatar || null,
      signature: signature || '',
      email: user.email || '',
      role: user.role || '学习者',
      allowedSites: allowed,
    };
    req.session.site = chosenSite;

    // 登录后重新生成 CSRF token（session 已 regenerate，必须补种）
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');

    res.json({
      success: true,
      csrfToken: req.session.csrfToken,
      user: {
        username: user.username,
        displayName: displayName,
        avatar: avatar || null,
        signature: signature || '',
        email: user.email || '',
        role: user.role || '学习者'
      },
      sites: expandSites(allowed),
      site: chosenSite,
      isAdmin: user.role === '管理员',
      vip,
      entitlements,
    });
  });
});

// ==================== 注册配置 ====================
/* 登录页需要知道「邀请码通路是否开启」，才决定要不要显示「有邀请码」切换入口。
   只暴露布尔值，不泄露邀请码本身。 */
router.get('/register-config', (req, res) => {
  try {
    res.json({ inviteEnabled: !!invite.load().enabled });
  } catch (err) {
    console.error('[register-config]', err);
    res.json({ inviteEnabled: false });
  }
});

// ==================== 发送注册邮箱验证码 ====================
/* 普通用户注册的主通道：填邮箱 → 收 6 位码 → 注册时校验。
   三重限流在 emailCodeStore 里（同邮箱 60s 冷却 / 每邮箱每小时 5 封 / 每 IP 每小时 10 封），
   外面还有 loginLimiter 兜住单 IP 的总频次。 */
router.post('/send-code', loginLimiter, async (req, res) => {
  const email = String((req.body && req.body.email) || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: '请输入有效的邮箱地址' });
  }

  // 已注册的邮箱不必发码：注册场景下直接提示是惯例，也避免白花一封邮件
  if (await emailExists(email)) {
    return res.status(400).json({ error: '该邮箱已注册，请直接登录' });
  }

  const r = emailCodeStore.issue(email, req.ip || '');
  if (!r.ok) {
    const msg = {
      TOO_SOON: r.wait ? `发送太频繁，请 ${r.wait} 秒后再试` : '发送太频繁，请稍后再试',
      EMAIL_LIMIT: '该邮箱 1 小时内获取次数过多，请稍后再试',
      IP_LIMIT: '操作过于频繁，请稍后再试',
      BAD_EMAIL: '请输入有效的邮箱地址',
    }[r.reason] || '发送失败，请稍后再试';
    return res.status(429).json({ error: msg });
  }

  try {
    await sendVerifyCodeEmail(email, r.code, Math.round(r.ttl / 60000));
  } catch (err) {
    console.error('[send-code] 发送失败:', err);
    emailCodeStore.drop(email); // 没发出去就别占着这 60 秒冷却
    return res.status(500).json({ error: '验证码发送失败，请稍后重试' });
  }

  res.json({ success: true, message: '验证码已发送，请查收邮箱（也看一眼垃圾箱）', cooldown: 60 });
});

// ==================== 注册 ====================
/* 自助注册新账号：需要 用户名 + 邮箱 + 密码，bcrypt 哈希落盘。
   注册成功前必须通过验证，两条通路任一即可：
     - 邀请码（管理员自己用，或发给不想收邮件的人）：填对直接过
     - 邮箱验证码（默认通路）：不需要邀请码，收邮件即可
   注册成功后不自动登录——必须手动登录以确保 session.site 正确设置，
   否则多站点账号会陷入 /app ↔ / 死循环重定向。 */
router.post('/register', loginLimiter, async (req, res) => {
  const { username, password, displayName, email, inviteCode, emailCode } = req.body || {};

  if (typeof username !== 'string' || !username.trim()) {
    return res.status(400).json({ error: '请输入账号' });
  }
  const uname = username.trim();

  if (typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ error: '密码至少 6 位' });
  }

  if (typeof email !== 'string' || !email.trim() ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return res.status(400).json({ error: '请输入有效的邮箱地址' });
  }
  const emailClean = email.trim().toLowerCase();

  // 校验 displayName 长度（最长 50 字符）
  const displayNameClean = (typeof displayName === 'string' && displayName.trim())
    ? displayName.trim().slice(0, 50)
    : uname;

  // 检查邮箱是否已被注册
  if (await emailExists(emailClean)) {
    return res.status(400).json({ error: '注册失败，请稍后重试' });
  }

  // ===== 验证：邀请码 或 邮箱验证码，任一通过即可 =====
  // 先判邀请码；不通再校验邮箱验证码。两者都失败才拒绝，错误文案要能指导下一步动作。
  if (!invite.verify(inviteCode)) {
    const r = emailCodeStore.verify(emailClean, emailCode);
    if (!r.ok) {
      const msg = {
        NO_CODE: '请先获取邮箱验证码，或填写邀请码',
        EXPIRED: '验证码已过期，请重新获取',
        TOO_MANY: '验证码错误次数过多，请重新获取',
        MISMATCH: (r.left !== undefined && r.left > 0)
          ? `验证码不正确，还可尝试 ${r.left} 次`
          : '验证码不正确',
      }[r.reason] || '验证码不正确';
      return res.status(400).json({ error: msg });
    }
  }

  if (await userExists(uname)) {
    return res.status(400).json({ error: '注册失败，请稍后重试' });
  }

  const hash = bcrypt.hashSync(password, 10);
  let account;
  try {
    account = await store.addAccount({
      username: uname,
      displayName: displayNameClean,
      passwordHash: hash,
      allowedSites: REGISTER_DEFAULT_SITES,
      email: emailClean,
    });
  } catch (err) {
    console.error('[register] 写入账号失败:', err);
    return res.status(500).json({ error: '注册失败，请稍后重试' });
  }
  if (!account) {
    return res.status(400).json({ error: '注册失败，请稍后重试' });
  }

  // 清除用户缓存
  clearUsersCache();

  // 注册成功，发送欢迎邮件（异步，不阻塞响应）
  sendWelcomeEmail(emailClean, displayNameClean).catch((err) => {
    console.error('[register] 发送欢迎邮件失败:', err);
  });

  // 注册成功，不自动登录。让用户手动登录，确保 session.site 正确。
  res.json({ success: true, message: '注册成功，请登录' });
});

// ==================== 忘记密码 ====================
router.post('/forgot-password', loginLimiter, async (req, res) => {
  const { email } = req.body || {};

  if (!email || typeof email !== 'string' || !email.trim()) {
    return res.status(400).json({ error: '请输入邮箱地址' });
  }

  let account;
  try {
    account = await store.getAccountByEmail(email.trim().toLowerCase());
  } catch (err) {
    console.error('[forgot-password]', err);
    return res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
  // 无论邮箱是否存在，都返回相同提示，防止用户枚举
  if (!account) {
    return res.json({ success: true, message: '如果该邮箱已注册，重置链接将发送到您的邮箱' });
  }

  const token = crypto.randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + 3600000).toISOString(); // 1 小时

  await store.updateAccount(account.username, {
    resetToken: token,
    resetTokenExpires: expires,
  });

  const resetLink = `${req.protocol}://${req.get('host')}/reset-password?token=${token}`;
  try {
    await sendResetEmail(account.email || email.trim().toLowerCase(), resetLink);
  } catch (err) {
    console.error('[forgot-password] 发送邮件失败:', err);
    // 仍然返回成功，避免泄露信息
  }

  res.json({ success: true, message: '如果该邮箱已注册，重置链接将发送到您的邮箱' });
});

// ==================== 重置密码 ====================
router.post('/reset-password', async (req, res) => {
  const { token, newPassword } = req.body || {};

  if (!token || typeof token !== 'string') {
    return res.status(400).json({ error: '缺少重置令牌' });
  }

  if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
    return res.status(400).json({ error: '新密码至少 6 位' });
  }

  let account;
  try {
    account = await store.getAccountByResetToken(token);
  } catch (err) {
    console.error('[reset-password]', err);
    return res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
  if (!account) {
    return res.status(400).json({ error: '重置链接无效或已过期' });
  }

  const expires = new Date(account.resetTokenExpires);
  if (isNaN(expires.getTime()) || expires < new Date()) {
    return res.status(400).json({ error: '重置链接已过期，请重新申请' });
  }

  const hash = bcrypt.hashSync(newPassword, 10);
  await store.updateAccount(account.username, {
    passwordHash: hash,
    resetToken: null,
    resetTokenExpires: null,
  });
  // 改密后必须清缓存：liveUsers() 的缓存对象里含 passwordHash，而 findUser 走的正是它。
  // 不清的话最长 30 秒内新密码登录会失败（用户刚看到"重置成功"就被判密码错误）。
  clearUsersCache();

  res.json({ success: true, message: '密码重置成功，请使用新密码登录' });
});

// ==================== 验证重置令牌 ====================
router.get('/verify-reset-token', async (req, res) => {
  const { token } = req.query;
  if (!token) return res.status(400).json({ error: '缺少令牌' });

  let account;
  try {
    account = await store.getAccountByResetToken(token);
  } catch (err) {
    console.error('[verify-reset-token]', err);
    return res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
  if (!account) return res.status(400).json({ error: '无效的重置链接' });

  const expires = new Date(account.resetTokenExpires);
  if (isNaN(expires.getTime()) || expires < new Date()) {
    return res.status(400).json({ error: '重置链接已过期' });
  }

  res.json({ success: true });
});

// ==================== 选择站点 ====================
router.post('/select', (req, res) => {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: '未登录' });
  }
  const { site } = req.body || {};
  if (typeof site !== 'string' || !site.trim()) {
    return res.status(400).json({ error: '缺少站点参数' });
  }
  if (!allowedSitesOf(req.session.user).includes(site)) {
    return res.status(403).json({ error: '无权访问该站点' });
  }
  req.session.site = site;
  res.json({ success: true, site });
});

// ==================== 修改密码 ====================
router.post('/change-password', async (req, res) => {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: '未登录' });
  }
  const { currentPassword, newPassword, forceLogoutOthers } = req.body || {};
  const username = req.session.user.username;

  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: '请填写完整信息' });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ error: '新密码至少6位' });
  }

  // 查找用户
  const users = await liveUsers();
  const user = users.find(
    (u) => u.username && u.username.toLowerCase() === username.trim().toLowerCase()
  );
  if (!user) {
    return res.status(400).json({ error: '操作失败' });
  }

  // 验证当前密码（统一使用 bcrypt）
  let valid = false;
  if (user.passwordHash) {
    try {
      valid = bcrypt.compareSync(currentPassword, user.passwordHash);
    } catch (_) {
      valid = false;
    }
  }
  if (!valid) {
    return res.status(400).json({ error: '操作失败' });
  }

  // 更新密码
  const hash = bcrypt.hashSync(newPassword, 10);
  let updated;
  try {
    updated = await store.updateAccount(username, { passwordHash: hash });
  } catch (err) {
    console.error('[change-password]', err);
    return res.status(500).json({ error: '密码修改失败' });
  }
  if (!updated) {
    return res.status(500).json({ error: '密码修改失败' });
  }

  // 清除用户缓存
  clearUsersCache();

  // 若用户要求所有设备重新登录，则销毁当前会话（其它设备因会话缓存被清也会失效）
  if (forceLogoutOthers && req.session) {
    return req.session.destroy(() => {
      res.json({ success: true, message: '密码修改成功，所有设备已重新登录', loggedOut: true });
    });
  }

  res.json({ success: true, message: '密码修改成功' });
});

// ==================== 更新个人资料（头像/昵称/签名）====================
router.patch('/me', async (req, res) => {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: '未登录' });
  }
  const { displayName, avatar, signature } = req.body || {};
  const username = req.session.user.username;

  const updates = {};
  if (typeof displayName === 'string' && displayName.trim()) {
    updates.displayName = displayName.trim();
  }
  if (typeof avatar === 'string' && avatar.trim()) {
    const a = avatar.trim();
    // ⚠️ 这里原先**只 trim 就入库**，大小与格式都不校验 —— 和小程序端曾经 600KB 的
    //    上限一样形同虚设，于是有了线上那个 157KB 的头像，再被排行榜透传给所有人。
    //    口径与 mpRouter POST /profile 对齐（120000 字符 ≈ 90KB 图片）。
    if (!/^data:image\//i.test(a) && !/^https:\/\//i.test(a)) {
      return res.status(400).json({ error: '头像格式不支持' });
    }
    if (a.length > 120000) {
      return res.status(400).json({ error: '头像太大了，请换一张小一点的（限 90KB 内）' });
    }
    updates.avatar = a;
  }
  if (typeof signature === 'string') {
    updates.signature = signature.trim().slice(0, 50); // 最多50字
  }

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: '没有有效的更新字段' });
  }

  // 静态账号（config，不在 MySQL accounts 表）：资料保存在 user_data 的 __profile__ 行
  if (isStatic(username)) {
    let next;
    try {
      next = await userModel.saveProfile(username, {
        displayName: updates.displayName,
        signature: updates.signature,
        avatar: updates.avatar,
      });
    } catch (err) {
      console.error('[me-patch-static]', err);
      return res.status(500).json({ error: '操作失败' });
    }
    // 清账号缓存：小程序端（middleware/mpAuth → liveUsers）读的是这份缓存，
    // 不清的话网站改完资料，小程序最长 30 秒仍显示旧值。
    clearUsersCache();

    // ⚠️ 静态账号的权威资料在 __profile__，但 accounts 表里还留着 migrateFromJson
    //    时期的旧 avatar/displayName/signature，而**所有人**（排行榜 getRanking、
    //    后台用户列表、私信、小程序 liveUsers）读的都是 accounts。
    //    只写 __profile__ 的后果：顶栏/设置页显示新头像，排行榜和后台还是旧头像 ——
    //    2026-12-01 管理员换头像后就是这个现象（accounts 停在 10-06 那张）。
    //    这里同步一份，两处写成一致。失败不回滚：__profile__ 才是权威源，下次保存再补。
    try {
      await store.updateAccount(username, {
        displayName: next.displayName,
        avatar: next.avatar,
        signature: next.signature,
      });
      clearUsersCache(); // 再清一次：这次是 accounts 行变了
    } catch (err) {
      console.error('[me-patch-static-sync]', err);
    }

    // 更新会话字段
    if (updates.displayName) req.session.user.displayName = next.displayName;
    if (updates.signature !== undefined) req.session.user.signature = next.signature;
    if (updates.avatar) req.session.user.avatar = next.avatar;
    return res.json({
      success: true,
      user: {
        username,
        displayName: next.displayName,
        avatar: next.avatar || null,
        signature: next.signature || '',
        email: req.session.user.email || '',
      },
    });
  }

  let updated;
  try {
    updated = await store.updateAccount(username, updates);
  } catch (err) {
    console.error('[me-patch]', err);
    return res.status(500).json({ error: '操作失败' });
  }
  if (!updated) {
    return res.status(400).json({ error: '操作失败' });
  }

  // 清账号缓存：小程序端（middleware/mpAuth → liveUsers）读的是这份缓存。
  // 「网站改 → 小程序看不到」就是这里漏了清缓存（端到端 ⑥ 实测过）。
  clearUsersCache();

  // 更新会话中的字段
  if (updates.displayName) req.session.user.displayName = updates.displayName;
  if (updates.avatar) req.session.user.avatar = updates.avatar;
  if (updates.signature !== undefined) req.session.user.signature = updates.signature;

  res.json({
    success: true,
    user: {
      username,
      displayName: updated.displayName,
      avatar: updated.avatar,
      signature: updated.signature || '',
      email: req.session.user.email || ''
    }
  });
});

// ==================== 退出登录 ====================
router.post('/logout', logout);

// ==================== 当前登录状态 ====================
router.get('/me', async (req, res) => {
  if (req.session && req.session.user) {
    // 从权威源（DB/配置）刷新可访问站点并同步进会话：
    // 后台修改了用户的"可访问站点"后，已登录会话无需重新登录即可在下次 /me 生效。
    let allowed;
    try {
      const accounts = await liveUsers();
      const cur = accounts.find(
        (u) => u.username && u.username.toLowerCase() === String(req.session.user.username).toLowerCase()
      );
      allowed = cur ? allowedSitesOf(cur) : allowedSitesOf(req.session.user);
    } catch (_) {
      allowed = allowedSitesOf(req.session.user);
    }
    if (allowed.length) req.session.user.allowedSites = allowed;

    // 资料（昵称/头像/签名）也以权威源为准，并同步回会话。
    //
    // 为什么必须这样：会话里的 user 是**登录那一刻的快照**，只有本端 PATCH /me 时才会更新。
    // 于是"小程序改了资料 → 网站刷新页面看不到"（会话里还是旧值，刷新多少次都一样，
    // 必须重新登录才行）。小程序端读的是 mpAuth → liveUsers() 查库，是实时的，
    // 所以这个方向一直是通的 —— 断的就是这一条。
    //
    // 用 store.getAccount（主键单行查询）而不是 liveUsers()，是为了绕开它 30 秒缓存：
    // 即便另一端写库后清了缓存，多进程下也不保证清到当前 worker。
    // 静态账号（config 里的，不在 MySQL accounts 表）查不到，保持会话原值即可。
    try {
      const fresh = await store.getAccount(req.session.user.username);
      if (fresh) {
        if (fresh.displayName) req.session.user.displayName = fresh.displayName;
        req.session.user.avatar = fresh.avatar || null;
        req.session.user.signature = fresh.signature || '';
        if (fresh.email) req.session.user.email = fresh.email;
        if (fresh.role) req.session.user.role = fresh.role;
      }
    } catch (_) {
      // 读不到就用会话里的旧值，不要因为这一处失败把整个 /me 打成 500
    }
    // ⚠️ 静态账号（config/users.js 里的 ADMIN 等）的头像/昵称改在 user_data.__profile__，
    //    但 migrateFromJson 已把它们同步进 accounts 表，上面 getAccount 命中后会用旧值
    //    覆盖会话 → 管理员一刷新页面资料就回退。这里按登录时的同一口径再读一次 __profile__ 盖回来。
    if (isStatic(req.session.user.username)) {
      try {
        const prof = await userModel.getProfile(req.session.user.username);
        if (prof) {
          if (prof.displayName) req.session.user.displayName = prof.displayName;
          req.session.user.avatar = prof.avatar || null;
          if (prof.signature !== undefined) req.session.user.signature = prof.signature;
        }
      } catch (_) {
        // 资料读不到保留 accounts 的值，不让 /me 失败
      }
    }

    // VIP 摘要：与 /login 同一套判定（三层）。放 /me 是为了"登录即可拿到、不依赖选站"，
    // 且刷新/换设备后都是最新状态（后台撤销立刻反映）。判定失败退化为非 VIP，不影响 /me。
    let vip = null;
    try {
      vip = vipPayload(await vipModel.vipStatusOf(req.session.user.username, req.session.user.role));
    } catch (err) {
      console.error('[me] VIP 判定失败（按非 VIP 处理）:', err.message);
    }
    // 档位生效摘要：外观锁定 / 课程高亮 / 收藏 / 拓展试读 都读它。
    const entitlements = await entitlementsPayload(req.session.user.username, req.session.user.role);

    const hasSite = !!req.session.site;
    return res.json({
      user: {
        username: req.session.user.username,
        displayName: req.session.user.displayName,
        avatar: req.session.user.avatar || null,
        signature: req.session.user.signature || '',
        email: req.session.user.email || '',
        role: req.session.user.role || '学习者',
      },
      sites: expandSites(allowed),
      site: req.session.site || null,
      hasSite: hasSite,
      vip,
      entitlements,
    });
  }
  return res.status(401).json({ error: '未登录' });
});

module.exports = router;
// 供后台 admin/脚本改完账号后调用，让登录与已登录 /me 立即读到最新可访问站点（避免最长滞后 CACHE_TTL）
module.exports.clearUsersCache = clearUsersCache;
// 供微信小程序侧（middleware/mpAuth.js）复用同一套账号加载与 bcrypt 比对逻辑，
// 避免小程序另写一份登录校验导致行为漂移。
module.exports.findUser = findUser;
module.exports.liveUsers = liveUsers;
