/**
 * 拓展知识 ·「推荐」篇目配置（可变配置：config/extension-recommended.json）
 *
 * 为什么单独存一份、而不是写死在前端 ext-covers.js 的 rec 字段里：
 *   · 推荐是运营口径，管理员要能自己在后台勾选，不该改代码；
 *   · 只影响展示顺序和角标，**不改文件名** —— 文件名就是文档 id，也是收藏的存储键。
 *
 * 结构：{ "<站点 key>": ["<文档 id>", ...] }
 * 按站点隔离，后台切站点时各自管理；不存在的站点返回空数组。
 *
 * ⚠️ 不缓存：文件很小（几十条 id），每次读盘换来「多进程立即生效」和「改完不用重启」。
 *    写入用临时文件 + rename 原子替换，避免半截 JSON 把接口打死。
 */
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, 'extension-recommended.json');

function loadAll() {
  try {
    const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  } catch (_) {
    return {};
  }
}

function writeAtomic(data) {
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, FILE);
}

/** 取某站点的推荐 id 列表（副本，调用方改动不会污染配置） */
function list(site) {
  const ids = loadAll()[String(site || '')];
  return Array.isArray(ids) ? ids.slice() : [];
}

/**
 * 覆盖某站点的推荐列表。
 * 只接受非空字符串 id、去重、上限 500 条；含路径分隔符的 id 直接拒绝。
 */
function save(site, ids) {
  const key = String(site || '').trim();
  if (!key) throw new Error('缺少站点');
  if (!Array.isArray(ids)) throw new Error('推荐名单必须是数组');
  if (ids.length > 500) throw new Error('推荐名单过长（最多 500 条）');
  const clean = [];
  for (const raw of ids) {
    if (typeof raw !== 'string') throw new Error('推荐名单只能包含文档 id');
    const id = raw.trim();
    if (!id || id.includes('/') || id.includes('\\') || id.includes('..')) {
      throw new Error('非法文档 id：' + raw);
    }
    if (!clean.includes(id)) clean.push(id);
  }
  const all = loadAll();
  all[key] = clean;
  writeAtomic(all);
  return clean;
}

module.exports = { FILE, list, save, loadAll };
