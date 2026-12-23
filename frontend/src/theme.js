/**
 * 全局 UI 偏好（主题外观）应用模块
 *
 * 偏好持久化在 /api/user-data 顶层字段（与 badges 判定读取的 darkMode/themeColor 等一致）。
 * 壳层挂载时读取一次并应用到 <html>（CSS 变量 + 类名），设置页修改后即时调用 applyTheme 同步。
 */

// 需要持久化与应用的偏好字段
export const PREFS_FIELDS = [
  'darkMode', 'fontSize', 'focusMode', 'themeColor', 'gradientBg',
  'bgMode', 'bgParticle',
  'dailyGoal', 'autoMark', 'studyReminder', 'reminderTime', 'reviewInterval',
  'glassTexture', 'uiOpacity',
  // 主页欢迎区：配色主题 + 自定义倒计时
  'heroTheme', 'countdownTitle', 'countdownDate', 'countdownEnabled',
];

/**
 * 欢迎区配色主题（8 套）
 *
 * 每套声明 light（决定玻璃走亮还是暗）。这不是装饰标记 —— 玻璃底色是**为背景明度调的**：
 * 深色背景上白色 .55 才透得出东西；浅绿/米白底上白色 .55 就是"浅色糊浅色"，玻璃感直接消失。
 * 所以换浅色底必须连玻璃一起换（底色降到 .38、描边提到 .88 靠亮描边勾边）。
 * applyTheme() 据此切 --fz-* 那一族，**不受「界面透明度 / 磨砂质感」滑块影响**。
 *
 * accent 一律取**与站点主题色无关的独立色**：否则换主题色时欢迎区跟着变，
 * 两处互相牵制，用户会以为主题色没生效。
 */
/**
 * 欢迎区 / 背景配色主题（12 套，全部浅色）
 *
 * 2026-11-29 整体重做（用户：「太鲜艳、不柔和，白色太白了」）：
 *   - 参照 public/shared/ds-common.css 里数据结构页的背景做法 —— 多色相浅雾渐变，
 *     明度统一拉到 93% 以上，相邻色相之间柔和过渡，不再是两三个高饱和色的硬拼。
 *   - `from/via/to` 是**欢迎卡**的颜色，比同名背景再提亮 62%（往白里调），
 *     否则卡片和背景同色，整块融在一起看不出边界。
 *   - 默认档（原「白色」）改成背单词页那套浅灰蓝 #eef2f7→#dde5ee，名字改叫「默认」；
 *     仍然是完全不透明的实色，不叠白纱。
 *   - 珊瑚奶整套重做：原来 #E0927C 起手又黄又脏，现在走「杏粉→奶油→象牙」。
 * 12 个 key、数量、VIP 标记、渐变角度都没变，只换色值。
 *
 * 保留原结构：浅底 + 墨色字 + 三团内光；accent 仍是独立深色，避免和站点主题色耦合。
 * 渐变方向沿用原图：薄绿→天蓝 45deg、柠黄→蜜桃粉 180deg，其余 135deg（默认档 150deg）。
 *
 * 每套声明 light（决定玻璃走亮还是暗）：玻璃底色是**为背景明度**调的 ——
 * 浅底上白色 .55 就是"浅色糊浅色"，玻璃感直接消失；
 * 所以浅色系玻璃要把底色降到 .38、描边提到 .88 靠亮描边勾边（见 base.css 的 html.hero-light）。
 * 这一组**不受「界面透明度 / 磨砂质感」滑块影响**。
 *
 * accent 一律取**与站点主题色无关的独立色**：否则换主题色时欢迎区跟着变，
 * 两处互相牵制，用户会以为主题色没生效。
 */
