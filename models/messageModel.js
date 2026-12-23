/**
 * 站内私信模型（MySQL）
 *
 * 用途：管理员单独给某个学习者发信；学习者只能看到发给自己的信。
 * 不是公告（noticeModel 是全体广播、本地记已读），私信是按账号落库的。
 *
 * 收件人只能是账号（config/users.js 静态账号 + accounts 表注册账号）；
 * 已删除的账号不再出现在可选列表里，避免发出去没人能看。
 */
const mysql = require('../db/mysql');
const store = require('../config/store');
const staticUsersConfig = require('../config/users.js');

const MAX_KEEP = 200; // 每个收件人最多保留 200 条，超出丢弃最旧的
const MAX_TITLE = 120;
const MAX_CONTENT = 4000;

function clampStr(v, max) {
  return String(v == null ? '' : v).trim().slice(0, max);
}

function mapRow(r) {
  if (!r) return null;
  return {
    id: r.id,
    fromUser: r.from_user || '',
    toUser: r.to_user || '',
    title: r.title || '',
    content: r.content || '',
    isRead: !!r.is_read,
    createdAt: r.created_at || null,
  };
}

/** 可选收件人：注册账号 + 静态账号，排除管理员自己；按用户名排序 */
async function listRecipients(excludeUsername) {
  const rows = await store.listAccounts();
  const seen = new Set();
  const out = [];
  for (const u of rows) {
    const name = String((u && u.username) || '').trim();
    if (!name || name === excludeUsername || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push({ username: name, displayName: u.displayName || name, role: u.role || '学习者' });
  }
  // 静态账号（管理员）不在 accounts 表，一并给出（管理员可给其他管理员写信）
  for (const u of (staticUsersConfig.users || [])) {
    const name = String((u && u.username) || '').trim();
    if (!name || name === excludeUsername || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push({ username: name, displayName: u.displayName || name, role: u.role || '管理员' });
  }
  out.sort((a, b) => a.username.localeCompare(b.username));
  return out.slice(0, 500);
}

/** 校验收件人存在（大小写不敏感），返回规范化的用户名或 null */
async function resolveRecipient(raw) {
  const name = clampStr(raw, 64);
  if (!name) return null;
  const rows = await store.listAccounts();
  const hit = rows.find((u) => String(u.username || '').toLowerCase() === name.toLowerCase());
  if (hit) return hit.username;
  const s = (staticUsersConfig.users || []).find(
    (u) => String(u.username || '').toLowerCase() === name.toLowerCase()
  );
  return s ? s.username : null;
}

/** 用户端：我收到的私信（按时间倒序，最多 200 条） */
async function listInbox(username) {
  const rows = await mysql.query(
    'SELECT * FROM messages WHERE to_user = ? ORDER BY created_at DESC, id DESC LIMIT ?',
    [String(username || ''), MAX_KEEP]
  );
  return rows.map(mapRow);
}

/** 管理员已发出的信（用于反馈页标记「已回复」，最多 200 条） */
async function listSent(fromUser) {
  const rows = await mysql.query(
    'SELECT id, to_user, title, content, is_read, created_at FROM messages WHERE from_user = ? ORDER BY id DESC LIMIT 200',
    [String(fromUser || '')]
  );
  return rows.map(mapRow);
}

/** 未读条数（顶栏角标每次打开页面拉一次） */
async function unreadCount(username) {
  const r = await mysql.get(
    'SELECT COUNT(*) AS n FROM messages WHERE to_user = ? AND is_read = 0',
    [String(username || '')]
  );
  return Number(r && r.n) || 0;
}

/** 管理员：发信。返回新信，收件人不存在时返回 null */
async function send(fromUser, rawTo, rawTitle, rawContent) {
  const toUser = await resolveRecipient(rawTo);
  if (!toUser) return null;
  const title = clampStr(rawTitle || '（无标题）', MAX_TITLE) || '（无标题）';
  const content = clampStr(rawContent, MAX_CONTENT);
  if (!content) return null;

  const r = await mysql.run(
    'INSERT INTO messages (from_user, to_user, title, content, is_read) VALUES (?, ?, ?, ?, 0)',
    [String(fromUser || ''), toUser, title, content]
  );
  // 只保留最近 MAX_KEEP 条（用 id 倒序取保留集合，删除更早的）
  // ⚠️ LIMIT 不能走预处理占位符（mysqld_stmt_execute 报 Incorrect arguments），这里内联常量。
  await mysql.run(
    `DELETE FROM messages WHERE to_user = ? AND id NOT IN (
       SELECT id FROM (SELECT id FROM messages WHERE to_user = ? ORDER BY id DESC LIMIT ${MAX_KEEP}) t
     )`,
    [toUser, toUser]
  );
  return {
    id: r && r.insertId,
    fromUser: String(fromUser || ''),
    toUser,
    title,
    content,
    isRead: false,
    createdAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
  };
}

/** 标记单条已读：只能操作发给自己的信 */
async function markRead(id, username) {
  const r = await mysql.run(
    'UPDATE messages SET is_read = 1 WHERE id = ? AND to_user = ? AND is_read = 0',
    [Number(id) || 0, String(username || '')]
  );
  return !!(r && r.affectedRows);
}

/** 全部标已读 */
async function markAllRead(username) {
  await mysql.run('UPDATE messages SET is_read = 1 WHERE to_user = ? AND is_read = 0', [String(username || '')]);
}

/** 删除：只能删发给自己的信 */
async function remove(id, username) {
  const r = await mysql.run(
    'DELETE FROM messages WHERE id = ? AND to_user = ?',
    [Number(id) || 0, String(username || '')]
  );
  return !!(r && r.affectedRows);
}

module.exports = {
  listInbox,
  listSent,
  unreadCount,
  listRecipients,
  resolveRecipient,
  send,
  markRead,
  markAllRead,
  remove,
  MAX_KEEP,
  MAX_TITLE,
  MAX_CONTENT,
};
