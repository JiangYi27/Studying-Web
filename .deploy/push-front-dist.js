#!/usr/bin/env node
/**
 * 一次性前端增量部署（根 dist/ 版）
 * 背景：push-frontend.js 用 public/dist（已过时），deploy.js 又会全量覆盖后端。
 * 本脚本只推前端增量包：index.html + 各 MPA 入口 + assets/，解到线上 dist/（默认不重启 pm2，--restart 才重启）。
 * 不触碰后端源码 / config，避免覆盖线上更新的文件。
 */
const { Client } = require('ssh2');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// ⚠️ 默认不重启 pm2（2026-12-23 与 deploy.js / deploy-frontend.js 对齐）：
//    本脚本只替换 dist/ 静态文件，express.static / sendFile 每次读盘，不需要重启进程；
//    强制重启会造成短暂服务中断。要重启加 --restart（改了 server.js 或 config 时才需要）。
const RESTART = process.argv.slice(2).includes('--restart');
const cfg = require('./deploy-config.json');
const localProj = cfg.localProj || path.join(__dirname, '..');
const distDir = path.join(localProj, 'dist');
const tgz = path.join(localProj, '.deploy', 'front-dist.tgz');
if (!fs.existsSync(distDir)) { console.error('缺少 dist/，请先 npm run build'); process.exit(1); }

// ⚠️ 必须用相对路径 + cwd：Windows 下把带空格的绝对路径塞进 execSync 的 tar 参数里，
//    引号会被 cmd 吃掉，tar 直接 status 2 退出（本项目踩过多次）。改用 cwd 后不再依赖引号。
//
// 入口清单分两档（2026-12-23 与 deploy.js / deploy-frontend.js 对齐）：
//   · 必需 —— 线上 express 只从 dist/ 读 index.html / admin.html / assets/，缺任一即白屏或后台 404。
//     旧版这里直接 filter 掉不存在的文件，index.html 缺失时会**静默**打一个不完整的包，
//     解压上线后 SPA 直接 503 —— 必须硬校验。
//   · 可选 —— vocabulary.html。它是 rollup 构建入口、确实产出到 dist，但 **server.js 从不读它**
//     （根级 .html 被 app.get('*') 重定向到 /vocabulary，由 SPA 路由在 AppShell 内渲染），
//     属于线上不可达的产物，所以不设成必需。
// ⚠️ 媒体 / 词库 / 题库 / 静态页走 **public/**（server.js 的 express.static），不在 dist/ ——
//    远端替换 dist/ 不会误伤它们。vite 已设 build.copyPublicDir=false，dist 里不再有 public 副本。
//    反过来说：改了 public/ 下的东西必须单独 push-dir.js，光跑本脚本线上不会变。
const REQUIRED_ENTRIES = ['index.html', 'admin.html', 'assets'];
const OPTIONAL_ENTRIES = ['vocabulary.html'];
const missing = REQUIRED_ENTRIES.filter((f) => !fs.existsSync(path.join(distDir, f)));
if (missing.length) { console.error('dist 缺少必需入口:', missing.join(', ')); process.exit(1); }
const tarFiles = REQUIRED_ENTRIES.concat(OPTIONAL_ENTRIES.filter((f) => fs.existsSync(path.join(distDir, f)))).join(' ');

// 与另两个部署脚本一致：用系统 bsdtar，避开 PATH 里 GNU tar 把 D: 当远端主机名的问题。
const WIN_TAR = 'C:\\Windows\\System32\\tar.exe';
const TAR = fs.existsSync(WIN_TAR) ? `"${WIN_TAR}"` : 'tar';
execSync(`${TAR} -czf ../.deploy/front-dist.tgz ${tarFiles}`, { stdio: 'inherit', cwd: distDir });
console.log('增量包:', (fs.statSync(tgz).size / 1024).toFixed(1), 'KB');

const conn = new Client();
conn.on('error', (e) => { console.error('SSH 失败:', e.message); process.exit(1); })
  .connect({ host: cfg.host, port: 22, username: cfg.user, password: cfg.password, readyTimeout: 20000 });

conn.on('ready', () => {
  conn.sftp((err, sftp) => {
    if (err) { console.error('sftp err', err.message); process.exit(1); }
    sftp.fastPut(tgz, '/tmp/cstudy-frontdist.tgz', (e) => {
      if (e) { console.error('增量包上传失败', e.message); process.exit(1); }
      sftp.end();
      // 旧 dist 移开而不是删掉：出问题一条命令就能回滚（rm -rf dist && mv dist.bak dist）。
      // ⚠️ 本脚本原先是三个部署脚本里唯一 rm -rf dist 不可回滚的，2026-12-23 补齐。
      // ⚠️ 数组里绝不能放 // 注释：join(' && ') 之后它会变成一条 shell 命令直接执行。
      const cmds = [
        'set -e',
        `cd ${cfg.remotePath}`,
        'rm -rf dist.bak',
        'if [ -d dist ]; then mv dist dist.bak; fi',
        'mkdir -p dist',
        'tar xzf /tmp/cstudy-frontdist.tgz -C dist',
        'rm -f /tmp/cstudy-frontdist.tgz',
        RESTART ? `pm2 restart ${cfg.pm2Name} --update-env && pm2 save >> /dev/null` : 'echo "(静态文件，未重启)"',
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