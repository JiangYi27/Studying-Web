<script setup>
import { iconHref } from '@/lib/uiIcon';
/**
 * 悬浮背景音乐组件
 *
 * 给不套全局 AppShell 的功能页（课程 / 考试 / 拓展 / 背单词 / 设置）
 * 提供一个固定的悬浮音乐入口，与顶栏版本共用 noise.js 状态与 hud.css 样式。
 * 页面加载后自动续播上次的歌曲与播放位置，实现跨页音乐不中断。
 */
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue';
import { useNoise } from './noise';
import { useSiteStore } from '@/stores/siteStore';
import '@/hud/hud.css';

const noise = useNoise();
const siteStore = useSiteStore();
const containerRef = ref(null);
const panelRef = ref(null);
const panelStyle = ref({ top: '0px', left: '0px' });

// 面板 Teleport 到 body，脱离 .music-widget 的定位上下文后要自己算位置：
// 悬浮版向上展开，贴在按钮正上方，右缘与按钮右缘对齐。
const PANEL_W = 320;
function positionPanel() {
  const btn = containerRef.value;
  if (!btn) return;
  const r = btn.getBoundingClientRect();
  const w = Math.min(PANEL_W, window.innerWidth - 24);
  const h = panelRef.value ? panelRef.value.offsetHeight : 0;
  // 顶部空间不够就改为向下展开，避免面板被挤出视口
  const above = r.top - h - 10;
  const top = above > 8 ? above : Math.min(r.bottom + 10, window.innerHeight - h - 8);
  panelStyle.value = { top: top + 'px', left: Math.max(12, r.right - w) + 'px' };
}
function onViewportChange() {
  if (noise.state.showPanel) positionPanel();
}
// 面板 Teleport 后不在 containerRef 里，注册给 noise.js 才能正确判断"点面板内部"
watch(panelRef, (el) => noise.registerNoisePanel(el), { immediate: true });
watch(() => noise.state.showPanel, async (open) => {
  if (!open) return;
  await nextTick();
  positionPanel();
});

const musicIconPath = 'M400-120q-66 0-113-47t-47-113q0-66 47-113t113-47q23 0 42.5 5.5T480-418v-422h240v160H560v400q0 66-47 113t-113 47Z';

const audioPlaying = computed(() => noise.state.isPlaying && !noise.state.muted);

function tracksOf(group) {
  return noise.tracks.filter((t) => t.group === group);
}

onMounted(async () => {
  // 本站点配置就绪后再初始化音乐模块，确保读取对应该站点的本地存储
  if (!siteStore.siteKey) await siteStore.loadSiteConfig();
  noise.init(siteStore.siteKey || 'grammar');
  noise.attachOutsideClose(containerRef.value);
  window.addEventListener('resize', onViewportChange);
  window.addEventListener('scroll', onViewportChange, true);
});
onBeforeUnmount(() => {
  window.removeEventListener('resize', onViewportChange);
  window.removeEventListener('scroll', onViewportChange, true);
  // 离开页面时把面板 el 还给 noise.js，避免残留指向已卸载的节点
  noise.registerNoisePanel(null);
});
</script>

<template>
  <div ref="containerRef" class="music-widget">
    <button
      class="noise-music-btn"
      :class="{ playing: audioPlaying }"
      title="背景音乐"
      @click="noise.toggle()"
    >
      <svg class="noise-music-icon" xmlns="http://www.w3.org/2000/svg" height="20px"
        viewBox="0 -960 960 960" width="20px" fill="currentColor">
        <path :d="musicIconPath" />
      </svg>
      <div class="noise-music-ring"></div>
    </button>

    <div v-if="noise.state.showPanel" ref="panelRef" class="noise-panel" :style="panelStyle">
      <div class="noise-panel-header">
        <span>背景音乐</span>
        <div class="noise-panel-actions">
          <button class="noise-hd-btn" :class="{ 'is-active': audioPlaying }" title="播放 / 暂停"
            @click="noise.togglePlay()">
            <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(audioPlaying ? 'pause' : 'play')"/></svg>
          </button>
          <button class="noise-hd-btn" :class="{ 'is-active': noise.state.muted }" title="静音"
            @click="noise.toggleMute()">
            <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(noise.state.muted ? 'volume-xmark' : 'volume-high')"/></svg>
          </button>
          <button class="noise-hd-btn" title="关闭音乐" @click="noise.stopTrack()">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-stop"/></svg>
          </button>
        </div>
      </div>

      <div class="noise-progress">
        <span class="noise-time">{{ noise.fmtTime(noise.state.currentTime) }}</span>
        <input type="range" class="noise-progress-bar" min="0" step="0.5"
          :max="noise.state.duration || 0" :value="noise.state.currentTime"
          :disabled="!noise.state.type"
          @input="noise.seek($event.target.value)">
        <span class="noise-time">{{ noise.fmtTime(noise.state.duration) }}</span>
      </div>

      <div class="noise-song-list">
        <template v-for="g in noise.groups" :key="g.key">
          <div v-if="tracksOf(g.key).length" class="noise-song-group">{{ g.label }}</div>
          <button
            v-for="t in tracksOf(g.key)"
            :key="t.id"
            type="button"
            class="noise-song-item"
            :class="{
              active: noise.state.type === t.id,
              'playing-now': noise.state.type === t.id && audioPlaying,
            }"
            @click="noise.selectSetting(t.id)"
          >
            <span class="song-state">
              <svg class="ui-svg" v-if="noise.state.type === t.id && audioPlaying" aria-hidden="true"><use href="/icons/nav-icons.svg#i-volume-high"/></svg>
            </span>
            <span>{{ t.name }}</span>
          </button>
        </template>
      </div>

      <div class="noise-controls-row">
        <button class="noise-ctrl-btn" title="上一首" @click="noise.prevTrack()">          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-backward-step"/></svg>
        </button>
        <button class="noise-ctrl-btn" :class="{ 'is-playing': audioPlaying }" title="播放 / 暂停"
          @click="noise.togglePlay()">
          <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(audioPlaying ? 'pause' : 'play')"/></svg>
        </button>
        <button class="noise-ctrl-btn" title="下一首" @click="noise.nextTrack()">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-forward-step"/></svg>
        </button>
        <button
          class="noise-ctrl-btn"
          :class="{ 'loop-on': noise.state.loopMode !== 'off', 'loop-one': noise.state.loopMode === 'one' }"
          :title="noise.loopLabel()" @click="noise.cycleLoop()">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-repeat"/></svg>
          <span v-if="noise.state.loopMode === 'one'" class="loop-one-badge">1</span>
        </button>
        <div class="noise-volume-row">
          <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(noise.state.muted ? 'volume-xmark' : 'volume-high')"/></svg>
          <input type="range" min="0" max="1" step="0.05"
            :value="noise.state.volume"
            @input="noise.setVolume($event.target.value)">
        </div>
      </div>
      <div class="noise-status" :class="{ playing: audioPlaying }">{{ noise.state.status }}</div>
    </div>
  </div>
</template>

<style scoped>
.music-widget {
  position: fixed;
  right: 20px;
  bottom: 20px;
  z-index: 950;
}
/* 悬浮版面板 Teleport 到 body（见 AppShell 同款说明：留在 .music-widget 里
   会困在祖先的 backdrop root 内，玻璃采样不到背景色斑）。
   向上展开避免超出视口底部 —— 具体位置由脚本按按钮 rect 算。 */
</style>
