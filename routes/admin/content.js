/**
 * 知识内容管理路由（markdown 文件 CRUD）
 * 依赖：express, fs, path, contentModel
 * 统一响应契约：成功 ok(res, data)、失败 fail(res, status, code, msg)（见 utils/response.js）
 */
const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const config = require('../../config');
const db = require('../../db/database');
const { ok, fail } = require('../../utils/response');

const contentBase = path.join(__dirname, '..', '..', 'knowledge');

/** 站点 key 白名单（只允许操作已注册站点） */
const knownSiteKeys = new Set((config.sites || []).map((s) => s.key));

/**
 * 安全解析知识目录内路径，防目录穿越（../）：
 *  - siteKey 必须是已注册站点
 *  - 各路径段使用 basename 剥离目录部分
 *  - 解析结果必须仍位于 contentBase/<site> 内
 * @returns {string|null} 合法则返回绝对路径，否则 null
 */
function safeContentPath(siteKey, ...segs) {
  if (!knownSiteKeys.has(siteKey)) return null;
  const base = path.join(contentBase, siteKey);
  const parts = segs.map((s) => path.basename(String(s || '')));
  if (parts.some((p) => !p || p === '.' || p === '..')) return null;
  const target = path.join(base, ...parts);
  if (target !== base && !target.startsWith(base + path.sep)) return null;
  return target;
}

// 获取某站点的全部章节和文件（含文件内容）
router.get('/:siteKey', (req, res) => {
  try {
    if (!knownSiteKeys.has(req.params.siteKey)) return fail(res, 400, 'INVALID_SITE', '站点不存在');
    const siteDir = path.join(contentBase, req.params.siteKey);
    if (!fs.existsSync(siteDir)) return ok(res, { chapters: [] });
    const entries = fs.readdirSync(siteDir, { withFileTypes: true });
    const chapters = [];
    // 读 front-matter 里的排序字段（与 contentModel 的前台排序保持一致）
    const readFm = (p) => {
      try {
        const t = fs.readFileSync(p, 'utf-8');
        const m = t.match(/^---\r?\n([\s\S]*?)\r?\n---/);
        if (!m) return {};
        const fm = {};
        for (const line of m[1].split(/\r?\n/)) {
          const kv = line.match(/^(\w+):\s*(.*)$/);
          if (kv) fm[kv[1]] = kv[2].trim();
        }
        return fm;
      } catch (e) { return {}; }
    };
    const orderOf = (v) => (v === undefined || v === '' || isNaN(Number(v)) ? Number.MAX_SAFE_INTEGER : Number(v));

    const dirs = entries.filter(e => e.isDirectory()).map(d => {
      const fm = readFm(path.join(siteDir, d.name, '_meta.md'));
      return { d, order: orderOf(fm.chapterOrder), title: fm.chapterTitle || d.name.replace(/^\d+[-_]/, '') };
    }).sort((a, b) => (a.order - b.order) || a.d.name.localeCompare(b.d.name));

    dirs.forEach(({ d, title }) => {
      // _meta.md 是章节元数据，不作为小节展示
      const files = fs.readdirSync(path.join(siteDir, d.name))
        .filter(f => f.endsWith('.md') && f !== '_meta.md')
        .map(f => ({ f, order: orderOf(readFm(path.join(siteDir, d.name, f)).order) }))
        .sort((a, b) => (a.order - b.order) || a.f.localeCompare(b.f));
      const sections = files.map(({ f }) => ({ name: f, title: f.replace(/^\d+[-_]/, '').replace('.md', '') }));
      chapters.push({ name: d.name, title, sections });
    });
    ok(res, { chapters });
  } catch (e) {
    console.error('[admin/knowledge]', e);
    fail(res, 500, 'INTERNAL', '获取知识内容失败');
  }
});

