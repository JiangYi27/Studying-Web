/**
 * 全局动态粒子背景控制（视频壁纸已下线，2026-11-24 改为粒子背景）
 *
 * 2026-11-26：背景 iframe 改为**模块自己创建、常驻 document.body**。
 * 登录页过渡视频播放期间调用 prewarmParticleBackground() 就开始加载它，
 * 进入主页后 applyBackground() 复用同一个 iframe（只 postMessage 切效果），
 * 不再重新 load → 省掉冷启动，也就不会在进主页时闪旧画面/淡入很久。
 *
 * ⛔ iframe 不能在 Vue 模板里被销毁重建；AppShell 不再渲染这两个节点。
 */
export const PARTICLE_EFFECTS = [
  { key: 'stars',   name: '星空连线', ic: '✧', light: false, poster: '/image/bg-cards/fx0.png', tag: '3D', desc: '深蓝夜空繁星自动旋转，鼠标划过产生漩涡' },
  { key: 'snow',    name: '飘雪',     ic: '❄', light: false, poster: '/image/bg-cards/fx1.png', tag: '3D', desc: '重力与风驱动落雪，落地重生、白→淡蓝渐变' },
  { key: 'bubble',  name: '气泡',     ic: '◌', light: true,  poster: '/image/bg-cards/fx2.png', tag: '3D', desc: '青蓝气泡缓缓上浮，浅色通透不压正文' },
  { key: 'firefly', name: '萤火虫',   ic: '✺', light: false, poster: '/image/bg-cards/fx3.png', tag: '2D', desc: '黄绿萤火呼吸闪烁、鼠标吸引，点击惊散' },
  { key: 'rain',    name: '矩阵雨',   ic: '⌗', light: false, poster: '/image/bg-cards/fx4.png', tag: '2D', desc: '亮绿字符长尾下落、偶尔跳字，半透明余辉' },
  { key: 'wave',    name: '波纹网格', ic: '▦', light: true,  poster: '/image/bg-cards/fx5.png', tag: '2D', desc: '紫色点阵随双正弦波起伏，节奏很慢' },
];

const PREVIEW_URL = '/动态背景预览.html';
let currentIndex = -1;
let currentFx = '';
let currentMode = '';
let frameReady = false;
let layerCreated = false;
let prewarmRequested = false;

function element(id) {
  return typeof document !== 'undefined' ? document.getElementById(id) : null;
}

/**
 * 创建 body 级常驻背景层。登录页预热与主页显示用的是同一个 iframe，
 * ⛔ 不要把它移回 AppShell 模板（组件卸载会销毁节点，预热就白做了）。
 */
function ensureLayer() {
  if (layerCreated || typeof document === 'undefined' || !document.body) return element('shellBgParticle');
  layerCreated = true;
  const layer = document.createElement('div');
  layer.id = 'shellBgLayer';
  layer.setAttribute('aria-hidden', 'true');
  const frame = document.createElement('iframe');
  frame.id = 'shellBgParticle';
  frame.className = 'shell-bg';
  frame.title = '动态背景';
  frame.scrolling = 'no';
  frame.setAttribute('allow', 'autoplay');
  frame.style.opacity = '0';
  frame.addEventListener('load', onParticleFrameLoad);
  const overlay = document.createElement('div');
  overlay.id = 'shellBgOverlay';
  overlay.style.display = 'none';
  layer.appendChild(frame);
  layer.appendChild(overlay);
  document.body.appendChild(layer);
  return frame;
}

/** 目标效果已上屏后再淡入；切回粒子但 iframe 早已 load 时也要走这里 */
function scheduleReveal(frame) {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (currentMode === 'particle' && frameReady === false) {
      frameReady = true;
      frame.style.opacity = '1';
    }
  }));
}

/** 由效果 key 得到在预览页里的序号 */
export function effectIndex(key) {
  const i = PARTICLE_EFFECTS.findIndex((e) => e.key === key);
  return i < 0 ? 0 : i;
}

/** 发消息给 iframe（iframe 内 ui-hybrid.js 监听 message 切换效果） */
function postToFrame(frame, data) {
  try { frame.contentWindow && frame.contentWindow.postMessage(data, '*'); } catch (_) {}
}

/**
 * 把主文档鼠标坐标转发给背景 iframe。
 * 为什么需要：背景 iframe 是 pointer-events:none（不能拦截页面点击/滚动），
 * 所以帧内永远收不到 mousemove —— 粒子「鼠标漩涡 / 吸引」这类交互在网站上就不触发，
 * 而设置页预览里却会跟着动，这正是「实际效果和预览差很多」的一半原因。
 * 用 rAF 节流，只在粒子模式发，开销可忽略。
 */
