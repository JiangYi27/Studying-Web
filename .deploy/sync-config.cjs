#!/usr/bin/env node
// 以线上为 config/sites.js 的来源，下载覆盖本地（本地先备份）。防止部署用旧本地覆盖线上已保存的顺序。
const { Client } = require('ssh2');
const fs = require('fs');
const path = require('path');
const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'deploy-config.json'), 'utf8'));
const { host, user, password, remotePath } = cfg;

const localFile = path.join(__dirname, '..', 'config', 'sites.js');
if (fs.existsSync(localFile)) {
  const bak = localFile + '.localbak.' + Date.now();
  fs.copyFileSync(localFile, bak);
  console.log('本地已备份到:', path.relative(process.cwd(), bak));
}
const remoteFile = path.posix.join(remotePath, 'config', 'sites.js');

const conn = new Client();
conn.on('error', (e) => { console.error('SSH失败:', e.message); process.exit(1); })
  .connect({ host, port: 22, username: user, password, readyTimeout: 20000 });
conn.on('ready', () => {
  conn.sftp((err, sftp) => {
    if (err) { console.error('sftp err', err.message); process.exit(1); }
    sftp.fastGet(remoteFile, localFile, (e) => {
      if (e) { console.error('下载失败:', e.message); process.exit(1); }
      sftp.end(); conn.end();
      console.log('已用线上 config/sites.js 覆盖本地（保留 grammar 已保存的顺序）');
    });
  });
});