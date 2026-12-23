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
// ⚠️ 'scripts' 是阶段 3 改名前的目录（scripts/ → tools/），现在已不存在，existsSync 会跳过它。
//    这是**故意保留**的：tools/ 里是本地工具（check-vue-expose.cjs、一次性脚本归档），
//    server.js / routes / utils 都不 require 它，不该推上生产。别顺手改成 'tools'。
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
const tgzName = FULL ? 'dist-full.tgz' : 'dist-incr.tgz';
const tgzPath = path.join(localProj, '.deploy', tgzName);
if (!fs.existsSync(distDir)) { console.error('缺少 dist/，请先 npm run build'); process.exit(1); }

/* ⚠️ 线上 express 只从 dist/ 读三处：index.html、admin.html、assets/
   （server.js:329 的 app.get(['/admin','/admin.html','/admin/*']) 与
   app.use('/assets', express.static(dist/assets))，外加 app.get('*') 兜底里的
   sendFile(dist/index.html)）。媒体 / 词库 / 题库 / 静态页（tasks.html、
   mindmap.html、collocations.html）服务的是 **public/**（server.js 的 express.static），
   不在 dist/ —— 所以远端替换 dist/ 不会误伤它们。

   2026-12-23：vite 已设 build.copyPublicDir=false，dist 里不再有 public 的副本，
   所以 tasks/mindmap/collocations 这几个 html 现在只存在于 public/。

   ⚠️ vocabulary.html 留在「可选」档：它是 rollup 的构建入口、确实会产出到 dist，
   但 **server.js 从来没有读过它** —— 根级 .html 会被 app.get('*') 里的
   `res.redirect(req.path.replace(/\.html$/, ''))` 重定向到 /vocabulary，
   再由 SPA 路由（router.js 的 path: 'vocabulary'）在 AppShell 内渲染。
   也就是说 dist/vocabulary.html 是一份**线上不可达**的产物。
   它不影响任何功能，所以不设成必需（设成必需只会让缺它时部署无故失败）。 */
const REQUIRED_ENTRIES = ['index.html', 'admin.html', 'assets'];   // 缺任一 = 线上白屏 / 后台 404
const OPTIONAL_ENTRIES = ['vocabulary.html'];
const missingReq = REQUIRED_ENTRIES.filter((f) => !fs.existsSync(path.join(distDir, f)));
if (missingReq.length) { console.error('dist 缺少必需入口:', missingReq.join(', ')); process.exit(1); }

// ⚠️ 必须用 Windows 自带的 bsdtar：PATH 里 PortableGit 的 GNU tar 会把 "D:" 当远端主机名，
//    报 "Cannot connect to D: resolve failed"。且必须 cwd + 相对路径 ——
//    localProj 是 "D:/Studying Web"（带空格），绝对路径塞进 execSync 会被 cmd 吃掉引号。
const WIN_TAR = 'C:\\Windows\\System32\\tar.exe';
const TAR = fs.existsSync(WIN_TAR) ? `"${WIN_TAR}"` : 'tar';

if (FULL) {
  execSync(`${TAR} -czf ../.deploy/${tgzName} .`, { stdio: 'inherit', cwd: distDir });
} else {
  const present = OPTIONAL_ENTRIES.filter((f) => fs.existsSync(path.join(distDir, f)));
  const list = REQUIRED_ENTRIES.concat(present).join(' ');
  console.log(`增量入口: ${list}`);
  execSync(`${TAR} -czf ../.deploy/${tgzName} ${list}`, { stdio: 'inherit', cwd: distDir });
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
      // 旧 dist 移开而不是删掉：出问题一条命令就能回滚（rm -rf dist && mv dist.bak dist）。
      // 与 deploy-frontend.js 保持一致 —— 增量包只带入口 + assets，回滚能力是唯一的兜底。
      // ⚠️ 数组里绝不能放 // 注释：join(' && ') 之后它会变成一条 shell 命令直接执行，
      //    set -e 下立刻掐断整条链。注释一律写在数组外面。
      // 必须先判 dist 是否存在：首次部署（远端还没有 dist）时 mv dist dist.bak 会失败。
      const cmds = [
        'set -e',
        `cd ${remotePath}`,
        'rm -rf dist.bak',
        'if [ -d dist ]; then mv dist dist.bak; fi',
        'mkdir -p dist',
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
