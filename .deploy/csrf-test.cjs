const https = require('https');
const BASE = 'https://yanxishi.cn';
let cookie = '';
function req(method, path, { body, csrf } = {}) {
  return new Promise((resolve) => {
    const u = new URL(BASE + path);
    const payload = body ? JSON.stringify(body) : null;
    const headers = { 'Content-Type': 'application/json', cookie };
    if (csrf) headers['X-CSRF-Token'] = csrf;
    const r = https.request(u, { method, headers }, (res) => {
      let data = '';
      const sc = res.headers['set-cookie'];
      if (sc) { cookie = (Array.isArray(sc)?sc:[sc]).map(c=>c.split(';')[0]).join('; '); }
      res.on('data', (d) => (data += d));
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    });
    r.on('error', (e) => resolve({ status: 0, body: String(e) }));
    if (payload) r.write(payload);
    r.end();
  });
}
(async () => {
  let r = await req('GET', '/api/csrf-token');
  let oldT = JSON.parse(r.body).csrfToken;
  console.log('STEP1 csrf-token ->', r.status);
  r = await req('POST', '/api/auth/login', { body: { username: 'ADMIN', password: 'LHLSA' } });
  console.log('STEP2 login ->', r.status, r.body.slice(0,140));
  let newT=''; try { newT = JSON.parse(r.body).csrfToken||''; } catch(_){}
  r = await req('POST', '/api/auth/select', { body: { site: 'c' }, csrf: oldT });
  console.log('STEP3 select OLD csrf ->', r.status, r.body.slice(0,120));
  r = await req('POST', '/api/auth/select', { body: { site: 'c' }, csrf: newT });
  console.log('STEP4 select NEW csrf ->', r.status, r.body.slice(0,120));
  r = await req('POST', '/api/auth/select', { body: { site: 'c' } });
  console.log('STEP5 select NO csrf ->', r.status, r.body.slice(0,120));
})();