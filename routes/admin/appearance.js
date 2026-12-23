/**
 * 后台 · 站点默认外观
 *
 * 为什么需要它：以前"用户进来第一眼看到什么主题"是**写死在前端代码里的**
 * （`frontend/src/theme.js` 的 DEFAULT_PREFS），后台改不了，改线上只能改代码重新构建。
 * 本模块把这段配置挪到后台，按站点分记。
 *
 * 优先级链：`用户自己的偏好` > `站点默认` > `theme.js 的 DEFAULT_PREFS`
 * ⚠️ 只影响"还没自定义过"的用户 —— **绝不覆盖**已有用户的偏好，也**不做**批量下发。
 *
 * 接口：
 *   GET /api/admin/appearance          当前站点默认 + 可选值清单（供后台渲染）
 *   PUT /api/admin/appearance          保存当前站点默认（窄口：只认白名单字段）
 *
 * 统一响应契约：成功 ok(res, data)、失败 fail(res, status, code, msg)
 */
const express = require('express');
const router = express.Router();
const siteDefaults = require('../../config/site-defaults');
const { ok, fail } = require('../../utils/response');

/** 审计。改默认外观会影响新用户的初始体验，留痕便于回溯"谁什么时候改的" */
async function audit(req, action, detail) {
  try {
    const db = require('../../db/database');
    const u = req.session.admin || req.session.user;
    await db.addAuditLog(u ? u.username : 'unknown', action, detail, req.ip || '');
  } catch (_) { /* 审计失败不阻断业务 */ }
}

// ---------- 读取 ----------
router.get('/', (req, res) => {
  try {
    const siteKey = String(req.query.site || (req.site && req.site.key) || '').trim();
    if (!siteKey) return fail(res, 400, 'BAD_REQUEST', '缺少站点参数');
    ok(res, {
      site: siteKey,
      // 已配置的默认（未配置过则为 {}，前端据此把控件显示成"未设置"）
      defaults: siteDefaults.getSiteDefaults(siteKey),
      configured: siteDefaults.hasSiteDefaults(siteKey),
      // 可选值清单：由后端下发，后台页**不硬编码**
      options: siteDefaults.optionMeta(),
    });
  } catch (err) {
    console.error('[admin/appearance-get]', err);
    fail(res, 500, 'INTERNAL', '获取站点默认外观失败');
  }
});

// ---------- 保存 ----------
router.put('/', async (req, res) => {
  try {
    const body = req.body || {};
    const siteKey = String(body.site || (req.site && req.site.key) || '').trim();
    if (!siteKey) return fail(res, 400, 'BAD_REQUEST', '缺少站点参数');

    // 站点必须真实存在，避免写出幽灵配置（改了永远不生效，还看不出来）
    const config = require('../../config');
    if (!config.siteByKey[siteKey]) {
      return fail(res, 404, 'NOT_FOUND', `站点不存在：${siteKey}`);
    }

    const patch = body.defaults && typeof body.defaults === 'object' ? body.defaults : {};
    const saved = siteDefaults.saveSiteDefaults(siteKey, patch);

    const changed = Object.keys(saved);
    await audit(req, '站点默认外观', changed.length
      ? `${siteKey} 设置 ${changed.join(' / ')}`
      : `${siteKey} 清空默认外观（回落代码默认）`);

    ok(res, { site: siteKey, defaults: saved, configured: changed.length > 0 });
  } catch (err) {
    console.error('[admin/appearance-put]', err);
    fail(res, 500, 'INTERNAL', '保存站点默认外观失败');
  }
});

module.exports = router;
