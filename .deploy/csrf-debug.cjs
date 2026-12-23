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
  // 获取初始 session token
  let r = await req('GET', '/api/csrf-token');
  let t0 = JSON.parse(r.body).csrfToken;
  console.log('INIT token =', t0.slice(0,16), '...');
  // 登录
  r = await req('POST', '/api/auth/login', { body: { username: 'ADMIN', password: 'LHLSA' } });
  let tLogin = JSON.parse(r.body).csrfToken;
  console.log('LOGIN returns token =', tLogin.slice(0,16), '...');
  // 登录后再拉一次 csrf-token，看服务器 session 里实际是什么
  r = await req('GET', '/api/csrf-token');
  let tNow = JSON.parse(r.body).csrfToken;
  console.log('AFTER login, server token =', tNow.slice(0,16), '...');
  console.log('match login?', tLogin === tNow);
})();