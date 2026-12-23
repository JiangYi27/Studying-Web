#!/usr/bin/env node
/**
 * 「四六级翻译」从平行站点并入本站点课程学习（2026-10-06）
 *
 * 背景：曾用 .deploy/push-course.js 新建过 `translate` 平行站点。小江同学判定
 * "换站点太麻烦"（每个账号登录会多一步选课程）→ 撤销该站点，
 * 把 3 章 10 节直接并进 `grammar` 站点的课程学习（knowledge/grammar/翻译*）。
 *
 * 本脚本做四件事（按顺序）：
 *   ① 备份线上 sites.js + 账号 allowed_sites 快照
 *   ② 上传 3 个翻译章节目录到 knowledge/grammar/
 *   ③ **清权限**：把 'translate' 从所有账号的 allowed_sites 里摘掉
 *   ④ 上传单站点版 sites.js，校验、归档远端 knowledge/translate、重启、验证
 *
 * ⚠️ ③ 必须在 ④ 之前：否则会出现"账号 allowed_sites 指向一个已不存在的站点"。
 *
 * 用法：
 *   node .deploy/merge-course.js --dry    # 只看要做什么
 *   node .deploy/merge-course.js          # 真跑
 */
const { Client } = require('ssh2');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const cfg = require('./deploy-config.json');
const ROOT = cfg.localProj || path.join(__dirname, '..');
const DRY = process.argv.includes('--dry');
const STAMP = new Date().toISOString().slice(0, 10).replace(/-/g, '');
const OLD_SITE_KEY = 'translate';          // 要撤销的站点
const TARGET_SITE = 'grammar';             // 并入的目标站点
// ⛔ 已作废（2026-10-07）：翻译课重排成 5 章 16 节后，这三个章名已不存在。
//    本脚本是 2026-10-06「并入本站点」的一次性动作（还会摘 allowed_sites），**不要再跑**。
//    现在推课程章节用 .deploy/push-chapters.js。
const CHAPTERS = ['翻译入门', '翻译写对', '翻译实战'];  // 【历史值，已失效】

/* ---------- 收集待传文件 ---------- */
function collect(dir, base = '') {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? base + '/' + e.name : e.name;
    if (e.isDirectory()) out.push(...collect(path.join(dir, e.name), rel));
    else if (e.name.endsWith('.md')) out.push(rel);
  }
  return out;
}
const FILES = [];
for (const ch of CHAPTERS) {
  const d = path.join(ROOT, 'knowledge', TARGET_SITE, ch);
  if (!fs.existsSync(d)) { console.error('本地缺章节目录：' + d); process.exit(2); }
  for (const f of collect(d)) FILES.push(ch + '/' + f);
}
console.log(`本地待传：${FILES.length} 个文件（${CHAPTERS.join(' / ')}）`);
FILES.forEach((f) => console.log('   knowledge/' + TARGET_SITE + '/' + f));

/* ---------- 工具 ---------- */
const conn = new Client();
let sftpRef = null;

function runRemoteScript(code, tmpName) {
  return new Promise((resolve) => {
    const localTmp = path.join(os.tmpdir(), tmpName);
    fs.writeFileSync(localTmp, code, 'utf8');
    const remoteTmp = cfg.remotePath + '/' + tmpName;
    sftpRef.fastPut(localTmp, remoteTmp, () => {
      try { fs.unlinkSync(localTmp); } catch (_) { /* ignore */ }
      conn.exec(`cd ${cfg.remotePath} && node ${tmpName}; rm -f ${tmpName}`, (e, st) => {
        if (e) { console.error('exec err', e.message); return resolve(1); }
        st.on('data', (d) => process.stdout.write(d.toString()));
        st.stderr.on('data', (d) => process.stdout.write(d.toString()));
        st.on('close', (c) => resolve(c || 0));
      });
    });
  });
}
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

