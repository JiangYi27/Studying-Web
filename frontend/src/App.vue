<template>
  <router-view />
  <!-- 全局错误兜底：任一组件渲染抛错时盖一层友好提示，而不是白屏 -->
  <Transition name="fatal-fade">
    <div v-if="fatalError" class="fatal-mask" role="alert">
      <div class="fatal-card">
        <div class="fatal-icon"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-triangle-exclamation"/></svg></div>
        <h2>页面出了点问题</h2>
        <p class="fatal-lead">刷新一下通常就能恢复。如果反复出现，请把下面的信息反馈给我们。</p>
        <pre v-if="fatalError.message" class="fatal-msg">{{ fatalError.message }}</pre>
        <div class="fatal-actions">
          <button type="button" class="fatal-btn fatal-btn-main" @click="reload">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrows-rotate"/></svg> 刷新页面
          </button>
          <button type="button" class="fatal-btn" @click="clearFatalError">返回页面</button>
        </div>
      </div>
    </div>
  </Transition>
</template>

<script setup>
import { onErrorCaptured } from 'vue';
import { fatalError, raiseFatalError, clearFatalError } from '@/network/appError';

// 子组件抛错时接管：返回 false 阻止继续冒泡，避免控制台重复刷同一条
onErrorCaptured((err, _instance, info) => {
  raiseFatalError(err, info);
  return false;
});

function reload() { window.location.reload(); }
</script>

<style>
.fatal-mask {
  position: fixed;
  inset: 0;
  z-index: 200000;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(12, 18, 30, 0.72);
  box-sizing: border-box;
}
.fatal-card {
  width: min(460px, 100%);
  padding: 28px 24px;
  border-radius: 16px;
  border: 1px solid #6a5a3a;
  background: #1d2431;
  color: #e8eef8;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.45);
  text-align: center;
  font-family: system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
}
.fatal-icon {
  width: 52px;
  height: 52px;
  margin: 0 auto 14px;
  display: grid;
  place-items: center;
  border-radius: 14px;
  background: linear-gradient(135deg, #e8aa55, #b97122);
  color: #2b1a07;
  font-size: 22px;
}
.fatal-card h2 { margin: 0 0 8px; font-size: 19px; font-weight: 650; }
.fatal-lead { margin: 0 0 14px; font-size: 13px; line-height: 1.6; color: #b8c4d6; }
.fatal-msg {
  margin: 0 0 18px;
  padding: 10px 12px;
  max-height: 120px;
  overflow: auto;
  border-radius: 8px;
  background: #121826;
  color: #f0c987;
  font-size: 12px;
  text-align: left;
  white-space: pre-wrap;
  word-break: break-word;
}
.fatal-actions { display: flex; justify-content: center; gap: 10px; flex-wrap: wrap; }
.fatal-btn {
  appearance: none;
  border: 1px solid rgba(255, 255, 255, 0.24);
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.07);
  color: inherit;
  font: inherit;
  font-size: 13px;
  padding: 8px 16px;
  cursor: pointer;
}
.fatal-btn:hover { background: rgba(255, 255, 255, 0.16); }
.fatal-btn-main {
  border-color: transparent;
  background: linear-gradient(135deg, #f2bb6b, #da842b);
  color: #2b1a07;
  font-weight: 700;
}
.fatal-btn-main:hover { filter: brightness(1.08); }
.fatal-fade-enter-active, .fatal-fade-leave-active { transition: opacity 0.2s ease; }
.fatal-fade-enter-from, .fatal-fade-leave-to { opacity: 0; }
</style>
