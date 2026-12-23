/**
 * 注册账号存储（异步 MySQL 实现）
 *
 * 保留原有接口，底层使用 db/database.js（MySQL）。
 */

const db = require('../db/database');

/** 行 → 业务对象 */
function mapAccount(a) {
  if (!a) return null;
  return {
    username: a.username,
    displayName: a.display_name,
    passwordHash: a.password_hash,
    role: a.role,
    avatar: a.avatar,
    signature: a.signature || '',
    email: a.email || '',
    resetToken: a.reset_token || null,
    resetTokenExpires: a.reset_token_expires || null,
    allowedSites: JSON.parse(a.allowed_sites || '["grammar"]'),
    createdAt: a.created_at,
  };
}

/**
 * 读取全部注册账号
 */
async function listAccounts() {
  const rows = await db.listAccounts();
  return rows.map(mapAccount);
}

/**
 * 获取单个账号
 */
async function getAccount(username) {
  return mapAccount(await db.getAccount(username));
}

/**
 * 新增注册账号
 */
async function addAccount({ username, displayName, passwordHash, allowedSites, role, email }) {
  return mapAccount(await db.addAccount({ username, displayName, passwordHash, allowedSites, role, email }));
}

/**
 * 更新注册账号
 */
async function updateAccount(username, updates) {
  return mapAccount(await db.updateAccount(username, updates));
}

/**
 * 按邮箱查找账号
 */
async function getAccountByEmail(email) {
  return mapAccount(await db.getAccountByEmail(email));
}

/**
 * 按重置令牌查找账号
 */
async function getAccountByResetToken(token) {
  return mapAccount(await db.getAccountByResetToken(token));
}

/**
 * 删除账号
 */
async function deleteAccount(username) {
  return db.deleteAccount(username);
}

/**
 * 迁移旧 JSON 数据到 MySQL
 */
async function migrateFromJson() {
  await db.migrateFromJson();
}

module.exports = {
  listAccounts,
  getAccount,
  getAccountByEmail,
  getAccountByResetToken,
  addAccount,
  updateAccount,
  deleteAccount,
  migrateFromJson,
  ACCOUNTS_FILE: null, // 兼容旧代码
};
