/**
 * 拓展文档管理路由（Word 文档上传/删除/预览）
 * 依赖：express, fs, path, multer, extensionModel
 * 统一响应契约：成功 ok/res.download、失败 fail(res, status, code, msg)
 */
const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const extensionModel = require('../../models/extensionModel');
const extensionRecommended = require('../../config/extension-recommended');
const { ok, fail } = require('../../utils/response');

const extDir = path.join(__dirname, '..', '..', 'knowledge', 'extension');

// 列出某站点的拓展文档（分类结构，供管理后台使用）
router.get('/list', async (req, res) => {
  try {
    const site = extensionModel.ALLOWED_SITES.includes(req.query.site) ? req.query.site : 'grammar';
    const cats = await extensionModel.list(site);
    ok(res, { categories: cats });
  } catch (e) {
    console.error('[admin/extension/list]', e);
    fail(res, 500, 'INTERNAL', '获取文档列表失败');
  }
});

/* ---------- 推荐篇目（管理员自行勾选，只影响顺序与角标，不改名） ---------- */

// 读取某站点已勾选的推荐文档 id
router.get('/recommended', (req, res) => {
  const site = extensionModel.ALLOWED_SITES.includes(req.query.site) ? req.query.site : 'grammar';
  ok(res, { ids: extensionRecommended.list(site) });
});

// 覆盖某站点的推荐文档 id 列表
router.put('/recommended', (req, res) => {
  try {
    const site = extensionModel.ALLOWED_SITES.includes(req.body && req.body.site) ? req.body.site : 'grammar';
    const ids = extensionRecommended.save(site, req.body && req.body.ids);
    ok(res, { ids });
  } catch (e) {
    fail(res, 400, 'BAD_REQUEST', e.message || '保存推荐篇目失败');
  }
});

// 下载拓展文档（管理后台专用，走管理员鉴权）
router.get('/download/:site/:fileName', async (req, res) => {
  try {
    const site = extensionModel.ALLOWED_SITES.includes(req.params.site) ? req.params.site : 'grammar';
    const safeFile = path.basename(String(req.params.fileName));
    if (!safeFile || safeFile.includes('..') || /[\\/]/.test(req.params.fileName)) {
      return fail(res, 400, 'INVALID_NAME', '非法文件名');
    }
    const filePath = await extensionModel.resolveDownloadPath(site, safeFile);
    if (!filePath) return fail(res, 404, 'NOT_FOUND', '文件不存在');
    res.download(filePath, safeFile);
  } catch (e) {
    console.error('[admin/extension/download]', e);
    fail(res, 500, 'INTERNAL', '下载失败');
  }
});

const extStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    try {
      const site = (req.body && req.body.site) || req.query.site || 'grammar';
      const catKey = (req.body && req.body.category) || req.query.category || '';
      const dir = extensionModel.getCategoryDir(site, catKey);
      cb(null, dir);
    } catch (e) {
      cb(e);
    }
  },
  filename: (req, file, cb) => {
    const original = Buffer.from(file.originalname, 'latin1').toString('utf8');
    const safeName = path.basename(original).replace(/[\/\\:*?"<>|]/g, '-');
    cb(null, safeName);
  },
});
const extUpload = multer({ storage: extStorage, limits: { fileSize: 20 * 1024 * 1024 } });

// 上传文档（目标分类通过 body.category 或 query.category 指定）
router.post('/upload', (req, res, next) => {
  extUpload.single('file')(req, res, (err) => {
    if (err) {
      const msg = err.message || '上传失败';
      return fail(res, 400, 'UPLOAD_FAILED', msg);
    }
    next();
  });
}, (req, res) => {
  if (!req.file) return fail(res, 400, 'BAD_REQUEST', '请选择文件');
  const ext = path.extname(req.file.originalname).toLowerCase();
  if (!['.docx', '.doc', '.md'].includes(ext)) {
    fs.unlinkSync(req.file.path);
    return fail(res, 400, 'UNSUPPORTED_TYPE', '仅支持 .docx、.doc 和 .md 文件');
  }
  const site = (req.body && req.body.site) || req.query.site || 'grammar';
  extensionModel.clearCache(site);
  ok(res, { fileName: req.file.filename });
});

/* ---------- 分类管理 ---------- */

