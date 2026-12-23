require('dotenv').config();
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');

const usersConfig = require('./users');
const { sites } = require('./sites');
const siteByKey = Object.fromEntries(sites.map((s) => [s.key, s]));

// 密码一律从环境变量注入（USER_PASSWORD_<用户名全大写>），
// 不要把明文密码写进仓库 —— 公开仓库里留一个明文口令等于公开了登录权限。
// 启动时将静态账号的明文密码 bcrypt 哈希化，运行时不再暴露明文密码。
// 注意：这里的 users 仅包含静态白名单账号；注册账号由 authRouter 运行时异步加载。
const staticUsers = usersConfig.users.map((u) => {
  const envPassword = process.env[`USER_PASSWORD_${u.username.toUpperCase()}`] || null;
  return {
    ...u,
    passwordHash: envPassword ? bcrypt.hashSync(envPassword, 10) : null,
    _envPassword: envPassword, // 用于首次入库/更新
  };
});

// 账号可见站点（全站唯一闸门）：
// - 管理员：始终可见全部站点（不受个人 allowedSites 限制，避免后台自身因站点缺失而漏站）。
// - 普通用户：其可访问站点完全以账号配置的 allowedSites 为准（后台"可访问站点"可勾选）；
//   过滤掉失效站点 key，且至少兜底一个站点。
// 登录、/me、选站、越权校验全部经由该函数过滤，调用方只需传入带 allowedSites/role 的账号对象。
function visibleSitesFor(user) {
  if (!user) return [];
  if (user.role === '管理员') return sites.map((s) => s.key);
  const base = Array.isArray(user.allowedSites)
    ? user.allowedSites.filter((k) => siteByKey[k])
    : [];
  if (base.length) return base;
  return sites.length ? [sites[0].key] : [];
}

module.exports = {
  port: process.env.PORT || 3000,
  // 生产部署请务必在环境变量里设置固定的 SESSION_SECRET；
  // 未设置时用随机密钥，每次重启会让所有会话失效（仅适合本地开发，安全兜底）。
  sessionSecret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
  users: staticUsers,
  sites,
  siteByKey,
  visibleSitesFor,
};