export const HERO_THEMES = [
  // 默认档：和背单词页同一套浅灰蓝，不叠白纱、不透明。
  // ⛔ 欢迎卡（from/via/to）**只比背景提亮 20%**：2026-11-29 提到 62% 时卡片几乎全白、
  //    渐变整块消失（用户：「欢迎卡改的太多了」）。提一点点就够分层，别再大幅往白里调。
  { key: 'white', name: '默认', light: true, angle: '150deg',
    from: '#f1f5f9', via: '#ebf0f5', to: '#e4eaf1',
    accent: '#5b7c99', text: '#1f2933', sub: 'rgba(31,41,51,.55)',
    glow: ['rgba(255,255,255,.9)', 'rgba(148,163,184,.12)', 'rgba(203,213,225,.14)'],
    bg: 'linear-gradient(150deg,#eef2f7 0%,#e6ecf3 45%,#dde5ee 100%)',
    blob: ['#e8eef6', '#e2e9f1', '#d7e0ea'],
  },
  // 蓝青：蓝 → 薄荷 → 青。首尾拉开明度（浅雾蓝 → 浅青），不然整条看不出渐变
  { key: 'sky', name: '蓝青', light: true,
    from: '#e3efff', via: '#e9f7f5', to: '#ebf3fd',
    accent: 'hsl(210, 74%, 28%)', text: 'hsl(210, 26%, 12%)', sub: 'hsla(210, 24%, 12%, 0.62)',
    glow: ['rgba(255,255,255,.85)', 'rgba(137,179,253,.14)', 'rgba(107,196,206,.12)'],
    bg: 'linear-gradient(135deg,#dcebff 0%,#e4f5f3 36%,#dbeef4 70%,#e6f0fc 100%)',
    blob: ['#cfe4ff', '#c9efe9', '#cbe7f0'],
  },
  // 紫粉：紫 → 粉 → 奶白（170deg）
  { key: 'rainbow', name: '紫粉', vip: true, light: true, angle: '170deg',
    from: '#ede8fc', via: '#faedf2', to: '#fdf5f3',
    accent: 'hsl(340, 74%, 28%)', text: 'hsl(340, 26%, 12%)', sub: 'hsla(340, 24%, 12%, 0.62)',
    glow: ['rgba(255,255,255,.85)', 'rgba(184,168,240,.14)', 'rgba(240,200,212,.14)'],
    bg: 'linear-gradient(170deg,#e8e2fb 0%,#f2e6f6 40%,#f9e9ef 70%,#fdf3f0 100%)',
    blob: ['#ddd4f6', '#f2dbe8', '#f8eae6'],
  },
  // 香芋黄：薰衣草 → 奶白 → 柠黄（165deg）
  { key: 'mauve', name: '香芋黄', vip: true, light: true, angle: '165deg',
    from: '#ece7fb', via: '#fbf2e6', to: '#fcf4dd',
    accent: 'hsl(285, 47.5%, 28%)', text: 'hsl(285, 26%, 12%)', sub: 'hsla(285, 24%, 12%, 0.62)',
    glow: ['rgba(255,255,255,.85)', 'rgba(203,190,244,.14)', 'rgba(243,226,178,.14)'],
    bg: 'linear-gradient(165deg,#e7e1fa 0%,#f2e8ee 40%,#faefe0 70%,#fbf1d4 100%)',
    blob: ['#ddd5f5', '#f6e8de', '#f6ebc4'],
  },
  // 珊瑚奶（2026-11-29 重做）：原来 #E0927C 起手又黄又脏，像旧墙漆。
  // 改成「杏粉 → 奶油 → 象牙」的温柔暖调，但要能看出渐变，末段压到 #f7d5c4。
  { key: 'peach', name: '珊瑚奶', vip: true, light: true,
    from: '#f9e9e1', via: '#fdf6f1', to: '#fdf9f5',
    accent: 'hsl(18, 74%, 28%)', text: 'hsl(18, 26%, 12%)', sub: 'hsla(18, 24%, 12%, 0.62)',
    glow: ['rgba(255,255,255,.85)', 'rgba(244,196,176,.14)', 'rgba(250,224,212,.14)'],
    bg: 'linear-gradient(135deg,#f8e3da 0%,#fbece5 45%,#fdf4ee 75%,#fdf7f3 100%)',
    blob: ['#f6d5c6', '#fae5da', '#fdf1ea'],
  },
  // 柠蜜：浅柠黄 → 蜜桃粉（180deg）
  { key: 'sunny', name: '柠蜜', vip: true, light: true, angle: '180deg',
    from: '#fcfbe4', via: '#fcedeb', to: '#fbebee',
    accent: 'hsl(40, 74%, 28%)', text: 'hsl(40, 26%, 12%)', sub: 'hsla(40, 24%, 12%, 0.62)',
    glow: ['rgba(255,255,255,.85)', 'rgba(250,246,196,.16)', 'rgba(248,214,219,.14)'],
    bg: 'linear-gradient(180deg,#fbfadd 0%,#fdf3e4 45%,#fbe9e6 78%,#fae6ea 100%)',
    blob: ['#f8f5c9', '#fbe2cf', '#f8d8de'],
  },
  // 薄荷天：薄绿 → 天蓝（45deg）
  { key: 'azure', name: '薄荷天', light: true, angle: '45deg',
    from: '#ebfced', via: '#e3f7f5', to: '#d7edfb',
    accent: 'hsl(188, 72.5%, 28%)', text: 'hsl(188, 26%, 12%)', sub: 'hsla(188, 24%, 12%, 0.62)',
    glow: ['rgba(255,255,255,.85)', 'rgba(191,238,197,.16)', 'rgba(173,214,241,.14)'],
    bg: 'linear-gradient(45deg,#e6fbe9 0%,#ddf4f2 45%,#cfe9fa 100%)',
    blob: ['#d0f5d4', '#cdeef2', '#c3dff7'],
  },
  // 海盐蓝：蓝 → 青 → 淡紫（跨 ~67° 色相，同色系加深看着像纯色）
  { key: 'tiffany', name: '海盐蓝', light: true,
    from: '#e2f0ff', via: '#eaf2fd', to: '#edebfd',
    accent: 'hsl(214, 50%, 28%)', text: 'hsl(214, 26%, 12%)', sub: 'hsla(214, 24%, 12%, 0.62)',
    glow: ['rgba(255,255,255,.85)', 'rgba(196,223,247,.16)', 'rgba(180,208,245,.14)'],
    bg: 'linear-gradient(135deg,#dcecff 0%,#dff3f8 38%,#e6eefb 70%,#e8e5fb 100%)',
    blob: ['#cfe6fb', '#d3ebf7', '#dcd9f5'],
  },
  // 青提绿：嫩芽绿 → 黄绿 → 淡青（跨 ~126°）
  { key: 'mint', name: '青提绿', light: true,
    from: '#e7fbed', via: '#ecf8ee', to: '#e3f4fb',
    accent: 'hsl(158, 65%, 28%)', text: 'hsl(158, 26%, 12%)', sub: 'hsla(158, 24%, 12%, 0.62)',
    glow: ['rgba(255,255,255,.85)', 'rgba(203,236,209,.16)', 'rgba(194,229,200,.14)'],
    bg: 'linear-gradient(135deg,#e2f9e7 0%,#eef9dd 36%,#e7f5e9 68%,#ddf1fa 100%)',
    blob: ['#cbf2d5', '#dff2c8', '#c9e8f6'],
  },
  // 焦糖橙：奶油 → 杏 → 淡粉（跨 ~70°，像晚霞收尾）
  { key: 'lime', name: '焦糖橙', light: true,
    from: '#fdf7ec', via: '#fce9ea', to: '#fae9f2',
    accent: 'hsl(24, 60%, 28%)', text: 'hsl(24, 26%, 12%)', sub: 'hsla(24, 24%, 12%, 0.62)',
    glow: ['rgba(255,255,255,.85)', 'rgba(247,229,205,.16)', 'rgba(244,220,199,.14)'],
    bg: 'linear-gradient(135deg,#fdf5e6 0%,#fbe7d4 40%,#fbe3e4 72%,#f8e3ee 100%)',
    blob: ['#f9e6c9', '#f7cfb9', '#f5cbd9'],
  },
  // 香芋奶：淡紫 → 蓝 → 薄荷（跨 ~90°）
  { key: 'frost', name: '香芋奶', light: true,
    from: '#f2ecfe', via: '#e6f1fc', to: '#e5f7f5',
    accent: 'hsl(255, 30%, 28%)', text: 'hsl(255, 24%, 12%)', sub: 'hsla(255, 22%, 12%, 0.62)',
    glow: ['rgba(255,255,255,.85)', 'rgba(222,211,246,.16)', 'rgba(213,216,244,.14)'],
    bg: 'linear-gradient(135deg,#efe7fd 0%,#e7e9fc 40%,#e1eefb 72%,#dff4f1 100%)',
    blob: ['#dfd2fa', '#d3d9f8', '#cdeae8'],
  },
  // 玫瑰奶（2026-11-29 按用户要求）：直接用 public/shared/ds-common.css 里数据结构页
  // 那套四色相渐变 —— #dfefff 蓝 → #fde4ef 粉 → #e9e4ff 紫 → #dff5ee 薄荷，原样照搬。
  { key: 'sakura', name: '玫瑰奶', vip: true, light: true,
    from: '#e3f1ff', via: '#fde9f2', to: '#e3f7f1',
    accent: 'hsl(340, 42%, 28%)', text: 'hsl(340, 26%, 12%)', sub: 'hsla(340, 24%, 12%, 0.62)',
    glow: ['rgba(255,255,255,.85)', 'rgba(247,213,226,.16)', 'rgba(246,203,219,.14)'],
    bg: 'linear-gradient(135deg,#dfefff 0%,#fde4ef 35%,#e9e4ff 70%,#dff5ee 100%)',
    blob: ['#c9dfff', '#fbcfe2', '#c9ebe0'],
  },
];


