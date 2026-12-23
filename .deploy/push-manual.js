// 补上传《英语词法体系速查手册.md》到线上 english 目录，并确认
const { Client } = require('ssh2');
const path = require('path');
const cfg = require('./deploy-config.json');
const conn = new Client();
conn.on('error', (e) => { console.error('SSH 失败:', e.message); process.exit(1); })
  .connect({ host: cfg.host, port: 22, username: cfg.user, password: cfg.password, readyTimeout: 20000 });

const local = path.join(cfg.localProj, 'knowledge', 'extension', 'english', '英语词法体系速查手册.md');
const remote = path.posix.join(cfg.remotePath, 'knowledge', 'extension', 'english', '英语词法体系速查手册.md');

conn.on('ready', () => {
  conn.sftp((err, sftp) => {
    if (err) { console.error('sftp err', err.message); process.exit(1); }
    sftp.fastPut(local, remote, (e) => {
      if (e) { console.error('上传失败:', e.message); process.exit(1); }
      console.log('manual 已上传');
      sftp.end();
      conn.exec(`ls -la ${path.posix.dirname(remote)}/英语词法体系速查手册.md && echo UPLOAD_DONE`, (e2, st) => {
        if (e2) { console.error('exec err', e2.message); process.exit(1); }
        st.on('data', (d) => process.stdout.write(d.toString()));
        st.stderr.on('data', (d) => process.stdout.write(d.toString()));
        st.on('close', () => conn.end());
      });
    });
  });
});