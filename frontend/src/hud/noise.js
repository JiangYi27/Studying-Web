/**
 * 顶栏背景音乐（BGM）系统
 *
 * 统一音频入口：音乐 + 环境音两组曲库，站点隔离的本地存储，
 * 独立控制面板（播放/暂停/上下曲/循环/音量/静音/进度条），
 * 自动连播 + 记住播放位置，切页后从上次位置继续。
 * 用 `new Audio()` 而非 DOM 元素，避免与壳内其它音频元素冲突。
 */
import { reactive } from 'vue';
import { readPref, writePref } from '@/lib/userPrefs';

// 曲库：group 'music' 为音乐，'ambient' 为环境音（原设置页背景音效）
// ⚠️ file 一律用 kebab-case（2026-12-23 改）：原文件名带空格和撇号
//    （After the Storm.mp3 / Apollo's Triumph.mp3），URL 里出现这些字符在
//    Nginx 日志、tar 打包、rsync 场景都是隐患。现在 file 与 id 同名，
//    下面的 encodeURIComponent 保留为兜底，正常情况下是空操作。
const BGM_TRACKS = [
  { id: 'after-the-storm', file: 'after-the-storm.mp3', name: 'After the Storm', group: 'music' },
  { id: 'apollos-triumph', file: 'apollos-triumph.mp3', name: "Apollo's Triumph", group: 'music' },
  { id: 'this-place-is-a-shelter', file: 'this-place-is-a-shelter.mp3', name: 'This Place is a Shelter', group: 'music' },
  { id: 'we-are-stars', file: 'we-are-stars.mp3', name: 'We are Stars', group: 'music' },
  { id: 'background', file: 'background.mp3', name: '青山绿水', group: 'ambient' },
  { id: 'loop', file: 'loop.mp3', name: '静谧夜色', group: 'ambient' },
];

const GROUPS = [
  { key: 'music', label: '音乐' },
  { key: 'ambient', label: '环境音' },
];

const LOOP_ORDER = ['list', 'one', 'off'];
const LOOP_LABEL = { list: '列表循环', one: '单曲循环', off: '顺序播放' };

function trackUrl(t) {
  return '/audio/' + encodeURIComponent(t.file);
}

function getBgmTrack(id) {
  return BGM_TRACKS.find((t) => t.id === id) || null;
}

/** 站点 key：只作为「站点切换」的信号保留。
 *  ⚠️ 2026-10-08 起播放设置改走 `userPrefs` 的 `noisePrefs` 做跨设备同步，
 *     **不再按站点分开存** —— 听什么背景音跟你在哪个站点学习无关，
 *     原来那套 `c_noise_<站点>` 的本地 key 已废弃（旧值会被读到一次，之后由云端接管）。 */
let siteKey = 'grammar';

function defaultSettings() {
  return {
    type: '',
    volume: 0.3,
    muted: false,
    lastVolume: 0.3,
    playing: false,
    currentTime: 0,
    duration: 0,
    loopMode: 'list',
  };
}

function loadSettings() {
  const p = readPref('noisePrefs', null);
  if (p && typeof p === 'object') {
    return {
      type: p.type || '',
      volume: typeof p.volume === 'number' ? p.volume : 0.3,
      muted: !!p.muted,
      lastVolume: typeof p.lastVolume === 'number' ? p.lastVolume : (typeof p.volume === 'number' ? p.volume : 0.3),
      playing: !!p.playing,
      currentTime: typeof p.currentTime === 'number' ? p.currentTime : 0,
      duration: typeof p.duration === 'number' ? p.duration : 0,
      loopMode: LOOP_ORDER.includes(p.loopMode) ? p.loopMode : 'list',
    };
  }
  return defaultSettings();
}

function saveSettings(s) {
  writePref('noisePrefs', {
    type: s.type,
    volume: s.volume,
    muted: s.muted,
    lastVolume: s.lastVolume,
    playing: s.playing,
    currentTime: s.currentTime,
    duration: s.duration,
    loopMode: s.loopMode,
  });
}

/** 站点 key 变化时改用对应存储，重新读回该站点的播放设置 */
function useSiteKey(key) {
  if (!key || key === siteKey) return;
  siteKey = key;
  const s = loadSettings();
  Object.assign(state, {
    type: s.type,
    volume: s.volume,
    muted: s.muted,
    lastVolume: s.lastVolume,
    playing: s.playing,
    currentTime: s.currentTime,
    duration: s.duration,
    loopMode: s.loopMode,
  });
}

// 模块级单例音频 + 状态（每页重新挂载壳，靠 localStorage 恢复上次播放）
const audio = new Audio();
audio.loop = false;
audio.preload = 'metadata';

// 待恢复的播放位置：切换/恢复同一首歌时记录，元数据就绪后跳转
let pendingSeek = 0;

