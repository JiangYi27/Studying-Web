#!/usr/bin/env node
/**
 * 定向推送若干文件到线上并重启 —— 配合 `diff-remote.js` 使用，构成安全的定向发布流程。
 *
 * 为什么不用 deploy.js：它会把 routes/ models/ utils/ server.js **全量覆盖**到线上，
 * 而线上后端曾经比本地新 → 生产事故。所以改后端只能定向推。
 *
 * ⚠️ 推之前**必须**先跑：
 *     node .deploy/diff-remote.js <这些文件>
 *   确认「线上有、本地没有」的行里没有你**没改过**的内容（有就说明线上更新，要先手工合并）。
 *
 * 特性：
 *   · 覆盖前先把线上原文件备份到 .deploy-backup/push_<日期>/<原路径>（可一条命令回滚）
 *   · 传完自动 `node --check` 语法体检（JS 文件），语法错就**不重启**，避免线上起不来
 *   · 最后重启 pm2 并打印结果
 *
 * 用法：
 *   node .deploy/push-files.js --dry  models/contentModel.js config/sites.js
 *   node .deploy/push-files.js        models/contentModel.js config/sites.js
 *   node .deploy/push-files.js --no-restart knowledge/grammar/翻译起步/_meta.md
 *
 * ⚠️ 改**章节目录结构**（增删目录/改文件名）不要用本脚本 —— 它只覆盖不删，
 *    远端会残留旧节。那种改动走 `.deploy/push-chapters.js`。
 */
const { Client } = require('ssh2');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const cfg = require('./deploy-config.json');
const ROOT = cfg.localProj || path.join(__dirname, '..');
const argv = process.argv.slice(2);
const DRY = argv.includes('--dry');
const NO_RESTART = argv.includes('--no-restart');
const FILES = argv.filter((a) => !a.startsWith('--'));

if (!FILES.length) {
  console.error('用法：node .deploy/push-files.js [--dry] [--no-restart] <相对路径…>');
  process.exit(2);
}
const missing = FILES.filter((f) => !fs.existsSync(path.join(ROOT, f)));
if (missing.length) { console.error('本地没有这些文件：' + missing.join('、')); process.exit(2); }
const STAMP = new Date().toISOString().slice(0, 10).replace(/-/g, '');

console.log('待推 ' + FILES.length + ' 个文件：');
FILES.forEach((f) => console.log('   ' + f));

const conn = new Client();
let sftpRef = null;