// 新建分类（label 必填；dir 可选，留空自动生成）
router.post('/category', async (req, res) => {
  try {
    const { site, label, dir } = req.body || {};
    const category = extensionModel.createCategory(site, { label, dir });
    ok(res, { category });
  } catch (e) {
    fail(res, 400, 'BAD_REQUEST', e.message || '创建分类失败');
  }
});

// 重命名分类
router.put('/category/:key', async (req, res) => {
  try {
    const { site, label } = req.body || {};
    const category = extensionModel.renameCategory(site, req.params.key, label);
    ok(res, { category });
  } catch (e) {
    fail(res, 400, 'BAD_REQUEST', e.message || '重命名失败');
  }
});

// 删除分类（仅空分类）
router.delete('/category/:key', async (req, res) => {
  try {
    extensionModel.deleteCategory(req.query.site, req.params.key);
    ok(res, {});
  } catch (e) {
    fail(res, 400, 'BAD_REQUEST', e.message || '删除分类失败');
  }
});

// 移动文档到其他分类
router.post('/move', async (req, res) => {
  try {
    const { site, file, from, to } = req.body || {};
    if (!site || !file || !from || !to) return fail(res, 400, 'BAD_REQUEST', '参数不完整');
    await extensionModel.moveDoc(site, file, from, to);
    ok(res, {});
  } catch (e) {
    fail(res, 400, 'BAD_REQUEST', e.message || '移动文件失败');
  }
});

// 重命名文档（同分类内改名）
router.put('/rename', async (req, res) => {
  try {
    const { site, from, newName } = req.body || {};
    if (!site || !from || !newName) return fail(res, 400, 'BAD_REQUEST', '参数不完整');
    await extensionModel.renameDoc(site, { from, newName });
    ok(res, {});
  } catch (e) {
    fail(res, 400, 'BAD_REQUEST', e.message || '重命名失败');
  }
});

// 读取文档内容（仅 Markdown 可在线编辑）
router.get('/content/:fileName', async (req, res) => {
  try {
    const site = req.query.site || 'grammar';
    const data = await extensionModel.readDocContent(site, req.params.fileName);
    ok(res, data);
  } catch (e) {
    fail(res, 400, 'BAD_REQUEST', e.message || '读取文档失败');
  }
});

// 更新文档内容（仅 Markdown）
router.put('/content/:fileName', async (req, res) => {
  try {
    const { site, content } = req.body || {};
    if (!site) return fail(res, 400, 'BAD_REQUEST', '参数不完整');
    // ⛔ 防写空：content 字段必须存在且为字符串（漏传会把原文清成空文件）
    if (typeof content !== 'string') {
      return fail(res, 400, 'BAD_REQUEST', '缺少 content 字段：拒绝写入（如需清空请显式传空字符串）');
    }
    await extensionModel.updateDocContent(site, req.params.fileName, content);
    ok(res, {});
  } catch (e) {
    fail(res, 400, 'BAD_REQUEST', e.message || '保存文档失败');
  }
});

// 删除文档（按文件名在全部分类中定位）
router.delete('/:fileName', async (req, res) => {
  try {
    const site = req.query.site || 'grammar';
    const safeFile = path.basename(String(req.params.fileName));
    if (!safeFile || safeFile.includes('..') || /[\\/]/.test(req.params.fileName)) {
      return fail(res, 400, 'INVALID_NAME', '非法文件名');
    }
    const found = await extensionModel.resolveDoc(site, safeFile, null);
    if (!found) return fail(res, 404, 'NOT_FOUND', '文件不存在');
    fs.unlinkSync(found.filePath);
    extensionModel.clearCache(site);
    ok(res, {});
  } catch (e) {
    console.error('[admin/extension/delete]', e);
    fail(res, 500, 'INTERNAL', '删除文件失败');
  }
});

router.get('/preview/:fileName', (req, res) => {
  try {
    const site = req.query.site || 'grammar';
    // Express 已对 :fileName 解码，此处不能再 decodeURIComponent（文件名含 % 会抛 URIError → 500）
    extensionModel.getHtml(req.params.fileName, site).then(html => {
      ok(res, { html });
    }).catch(() => fail(res, 404, 'NOT_FOUND', '预览失败'));
  } catch (e) {
    console.error('[admin/extension/preview]', e);
    fail(res, 500, 'INTERNAL', '预览失败');
  }
});

module.exports = router;