// init 幂等标记：手势恢复 / 生命周期监听只绑定一次
let listenersAttached = false;

const state = reactive({
  ...loadSettings(),
  showPanel: false,
  isPlaying: false,
  status: '',
});

function currentTrackName() {
  const t = getBgmTrack(state.type);
  return t ? t.name : '';
}

function closePanel() { state.showPanel = false; }

function save() { saveSettings(state); }

function fmtTime(s) {
  if (!isFinite(s) || s < 0) return '0:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return m + ':' + String(sec).padStart(2, '0');
}

/** 元数据就绪后把播放位置跳到待恢复处（回到上次离开的位置） */
function applyPendingSeek() {
  if (pendingSeek > 0 && audio.duration && isFinite(audio.duration) && audio.duration > 0) {
    try {
      audio.currentTime = Math.min(pendingSeek, audio.duration - 0.05);
    } catch (_) { /* ignore */ }
    pendingSeek = 0;
  }
}

function playTrack(type) {
  const track = getBgmTrack(type);
  if (!track) { stopTrack(); return; }
  const isSame = state.type === type;
  state.type = type;
  state.error = '';
  state.status = '';
  audio.src = trackUrl(track);
  audio.volume = state.muted ? 0 : state.volume;
  // 切换新歌时从头开始；恢复同一首歌时沿用已记忆的播放位置
  if (!isSame) {
    state.currentTime = 0;
    audio.currentTime = 0;
    pendingSeek = 0;
  } else if (state.currentTime > 1) {
    pendingSeek = state.currentTime;
    applyPendingSeek(); // 元数据已就绪则立即跳转，否则交给 loadedmetadata 处理
  }
  const p = audio.play();
  if (p && p.then) p.then(() => {
    state.isPlaying = true;
    state.playing = true;
    state.status = '正在播放 ' + track.name;
    save();
  }).catch(() => {
    state.isPlaying = false;
    state.status = '点击页面任意位置可开始播放';
    save();
  });
}

function stopTrack() {
  audio.pause();
  audio.removeAttribute('src');
  audio.dataset.loaded = '';
  audio.load();
  state.type = '';
  state.playing = false;
  state.isPlaying = false;
  state.status = '';
  state.error = '';
  state.currentTime = 0;
  save();
}

function togglePlay() {
  if (state.isPlaying) {
    audio.pause();
    state.isPlaying = false;
    state.playing = false;
    state.status = '已暂停';
    save();
  } else if (state.type) {
    playTrack(state.type);
  } else {
    // 未选曲时默认播放第一首，避免点击无反应
    playTrack(BGM_TRACKS[0].id);
  }
}

function toggleMute() {
  state.muted = !state.muted;
  if (state.muted) {
    state.lastVolume = state.volume;
    audio.volume = 0;
  } else {
    // 用 typeof 判断，音量被拖到 0 后取消静音仍恢复为 0
    const v = typeof state.lastVolume === 'number' ? state.lastVolume : 0.3;
    audio.volume = v;
    state.volume = v;
  }
  save();
}

function setVolume(v) {
  const vol = parseFloat(v);
  if (isNaN(vol)) return;
  audio.volume = state.muted ? 0 : vol;
  state.volume = vol;
  if (!state.muted) state.lastVolume = vol;
  save();
}

function seek(value) {
  const t = parseFloat(value);
  if (isNaN(t)) return;
  state.currentTime = t;
  if (audio.duration && isFinite(audio.duration)) {
    audio.currentTime = Math.min(t, audio.duration - 0.05);
  }
  save();
}

function nextTrack(auto = false) {
  const idx = BGM_TRACKS.findIndex((t) => t.id === state.type);
  if (idx === -1) return;
  const nextIdx = (idx + 1) % BGM_TRACKS.length;
  // 顺序播放模式下播完最后一首自然停止
  if (state.loopMode === 'off' && auto && nextIdx === 0) { stopTrack(); return; }
  playTrack(BGM_TRACKS[nextIdx].id);
}

function prevTrack() {
  const idx = BGM_TRACKS.findIndex((t) => t.id === state.type);
  if (idx === -1) return;
  const prevIdx = (idx - 1 + BGM_TRACKS.length) % BGM_TRACKS.length;
  playTrack(BGM_TRACKS[prevIdx].id);
}

function cycleLoop() {
  const cur = LOOP_ORDER.indexOf(state.loopMode);
  state.loopMode = LOOP_ORDER[(cur + 1) % LOOP_ORDER.length];
  save();
}

function selectSetting(id) {
  if (!id) { stopTrack(); return; }
  // 点击当前播放中的歌曲 = 暂停/恢复；点击其它歌曲 = 切换
  if (state.type === id && state.isPlaying) { togglePlay(); return; }
  playTrack(id);
}

