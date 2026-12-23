#!/usr/bin/env node
/**
 * 线上账号权限侦察（只读）
 * 用法：node .deploy/probe-accounts.js
 *
 * 为什么单独写文件：把 JS 用 ssh exec 的内联字符串传过去，会被本地 shell、
 * ssh、远端 shell 三层引号绞碎（踩过）。这里改成 SFTP 上传一个临时 js 到项目目录，
 * 远端 node 跑完立刻删除 —— 只有一层引号问题。
 */
const { Client } = require('ssh2');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cfg = require('./deploy-config.json');

const PROBE_NAME = '.probe-accounts.tmp.js';
const code = `
const db = require('./db/database');
(async () => {
  const rows = await db.listAccounts();
  const list = Array.isArray(rows) ? rows : [];
  list.forEach((r) => console.log(String(r.username) + ' | ' + String(r.role) + ' | ' + String(r.allowed_sites)));
  console.log('共 ' + list.length + ' 个账号');
  process.exit(0); // 不退出的话 MySQL 连接池会吊住事件循环，ssh exec 永不 close（踩过：卡到超时）
})().catch((e) => { console.log('DB ERR ' + e.message); process.exit(1); });
`;

const conn = new Client();
conn.on('error', (e) => { console.error('SSH 失败:', e.message); process.exit(1); });
conn.on('ready', () => {
  conn.sftp((err, sftp) => {
    if (err) { console.error('sftp err', err.message); process.exit(1); }
    const remoteFile = cfg.remotePath + '/' + PROBE_NAME;
    // ⚠️ fastPut 的 local 参数必须是**路径**，传 Buffer 会被当成文件名（踩过）。
    // 所以先落一个本地临时文件再上传。
    const localTmp = path.join(os.tmpdir(), PROBE_NAME);
    fs.writeFileSync(localTmp, code, 'utf8');
    sftp.fastPut(localTmp, remoteFile, (e1) => {
      try { fs.unlinkSync(localTmp); } catch (_) { /* 忽略 */ }
      if (e1) { console.error('上传失败', e1.message); process.exit(1); }
      sftp.end();
      const cmd = 'cd ' + cfg.remotePath + ' && node ' + PROBE_NAME + '; rm -f ' + PROBE_NAME;
      conn.exec(cmd, (e2, st) => {
        if (e2) { console.error('exec err', e2.message); process.exit(1); }
        st.on('data', (d) => process.stdout.write(d.toString()));
        st.stderr.on('data', (d) => process.stdout.write(d.toString()));
        st.on('close', () => conn.end());
      });
    });
  });
});
conn.connect({ host: cfg.host, port: 22, username: cfg.user, password: cfg.password, readyTimeout: 20000 });
