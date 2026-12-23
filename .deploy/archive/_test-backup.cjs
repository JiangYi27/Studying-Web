const {Client}=require('ssh2');
const cfg=require('./deploy-config.json');
const c=new Client();
c.on('error',e=>{console.error(e.message);process.exit(1)});
c.connect({host:cfg.host,port:22,username:cfg.user,password:cfg.password,readyTimeout:20000});
c.on('ready',()=>{
  const cmd = 'cd ' + cfg.remotePath + ' && node -e ' + JSON.stringify('require("./db/database").backupDatabase().then(r=>console.log("BACKUP_OK",r.name)).catch(e=>{console.error("BACKUP_FAIL",e.message);process.exit(1)})');
  c.exec(cmd,(e,s)=>{
    s.on('data',d=>process.stdout.write(d));
    s.on('stderr',d=>process.stderr.write(d));
    s.on('close',code=>{console.log('exit:',code);c.end()});
  });
});
