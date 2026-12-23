const { Client } = require('ssh2');
const cfg = require('./deploy-config.json');
const c = new Client();
c.on('ready', () => {
  const cmds = [
    'echo "===== 线上 .env 中的 SMTP 行 =====" && grep -i "smtp" /var/www/cstudy/.env 2>/dev/null || echo "(.env 无 SMTP 行)"',
    'echo "===== pm2 进程环境变量中的 SMTP =====" && (pm2 env ' + cfg.pm2Name + ' 2>/dev/null | grep -i "smtp" || env | grep -i smtp || echo "(无 SMTP env)")',
    'echo "===== pm2 日志中邮件相关 =====" && (pm2 logs ' + cfg.pm2Name + ' --lines 200 --nostream 2>/dev/null | grep -iE "mail|smtp|欢迎|欢迎邮件" || echo "(日志无邮件记录)")',
    'echo "===== 确认 mailer 代码仍在 =====" && grep -c "SMTP_HOST" /var/www/cstudy/config/mailer.js 2>/dev/null || echo "(未找到 mailer.js)"',
  ];
  c.exec(cmds.join(' && '), (e, st) => {
    if (e) { console.error(e.message); c.end(); return; }
    st.on('data', (d) => process.stdout.write(d.toString()));
    st.stderr.on('data', (d) => process.stdout.write(d.toString()));
    st.on('close', () => c.end());
  });
}).on('error', (e) => { console.error('SSH:', e.message); process.exit(1); })
  .connect({ host: cfg.host, port: 22, username: cfg.user, password: cfg.password, readyTimeout: 20000 });