/* ==================== VIP 专属外观 ====================
 *
 * 哪些外观项是 VIP 专享，由本条目标记的 `vip: true` 说了算（见 HERO_THEMES）。
 * 判定结果由壳层/设置页通过 `setVipAppearance()` 注入 —— 与 hud/exp.js 的 `setSite()`
 * 同一模式（模块级单例 + 显式 setter），因为 collectPrefs / applyTheme 被调用得太散，
 * 逐个加参数容易漏（漏一处就会出现"某个入口把 VIP 配色渲染出来了"）。
 *
 * ⛔ 不用 localStorage 自己判断：VIP 是服务端权威（可能到期/被撤销），前端只消费 /me 的结果。
 */
let vipAppearanceOn = false;
export function setVipAppearance(on) { vipAppearanceOn = !!on; }
export function isVipAppearanceOn() { return vipAppearanceOn; }
/** 某个欢迎区配色是不是 VIP 专属 */
export function isVipHeroTheme(key) {
  const t = HERO_THEMES.find((x) => x.key === key);
  return !!(t && t.vip);
}

/* ==================== 普通档外观锁定（颜色类强制） ====================
 *
 * 普通用户（非 VIP / 非管理员）的颜色类偏好被**强制**为服务端下发的固定值，
 * 表现为「全白外观 + 中性灰蓝主题色」，且设置页对应项置灰不可改。
 *
 * ⛔ 只锁**颜色**（gradientBg / heroTheme / themeColor）—— 字号、透明度、磨砂等
 *    非颜色偏好仍归用户自己。锁哪些键由服务端 `normalAppearanceLock` 返回决定
 *    （配置在 config/vip.js 的 normalAppearance），前端**不写死清单**。
 *
 * ⚠️ 与 `setVipAppearance()` 同一模式（模块级单例 + 显式 setter）：
 *    `collectPrefs` 被调用得太散，逐个加参数迟早漏一处 → 就会出现
 *    "某个入口把普通用户的彩色背景渲染出来了"。
 * ⚠️ 这一层**不改用户数据** —— 升级成 VIP 后他自己之前的偏好会回来。
 */
