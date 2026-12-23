<script setup>
import { iconHref } from '@/lib/uiIcon';
/**
 * 全局网络状态横幅
 * 只负责展示，不自己判断网络 —— 状态全部来自 watchNetwork.js。
 * 挂在 AppShell 顶栏下方，不遮挡内容，也不会盖住手机底部 tab。
 */
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import {
  subscribe, getNetworkState, retryNow, dismissRecovery,
} from '@/network/watchNetwork';

const net = ref(getNetworkState());
const now = ref(Date.now());

let unsubscribe = null;
let tickTimer = null;

onMounted(() => {
  unsubscribe = subscribe((s) => { net.value = s; });
  // 进度条按 250ms 走，视觉上是连续推进；倒计时仍按整秒显示
  tickTimer = setInterval(() => { now.value = Date.now(); }, 250);
});

onBeforeUnmount(() => {
  if (unsubscribe) unsubscribe();
  if (tickTimer) clearInterval(tickTimer);
});

const mode = computed(() => net.value.state);
const visible = computed(() => ['suspect', 'offline', 'recovered'].includes(mode.value));
const secondsLeft = computed(() => Math.max(0, Math.ceil((net.value.nextAt - now.value) / 1000)));

/** 距离下一次自动探测的进度，0~100。状态机每次探测完都会记 lastProbeAt。 */
const retryProgress = computed(() => {
  const s = net.value;
  if (!s.nextAt || !s.lastProbeAt || s.nextAt <= s.lastProbeAt) return 0;
  const p = (now.value - s.lastProbeAt) / (s.nextAt - s.lastProbeAt);
  return Math.max(0, Math.min(100, p * 100));
});

const ICON = { suspect: 'magnifying-glass', offline: 'wifi', recovered: 'circle-check' };
const TITLE = {
  suspect: '正在检查连接…',
  offline: '网络好像断开了，正在自动重试…',
  recovered: '网络已恢复，点击刷新获取最新数据',
};
const SUB = {
  suspect: '确认一下服务器是否还能连通',
  offline: '先别急着关页面，恢复后我们会提示你',
  recovered: '刷新一下就能拿到最新的数据',
};

function refreshPage() { window.location.reload(); }
</script>

<template>
  <Transition name="net-banner">
    <div v-if="visible" class="net-banner" :class="'net-banner-' + mode" role="status" aria-live="polite">
      <div class="net-row">
        <span class="net-icon"><svg class="ui-svg" aria-hidden="true"><use :href="iconHref(ICON[mode])"/></svg></span>
        <span class="net-text">
          <b>{{ TITLE[mode] }}</b>
          <small v-if="mode === 'offline' && secondsLeft">
            {{ SUB[mode] }} · {{ secondsLeft }}s 后重试
          </small>
          <small v-else>{{ SUB[mode] }}</small>
        </span>
        <span class="net-actions">
          <button v-if="mode === 'offline' || mode === 'suspect'" type="button" class="net-btn net-btn-main" @click="retryNow">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-rotate-right"/></svg> 立即重试
          </button>
          <button
            v-if="mode === 'offline' || mode === 'recovered'" type="button" class="net-btn"
            :class="{ 'net-btn-main': mode === 'recovered' }" @click="refreshPage"
          >
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrows-rotate"/></svg> 刷新页面
          </button>
          <button v-if="mode === 'recovered'" type="button" class="net-btn net-btn-icon" title="知道了" @click="dismissRecovery">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg>
          </button>
        </span>
      </div>
      <!-- 断网时把退避节奏画成一条线，让用户看得见「它在自动重试」 -->
      <div v-if="mode === 'offline'" class="net-progress"><i :style="{ width: retryProgress + '%' }"></i></div>
    </div>
  </Transition>
</template>

<style scoped>
/* 全主题都用实色渐变：粒子暗色下不能靠半透明变量，否则会退化成看不清的中灰条。
   内高光 + 圆角 + 分层阴影负责「质感」，颜色本身保持不透明，可读性优先。 */
