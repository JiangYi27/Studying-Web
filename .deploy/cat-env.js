const { Client } = require('ssh2');
const cfg = require('./deploy-config.json');
const c = new Client();
c.on('ready', () => {
  c.exec('cat ' + cfg.remotePath + '/.env', (e, st) => {
    if (e) { console.error(e.message); c.end(); return; }
    st.on('data', (d) => process.stdout.write(d.toString()));
    st.stderr.on('data', (d) => process.stdout.write(d.toString()));
    st.on('close', () => c.end());
  });
}).on('error', (e) => { console.error('SSH:', e.message); process.exit(1); })
  .connect({ host: cfg.host, port: 22, username: cfg.user, password: cfg.password, readyTimeout: 20000 });