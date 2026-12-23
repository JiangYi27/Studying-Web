/**
 * 上传本地 .sh 脚本到服务器 /tmp 并执行，打印输出。密码经 SSHPASS 传入。
 * 用法：node ssh-run-file.js --host H --user U <local.sh>
 * 输出每行带前导 "[out]" / "[err]"。
 */
const { Client } = require('ssh2');
const fs = require('fs');
const path = require('path');

const argv = process.argv.slice(2);
const host = argv[argv.indexOf('--host') + 1];
const user = argv[argv.indexOf('--user') + 1];
const local = argv.slice(-1)[0];
const pass = process.env.SSHPASS;
if (!host || !user || !local || !pass) { console.error('缺少参数'); process.exit(2); }

const conn = new Client();
conn.on('ready', () => {
  const remote = '/tmp/' + path.basename(local);
  conn.sftp((err, sftp) => {
    if (err) { console.error('sftp err', err.message); return process.exit(1); }
    sftp.fastPut(local, remote, (er) => {
      if (er) { console.error('上传失败', er.message); return process.exit(1); }
      conn.exec(`bash ${remote}`, (e2, stream) => {
        if (e2) { console.error(e2.message); return process.exit(1); }
        stream.on('data', (d) => process.stdout.write('[out] ' + d.toString()));
        stream.stderr.on('data', (d) => process.stdout.write('[err] ' + d.toString()));
        stream.on('close', (code) => { conn.end(); process.exit(code || 0); });
      });
    });
  });
}).on('error', (e) => { console.error('SSH 失败:', e.message); process.exit(1); })
  .connect({ host, port: 22, username: user, password: pass, readyTimeout: 15000 });