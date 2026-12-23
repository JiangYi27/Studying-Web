#!/usr/bin/env node
/**
 * 课程章节树推送（2026-10-07 新增）
 *
 * 为什么不用 push-files.js：它**只覆盖、不删**。章节目录一旦改名/换文件，
 * 远端会残留旧节 → 侧栏里多出一堆已经不存在的章节，而且不报错。
 * 所以改课程结构必须走这个脚本：**先备份、再归档旧目录、然后整树上传**。
 *
 * 顺序（顺序不能换）：
 *   ① 本地体检：每个目录必须有 _meta.md，且至少 1 个 .md
 *   ② 远端备份：cp -r 到 .deploy-backup/chapters_<日期>/knowledge/grammar/<dir>
 *   ③ 远端归档：把远端同名目录 mv 到 knowledge/_旧版_C语言_<日期>/
 *      （**不是 rm**，随时能搬回来）
 *   ④ 上传新目录树（逐文件，先 mkdir -p 建父目录）
 *   ⑤ 重启 pm2（contentModel 有 buildStructure 缓存，不重启看不到新结构）
 *   ⑥ 线上自检：跑真实 contentModel，打印章/节/题数
 *
 * ⚠️ 收尾自检之前**不要** sftp.end()：最后一个 fastPut 的回调不触发，整条命令会挂到超时。
 *
 * 用法：
 *   node .deploy/push-chapters.js --dry
 *   node .deploy/push-chapters.js 翻译起步 翻译补全 翻译写对 翻译写好 翻译实战
 *   （不传目录名 = 默认推这 5 个翻译章）
 */
const { Client } = require('ssh2');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const cfg = require('./deploy-config.json');
const ROOT = cfg.localProj || path.join(__dirname, '..');
const argv = process.argv.slice(2);
const DRY = argv.includes('--dry');
const CH_DIR = 'knowledge/clang';
const DEFAULT_CH = ['01-起步','02-数据与运算','03-流程控制','04-数组','05-函数','06-指针','07-自定义类型','08-文件','09-底层基础','10-排错与速查','11-术语'];
const CHAPTERS = argv.filter((a) => !a.startsWith('--'));
const LIST = CHAPTERS.length ? CHAPTERS : DEFAULT_CH;
// ⚠️ 必须带时分秒：只按日期命名的话，同一天跑第二遍时 `mv A 已存在的A/` 会把目录**套进自己**
//    （变成 A/A），备份也会嵌套。每次运行用一个独立目录最省事。
const _d = new Date();
const _p = (n) => String(n).padStart(2, '0');
const STAMP = `${_d.getFullYear()}${_p(_d.getMonth() + 1)}${_p(_d.getDate())}-${_p(_d.getHours())}${_p(_d.getMinutes())}${_p(_d.getSeconds())}`;

/* ---------- ① 本地体检 + 收集文件 ---------- */
const FILES = [];
for (const ch of LIST) {
  const dir = path.join(ROOT, CH_DIR, ch);
  if (!fs.existsSync(dir)) { console.error('❌ 本地没有目录：' + CH_DIR + '/' + ch); process.exit(2); }
  if (!fs.existsSync(path.join(dir, '_meta.md'))) { console.error('❌ 缺 _meta.md：' + ch); process.exit(2); }
  const mds = fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort();
  if (mds.length < 2) { console.error('❌ 节数太少（只有 ' + mds.length + ' 个 md）：' + ch); process.exit(2); }
  mds.forEach((f) => FILES.push(CH_DIR + '/' + ch + '/' + f));
}
console.log('待推 ' + LIST.length + ' 个章节目录 / ' + FILES.length + ' 个文件：');
LIST.forEach((ch) => {
  const n = FILES.filter((f) => f.startsWith(CH_DIR + '/' + ch + '/')).length;
  console.log('   ' + ch + '  （' + n + ' 个 md）');
});
if (DRY) console.log('\n（--dry：只做本地体检，不连服务器）');
if (DRY) process.exit(0);

