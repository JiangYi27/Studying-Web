/**
 * 功能更新公告模型（MySQL）
 *
 * 公告由管理后台维护，用户端按当前站点拉取「已发布」的公告。
 * 已读状态不落库：前端按 `${id}@${revision}` 记在本地，
 * 后台勾选「重新推送」会让 revision +1，从而让已读过的用户再看一次。
 */
const mysql = require('../db/mysql');
const store = require('../config/store');
const config = require('../config');
const messageModel = require('./messageModel');

const MAX_ITEMS = 12;
const ICON_RE = /^fa-[a-z0-9-]+( fa-[a-z0-9-]+)*$/;

function clampStr(v, max) {
  return String(v == null ? '' : v).trim().slice(0, max);
}

function sanitizeIcon(v) {
  const s = clampStr(v, 60);
  return ICON_RE.test(s) ? s : '';
}

// 只允许站内路径，避免公告把用户带去外部地址
function sanitizePath(v) {
  const s = clampStr(v, 255);
  if (!s) return '';
  return /^\/[A-Za-z0-9\-_/.?=&%]*$/.test(s) ? s : '';
}

function sanitizeItems(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const it of raw.slice(0, MAX_ITEMS)) {
    if (!it || typeof it !== 'object') continue;
    const title = clampStr(it.title, 60);
    const text = clampStr(it.text, 200);
    if (!title && !text) continue;
    out.push({ icon: sanitizeIcon(it.icon) || 'fa-solid fa-check', title, text });
  }
  return out;
}

function sanitizeSites(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const s of raw) {
    const k = clampStr(s, 32);
    if (k && !seen.has(k)) { seen.add(k); out.push(k); }
  }
  return out;
}

function parseJson(text, fallback) {
  try {
    const v = JSON.parse(text || '');
    return Array.isArray(v) ? v : fallback;
  } catch (_) {
    return fallback;
  }
}

