/**
 * 注册邮箱验证码（进程内存储）
 *
 * 为什么放内存而不是数据库：验证码 10 分钟就过期，是一次性短命数据，
 * 落库反而要额外建表、清理、迁移。站点是 pm2 单实例（fork 模式），
 * 只有部署重启才会丢，丢了用户点一次「重新获取」即可，代价可忽略。
 *
 * 防滥用（这一步比验证码本身更重要 —— 否则会被当成免费邮件轰炸机）：
 *   - 同一邮箱 60 秒冷却
 *   - 同一邮箱每小时最多 5 封
 *   - 同一 IP 每小时最多 10 封
 *   - 同一验证码最多试错 5 次，超了作废
 */
const crypto = require('crypto');

const TTL = 10 * 60 * 1000;          // 有效期 10 分钟
const RESEND_GAP = 60 * 1000;        // 同邮箱重发间隔
const MAX_PER_EMAIL_HOUR = 5;
const MAX_PER_IP_HOUR = 10;
const MAX_TRIES = 5;

/** email -> { code, expires, sentAt, tries, hour: number[] } */
const codes = new Map();
/** ip -> number[] */
const ipHits = new Map();

function recent(ts, now) {
  return (ts || []).filter((t) => now - t < 3600000);
}

/** 惰性清理：每次发码顺手扔掉过期记录，省掉定时器 */
function sweep(now) {
  for (const [email, rec] of codes) {
    if (now > rec.expires) codes.delete(email);
  }
  for (const [ip, list] of ipHits) {
    const kept = recent(list, now);
    if (kept.length) ipHits.set(ip, kept); else ipHits.delete(ip);
  }
}

/**
 * 生成并记录一个验证码。
 * @returns {{ok:boolean, code?:string, ttl?:number, reason?:string, wait?:number}}
 */
function issue(email, ip) {
  const now = Date.now();
  sweep(now);
  const key = String(email || '').trim().toLowerCase();
  if (!key) return { ok: false, reason: 'BAD_EMAIL' };

  const rec = codes.get(key);
  if (rec && now - rec.sentAt < RESEND_GAP) {
    return { ok: false, reason: 'TOO_SOON', wait: Math.ceil((RESEND_GAP - (now - rec.sentAt)) / 1000) };
  }

  const emailHour = recent(rec && rec.hour, now);
  if (emailHour.length >= MAX_PER_EMAIL_HOUR) {
    return { ok: false, reason: 'EMAIL_LIMIT' };
  }

  const ipList = recent(ipHits.get(ip), now);
  if (ipList.length >= MAX_PER_IP_HOUR) {
    return { ok: false, reason: 'IP_LIMIT' };
  }

  const code = String(crypto.randomInt(100000, 1000000));
  emailHour.push(now);
  ipList.push(now);
  codes.set(key, { code, expires: now + TTL, sentAt: now, tries: 0, hour: emailHour });
  ipHits.set(ip, ipList);
  return { ok: true, code, ttl: TTL };
}

/** 校验并消费验证码（成功后立即删除，不可复用） */
function verify(email, input) {
  const key = String(email || '').trim().toLowerCase();
  const rec = codes.get(key);
  if (!rec) return { ok: false, reason: 'NO_CODE' };
  if (Date.now() > rec.expires) { codes.delete(key); return { ok: false, reason: 'EXPIRED' }; }
  if (rec.tries >= MAX_TRIES) { codes.delete(key); return { ok: false, reason: 'TOO_MANY' }; }
  if (String(input || '').trim() !== rec.code) {
    rec.tries += 1;
    return { ok: false, reason: 'MISMATCH', left: MAX_TRIES - rec.tries };
  }
  codes.delete(key);
  return { ok: true };
}

/** 发信失败时撤销：不占着 60 秒冷却，让用户立刻能重试（小时配额仍计入，防刷） */
function drop(email) {
  codes.delete(String(email || '').trim().toLowerCase());
}

module.exports = { issue, verify, drop, TTL, RESEND_GAP };