let appearanceLock = null; // null = 不锁；对象 = 强制这些键的值
export function setAppearanceLock(lock) {
  appearanceLock = (lock && typeof lock === 'object' && !Array.isArray(lock)) ? lock : null;
}
export function getAppearanceLock() { return appearanceLock; }
/** 某个偏好键是否被锁（设置页用它置灰对应控件） */
export function isPrefLocked(key) {
  return !!(appearanceLock && Object.prototype.hasOwnProperty.call(appearanceLock, key));
}

export const DEFAULT_PREFS = {
  darkMode: false,
  fontSize: 16,
  focusMode: false,
  themeColor: '', // 运行时回落为站点强调色
  // 磨砂档位：0=无 | 1=温和 | 2=强烈（blur 封顶，防越界）
  glassTexture: 2,
  // 界面透明度：30% – 100%；100% = 完全不透明（实色），默认 70 保持通透玻璃观感
  uiOpacity: 70,
  gradientBg: 'sky', // 背景默认：蓝青（12 套主题配色第二套，与欢迎区同名同序）
  bgMode: 'gradient', // 背景模式：gradient | particle（视频壁纸已下线，2026-11-24）
  bgParticle: 'stars', // 选中的粒子背景 key（见 bgWallpaper.js 的 PARTICLE_EFFECTS）
  dailyGoal: 1,
  autoMark: false,
  studyReminder: false,
  reminderTime: '19:00',
  reviewInterval: 3,
  // 欢迎区配色：默认晴空蓝（对齐小程序的主色正蓝 #3b82f6）
  heroTheme: 'sky',
  // 倒计时默认「今年英语四六级」：2026 下半年 CET 笔试 12 月 12 日
  //（教育部考试院 cet.neea.edu.cn 公布；CET 每年 6 月、12 月各考一次）
  countdownTitle: '距英语四六级',
  countdownDate: '2026-12-12',
  countdownEnabled: true,
};

/**
 * 站点默认外观（后台「外观设置」可配，随 /api/site/config 下发）
 *
 * 优先级链：`用户自己的偏好` > `站点默认` > `本文件的 DEFAULT_PREFS`
 *
 * ⛔ 为什么不用 localStorage 自己存一份：默认值必须**实时跟随后台改动**
 *    （后台改了，还没自定义过的用户下次刷新就该看到新默认）。
 *    所以这里只做"本次会话内的注入"，数据由站点配置每次拉取时带下来。
 *
 * ⚠️ 与 `setVipAppearance()` 同一模式（模块级单例 + 显式 setter）：
 *    `collectPrefs` 被调用得太散（AppShell / StandaloneShell / 设置页 / 背单词页），
 *    逐个加参数迟早漏一处 —— 那就会出现"某个入口没吃到站点默认"。
 */
let siteDefaultPrefs = {};
/** 注入站点默认外观；传 null/undefined = 清空（回落代码默认） */
export function setSiteDefaults(d) {
  siteDefaultPrefs = (d && typeof d === 'object' && !Array.isArray(d)) ? d : {};
}
/** 取当前的站点默认外观（只读快照，别改） */
export function getSiteDefaults() { return siteDefaultPrefs; }

/**
 * 从 user-data 中抽取偏好（缺失取默认值），themeColor 为空时回落为站点强调色
 *
 * 三层回落：
 *   1. 用户在 user-data 里的值（`userData[k] !== undefined`）
 *   2. 站点默认（后台配的，`siteDefaultPrefs[k]`）
 *   3. 代码默认（`DEFAULT_PREFS[k]`）
 *
 * @param {object|null} userData
 * @param {string} accent 站点强调色
 */