// 获取单个 markdown 文件内容
router.get('/:siteKey/:chapterName/:fileName', (req, res) => {
  try {
    const filePath = safeContentPath(req.params.siteKey, req.params.chapterName, req.params.fileName);
    if (!filePath) return fail(res, 400, 'INVALID_PATH', '非法路径');
    if (!fs.existsSync(filePath)) return fail(res, 404, 'NOT_FOUND', '文件不存在');
    const content = fs.readFileSync(filePath, 'utf-8');
    ok(res, { content, fileName: req.params.fileName });
  } catch (e) {
    console.error('[admin/knowledge/read]', e);
    fail(res, 500, 'INTERNAL', '读取文件失败');
  }
});

// 更新 markdown 文件内容
router.put('/:siteKey/:chapterName/:fileName', (req, res) => {
  try {
    const { content } = req.body || {};
    if (typeof content !== 'string') return fail(res, 400, 'BAD_REQUEST', '内容不能为空');
    const filePath = safeContentPath(req.params.siteKey, req.params.chapterName, req.params.fileName);
    if (!filePath) return fail(res, 400, 'INVALID_PATH', '非法路径');
    if (!fs.existsSync(filePath)) return fail(res, 404, 'NOT_FOUND', '文件不存在');
    fs.writeFileSync(filePath, content, 'utf-8');
    try { require('../../models/contentModel').clearCache(); } catch (e) {}
    ok(res, {});
  } catch (e) {
    console.error('[admin/knowledge/write]', e);
    fail(res, 500, 'INTERNAL', '保存文件失败');
  }
});

// 创建新 markdown 文件
router.post('/:siteKey/:chapterName', (req, res) => {
  try {
    const { fileName, content } = req.body || {};
    if (!fileName || typeof fileName !== 'string') return fail(res, 400, 'BAD_REQUEST', '文件名不能为空');
    const safeName = fileName.replace(/\.md$/i, '') + '.md';
    const filePath = safeContentPath(req.params.siteKey, req.params.chapterName, safeName);
    if (!filePath) return fail(res, 400, 'INVALID_PATH', '非法路径');
    if (fs.existsSync(filePath)) return fail(res, 409, 'CONFLICT', '文件已存在');
    fs.writeFileSync(filePath, content || '# ' + safeName.replace('.md', '') + '\n\n', 'utf-8');
    try { require('../../models/contentModel').clearCache(); } catch (e) {}
    ok(res, { fileName: safeName });
  } catch (e) {
    console.error('[admin/knowledge/create]', e);
    fail(res, 500, 'INTERNAL', '创建文件失败');
  }
});

// 删除 markdown 文件
// ⚠️ 删文件要顺带清理孤儿进度 key —— 否则 completed_count 虚高，且日后新建同名文件会"白捡"完成度
router.delete('/:siteKey/:chapterName/:fileName', async (req, res) => {
  try {
    const filePath = safeContentPath(req.params.siteKey, req.params.chapterName, req.params.fileName);
    if (!filePath) return fail(res, 400, 'INVALID_PATH', '非法路径');
    if (!fs.existsSync(filePath)) return fail(res, 404, 'NOT_FOUND', '文件不存在');
    const sectionId = `${path.basename(req.params.chapterName)}/${path.basename(req.params.fileName)}`;
    fs.unlinkSync(filePath);
    try { require('../../models/contentModel').clearCache(); } catch (e) {}
    let purged = null;
    try {
      purged = await db.purgeSectionIds(req.params.siteKey, [sectionId]);
    } catch (e) {
      console.error('[admin/knowledge/delete:purge]', e);
    }
    ok(res, { purged });
  } catch (e) {
    console.error('[admin/knowledge/delete]', e);
    fail(res, 500, 'INTERNAL', '删除文件失败');
  }
});

