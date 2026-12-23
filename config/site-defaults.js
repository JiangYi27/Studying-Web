/**
 * 站点默认外观（文件式，按站点 key 分记）
 *
 * 用途：**新用户**第一次打开站点时，看到的初始主题/欢迎区配色/字号/背景。
 * 优先级链：`用户自己的偏好` > `站点默认` > `theme.js 的 DEFAULT_PREFS`
 *
 * 范式抄自 `config/vip.js`：**代码在 .js、可变数据在 .json**。
 * ⚠️ 为什么可变数据不直接写进本文件：后台保存只能整份 JSON.stringify 覆盖，
 *    那样注释会被冲掉 —— config/sites.js 就是这么被改的（注释已经丢了）。
 *    所以真实数据落在 `site-defaults.json`，本文件只放白名单/默认值/读写逻辑。
 *
 * ⛔ 可选值清单（主题色 7 色 / 欢迎区 12 套 / 背景 12 种）**必须由后端下发**，
 *    不能让后台页和用户端各抄一份 —— VIP benefits 已经吃过这个亏（5 处硬编码，2 条从没生效）。
 *    但用户端的权威清单在 `frontend/src/theme.js`（那里存的是完整配色对象，不是 key 列表），
 *    所以这里只做**服务端校验用的 key 白名单**；一致性由 `.workbuddy/verify-site-defaults.mjs`
 *    做静态比对（theme.js 加一套配色而这里没跟着加 → 探针报错）。
 */

const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, 'site-defaults.json');

/* ==================== 可选值白名单 ==================== */
/* ⚠️ 下面四个数组必须与 frontend/src/theme.js 的 THEME_COLORS / HERO_THEMES /
 *    GRADIENTS / DEFAULT_PREFS 保持一致 —— 改 theme.js 时同步这里，并跑探针。 */

/** 主题色（THEME_COLORS 的 hex） */
const THEME_COLORS = ['#4338ca', '#6d28d9', '#0369a1', '#047857', '#4d6b26', '#b45309', '#be123c'];

/** 欢迎区配色（HERO_THEMES 的 key）——12 套主题配色，与 GRADIENTS 同名同序 */
const HERO_THEMES = ['white', 'sky', 'azure', 'tiffany', 'mint', 'lime', 'sunny', 'peach', 'sakura', 'mauve', 'frost', 'rainbow'];

/** 渐变背景（GRADIENTS 的 key）——与 HERO_THEMES 完全一致，选一套两处同变 */
const GRADIENTS = ['white', 'sky', 'azure', 'tiffany', 'mint', 'lime', 'sunny', 'peach', 'sakura', 'mauve', 'frost', 'rainbow'];

/** 磨砂档位 */
const GLASS_TEXTURES = [0, 1, 2];

/** 字号范围（与设置页 14–22 的边界一致） */
const FONT_MIN = 14;
const FONT_MAX = 22;

/**
 * 允许配置的字段（**白名单**：不在表里的 key 一律丢弃，写错不会静默落盘）。
 * 每项声明 type + 取值范围，校验由 sanitize() 统一做。
 */
const FIELDS = {
  themeColor: { type: 'enum', values: THEME_COLORS },
  heroTheme: { type: 'enum', values: HERO_THEMES },
  gradientBg: { type: 'enum', values: GRADIENTS },
  glassTexture: { type: 'enum', values: GLASS_TEXTURES, numeric: true },
  fontSize: { type: 'int', min: FONT_MIN, max: FONT_MAX },
  uiOpacity: { type: 'int', min: 30, max: 100 },
  focusMode: { type: 'bool' },
};

/** 字段中文名（后台页 / 审计日志用，避免前端再抄一份） */
const FIELD_LABELS = {
  themeColor: '主题颜色',
  heroTheme: '欢迎区配色',
  gradientBg: '渐变背景',
  glassTexture: '磨砂质感',
  fontSize: '正文字号',
  uiOpacity: '界面透明度',
  focusMode: '专注模式',
};

/* ==================== 读写 ==================== */

let cache = null;

