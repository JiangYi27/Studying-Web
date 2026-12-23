/**
 * 一次性脚本：把所有「非管理员」账号的可访问站点改为仅英语站点（grammar）。
 * 背景：此前任意普通用户也可能被开放 C 语言站；按业务需要收口为：
 *   - 管理员：始终可见全部站点（config/index.js 的 visibleSitesFor 处理，无需改 DB）；
 *   - 其余账号：allowed_sites 统一为 ["grammar"]。
 *
 * 用法（在服务器上，项目根目录执行）：
 *   node scripts/set-nonadmin-grammar.js
 * 运行后清空登录缓存，改动对后续登录/已登录 /me 立即生效。
 */
const store = require('../config/store');
const { clearUsersCache } = require('../routes/authRouter');

const TARGET = ['grammar'];

async function main() {
  const accounts = await store.listAccounts();
  const all = Array.isArray(accounts) ? accounts : [];
  let changed = 0, kept = 0, skipped = 0;

  for (const acc of all) {
    const role = acc.role || '学习者';
    const cur = Array.isArray(acc.allowedSites) ? acc.allowedSites.slice().sort() : [];
    const want = TARGET.slice().sort();
    const same = cur.length === want.length && cur.every((k, i) => k === want[i]);

    if (role === '管理员') {
      skipped++; // 管理员不动（后台由 visibleSitesFor 始终可见全部站点）
      continue;
    }
    if (same) {
      kept++;
      continue;
    }
    await store.updateAccount(acc.username, { allowedSites: TARGET });
    changed++;
    console.log(`  [改] ${acc.username}（${role}）: [${cur.join(',')}] -> [${TARGET.join(',')}]`);
  }

  if (changed) clearUsersCache(); // 让登录与已登录 /me 立即读到新配置

  console.log(`\n完成：共 ${all.length} 个账号；管理员跳过 ${skipped}；已是英语站 ${kept}；已改为英语站 ${changed}。`);
}

main().catch((e) => {
  console.error('[set-nonadmin-grammar] 执行失败：', e.message || e);
  process.exit(1);
});