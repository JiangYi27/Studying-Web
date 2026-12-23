/**
 * 通过 ssh2 在目标主机执行一条命令并打印输出。
 * 规避 Windows 无 sshpass 的问题；密码通过环境变量 SSHPASS 传入，不在命令行/脚本内硬编码。
 * 用法：
 *   $env:SSHPASS='密码'
 *   node ssh-exec.js --host 8.148.81.233 --user root "命令"
 */
const { Client } = require('ssh2');

const argv = process.argv.slice(2);
const host = argv[argv.indexOf('--host') + 1];
const user = argv[argv.indexOf('--user') + 1];
const cmd = argv.slice(-1)[0];
const pass = process.env.SSHPASS;
if (!host || !user || !cmd || !pass) {
  console.error('缺少参数：需 --host --user 命令，且设环境变量 SSHPASS');
  process.exit(2);
}

const conn = new Client();
conn.on('ready', () => {
  conn.exec(cmd, { pty: false }, (err, stream) => {
    if (err) { console.error('exec error:', err.message); conn.end(); process.exit(1); }
    let out = '';
    stream.on('close', (code) => {
      if (out.trim()) console.log(out);
      console.error(`[exit=${code}]`);
      conn.end();
      process.exit(code || 0);
    }).on('data', (d) => { out += d.toString(); })
      .stderr.on('data', (d) => { out += d.toString(); });
  });
}).on('error', (e) => {
  console.error('SSH 连接失败:', e.message);
  process.exit(1);
}).connect({ host, port: 22, username: user, password: pass, readyTimeout: 15000 });