/** 整份数据（{ [siteKey]: { themeColor, ... } }）。带缓存，save() 后失效 */
function readAll() {
  if (cache) return cache;
  let raw = null;
  try {
    raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (_) { /* 文件不存在 / 损坏 → 当作空（全部回落到 DEFAULT_PREFS） */ }
  cache = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return cache;
}

/**
 * 某站点的默认外观（**已 sanitize**）。
 * 没有任何配置时返回 `{}` —— 调用方据此回落，不要在这里填默认值，
 * 否则用户端"没配过"和"配成了默认值"两种情况就分不出来了。
 */
function getSiteDefaults(siteKey) {
  const all = readAll();
  const raw = all[String(siteKey || '')];
  return sanitize(raw) || {};
}

/** 某站点是否已配置（有至少一个字段） */
function hasSiteDefaults(siteKey) {
  return Object.keys(getSiteDefaults(siteKey)).length > 0;
}

/**
 * 规整一份默认外观：只保留白名单字段 + 合法取值。
 * @returns {object|null} 空对象返回 null（让调用方走"未配置"分支）
 */
function sanitize(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const out = {};
  for (const [k, spec] of Object.entries(FIELDS)) {
    const v = obj[k];
    if (v === undefined || v === null || v === '') continue;
    if (spec.type === 'bool') {
      if (typeof v === 'boolean') out[k] = v;
      continue;
    }
    if (spec.type === 'enum') {
      if (spec.numeric) {
        const n = Number(v);
        if (spec.values.includes(n)) out[k] = n;
      } else if (spec.values.includes(v)) {
        out[k] = v;
      }
      continue;
    }
    if (spec.type === 'int') {
      const n = Number(v);
      if (Number.isInteger(n) && n >= spec.min && n <= spec.max) out[k] = n;
    }
  }
  return Object.keys(out).length ? out : null;
}

/**
 * 保存某站点的默认外观。
 * ⚠️ **原子写 + 写前备份**（与内容安全词表同一规矩）：
 *   先写 .tmp 再 rename，避免写到一半崩了把整份数据写坏；
 *   已存在的文件先备份一份 .bak，改错了能退回去。
 * @param {string} siteKey
 * @param {object} patch 只提交要改的字段；传 {} 表示清空该站点的默认（回落 DEFAULT_PREFS）
 */
function saveSiteDefaults(siteKey, patch) {
  const key = String(siteKey || '');
  if (!key) throw new Error('站点 key 不能为空');

  const all = { ...readAll() };
  const cleaned = sanitize(patch);
  if (cleaned) all[key] = cleaned;
  else delete all[key]; // 全空 = 移除该站点配置

  const json = JSON.stringify(all, null, 2) + '\n';
  const tmp = DATA_FILE + '.tmp';

  // 写前备份（首次创建时没有旧文件，跳过）
  try {
    if (fs.existsSync(DATA_FILE)) {
      fs.copyFileSync(DATA_FILE, DATA_FILE + '.bak');
    }
  } catch (err) {
    console.error('[site-defaults] 备份失败（继续写入）:', err.message);
  }

  fs.writeFileSync(tmp, json, 'utf-8');
  fs.renameSync(tmp, DATA_FILE);

  cache = null; // 失效缓存，下次读拿到新值（无需重启进程）
  return all[key] || {};
}

/** 下发后台页的元数据：可选值 + 字段标签（前端不硬编码清单） */
function optionMeta() {
  return {
    fields: Object.entries(FIELDS).map(([key, spec]) => ({
      key,
      label: FIELD_LABELS[key] || key,
      type: spec.type,
      values: spec.values || null,
      min: spec.min ?? null,
      max: spec.max ?? null,
    })),
    themeColors: THEME_COLORS.slice(),
    heroThemes: HERO_THEMES.slice(),
    gradients: GRADIENTS.slice(),
  };
}

module.exports = {
  getSiteDefaults,
  hasSiteDefaults,
  saveSiteDefaults,
  sanitize,
  optionMeta,
  DATA_FILE,
  THEME_COLORS,
  HERO_THEMES,
  GRADIENTS,
};
