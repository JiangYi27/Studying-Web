#!/usr/bin/env node
/**
 * 线上站点/账号权限侦察（只读，不改任何东西）
 * 用法：node .deploy/probe-prod-sites.js
 */
const { Client } = require('ssh2');
const cfg = require('./deploy-config.json');

// 远端要执行的命令（写成一个 heredoc 风格的 sh 脚本，避免多层引号）
const remote = [
  'cd ' + cfg.remotePath,
  'echo "===== [1] 线上 sites.js 的站点 ====="',
  'grep -nE "\'key\'|\'name\'|contentRoot|chaptersKey|\'subtitle\'" config/sites.js | head -20',
  'echo "===== [2] 线上 knowledge 目录 ====="',
  'ls -1 knowledge/',
  'echo "===== [3] 线上 features.js 与本地 diff ====="',
  'md5sum config/features.js config/sites.js config/extension-categories.json',
  'echo "===== [4] 账号与 allowed_sites ====="',
  'cat > /tmp/probe_accounts.js <<\'EOF\'',
  'const db = require("./db");',
  '(async () => {',
  '  const rows = await db.query("SELECT username, role, allowed_sites FROM accounts");',
  '  (Array.isArray(rows) ? rows : (rows && rows.rows) || []).forEach(r => {',
  '    console.log(String(r.username) + " | " + String(r.role) + " | " + String(r.allowed_sites));',
  '  });',
  '})().catch(e => console.log("DB ERR " + e.message));',
  'EOF',
  'node /tmp/probe_accounts.js; rm -f /tmp/probe_accounts.js',
  'echo PROBE_DONE',
].join('\n');

const c = new Client();
c.on('ready', () => {
  c.exec(remote, (e, s) => {
    if (e) { console.error('exec err', e.message); process.exit(1); }
    s.on('data', (d) => process.stdout.write(d.toString()));
    s.stderr.on('data', (d) => process.stdout.write(d.toString()));
    s.on('close', () => c.end());
  });
}).on('error', (e) => { console.error('SSH 失败:', e.message); process.exit(1); })
  .connect({ host: cfg.host, port: 22, username: cfg.user, password: cfg.password, readyTimeout: 20000 });