let pointerBound = false;
function bindPointerForward() {
  if (pointerBound || typeof document === 'undefined') return;
  pointerBound = true;
  let raf = 0, lx = 0, ly = 0;
  const send = () => {
    raf = 0;
    const f = element('shellBgParticle');
    if (f && currentMode === 'particle') {
      postToFrame(f, { type: 'mouse', x: lx, y: ly, w: window.innerWidth, h: window.innerHeight });
    }
  };
  document.addEventListener('mousemove', (e) => {
    if (currentMode !== 'particle') return;
    lx = e.clientX; ly = e.clientY;
    if (!raf) raf = requestAnimationFrame(send);
  }, { passive: true });
  document.addEventListener('mouseleave', () => {
    const f = element('shellBgParticle');
    if (f && currentMode === 'particle') postToFrame(f, { type: 'mouseleave' });
  });
}

/**
 * 按偏好同步全局粒子背景（无副作用安全调用）
 * @param {object} prefs 至少含 bgMode / bgParticle
 */
export function applyBackground(prefs = {}) {
  const p = prefs || {};
  const frame = ensureLayer();
  const overlay = element('shellBgOverlay');
  const mode = p.bgMode || 'gradient';
  const fxKey = p.bgParticle || PARTICLE_EFFECTS[0].key;
  const idx = effectIndex(fxKey);
  const eff = PARTICLE_EFFECTS[idx];

  // 明度类：深色效果 → 全站白字；浅色效果 → 维持亮色
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    const dark = mode === 'particle' && !eff.light;
    root.classList.toggle('particle-dark', dark);
    root.classList.toggle('particle-light', mode === 'particle' && !!eff.light);
    // 2026-12-04：试卷是独立静态页，拿不到主站挂在 <html> 上的 particle-dark。
    // 这里把「是否粒子暗色」写进首屏缓存，choice/fill 读取后自己挂 .exam-dark，
    // 保证从主站点进试卷时是同一套明暗（只写视觉字段，不参与任何权益/权限判定）。
    try {
      window.localStorage.setItem('cstudy:bgmode', JSON.stringify({ mode, fx: fxKey, light: !!eff.light }));
    } catch (e) {
      window.localStorage.removeItem('cstudy:bgmode'); /* 隐私模式：静态页按亮色走 */
    }
    // theme.js 把 --surface/--glass-bg* 内联写成白色（跟随透明度滑块），会盖过 CSS 变量。
    // 深色效果必须在 JS 层把这几个"面板底色"改暗，否则白字压白卡=看不见。
    // 切回浅色/渐变时移除内联，交还 theme.js 的亮色值。
    // theme.js 已把 --glass-alpha 写成 0.3~1 的数值，这里沿用同一个不透明度，
    // 这样「界面透明度」滑块在粒子背景下依然有效。
    const alpha = (() => {
      const v = parseFloat(getComputedStyle(root).getPropertyValue('--glass-alpha'));
      return Number.isFinite(v) ? Math.max(0.3, Math.min(1, v)) : 0.7;
    })();
    const a = alpha.toFixed(3);
    // 主面板/卡片严格跟随 alpha（粒子下 = 0.30，用户要求锁死，就是为了透出粒子）。
    // 只有浮层（下拉/弹窗）-strong/-panel 与输入框保留高不透明保底 ——
    // 它们压着文字，30% 会让内容彻底读不了，且不参与"观感一致"这件事。
    if (dark) {
      root.style.setProperty('--surface', `rgba(16, 23, 40, ${a})`);
      root.style.setProperty('--glass-bg', `rgba(14, 20, 36, ${a})`);
      root.style.setProperty('--glass-bg-topbar', `rgba(10, 15, 28, ${a})`);
      root.style.setProperty('--glass-bg-sidebar', `rgba(10, 15, 28, ${a})`);
      root.style.setProperty('--glass-bg-strong', `rgba(12, 18, 32, ${Math.max(alpha, 0.84).toFixed(3)})`);
      root.style.setProperty('--glass-bg-panel', `rgba(10, 15, 28, ${Math.max(alpha, 0.86).toFixed(3)})`);
      root.style.setProperty('--input-bg', `rgba(10, 15, 28, ${Math.max(alpha, 0.78).toFixed(3)})`);
      root.style.setProperty('--glass-overlay-bg', `rgba(10, 15, 28, ${Math.max(alpha, 0.86).toFixed(3)})`);
    } else {
      // ⛔ 不能只 removeProperty —— theme.js 刚把亮色值内联写在这些 key 上，
      // 删掉等于把「界面透明度」一起删了（玻璃退回 CSS 默认值）。
      // 这里按同一个 alpha 写回亮色，与 theme.js 的口径一致。
      ['--glass-bg', '--glass-bg-topbar', '--glass-bg-sidebar', '--surface']
        .forEach((k) => root.style.setProperty(k, `rgba(255, 255, 255, ${a})`));
      root.style.setProperty('--glass-bg-strong', `rgba(255, 255, 255, ${Math.max(alpha, 0.84).toFixed(3)})`);
      root.style.setProperty('--glass-bg-panel', `rgba(255, 255, 255, ${Math.max(alpha, 0.86).toFixed(3)})`);
      root.style.setProperty('--input-bg', `rgba(255, 255, 255, ${Math.max(alpha, 0.78).toFixed(3)})`);
      root.style.setProperty('--glass-overlay-bg', `rgba(255, 255, 255, ${Math.max(alpha, 0.86).toFixed(3)})`);
    }
  }

  if (mode === 'particle' && frame) {
    bindPointerForward();
    // 首次启用：载 iframe（只载一次，切换效果走 postMessage）
    const wantSrc = PREVIEW_URL + '?bare=1&fx=' + idx;
    if (frame.dataset.src !== PREVIEW_URL) {
      frame.dataset.src = PREVIEW_URL;
      // ⛔ 新载/重载时先隐藏：iframe 内的 3D 引擎初始化时先按 PRESETS[0]（星空）
      //    build+渲染，ui-hybrid 随后才 go(fx) 切到目标效果 —— 直接显示就会闪一下星空
      //    （或上一次的旧效果）。等 onload 里把 fx 补发、渲染一帧后再淡入，见 onParticleFrameLoad。
      frameReady = false;
      frame.style.opacity = '0';
      frame.src = wantSrc;
      currentIndex = -1; // src 改变会重置 iframe 内部状态
    }
    frame.style.display = 'block';
    if (overlay) overlay.style.display = 'block';
    // 预热过的 iframe 可能已经 load 完 —— 之后不会再触发 load/onParticleFrameLoad，
    // 所以这里切完效果要主动安排淡入；没 load 完的交给 onload 补发+淡入。
    const alreadyLoaded = frame.dataset.loaded === '1';
    const needReveal = alreadyLoaded && !frameReady;
    if (currentIndex !== idx) {
      postToFrame(frame, { type: 'fx', index: idx });
      currentIndex = idx;
    }
    // 预热期间 iframe 可能被暂停（用户最终选了渐变），回到粒子时恢复播放
    if (alreadyLoaded) postToFrame(frame, { type: 'pause', value: false });
    if (needReveal) scheduleReveal(frame);
  } else if (frame) {
    frame.style.display = 'none';
    if (overlay) overlay.style.display = 'none';
    // 背景层常驻 body：不显示时暂停帧内引擎，省下不必要的渲染开销
    postToFrame(frame, { type: 'pause', value: true });
    currentIndex = -1;
    frameReady = false;
  }
  currentFx = fxKey;
  currentMode = mode;
}

