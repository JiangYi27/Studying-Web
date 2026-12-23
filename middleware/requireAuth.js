/**
 * 登录鉴权中间件
 * 验证 session 中是否存在用户信息，未登录则返回 401。
 * 若已登录，则把当前站点解析到 req.site（包含站点配置），供下游使用。
 * 站点缺失时（未选站）返回 400，前端应引导先选站。
 *
 * 注意：站点配置（含后台保存的 featureCustom 排序）在运行时会改变，
 * 因此 resolveSite 必须在函数内实时 require 最新配置；若在模块顶层捕获
 * config，就会一直沿用旧对象，表现为"后台保存成功但侧边栏不变"。
 */
function resolveSite(req) {
  if (!req.session || !req.session.user) return null;
  const key = req.session.site;
  if (!key) return null;
  const config = require('../config'); // 实时取最新配置（模块级缓存命中，开销可忽略）
  const site = config.siteByKey[key];
  if (!site) return null;
  // 越权保护：站点必须在账号可访问列表内（普通用户经 visibleSitesFor 过滤，C 站点仅管理员保留）
  const allowed = config.visibleSitesFor(req.session.user);
  if (!allowed.includes(key)) {
    // 普通用户旧会话停在已关闭站点（如 C）→ 自动回落到唯一可见站点，避免 400 卡死
    if (allowed.length === 1) {
      req.session.site = allowed[0];
      return config.siteByKey[allowed[0]] || null;
    }
    return null;
  }
  return site;
}

function requireAuth(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: '未登录' });
  }
  const site = resolveSite(req);
  if (!site) {
    // 已登录但未选定站点：用 400 区分于“未登录”，避免前端 401 拦截误判为会话过期
    return res.status(400).json({ error: '请先选择站点' });
  }
  req.site = site;
  req.username = req.session.user.username;
  next();
}

/**
 * 仅校验登录态、不要求选站（用于与站点无关的全局接口，如全站排行榜）
 */
function requireAuthNoSite(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: '未登录' });
  }
  req.username = req.session.user.username;
  next();
}

requireAuth.resolveSite = resolveSite;
requireAuth.requireAuthNoSite = requireAuthNoSite;
module.exports = requireAuth;