.net-banner {
  position: fixed;
  top: calc(var(--topbar-height, 56px) + 10px);
  left: 50%;
  transform: translateX(-50%);
  z-index: 1500;
  width: min(700px, calc(100% - 28px));
  box-sizing: border-box;
  border: 1px solid;
  border-radius: 14px;
  overflow: hidden;
  font-family: system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
  line-height: 1.5;
  box-shadow: 0 14px 38px rgba(0, 0, 0, 0.30), inset 0 1px 0 rgba(255, 255, 255, 0.10);
}
.net-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 14px;
}
.net-icon {
  flex: 0 0 auto;
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  border-radius: 10px;
  font-size: 14px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.20), 0 2px 8px rgba(0, 0, 0, 0.20);
}
.net-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.net-text b { font-size: 13.5px; font-weight: 650; letter-spacing: 0.01em; }
.net-text small { font-size: 11.5px; opacity: 0.84; margin-top: 2px; }
.net-actions { flex: 0 0 auto; display: flex; align-items: center; gap: 7px; }

.net-btn {
  appearance: none;
  border: 1px solid rgba(255, 255, 255, 0.24);
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.07);
  color: inherit;
  font: inherit;
  font-size: 12px;
  padding: 6px 11px;
  cursor: pointer;
  white-space: nowrap;
  transition: filter 0.16s, background 0.16s, transform 0.16s;
}
.net-btn:hover { background: rgba(255, 255, 255, 0.16); }
.net-btn:active { transform: translateY(1px); }
.net-btn-main {
  border-color: transparent;
  font-weight: 700;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.28);
}
.net-btn-main:hover { filter: brightness(1.08); }
.net-btn-icon { padding: 6px 9px; border-color: transparent; background: transparent; }

/* 断网：琥珀色，主按钮实心；进度线缓慢推进 */
.net-banner-suspect {
  background: linear-gradient(135deg, #263348, #1b2534);
  border-color: #4d6585;
  color: #dbe8f8;
}
.net-banner-suspect .net-icon { background: linear-gradient(135deg, #4a74ad, #2c4a73); color: #eaf3ff; }
.net-banner-suspect .net-btn-main {
  background: rgba(255, 255, 255, 0.12);
  border-color: rgba(255, 255, 255, 0.28);
  box-shadow: none;
}

.net-banner-offline {
  background: linear-gradient(135deg, #342819, #241b12);
  border-color: #9a6836;
  color: #ffe0b4;
}
.net-banner-offline .net-icon { background: linear-gradient(135deg, #e8aa55, #b97122); color: #2b1a07; }
.net-banner-offline .net-btn-main { background: linear-gradient(135deg, #f2bb6b, #da842b); color: #2b1a07; }

.net-banner-recovered {
  background: linear-gradient(135deg, #17372a, #0f261e);
  border-color: #3c8c68;
  color: #c6f5dc;
}
.net-banner-recovered .net-icon { background: linear-gradient(135deg, #6dd7a3, #2f9c6b); color: #062317; }
.net-banner-recovered .net-btn-main { background: linear-gradient(135deg, #74dba7, #35a371); color: #062317; }

.net-progress { height: 3px; background: rgba(255, 255, 255, 0.09); }
.net-progress i {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, #f6c879, #df8c31);
  box-shadow: 0 0 8px rgba(232, 170, 85, 0.5);
  transition: width 0.24s linear;
}

.net-banner-enter-active, .net-banner-leave-active {
  transition: opacity 0.24s ease, transform 0.24s cubic-bezier(0.16, 1, 0.3, 1);
}
.net-banner-enter-from, .net-banner-leave-to {
  opacity: 0;
  transform: translate(-50%, -12px) scale(0.96);
}

@media (max-width: 900px) {
  .net-banner {
    top: calc(var(--topbar-height, 56px) + 6px);
    width: calc(100% - 20px);
    border-radius: 12px;
  }
  .net-row { padding: 10px 11px; gap: 9px; flex-wrap: wrap; }
  .net-icon { width: 30px; height: 30px; font-size: 12px; }
  .net-text { flex-basis: calc(100% - 42px); }
  .net-text b { font-size: 12.5px; }
  .net-text small { font-size: 11px; }
  .net-actions { flex-basis: 100%; justify-content: flex-end; }
  .net-btn { padding: 5px 10px; }
}
</style>
