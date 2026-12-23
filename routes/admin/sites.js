/**
 * 站点配置管理路由（sites.js CRUD）
 * 依赖：express, fs, path, config
 * 统一响应契约：成功 ok(res, data)、失败 fail(res, status, code, msg)
 */
const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const config = require('../../config');
const { ok, fail } = require('../../utils/response');

const sitesFile = path.join(__dirname, '..', '..', 'config', 'sites.js');

// 规整 featureCustom：{ [key]: { order:number, group:string } }，只保留 order/group 字段
function sanitizeFeatureCustom(fc) {
  if (!fc || typeof fc !== 'object' || Array.isArray(fc)) return undefined;
  const out = {};
  for (const [k, v] of Object.entries(fc)) {
    if (!v || typeof v !== 'object') continue;
    const order = Number(v.order);
    const group = String(v.group || '').trim();
    out[k] = {
      order: Number.isFinite(order) ? order : undefined,
      group: group ? group : undefined,
    };
  }
  if (!Object.keys(out).length) return undefined;
  return out;
}

// 规整 featureGroupOrder：去空、去重、保留顺序的字符串数组（分组显示顺序）
function sanitizeFeatureGroupOrder(arr) {
  if (!Array.isArray(arr)) return undefined;
  const seen = new Set();
  const out = [];
  for (const g of arr) {
    const s = String(g || '').trim();
    if (s && !seen.has(s)) { seen.add(s); out.push(s); }
  }
  return out.length ? out : undefined;
}

// 获取站点列表
router.get('/', async (req, res) => {
  try {
    // 实时取最新配置：后台保存会重写文件并清 require 缓存，此处重读才能反映最新排序
    const config = require('../../config');
    // 统计每个站点的授权用户数（管理员恒可见全部，单独记一份；普通用户按 allowedSites）
    let userCounts = {};
    let totalUsers = 0;
    try {
      const accounts = await require('../../config/store').listAccounts();
      totalUsers = accounts.length;
      for (const s of (config.sites || [])) {
        userCounts[s.key] = accounts.filter((u) =>
          u.role === '管理员' || (Array.isArray(u.allowedSites) && u.allowedSites.includes(s.key))
        ).length;
      }
    } catch (_) { /* 统计失败不影响站点列表 */ }
    const sites = (config.sites || []).map(s => ({
      key: s.key,
      name: s.name,
      subtitle: s.subtitle,
      theme: s.theme ? s.theme.accent : '#6366f1',
      targetDate: s.targetDate || null,
      features: s.features || [],
      featureCustom: s.featureCustom || {},
      featureGroupOrder: s.featureGroupOrder || [],
      userCount: userCounts[s.key] || 0,
    }));
    ok(res, { sites, totalUsers });
  } catch (err) {
    fail(res, 500, 'INTERNAL', '获取站点列表失败');
  }
});

// 获取单个站点
router.get('/:key', (req, res) => {
  try {
    const config = require('../../config');
    const site = config.siteByKey[req.params.key];
    if (!site) return fail(res, 404, 'NOT_FOUND', '站点不存在');
    ok(res, {
      site: {
        key: site.key,
        name: site.name,
        subtitle: site.subtitle,
        theme: site.theme ? site.theme.accent : '#6366f1',
        features: site.features || [],
        featureCustom: site.featureCustom || {},
        featureGroupOrder: site.featureGroupOrder || [],
      },
    });
  } catch (err) {
    fail(res, 500, 'INTERNAL', '获取站点失败');
  }
});

