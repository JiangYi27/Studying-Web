// 单文件推送：把本地 public/mind-map.html 补传到生产 /var/www/cstudy/public/
const { Client } = require('ssh2');
const fs = require('fs');
const [,,local, remote] = process.argv;
const pass = process.env.SSHPASS;
const HOST='8.148.81.233', USER='root';
const target = remote || '/var/www/cstudy/public/mind-map.html';
const c = new Client();
c.on('ready', ()=>{ c.sftp((e,s)=>{ if(e){console.error(e.message);process.exit(1);} s.fastPut(local, target, (e2)=>{ if(e2){console.error('上传失败',e2.message);process.exit(1);} console.log('OK 已上传 ->',target,'bytes',fs.statSync(local).size); s.end(); c.end(); }); }); })
 .on('error',(e)=>{ console.error('SSH失败',e.message); process.exit(1); })
 .connect({ host:HOST, username:USER, password:pass, port:22, readyTimeout:20000 });