// 创建新章节文件夹
router.post('/:siteKey', (req, res) => {
  try {
    const { chapterName } = req.body || {};
    if (!chapterName || typeof chapterName !== 'string') return fail(res, 400, 'BAD_REQUEST', '章节名不能为空');
    const safeName = sanitizeName(chapterName);
    if (!safeName) return fail(res, 400, 'BAD_REQUEST', '章节名非法');
    const dirPath = safeContentPath(req.params.siteKey, safeName);
    if (!dirPath) return fail(res, 400, 'INVALID_PATH', '非法路径');
    if (fs.existsSync(dirPath)) return fail(res, 409, 'CONFLICT', '章节已存在');
    fs.mkdirSync(dirPath, { recursive: true });
    ok(res, { chapterName: safeName });
  } catch (e) {
    console.error('[admin/knowledge/chapter]', e);
    fail(res, 500, 'INTERNAL', '创建章节失败');
  }
});

/** 文件名/目录名清洗：去除路径分隔符与 Windows 非法字符，剥离目录部分 */
function sanitizeName(name) {
  const s = String(name || '').replace(/[\/\\:*?"<>|]/g, '-');
  if (!s || s === '.' || s === '..') return '';
  return s;
}

// 重命名章节文件夹（body: { newName }；目录内文件保留）
// ⚠️ 章目录名变了 → 目录下**每个小节**的 sectionId（`<目录名>/<文件名>`）都变了，
//    必须逐个迁移学员进度，否则整个章节的完成度/笔记/断点全部静默归零。
router.put('/:siteKey/:chapterName', async (req, res) => {
  try {
    const { newName } = req.body || {};
    const newSafe = sanitizeName(newName);
    if (!newSafe) return fail(res, 400, 'BAD_REQUEST', '章节名非法');
    const oldDir = safeContentPath(req.params.siteKey, req.params.chapterName);
    const newDir = safeContentPath(req.params.siteKey, newSafe);
    if (!oldDir || !newDir) return fail(res, 400, 'INVALID_PATH', '非法路径');
    if (!fs.existsSync(oldDir) || !fs.statSync(oldDir).isDirectory()) return fail(res, 404, 'NOT_FOUND', '章节不存在');
    if (oldDir === newDir) return ok(res, { chapterName: newSafe });
    if (fs.existsSync(newDir)) return fail(res, 409, 'CONFLICT', '该名称的章节已存在');

    const oldFolder = path.basename(req.params.chapterName);
    // 先收集目录内小节文件名（rename 之后就取不到了）
    const sectionFiles = fs.readdirSync(oldDir)
      .filter((f) => f.endsWith('.md') && f !== '_meta.md');

    fs.renameSync(oldDir, newDir);
    try { require('../../models/contentModel').clearCache(); } catch (e) {}

    // 逐个迁移：oldId = 旧目录名/文件 → newId = 新目录名/文件
    const migrated = { users: 0, records: 0, keys: 0, sections: 0, failed: 0 };
    for (const f of sectionFiles) {
      try {
        const r = await db.migrateSectionId(req.params.siteKey, `${oldFolder}/${f}`, `${newSafe}/${f}`);
        migrated.users += r.users;
        migrated.records += r.records;
        migrated.keys += r.keys;
        migrated.sections++;
      } catch (e) {
        console.error('[admin/knowledge/chapter-rename:migrate]', f, e);
        migrated.failed++;
      }
    }
    ok(res, { chapterName: newSafe, migrated });
  } catch (e) {
    console.error('[admin/knowledge/chapter-rename]', e);
    fail(res, 500, 'INTERNAL', '重命名章节失败');
  }
});

// 删除章节文件夹（递归；安全性由前端"输入章节名确认"兜底）
// ⚠️ 整个章节删掉 → 该章下所有小节的进度 key 都要清（同删小节的道理）
router.delete('/:siteKey/:chapterName', async (req, res) => {
  try {
    const dirPath = safeContentPath(req.params.siteKey, req.params.chapterName);
    if (!dirPath) return fail(res, 400, 'INVALID_PATH', '非法路径');
    if (!fs.existsSync(dirPath) || !fs.statSync(dirPath).isDirectory()) return fail(res, 404, 'NOT_FOUND', '章节不存在');
    const folder = path.basename(req.params.chapterName);
    // rename 前先收集小节名（删掉后就取不到了）
    const sectionIds = fs.readdirSync(dirPath)
      .filter((f) => f.endsWith('.md') && f !== '_meta.md')
      .map((f) => `${folder}/${f}`);
    fs.rmSync(dirPath, { recursive: true, force: true });
    try { require('../../models/contentModel').clearCache(); } catch (e) {}
    let purged = null;
    try {
      purged = await db.purgeSectionIds(req.params.siteKey, sectionIds);
    } catch (e) {
      console.error('[admin/knowledge/chapter-delete:purge]', e);
    }
    ok(res, { purged });
  } catch (e) {
    console.error('[admin/knowledge/chapter-delete]', e);
    fail(res, 500, 'INTERNAL', '删除章节失败');
  }
});

// 移动/重命名 .md 小节（body: { chapter, file, toChapter, newName? }；
// chapter===toChapter 且无 newName 视为无操作；提供 newName 即为跨段重命名/移动）
// ⚠️ 迁移学员进度：sectionId 变了 → 必须先算新旧 id，rename 后调 db.migrateSectionId
router.post('/:siteKey/section/move', async (req, res) => {
  try {
    const { chapter, file, toChapter, newName } = req.body || {};
    if (!chapter || !file || !toChapter) return fail(res, 400, 'BAD_REQUEST', '参数不完整');
    if (String(file).slice(-3).toLowerCase() !== '.md') return fail(res, 400, 'BAD_REQUEST', '仅支持移动 .md 小节');
    const src = safeContentPath(req.params.siteKey, chapter, file);
    if (!src) return fail(res, 400, 'INVALID_PATH', '非法路径');
    if (!fs.existsSync(src) || !fs.statSync(src).isFile()) return fail(res, 404, 'NOT_FOUND', '小节不存在');

    let dstName = newName ? String(newName) : String(file);
    if (dstName.slice(-3).toLowerCase() !== '.md') dstName += '.md';
    dstName = path.basename(dstName).replace(/[\/\\:*?"<>|]/g, '-');
    if (!dstName || dstName === '.' || dstName === '..') return fail(res, 400, 'BAD_REQUEST', '文件名非法');

    const dst = safeContentPath(req.params.siteKey, toChapter, dstName);
    if (!dst) return fail(res, 400, 'INVALID_PATH', '非法路径');
    if (src === dst) return ok(res, {});
    if (fs.existsSync(dst)) return fail(res, 409, 'CONFLICT', '目标位置已存在同名小节');
    const dstDir = path.dirname(dst);
    if (!fs.existsSync(dstDir)) return fail(res, 404, 'NOT_FOUND', '目标章节不存在');

    // sectionId = `<目录名>/<文件名>`（与 contentModel 一致），两端都要传相对 knowledge/<site> 的形式
    const oldId = `${path.basename(chapter)}/${path.basename(file)}`;
    const newId = `${path.basename(toChapter)}/${dstName}`;

    fs.renameSync(src, dst);
    try { require('../../models/contentModel').clearCache(); } catch (e) {}

    // ⚠️ 迁移必须在 rename 之后 —— 若迁移抛错，文件已挪好，进度只是没跟上（可重跑），
    //    反过来（先迁移后 rename）如果 rename 失败就会把进度指向一个不存在的 id，更糟。
    let migrated = { users: 0, records: 0, keys: 0 };
    if (oldId !== newId) {
      try {
        migrated = await db.migrateSectionId(req.params.siteKey, oldId, newId);
      } catch (e) {
        // 进度迁移失败不能吞掉：文件已移动，但要让管理员知道进度没跟上
        console.error('[admin/knowledge/section-move:migrate]', e);
        return ok(res, { chapter: toChapter, file: dstName, migrated, migrateFailed: true });
      }
    }
    ok(res, { chapter: toChapter, file: dstName, migrated });
  } catch (e) {
    console.error('[admin/knowledge/section-move]', e);
    fail(res, 500, 'INTERNAL', '移动小节失败');
  }
});

module.exports = router;