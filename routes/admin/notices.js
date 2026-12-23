/**
 * 功能更新公告管理（管理后台）
 *
 * /admin/notices        GET 列表（含草稿） / POST 新建
 * /admin/notices/:id    PUT 更新 / DELETE 删除
 *
 * 统一响应契约：成功 ok(res, data)、失败 fail(res, status, code, msg)
 */
const express = require('express');
const router = express.Router();
const noticeModel = require('../../models/noticeModel');
const { ok, created, fail } = require('../../utils/response');

async function audit(req, action, detail) {
  try {
    const db = require('../../db/database');
    const u = req.session.admin || req.session.user;
    await db.addAuditLog(u ? u.username : 'unknown', action, detail, req.ip || '');
  } catch (_) { /* 审计失败不影响主流程 */ }
}

function adminName(req) {
  const u = req.session.admin || req.session.user || {};
  return u.username || '';
}

// ---------- 列表（含未发布草稿） ----------
router.get('/', async (req, res) => {
  try {
    const notices = await noticeModel.listAll();
    return ok(res, { notices });
  } catch (err) {
    console.error('[admin/notices] 读取列表失败:', err);
    return fail(res, 500, 'INTERNAL', '读取公告失败');
  }
});

// ---------- 新建 ----------
router.post('/', async (req, res) => {
  try {
    const body = req.body || {};
    const title = String(body.title || '').trim();
    if (!title) return fail(res, 400, 'BAD_REQUEST', '请填写公告标题');

    const notice = await noticeModel.create(body, adminName(req));
    // 已发布的公告同步投递到可见站点用户的收件箱（幂等，失败不影响公告本身）
    let delivery = null;
    if (notice.published) {
      try { delivery = await noticeModel.deliverToInbox(notice, adminName(req)); }
      catch (err) { console.error('[admin/notices] 投递收件箱失败:', err.message); }
    }
    await audit(req, '新建公告', `${notice.title}（${notice.published ? '已发布' : '草稿'}）${delivery ? ` · 收件箱投递 ${delivery.delivered}/${delivery.recipients}` : ''}`);
    return created(res, { notice, delivery });
  } catch (err) {
    console.error('[admin/notices] 新建失败:', err);
    return fail(res, 500, 'INTERNAL', '保存公告失败');
  }
});

// ---------- 更新 ----------
router.put('/:id', async (req, res) => {
  try {
    const body = req.body || {};
    const cur = await noticeModel.getById(req.params.id);
    if (!cur) return fail(res, 404, 'NOT_FOUND', '公告不存在');

    const title = body.title !== undefined ? String(body.title).trim() : cur.title;
    if (!title) return fail(res, 400, 'BAD_REQUEST', '请填写公告标题');

    const notice = await noticeModel.update(req.params.id, { ...body, title }, adminName(req));
    if (!notice) return fail(res, 404, 'NOT_FOUND', '公告不存在');

    // 发布 / 重新推送（revision+1）时投递到收件箱；纯编辑已投递版本不会重复发
    let delivery = null;
    if (notice.published) {
      try { delivery = await noticeModel.deliverToInbox(notice, adminName(req)); }
      catch (err) { console.error('[admin/notices] 投递收件箱失败:', err.message); }
    }
    const detail = `${notice.title}（${notice.published ? '已发布' : '草稿'}）`
      + (body.bump ? ' · 已重新推送' : '')
      + (delivery && delivery.delivered ? ` · 收件箱投递 ${delivery.delivered}/${delivery.recipients}` : '');
    await audit(req, '更新公告', detail);
    return ok(res, { notice, delivery });
  } catch (err) {
    console.error('[admin/notices] 更新失败:', err);
    return fail(res, 500, 'INTERNAL', '保存公告失败');
  }
});

// ---------- 删除 ----------
router.delete('/:id', async (req, res) => {
  try {
    const cur = await noticeModel.getById(req.params.id);
    if (!cur) return fail(res, 404, 'NOT_FOUND', '公告不存在');

    const done = await noticeModel.remove(req.params.id);
    if (!done) return fail(res, 404, 'NOT_FOUND', '公告不存在');

    await audit(req, '删除公告', cur.title);
    return ok(res, {});
  } catch (err) {
    console.error('[admin/notices] 删除失败:', err);
    return fail(res, 500, 'INTERNAL', '删除公告失败');
  }
});

module.exports = router;