function put(local, remote) {
  return new Promise((res) => sftpRef.fastPut(local, remote, (e) => {
    if (e) console.error('  [上传失败]', remote, e.message);
    res(!e);
  }));
}
function execShell(cmd) {
  return new Promise((res) => {
    conn.exec(cmd, (e, st) => {
      if (e) { console.error('exec err', e.message); return res(1); }
      st.on('data', (d) => process.stdout.write(d.toString()));
      st.stderr.on('data', (d) => process.stdout.write(d.toString()));
      st.on('close', (c) => res(c || 0));
    });
  });
}
function mkdirp(dir) {
  return new Promise((r) => sftpRef.mkdir(dir, () => r()));
}
function runRemoteScript(code, tmpName) {
  return new Promise((resolve) => {
    const localTmp = path.join(os.tmpdir(), tmpName);
    fs.writeFileSync(localTmp, code, 'utf8');
    const remoteTmp = cfg.remotePath + '/' + tmpName;
    // ⚠️ fastPut 第一个参数必须是**本地路径**（传 Buffer 会被当文件名）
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

conn.on('error', (e) => { console.error('SSH 失败:', e.message); process.exit(1); });
conn.on('ready', () => {
  conn.sftp(async (err, sftp) => {
    if (err) { console.error('sftp err', err.message); process.exit(1); }
    sftpRef = sftp;
    try {
      /* ---- 1. 备份线上原文件 ---- */
      console.log('\n① 备份线上原文件 …');
      // 目录用远端 shell 的 `mkdir -p "$(dirname 路径)"` 建 —— SFTP 的 mkdir 不带 -p，
      // 多级目录要逐级试，容易漏。
      for (const f of FILES) {
        await execShell(
          `cd ${cfg.remotePath} && if [ -f "${f}" ]; then `
          + `mkdir -p ".deploy-backup/push_${STAMP}/$(dirname "${f}")" && cp -p "${f}" ".deploy-backup/push_${STAMP}/${f}"; `
          + `fi; echo "   已备份 ${f}"`
        );
      }
      console.log('   备份目录：.deploy-backup/push_' + STAMP + '/');

      if (DRY) { console.log('\n（--dry 到此为止）'); sftp.end(); conn.end(); return; }

      /* ---- 2. 逐个上传 ---- */
      console.log('\n② 上传 …');
      let ok = 0;
      for (const f of FILES) {
        const dir = path.posix.dirname(f);
        // ⚠️ 必须用**远端 shell 的 `mkdir -p`**，不能靠 `mkdirp()`（SFTP 的 mkdir 不带 -p，建不了多级）。
        //    这行原来写的是 `mkdirp(path.posix.dirname(...))` —— dirname **多套了一层**，
        //    等于只去建"父目录"而没建目标目录本身 → **新增目录里的文件全部 "No such file"**。
        //    更坑的是报错发生在"部分文件已推成功"之后，容易留下"代码半推"的危险状态。
        //    （2026-10-10 给 utils/contentGuard/ 和 config/content-guard/ 首次部署时踩到。）
        if (dir !== '.') { await execShell(`mkdir -p "${cfg.remotePath}/${dir}"`); }
        if (await put(path.join(ROOT, f), `${cfg.remotePath}/${f}`)) { ok++; console.log('   ✓ ' + f); }
      }
      if (ok !== FILES.length) throw new Error('有文件没传上去');

      /* ---- 3. 语法体检（JS 才有） ---- */
      const jsFiles = FILES.filter((f) => f.endsWith('.js') || f.endsWith('.cjs'));
      if (jsFiles.length) {
        console.log('\n③ 线上语法体检 …');
        for (const f of jsFiles) {
          const r = await execShell(`cd ${cfg.remotePath} && node --check "${f}" && echo "   ✓ ${f} 语法正常"`);
          if (r !== 0) throw new Error(`${f} 线上语法检查失败 —— **没有重启**，线上仍在跑旧代码`);
        }
      }

      /* ---- 4. 重启 ---- */
      if (NO_RESTART) {
        console.log('\n④ --no-restart：跳过重启（内容类文件才选它）');
      } else {
        console.log('\n④ 重启 pm2 …');
        // ⚠️ 重启前不要 sftp.end()，收尾还要用它。
        await execShell(`pm2 restart ${cfg.pm2Name} --update-env && pm2 save | tail -1`);
        console.log('\n⑤ 线上自检：');
        const verify = `
(async () => {
  const cm = require('./models/contentModel');
  const reg = require('./config/features.js');
  const site = require('./config/sites.js').sites.find((s) => s.key === 'grammar');
  const all = await cm.buildStructure(site);
  const mods = [...new Set(all.map((c) => c.module))];
  console.log('   站点模块：' + mods.join(' / '));
  for (const m of mods) {
    const list = await cm.buildStructure(site, m);
    const n = list.reduce((a, c) => a + c.sections.length, 0);
    console.log('   ' + m + '：' + list.length + ' 章 / ' + n + ' 节 → ' + list.map((c) => c.title).join('、'));
  }
  const nav = reg.expandSiteFeatures(site.features, site.featureCustom)
    .filter((f) => f.group === '学习知识')
    .map((f) => f.label + '(' + f.page.replace(/\\.html$/, '') + ')');
  console.log('   侧边栏[学习知识]：' + nav.join('  '));
  process.exit(0);
})().catch((e) => { console.log('   ❌ ' + e.message); process.exit(1); });
`;
        await runRemoteScript(verify, '.tmp-selfcheck.js');
      }
      sftp.end();
      console.log('\n✅ 完成');
      conn.end();
      process.exit(0);
    } catch (e) {
      console.error('\n❌ ' + e.message);
      sftp.end(); conn.end(); process.exit(1);
    }
  });
});
conn.connect({ host: cfg.host, port: 22, username: cfg.user, password: cfg.password, readyTimeout: 20000 });
