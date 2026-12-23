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
    `echo '=== 每站点 featureCustom / featureGroupOrder 摘要 ==='`,
    `node -e "const s=require('${remotePath}/config/sites.js'); for(const x of s.sites){ console.log(x.key, 'features=', x.features.length, 'featureCustom=', x.featureCustom?Object.keys(x.featureCustom).length:0, 'featureGroupOrder=', x.featureGroupOrder?x.featureGroupOrder.join(','):'none'); }"`,
  ].join(' && ');
  conn.exec(cmds, (e2, stream) => {
    if (e2) { console.error('执行失败', e2.message); process.exit(1); }
    stream.on('data', (d) => process.stdout.write(d.toString()));
    stream.stderr.on('data', (d) => process.stdout.write(d.toString()));
    stream.on('close', (code) => { conn.end(); process.exit(code || 0); });
  });
});