const { Client } = require('ssh2');
const cfg = require('./deploy-config.json');
const c = new Client();
c.on('ready', () => {
  // 用 node -e 在远端项目目录加载 dotenv + mailer，直接发送验证
  const prog = `
    const path=require('path');
    require('dotenv').config({path:path.join('/var/www/cstudy','.env')});
    const {sendWelcomeEmail}=require('/var/www/cstudy/config/mailer');
    sendWelcomeEmail('3388687741@qq.com','线上验证').then(()=>{console.log('ONLINE_SEND_OK');process.exit(0)}).catch(e=>{console.error('ONLINE_SEND_FAIL',e.message);process.exit(1)});
  `;
  const cmd = `cd ${cfg.remotePath} && node -e "${prog.replace(/"/g, '\\"')}"`;
  c.exec(cmd, (e, st) => {
    if (e) { console.error(e.message); c.end(); return; }
    st.on('data', (d) => process.stdout.write(d.toString()));
    st.stderr.on('data', (d) => process.stdout.write(d.toString()));
    st.on('close', () => c.end());
  });
}).on('error', (e) => { console.error('SSH:', e.message); process.exit(1); })
  .connect({ host: cfg.host, port: 22, username: cfg.user, password: cfg.password, readyTimeout: 20000 });