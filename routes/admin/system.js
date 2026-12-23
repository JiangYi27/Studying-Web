/**
 * 系统管理路由（统计、备份、审计、导出、清理）
 * 依赖：config, store, db, express
 * 统一响应契约：成功 ok(res, data)、失败 fail(res, status, code, msg)（见 utils/respond.js）
 */
const express = require('express');
const router = express.Router();
const config = require('../../config');
const store = require('../../config/store');
const db = require('../../db/database');
const mockData = require('../../db/mockData');
const mysql = require('../../db/mysql'); // 直接查询 MySQL 元数据（如库占用体积）
const { ok, fail } = require('../../utils/respond');

const fs = require('fs');
const path = require('path');

// ==================== 审计日志中间件 ====================
// auditAction 会从外层（index.js）传入，以避免循环依赖
function createAuditAction(getDb, getSession) {
  return async function auditAction(action, detail) {
    try {
      const session = getSession();
      const adminUser = session?.admin || session?.user;
      await getDb().addAuditLog(adminUser ? adminUser.username : 'unknown', action, detail, '');
    } catch (e) {}
  };
}

// ==================== 获取统计数据（MySQL） ====================
router.get('/stats', async (req, res) => {
  try {
    const stats = await db.getStats();
    const unreadFeedbacks = await db.getUnreadFeedbackCount();
    ok(res, {
      stats: {
        totalUsers: stats.totalUsers,
        activeUsers: stats.activeUsers,
        totalStudyTime: Math.floor(stats.totalStudyTime / 60),
        totalBadges: stats.totalBadges,
        totalExp: stats.totalExp,
        newUsersThisWeek: stats.newUsersThisWeek,
        todayMinutes: stats.todayMinutes || 0,
        onlineUsers: stats.onlineUsers || 0,
        unreadFeedbacks,
      },
    });
  } catch (err) {
    console.error('[admin/stats]', err);
    fail(res, 500, 'INTERNAL', '获取统计数据失败');
  }
});

// ==================== 获取排行榜（数据大屏用） ====================
router.get('/ranking', async (req, res) => {
  try {
    const metric = req.query.metric || 'exp';
    const limit = parseInt(req.query.limit) || 6;
    const result = await db.getRanking(metric, limit);
    ok(res, { ranking: result.list });
  } catch (err) {
    console.error('[admin/ranking]', err);
    fail(res, 500, 'INTERNAL', '获取排行榜失败');
  }
});

// ==================== 获取徽章分布统计 ====================
router.get('/stats/badges', async (req, res) => {
  try {
    const result = await db.getBadgeStats();
    ok(res, { badges: result });
  } catch (err) {
    console.error('[admin/badges-stats]', err);
    fail(res, 500, 'INTERNAL', '获取徽章统计失败');
  }
});

// ==================== 生成模拟数据 ====================
router.post('/seed-data', async (req, res) => {
  try {
    const count = parseInt(req.body?.count) || 50;
    const siteKey = req.body?.site || 'grammar';
    const result = await mockData.seedMockData(
      { mysql, upsertUserData: db.upsertUserData },
      count,
      siteKey
    );
    const adminUser = req.session?.admin || req.session?.user;
    await db.addAuditLog(
      adminUser ? adminUser.username : 'unknown',
      'seed-data',
      `生成 ${count} 个模拟用户数据 (${siteKey})`,
      req.ip || ''
    );
    ok(res, result);
  } catch (err) {
    console.error('[admin/seed-data]', err);
    fail(res, 500, 'INTERNAL', '生成模拟数据失败: ' + err.message);
  }
});

// ==================== 清除所有模拟数据（仅模拟用户） ====================
router.delete('/seed-data', async (req, res) => {
  try {
    const result = await mockData.clearMockData({ mysql });
    ok(res, result);
  } catch (err) {
    console.error('[admin/clear-seed]', err);
    fail(res, 500, 'INTERNAL', '清除模拟数据失败');
  }
});

// ==================== 获取最近学习记录（MySQL） ====================
router.get('/recent-records', async (req, res) => {
  try {
    const rows = await db.getRecentRecords(10);
    const records = rows.map(r => ({
      username: r.username,
      displayName: r.display_name || r.username,
      section: r.section.split('/').pop().replace('.md', ''),
      time: r.time_minutes,
      date: r.created_at ? String(r.created_at).slice(0, 10) : '未知',
    }));
    ok(res, { records });
  } catch (err) {
    console.error('[admin/recent-records]', err);
    fail(res, 500, 'INTERNAL', '获取学习记录失败');
  }
});

