<script setup>
import { iconHref } from '@/lib/uiIcon';
import { computed } from 'vue';

const props = defineProps({
  notice: { type: Object, required: true },
  index: { type: Number, default: 1 },
  total: { type: Number, default: 1 },
  showClose: { type: Boolean, default: true },
});
const emit = defineEmits(['close', 'go']);

const items = computed(() => (props.notice && props.notice.items) || []);
const multi = computed(() => props.total > 1);

function fmtDate(d) {
  if (!d) return '';
  return String(d).slice(0, 10).replace(/-/g, '.');
}
</script>

<template>
  <div class="ntc-card" role="dialog" aria-modal="true" aria-label="功能更新公告">
    <header class="ntc-head">
      <div class="ntc-head-tx">
        <div class="ntc-meta">
          <span class="ntc-tag">{{ notice.tag || '功能更新' }}</span>
          <span v-if="notice.date" class="ntc-date">{{ fmtDate(notice.date) }}</span>
          <span v-if="multi" class="ntc-count">{{ index }} / {{ total }}</span>
        </div>
        <h3 class="ntc-title">{{ notice.title }}</h3>
      </div>
      <button v-if="showClose" type="button" class="ntc-close" title="关闭" @click="emit('close')">
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg>
      </button>
    </header>

    <div class="ntc-body">
      <p v-if="notice.desc" class="ntc-desc">{{ notice.desc }}</p>

      <ul v-if="items.length" class="ntc-list">
        <li v-for="(it, i) in items" :key="i" class="ntc-item">
          <span class="ntc-item-ic"><svg class="ui-svg" aria-hidden="true"><use :href="iconHref(it.icon || 'check')"/></svg></span>
          <span class="ntc-item-tx">
            <b v-if="it.title">{{ it.title }}</b>
            <small v-if="it.text">{{ it.text }}</small>
          </span>
        </li>
      </ul>
      <p v-else class="ntc-desc ntc-empty">还没填更新点，这里会空着</p>
    </div>

    <footer class="ntc-foot">
      <span v-if="notice.tip" class="ntc-tip">
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-info"/></svg>{{ notice.tip }}
      </span>
      <div class="ntc-btns">
        <button type="button" class="ntc-btn ghost" @click="emit('close')">
          {{ multi ? '下一条' : '知道了' }}
        </button>
        <button
          v-if="notice.cta"
          type="button"
          class="ntc-btn primary"
          @click="emit('go', notice.cta.to)"
        >
          {{ notice.cta.label }}<svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-right"/></svg>
        </button>
      </div>
    </footer>
  </div>
</template>

<style scoped>
/* 纯白不透明卡片，与反馈弹窗同一套视觉 */
.ntc-card {
  position: relative;
  display: flex;
  flex-direction: column;
  width: min(540px, calc(100vw - 32px));
  max-height: calc(100vh - 48px);
  overflow: hidden;
  background: #ffffff;
  border: 1px solid #e9ebef;
  border-radius: 14px;
  box-shadow: 0 18px 44px rgba(16, 24, 40, 0.16);
}

/* 头部 */
.ntc-head {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  padding: 22px 24px 16px;
  border-bottom: 1px solid #f1f2f4;
}
.ntc-head-tx { flex: 1; min-width: 0; }
.ntc-meta { display: flex; align-items: center; gap: 8px; margin-bottom: 7px; }
.ntc-tag {
  padding: 2px 8px;
  border-radius: 6px;
  background: #f2f4f7;
  color: #475467;
  font-size: 11px;
  font-weight: 600;
}
.ntc-date { font-size: 12px; color: #98a2b3; font-variant-numeric: tabular-nums; }
.ntc-count {
  margin-left: auto;
  font-size: 12px;
  color: #98a2b3;
  font-variant-numeric: tabular-nums;
}
.ntc-title { margin: 0; font-size: 17px; font-weight: 700; color: #101828; letter-spacing: -0.2px; word-break: break-word; }
.ntc-close {
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: #98a2b3;
  font-size: 14px;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}
.ntc-close:hover { background: #f2f4f7; color: #344054; }

/* 正文 */
.ntc-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 16px 24px 4px;
}
.ntc-desc { margin: 0 0 14px; font-size: 13px; line-height: 1.7; color: #667085; word-break: break-word; }
.ntc-empty { color: #c3cad5; }

.ntc-list { margin: 0; padding: 0; list-style: none; display: grid; gap: 8px; }
.ntc-item {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  padding: 11px 13px;
  background: #f9fafb;
  border: 1px solid #f1f2f4;
  border-radius: 10px;
}
.ntc-item-ic {
  flex-shrink: 0;
  width: 26px;
  height: 26px;
  display: grid;
  place-items: center;
  border-radius: 7px;
  background: #ffffff;
  border: 1px solid #e9ebef;
  font-size: 11.5px;
  color: var(--accent, #4338ca);
}
.ntc-item-tx { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.ntc-item-tx b { font-size: 13.5px; font-weight: 600; color: #101828; word-break: break-word; }
.ntc-item-tx small { font-size: 12.5px; line-height: 1.65; color: #667085; word-break: break-word; }

/* 底部 */
.ntc-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  padding: 14px 24px 18px;
  margin-top: 14px;
  border-top: 1px solid #f1f2f4;
}
.ntc-tip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #98a2b3;
}.ntc-tip .ui-svg { font-size: 11px; }
.ntc-btns { display: flex; align-items: center; gap: 10px; margin-left: auto; }
.ntc-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 36px;
  padding: 0 18px;
  border: 1px solid transparent;
  border-radius: 9px;
  font-family: inherit;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s, color 0.15s, border-color 0.15s;
}
.ntc-btn.ghost { background: #ffffff; border-color: #e4e7ec; color: #475467; }
.ntc-btn.ghost:hover { background: #f9fafb; color: #101828; border-color: #d0d5dd; }
.ntc-btn.primary { background: var(--accent, #4338ca); color: #ffffff; }
.ntc-btn.primary:hover { background: var(--accent-dark, #372fa8); }

@media (max-width: 480px) {
  .ntc-head { padding: 18px 18px 14px; }
  .ntc-body { padding: 14px 18px 4px; }
  .ntc-foot { padding: 12px 18px 16px; }
  .ntc-btns { width: 100%; margin-left: 0; }
  .ntc-btn { flex: 1; }
}
</style>