// 页面加载时恢复上次播放；.autoplay 被浏览器拦截，留到首次用户手势再恢复
function tryResume() {
  if (state.type && state.playing && !state.muted && audio.paused) {
    playTrack(state.type);
  }
}

// 音频事件 → 同步响应式状态
audio.addEventListener('play', () => {
  state.isPlaying = true;
  state.playing = true;
  state.status = '正在播放 ' + currentTrackName();
  save();
});
audio.addEventListener('pause', () => { state.isPlaying = false; });
audio.addEventListener('loadedmetadata', () => {
  if (isFinite(audio.duration) && audio.duration > 0) {
    state.duration = audio.duration;
    applyPendingSeek(); // 恢复上次播放位置
    save();
  }
});
let lastSaveAt = 0;
audio.addEventListener('timeupdate', () => {
  state.currentTime = audio.currentTime || 0;
  if (isFinite(audio.duration) && audio.duration > 0) state.duration = audio.duration;
  // 节流持久化播放位置，切页/关闭时尽量接近最新
  const now = Date.now();
  if (now - lastSaveAt > 5000) {
    lastSaveAt = now;
    save();
  }
});
audio.addEventListener('ended', () => {
  if (state.loopMode === 'one') {
    audio.currentTime = 0;
    audio.play().catch(() => {});
  } else {
    nextTrack(true);
  }
});
audio.addEventListener('error', () => {
  if (state.type) {
    state.isPlaying = false;
    state.playing = false;
    state.status = '音频加载失败，请检查文件';
    save();
  }
});

// 首次用户手势时尝试恢复播放（捕获阶段）
// 仅在点击音乐面板内部时跳过，避免与面板自身交互冲突；
// 点击顶栏音符按钮本身仍会触发恢复，保证首击即可继续上次播放。
function attachResume() {
  const handler = (e) => {
    if (e.target.closest && e.target.closest('.noise-panel')) return;
    if (e.target.tagName === 'SELECT') return;
    tryResume();
  };
  document.addEventListener('pointerdown', handler, { capture: true, passive: true });
  document.addEventListener('keydown', () => { tryResume(); }, { capture: true, passive: true });
}

// 切页 / 切后台时保存播放位置
function attachLifecycle() {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) save();
  });
  window.addEventListener('pagehide', save);
  window.addEventListener('beforeunload', save);
}

// 点击面板外部关闭面板
// ⚠️ 面板现在 Teleport 到 body（为了跳出顶栏的 backdrop-filter 包含块，
// 否则玻璃采样到的只是顶栏那层半透明白底，背后色斑一点透不进来）。
// Teleport 后面板**不再是 containerEl 的后代**，只判 containerEl.contains(e.target)
// 会把"点面板内部"误判成外部 → 面板一点就关。
// 所以额外登记 panelEl，两个元素任意一个命中都算"内部"。
let panelElRef = null;
export function registerNoisePanel(el) { panelElRef = el || null; }
function attachOutsideClose(containerEl) {
  document.addEventListener('pointerdown', (e) => {
    if (!state.showPanel) return;
    if (containerEl && containerEl.contains(e.target)) return;
    if (panelElRef && (panelElRef === e.target || panelElRef.contains(e.target))) return;
    closePanel();
  });
}

export function useNoise() {
  return {
    state,
    tracks: BGM_TRACKS,
    groups: GROUPS,
    getTrackName: currentTrackName,
    fmtTime,
    toggle() {
      // 音符按钮：只负责展开 / 收起面板，不干预播放状态
      state.showPanel = !state.showPanel;
    },
    openPanel() { state.showPanel = true; },
    closePanel,
    playTrack,
    stopTrack() { stopTrack(); closePanel(); },
    togglePlay,
    toggleMute,
    setVolume,
    seek,
    nextTrack: () => nextTrack(false),
    prevTrack,
    cycleLoop,
    loopLabel: () => LOOP_LABEL[state.loopMode] || '列表循环',
    selectSetting,
    attachOutsideClose,
    registerNoisePanel,
    attachResume,
    init(siteKey) {
      // 站点 key 在此确定，保证读写同 key（模块加载阶段可能还未赋值）
      useSiteKey(siteKey);
      // 手势恢复 / 生命周期监听只绑定一次，避免重复 init 造成重复监听
      if (!listenersAttached) {
        listenersAttached = true;
        attachResume();
        attachLifecycle();
      }
      // 若本地存过播放态，直接尝试续播：多数情况下（用户已在本站播放过）
      // 浏览器允许无手势自动播放，实现切页后无缝续播；
      // 若被拦截，则由首次用户手势的 attachResume 兜底恢复。
      if (state.type && state.playing && !state.muted && audio.paused) {
        playTrack(state.type);
      }
    },
  };
}
