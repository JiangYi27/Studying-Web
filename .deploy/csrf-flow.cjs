const https = require('https');
const BASE = 'https://yanxishi.cn';
let cookie='';
function req(method, path, { body, csrf } = {}) {
  return new Promise((resolve) => {
    const u = new URL(BASE + path);
    const payload = body?JSON.stringify(body):null;
    const headers = {'Content-Type':'application/json', cookie};
    if (csrf) headers['X-CSRF-Token']=csrf;
    const r = https.request(u,{method,headers},(res)=>{
      let data=''; let setCookies='';
      const sc=res.headers['set-cookie'];
      if(sc){ setCookies = (Array.isArray(sc)?sc:[sc]).join(' | '); cookie = (Array.isArray(sc)?sc:[sc]).map(c=>c.split(';')[0]).join('; '); }
      res.on('data',(d)=>data+=d);
      res.on('end',()=>resolve({status:res.statusCode, body:data, setCookies}));
    });
    r.on('error',(e)=>resolve({status:0,body:String(e)}));
    if(payload) r.write(payload); r.end();
  });
}
(async()=>{
  let r;
  // 模拟前端启动 loadCsrfToken
  r = await req('GET','/api/csrf-token');
  let csrfA = JSON.parse(r.body).csrfToken;
  console.log('A_START sidSet=', r.setCookies ? r.setCookies.slice(0,60):'(none)');
  console.log('1 loadCsrf ->', r.status, csrfA.slice(0,12));
  // 登录
  r = await req('POST','/api/auth/login',{body:{username:'ADMIN',password:'LHLSA'}});
  console.log('2 login sidSet=', r.setCookies ? r.setCookies.slice(0,60):'(none)');
  let csrfL = JSON.parse(r.body).csrfToken||'';
  console.log('2 login ->', r.status, csrfL.slice(0,12));
  // 前端 setCsrfToken(csrfL)；随后第一个 POST 用 csrfL
  r = await req('POST','/api/auth/select',{body:{site:'c'}, csrf: csrfL});
  console.log('3 select(login csrf) ->', r.status, r.body.slice(0,60));
  // 前端 http.js 403 CSRF 重试：loadCsrfToken() 再 POST
  r = await req('GET','/api/csrf-token');
  let csrfR = JSON.parse(r.body).csrfToken;
  console.log('4 retry loadCsrf ->', r.status, csrfR.slice(0,12));
  r = await req('POST','/api/auth/select',{body:{site:'c'}, csrf: csrfR});
  console.log('5 select(retry csrf) ->', r.status, r.body.slice(0,60));
})();