// ==================== 导出全部数据 ====================
// 真实学习数据在 MySQL user_data（按 username × site_key），逐站点导出，替代原来只读 data/users/<u>/c.json
router.get('/export', async (req, res) => {
  try {
    const accounts = await store.listAccounts();
    const siteKeys = (config.sites && config.sites.length) ? config.sites.map(s => s.key) : ['grammar'];
    const exportData = {
      exportDate: new Date().toISOString(),
      users: accounts.map(u => ({
        username: u.username,
        displayName: u.displayName,
        role: u.role,
        createdAt: u.createdAt,
      })),
      userData: {},
    };

    // 一次查询取回全部账号×站点的学习数据（原来是 N×M 次往返）。
    // 只导出 accounts 里有的用户名 —— 与原逻辑一致，不会把已删账号的孤儿数据带出来。
    const bulk = await db.getUserDataBulk(accounts.map((u) => u.username), siteKeys);
    for (const u of accounts) {
      const siteData = bulk[u.username];
      if (siteData && Object.keys(siteData).length) exportData.userData[u.username] = siteData;
    }

    ok(res, exportData);
  } catch (err) {
    console.error('[admin/export]', err);
    fail(res, 500, 'INTERNAL', '导出失败');
  }
});

// ==================== 清除所有数据（MySQL，全站点） ====================
router.delete('/clear-data', async (req, res) => {
  try {
    const accounts = await store.listAccounts();
    const siteKeys = (config.sites && config.sites.length) ? config.sites.map(s => s.key) : ['grammar'];
    const reset = {
      completedSections: {},
      completedDates: {},
      sectionStudyTime: {},
      lastStudyDate: null,
      streak: 0,
      totalDays: 0,
      totalStudyTime: 0,
      exp: 0,
      totalExp: 0,
      level: 1,
      badges: [],
      dailyGoalCompleteDays: 0,
    };
    // 原来这里对 账号 × 站点 逐个 updateUserData（每次「读-合并-写」= 2 次查询），
    // 128 账号 × 2 站点 = 512 次往返，而且 catch 里空吞异常 —— 失败了也没人知道。
    // 现在：一次 bulk 读 → 内存里 merge → 分批并发写。语义不变（仍是 merge，不是整体覆盖）。
    const bulk = await db.getUserDataBulk(accounts.map((a) => a.username), siteKeys);
    const writes = [];
    for (const account of accounts) {
      for (const key of siteKeys) {
        const current = (bulk[account.username] && bulk[account.username][key]) || {};
        writes.push({ username: account.username, siteKey: key, data: Object.assign({}, current, reset) });
      }
    }
    let failed = 0;
    const BATCH = 20;
    for (let i = 0; i < writes.length; i += BATCH) {
      const results = await Promise.allSettled(
        writes.slice(i, i + BATCH).map((w) => db.upsertUserData(w.username, w.siteKey, w.data))
      );
      for (const r of results) {
        if (r.status === 'rejected') {
          failed += 1;
          console.error('[admin/clear-data] 单条重置失败:', r.reason && r.reason.message);
        }
      }
    }
    ok(res, { reset: writes.length, failed });
  } catch (err) {
    console.error('[admin/clear-data]', err);
    fail(res, 500, 'INTERNAL', '清除数据失败');
  }
});

// ==================== 获取趋势数据（图表用，MySQL） ====================
router.get('/stats/trends', async (req, res) => {
  try {
    const days = parseInt(req.query.days) || 7;
    const trends = await db.getStudyTrends(days);
    ok(res, { trends });
  } catch (err) {
    console.error('[admin/trends]', err);
    fail(res, 500, 'INTERNAL', '获取趋势数据失败');
  }
});

// ==================== 分析聚合数据（增长/热力/分布，图表用） ====================
router.get('/stats/analytics', async (req, res) => {
  try {
    const site = req.query.site || 'grammar';
    const analytics = await db.getAnalytics(site);
    ok(res, { analytics });
  } catch (err) {
    console.error('[admin/analytics]', err);
    fail(res, 500, 'INTERNAL', '获取分析数据失败');
  }
});

// ==================== 知识路径图谱（真实掌握度统计） ====================
router.get('/stats/knowledge-map', async (req, res) => {
  try {
    const site = req.query.site || 'grammar';
    const result = await db.getKnowledgeMap(site);
    ok(res, result);
  } catch (err) {
    console.error('[admin/knowledge-map]', err);
    fail(res, 500, 'INTERNAL', '获取知识路径图谱失败');
  }
});

