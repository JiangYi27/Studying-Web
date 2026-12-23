<script setup>
import { iconHref } from '@/lib/uiIcon';
/**
 * 共用写信弹窗：收件箱「写新信」和反馈信箱「回复 TA」都走这里。
 * 可从反馈页带入 to / title / quote（原反馈引用），发完由父组件决定提示语与刷新。
 */
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import http from '@/api/http';

const props = defineProps({
  open: { type: Boolean, default: false },
  to: { type: String, default: '' },
  title: { type: String, default: '' },
  quote: { type: String, default: '' },
  sourceLabel: { type: String, default: '' },
});
const emit = defineEmits(['update:open', 'sent']);

const MAX = 4000;
const recipients = ref([]);
const recipientsLoaded = ref(false);
const recipientQuery = ref('');
const form = ref({ to: '', title: '', content: '' });
const sending = ref(false);
const errMsg = ref('');
const searchRef = ref(null);
const contentRef = ref(null);

const count = computed(() => (form.value.content || '').length);
const nearLimit = computed(() => count.value >= MAX - 200);
const picked = computed(() => recipients.value.find((u) => u.username === form.value.to));
const unknownRecipient = computed(
  () => !!form.value.to && recipientsLoaded.value && !picked.value
);
const canSend = computed(
  () => !!form.value.to && !!form.value.content.trim() && !sending.value
);

const filteredRecipients = computed(() => {
  const q = recipientQuery.value.trim().toLowerCase();
  if (!q) return recipients.value;
  return recipients.value.filter(
    (u) =>
      u.username.toLowerCase().includes(q) ||
      (u.displayName || '').toLowerCase().includes(q)
  );
});

async function loadRecipients() {
  if (recipientsLoaded.value) return;
  try {
    const r = await http('/api/messages/recipients');
    recipients.value = r.recipients || [];
  } catch (_) {
    errMsg.value = '收件人列表没加载出来，可以直接输入用户名试试';
  } finally {
    recipientsLoaded.value = true;
  }
}

function close() {
  if (sending.value) return;
  emit('update:open', false);
}

function pickRecipient(u) {
  form.value.to = u.username;
  recipientQuery.value = u.displayName || u.username;
  errMsg.value = '';
}

async function sendMail() {
  if (!canSend.value) return;
  if (unknownRecipient.value) {
    errMsg.value = '这个账号已经不能收信了，请换一个收件人';
    return;
  }
  sending.value = true;
  errMsg.value = '';
  try {
    await http('/api/messages/send', {
      method: 'POST',
      body: {
        to: form.value.to,
        title: form.value.title,
        content: form.value.content,
      },
    });
    emit('sent', { to: form.value.to, title: form.value.title, content: form.value.content });
    emit('update:open', false);
  } catch (e) {
    errMsg.value = (e && e.message) || '没发出去，请检查网络后再试一次';
  } finally {
    sending.value = false;
  }
}

function onKeydown(e) {
  if (e.key === 'Escape') {
    e.preventDefault();
    close();
  } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    sendMail();
  }
}

watch(
  () => props.open,
  async (v) => {
    if (v) {
      form.value = {
        to: props.to || '',
        title: props.title || (props.quote ? '回复你的反馈' : ''),
        content: '',
      };
      recipientQuery.value = props.to || '';
      errMsg.value = '';
      document.addEventListener('keydown', onKeydown);
      await loadRecipients();
      if (props.to) recipientQuery.value = (picked.value && picked.value.displayName) || props.to;
      nextTick(() => {
        if (props.to && contentRef.value) contentRef.value.focus();
        else if (searchRef.value) searchRef.value.focus();
      });
    } else {
      document.removeEventListener('keydown', onKeydown);
    }
  }
);
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown));
</script>

