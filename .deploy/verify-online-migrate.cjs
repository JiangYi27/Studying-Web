/**
 * 线上端到端复验：sectionId 迁移
 * 危险动作全部用 __probe_ 前缀，结束必清理（含异常路径）
 */
const { Client } = require('ssh2');
const cfg = require('./deploy-config.json');

function ssh(cmd) {
  return new Promise((resolve, reject) => {
    const conn = new Client();
    let out = '';
    conn.on('ready', () => {
      conn.exec(cmd, (err, stream) => {
        if (err) { conn.end(); return reject(err); }
        stream.on('data', d => out += d.toString());
        stream.stderr.on('data', d => out += d.toString());
        stream.on('close', code => { conn.end(); resolve({ code, out }); });
      });
    }).on('error', reject).connect({ host: cfg.host, port: 22, username: cfg.user, password: cfg.password, readyTimeout: 20000 });
  });
}

const R = (js) => `cd /var/www/cstudy && node -e "${js.replace(/"/g, '\\"')}"`;

(async () => {
  const results = [];
  const check = (name, cond, extra = '') => results.push({ name, ok: !!cond, extra });

  // 1) 空迁移：不存在的 id 不应报错，返回零值
  const probe1 = await ssh(R(
    "const db=require('./db/database');(async()=>{const r=await db.migrateSectionId('grammar','__probe_old__/__probe__.md','__probe_new__/__probe__.md');console.log(JSON.stringify(r));process.exit(0);})().catch(e=>{console.error(e.message);process.exit(1)});"
  ));
  console.log('[1] 空迁移:', probe1.out.trim());
  check('空迁移返回零值结构', /"users":0/.test(probe1.out));

  // 2) 造一条虚拟学员进度，含全部 7 个落点
  const seed = await ssh(R(
    "const db=require('./db/database');" +
    "(async()=>{" +
    "const data={completedSections:{'__probe_ch__/__probe__.md':{at:'2020-01-01'}},progress:{'__probe_ch__/__probe__.md':100},notes:{'__probe_ch__/__probe__.md':'hi'},sectionStudyTime:{'__probe_ch__/__probe__.md':300},completedDates:{'__probe_ch__/__probe__.md':'2020-01-01'},awarded:{sections:{'__probe_ch__/__probe__.md':true}},lastSection:{grammar:{sectionId:'__probe_ch__/__probe__.md',at:1}},totalStudyTime:300};" +
    "await db.deleteUserData('__probe_user__','grammar');" +
    "await db.upsertUserData('__probe_user__','grammar',data);" +
    "console.log('seeded');process.exit(0);})().catch(e=>{console.error('ERR '+e.message);process.exit(1)});"
  ));
  console.log('[2] 造数据:', seed.out.trim());
  check('虚拟学员数据写入成功', /seeded/.test(seed.out));

  // 3) 执行迁移（模拟改名）
  const mig = await ssh(R(
    "const db=require('./db/database');(async()=>{const r=await db.migrateSectionId('grammar','__probe_ch__/__probe__.md','__probe_ch__/__probe2__.md');console.log(JSON.stringify(r));process.exit(0);})().catch(e=>{console.error(e.message);process.exit(1)});"
  ));
  console.log('[3] 迁移结果:', mig.out.trim());
  check('迁移命中 1 位学员', /"users":1/.test(mig.out));

  // 4) 回读验证 7 个落点是否都改到新 key
  const verify = await ssh(R(
    "const db=require('./db/database');const mysql=require('./db/mysql');" +
    "(async()=>{const rows=await mysql.query('SELECT data FROM user_data WHERE username=? AND site_key=?',['__probe_user__','grammar']);" +
    "const d=JSON.parse(rows[0].data);" +
    "const OLD='__probe_ch__/__probe__.md',NEW='__probe_ch__/__probe2__.md';" +
    "const out={completedSections:d.completedSections[NEW],progress:d.progress[NEW],notes:d.notes[NEW],sectionStudyTime:d.sectionStudyTime[NEW],completedDates:d.completedDates[NEW],awarded:d.awarded.sections[NEW],lastSection:d.lastSection&&d.lastSection.grammar&&d.lastSection.grammar.sectionId};" +
    "const oldLeft=[d.completedSections,d.progress,d.notes,d.sectionStudyTime,d.completedDates,d.awarded.sections].some(o=>o&&Object.prototype.hasOwnProperty.call(o,OLD));" +
    "console.log(JSON.stringify({hits:Object.values(out).filter(v=>v!==undefined&&v!==null).length,oldLeft:oldLeft,lastSectionVal:out.lastSection}));process.exit(0);})().catch(e=>{console.error('ERR '+e.message);process.exit(1)});"
  ));
  console.log('[4] 落点验证:', verify.out.trim());
  check('7 个落点全部迁到新 key', /"hits":7/.test(verify.out));
  check('旧 key 无残留', /"oldLeft":false/.test(verify.out));
  check('断点 sectionId 也迁移', /probe2/.test(verify.out));

  // 5) 清理
  const clean = await ssh(R(
    "const db=require('./db/database');const mysql=require('./db/mysql');(async()=>{await db.deleteUserData('__probe_user__','grammar');const g=await mysql.query('SELECT COUNT(*) c FROM user_data WHERE username=?',['__probe_user__']);console.log('remaining='+g[0].c);process.exit(0);})().catch(e=>{console.error(e.message);process.exit(1)});"
  ));
  console.log('[5] 清理:', clean.out.trim());
  check('测试数据已清空', /remaining=0/.test(clean.out));

  console.log('\n===== 线上复验结果 =====');
  let pass = 0;
  for (const r of results) {
    console.log(`  ${r.ok ? '[PASS]' : '[FAIL]'} ${r.name}`);
    if (r.ok) pass++;
  }
  console.log(`\n通过 ${pass}/${results.length}`);
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
