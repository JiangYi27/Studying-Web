<script setup>
import { iconHref } from '@/lib/uiIcon';
/**
 * 全局「保存失败」提示：任一页面保存失败都会在这里汇总提示，
 * 用户可一键重试全部，或单独忽略某处。挂在 AppShell，与网络横幅独立。
 */
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import {
  snapshot, subscribeSaveState, retryAllFailed, dismissSaveFailed,
} from '@/network/saveHealth';

const state = ref(snapshot());
let unsubscribe = null;

onMounted(() => { unsubscribe = subscribeSaveState((s) => { state.value = s; }); });
onBeforeUnmount(() => { if (unsubscribe) unsubscribe(); });

const visible = computed(() => state.value.count > 0);
const retrying = computed(() => state.value.retrying);

async function doRetry() {
  const r = await retryAllFailed();
  if (r.fail > 0) {
    // 仍失败：状态机已经重新登记，Toast 保持显示；这里只留一条 console 供排查
    console.warn(`[save] 重试后仍有 ${r.fail} 处未保存`);
  }
}
</script>

<template>
  <Transition name="save-toast">
    <div v-if="visible" class="save-host" role="alert" aria-live="assertive">
      <span class="save-icon"><svg class="ui-svg" :class="{ 'ui-spin': retrying }" aria-hidden="true"><use :href="iconHref(retrying ? 'rotate' : 'cloud-arrow-up')"/></svg></span>
      <span class="save-text">
        <b>{{ retrying ? '正在重新保存…' : `有 ${state.count} 处数据没存上` }}</b>
        <small>{{ retrying ? '稍等一下' : '点「重试」重新提交；也可继续学习，稍后再试' }}</small>
      </span>
      <span class="save-actions">
        <button type="button" class="save-btn save-btn-main" :disabled="retrying" @click="doRetry">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-rotate-right"/></svg> 重试
        </button>
        <button type="button" class="save-btn save-btn-ghost" :disabled="retrying" @click="dismissSaveFailed(state.scopes[0])">
          知道了
        </button>
      </span>
    </div>
  </Transition>
</template>

<style scoped>
/* 底部居中：与顶部网络横幅彻底分开；手机端抬到 tab bar 之上 */
.save-host {
  position: fixed;
  left: 50%;
  bottom: calc(22px + env(safe-area-inset-bottom, 0px));
  transform: translateX(-50%);
  z-index: 1550;
  display: flex;
  align-items: center;
  gap: 11px;
  width: min(560px, calc(100% - 28px));
  box-sizing: border-box;
  padding: 10px 13px;
  border: 1px solid #9a6836;
  border-radius: 13px;
  background: linear-gradient(135deg, #342819, #241b12);
  color: #ffe0b4;
  box-shadow: 0 14px 38px rgba(0, 0, 0, 0.30), inset 0 1px 0 rgba(255, 255, 255, 0.10);
  font-family: system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
  font-size: 13px;
  line-height: 1.5;
}
.save-icon {
  flex: 0 0 auto;
  width: 32px;
  height: 32px;
  display: grid;
  place-items: center;
  border-radius: 9px;
  background: linear-gradient(135deg, #e8aa55, #b97122);
  color: #2b1a07;
  font-size: 13px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.20), 0 2px 8px rgba(0, 0, 0, 0.20);
}
.save-text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.save-text b { font-size: 13px; font-weight: 650; }
.save-text small { font-size: 11px; opacity: 0.84; margin-top: 2px; }
.save-actions { flex: 0 0 auto; display: flex; align-items: center; gap: 7px; }
.save-btn {
  appearance: none;
  border: 1px solid rgba(255, 255, 255, 0.24);
  border-radius: 9px;
  font: inherit;
  font-size: 12px;
  padding: 6px 11px;
  cursor: pointer;
  white-space: nowrap;
  color: inherit;
  transition: filter 0.16s, background 0.16s;
}
.save-btn:disabled { opacity: 0.6; cursor: default; }
.save-btn-main {
  border-color: transparent;
  background: linear-gradient(135deg, #f2bb6b, #da842b);
  color: #2b1a07;
  font-weight: 700;
}
.save-btn-main:not(:disabled):hover { filter: brightness(1.08); }
.save-btn-ghost { background: rgba(255, 255, 255, 0.07); }
.save-btn-ghost:not(:disabled):hover { background: rgba(255, 255, 255, 0.16); }

.save-toast-enter-active, .save-toast-leave-active {
  transition: opacity 0.22s ease, transform 0.22s cubic-bezier(0.16, 1, 0.3, 1);
}
.save-toast-enter-from, .save-toast-leave-to {
  opacity: 0;
  transform: translate(-50%, 14px) scale(0.97);
}

@media (max-width: 900px) {
  .save-host {
    bottom: calc(76px + env(safe-area-inset-bottom, 0px));
    width: calc(100% - 20px);
    padding: 9px 10px;
    gap: 9px;
    flex-wrap: wrap;
  }
  .save-icon { width: 29px; height: 29px; font-size: 12px; }
  .save-text { flex-basis: calc(100% - 40px); }
  .save-text b { font-size: 12.5px; }
  .save-actions { flex-basis: 100%; justify-content: flex-end; }
  .save-btn { padding: 5px 10px; }
}
</style>
