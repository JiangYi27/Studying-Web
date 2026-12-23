#!/usr/bin/env node
/**
 * 部署前的安全闸：对比**线上**与**本地**的后端/配置文件。
 *
 * 为什么必须有这一步（这个项目的老规矩）：
 *   线上后端曾经比本地新 —— `deploy.js` / `npm run deploy` 会把 routes/ models/ utils/
 *   server.js **全量覆盖**到线上，历史上推过一次就出过事故。所以改后端时不能盲推，
 *   必须先确认「我要推的文件里没有本地落后的部分」。
 *
 * 判读方法：
 *   - 差异**只有我这次改的**那几行  → 可以推。
 *   - 差异里有**我没碰过**的行      → ⛔ 不能推，要先手工合并。
 *
 * 用法：node .deploy/diff-remote.js models/contentModel.js routes/apiRouter.js …
 */
const { Client } = require('ssh2');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const cfg = require('./deploy-config.json');
const ROOT = cfg.localProj || path.join(__dirname, '..');
const TARGETS = process.argv.slice(2);

if (!TARGETS.length) {
  console.error('用法：node .deploy/diff-remote.js <相对路径…>');
  process.exit(2);
}

const conn = new Client();
let sftpRef = null;

function pull(remote, local) {
  return new Promise((res) => sftpRef.fastGet(remote, local, (e) => res(!e)));
}
function runRemoteScript(code, tmpName) {
  return new Promise((resolve) => {
    const localTmp = path.join(os.tmpdir(), tmpName);
    fs.writeFileSync(localTmp, code, 'utf8');
    const remoteTmp = cfg.remotePath + '/' + tmpName;
    sftpRef.fastPut(localTmp, remoteTmp, () => {
      conn.exec(`cd ${cfg.remotePath} && node ${tmpName}; rm -f ${tmpName}`, (e, st) => {
        if (e) { console.error('exec err', e.message); return resolve(1); }
        st.on('data', (d) => process.stdout.write(d.toString()));
        st.stderr.on('data', (d) => process.stdout.write(d.toString()));
        st.on('close', (c) => resolve(c || 0));
      });
    });
  });
}

/**
 * 行级多重集差集：只靠 fs 读文本，**不调外部 diff**。
 * 原因有两个，都会让"调 diff"这条路静默失败：
 *   ① Node 的 execSync 在 Windows 上默认走 cmd.exe，这个环境里会报
 *      `spawnSync cmd.exe EBUSY`（Git Bash 环境变量继承过来的常见坑）；
 *   ② Git Bash 的 diff 不认 "C:/Users/..." 这类 Windows 绝对路径，
 *      会当成相对路径 → 报「文件不存在」或干脆无输出。
 * 多重集差集能正确处理重复行（用计数而不是 Set），结论也够用：
 *   onlyRemote = 线上有、本地没有的行 → **这些是本地落后的部分，不能盲推**
 *   onlyLocal  = 本地新加的行       → 一般就是这次的改动
 */
function lineDiff(remoteText, localText) {
  const rl = remoteText.split(/\r?\n/);
  const ll = localText.split(/\r?\n/);
  const localCount = new Map();
  for (const l of ll) localCount.set(l, (localCount.get(l) || 0) + 1);
  const onlyRemote = [];
  for (const l of rl) {
    const c = localCount.get(l) || 0;
    if (c > 0) localCount.set(l, c - 1);
    else onlyRemote.push(l);
  }
  const remoteCount = new Map();
  for (const l of rl) remoteCount.set(l, (remoteCount.get(l) || 0) + 1);
  const onlyLocal = [];
  for (const l of ll) {
    const c = remoteCount.get(l) || 0;
    if (c > 0) remoteCount.set(l, c - 1);
    else onlyLocal.push(l);
  }
  return { onlyRemote, onlyLocal };
}

const show = (arr, limit = 40) => {
  if (!arr.length) return '    （无）\n';
  const head = arr.slice(0, limit).map((l) => '    ' + l).join('\n');
  return head + (arr.length > limit ? `\n    …还有 ${arr.length - limit} 行` : '') + '\n';
};