export function collectPrefs(userData, accent = '#3b82f6') {
  const prefs = {};
  for (const k of PREFS_FIELDS) {
    if (userData && userData[k] !== undefined) {
      prefs[k] = userData[k];
    } else if (siteDefaultPrefs[k] !== undefined) {
      prefs[k] = siteDefaultPrefs[k];
    } else {
      prefs[k] = DEFAULT_PREFS[k];
    }
  }
  // ⚠️ themeColor 是唯一有"空串=未设置"语义的字段：用户存了空串要当没设置处理，
  //    所以这里不能只判 undefined（否则空串会盖掉站点默认和站点强调色）。
  if (!prefs.themeColor) {
    prefs.themeColor = siteDefaultPrefs.themeColor || accent;
  }
  // 视频壁纸已下线（2026-11-24）→ 老用户的 bgMode:'video' 平滑迁移到 'particle'
  // 不清库、只在读取时收敛：这样旧数据不会让背景层进入"既非渐变也非粒子"的死状态。
  if (prefs.bgMode === 'video') prefs.bgMode = 'particle';
  if (!prefs.bgParticle) prefs.bgParticle = DEFAULT_PREFS.bgParticle;
  // VIP 专属欢迎区配色：当前档位用不了就**回落到默认**。
  // 这是唯一的收敛点（所有 applyTheme 调用方都先走 collectPrefs），所以设置页高亮的项
  // 与真正渲染出来的项必然一致。
  // ⚠️ 只改这一份返回值，**不清用户数据** —— 重新成为 VIP 时他自己会回来。
  if (!vipAppearanceOn && isVipHeroTheme(prefs.heroTheme)) {
    prefs.heroTheme = DEFAULT_PREFS.heroTheme;
  }
  // 普通档外观锁定（颜色类强制）：服务端下发锁对象时，**直接覆盖**这三类颜色偏好。
  // ⛔ 放在最后一步 —— 它必须盖住"用户自定义"和"站点默认"两层，否则普通用户仍能改出彩色。
  // ⚠️ 同样只改返回值，不动用户数据；升级 VIP 后 setAppearanceLock(null) 即恢复。
  if (appearanceLock) {
    for (const k of Object.keys(appearanceLock)) {
      if (PREFS_FIELDS.includes(k) && appearanceLock[k] !== undefined && appearanceLock[k] !== null) {
        prefs[k] = appearanceLock[k];
      }
    }
  }
  return prefs;
}

// 将偏好里属于「偏好字段」的子集打回对象，便于与 user-data 合并写回
export function mergePrefs(obj, prefs) {
  for (const k of PREFS_FIELDS) obj[k] = prefs[k];
  return obj;
}

// 当前支持的渐变背景 key 列表（展示用）
// 色系配额：每个色系最多 2 个，避免设置页里"看着都一样"。
// 白（white）单独一档，给不喜欢彩色的人。
/**
 * 站点默认主题色。与 base.css 的 `--accent` 保持一致，改一处要同时改两处。
 * 靛蓝：延续全站「蓝紫主导 + 蓝紫相阴影」的设计语言。
 */
export const DEFAULT_ACCENT = '#4338ca';

/**
 * 主题色候选（设置页 → 外观 → 第一项「主题颜色」）
 *
 * 挑选依据（2026-10-03 重做，旧版 5 色全部达不到无障碍标准）：
 *  ① **全部 ≥ 4.5:1**（WCAG AA 正文标准）。旧版的 amber-500 只有 2.15:1、
 *     emerald-500 只有 2.54:1 —— 按钮上的白字都看不清。
 *  ② **色相 26°–345° 均匀铺开**，暖 / 冷 / 中间色都有，不会给用户"清一色蓝"的错觉。
 *     旧版的 #6366f1(239°) 与 #3b82f6(217°) 色相只差 22°，等于让用户在同一个颜色里选。
 *  ③ **明度统一压在 24%–51%**，视觉重量一致，不会某个色显得更重。
 *  ④ 与语义色 success / warning / danger / info 拉开（它们只用在 dashboard，
 *     与主题色的交互场景基本不重叠）。
 */
export const THEME_COLORS = [
  { key: 'indigo', name: '靛蓝', hex: '#4338ca' },
  { key: 'violet', name: '紫罗兰', hex: '#6d28d9' },
  { key: 'sky', name: '湖蓝', hex: '#0369a1' },
  { key: 'green', name: '松绿', hex: '#047857' },
  { key: 'olive', name: '橄榄', hex: '#4d6b26' },
  { key: 'amber', name: '琥珀', hex: '#b45309' },
  { key: 'rose', name: '玫红', hex: '#be123c' },
];

/** #abc / #aabbcc → "r, g, b"（用于 --accent-rgb；容错回落到默认靛蓝） */
export function hexToRgb(hex) {
  let h = String(hex || '').trim().replace(/^#/, '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (h.length !== 6 || /[^0-9a-f]/i.test(h)) {
    const n = parseInt(DEFAULT_ACCENT.slice(1), 16);
    return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
  }
  const n = parseInt(h, 16);
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}

