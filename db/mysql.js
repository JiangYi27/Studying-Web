/**
 * MySQL 连接层
 * 统一管理连接池、建库建表与基础查询，供 db/database.js 与 models/* 使用。
 *
 * 连接参数从 .env 读取（DB_HOST / DB_PORT / DB_USER / DB_PASSWORD / DB_NAME），
 * 未配置时使用本地默认值（root / 123456 / cstudy）。
 */
const mysql = require('mysql2/promise');
const path = require('path');
const fs = require('fs');

// 手动加载 .env（server.js 入口处已 require('dotenv').config()，这里兜底一次）
try { require('dotenv').config(); } catch (_) {}

const cfg = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '123456',
  database: process.env.DB_NAME || 'cstudy',
  charset: 'utf8mb4',
  dateStrings: true,
};

let pool = null;
let readyPromise = null;

/** 建库（库不存在时创建），返回管理连接 */
async function ensureDatabase() {
  const conn = await mysql.createConnection({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    charset: 'utf8mb4',
  });
  try {
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${cfg.database}\`
       DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
  } finally {
    await conn.end();
  }
}

/** 表结构定义（幂等，CREATE TABLE IF NOT EXISTS） */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS accounts (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(64) NOT NULL,
  display_name VARCHAR(64) NOT NULL DEFAULT '',
  password_hash VARCHAR(255) DEFAULT NULL,
  role VARCHAR(20) NOT NULL DEFAULT '学习者',
  avatar LONGTEXT DEFAULT NULL,
  signature VARCHAR(255) DEFAULT '',
  allowed_sites TEXT,
  email VARCHAR(128) DEFAULT '',
  reset_token VARCHAR(128) DEFAULT NULL,
  reset_token_expires VARCHAR(32) DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_username (username),
  KEY idx_email (email),
  KEY idx_reset_token (reset_token)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_data (
  username VARCHAR(64) NOT NULL,
  site_key VARCHAR(32) NOT NULL,
  data LONGTEXT,
  exp INT NOT NULL DEFAULT 0,
  total_exp INT NOT NULL DEFAULT 0,
  level INT NOT NULL DEFAULT 1,
  total_study_time INT NOT NULL DEFAULT 0,
  streak INT NOT NULL DEFAULT 0,
  total_days INT NOT NULL DEFAULT 0,
  completed_count INT NOT NULL DEFAULT 0,
  badge_count INT NOT NULL DEFAULT 0,
  last_study_date VARCHAR(20) DEFAULT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (username, site_key),
  KEY idx_exp (total_exp),
  KEY idx_time (total_study_time),
  KEY idx_streak (streak),
  KEY idx_completed (completed_count),
  KEY idx_last_study (last_study_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS study_records (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(64) NOT NULL,
  section VARCHAR(255) NOT NULL,
  time_minutes INT NOT NULL DEFAULT 0,
  study_date DATE NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_username (username),
  KEY idx_study_date (study_date),
  KEY idx_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_log (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(64) NOT NULL,
  action VARCHAR(64) NOT NULL,
  detail TEXT,
  ip VARCHAR(64) DEFAULT '',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS feedbacks (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(64) NOT NULL,
  category VARCHAR(32) NOT NULL DEFAULT '其他',
  content TEXT NOT NULL,
  is_read TINYINT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_created (created_at),
  KEY idx_is_read (is_read)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 站内私信：管理员可给指定学习者发信，学习者只能看发给自己的。
CREATE TABLE IF NOT EXISTS messages (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  from_user VARCHAR(64) NOT NULL,
  to_user VARCHAR(64) NOT NULL,
  title VARCHAR(120) NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  is_read TINYINT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_to_user (to_user, is_read),
  KEY idx_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notices (
  id VARCHAR(64) NOT NULL,
  title VARCHAR(200) NOT NULL DEFAULT '',
  tag VARCHAR(32) NOT NULL DEFAULT '功能更新',
  summary VARCHAR(500) NOT NULL DEFAULT '',
  items LONGTEXT,
  cta_label VARCHAR(64) NOT NULL DEFAULT '',
  cta_to VARCHAR(255) NOT NULL DEFAULT '',
  tip VARCHAR(255) NOT NULL DEFAULT '',
  sites TEXT,
  published TINYINT NOT NULL DEFAULT 0,
  revision INT NOT NULL DEFAULT 1,
  notified_revision INT NOT NULL DEFAULT 0,
  published_at DATETIME DEFAULT NULL,
  created_by VARCHAR(64) NOT NULL DEFAULT '',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_published (published),
  KEY idx_published_at (published_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mp_tokens (
  token CHAR(64) NOT NULL,
  username VARCHAR(64) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  PRIMARY KEY (token),
  KEY idx_username (username),
  KEY idx_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vip_grants (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(64) NOT NULL,
  vip_level TINYINT NOT NULL DEFAULT 1,
  source VARCHAR(16) NOT NULL DEFAULT 'manual',
  granted_by VARCHAR(64) NOT NULL DEFAULT '',
  granted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME DEFAULT NULL,
  revoked_at DATETIME DEFAULT NULL,
  note VARCHAR(255) NOT NULL DEFAULT '',
  PRIMARY KEY (id),
  KEY idx_username (username),
  KEY idx_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 在线状态心跳（后台「当前在线」的数据源）。
-- 与学习行为解耦：只要用户打开着站点，前端每 60 秒打一次点；
-- 关页面/超时自然过期。一人一行（username 主键，UPSERT 更新 last_seen）。
CREATE TABLE IF NOT EXISTS online_users (
  username VARCHAR(64) NOT NULL,
  last_seen DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  site_key VARCHAR(32) NOT NULL DEFAULT '',
  PRIMARY KEY (username),
  KEY idx_last_seen (last_seen)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
`;

/** 初始化：建库 + 建表。幂等，可重复调用 */
async function init() {
  await ensureDatabase();
  pool = mysql.createPool(cfg);
  // MySQL 默认不支持一次执行多条语句，按 ';' 拆分逐条执行
  for (const stmt of SCHEMA.split(';')) {
    const sql = stmt.trim();
    if (sql) await pool.query(sql);
  }
  // 兼容旧表：头像可能为超长 base64，确保列足够宽（幂等）
  try { await pool.query('ALTER TABLE accounts MODIFY avatar LONGTEXT DEFAULT NULL'); } catch (e) {}
  // 兼容旧表：公告投递到收件箱的版本号（2026-12-02，幂等）
  try { await pool.query('ALTER TABLE notices ADD COLUMN notified_revision INT NOT NULL DEFAULT 0'); } catch (e) {}
  console.log('[MySQL] 初始化完成:', cfg.host + ':' + cfg.port + '/' + cfg.database);
  return pool;
}

/** 确保连接池就绪（惰性：首次任何查询前完成初始化） */
function ensureReady() {
  if (!readyPromise) {
    readyPromise = init().catch((err) => {
      readyPromise = null;
      console.error('[MySQL] 初始化失败:', err.message);
      throw err;
    });
  }
  return readyPromise;
}

async function getPool() {
  await ensureReady();
  return pool;
}

/** 查询多行：SELECT */
async function query(sql, params = []) {
  const p = await getPool();
  const [rows] = await p.query(sql, params);
  return rows;
}

/** 查询单行：SELECT ... LIMIT 1 */
async function get(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] || null;
}

/** 执行写操作（INSERT/UPDATE/DELETE），返回结果对象 */
async function run(sql, params = []) {
  const p = await getPool();
  const [result] = await p.execute(sql, params);
  return result;
}

/** 事务执行 */
async function transaction(fn) {
  const p = await getPool();
  const conn = await p.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/** 关闭连接池（进程退出时调用） */
async function close() {
  if (pool) await pool.end();
  pool = null;
  readyPromise = null;
}

module.exports = {
  cfg,
  init,
  ensureReady,
  getPool,
  query,
  get,
  run,
  transaction,
  close,
};
