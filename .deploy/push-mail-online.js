// 一次性部署：上传新版 config/mailer.js + 追加 SMTP 到线上 .env + 重启 pm2
const { Client } = require('ssh2');
const path = require('path');
const cfg = require('./deploy-config.json');

const remote = cfg.remotePath;
const conn = new Client();
conn.on('error', (e) => { console.error('SSH 失败:', e.message); process.exit(1); })
  .connect({ host: cfg.host, port: 22, username: cfg.user, password: cfg.password, readyTimeout: 20000 });

const SMTP_BLOCK = [
  '',
  '# ===== SMTP 邮件（QQ 邮箱，nodemailer 发信）=====',
  'SMTP_HOST=smtp.qq.com',
  'SMTP_PORT=465',
  'SMTP_SECURE=true',
  'SMTP_USER=3388687741@qq.com',
  'SMTP_PASS=todpoiwsmkrfcijf',
  'SMTP_FROM="研习室 <3388687741@qq.com>"',
].join('\n');

conn.on('ready', () => {
  conn.sftp((err, sftp) => {
    if (err) { console.error('sftp err', err.message); process.exit(1); }
    // ① 上传新版 mailer.js
    sftp.fastPut(
      path.join(cfg.localProj, 'config', 'mailer.js'),
      path.posix.join(remote, 'config', 'mailer.js'),
      (e) => {
        if (e) { console.error('mailer.js 上传失败:', e.message); process.exit(1); }
        console.log('mailer.js 已上传');
        // 关闭 SFTP 后再用独立 exec，避免同连接双通道导致 close 不触发
        sftp.end();

        // ② 追加 SMTP 到 .env（幂等：已存在则不重复）+ ③ 重启
        const esc = SMTP_BLOCK.replace(/"/g, '\\"').replace(/\$/g, '\\$');
        const cmd = [
          'set -e',
          `cd ${remote}`,
          // 是否已含 SMTP_HOST，无则追加
          `grep -q '^SMTP_HOST=' .env || printf '%s\\n' "${esc}" >> .env`,
          'echo "----- 当前 .env 中 SMTP 配置 -----"',
          'grep -E "SMTP_(HOST|PORT|SECURE|USER|PASS|FROM)" .env || echo "(未找到 SMTP)"',
          `pm2 restart ${cfg.pm2Name} --update-env >/dev/null 2>&1 && pm2 save >/dev/null 2>&1 && echo "pm2 已重启: ${cfg.pm2Name}"`,
          'echo DONE',
        ].join(' && ');
        conn.exec(cmd, (e2, stream) => {
          if (e2) { console.error('执行失败:', e2.message); process.exit(1); }
          stream.on('data', (d) => process.stdout.write(d.toString()));
          stream.stderr.on('data', (d) => process.stdout.write(d.toString()));
          stream.on('close', (code) => { conn.end(); process.exit(code || 0); });
        });
      }
    );
  });
});