// 创建站点
router.post('/', (req, res) => {
  try {
    const { name, key, subtitle, theme, features, featureCustom, featureGroupOrder } = req.body || {};
    if (!name || !key) return fail(res, 400, 'BAD_REQUEST', '站点名称和Key不能为空');

    // key 只允许字母、数字、下划线、连字符，防止注入异常路径（contentRoot: 'knowledge/'+key）
    if (!/^[a-zA-Z0-9_-]+$/.test(String(key))) {
      return fail(res, 400, 'BAD_REQUEST', '站点Key只能包含字母、数字、下划线和连字符');
    }

    const sitesConfig = require('../../config/sites');
    const existing = sitesConfig.sites || [];

    if (existing.find(s => s.key === key)) {
      return fail(res, 409, 'CONFLICT', '站点Key已存在');
    }

    const newSite = {
      key: key,
      name: name,
      subtitle: subtitle || '',
      contentRoot: 'knowledge/' + key,
      chaptersKey: key,
      theme: { accent: theme || '#6366f1' },
      logoText: 'lab研习室',
      logo: '/image/logo.png',
      targetDate: null,
      features: features || [],
      featureCustom: sanitizeFeatureCustom(featureCustom),
      featureGroupOrder: sanitizeFeatureGroupOrder(featureGroupOrder),
    };
    existing.push(newSite);

    const newContent = `/**
 * 站点注册表
 */
module.exports = {
  sites: ${JSON.stringify(existing, null, 2)},
};`;
    fs.writeFileSync(sitesFile, newContent, 'utf-8');

    // 清除 require 缓存
    delete require.cache[require.resolve('../../config/sites')];
    delete require.cache[require.resolve('../../config')];
    delete require.cache[require.resolve('../../config/index')];

    ok(res, { site: newSite });
  } catch (err) {
    console.error('[admin/sites-create]', err);
    fail(res, 500, 'INTERNAL', '创建站点失败');
  }
});

// 更新站点
router.put('/:key', (req, res) => {
  try {
    const { key } = req.params;
    const { name, subtitle, theme, features, featureCustom, featureGroupOrder } = req.body || {};

    const sitesConfig = require('../../config/sites');
    const existing = sitesConfig.sites || [];

    const idx = existing.findIndex(s => s.key === key);
    if (idx === -1) return fail(res, 404, 'NOT_FOUND', '站点不存在');

    if (name) existing[idx].name = name;
    if (subtitle !== undefined) existing[idx].subtitle = subtitle;
    if (theme) existing[idx].theme = { accent: theme };
    if (Array.isArray(features)) existing[idx].features = features;
    if (featureCustom !== undefined) {
      const clean = sanitizeFeatureCustom(featureCustom);
      if (clean) existing[idx].featureCustom = clean;
      else delete existing[idx].featureCustom;
    }
    if (featureGroupOrder !== undefined) {
      const cleanOrder = sanitizeFeatureGroupOrder(featureGroupOrder);
      if (cleanOrder) existing[idx].featureGroupOrder = cleanOrder;
      else delete existing[idx].featureGroupOrder;
    }

    const newContent = `/**
 * 站点注册表
 */
module.exports = {
  sites: ${JSON.stringify(existing, null, 2)},
};`;
    fs.writeFileSync(sitesFile, newContent, 'utf-8');

    delete require.cache[require.resolve('../../config/sites')];
    delete require.cache[require.resolve('../../config')];
    delete require.cache[require.resolve('../../config/index')];

    ok(res, { site: existing[idx] });
  } catch (err) {
    console.error('[admin/sites-update]', err);
    fail(res, 500, 'INTERNAL', '更新站点失败');
  }
});

// 删除站点
router.delete('/:key', (req, res) => {
  try {
    const { key } = req.params;
    const sitesConfig = require('../../config/sites');
    const existing = sitesConfig.sites || [];

    const idx = existing.findIndex(s => s.key === key);
    if (idx === -1) return fail(res, 404, 'NOT_FOUND', '站点不存在');

    existing.splice(idx, 1);

    const newContent = `/**
 * 站点注册表
 */
module.exports = {
  sites: ${JSON.stringify(existing, null, 2)},
};`;
    fs.writeFileSync(sitesFile, newContent, 'utf-8');

    delete require.cache[require.resolve('../../config/sites')];
    delete require.cache[require.resolve('../../config')];
    delete require.cache[require.resolve('../../config/index')];

    ok(res, {});
  } catch (err) {
    console.error('[admin/sites-delete]', err);
    fail(res, 500, 'INTERNAL', '删除站点失败');
  }
});

module.exports = router;