/**
 * iframe 加载完成：补发当前效果，并在目标效果真正渲染出一帧后再淡入。
 * ⚠️ 不能一 onload 就 opacity=1：帧内引擎初始化先按默认星空 build+渲染，
 *    ui-hybrid 的 go(fx) 紧接着才切。双 rAF 后切好的那一帧已经上屏，
 *    用户就看不到默认星空/上一次的旧画面了。
 */
export function onParticleFrameLoad() {
  const frame = element('shellBgParticle');
  if (!frame) return;
  frame.dataset.loaded = '1';
  if (currentMode === 'particle' && currentIndex >= 0) {
    postToFrame(frame, { type: 'fx', index: currentIndex });
    scheduleReveal(frame);
  } else {
    // 预热完用户还没进主页（或最终是渐变背景）：先别空转渲染
    postToFrame(frame, { type: 'pause', value: true });
  }
}

/**
 * 登录过渡视频期间预热背景 iframe。
 * 只创建节点 + 开始加载，不改主题类/CSS 变量、不显示 —— 登录页仍是视频/海报背景。
 * 进入主页后 applyBackground() 会复用同一个 iframe，只切效果不重新 load。
 * ⛔ 手机跳过过渡视频，不预热；省流量/2G/后台页同样跳过，别白下 655KB 引擎。
 */
export function prewarmParticleBackground() {
  if (typeof window === 'undefined' || prewarmRequested || !document.body) return;
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  if (conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ''))) return;
  if (document.visibilityState !== 'visible') return;
  const frame = ensureLayer();
  if (!frame || frame.dataset.src === PREVIEW_URL) return;
  prewarmRequested = true;
  frame.dataset.src = PREVIEW_URL;
  frame.style.opacity = '0';
  // ⚠️ 必须保持 display:block —— CSS 默认 display:none 会让 iframe 视口变成 0×0，
  //    帧内引擎按零尺寸初始化；透明靠 opacity，不靠 display（pointer-events 已关）。
  frame.style.display = 'block';
  // 先用默认星空加载；主页拿到真实偏好后 postMessage 切到目标效果
  frame.src = PREVIEW_URL + '?bare=1&fx=0';
  currentIndex = -1;
}

/** 设置页实时预览 iframe 切换效果 */
export function postFxToFrame(frame, key) {
  if (!frame) return;
  postToFrame(frame, { type: 'fx', index: effectIndex(key) });
}

// 兼容旧调用名（有旧代码 / 备份组件仍 import VIDEO_OPTIONS）
export const VIDEO_OPTIONS = PARTICLE_EFFECTS;
