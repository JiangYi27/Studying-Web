/**
 * VIP 权益注册表（**单一事实源**）
 *
 * 照 `config/features.js` 的范式：**权益清单只在这里写一次**，
 * 其余地方（配置默认值 / 后台白名单 / 后台页 / 用户端权益列表 / 判定常量）全部从它派生。
 *
 * 为什么必须这样 —— 2026-10-10 的教训：
 *   以前 4 条权益的 key 被硬编码在 **5 个文件**里（config/vip.js、routes/admin/vip.js 的白名单、
 *   apiRouter 的裸字符串、VipView 的 benefitList、SettingsView 的 vipBenefitRows）。
 *   加一条要改 5 处，**漏一处就是静默失效** —— 当时的 `expCap` / `appearancePro`
 *   两条就是这么从来没被读到过，后台开关形同虚设。
 *
 * 字段：
 *  - key      权益唯一标识（`config/vip.js` 的 benefits、判定、前端渲染都用它）
 *  - label    显示名
 *  - desc     一句话说明；**可以是函数**（接收 cfg）—— 需要把数值口径写进文案时用它，
 *             这样"VIP 上限 400 / 普通 200"这句话也只有一处来源
 *  - icon     Font Awesome 类（加之前先确认字形存在，见 MEMORY.md 的图标规则）
 *  - default  缺省开关（生成 config/vip.js 的 DEFAULTS.benefits）
 *  - sort     展示顺序
 */
const BENEFITS = [
  {
    key: 'translationCourse',
    label: '翻译课程',
    icon: 'fa-solid fa-language',
    sort: 1,
    desc: '课程学习里的「翻译」模块（5 章 16 节）',
  },
  {
    key: 'extensionFull',
    label: '拓展知识全量',
    icon: 'fa-solid fa-layer-group',
    sort: 2,
    desc: '普通档每篇仅可试读前 20%，VIP 可看全文',
  },
  {
    key: 'courseHighlight',
    label: '课程高亮',
    icon: 'fa-solid fa-highlighter',
    sort: 3,
    desc: '课程正文的 ==高亮== 标记（普通档不显示高亮）',
  },
  {
    key: 'extFavorite',
    label: '文档收藏',
    icon: 'fa-regular fa-star',
    sort: 4,
    desc: '拓展知识逐行 ☆ 收藏',
  },
  {
    key: 'expCap',
    label: '经验上限提高',
    icon: 'fa-solid fa-bolt',
    sort: 5,
    // ⚠️ cfg.levels.x 是对象（{ dailyExpCap }），不是数字 —— 取值要下钻一层
    desc: (cfg) => `每日经验上限 ${cfg.levels.vip.dailyExpCap}（普通 ${cfg.levels.normal.dailyExpCap}）`,
  },
  {
    key: 'appearancePro',
    label: '进阶外观',
    icon: 'fa-solid fa-palette',
    sort: 6,
    desc: 'VIP 专属欢迎区配色 + 自定义背景 / 主题色（普通档固定全白）',
  },
];

const byKey = new Map(BENEFITS.map((b) => [b.key, b]));

/** 全部权益 key（后端白名单、前端校验、常量对象都读它） */
const BENEFIT_KEYS = BENEFITS.map((b) => b.key);

/** 常用 key 常量 —— 各处**别写裸字符串**，改名时能全局搜到 */
const BENEFIT = Object.fromEntries(BENEFIT_KEYS.map((k) => [k, k]));

/** key → 定义；未注册返回 null */
function benefitMeta(key) { return byKey.get(key) || null; }

/** 是否为已注册的权益 key */
function isBenefitKey(key) { return byKey.has(key); }

/** 默认开关对象（`config/vip.js` 的 DEFAULTS.benefits 由它生成） */
function defaultBenefits() {
  const out = {};
  for (const b of BENEFITS) out[b.key] = b.default !== false;
  return out;
}

/**
 * 规整一份 benefits：**只保留已注册的 key**，值强制布尔。
 * 读配置（剔除幽灵 key）与后台提交（白名单过滤）都走它。
 */
function normalizeBenefits(obj) {
  const out = {};
  for (const b of BENEFITS) out[b.key] = !!(obj && obj[b.key]);
  return out;
}

/**
 * 下发前端的定义列表（desc 为函数时用当前 cfg 求值）。
 * 前端**不再硬编码权益清单**，一律拿这个渲染。
 */
function listBenefitDefs(cfg) {
  return [...BENEFITS]
    .sort((a, b) => (a.sort || 99) - (b.sort || 99))
    .map((b) => ({
      key: b.key,
      label: b.label,
      icon: b.icon,
      desc: typeof b.desc === 'function' ? b.desc(cfg) : (b.desc || ''),
    }));
}

module.exports = BENEFITS;
module.exports.BENEFIT_KEYS = BENEFIT_KEYS;
module.exports.BENEFIT = BENEFIT;
module.exports.benefitMeta = benefitMeta;
module.exports.isBenefitKey = isBenefitKey;
module.exports.defaultBenefits = defaultBenefits;
module.exports.normalizeBenefits = normalizeBenefits;
module.exports.listBenefitDefs = listBenefitDefs;