export const GRADIENTS = [
  { key: 'white', label: '默认' },
  { key: 'sky', label: '蓝青' },
  { key: 'rainbow', label: '紫粉' },
  { key: 'mauve', label: '香芋黄' },
  { key: 'peach', label: '珊瑚奶' },
  { key: 'sunny', label: '柠蜜' },
  { key: 'azure', label: '薄荷天' },
  { key: 'tiffany', label: '海盐蓝' },
  { key: 'mint', label: '青提绿' },
  { key: 'lime', label: '焦糖橙' },
  { key: 'frost', label: '香芋奶' },
  { key: 'sakura', label: '玫瑰奶' },
];

// 已下线但存量用户库里可能还存着的 key → 回落到哪个。
// ⚠️ 极光(aurora)、午夜(midnight) 已按需求下线。不能只从 GRADIENTS 里删掉就算完：
// 库里的旧值依然会被 applyTheme 取出来，若此时不映射到任何有效 key，
// root 上就不会加任何 bg-* 类 → 这些用户背景直接变成默认灰白（等于坏掉）。
// 所以这里显式回落，别依赖「不匹配就什么都不加」。
//
// 另：旧版的 sunset(暖橙) / forest(绿) / lake(青) / peach(蜜桃) / none(无)
// 也一并保底 —— 尽量映射到**近色系的新配色**，而不是统统回落到蓝，
// 否则选了暖色的老用户会发现"我选的暖色变成了蓝色"，属于静默改用户选择。
const LEGACY_BG_FALLBACK = {
  dusk: 'sky',       // 暮色蓝 → 蓝青
  ocean: 'azure',    // 晴空(旧) → 薄荷天
  lilac: 'mauve',    // 藕紫(旧) → 香芋黄
  sakura: 'sakura',  // 樱粉 → 紫粉
  mint: 'mint',      // 薄荷 → 青提绿
  sand: 'sunny',     // 暖砂 → 柠蜜
  mist: 'white',     // 雾灰 → 白色（霜白已改为香芋奶，不再接灰）
  aurora: 'sky',     // 极光(下线) → 蓝青
  sunset: 'peach',   // 日落 → 珊瑚奶
  forest: 'mint',    // 森林 → 青提绿
  lake: 'azure',     // 湖光 → 薄荷天
  peach: 'peach',    // 蜜桃 → 珊瑚奶
  none: 'white',     // 旧「无」→ 白色
  midnight: 'sky',   // 午夜(下线) → 蓝青
};

// 解析背景 key：无效/下线 → 回落到默认（保证永远有一个有效背景）
export function resolveBgKey(key) {
  if (GRADIENTS.some((g) => g.key === key)) return key;
  return LEGACY_BG_FALLBACK[key] || DEFAULT_PREFS.gradientBg;
}

/**
 * 首屏外观缓存 —— 只治「背景闪一下」，**不是数据源**
 *
 * 现象（2026-11-04 用户报「背景颜色会跳转」）：背景色由 /api/user-data 决定，
 * 而它是异步的。首屏只能先用 base.css 的默认靛蓝渐变，等数据回来再换成用户选的
 * 色板 —— 实测一次加载里背景跳两次（白 → 靛蓝 → 目标色，约 1.3 秒）。
 *
 * 做法：applyTheme 每次把**已经 resolveBgKey 归一化过的**色板 key 写进 localStorage；
 * index.html / vocabulary.html 里的内联脚本在首屏绘制前读它、先贴上同一个类名，
 * 服务端数据到了再由 applyTheme 覆盖（值相同则完全看不出变化）。
 * 存归一化后的 key 是关键：库里可能是下线的 aurora，内联脚本没法做回落映射。
 *
 * ⛔ 这里只存视觉字段（色板 + 主题色），且只用于首屏兜底。
 *    绝不能拿它判断 VIP / 权益 / 站点默认值 —— 那些必须实时跟随后台
 *    （见本文件 140 / 207 行：VIP 是服务端权威，默认值要跟随后台改动）。
 * ⛔ 改这个 key 名要同步 index.html、vocabulary.html 两处内联脚本。
 */
export const APPEARANCE_CACHE_KEY = 'cstudy:appearance';

function cacheAppearance(bgKey, accent) {
  try {
    window.localStorage.setItem(
      APPEARANCE_CACHE_KEY,
      JSON.stringify({ bg: bgKey, accent, at: Date.now() }),
    );
  } catch (_) {
    /* 隐私模式 / 配额满：静默降级，最多首屏再跳一次，不影响功能 */
  }
}

