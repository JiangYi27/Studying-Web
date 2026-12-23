/**
 * 内容安全检查 · 管理后台
 *
 * /admin/content-guard/overview   GET     词表统计 + 渠道配置 + 最近命中
 * /admin/content-guard/words      GET     词表列表（分页 / 分类 / 级别 / 关键词）
 * /admin/content-guard/words      POST    新增或修改一个词（写文件 + 热重载）
 * /admin/content-guard/words      DELETE  删除一个词（跨分类文件删）
 * /admin/content-guard/import     POST    批量导入（每行一词，可带级别）
 * /admin/content-guard/logs       GET     命中记录（按日期 / 渠道）
 * /admin/content-guard/test       POST    在线试跑：贴一段文本看会命中什么
 *
 * ⛔ **本路由返回的是「审核字典本身」和「用户原文片段」，属于最敏感的数据。**
 *    必须在 `routes/admin/index.js` 里用 `router.use('/content-guard', requireAdmin, ...)` 挂载，
 *    漏了 `requireAdmin` 就等于把词表挂到公网 —— 任何人照着绕。
 *
 * ⚠️ 为什么没有"用户端"接口：连"查某个词是否违规"都不提供。
 *    那等于给用户一本测试字典，他会不断试边界。
 *
 * ⚠️ `/test` 用的是 `check()` 而**不是** `guard()` —— 后者会写命中日志，
 *    管理员试跑一次就污染一条真实数据。
 *
 * 统一响应契约：成功 ok(res, data)、失败 fail(res, status, code, msg)
 */
const express = require('express');
const router = express.Router();
const contentGuard = require('../../utils/contentGuard');
const { ok, fail } = require('../../utils/response');

/** 统一的页码解析：size 上限 200，防止一次拉爆内存 */
function pageArgs(q) {
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const size = Math.min(200, Math.max(1, parseInt(q.size, 10) || 50));
  return { page, size, offset: (page - 1) * size };
}

/**
 * 审计。⚠️ 改词表是整套检查里**唯一有副作用**的动作（会写文件、影响线上判定），
 * 每一次增删都必须留下"谁、什么时候、加了什么"——出了误伤才追得回来。
 */
async function audit(req, action, detail) {
  try {
    const db = require('../../db/database');
    const u = req.session.admin || req.session.user;
    await db.addAuditLog(u ? u.username : 'unknown', action, detail, req.ip || '');
  } catch (_) { /* 审计失败不影响主流程 */ }
}

// ---------- 概览 ----------
router.get('/overview', async (req, res) => {
  try {
    const stats = contentGuard.stats();
    const hits = contentGuard.readHits({ limit: 1 });
    return ok(res, {
      stats,
      logDates: hits.dates,
      latestDay: hits.day,
      latestDayHits: hits.total,
      // 提示前端：现在是不是"只观察不拦"的状态
      observing: Object.entries(stats.channels || {}).filter(([, v]) => v.startsWith('observe/')).map(([k]) => k),
    });
  } catch (err) {
    console.error('[admin/content-guard] overview 失败:', err);
    return fail(res, 500, 'INTERNAL', '读取概览失败');
  }
});

// ---------- 词表列表 ----------
router.get('/words', async (req, res) => {
  try {
    const { page, size, offset } = pageArgs(req.query);
    const r = contentGuard.listWords({
      category: req.query.category || '',
      level: req.query.level || '',
      keyword: req.query.keyword || '',
      limit: size,
      offset,
    });
    return ok(res, {
      total: r.total, rows: r.rows, page, size, error: r.error,
    });
  } catch (err) {
    console.error('[admin/content-guard] words 失败:', err);
    return fail(res, 500, 'INTERNAL', '读取词表失败');
  }
});

// ---------- 命中记录 ----------
router.get('/logs', async (req, res) => {
  try {
    const { page, size, offset } = pageArgs(req.query);
    const r = contentGuard.readHits({
      date: req.query.date || '',
      channel: req.query.channel || '',
      limit: size,
      offset,
    });
    return ok(res, {
      total: r.total,
      rows: r.rows,
      dates: r.dates,
      day: r.day,
      summary: r.summary,
      page,
      size,
      error: r.error,
    });
  } catch (err) {
    console.error('[admin/content-guard] logs 失败:', err);
    return fail(res, 500, 'INTERNAL', '读取命中记录失败');
  }
});

// ---------- 新增 / 修改一个词 ----------
router.post('/words', async (req, res) => {
  try {
    const body = req.body || {};
    const r = contentGuard.addWord({
      word: body.word, level: body.level, category: body.category,
    });
    if (!r.ok) return fail(res, 400, 'BAD_REQUEST', r.error || '添加失败');
    await audit(req, '内容词表 · 添加',
      `${r.word} → ${r.category}/${r.level}${r.downgraded ? `（短词护栏从 ${r.wantLevel} 降级）` : ''}`);
    return ok(res, { result: r });
  } catch (err) {
    console.error('[admin/content-guard] addWord 失败:', err);
    return fail(res, 500, 'INTERNAL', '添加失败');
  }
});

// ---------- 删除一个词（词放 query 或 body 都行） ----------
router.delete('/words', async (req, res) => {
  try {
    const word = String((req.body || {}).word || req.query.word || '');
    const r = contentGuard.removeWord({ word });
    if (!r.ok) return fail(res, 400, 'BAD_REQUEST', r.error || '删除失败');
    await audit(req, '内容词表 · 删除', `${r.word}（来自 ${(r.removedFrom || []).join('/')}）`);
    return ok(res, { result: r });
  } catch (err) {
    console.error('[admin/content-guard] removeWord 失败:', err);
    return fail(res, 500, 'INTERNAL', '删除失败');
  }
});

// ---------- 批量导入（每行一词，可带级别） ----------
router.post('/import', async (req, res) => {
  try {
    const body = req.body || {};
    const r = contentGuard.addWordsBulk({
      text: body.text, category: body.category, level: body.level,
    });
    if (!r.ok) return fail(res, 400, 'BAD_REQUEST', r.error || '导入失败');
    await audit(req, '内容词表 · 批量导入',
      `${r.category}：新增 ${r.added} / 更新 ${r.updated} / 跳过 ${r.skipped} / 护栏降级 ${r.downgraded}`);
    return ok(res, { result: r });
  } catch (err) {
    console.error('[admin/content-guard] import 失败:', err);
    return fail(res, 500, 'INTERNAL', '导入失败');
  }
});

// ---------- 在线试跑 ----------
router.post('/test', async (req, res) => {
  try {
    const body = req.body || {};
    const text = String(body.text || '');
    if (!text.trim()) return fail(res, 400, 'BAD_REQUEST', '请粘贴一段文本');
    if (text.length > 5000) return fail(res, 400, 'BAD_REQUEST', '测试文本不要超过 5000 字');

    const channel = String(body.channel || 'feedback');
    const hit = contentGuard.check(text, { channel });   // ⚠️ check 不记日志
    return ok(res, {
      channel,
      matched: hit.matched,
      level: hit.level,
      hits: (hit.hits || []).map((h) => ({
        word: h.word, category: h.category, level: h.level,
      })),
      // 原样返回打码结果，让管理员看到 enforce 之后用户会看到什么
      masked: hit.matched ? contentGuard.applyMask(text, hit) : text,
    });
  } catch (err) {
    console.error('[admin/content-guard] test 失败:', err);
    return fail(res, 500, 'INTERNAL', '试跑失败');
  }
});

module.exports = router;
