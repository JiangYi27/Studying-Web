<script setup>
import { iconHref } from '@/lib/uiIcon';
import { ref, reactive, computed, watch, onBeforeUnmount, nextTick } from 'vue';
import http from '@/api/http';

const props = defineProps({
  visible: { type: Boolean, default: false },
});
const emit = defineEmits(['close', 'submitted']);

const CATS = [
  { key: '功能建议', icon: 'lightbulb', hint: '希望新增或改进的功能' },
  { key: '问题反馈', icon: 'circle-exclamation', hint: '哪里用着不对劲，或者页面出错了' },
  { key: '内容纠错', icon: 'pen-to-square', hint: '题目、答案或资料有误' },
  { key: '其他', icon: 'ellipsis', hint: '想说的其他事情' },
];
const MAX = 1000;

const form = reactive({ category: '功能建议', content: '' });
const sending = ref(false);
const done = ref(false);
const errMsg = ref('');
const textareaRef = ref(null);
let autoCloseTimer = null;

const count = computed(() => (form.content || '').length);
const nearLimit = computed(() => count.value >= MAX - 100);
const canSubmit = computed(() => !!form.content.trim() && !sending.value);
const catHint = computed(() => (CATS.find((c) => c.key === form.category) || {}).hint || '');

function reset() {
  form.category = '功能建议';
  form.content = '';
  errMsg.value = '';
  done.value = false;
  sending.value = false;
  clearTimeout(autoCloseTimer);
}

async function submit() {
  const text = (form.content || '').trim();
  if (!text || sending.value) return;
  sending.value = true;
  errMsg.value = '';
  try {
    await http('/api/feedback', {
      method: 'POST',
      body: { category: form.category, content: text },
    });
    done.value = true;
    emit('submitted');
    autoCloseTimer = setTimeout(() => { if (props.visible) close(); }, 1600);
  } catch (_) {
    // 不把接口错误原文抛给用户：这里只给一句能看懂、能行动的提示
    errMsg.value = '没提交成功，请检查网络后再试一次';
  } finally {
    sending.value = false;
  }
}

function close() {
  if (sending.value) return;
  clearTimeout(autoCloseTimer);
  emit('close');
}

function onKeydown(e) {
  if (e.key === 'Escape') { close(); return; }
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submit(); }
}

watch(
  () => props.visible,
  (v) => {
    if (v) {
      reset();
      document.addEventListener('keydown', onKeydown);
      nextTick(() => { if (textareaRef.value) textareaRef.value.focus(); });
    } else {
      document.removeEventListener('keydown', onKeydown);
    }
  },
);
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown);
  clearTimeout(autoCloseTimer);
});
</script>

<template>
  <Teleport to="body">
    <Transition name="fb">
      <div v-if="visible" class="fb-mask" @click.self="close">
        <div class="fb-card" role="dialog" aria-modal="true" aria-label="意见反馈">
          <!-- 提交成功 -->
          <div v-if="done" class="fb-done">
            <span class="fb-done-ic"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check"/></svg></span>
            <h3 class="fb-done-title">反馈已收到</h3>
            <p class="fb-done-text">感谢你的意见，我会认真看完并尽快处理。</p>
            <button type="button" class="fb-btn primary" @click="close">好的</button>
          </div>

          <!-- 填写表单 -->
          <template v-else>
            <header class="fb-head">
              <div class="fb-head-tx">
                <h3 class="fb-title">意见反馈</h3>
                <p class="fb-sub">遇到问题或有好想法，都可以在这里告诉我</p>
              </div>
              <button type="button" class="fb-close" title="关闭" @click="close">
                <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg>
              </button>
            </header>

            <div class="fb-body">
              <div class="fb-field">
                <label class="fb-label">反馈类型</label>
                <div class="fb-seg">
                  <button
                    v-for="c in CATS" :key="c.key"
                    type="button" class="fb-seg-btn" :class="{ on: form.category === c.key }"
                    @click="form.category = c.key"
                  >
                    <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(c.icon)"/></svg><span>{{ c.key }}</span>
                  </button>
                </div>
                <p class="fb-hint">{{ catHint }}</p>
              </div>

              <div class="fb-field">
                <div class="fb-label-row">
                  <label class="fb-label">具体内容</label>
                  <span class="fb-counter" :class="{ warn: nearLimit }">{{ count }} / {{ MAX }}</span>
                </div>
                <textarea
                  ref="textareaRef"
                  v-model="form.content"
                  class="fb-textarea"
                  :maxlength="MAX"
                  rows="6"
                  placeholder="说说遇到了什么问题，或者希望怎么改进。写清楚在哪个页面、做了什么、出现了什么情况，会更容易处理。"
                ></textarea>
              </div>

              <p v-if="errMsg" class="fb-err"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-circle-exclamation"/></svg>{{ errMsg }}</p>
            </div>

            <footer class="fb-foot">
              <div class="fb-btns">
                <button type="button" class="fb-btn ghost" @click="close">取消</button>
                <button type="button" class="fb-btn primary" :disabled="!canSubmit" @click="submit">
                  <svg class="ui-svg" :class="{ 'ui-spin': sending }" aria-hidden="true"><use :href="iconHref(sending ? 'circle-notch' : 'paper-plane')"/></svg>
                  {{ sending ? '提交中…' : '提交反馈' }}
                </button>
              </div>
            </footer>
          </template>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.fb-mask {
  position: fixed;
  inset: 0;
  z-index: 116000;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(16, 24, 40, 0.44);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
}
/* 纯白不透明卡片 */
.fb-card {
  position: relative;
  display: flex;
  flex-direction: column;
  width: min(520px, calc(100vw - 32px));
  max-height: calc(100vh - 48px);
  overflow: hidden;
  background: #ffffff;
  border: 1px solid #e9ebef;
  border-radius: 14px;
  box-shadow: 0 18px 44px rgba(16, 24, 40, 0.16);
}

