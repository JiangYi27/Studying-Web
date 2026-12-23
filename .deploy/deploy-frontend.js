#!/usr/bin/env node
/**
 * 前端-only 部署：只替换线上 dist/（入口 HTML + assets），不碰后端源码、不动 public/ 下的
 * 媒体/词库/题库，也不重启 pm2 —— 这些都是 express.static 每次请求读盘，替换文件即时生效。
 *
 * 为什么不直接用 deploy.js：它会把 routes/ models/ utils/ server.js 等**全量覆盖**到线上。
 * 而线上这几份比本地新（本地把 user-data 合并逻辑重构成了 utils/userDataMerge.js，
 * 线上仍是内联旧写法；utils/userDataMerge.js 从未部署过）。改前端时顺手推后端 = 生产事故。
 *
 * 用法：node .deploy/deploy-frontend.js            # 只打包上传，不重启
 *       node .deploy/deploy-frontend.js --restart  # 需要时加 pm2 重启
 */
const { Client } = require('ssh2');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'deploy-config.json'), 'utf8'));
const { host, user, password, remotePath, pm2Name, localProj } = cfg;
const RESTART = process.argv.slice(2).includes('--restart');

// 与 deploy.js 的增量清单保持一致（缺任何一个入口都会让线上那份页面 404）
const ENTRIES = ['index.html', 'admin.html', 'mind-map.html', 'badge-hex.html', 'vocabulary.html'];
const distDir = path.join(localProj, 'dist');
const tgzPath = path.join(__dirname, 'dist-incr.tgz');

if (!fs.existsSync(distDir)) { console.error('缺少 dist/，请先构建'); process.exit(1); }
const missing = ENTRIES.filter((f) => !fs.existsSync(path.join(distDir, f)));
if (missing.length) { console.error('dist 缺少入口文件:', missing.join(', ')); process.exit(1); }

// ⚠️ 必须用 Windows 自带的 bsdtar（C:\Windows\System32\tar.exe）。
// 如果 PATH 里 PortableGit 的 GNU tar 排在前面（比如在 bash 里 export PATH 之后调本脚本），
// GNU tar 会把 "D:\..." 里的 D: 当成远端主机名，报 "Cannot connect to D: resolve failed" 直接失败。
const WIN_TAR = 'C:\\Windows\\System32\\tar.exe';
const TAR = fs.existsSync(WIN_TAR) ? `"${WIN_TAR}"` : 'tar';

execSync(`${TAR} -czf "${tgzPath}" -C "${distDir}" ${ENTRIES.join(' ')} assets`, { stdio: 'ignore' });
console.log(`前端增量包: ${(fs.statSync(tgzPath).size / 1024 / 1024).toFixed(2)} MB (${ENTRIES.length} 入口 + assets)`);

const conn = new Client();
conn.on('error', (e) => { console.error('SSH 失败:', e.message); process.exit(1); })
  .connect({ host, port: 22, username: user, password, readyTimeout: 20000 });

conn.on('ready', () => {
  conn.sftp((err, sftp) => {
    if (err) { console.error('sftp err', err.message); process.exit(1); }
    console.log('上传前端包...');
    sftp.fastPut(tgzPath, '/tmp/cstudy-dist.tgz', (e) => {
      if (e) { console.error('上传失败', e.message); process.exit(1); }
      sftp.end();

      const cmds = [
        'set -e',
        `cd ${remotePath}`,
        'echo "--- 替换前 dist ---" && ls dist',
        // 旧 dist 移开而不是删掉：出问题一条命令就能回滚（rm -rf dist && mv dist.bak dist）
        'rm -rf dist.bak && mv dist dist.bak && mkdir -p dist',
        'tar xzf /tmp/cstudy-dist.tgz -C dist',
        'rm -f /tmp/cstudy-dist.tgz',
        RESTART ? `pm2 restart ${pm2Name} --update-env && pm2 save` : 'echo "(静态文件，未重启)"',
        'echo "--- 替换后 dist ---" && ls dist && echo -n "assets 文件数: " && ls dist/assets | wc -l',
        'echo DEPLOY_DONE',
      ].join(' && ');

      conn.exec(cmds, (e2, stream) => {
        if (e2) { console.error('执行失败', e2.message); process.exit(1); }
        stream.on('data', (d) => process.stdout.write(d.toString()));
        stream.stderr.on('data', (d) => process.stdout.write(d.toString()));
        stream.on('close', (code) => { conn.end(); process.exit(code || 0); });
      });
    });
  });
});
