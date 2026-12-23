const path = require('path');
const fs = require('fs');

/**
 * 模拟数据生成器（开发/演示用）—— 2026-12-23 从 db/database.js 抽出。
 *
 * 为什么抽出来：这两个函数占 database.js 214 行，且**只被后台「生成模拟数据」按钮调用**，
 * 与账号/存档/审计这些生产路径毫无关系。混在 DB 层里，
 * 让人误以为「这个文件里的东西都是线上会跑的」，review 时要多读 200 行才能确认。
 *
 * 依赖通过参数注入（mysql / upsertUserData），不反向 require db/database.js ——
 * 那会立刻造出循环依赖。
 *
 * ⚠️ 只在后台「系统 → 生成模拟数据」里用；线上不要点。
 */

// ==================== 模拟数据生成 ====================
/**
 * 生成 N 个模拟用户 + 学习数据 + 学习记录
 * 模拟用户名以 "mock_" 前缀标识，便于识别和清理
 */
async function seedMockData(deps, count = 50, siteKey = 'grammar') {
  const { mysql, upsertUserData } = deps;
  const bcrypt = require('bcryptjs');

  // 1. 收集所有章节路径（用于生成学习记录）
  const knowledgeDir = path.join(__dirname, '..', 'knowledge', siteKey);
  const allSections = [];
  if (fs.existsSync(knowledgeDir)) {
    const chapters = fs.readdirSync(knowledgeDir, { withFileTypes: true }).filter(d => d.isDirectory());
    for (const ch of chapters) {
      const files = fs.readdirSync(path.join(knowledgeDir, ch.name)).filter(f => f.endsWith('.md'));
      for (const f of files) {
        allSections.push(ch.name + '/' + f);
      }
    }
  }
  const totalSections = allSections.length || 50;

  // 徽章定义
  const allBadges = [
    '初学乍练', '坚持不懈', '答题达人', '夜猫子', '早起鸟',
    '连续7天', '连续30天', '学富五车', '炉火纯青', '登峰造极',
    '全勤标兵', '知识探索者', '语法大师', '词汇王者', '刷题狂人'
  ];

  // 2. 生成用户
  const firstNames = ['张', '李', '王', '刘', '陈', '杨', '赵', '黄', '周', '吴', '徐', '孙', '马', '朱', '胡', '郭', '何', '高', '林', '罗'];
  const lastNames = ['伟', '芳', '娜', '敏', '静', '丽', '强', '磊', '军', '洋', '勇', '艳', '杰', '涛', '明', '超', '秀英', '华', '平', '刚'];
  const displayNames = ['学习达人', '语法达人', '夜猫子', '词汇新手', '长难句克星', '刷题狂人', '阅读小白', '写作爱好者', '学霸君', '努力的菜鸟', '追光者', '星河', '晨曦', '逐梦人', '青山'];

  let createdUsers = 0;
  let createdRecords = 0;

  for (let i = 0; i < count; i++) {
    const username = `mock_${Date.now().toString(36)}_${i}`;
    const displayName = displayNames[i % displayNames.length] + (i > 14 ? i : '');

    // 用户进度等级（分布：新手多，高手少）
    const rand = Math.random();
    let level, completedPct, totalStudyTime, exp, totalExp, streak, totalDays, badgeCount;
    // 十级制（2026-11-24）：原演示数据最高到 L16，会越过 LEVEL_CAP=10
    if (rand < 0.35) {
      // 新手：L1-L2，完成 0-20%
      level = 1 + Math.floor(Math.random() * 2);
      completedPct = 0.05 + Math.random() * 0.15;
      totalStudyTime = Math.floor(30 + Math.random() * 200);
      exp = Math.floor(60 + Math.random() * 240);
      totalExp = exp + Math.floor(Math.random() * 200);
      streak = Math.floor(Math.random() * 7);
      totalDays = Math.floor(3 + Math.random() * 15);
      badgeCount = Math.floor(Math.random() * 3);
    } else if (rand < 0.7) {
      // 进阶：L3-L5，完成 20-55%
      level = 3 + Math.floor(Math.random() * 3);
      completedPct = 0.2 + Math.random() * 0.35;
      totalStudyTime = Math.floor(200 + Math.random() * 600);
      exp = Math.floor(300 + Math.random() * 600);
      totalExp = exp + Math.floor(Math.random() * 800);
      streak = Math.floor(5 + Math.random() * 15);
      totalDays = Math.floor(15 + Math.random() * 30);
      badgeCount = 2 + Math.floor(Math.random() * 4);
    } else if (rand < 0.92) {
      // 资深：L6-L8，完成 55-85%
      level = 6 + Math.floor(Math.random() * 3);
      completedPct = 0.55 + Math.random() * 0.3;
      totalStudyTime = Math.floor(800 + Math.random() * 1500);
      exp = Math.floor(600 + Math.random() * 1400);
      totalExp = exp + Math.floor(Math.random() * 2000);
      streak = Math.floor(15 + Math.random() * 25);
      totalDays = Math.floor(40 + Math.random() * 60);
      badgeCount = 5 + Math.floor(Math.random() * 5);
    } else {
      // 精英：L9-L10，完成 85%+
      level = 9 + Math.floor(Math.random() * 2);
      completedPct = 0.85 + Math.random() * 0.15;
      totalStudyTime = Math.floor(2000 + Math.random() * 3000);
      exp = Math.floor(1200 + Math.random() * 1300);
      totalExp = exp + Math.floor(Math.random() * 2000);
      streak = Math.floor(30 + Math.random() * 40);
      totalDays = Math.floor(80 + Math.random() * 80);
      badgeCount = 8 + Math.floor(Math.random() * 7);
    }

    // 生成 completedSections
    const completedSections = {};
    const completedDates = {};
    const sectionStudyTime = {};
    const numCompleted = Math.floor(totalSections * completedPct);
    const shuffled = [...allSections].sort(() => Math.random() - 0.5);
    for (let j = 0; j < numCompleted && j < shuffled.length; j++) {
      completedSections[shuffled[j]] = true;
      // 随机日期（过去90天内）
      const daysAgo = Math.floor(Math.random() * 90);
      const d = new Date(Date.now() - daysAgo * 86400000);
      const dateStr = d.toISOString().slice(0, 10);
      completedDates[shuffled[j]] = dateStr;
      sectionStudyTime[shuffled[j]] = Math.floor(8 + Math.random() * 30);
    }

    // 生成徽章
    const badges = [];
    const shuffledBadges = [...allBadges].sort(() => Math.random() - 0.5);
    for (let j = 0; j < badgeCount && j < shuffledBadges.length; j++) {
      badges.push(shuffledBadges[j]);
    }

    // 最后学习日期（近7天内的概率较高）
    const lastStudyDaysAgo = Math.random() < 0.7
      ? Math.floor(Math.random() * 7)
      : Math.floor(Math.random() * 30);
    const lastStudyDate = new Date(Date.now() - lastStudyDaysAgo * 86400000).toISOString().slice(0, 10);

    const userData = {
      completedSections,
      completedDates,
      sectionStudyTime,
      lastStudyDate,
      streak,
      totalDays,
      totalStudyTime,
      exp,
      totalExp,
      level,
      badges,
      dailyGoalCompleteDays: Math.floor(totalDays * 0.6),
    };

    // 创建账号
    try {
      await mysql.run(
        `INSERT INTO accounts (username, display_name, password_hash, role, allowed_sites, created_at)
         VALUES (?, ?, ?, '学习者', ?, DATE_SUB(NOW(), INTERVAL ? DAY))`,
        [
          username,
          displayName,
          bcrypt.hashSync('123456', 6),
          JSON.stringify([siteKey]),
          Math.floor(30 + Math.random() * 150), // 注册天数
        ]
      );
      createdUsers++;
    } catch (e) {
      if (e.code !== 'ER_DUP_ENTRY') console.warn('[seed] 创建用户失败:', username, e.message);
      continue;
    }

    // 写入学习数据
    try {
      await upsertUserData(username, siteKey, userData);
    } catch (e) {
      console.warn('[seed] 写入学习数据失败:', username, e.message);
    }

    // 生成学习记录（分布在过去60天内）
    const recordCount = Math.floor(totalDays * (0.5 + Math.random() * 1.5));
    for (let j = 0; j < recordCount; j++) {
      const daysAgo = Math.floor(Math.random() * 60);
      const hour = Math.floor(Math.random() * 18) + 6; // 6-24点
      const minute = Math.floor(Math.random() * 60);
      const section = shuffled[Math.floor(Math.random() * Math.max(numCompleted, 1))] || allSections[0];
      const timeMin = Math.floor(5 + Math.random() * 45);
      const recordDate = new Date(Date.now() - daysAgo * 86400000);
      recordDate.setHours(hour, minute, 0, 0);

      try {
        await mysql.run(
          `INSERT INTO study_records (username, section, time_minutes, study_date, created_at)
           VALUES (?, ?, ?, ?, ?)`,
          [
            username,
            section,
            timeMin,
            recordDate.toISOString().slice(0, 10),
            recordDate.toISOString().slice(0, 19).replace('T', ' '),
          ]
        );
        createdRecords++;
      } catch (e) { /* 忽略重复 */ }
    }
  }

  return {
    createdUsers,
    createdRecords,
    totalSections,
    siteKey,
  };
}

/**
 * 清除所有模拟数据（mock_ 前缀的用户及其学习数据）
 */
async function clearMockData(deps) {
  const { mysql } = deps;
  const userResult = await mysql.run(
    "DELETE FROM accounts WHERE username LIKE 'mock\\_%'"
  );
  const recordResult = await mysql.run(
    "DELETE FROM study_records WHERE username LIKE 'mock\\_%'"
  );
  const dataResult = await mysql.run(
    "DELETE FROM user_data WHERE username LIKE 'mock\\_%'"
  );
  return {
    deletedUsers: userResult.affectedRows || 0,
    deletedRecords: recordResult.affectedRows || 0,
    deletedUserData: dataResult.affectedRows || 0,
  };
}
module.exports = { seedMockData, clearMockData };