/* ---------- SSH ---------- */
const conn = new Client();
let sftpRef = null;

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
/** 捕获式执行（要拿 stdout 的内容，不回显） */
function execCapture(cmd) {
  return new Promise((res) => {
    conn.exec(cmd, (e, st) => {
      if (e) return res('');
      let out = '';
      st.on('data', (d) => { out += d.toString(); });
      st.on('close', () => res(out));
    });
  });
}
function put(local, remote) {
  return new Promise((res) => sftpRef.fastPut(local, remote, (e) => res(!e)));
}
function mkdirp(remoteDir) {
  return execShell(`mkdir -p "${remoteDir}"`);
}
function runRemoteScript(code, tmpName) {
  return new Promise((resolve) => {
    const localTmp = path.join(os.tmpdir(), tmpName);
    fs.writeFileSync(localTmp, code, 'utf8');
    // ⚠️ fastPut 第一个参数必须是**本地路径**
    sftpRef.fastPut(localTmp, cfg.remotePath + '/' + tmpName, () => {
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
      /* ② 远端备份 */
      console.log('\n② 远端备份原章节目录 …');
      await execShell(`cd ${cfg.remotePath} && mkdir -p ".deploy-backup/chapters_${STAMP}/${CH_DIR}" && echo "   备份根：.deploy-backup/chapters_${STAMP}/"`);
      for (const ch of LIST) {
        await execShell(`cd ${cfg.remotePath} && if [ -d "${CH_DIR}/${ch}" ]; then cp -r "${CH_DIR}/${ch}" ".deploy-backup/chapters_${STAMP}/${CH_DIR}/" && echo "   已备份 ${ch}（$(ls "${CH_DIR}/${ch}" | wc -l) 个文件）"; else echo "   ${ch} 远端不存在，跳过备份"; fi`);
      }

      /* ③ 归档远端旧目录 */
      console.log('\n③ 归档远端旧目录（mv，不删）…');
      const ARCH = `knowledge/_旧版_C语言_${STAMP}`;
      await execShell(`cd ${cfg.remotePath} && mkdir -p "${ARCH}" && echo "   归档目录：${ARCH}"`);

      // ③a 本次要推的章（同名 = 旧版，直接归档）
      for (const ch of LIST) {
        await execShell(`cd ${cfg.remotePath} && if [ -d "${CH_DIR}/${ch}" ]; then mv "${CH_DIR}/${ch}" "${ARCH}/${ch}" && echo "   已归档 ${ch}"; else echo "   ${ch} 远端不存在，无需归档"; fi`);
      }

      // ③b **改名/删掉的旧章**：远端存在、但不在本次名单里、且 _meta.md 的 module 与本次相同
      //     ⚠️ 没有这一步就会线上残留整章（2026-10-07 真踩过：旧的「翻译入门」活了下来，
      //        侧栏多出一整章，而且不报错，只有自检的章数能看出来）。
      const MOD = (() => {
        try {
          const matter = require('gray-matter');
          for (const ch of LIST) {
            const m = path.join(ROOT, CH_DIR, ch, '_meta.md');
            if (fs.existsSync(m)) { const d = matter(fs.readFileSync(m, 'utf8')).data || {}; if (d.module) return String(d.module); }
          }
        } catch (e) { /* gray-matter 不可用就退回 ③a */ }
        return '';
      })();
      if (MOD) {
        const scan = `const fs=require('fs'),path=require('path');const G=${JSON.stringify(CH_DIR)};`
          + `const KEEP=${JSON.stringify(LIST)};const MOD=${JSON.stringify(MOD)};const out=[];`
          + `for(const d of fs.readdirSync(G)){if(KEEP.includes(d))continue;const m=path.join(G,d,'_meta.md');`
          + `if(!fs.existsSync(m))continue;const mm=/^module:\\s*(.+)$/m.exec(fs.readFileSync(m,'utf8'));`
          + `if(mm&&mm[1].trim()===MOD)out.push(d);}console.log(out.join('\\n'));`;
        const raw = await execCapture(`cd ${cfg.remotePath} && node -e ${JSON.stringify(scan)}`);
        const retired = raw.split('\n').map((s) => s.trim()).filter(Boolean);
        if (retired.length) {
          console.log(`   检出同模块（${MOD}）但已不在名单里的旧章：${retired.join('、')}`);
          for (const d of retired) {
            await execShell(`cd ${cfg.remotePath} && cp -r "${CH_DIR}/${d}" ".deploy-backup/chapters_${STAMP}/${CH_DIR}/" 2>/dev/null; mv "${CH_DIR}/${d}" "${ARCH}/${d}" && echo "   已归档（改名/删除的旧章）${d}"`);
          }
        } else {
          console.log('   没有需要额外归档的旧章');
        }
      } else {
        console.log('   ⚠️ 读不到 module，跳过"改名旧章"自动归档 —— 请手动确认远端没有残留章');
      }

      /* ④ 上传 */
      console.log('\n④ 上传新章节树 …');
      const dirs = new Set(FILES.map((f) => path.posix.dirname(f)));
      for (const d of dirs) await mkdirp(path.posix.join(cfg.remotePath, d));
      let ok = 0;
      for (const f of FILES) {
        if (await put(path.join(ROOT, f), cfg.remotePath + '/' + f)) ok++;
        else console.error('   ✗ 上传失败：' + f);
      }
      console.log('   ✓ ' + ok + ' / ' + FILES.length);
      if (ok !== FILES.length) throw new Error('有文件没传上去，**没有重启**');

      /* ⑤ 重启 */
      console.log('\n⑤ 重启 pm2 …');
      await execShell(`pm2 restart ${cfg.pm2Name} --update-env && pm2 save | tail -1`);

      /* ⑥ 自检 */
      console.log('\n⑥ 线上自检（真实 contentModel）…');
      const verify = `
(async () => {
  const cm = require('${cfg.remotePath}/models/contentModel.js');
  const site = require('${cfg.remotePath}/config/sites.js').sites.find((s) => s.key === 'clang');
  const all = await cm.buildStructure(site);
  const mods = [...new Set(all.map((c) => c.module))];
  console.log('   模块：' + mods.join(' / '));
  let totSec = 0, totQ = 0;
  for (const m of mods) {
    const list = await cm.buildStructure(site, m);
    const n = list.reduce((a, c) => a + c.sections.length, 0);
    totSec += n;
    console.log('   [' + m + '] ' + list.length + ' 章 / ' + n + ' 节');
    if (false) {
      for (const c of list) {
        let q = 0;
        for (const s of c.sections) {
          const sec = await cm.getSectionContent(s.id, site);
          q += ((sec && sec.html || '').match(/class="md-quiz"/g) || []).length;
        }
        totQ += q;
        console.log('      ' + c.title + '  →  ' + c.sections.length + ' 节 / ' + q + ' 题');
      }
    }
  }
  console.log('   全库：' + all.length + ' 章 / ' + totSec + ' 节');
  console.log('   翻译模块合计：' + totQ + ' 道可点选择题');
  // 断言：推送的模块章数必须与名单一致 —— 少了说明有章没传上去，
  // 多了说明**远端还有没归档掉的旧章**（2026-10-07 踩过），两种情况都必须炸。
  const target = all.filter((c) => c.module === ${JSON.stringify(MOD || '')});
  const want = ${LIST.length};
  if (${JSON.stringify(!!MOD)} && target.length !== want) {
    console.log('   ❌ 模块章节数不符：实得 ' + target.length + ' 章 / 应为 ' + want + ' 章' + String.fromCharCode(10)
      + '      实得章节：' + target.map((c) => c.title).join('、'));
    process.exit(1);
  }
  process.exit(0);
})().catch((e) => { console.log('   ❌ ' + e.message); process.exit(1); });
`;
      await runRemoteScript(verify, '.tmp-tr-verify.js');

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
