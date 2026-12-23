/**
 * SQLite → MySQL 一次性迁移脚本（幂等，可重复执行）
 *
 * 迁移内容：
 *  1. data/study.db  → accounts / audit_log（better-sqlite3 读取）
 *  2. data/users/<username>/<site>.json → user_data（学习数据，写入时自动算反规范化统计列）
 *  3. 静态白名单账号（config/users.js）校验补齐
 *
 * 执行前自动备份旧数据到 data/backups/pre-mysql-<时间戳>/
 * 用法：node scripts/migrate-mysql.cjs
 */
const fs = require('fs');
const fse = require('fs-extra');
const path = require('path');
const Database = require('better-sqlite3');
const db = require('../db/database');
const mysql = require('../db/mysql');

const ROOT = path.join(__dirname, '..');
const DATA = path.join(ROOT, 'data');
const SQLITE_PATH = path.join(DATA, 'study.db');
const USERS_DIR = path.join(DATA, 'users');
const BACKUP_DIR = path.join(DATA, 'backups', 'pre-mysql-' + new Date().toISOString().replace(/[:.]/g, '-'));

function log(msg) { console.log('[migrate] ' + msg); }

// ---------- 1. 备份旧数据 ----------
function backupOldData() {
  fse.ensureDirSync(BACKUP_DIR);
  if (fs.existsSync(SQLITE_PATH)) {
    ['study.db', 'study.db-shm', 'study.db-wal'].forEach((f) => {
      const p = path.join(DATA, f);
      if (fs.existsSync(p)) fse.copySync(p, path.join(BACKUP_DIR, f));
    });
  }
  if (fs.existsSync(USERS_DIR)) {
    fse.copySync(USERS_DIR, path.join(BACKUP_DIR, 'users'));
  }
  log('旧数据已备份到: ' + BACKUP_DIR);
}

// ---------- 2. 迁移 accounts ----------
async function migrateAccounts(sqlite) {
  let rows = [];
  try { rows = sqlite.prepare('SELECT * FROM accounts').all(); } catch (e) { log('无 accounts 表，跳过'); return 0; }
  let inserted = 0;
  for (const r of rows) {
    await mysql.run(
      `INSERT INTO accounts
         (username, display_name, password_hash, role, avatar, signature, allowed_sites, email,
          reset_token, reset_token_expires, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         display_name = VALUES(display_name),
         password_hash = VALUES(password_hash),
         role = VALUES(role),
         avatar = VALUES(avatar),
         signature = VALUES(signature),
         allowed_sites = VALUES(allowed_sites),
         email = VALUES(email),
         reset_token = VALUES(reset_token),
         reset_token_expires = VALUES(reset_token_expires)`,
      [
        r.username,
        r.display_name || r.username,
        r.password_hash || null,
        r.role || '学习者',
        r.avatar || null,
        r.signature || '',
        r.allowed_sites || JSON.stringify(['c']),
        r.email || '',
        r.reset_token || null,
        r.reset_token_expires || null,
        r.created_at || null,
      ]
    );
    inserted++;
  }
  log(`accounts 迁移完成: ${inserted} 条`);
  return inserted;
}

// ---------- 3. 迁移 audit_log ----------
async function migrateAuditLog(sqlite) {
  let rows = [];
  try { rows = sqlite.prepare('SELECT * FROM audit_log').all(); } catch (e) { log('无 audit_log 表，跳过'); return 0; }
  // 幂等：先清空 MySQL 中已迁移的审计日志再整体写入
  await mysql.run('DELETE FROM audit_log');
  let inserted = 0;
  for (const r of rows) {
    await mysql.run(
      `INSERT INTO audit_log (username, action, detail, ip, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [r.username, r.action, r.detail || '', r.ip || '', r.created_at || null]
    );
    inserted++;
  }
  log(`audit_log 迁移完成: ${inserted} 条`);
  return inserted;
}

// ---------- 4. 迁移 JSON 学习数据 → user_data ----------
async function migrateUserDataJson() {
  if (!fs.existsSync(USERS_DIR)) { log('无 data/users 目录，跳过学习数据迁移'); return 0; }
  let migrated = 0;
  const usernames = fs.readdirSync(USERS_DIR);
  for (const username of usernames) {
    const userPath = path.join(USERS_DIR, username);
    if (!fs.statSync(userPath).isDirectory()) continue;
    const files = fs.readdirSync(userPath).filter((f) => f.endsWith('.json'));
    for (const file of files) {
      const siteKey = file.replace(/\.json$/, '');
      let data = {};
      try {
        data = JSON.parse(fs.readFileSync(path.join(userPath, file), 'utf-8'));
      } catch (e) { log(`解析失败，跳过 ${username}/${file}`); continue; }
      await db.upsertUserData(username, siteKey, data);
      migrated++;
    }
  }
  log(`学习数据迁移完成: ${migrated} 个 用户×站点 记录`);
  return migrated;
}

// ---------- 5. 校验静态账号 ----------
async function syncStaticAccounts() {
  await db.migrateFromJson();
  log('静态白名单账号校验完成');
}

async function main() {
  await mysql.ensureReady();
  backupOldData();

  const sqlite = new Database(SQLITE_PATH, { readonly: true });
  try {
    const a = await migrateAccounts(sqlite);
    const l = await migrateAuditLog(sqlite);
    sqlite.close();
    const u = await migrateUserDataJson();
    await syncStaticAccounts();

    const totalUsers = (await mysql.get('SELECT COUNT(*) AS c FROM accounts')).c;
    const totalUserData = (await mysql.get('SELECT COUNT(*) AS c FROM user_data')).c;
    const totalAudit = (await mysql.get('SELECT COUNT(*) AS c FROM audit_log')).c;
    log(`==== 迁移完成 ==== accounts=${totalUsers}(+${a}) user_data=${totalUserData}(+${u}) audit_log=${totalAudit}(+${l})`);
    console.log('\n备份位置: ' + BACKUP_DIR);
  } finally {
    if (sqlite && sqlite.open) sqlite.close();
    await mysql.close();
  }
}

main().catch((err) => {
  console.error('[migrate] 迁移失败:', err);
  process.exit(1);
});