conn.on('error', (e) => { console.error('SSH 失败:', e.message); process.exit(1); });
conn.on('ready', () => {
  conn.sftp(async (err, sftp) => {
    if (err) { console.error('sftp err', err.message); process.exit(1); }
    sftpRef = sftp;
    // ⚠️ 必须落在项目内并用**相对路径**调 diff：
    //    Git Bash 不认 "C:/Users/..." 这种 Windows 绝对路径（会当相对路径 → 找不到文件，
    //    表现为「diff 无输出」但 md5 明明不同），也不认 os.tmpdir() 的 /c/... 挂载路径。
    const tmp = path.join(ROOT, '.workbuddy', 'tmp', 'remote-compare');
    fs.mkdirSync(tmp, { recursive: true });

    // 先在线上算 md5，缺失的文件单独标记
    const code = `
const fs = require('fs');
const crypto = require('crypto');
const files = ${JSON.stringify(TARGETS)};
for (const f of files) {
  try {
    const b = fs.readFileSync(f);
    console.log('FILE ' + f + ' ' + crypto.createHash('md5').update(b).digest('hex') + ' ' + b.length);
  } catch (e) {
    console.log('MISSING ' + f);
  }
}
process.exit(0);
`;
    const out = await new Promise((res) => {
      const chunks = [];
      const localTmp = path.join(os.tmpdir(), '.tmp-md5.js');
      fs.writeFileSync(localTmp, code, 'utf8');
      sftpRef.fastPut(localTmp, cfg.remotePath + '/.tmp-md5.js', () => {
        conn.exec(`cd ${cfg.remotePath} && node .tmp-md5.js; rm -f .tmp-md5.js`, (e, st) => {
          if (e) return res('');
          st.on('data', (d) => chunks.push(d.toString()));
          st.on('close', () => res(chunks.join('')));
        });
      });
    });

    console.log('=== 线上 md5 / 本地 md5 ===');
    const remoteHash = {};
    for (const line of out.split('\n')) {
      const m = line.match(/^(FILE|MISSING)\s+(\S+)(?:\s+(\S+)\s+(\S+))?$/);
      if (!m) continue;
      remoteHash[m[2]] = m[1] === 'MISSING' ? null : m[3];
    }

    let needPull = [];
    for (const f of TARGETS) {
      const localPath = path.join(ROOT, f);
      if (!fs.existsSync(localPath)) { console.log('  ' + f + '  → 本地不存在'); continue; }
      const lh = require('crypto').createHash('md5').update(fs.readFileSync(localPath)).digest('hex');
      const rh = remoteHash[f];
      if (rh === null) { console.log('  ' + f + '  → 线上【没有这个文件】（新文件，直接推）'); continue; }
      if (rh === lh) { console.log('  ' + f + '  → 一致'); continue; }
      console.log('  ' + f + '  → ⚠️ 有差异');
      needPull.push(f);
    }

    for (const f of needPull) {
      const name = f.replace(/[\\/]/g, '__');
      const dest = path.join(tmp, name);
      console.log('\n════════ ' + f + ' ════════');
      const pulled = await pull(cfg.remotePath + '/' + f, dest);
      if (!pulled) { console.log('  （拉取失败，跳过）'); continue; }
      const { onlyRemote, onlyLocal } = lineDiff(fs.readFileSync(dest, 'utf8'), fs.readFileSync(path.join(ROOT, f), 'utf8'));
      console.log(`  线上独有 ${onlyRemote.length} 行 / 本地独有 ${onlyLocal.length} 行`);
      console.log('  ── 线上有、本地没有（⛔ 若是线上更新的功能，推过去会覆盖丢失）──');
      process.stdout.write(show(onlyRemote));
      console.log('  ── 本地新增（一般就是这次的改动）──');
      process.stdout.write(show(onlyLocal));
    }
    if (!needPull.length) console.log('\n✅ 全部一致，没有需要合并的历史差异');
    else console.log('\n⚠️ 上面的 diff 请逐行看：**没被你改动过的行**说明线上更新，不能直接推。');
    sftp.end(); conn.end(); process.exit(0);
  });
});
conn.connect({ host: cfg.host, port: 22, username: cfg.user, password: cfg.password, readyTimeout: 20000 });