<template>
  <Teleport to="body">
    <Transition name="mc">
      <div v-if="open" class="mc-mask" @click.self="close">
        <div class="mc-card" role="dialog" aria-modal="true" aria-label="写新信">
          <header class="mc-head">
            <div class="mc-head-tx">
              <h3 class="mc-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-pen-to-square"/></svg> 写新信</h3>
              <p class="mc-sub">{{ sourceLabel || '写给指定账号，对方会在收件箱里看到' }}</p>
            </div>
            <button type="button" class="mc-close" title="关闭" @click="close">
              <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg>
            </button>
          </header>

          <div class="mc-body">
            <div v-if="quote" class="mc-quote">
              <div class="mc-quote-label"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-quote-left"/></svg> 对方的原话</div>
              <p>{{ quote }}</p>
            </div>

            <div class="mc-field">
              <label class="mc-label">收件人</label>
              <input
                ref="searchRef"
                v-model="recipientQuery"
                type="text"
                class="mc-input"
                placeholder="输入用户名或昵称搜索"
                autocomplete="off"
              >
              <div v-if="filteredRecipients.length" class="mc-people">
                <button
                  v-for="u in filteredRecipients.slice(0, 8)"
                  :key="u.username"
                  type="button"
                  class="mc-person"
                  :class="{ on: form.to === u.username }"
                  @click="pickRecipient(u)"
                >
                  <span class="mc-person-avatar">{{ (u.displayName || u.username).slice(0, 1).toUpperCase() }}</span>
                  <span class="mc-person-tx">
                    <b>{{ u.displayName || u.username }}</b>
                    <small>{{ u.username }}</small>
                  </span>
                  <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check-circle"/></svg>
                </button>
              </div>
              <p v-if="form.to" class="mc-picked" :class="{ bad: unknownRecipient }">
                <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(unknownRecipient ? 'circle-exclamation' : 'circle-check')"/></svg>
                {{ unknownRecipient ? '这个账号已不能收信' : `已选：${picked ? picked.displayName : form.to}` }}
              </p>
            </div>

            <div class="mc-field">
              <div class="mc-label-row">
                <label class="mc-label">标题 <em>（可不填）</em></label>
              </div>
              <input
                v-model="form.title"
                type="text"
                class="mc-input"
                maxlength="120"
                placeholder="例如：关于你提的建议"
              >
            </div>

            <div class="mc-field">
              <div class="mc-label-row">
                <label class="mc-label">内容</label>
                <span class="mc-counter" :class="{ warn: nearLimit }">{{ count }} / {{ MAX }}</span>
              </div>
              <textarea
                ref="contentRef"
                v-model="form.content"
                class="mc-textarea"
                :maxlength="MAX"
                rows="7"
                placeholder="写下你想对他说的话…"
              ></textarea>
            </div>

            <p v-if="errMsg" class="mc-err"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-circle-exclamation"/></svg>{{ errMsg }}</p>
          </div>

          <footer class="mc-foot">
            <span class="mc-tip">Ctrl + Enter 发送</span>
            <div class="mc-btns">
              <button type="button" class="mc-btn ghost" @click="close">取消</button>
              <button type="button" class="mc-btn primary" :disabled="!canSend" @click="sendMail">
                <svg class="ui-svg" :class="{ 'ui-spin': sending }" aria-hidden="true"><use :href="iconHref(sending ? 'circle-notch' : 'paper-plane')"/></svg>
                {{ sending ? '发送中…' : '发送' }}
              </button>
            </div>
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.mc-mask {
  position: fixed; inset: 0; z-index: 116000;
  display: grid; place-items: center; padding: 20px;
  background: rgba(16, 24, 40, 0.46);
  backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px);
}
.mc-card {
  display: flex; flex-direction: column;
  width: min(560px, 100%); max-height: calc(100vh - 48px);
  overflow: hidden; background: #ffffff;
  border: 1px solid #e9ebef; border-radius: 16px;
  box-shadow: 0 20px 56px rgba(16, 24, 40, 0.22);
}
.mc-head {
  display: flex; align-items: flex-start; gap: 16px;
  padding: 20px 24px 16px; border-bottom: 1px solid #f1f2f4;
  background: linear-gradient(135deg, rgba(var(--accent-rgb, 67, 56, 202), 0.07), transparent 70%);
}
.mc-head-tx { flex: 1; min-width: 0; }
.mc-title { margin: 0; font-size: 17px; font-weight: 700; color: #101828; }.mc-title .ui-svg { margin-right: 8px; color: var(--accent, #4338ca); }
.mc-sub { margin: 5px 0 0; font-size: 12.5px; line-height: 1.5; color: #667085; }
.mc-close {
  flex-shrink: 0; width: 28px; height: 28px; display: grid; place-items: center;
  border: 0; border-radius: 7px; background: transparent; color: #98a2b3;
  font-size: 14px; cursor: pointer; transition: background 0.15s, color 0.15s;
}
.mc-close:hover { background: #f2f4f7; color: #344054; }
.mc-body { flex: 1; min-height: 0; overflow-y: auto; padding: 18px 24px 4px; }
.mc-quote {
  margin: 0 0 18px; padding: 11px 14px;
  border-left: 3px solid var(--accent, #4338ca); border-radius: 0 9px 9px 0;
  background: #f7f8fc;
}
.mc-quote-label { font-size: 11.5px; font-weight: 700; color: var(--accent, #4338ca); }.mc-quote-label .ui-svg { margin-right: 5px; }
.mc-quote p {
  margin: 6px 0 0; max-height: 92px; overflow-y: auto;
  font-size: 12.5px; line-height: 1.65; color: #475467;
  white-space: pre-wrap; word-break: break-word;
}
.mc-field { margin-bottom: 17px; }
.mc-label-row { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.mc-label { display: block; margin-bottom: 8px; font-size: 12.5px; font-weight: 600; color: #344054; }
.mc-label em { font-style: normal; font-weight: 400; font-size: 11.5px; color: #98a2b3; }
.mc-counter { font-size: 11.5px; color: #98a2b3; font-variant-numeric: tabular-nums; }
.mc-counter.warn { color: #f59e0b; }
.mc-input, .mc-textarea {
  width: 100%; box-sizing: border-box;
  padding: 10px 12px; border: 1px solid #e4e7ec; border-radius: 10px;
  background: #ffffff; color: #101828;
  font-family: inherit; font-size: 13.5px; line-height: 1.6;
  transition: border-color 0.15s, box-shadow 0.15s;
}
.mc-input::placeholder, .mc-textarea::placeholder { color: #a8b3c2; }
.mc-input:focus, .mc-textarea:focus {
  outline: none; border-color: var(--accent, #4338ca);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent, #4338ca) 12%, transparent);
}
.mc-textarea { min-height: 142px; resize: vertical; }
.mc-people {
  display: flex; flex-direction: column; gap: 2px;
  max-height: 168px; overflow-y: auto; margin-top: 8px; padding: 5px;
  border: 1px solid #eaecf0; border-radius: 10px; background: #fcfcfd;
}
.mc-person {
  display: flex; align-items: center; gap: 9px;
  padding: 7px 9px; border: 0; border-radius: 8px;
  background: transparent; text-align: left; font-family: inherit;
  color: #344054; cursor: pointer; transition: background 0.15s;
}
.mc-person:hover { background: #f2f4f7; }
.mc-person.on { background: color-mix(in srgb, var(--accent, #4338ca) 9%, #ffffff); }
.mc-person-avatar {
  flex-shrink: 0; width: 26px; height: 26px; display: grid; place-items: center;
  border-radius: 50%; background: #eaecf5; color: var(--accent, #4338ca);
  font-size: 11px; font-weight: 800;
}
.mc-person-tx { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
.mc-person-tx b { font-size: 12.5px; color: #101828; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mc-person-tx small { font-size: 11px; color: #98a2b3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.mc-person > .ui-svg { font-size: 14px; color: var(--accent, #4338ca); opacity: 0; }.mc-person.on > .ui-svg { opacity: 1; }
.mc-picked { margin: 8px 0 0; font-size: 12px; font-weight: 600; color: #039855; }
.mc-picked.bad { color: #b42318; }.mc-picked .ui-svg { margin-right: 5px; }
.mc-err {
  display: flex; align-items: center; gap: 7px;
  margin: 0 0 14px; padding: 9px 12px; border-radius: 9px;
  background: #fef3f2; color: #b42318; font-size: 12.5px;
}
.mc-foot {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  margin-top: 12px; padding: 14px 24px 18px; border-top: 1px solid #f1f2f4;
}
.mc-tip { font-size: 11.5px; color: #98a2b3; }
.mc-btns { display: flex; align-items: center; gap: 10px; margin-left: auto; }
.mc-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  height: 36px; padding: 0 18px; border: 1px solid transparent; border-radius: 9px;
  font-family: inherit; font-size: 13.5px; font-weight: 600; cursor: pointer;
  transition: background 0.15s, color 0.15s, border-color 0.15s;
}
.mc-btn.ghost { background: #ffffff; border-color: #e4e7ec; color: #475467; }
.mc-btn.ghost:hover { background: #f9fafb; border-color: #d0d5dd; color: #101828; }
.mc-btn.primary { background: var(--accent, #4338ca); color: #ffffff; }
.mc-btn.primary:hover:not(:disabled) { background: var(--accent-dark, #372fa8); }
.mc-btn.primary:disabled { opacity: 0.45; cursor: not-allowed; }
.mc-enter-active { transition: opacity 0.2s ease; }
.mc-leave-active { transition: opacity 0.15s ease; }
.mc-enter-from, .mc-leave-to { opacity: 0; }
.mc-enter-active .mc-card { animation: mcPop 0.26s cubic-bezier(0.34, 1.4, 0.64, 1) both; }
@keyframes mcPop {
  from { opacity: 0; transform: scale(0.97) translateY(8px); }
  to { opacity: 1; transform: scale(1) translateY(0); }
}
@media (max-width: 480px) {
  .mc-mask { padding: 12px; }
  .mc-head { padding: 18px 18px 14px; }
  .mc-body { padding: 16px 18px 4px; }
  .mc-foot { padding: 12px 18px 16px; }
  .mc-tip { display: none; }
  .mc-btns { width: 100%; }
  .mc-btn { flex: 1; }
}
</style>
