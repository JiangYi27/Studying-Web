#!/usr/bin/env node
// 通用 SSH/SFTP 部署助手：基于 ssh2，使用密码登录远端服务器
// 用法：
//   node run.js exec "<command>"        # 在远端执行一条命令并打印输出(可含换行)
//   node run.js put <local> <remote>    # 上传单个文件到远端
//   node run.js putdir <localDir> <remoteDir>  # 递归上传目录
//   node run.js script <file>           # 把本地脚本内容当作远端 bash 执行
const { Client } = require('ssh2');
const fs = require('fs');
const path = require('path');

const HOST = process.env.SSH_HOST || '8.148.81.233';
const USER = process.env.SSH_USER || 'root';
const PASS = process.env.SSH_PASS;
const PORT = Number(process.env.SSH_PORT || 22);
const READY_TIMEOUT = Number(process.env.SSH_READY_TIMEOUT || 20000);

if (!PASS) {
  console.error('缺少 SSH_PASS 环境变量');
  process.exit(2);
}

const [action, ...rest] = process.argv.slice(2);

function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client();
    conn.on('ready', () => resolve(conn));
    conn.on('error', reject);
    conn.connect({ host: HOST, port: PORT, username: USER, password: PASS, readyTimeout: READY_TIMEOUT });
  });
}

function execRemote(conn, cmd) {
  return new Promise((resolve, reject) => {
    conn.exec(cmd, (err, stream) => {
      if (err) return reject(err);
      let out = '';
      stream.on('close', (code) => { stream.end(); resolve({ code, out }); });
      stream.on('data', (d) => { out += d.toString(); });
      stream.stderr.on('data', (d) => { out += d.toString(); });
    });
  });
}

async function uploadDir(sftp, localDir, remoteDir) {
  await new Promise((r) => sftp.mkdir(remoteDir, true, () => r()));
  const entries = fs.readdirSync(localDir, { withFileTypes: true });
  for (const e of entries) {
    const l = path.join(localDir, e.name);
    const r = `${remoteDir}/${e.name}`;
    if (e.name === 'node_modules' || e.name === '.git' || e.name === '.deploy' || e.name === 'dist' || e.name === '.env') continue;
    if (e.isDirectory()) {
      await uploadDir(sftp, l, r);
    } else {
      await new Promise((res, rej) => sftp.fastPut(l, r, (err) => err ? rej(err) : res()));
    }
  }
}

(async () => {
  const conn = await connect();
  try {
    if (action === 'exec') {
      const cmd = rest.join(' ');
      const { code, out } = await execRemote(conn, cmd);
      console.log(out);
      process.exitCode = code || 0;
    } else if (action === 'put') {
      const [local, remote] = rest;
      const sftp = await new Promise((res, rej) => conn.sftp((e, s) => e ? rej(e) : res(s)));
      await new Promise((res, rej) => sftp.fastPut(local, remote, (e) => e ? rej(e) : res()));
      console.log('上传完成', remote);
      sftp.end();
    } else if (action === 'putdir') {
      const [local, remote] = rest;
      const sftp = await new Promise((res, rej) => conn.sftp((e, s) => e ? rej(e) : res(s)));
      await uploadDir(sftp, local, remote);
      sftp.end();
      console.log('目录上传完成:', remote);
    } else if (action === 'script') {
      const file = rest[0];
      const code = fs.readFileSync(file, 'utf8');
      await new Promise((resolve) => {
        conn.exec('bash -s', (err, stream) => {
          if (err) { console.error(err); process.exit(2); }
          let so = '';
          stream.on('close', (c) => { console.log(so); process.exitCode = c || 0; resolve(); });
          stream.on('data', (d) => { so += d.toString(); });
          stream.stderr.on('data', (d) => { so += d.toString(); });
          stream.end(code);
        });
      });
    } else {
      console.error('未知动作');
      process.exit(2);
    }
  } finally {
    conn.end();
  }
})();