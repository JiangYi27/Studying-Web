#!/usr/bin/env node
const { Client } = require('ssh2');
const fs = require('fs');
const path = require('path');

const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'deploy-config.json'), 'utf8'));
const { host, user, password, remotePath } = cfg;

const conn = new Client();
conn.on('error', (e) => { console.error('SSH失败:', e.message); process.exit(1); })
  .connect({ host, port: 22, username: user, password, readyTimeout: 20000 });

conn.on('ready', () => {
  const cmds = [
    `echo '=== config 目录 ==='; ls -la ${remotePath}/config/`,
    `echo '=== 查找备份 ==='; find ${remotePath} /tmp -maxdepth 3 -name '*.bak' -o -maxdepth 3 -name '*.orig' -o -maxdepth 3 -name '*.tgz' 2>/dev/null`,
    `echo '=== 是否有 git ==='; ls -la ${remotePath}/.git 2>/dev/null || echo 'no-git'`,
    `echo '=== 当前 site 配置键 ==='; node -e "const s=require('${remotePath}/config/sites.js'); console.log(JSON.stringify(s.sites? s.sites.map(x=>({key:x.key,features:x.features})) : s, null, 1))"`,
  ].join(' && ');
  conn.exec(cmds, (e2, stream) => {
    if (e2) { console.error('执行失败', e2.message); process.exit(1); }
    stream.on('data', (d) => process.stdout.write(d.toString()));
    stream.stderr.on('data', (d) => process.stdout.write(d.toString()));
    stream.on('close', (code) => { conn.end(); process.exit(code || 0); });
  });
});