conn.on('error', (e) => { console.error('SSH 失败:', e.message); process.exit(1); });
conn.on('ready', () => {
  conn.sftp(async (err, sftp) => {
    if (err) { console.error('sftp err', err.message); process.exit(1); }
    sftpRef = sftp;
    try {
      /* ---------- ① 备份 ---------- */
      console.log('\n① 备份线上 sites.js 与账号权限 …');
      await execShell(`mkdir -p ${cfg.remotePath}/.deploy-backup`);
      console.log(await (async () => {
        await execShell(
          `cp -n ${cfg.remotePath}/config/sites.js ${cfg.remotePath}/.deploy-backup/sites.js_beforeMerge_${STAMP}`
        );
        const r = await execShell(`ls -1 ${cfg.remotePath}/.deploy-backup/`);
        return r === 0 ? '   备份目录已就绪' : '   ⚠️ 备份目录检查返回非 0';
      })());

      const snapshotCode = `
const db = require('./db/database');
const fs = require('fs');
(async () => {
  const rows = await db.listAccounts();
  const out = (Array.isArray(rows) ? rows : []).map((r) => ({ u: r.username, s: String(r.allowed_sites) }));
  fs.mkdirSync('./.deploy-backup', { recursive: true });
  fs.writeFileSync('./.deploy-backup/allowed_sites_beforeMerge_${STAMP}.json', JSON.stringify(out, null, 2));
  const withOld = out.filter((x) => x.s.includes('${OLD_SITE_KEY}'));
  console.log('   权限快照已存（' + out.length + ' 条）；其中含 ${OLD_SITE_KEY} 的 ' + withOld.length + ' 条：'
    + withOld.map((x) => x.u).join(', '));
  process.exit(0);
})().catch((e) => { console.log('   DB ERR ' + e.message); process.exit(1); });
`;
      if (await runRemoteScript(snapshotCode, '.tmp-snapshot.js') !== 0) {
        throw new Error('权限快照失败，中止（不动任何东西）');
      }

      if (DRY) { console.log('\n（--dry 到此为止，没有改动线上）'); sftp.end(); conn.end(); return; }

      /* ---------- ② 上传 3 个翻译章节 ---------- */
      console.log('\n② 上传翻译章节到 knowledge/' + TARGET_SITE + ' …');
      const remoteRoot = `${cfg.remotePath}/knowledge/${TARGET_SITE}`;
      const dirs = [...new Set(FILES.map((f) => path.posix.dirname(f)).filter((d) => d !== '.'))];
      for (const d of dirs) await mkdirp(`${remoteRoot}/${d}`);
      let ok = 0;
      for (const f of FILES) {
        if (await put(path.join(ROOT, 'knowledge', TARGET_SITE, f.split('/').join(path.sep)), `${remoteRoot}/${f}`)) ok++;
      }
      console.log(`   成功 ${ok}/${FILES.length}`);
      if (ok !== FILES.length) throw new Error('章节内容未全部上传，中止');

      /* ---------- ③ 清权限（必须在改 sites.js 之前） ---------- */
      console.log(`\n③ 从账号 allowed_sites 里摘掉 '${OLD_SITE_KEY}'（只减不加）…`);
      const revokeCode = `
const db = require('./db/database');
(async () => {
  const rows = await db.listAccounts();
  const all = Array.isArray(rows) ? rows : [];
  let touched = 0;
  for (const r of all) {
    if (String(r.username).startsWith('mock_')) continue;
    let cur;
    try { cur = JSON.parse(r.allowed_sites || '[]'); } catch (e) { cur = []; }
    if (!Array.isArray(cur) || !cur.includes('${OLD_SITE_KEY}')) continue;
    const next = cur.filter((k) => k !== '${OLD_SITE_KEY}');
    await db.updateAccount(r.username, { allowedSites: next.length ? next : ['${TARGET_SITE}'] });
    console.log('   ' + r.username + ' → ' + JSON.stringify(next.length ? next : ['${TARGET_SITE}']));
    touched++;
  }
  console.log('   共处理 ' + touched + ' 个账号');
  process.exit(0);
})().catch((e) => { console.log('   DB ERR ' + e.message); process.exit(1); });
`;
      if (await runRemoteScript(revokeCode, '.tmp-revoke.js') !== 0) {
        throw new Error("撤销权限失败 —— 已停止，不会推 sites.js");
      }

      /* ---------- ④ 上传 sites.js ---------- */
      console.log('\n④ 上传 config/sites.js（单站点版）…');
      if (!(await put(path.join(ROOT, 'config', 'sites.js'), `${cfg.remotePath}/config/sites.js`))) {
        throw new Error('sites.js 上传失败');
      }

      /* ---------- ⑤ 远端校验 ---------- */
      console.log('\n⑤ 线上校验课程结构 …');
      const checkCode = `
const cm = require('./models/contentModel');
const sites = require('./config/sites.js').sites;
(async () => {
  console.log('   线上站点：' + sites.map((x) => x.key).join(' / '));
  if (sites.length !== 1 || sites[0].key !== '${TARGET_SITE}') {
    console.log('   ❌ 站点表不是预期的单站点'); process.exit(1);
  }
  const chs = await cm.buildStructure(sites[0]);
  let n = 0; chs.forEach((c) => { n += c.sections.length; });
  console.log('   章节 ' + chs.length + ' 章 / ' + n + ' 节');
  chs.forEach((c) => console.log('     ' + c.title + '（' + c.sections.length + '）'));
  const t = chs.find((c) => c.title.indexOf('翻译') === 0);
  if (!t) { console.log('   ❌ 没找到翻译章节'); process.exit(1); }
  const sec = await cm.getSectionContent(t.sections[0].id, sites[0]);
  console.log('   翻译首节：' + t.sections[0].id
    + '  <mark>=' + /<mark>/.test(sec.html)
    + '  交互题=' + (sec.html.match(/md-quiz/g) || []).length + ' 道');
  process.exit(0);
})().catch((e) => { console.log('   ERR ' + e.message); process.exit(1); });
`;
      if (await runRemoteScript(checkCode, '.tmp-check-course.js') !== 0) {
        throw new Error('线上课程校验未通过');
      }

      /* ---------- ⑥ 归档远端旧课程目录 ---------- */
      console.log(`\n⑥ 归档远端 knowledge/${OLD_SITE_KEY} …`);
      await execShell(
        `cd ${cfg.remotePath}/knowledge && `
        + `if [ -d ${OLD_SITE_KEY} ]; then `
        + `  mkdir -p _旧版_${OLD_SITE_KEY}_${STAMP} && `
        + `  mv ${OLD_SITE_KEY}/* _旧版_${OLD_SITE_KEY}_${STAMP}/ 2>/dev/null; `
        + `  rmdir ${OLD_SITE_KEY} 2>/dev/null; `
        + `  echo "   已归档到 knowledge/_旧版_${OLD_SITE_KEY}_${STAMP}/"; `
        + `else echo "   （远端已无 ${OLD_SITE_KEY} 目录）"; fi; `
        + `ls -1`
      );

      /* ---------- ⑦ 重启 ---------- */
      // ⚠️ 这里不能 sftp.end()：第 ⑧ 步还要用 sftp 传校验脚本。
      console.log('\n⑦ 重启 pm2 …');
      await execShell(`pm2 restart ${cfg.pm2Name} --update-env && pm2 save`);

      /* ---------- ⑧ 验证 ---------- */
      console.log('\n⑧ 线上最终状态：');
      const verify = `
const db = require('./db/database');
(async () => {
  const rows = await db.listAccounts();
  const all = (Array.isArray(rows) ? rows : []).filter((r) => !String(r.username).startsWith('mock_'));
  const bad = all.filter((r) => String(r.allowed_sites).includes('${OLD_SITE_KEY}'));
  console.log('   真实账号 ' + all.length + ' 个；仍含 ${OLD_SITE_KEY} 的：' + (bad.length ? bad.map((r) => r.username).join(', ') : '无 ✅'));
  const sample = all.slice(0, 3).map((r) => r.username + '→' + String(r.allowed_sites));
  console.log('   样例：' + sample.join('  '));
  process.exit(0);
})().catch((e) => { console.log('   DB ERR ' + e.message); process.exit(1); });
`;
      await runRemoteScript(verify, '.tmp-verify.js');
      sftp.end();
      console.log('\n✅ 合并完成');
      conn.end();
      process.exit(0);
    } catch (e) {
      console.error('\n❌ ' + e.message);
      sftp.end(); conn.end(); process.exit(1);
    }
  });
});
conn.connect({ host: cfg.host, port: 22, username: cfg.user, password: cfg.password, readyTimeout: 20000 });
