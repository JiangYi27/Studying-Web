#!/usr/bin/env node
/**
 * 一次性前端增量部署（根 dist/ 版）
 * 背景：push-frontend.js 用 public/dist（已过时），deploy.js 又会全量覆盖后端。
 * 本脚本只推前端增量包：index.html + 各 MPA 入口 + assets/，解到线上 dist/ 并重启 pm2。
 * 不触碰后端源码 / config，避免覆盖线上更新的文件。
 */
const { Client } = require('ssh2');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const cfg = require('./deploy-config.json');
const localProj = cfg.localProj || path.join(__dirname, '..');
const distDir = path.join(localProj, 'dist');
const tgz = path.join(localProj, '.deploy', 'front-dist.tgz');
if (!fs.existsSync(distDir)) { console.error('缺少 dist/，请先 npm run build'); process.exit(1); }

// ⚠️ 必须用相对路径 + cwd：Windows 下把带空格的绝对路径塞进 execSync 的 tar 参数里，
//    引号会被 cmd 吃掉，tar 直接 status 2 退出（本项目踩过多次）。改用 cwd 后不再依赖引号。
// 只打包真实存在的入口：旧版 mind-map.html / badge-hex.html 已下线，写死会让 tar 直接失败。
const allEntries = ['index.html', 'admin.html', 'mind-map.html', 'badge-hex.html', 'vocabulary.html', 'assets'];
const tarFiles = allEntries.filter((f) => fs.existsSync(path.join(distDir, f))).join(' ');
execSync(`tar -czf ../.deploy/front-dist.tgz ${tarFiles}`, { stdio: 'inherit', cwd: distDir });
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
      const cmds = [
        'set -e',
        `cd ${cfg.remotePath}`,
        'rm -rf dist && mkdir -p dist',
        'tar xzf /tmp/cstudy-frontdist.tgz -C dist',
        'rm -f /tmp/cstudy-frontdist.tgz',
        `pm2 restart ${cfg.pm2Name} --update-env && pm2 save >> /dev/null`,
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