#!/usr/bin/env node
/**
 * 推送「拓展知识」内容分类到线上（2026-10-06 起用这个）
 *
 * 背景：站点走 dist/，但知识内容是**后端运行时读盘**的 ——
 *   `deploy.js` 的后端清单里没有 `knowledge/`，`config/extension-categories.json`
 *   也不在任何自动清单里。改内容/分类必须单独推，否则线上纹丝不动。
 *
 * 做什么（全走 SFTP，避免中文文件名的 shell 引号/编码坑）：
 *   1. 逐个把 SYNC_DIRS 里的本地 .md 上传到线上同名目录
 *   2. `--mirror` 时，把线上**本地已经没有**的 .md 先复制到
 *      `knowledge/_旧版_<目录>_<日期>/` 再删掉（先备份再删，可随时搬回）
 *   3. 上传 config/extension-categories.json（分类 Tab 的配置源）
 *   4. 重启 pm2：extensionModel 的列表缓存 TTL 是 5 分钟，重启可立即生效
 *
 * ⚠️ 默认**不删**远端文件（纯覆盖式）。要删改过的文件名，显式加 `--mirror`。
 *    这是刻意的：内容目录下多一个文件只是多一张卡片，少一个文件才可能是事故。
 *
 * ⚠️ 历史：`.deploy/push-must-know.js` 是首轮的一次性迁移脚本（写死了 14 篇 +
 *    9 篇归档），**别再拿来跑**。日常同步一律用本脚本。
 *
 * 用法：node .deploy/push-knowledge.js [--mirror] [--no-restart]
 */
const { Client } = require('ssh2');
const fs = require('node:fs');
const path = require('node:path');

const cfg = require('./deploy-config.json');
const ROOT = cfg.localProj || path.join(__dirname, '..');
const REMOTE = cfg.remotePath;
const MIRROR = process.argv.includes('--mirror');
const NO_RESTART = process.argv.includes('--no-restart');

const catCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'extension-categories.json'), 'utf8'));
// 只同步"知识内容"分类；不碰 speaking（改的时候再显式加进来，避免误删）
// 2026-11-26 加 writing（作文：信件/议论文/中间段），这三篇是后端读盘的内容，必须推。
// 2026-11-27 加 question-types（题型技巧）：线上只有 01/02，已 md5 比对一致，加 03 英译中。
const SYNC_DIRS = ['must-know', 'know-only', 'translation', 'writing', 'question-types'];
const known = (catCfg.grammar || []).map((c) => c.dir);
for (const d of SYNC_DIRS) {
  if (!known.includes(d)) { console.error(`分类配置里没有 ${d}，先改 config/extension-categories.json`); process.exit(2); }
}
const STAMP = new Date().toISOString().slice(0, 10); // 归档目录用的日期

const conn = new Client();
function put(sftp, local, remote) {
  return new Promise((res) => sftp.fastPut(local, remote, (e) => {
    if (e) console.error('  [上传失败]', path.basename(remote), e.message);
    res(!e);
  }));
}
function listRemote(sftp, dir) {
  return new Promise((res) => sftp.readdir(dir, (e, list) => res(e ? [] : list.map((x) => x.filename))));
}
function exec(cmd) {
  return new Promise((res) => {
    conn.exec(cmd, (e, st) => {
      if (e) { console.error('exec err', e.message); return res(1); }
      st.on('data', (d) => process.stdout.write(d.toString()));
      st.stderr.on('data', (d) => process.stdout.write(d.toString()));
      st.on('close', (code) => res(code || 0));
    });
  });
}

conn.on('error', (e) => { console.error('SSH 失败:', e.message); process.exit(1); });
conn.on('ready', () => {
  conn.sftp(async (err, sftp) => {
    if (err) { console.error('sftp err', err.message); process.exit(1); }
    try {
      for (const dir of SYNC_DIRS) {
        const localDir = path.join(ROOT, 'knowledge', 'extension', dir);
        if (!fs.existsSync(localDir)) { console.log(`[跳过] 本地没有 ${dir}`); continue; }
        const files = fs.readdirSync(localDir).filter((f) => f.endsWith('.md'));
        const remoteDir = `${REMOTE}/knowledge/extension/${dir}`;
        console.log(`① 上传 ${dir}/（${files.length} 篇）`);
        await new Promise((r) => sftp.mkdir(remoteDir, () => r()));
        let ok = 0;
        for (const f of files) {
          if (await put(sftp, path.join(localDir, f), `${remoteDir}/${f}`)) ok++;
        }
        console.log(`   成功 ${ok}/${files.length}`);
        if (ok !== files.length) throw new Error(`${dir} 未全部上传，中止`);

        if (!MIRROR) continue;
        const remoteFiles = (await listRemote(sftp, remoteDir)).filter((f) => f.endsWith('.md'));
        const orphans = remoteFiles.filter((f) => !files.includes(f));
        if (!orphans.length) { console.log('   --mirror：远端无多余文件'); continue; }
        const bakDir = `${REMOTE}/knowledge/_旧版_${dir}_${STAMP}`;
        console.log(`   --mirror：发现 ${orphans.length} 个远端多余文件，先备份到 _旧版_${dir}_${STAMP}/`);
        await new Promise((r) => sftp.mkdir(bakDir, () => r()));
        let moved = 0;
        for (const f of orphans) {
          // 同目录内 rename 是原子的；失败就跳过（宁可不删，也不丢文件）
          const okMove = await new Promise((res) => sftp.rename(`${remoteDir}/${f}`, `${bakDir}/${f}`, (e) => res(!e)));
          if (okMove) { moved++; console.log('     ↳ ' + f); } else console.error('     [移动失败]', f);
        }
        if (moved !== orphans.length) throw new Error(`${dir} 归档未完整，请手动检查 ${bakDir}`);
      }

      console.log('② 上传分类配置 config/extension-categories.json');
      if (!(await put(sftp, path.join(ROOT, 'config', 'extension-categories.json'), `${REMOTE}/config/extension-categories.json`))) {
        throw new Error('分类配置上传失败');
      }

      sftp.end();
      if (NO_RESTART) {
        console.log('③ 跳过重启（列表缓存 5 分钟后自动失效）');
      } else {
        console.log('③ 重启 pm2 让列表缓存立即失效 …');
        await exec(`pm2 restart ${cfg.pm2Name} --update-env && pm2 save && pm2 list --no-color | grep ${cfg.pm2Name}`);
      }

      console.log('\n④ 线上结果：');
      const code = await exec(
        `for d in ${SYNC_DIRS.join(' ')}; do echo "[$d] $(ls -1 ${REMOTE}/knowledge/extension/$d 2>/dev/null | wc -l) 篇"; done; `
        + `echo "[分类]"; grep -E '"label"' ${REMOTE}/config/extension-categories.json; echo DONE`
      );
      console.log(code === 0 ? '\n✅ 内容推送完成' : '\n❌ 收尾检查返回非 0');
      conn.end();
      process.exit(code === 0 ? 0 : 1);
    } catch (e) {
      console.error('\n❌ ' + e.message);
      sftp.end(); conn.end(); process.exit(1);
    }
  });
});
conn.connect({ host: cfg.host, port: 22, username: cfg.user, password: cfg.password, readyTimeout: 20000 });
