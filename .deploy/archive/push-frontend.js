/**
 * ⛔ 已归档（2026-12-23）：这个脚本**跑不了，也别修**。
 *
 * 三条硬伤：
 *   1. 源目录 public/dist 根本不存在 —— vite 的 outDir 是根 dist/（见 vite.config.js）。
 *   2. tar 清单写死 mind-map.html / badge-hex.html（已下线）→ tar 直接失败。
 *   3. 散件里 public/exam/sentence-exam.js、trans-fill-data.js、reading-qa-data.js 三个文件都不存在。
 *
 * 而且它远端执行的是  ——
 * public/ 是线上静态根，真跑起来会删掉线上首页和资源。
 *
 * 替代品：.deploy/push-front-dist.js（推根 dist/，有 dist.bak 回滚、必需入口硬校验、默认不重启）。
 *
 * ————— 以下为原文，仅作历史参考 —————
 * 增量前端部署：仅推送 index.html + assets（改动的部分），不触碰线上的媒体/词汇/后端。
 * 适用于：网络对大 tar 传输不稳时，用小体积增量包绕开连接重置。
 * 用法：
 *   $env:SSHPASS='密码'
 *   node push-frontend.js --host HOST --user root --proj "D:/Studying Web" --name cstudy
 */
const { Client } = require('ssh2');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const argv = process.argv.slice(2);
const host = argv[argv.indexOf('--host') + 1];
const user = argv[argv.indexOf('--user') + 1];
const proj = argv[argv.indexOf('--proj') + 1];
const name = argv[argv.indexOf('--name') + 1] || 'cstudy';
const pass = process.env.SSHPASS;
if (!host || !user || !proj || !pass) { console.error('缺少参数'); process.exit(2); }

const REMOTE = '/var/www/cstudy';
const dist = path.join(proj, 'public', 'dist');
const tgz = path.join(proj, '.deploy', 'front-deploy.tgz');

// 只打包 index.html、各 MPA 入口、assets 与 exam（相对路径，便于 -C public 解包）
// exam 内含新增的连词成句题库 sentence-exam.js，合并解包不影响线上既有媒体/词汇/数据
execSync(`tar -czf "${tgz}" -C "${dist}" index.html admin.html mind-map.html badge-hex.html assets exam`, { stdio: 'inherit' });
console.log('增量包:', fs.statSync(tgz).size, 'bytes');

let conn = new Client();
conn.on('ready', () => {
  conn.sftp((err, sftp) => {
    if (err) { console.error('sftp err', err.message); process.exit(1); }
    // 需额外推送的“散件”文件（local 相对工程根，remote 相对服务器项目根）
    // 注意：express 静态根在 public/（server.js 第148行），/exam/* 从 public/exam 读取，
    // 因此新增题库 sentence-exam.js 必须放到 public/exam 下，仅放 public/dist/exam 不会生效。
    const EXTRAS = [
      { rel: 'config/features.js', remote: 'config/features.js', tag: '[config]' },
      { rel: 'config/sites.js', remote: 'config/sites.js', tag: '[config]' },
      { rel: 'public/exam/sentence-exam.js', remote: 'public/exam/sentence-exam.js', tag: '[exam]' },
      { rel: 'public/exam/trans-fill-data.js', remote: 'public/exam/trans-fill-data.js', tag: '[exam]' },
      { rel: 'public/exam/reading-qa-data.js', remote: 'public/exam/reading-qa-data.js', tag: '[exam]' },
    ];
    const pushedExtras = [];
    const pushExtras = (i = 0, cb) => {
      if (i >= EXTRAS.length) { cb(); return; }
      const item = EXTRAS[i];
      const local = path.join(proj, item.rel.split('/').join(path.sep));
      const remote = path.posix.join(REMOTE, item.remote);
      sftp.fastPut(local, remote, (e) => {
        if (e) console.error('  ' + item.tag + '失败', item.remote, e.message);
        else { pushedExtras.push(item.remote); console.log('  ' + item.tag, item.remote); }
        pushExtras(i + 1, cb);
      });
    };

    const finish = () => {
      // 关闭 SFTP 通道后再用独立 exec，避免同连接双通道导致 close 永不触发
      sftp.end();
      const cmd = [
        'set -e',
        `cd ${REMOTE}`,
        // 解到 public/dist（与 deploy.js 一致），并清理误放到 public/ 根下的旧条目
        'tar xzf /tmp/front-deploy.tgz -C public/dist',
        'rm -f public/index.html && rm -rf public/assets',
        'rm -f /tmp/front-deploy.tgz',
        'pm2 restart ' + name + ' --update-env && pm2 save',
        'echo DEPLOY_DONE',
      ].join(' && ');
      conn.exec(cmd, (e2, stream) => {
        if (e2) { console.error('执行失败', e2.message); process.exit(1); }
        stream.on('data', (d) => process.stdout.write(d.toString()));
        stream.stderr.on('data', (d) => process.stdout.write(d.toString()));
        stream.on('close', (code) => { if (pushedExtras.length !== EXTRAS.length) console.error('部分散件文件未推送成功'); conn.end(); process.exit(code || 0); });
      });
    };

    sftp.fastPut(tgz, '/tmp/front-deploy.tgz', (e) => {
      if (e) { console.error('增量包上传失败', e.message); process.exit(1); }
      pushExtras(0, finish);
    });
  });
}).on('error', (e) => { console.error('SSH 失败:', e.message); process.exit(1); })
  .connect({ host, port: 22, username: user, password: pass, readyTimeout: 20000 });