function mapRow(r) {
  if (!r) return null;
  return {
    id: r.id,
    title: r.title,
    tag: r.tag || '功能更新',
    summary: r.summary || '',
    items: parseJson(r.items, []),
    ctaLabel: r.cta_label || '',
    ctaTo: r.cta_to || '',
    tip: r.tip || '',
    sites: parseJson(r.sites, []),
    published: !!r.published,
    revision: Number(r.revision) || 1,
    notifiedRevision: Number(r.notified_revision) || 0,
    publishedAt: r.published_at || null,
    createdBy: r.created_by || '',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function genId() {
  return 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

/** 管理端：全部公告（含草稿），按发布时间倒序 */
async function listAll() {
  const rows = await mysql.query(
    'SELECT * FROM notices ORDER BY COALESCE(published_at, created_at) DESC, created_at DESC'
  );
  return rows.map(mapRow);
}

/** 用户端：某站点可见的已发布公告（sites 为空表示全站可见） */
async function listPublished(siteKey) {
  const rows = await mysql.query(
    'SELECT * FROM notices WHERE published = 1 ORDER BY COALESCE(published_at, created_at) DESC, created_at DESC'
  );
  return rows
    .map(mapRow)
    .filter((n) => !n.sites.length || n.sites.includes(siteKey));
}

async function getById(id) {
  const row = await mysql.get('SELECT * FROM notices WHERE id = ? LIMIT 1', [String(id || '')]);
  return mapRow(row);
}

async function create(data, adminUser) {
  const id = genId();
  const published = !!data.published;
  await mysql.run(
    `INSERT INTO notices
       (id, title, tag, summary, items, cta_label, cta_to, tip, sites, published, revision, published_at, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    [
      id,
      clampStr(data.title, 200),
      clampStr(data.tag, 32) || '功能更新',
      clampStr(data.summary, 500),
      JSON.stringify(sanitizeItems(data.items)),
      clampStr(data.ctaLabel, 64),
      sanitizePath(data.ctaTo),
      clampStr(data.tip, 255),
      JSON.stringify(sanitizeSites(data.sites)),
      published ? 1 : 0,
      published ? new Date() : null,
      clampStr(adminUser, 64),
    ]
  );
  return getById(id);
}

async function update(id, data, adminUser) {
  const cur = await getById(id);
  if (!cur) return null;

  const published = data.published !== undefined ? !!data.published : cur.published;
  // 首次发布时记录发布时间；取消发布保留历史时间
  const publishedAt = published && !cur.published ? new Date() : cur.publishedAt;
  const revision = cur.revision + (data.bump ? 1 : 0);

  await mysql.run(
    `UPDATE notices SET
       title = ?, tag = ?, summary = ?, items = ?, cta_label = ?, cta_to = ?, tip = ?,
       sites = ?, published = ?, revision = ?, published_at = ?, created_by = ?
     WHERE id = ?`,
    [
      clampStr(data.title !== undefined ? data.title : cur.title, 200),
      clampStr(data.tag !== undefined ? data.tag : cur.tag, 32) || '功能更新',
      clampStr(data.summary !== undefined ? data.summary : cur.summary, 500),
      JSON.stringify(data.items !== undefined ? sanitizeItems(data.items) : cur.items),
      clampStr(data.ctaLabel !== undefined ? data.ctaLabel : cur.ctaLabel, 64),
      sanitizePath(data.ctaTo !== undefined ? data.ctaTo : cur.ctaTo),
      clampStr(data.tip !== undefined ? data.tip : cur.tip, 255),
      JSON.stringify(data.sites !== undefined ? sanitizeSites(data.sites) : cur.sites),
      published ? 1 : 0,
      revision,
      publishedAt,
      clampStr(adminUser, 64) || cur.createdBy,
      id,
    ]
  );
  return getById(id);
}

async function remove(id) {
  const r = await mysql.run('DELETE FROM notices WHERE id = ?', [String(id || '')]);
  return !!(r && r.affectedRows);
}

/**
 * 把已发布的公告投递到用户收件箱（2026-12-02）。
 * - 幂等：仅当 notice.revision > notified_revision 才投递一份，投递后写入版本号；
 *   后台「重新推送」使 revision+1，于是会再投递一次。草稿不投递。
 * - 收件人：公告 sites 覆盖到的注册账号；sites 为空表示全站所有账号。
 *   管理员自己不投（发信人即管理员，私信给自己没意义）。
 * - 正文：summary + 各要点 + tip + CTA，走 messageModel.send 校验与裁剪。
 * 返回 { delivered, recipients, skipped }，投递失败不影响公告发布主流程。
 */
async function deliverToInbox(notice, fromUser) {
  const result = { delivered: 0, recipients: 0, skipped: 0 };
  if (!notice || !notice.published || notice.revision <= (notice.notifiedRevision || 0)) {
    result.skipped = -1; // 未发布 / 已投递过
    return result;
  }

  // 组装收件人
  let accounts = [];
  try {
    accounts = await store.listAccounts();
  } catch (err) {
    console.error('[noticeModel] 读取账号失败，公告不投递收件箱:', err.message);
    result.skipped = -2;
    return result;
  }
  const from = String(fromUser || '');
  const targets = [];
  for (const u of accounts) {
    const name = String((u && u.username) || '').trim();
    if (!name || name.toLowerCase() === from.toLowerCase()) continue;
    if (u.role === '管理员') continue;
    const visible = config.visibleSitesFor(u);
    const covered = !notice.sites.length || notice.sites.some((k) => visible.includes(k));
    if (covered) targets.push(name);
  }
  result.recipients = targets.length;

  // 组装正文（纯文本，私信 content 上限 4000）
  const lines = [];
  if (notice.summary) lines.push(notice.summary);
  for (const it of (notice.items || [])) {
    const part = [it.title, it.text].filter(Boolean).join('：');
    if (part) lines.push('· ' + part);
  }
  if (notice.tip) lines.push(notice.tip);
  if (notice.ctaLabel && notice.ctaTo) lines.push(`${notice.ctaLabel}：${notice.ctaTo}`);
  const content = lines.join('\n').slice(0, messageModel.MAX_CONTENT) || notice.title;
  const title = `【${notice.tag || '功能更新'}】${notice.title}`.slice(0, messageModel.MAX_TITLE);

  for (const name of targets) {
    try {
      const sent = await messageModel.send(from, name, title, content);
      if (sent) result.delivered++;
      else result.skipped++;
    } catch (err) {
      result.skipped++;
      console.error('[noticeModel] 公告投递收件箱失败:', name, err.message);
    }
  }

  // 无论个别失败都写入版本号，避免下次编辑又全量重投；需要补投用后台「重新推送」。
  try {
    await mysql.run('UPDATE notices SET notified_revision = ? WHERE id = ?', [notice.revision, notice.id]);
  } catch (err) {
    console.error('[noticeModel] 写入投递版本号失败:', err.message);
  }
  return result;
}

module.exports = {
  listAll,
  listPublished,
  getById,
  create,
  update,
  remove,
  deliverToInbox,
  MAX_ITEMS,
};