// ==================== 获取内容列表（非 knowledge 路由） ====================
router.get('/content', (req, res) => {
  try {
    const contentDir = path.join(__dirname, '..', '..', 'knowledge');

    const content = [];
    if (fs.existsSync(contentDir)) {
      const sites = fs.readdirSync(contentDir);
      sites.forEach((siteKey) => {
        const sitePath = path.join(contentDir, siteKey);
        if (fs.statSync(sitePath).isDirectory()) {
          const siteConfig = config.siteByKey[siteKey] || { name: siteKey, key: siteKey };
          const chapters = [];

          try {
            const files = fs.readdirSync(sitePath);
            files.filter(f => f.endsWith('.json')).forEach(file => {
              const chapterData = JSON.parse(fs.readFileSync(path.join(sitePath, file), 'utf-8'));
              chapters.push({
                name: chapterData.title || file.replace('.json', ''),
                file: file,
              });
            });
          } catch (e) {}

          content.push({
            key: siteKey,
            name: siteConfig.name,
            chapters: chapters,
          });
        }
      });
    }

    ok(res, { content });
  } catch (err) {
    console.error('[admin/content]', err);
    fail(res, 500, 'INTERNAL', '获取内容列表失败');
  }
});

// ==================== 审计日志 ====================
router.get('/audit-log', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const logs = await db.getAuditLogs(limit);
    ok(res, { logs });
  } catch (err) {
    console.error('[admin/audit-log]', err);
    fail(res, 500, 'INTERNAL', '获取审计日志失败');
  }
});

// ==================== 系统状态 ====================
router.get('/system-status', async (req, res) => {
  try {
    const backups = db.listBackups ? db.listBackups() : [];
    // 数据库占用改为真实 MySQL 体积（原实为 SQLite data/study.db 大小，与 dbType:'MySQL' 不符）
    let dbSizeKB = 0;
    try {
      const row = await mysql.get(
        'SELECT COALESCE(SUM(data_length + index_length), 0) AS sz ' +
        'FROM information_schema.tables WHERE table_schema = ?',
        [mysql.cfg.database]
      );
      dbSizeKB = Math.round((row ? row.sz : 0) / 1024);
    } catch (e) {
      console.error('[admin/system-status] 计算 MySQL 体积失败:', e.message);
    }

    ok(res, {
      status: {
        dbType: 'MySQL',
        dbSize: dbSizeKB,
        nodeVersion: process.version,
        uptime: Math.floor(process.uptime()),
        platform: process.platform,
        backups: backups,
      },
    });
  } catch (err) {
    console.error('[admin/system-status]', err);
    fail(res, 500, 'INTERNAL', '获取系统状态失败');
  }
});

// ==================== 数据库备份 ====================
router.post('/backup', async (req, res) => {
  try {
    const result = await db.backupDatabase();
    const adminUser = req.session?.admin || req.session?.user;
    await db.addAuditLog(adminUser ? adminUser.username : 'unknown', 'backup', '创建数据库备份: ' + result.name, req.ip || '');
    ok(res, { backup: result });
  } catch (err) {
    console.error('[admin/backup]', err);
    fail(res, 500, 'INTERNAL', '备份失败');
  }
});

// ==================== 用户反馈管理 ====================
// 反馈列表（默认取最近 200 条，含未读状态）
router.get('/feedbacks', async (req, res) => {
  try {
    const list = await db.getFeedbacks(200);
    const unread = list.filter((f) => !f.is_read).length;
    ok(res, { feedbacks: list, unread });
  } catch (err) {
    console.error('[admin/feedbacks]', err);
    fail(res, 500, 'INTERNAL', '获取反馈列表失败');
  }
});

// 标记单条已读
router.post('/feedbacks/:id/read', async (req, res) => {
  try {
    await db.markFeedbackRead(parseInt(req.params.id, 10));
    ok(res, {});
  } catch (err) {
    console.error('[admin/feedbacks/read]', err);
    fail(res, 500, 'INTERNAL', '操作失败');
  }
});

// 全部标记已读
router.post('/feedbacks/read-all', async (req, res) => {
  try {
    await db.markAllFeedbacksRead();
    ok(res, {});
  } catch (err) {
    console.error('[admin/feedbacks/read-all]', err);
    fail(res, 500, 'INTERNAL', '操作失败');
  }
});

// 删除单条反馈
router.delete('/feedbacks/:id', async (req, res) => {
  try {
    const adminUser = req.session?.admin || req.session?.user;
    await db.deleteFeedback(parseInt(req.params.id, 10));
    await db.addAuditLog(adminUser ? adminUser.username : 'unknown', '删除反馈',
      `删除反馈 #${req.params.id}`, req.ip || '');
    ok(res, {});
  } catch (err) {
    console.error('[admin/feedbacks/delete]', err);
    fail(res, 500, 'INTERNAL', '删除失败');
  }
});

module.exports = router;