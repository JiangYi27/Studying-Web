/**
 * 注册邀请码（可变配置：config/invite.json）
 *
 * 注册有两条通路，任一通过即可：
 *   1. 邮箱验证码 —— 普通用户默认走这条，不需要邀请码
 *   2. 邀请码     —— 管理员自己用，或发给不想收邮件的人，直接跳过验证码
 *
 * enabled 的含义是「邀请码通路是否可用」，不是「必须用邀请码」：
 *   - true  ：填对邀请码可直接注册，不填就老老实实收邮箱验证码
 *   - false ：邀请码通路关闭，所有人（含管理员）都只能走邮箱验证码
 *
 * 文件不存在时自动生成随机码并落盘；管理员随时可在后台看、改、换。
 * 写入用「临时文件 + rename」原子替换，避免半截文件把注册直接打死。
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const FILE = path.join(__dirname, 'invite.json');
let cache = null;

/** 生成易读的邀请码：去掉 I/O/0/1，避免口头或手抄时看错 */
function randomCode(len = 8) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < len; i++) out += chars[crypto.randomInt(chars.length)];
  return out;
}

function writeAtomic(data) {
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, FILE);
}

function load() {
  if (cache) return cache;
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    const code = String(raw.code || '').trim().toUpperCase();
    cache = { enabled: raw.enabled !== false, code: code || randomCode() };
    if (!code) writeAtomic(cache);
    return cache;
  } catch (_) {
    cache = { enabled: true, code: randomCode() };
    try { writeAtomic(cache); } catch (e) { console.error('[invite] 初始化写入失败:', e.message); }
    return cache;
  }
}

/** 局部更新；只传要改的字段 */
function save(patch) {
  const cur = load();
  const next = {
    enabled: patch && patch.enabled !== undefined ? !!patch.enabled : cur.enabled,
    code: patch && patch.code !== undefined ? String(patch.code).trim().toUpperCase() : cur.code,
  };
  writeAtomic(next);
  cache = next;
  return next;
}

/** 邀请码通路是否放行：通路关闭时返回 false（不是 true —— 关闭不等于人人可过） */
function verify(code) {
  const c = load();
  if (!c.enabled) return false;
  const input = String(code || '').trim().toUpperCase();
  return !!input && input === c.code;
}

module.exports = { load, save, verify, randomCode, FILE };
