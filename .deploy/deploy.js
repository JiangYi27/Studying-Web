#!/usr/bin/env node
/**
 * cstudy 生产部署脚本（自动读取 .deploy/deploy-config.json）
 *
 * 用法：
 *   node deploy.js              # 增量部署：后端源码 + 前端 index.html+assets，不重启
 *   node deploy.js --restart    # 增量部署 + 重启 pm2（后端有改动时用）
 *   node deploy.js --full       # 全量部署：后端源码 + 完整 dist（含媒体，体积大）
 *   node deploy.js --full --restart
 *
 * 凭据来源：.deploy/deploy-config.json（已被 .gitignore 忽略，不会提交到 GitHub）
 */
const { Client } = require('ssh2');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const args = process.argv.slice(2);
const FULL = args.includes('--full');
const RESTART = args.includes('--restart');

const configPath = path.join(__dirname, 'deploy-config.json');
if (!fs.existsSync(configPath)) {
  console.error('缺少 .deploy/deploy-config.json，请复制 deploy-config.example.json 并填写真实信息');
  process.exit(2);
}
const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const { host, user, password, remotePath, pm2Name, localProj } = cfg;
if (!host || !user || !password || !remotePath || !pm2Name || !localProj) {
  console.error('deploy-config.json 字段不完整，请检查 host/user/password/remotePath/pm2Name/localProj');
  process.exit(2);
}

/* ---------- 收集后端源码（与原 deploy.js 一致） ---------- */
const BACKEND_SUBDIRS = ['routes', 'middleware', 'models', 'db', 'utils', 'scripts'];
const BACKEND_FILES = ['server.js', 'package.json'];
const CONFIG_SOURCE = ['features.js', 'index.js', 'mailer.js', 'sites.js', 'store.js', 'users.js'];

function collectBackend() {
  const files = [];
  for (const d of BACKEND_SUBDIRS) {
    const abs = path.join(localProj, d);
    if (!fs.existsSync(abs)) continue;
    (function walk(p) {
      for (const ent of fs.readdirSync(p, { withFileTypes: true })) {
        if (ent.name === '.env' || ent.name === 'node_modules') continue;
        const full = path.join(p, ent.name);
        if (ent.isDirectory()) walk(full);
        else if (ent.name.endsWith('.js')) files.push(path.relative(localProj, full).split(path.sep).join('/'));
      }
    })(abs);
  }
  for (const f of BACKEND_FILES) { const abs = path.join(localProj, f); if (fs.existsSync(abs)) files.push(f); }
  for (const c of CONFIG_SOURCE) { const abs = path.join(localProj, 'config', c); if (fs.existsSync(abs)) files.push('config/' + c); }
  return [...new Set(files)];
}

/* ---------- 打包前端 ---------- */
// 构建产物目录（vite outDir）：已从 public/dist 移到项目根 dist/，
// 避免 publicDir 与 outDir 嵌套导致的整份复制与清空风险。
const distDir = path.join(localProj, 'dist');
const tgzPath = path.join(localProj, '.deploy', FULL ? 'dist-full.tgz' : 'dist-incr.tgz');
if (!fs.existsSync(distDir)) { console.error('缺少 dist/，请先 npm run build'); process.exit(1); }

if (FULL) {
  execSync(`tar -czf "${tgzPath}" -C "${distDir}" .`, { stdio: 'ignore' });
} else {
  // 增量：index.html + 各 MPA 入口（admin/mind-map/badge-hex/vocabulary，避免 rm -rf 后入口丢失）+ assets/
  execSync(`tar -czf "${tgzPath}" -C "${distDir}" index.html admin.html mind-map.html badge-hex.html vocabulary.html assets`, { stdio: 'ignore' });
}
console.log(`前端包: ${FULL ? '全量' : '增量'} ${(fs.statSync(tgzPath).size / 1024 / 1024).toFixed(2)} MB`);

/* ---------- SSH 连接 ---------- */
const conn = new Client();
conn.on('error', (e) => { console.error('SSH 失败:', e.message); process.exit(1); })
  .connect({ host, port: 22, username: user, password, readyTimeout: 20000 });

conn.on('ready', () => {
  conn.sftp((err, sftp) => {
    if (err) { console.error('sftp err', err.message); process.exit(1); }

    (async () => {
      // ① 上传后端源码
      const files = collectBackend();
      console.log(`后端文件: ${files.length} 个`);
      const dirs = [...new Set(files.map((f) => path.posix.dirname(path.posix.join(remotePath, f))).filter((d) => d !== remotePath && d !== '.'))];
      for (const d of dirs) { await new Promise((r) => sftp.mkdir(d, () => r())); }
      let ok = 0;
      for (const rel of files) {
        const local = path.join(localProj, rel);
        const remote = path.posix.join(remotePath, rel);
        await new Promise((res) => sftp.fastPut(local, remote, (e) => { if (e) console.error('  [失败]', rel, e.message); else { ok++; } res(); }));
      }
      console.log(`后端上传完成: ${ok}/${files.length}`);

      // ② 上传前端包
      console.log('上传前端包...');
      await new Promise((res, rej) => sftp.fastPut(tgzPath, '/tmp/cstudy-dist.tgz', (e) => e ? rej(e) : res()));
      sftp.end();

      // ③ 远端解压 + 可选重启
      const cmds = [
        'set -e',
        `cd ${remotePath}`,
        'rm -rf dist && mkdir -p dist',
        'tar xzf /tmp/cstudy-dist.tgz -C dist',
        'rm -f /tmp/cstudy-dist.tgz',
        RESTART ? `pm2 restart ${pm2Name} --update-env && pm2 save` : 'echo skip restart',
        'echo DEPLOY_DONE',
      ].join(' && ');

      conn.exec(cmds, (e2, stream) => {
        if (e2) { console.error('执行失败', e2.message); process.exit(1); }
        stream.on('data', (d) => process.stdout.write(d.toString()));
        stream.stderr.on('data', (d) => process.stdout.write(d.toString()));
        stream.on('close', (code) => { conn.end(); process.exit(code || 0); });
      });
    })().catch((e) => { console.error('部署异常:', e.message); process.exit(1); });
  });
});
