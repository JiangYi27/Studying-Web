#!/usr/bin/env node
/**
 * 递归推送一个本地目录到线上（打包上传，比逐个 sftp 稳）
 *
 * ⛔ 为什么不逐个 fastPut：2026-12-01 传 82 个 mp3 时，在同一个 SSH 连接上
 *    先 exec(mkdir) 再 sftp 批量 fastPut，上传**一个字节都没动**、8 分钟不返回；
 *    而同一批文件打包成 2.1MB 的 tgz 后单文件 fastPut 秒过。
 *    结论：多文件走 tar，单文件走 sftp。
 *
 * 用法：
 *   node .deploy/push-dir.js public/audio/wordflash
 *   node .deploy/push-dir.js public/audio/wordflash --dry
 *
 * 只覆盖同名文件，不删远端多出来的东西。
 */
const { Client } = require('ssh2');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const cfg = require('./deploy-config.json');

const ROOT = cfg.localProj || path.join(__dirname, '..');
const argv = process.argv.slice(2);
const DRY = argv.includes('--dry');
const REL = argv.filter((a) => !a.startsWith('--'))[0];

if (!REL) {
  console.error('用法：node .deploy/push-dir.js <本地相对目录> [--dry]');
  process.exit(2);
}

const localDir = path.join(ROOT, REL);
if (!fs.existsSync(localDir) || !fs.statSync(localDir).isDirectory()) {
  console.error('不是目录：', localDir);
  process.exit(2);
}

const relPosix = REL.split(path.sep).join('/');
const baseName = path.posix.basename(relPosix);
const parentRel = path.posix.dirname(relPosix);
const remoteParent = path.posix.join(cfg.remotePath, parentRel);
const remoteTarget = path.posix.join(remoteParent, baseName);

function walk(dir, base) {
  const out = [];
  for (const name of fs.readdirSync(dir)) {
    const abs = path.join(dir, name);
    const rel = base ? `${base}/${name}` : name;
    const st = fs.statSync(abs);
    if (st.isDirectory()) out.push(...walk(abs, rel));
    else out.push({ abs, rel, size: st.size });
  }
  return out;
}

const files = walk(localDir, '');
const total = files.reduce((a, f) => a + f.size, 0);
console.log(`本地 ${files.length} 个文件，共 ${(total / 1024 / 1024).toFixed(2)} MB → ${remoteTarget}`);

function sshExec(conn, cmd) {
  return new Promise((resolve) => {
    conn.exec(cmd, (err, stream) => {
      if (err) return resolve({ code: -1, out: err.message });
      let out = '';
      stream.on('data', (d) => { out += d.toString(); });
      stream.stderr.on('data', (d) => { out += d.toString(); });
      stream.on('close', (code) => resolve({ code, out }));
    });
  });
}

const conn = new Client();
conn.on('error', (e) => { console.error('SSH 失败:', e.message); process.exit(1); })
  .connect({ host: cfg.host, port: 22, username: cfg.user, password: cfg.password, readyTimeout: 20000 });

conn.on('ready', async () => {
  const r0 = await sshExec(conn, `cd "${remoteTarget}" 2>/dev/null && find . -type f -printf '%s %p\\n' || echo "__NODIR__"`);
  const remote = new Map();
  if (!r0.out.includes('__NODIR__')) {
    for (const line of r0.out.trim().split('\n')) {
      const m = line.match(/^(\d+) \.\/(.+)$/);
      if (m) remote.set(m[2], Number(m[1]));
    }
  }
  const same = files.filter((f) => remote.get(f.rel) === f.size).length;
  console.log(`远端已有 ${same} 个同大小文件`);
  if (same === files.length) { console.log('无需上传'); conn.end(); return; }
  if (DRY) { console.log('[dry] 会打包上传整个目录并覆盖解压'); conn.end(); return; }

  // 打包：-C <父目录> <目录名>，解压后就是 <远端父目录>/<目录名>
  const tgz = path.join(os.tmpdir(), `${baseName}-${Date.now()}.tgz`);
  // ⚠️ 必须用 Windows 自带的 bsdtar：PATH 里 PortableGit 的 GNU tar 会把 tgz 的
  //    "C:\Users\..." 当成远端主机名，报 "Cannot connect to C: resolve failed"（status 2）。
  //    本脚本 2026-12-23 之前一直用裸 `tar`，在这台机器上直接跑不通；
  //    与 deploy.js / push-front-dist.js / deploy-frontend.js 统一成系统 bsdtar。
  const WIN_TAR = 'C:\\Windows\\System32\\tar.exe';
  const TAR = fs.existsSync(WIN_TAR) ? WIN_TAR : 'tar';
  const t = spawnSync(TAR, ['-czf', tgz, '-C', path.dirname(localDir), baseName], { stdio: 'inherit' });
  if (t.status !== 0) { console.error('打包失败'); conn.end(); process.exit(1); }
  const size = fs.statSync(tgz).size;
  console.log(`已打包 ${(size / 1024 / 1024).toFixed(2)} MB`);

  const remoteTgz = `/tmp/${baseName}-push.tgz`;
  conn.sftp((err, sftp) => {
    if (err) { console.error('sftp err', err.message); process.exit(1); }
    sftp.fastPut(tgz, remoteTgz, async (e) => {
      if (e) { console.error('上传失败:', e.message); process.exit(1); }
      sftp.end();
      console.log('上传完成，远端解压 …');
      const r1 = await sshExec(conn, `mkdir -p "${remoteParent}" && cd "${remoteParent}" && tar -xzf "${remoteTgz}" && rm -f "${remoteTgz}" && find "${baseName}" -type f | wc -l`);
      console.log('远端文件数:', r1.out.trim().split('\n').pop());
      fs.unlinkSync(tgz);
      conn.end();
    });
  });
});