/* 头部 */
.fb-head {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  padding: 22px 24px 16px;
  border-bottom: 1px solid #f1f2f4;
}
.fb-head-tx { flex: 1; min-width: 0; }
.fb-title { margin: 0; font-size: 17px; font-weight: 700; color: #101828; letter-spacing: -0.2px; }
.fb-sub { margin: 6px 0 0; font-size: 12.5px; line-height: 1.6; color: #667085; }
.fb-close {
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
.fb-close:hover { background: #f2f4f7; color: #344054; }

/* 表单主体 */
.fb-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 18px 24px 4px;
}
.fb-field { margin-bottom: 18px; }
.fb-label { display: block; font-size: 12.5px; font-weight: 600; color: #344054; margin-bottom: 8px; }
.fb-label-row { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.fb-counter { font-size: 12px; color: #98a2b3; font-variant-numeric: tabular-nums; }
.fb-counter.warn { color: #f59e0b; }

/* 类型：分段控件，不是悬浮胶囊 */
.fb-seg {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 2px;
  padding: 3px;
  background: #f2f4f7;
  border-radius: 10px;
}
.fb-seg-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 8px 4px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #667085;
  font-family: inherit;
  font-size: 12.5px;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.15s, color 0.15s, box-shadow 0.15s;
}.fb-seg-btn .ui-svg { font-size: 11px; opacity: 0.8; }
.fb-seg-btn:hover { color: var(--accent, #4338ca); }
.fb-seg-btn.on {
  background: #ffffff;
  color: var(--accent, #4338ca);
  font-weight: 700;
  box-shadow: 0 1px 3px rgba(16, 24, 40, 0.12);
}
.fb-hint { margin: 8px 0 0; font-size: 12px; color: #98a2b3; }

.fb-textarea {
  width: 100%;
  min-height: 148px;
  padding: 12px 14px;
  border: 1px solid #e4e7ec;
  border-radius: 10px;
  background: #ffffff;
  color: #101828;
  font-family: inherit;
  font-size: 13.5px;
  line-height: 1.7;
  resize: vertical;
  box-sizing: border-box;
  transition: border-color 0.15s, box-shadow 0.15s;
}
.fb-textarea::placeholder { color: #a8b3c2; }
.fb-textarea:focus {
  outline: none;
  border-color: var(--accent, #4338ca);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent, #4338ca) 12%, transparent);
}
.fb-err {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 0 0 14px;
  padding: 9px 12px;
  border-radius: 9px;
  background: #fef3f2;
  color: #b42318;
  font-size: 12.5px;
}

/* 底部 */
.fb-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 14px;
  flex-wrap: wrap;
  padding: 14px 24px 18px;
  margin-top: 14px;
  border-top: 1px solid #f1f2f4;
}
.fb-btns { display: flex; align-items: center; gap: 10px; margin-left: auto; }
.fb-btn {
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
.fb-btn.ghost { background: #ffffff; border-color: #e4e7ec; color: #475467; }
.fb-btn.ghost:hover { background: #f9fafb; color: #101828; border-color: #d0d5dd; }
.fb-btn.primary { background: var(--accent, #4338ca); color: #ffffff; }
.fb-btn.primary:hover:not(:disabled) { background: var(--accent-dark, #372fa8); }
.fb-btn.primary:disabled { opacity: 0.45; cursor: not-allowed; }

/* 提交成功 */
.fb-done { padding: 40px 28px 28px; text-align: center; }
.fb-done-ic {
  width: 52px;
  height: 52px;
  margin: 0 auto 16px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  font-size: 20px;
  color: var(--accent, #4338ca);
  background: color-mix(in srgb, var(--accent, #4338ca) 12%, transparent);
}
.fb-done-title { margin: 0; font-size: 17px; font-weight: 700; color: #101828; }
.fb-done-text { margin: 8px 0 22px; font-size: 13px; line-height: 1.6; color: #667085; }

/* 动画 */
.fb-enter-active { transition: opacity 0.2s ease; }
.fb-leave-active { transition: opacity 0.15s ease; }
.fb-enter-from, .fb-leave-to { opacity: 0; }
.fb-enter-active .fb-card { animation: fbPop 0.26s cubic-bezier(0.34, 1.4, 0.64, 1) both; }
@keyframes fbPop {
  from { opacity: 0; transform: scale(0.97) translateY(8px); }
  to { opacity: 1; transform: scale(1) translateY(0); }
}

@media (max-width: 480px) {
  .fb-head { padding: 18px 18px 14px; }
  .fb-body { padding: 16px 18px 4px; }
  .fb-foot { padding: 12px 18px 16px; }
  .fb-seg { grid-template-columns: repeat(2, 1fr); }
  .fb-btns { width: 100%; margin-left: 0; }
  .fb-btn { flex: 1; }
}
</style>