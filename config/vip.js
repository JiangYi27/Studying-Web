/**
 * VIP 会员 · 全局配置（文件式）
 *
 * 与 config/content-guard 同范式：**代码在 .js、可变数据在 vip.json**。
 * 后台「会员」页改写的是 config/vip.json（原子写 + 写前备份），改完调 reload() 立即生效。
 *
 * ⚠️ 为什么可变配置不直接写进 .js：后台重写 .js 只能 JSON.stringify 整份覆盖，**注释会被冲掉**；
 *    而 sites.js 就是这么被改的（已经丢了注释）。这里让 .js 只放默认值与读写逻辑，注释得以保留。
 * ⚠️ 本文件不放任何敏感数据（配置会随仓库走）。
 */

const fs = require('fs');
const path = require('path');
// 权益清单来自注册表（单一事实源）—— 见 config/vip-benefits.js 顶部的说明
const { defaultBenefits, normalizeBenefits } = require('./vip-benefits');

const DATA_FILE = path.join(__dirname, 'vip.json');

/**
 * 默认配置（vip.json 不存在时的兜底，也是"缺字段"时的补全源）。
 *
 * levels 是**数值口径的单一事实源**：前端展示的 `今日 X / N` 与服务端裁剪都用它，
 * 避免"服务端按 400 裁、前端显示 200"这种两处各写一份的漂移。
 */
const DEFAULTS = {
  /** 总闸。false = 全站 VIP 失效（除管理员），但授予记录**保留不删** */
  enabled: true,
  /** 后台授予时的默认有效期（天）；授予时可覆盖，也可指定永久 */
  defaultDays: 30,
  /** 单条权益开关（清单见 config/vip-benefits.js，键由注册表生成） */
  benefits: defaultBenefits(),
  /** 三档数值口径：管理员 > VIP > 普通 */
  levels: {
    normal: { dailyExpCap: 200 },
    vip: { dailyExpCap: 400 },
    admin: { dailyExpCap: 400 },
  },
  /**
   * 拓展知识对普通档的**试读比例**（0~1，按字数占比）。
   * 普通档每篇只能读到前 `ratio` 的正文，其余遮罩提示升级；VIP 看全文。
   * ⚠️ 由 `subscriber` 权益 `extensionFull` 总控：该权益开 = 此比例对所有人无效（都看全量）。
   */
  extensionPreviewRatio: 0.2,
  /**
   * 需要 VIP 才能学的课程模块（值必须与 _meta.md 的 `module:` 字段一致）。
   * 门控落在：/api/chapters 过滤、/api/content 拦截、/api/search 排除。
   */
  vipCourseModules: ['翻译'],
  /**
   * 普通档仍可选的渐变背景；其余（视频壁纸等）归 VIP
   */
  appearanceFreeGradients: ['white', 'sky', 'azure', 'tiffany', 'mint', 'lime', 'sunny', 'peach', 'sakura', 'mauve', 'frost', 'rainbow'],
  /**
   * 普通档的**外观锁定**：颜色类偏好一律强制为这些值（VIP / 管理员不受限）。
   * 只锁颜色（背景 / 欢迎区 / 主题色），字号、透明度、磨砂等非颜色偏好仍由用户自定。
   * ⚠️ 键名必须与 `frontend/src/theme.js` 的 PREFS_FIELDS 一致；改这里不用改前端。
   *    - background → gradientBg（纯白背景 key）
   *    - heroTheme  → 欢迎区配色 key（纯白 = 新增的 hero-white）
   *    - themeColor → 中性灰蓝
   */
  normalAppearance: {
    gradientBg: 'white',
    heroTheme: 'white',
    themeColor: '#5b7c99',
  },
};

function deepClone(o) { return JSON.parse(JSON.stringify(o)); }

/** 深合并：对象递归、数组整体替换（patch 里的数组就是要"覆盖成这个"） */
function deepMerge(base, over) {
  const out = deepClone(base);
  if (!over || typeof over !== 'object') return out;
  for (const k of Object.keys(over)) {
    const v = over[k];
    if (v === undefined) continue;
    if (v && typeof v === 'object' && !Array.isArray(v)
      && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k])) {
      out[k] = deepMerge(out[k], v);
    } else {
      out[k] = Array.isArray(v) ? v.slice() : v;
    }
  }
  return out;
}

let cache = null;

/** 读取当前配置（带缓存）。⚠️ 返回的是缓存对象，调用方**只读，不要改** */
function getVipConfig() {
  if (cache) return cache;
  let over = null;
  try {
    over = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (_) { /* 无文件或损坏 → 全用默认值 */ }
  cache = deepMerge(DEFAULTS, over);
  // 权益键以注册表为准：vip.json 里的幽灵 key（改过名/手写错的）一律剔除，
  // 缺失的自动补默认开 —— 避免"配置里写了个不存在的 key，以为生效了"
  cache.benefits = normalizeBenefits(cache.benefits);
  return cache;
}

/** 清缓存，下次读取重载 */
function reload() { cache = null; return getVipConfig(); }

/**
 * 覆盖写一个文件：**写临时文件 + rename**（原子替换）。
 * 写到一半挂掉也只是留下一个 .tmp，**不会把 vip.json 写残**。
 */
function writeAtomic(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, content, 'utf8');
  fs.renameSync(tmp, file);
}

/**
 * 合并写一份 patch（只覆盖传进来的键），**原子写 + 写前备份**，返回最新配置。
 * 备份落 `data/vip/backup/`（在 data/ 下：不进 git、不会被 HTTP 访问）。
 */
function saveVipConfig(patch) {
  const next = deepMerge(getVipConfig(), patch || {});
  try {
    if (fs.existsSync(DATA_FILE)) {
      const bdir = path.join(__dirname, '..', 'data', 'vip', 'backup');
      fs.mkdirSync(bdir, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      fs.copyFileSync(DATA_FILE, path.join(bdir, `vip.json.${stamp}`));
    }
  } catch (_) { /* 备份失败不阻断写入 */ }
  writeAtomic(DATA_FILE, JSON.stringify(next, null, 2));
  return reload();
}

module.exports = { DEFAULTS, DATA_FILE, getVipConfig, saveVipConfig, reload, writeAtomic, deepMerge };
