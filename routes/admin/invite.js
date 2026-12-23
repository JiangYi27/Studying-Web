/**
 * 注册邀请码管理（后台）
 * GET  /api/admin/invite  → { enabled, code }
 * PUT  /api/admin/invite  → 改开关 / 改码
 *
 * 邀请码只是注册的一条快捷通路（跳过邮箱验证码），不是唯一入口；
 * 关闭后所有人只能走邮箱验证码注册。
 */
const express = require('express');
const router = express.Router();
const invite = require('../../config/invite');
const db = require('../../db/database');
const { ok, fail } = require('../../utils/response');

async function audit(req, action, detail) {
  try {
    const u = (req.session && (req.session.admin?.username || req.session.user?.username)) || 'unknown';
    await db.addAuditLog(u, action, detail, req.ip || '');
  } catch (_) { /* 审计失败不影响主流程 */ }
}

router.get('/', (req, res) => {
  try {
    const c = invite.load();
    return ok(res, { enabled: !!c.enabled, code: c.code });
  } catch (err) {
    console.error('[admin/invite-get]', err);
    return fail(res, 500, 'INTERNAL', '读取邀请码失败');
  }
});

router.put('/', async (req, res) => {
  const { enabled, code } = req.body || {};
  const patch = {};

  if (enabled !== undefined) patch.enabled = !!enabled;

  if (code !== undefined) {
    const clean = String(code || '').trim().toUpperCase();
    // 只允许字母数字：会在聊天窗口里发给别人，带符号容易被截断或转义
    if (!/^[A-Z0-9]{6,32}$/.test(clean)) {
      return fail(res, 400, 'BAD_REQUEST', '邀请码需为 6-32 位字母或数字');
    }
    patch.code = clean;
  }

  if (!Object.keys(patch).length) {
    return fail(res, 400, 'BAD_REQUEST', '没有要修改的内容');
  }

  try {
    const next = invite.save(patch);
    await audit(req, '更新注册邀请码',
      `邀请码通路${next.enabled ? '已开启' : '已关闭'}${patch.code ? '，邀请码已更换' : ''}`);
    return ok(res, { enabled: !!next.enabled, code: next.code });
  } catch (err) {
    console.error('[admin/invite-put]', err);
    return fail(res, 500, 'INTERNAL', '保存邀请码失败');
  }
});

/** 生成新码（不落盘，前端确认后再 PUT 保存，避免误点直接换掉已发出去的码） */
router.post('/generate', (req, res) => {
  try {
    return ok(res, { code: invite.randomCode() });
  } catch (err) {
    return fail(res, 500, 'INTERNAL', '生成失败');
  }
});

module.exports = router;