const BG_CLASS_PREFIX = 'bg-';
const GRADIENT_CLASSES = GRADIENTS.map((g) => BG_CLASS_PREFIX + g.key);const HERO_CLASS_PREFIX = 'hero-';
const HERO_CLASSES = HERO_THEMES.map((t) => HERO_CLASS_PREFIX + t.key);
// 库里可能存着已下线 / 改过名的 hero-* key（同 GRADIENTS 的道理）。
// 不显式回落的话，不匹配的 key 一个类都加不上 → 欢迎区退回 CSS 默认那套。
// ⚠️ 第一版只有 3 套亮色，key 是 wechat/paper/cream；换到 10 套新配色后
// 这些 key 全下线了，必须逐个映射到最接近的色相，否则老用户回来欢迎区整个失效。
const LEGACY_HERO_FALLBACK = {
  wechat: 'mint',    // 旧「微信绿」→ 薄荷
  paper: 'white',    // 旧「素白」→ 白色
  cream: 'sunny',    // 旧「奶油」→ 暖阳
  dusk: 'sky',       // 旧深色「黄昏」→ 晴空蓝
  midnight: 'azure', // 午夜 → 天青
  ink: 'white',      // 墨 → 白色
  plum: 'mauve',     // 梅紫 → 香芋黄
  forest: 'mint',    // 森林 → 青提绿
  ocean: 'azure',    // 海盐青(旧) → 薄荷天
  lavender: 'mauve', // 薰衣草 → 香芋黄
  rose: 'sakura',    // 玫瑰灰 → 紫粉
  slate: 'white',    // 石墨 → 白色
};

export function resolveHeroKey(key) {
  const hit = HERO_THEMES.find((t) => t.key === key);
  if (hit) {
    // VIP 专属项在当前档位下不可用 → 回落默认，别让 root 上一个 hero-* 类都加不上（欢迎区会整个失效）
    if (hit.vip && !vipAppearanceOn) return DEFAULT_PREFS.heroTheme;
    return hit.key;
  }
  return LEGACY_HERO_FALLBACK[key] || DEFAULT_PREFS.heroTheme;
}

/**
 * 把偏好应用到 <html>：CSS 变量、深色/专注类名、渐变背景类名
 */
export function applyTheme(prefs) {
  const root = document.documentElement;
  const p = { ...DEFAULT_PREFS, ...prefs };
  const accent = p.themeColor || DEFAULT_ACCENT;
  root.style.setProperty('--accent', accent);
  // 🔴 --accent-rgb 必须跟着一起换。CSS 里所有 hover 底色 / 选中态 / 输入框聚焦光圈 /
  //    玻璃辉光 / 滚动条 / 头像菜单高亮都写成 rgba(var(--accent-rgb), …)，
  //    不同步的话，换主题色后界面会变成"一半新色、一半旧靛蓝"。
  root.style.setProperty('--accent-rgb', hexToRgb(accent));
  // 字号：用户未自定义（默认值）时不写内联 --font-size，
  // 交给 base.css 的媒体查询实现「桌面 16px / 移动端 18px」；自定义过才显式覆盖
  const fs = Number(p.fontSize) || DEFAULT_PREFS.fontSize;
  if (fs === DEFAULT_PREFS.fontSize) root.style.removeProperty('--font-size');
  else root.style.setProperty('--font-size', fs + 'px');
  // 深色模式已移除：强制 <html> 不带 dark class，应用恒为亮色
  root.classList.remove('dark');
  root.classList.toggle('focus', !!p.focusMode);
  // 渐变背景：只保留当前选中的 bg-* 类
  // ⚠️ 必须走 resolveBgKey —— 库里可能存着已下线的 key（极光 aurora）和
  // 旧版遗留的 'none'。直接 GRADIENT_CLASSES.includes() 判断的话，
  // 这些用户一个类都加不上 → 背景整个失效（变成 html 的默认底色）。
  GRADIENT_CLASSES.forEach((c) => root.classList.remove(c));
  const bgKey = resolveBgKey(p.gradientBg);
  root.classList.add(BG_CLASS_PREFIX + bgKey);
  // 记下这次生效的色板，供下次首屏先贴（消除"白 → 靛蓝 → 目标色"的跳变）
  cacheAppearance(bgKey, accent);
  // 色斑开关：粒子/视频壁纸模式有自己的遮罩层，不叠色斑（否则画面被糊两遍）
  root.classList.toggle('has-blob-bg', p.bgMode !== 'particle' && p.bgMode !== 'video');
  // 玻璃质感：磨砂档位 → --glass-blur*
  //
  // ⚠️ 2026-11-23 修「三档看不出区别」：档位以前**只**写 --glass-blur / -strong，
  //    而顶栏、侧栏、HUD（整块页面里最显眼的玻璃面）用的是 --fz-blur ——
  //    那个变量只在 base.css 写死，从来不跟档位走。于是调到「无」和「强烈」，
  //    肉眼几乎只有几张小卡片在变。现在 --fz-blur 一并跟随，并把三档差距拉大。
  const blurMap = { 0: 'blur(0px) saturate(100%)', 1: 'blur(12px) saturate(160%)', 2: 'blur(30px) saturate(190%)' };
  const strongMap = { 0: 'blur(0px) saturate(100%)', 1: 'blur(18px) saturate(170%)', 2: 'blur(40px) saturate(200%)' };
  const fzMap = { 0: 'blur(0px) saturate(100%)', 1: 'blur(11px) saturate(140%)', 2: 'blur(26px) saturate(160%)' };
  // 粒子背景下强制「清晰」（无磨砂）：粒子本身是画面主体，再糊一层磨砂等于把它擦掉，
  // 也正好对上「实际观感要和设置页预览一致」。切回渐变背景时自动恢复用户原档位（不改存储值）。
  const g = p.bgMode === 'particle' ? '0' : String(p.glassTexture ?? 2);
  const blur = blurMap[g] || blurMap[2];
  const strong = strongMap[g] || strongMap[2];
  root.style.setProperty('--glass-blur', blur);
  root.style.setProperty('--glass-blur-strong', strong);
  root.style.setProperty('--fz-blur', fzMap[g] || fzMap[2]);
  // 界面透明度：100% = 完全不透明（实色），数值越低越透（下限 30%）
  // 粒子背景下**强制锁 30%**（和磨砂一样不可调）：粒子是画面主体，玻璃留 30% 才透得出来。
  // 默认配色（white / 「默认」）下**强制锁 100%**：那套背景是浅灰蓝纸白，
  //   玻璃一透就和背景糊成一片，整页发灰没层次（用户 2026-11-29：「默认颜色时锁定 100%」）。
  // 两者都不改用户存储值 —— 切回别的配色/渐变背景立刻恢复他自己的档位。
  const lockOpaque = bgKey === 'white';
  const opacity = p.bgMode === 'particle'
    ? 0.3
    : lockOpaque
      ? 1
      : Math.max(0.3, Math.min(1, Number(p.uiOpacity) / 100 || 1));
  // 深色已移除：玻璃底色恒为亮色
  const base = [255, 255, 255];
  const a = opacity.toFixed(3);
  // 覆盖所有玻璃面板 + 通用表面 + 输入框背景，保证拖动时全站同步
  const faces = ['--glass-bg', '--glass-bg-strong', '--glass-bg-topbar', '--glass-bg-sidebar', '--glass-bg-panel', '--surface', '--input-bg'];
  for (const key of faces) {
    root.style.setProperty(key, `rgba(${base[0]}, ${base[1]}, ${base[2]}, ${a})`);
  }
  // 浮层（头像下拉、弹窗、Toast、悬浮按钮）不跟随滑块下调：
  // 它们压在正文上，alpha 跟着降到 0.3 会让底下的字透上来、文字彻底不可读。
  // 规则 = 滑块值与 0.86 取较大者 → 用户调高到 100% 时浮层也跟着变实色。
  const overlayA = Math.max(opacity, 0.86).toFixed(3);
  root.style.setProperty('--glass-overlay-bg', `rgba(${base[0]}, ${base[1]}, ${base[2]}, ${overlayA})`);
  // 浮层磨砂跟随「磨砂质感」档位，但用 strong 档（模糊更厚，透底更少）
  root.style.setProperty('--glass-overlay-blur', strong);
  root.style.setProperty('--glass-alpha', String(opacity));

  // ===== 欢迎区配色 =====
  // 只保留当前选中的 hero-* 类
  HERO_CLASSES.forEach((c) => root.classList.remove(c));
  const heroKey = resolveHeroKey(p.heroTheme);
  const hero = HERO_THEMES.find((t) => t.key === heroKey);
  root.classList.add(HERO_CLASS_PREFIX + heroKey);
  // 配色值写进 CSS 变量：欢迎区样式只读变量，不写死任何颜色。
  // 这样加新配色只改这里一处，home.css 一行不用动。
  root.style.setProperty('--hero-from', hero.from);
  root.style.setProperty('--hero-via', hero.via);
  root.style.setProperty('--hero-to', hero.to);
  // 欢迎区渐变角度也要跟着参考图走：有些是竖向（柠蜜/紫粉/香芋黄），有些是 45deg（薄荷天）
  root.style.setProperty('--hero-angle', hero.angle || '135deg');
  root.style.setProperty('--hero-accent', hero.accent);
  root.style.setProperty('--hero-text', hero.text);
  root.style.setProperty('--hero-sub', hero.sub);
  // 三团内光：小程序说「靠亮度差而不是色相撑层次」，每套 glow 辅色不同，
  // 所以由配色注入而不是写死一套。缺失时回落到 sky 的值（保证不出现 transparent 空洞）。
  const glow = hero.glow || HERO_THEMES[0].glow;
  root.style.setProperty('--hero-glow-1', glow[0]);
  root.style.setProperty('--hero-glow-2', glow[1]);
  root.style.setProperty('--hero-glow-3', glow[2]);
  // light 标记落到 <html>，供 CSS 切玻璃参数用（CSS 拿不到 JS 的对象字段）
  root.classList.toggle('hero-light', !!hero.light);
}