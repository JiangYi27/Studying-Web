<script setup>
import { iconHref } from '@/lib/uiIcon';
/**
 * 收件箱：所有人看「管理员发给自己的信」；管理员还能写新信、看「已发出」。
 * 与反馈信箱（/mailbox）联动：对反馈点「回复 TA」发出的信会出现在「已发出」里。
 */
import { computed, onMounted, ref } from 'vue';
import http from '@/api/http';
import MessageComposer from '@/components/MessageComposer.vue';
import { useUserStore } from '@/stores/userStore';

const userStore = useUserStore();
const isAdmin = computed(() => userStore.role === '管理员');

const loading = ref(true);
const messages = ref([]);
const sent = ref([]);
const filter = ref('all'); // all | unread | sent
const selected = ref(null);
const toast = ref(null);
let toastTimer = null;

const unreadCount = computed(() => messages.value.filter((m) => !m.isRead).length);
const shown = computed(() => {
  if (filter.value === 'sent') return sent.value;
  if (filter.value === 'unread') return messages.value.filter((m) => !m.isRead);
  return messages.value;
});

function showToast(type, msg) {
  toast.value = { type, msg };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.value = null; }, 2600);
}

function fmtTime(t) {
  if (!t) return '';
  const d = new Date(String(t).replace(' ', 'T'));
  if (isNaN(d)) return String(t).slice(0, 16);
  const diff = Date.now() - d.getTime();
  if (diff < 60_000) return '刚刚';
  if (diff < 3600_000) return Math.floor(diff / 60_000) + ' 分钟前';
  if (diff < 86400_000) return Math.floor(diff / 3600_000) + ' 小时前';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

async function load() {
  loading.value = true;
  try {
    const r = await http('/api/messages');
    messages.value = r.messages || [];
    userStore.setUnreadMessages(r.unread || 0);
    if (selected.value && filter.value !== 'sent') {
      const still = messages.value.find((m) => m.id === selected.value.id);
      selected.value = still || null;
    }
  } catch (_) {
    messages.value = [];
  } finally {
    loading.value = false;
  }
  if (isAdmin.value) loadSent();
}

async function loadSent() {
  try {
    const r = await http('/api/messages/sent');
    sent.value = r.sent || [];
  } catch (_) {
    sent.value = [];
  }
}

function switchFilter(next) {
  filter.value = next;
  selected.value = null;
}

async function openMessage(m) {
  selected.value = m;
  if (filter.value === 'sent' || m.isRead) return;
  try {
    await http(`/api/messages/${m.id}/read`, { method: 'POST' });
    m.isRead = true;
    userStore.setUnreadMessages(unreadCount.value);
  } catch (_) {
    // 已读失败不影响阅读
  }
}

async function readAll() {
  if (!unreadCount.value) return;
  try {
    await http('/api/messages/read-all', { method: 'POST' });
    messages.value.forEach((m) => { m.isRead = true; });
    userStore.setUnreadMessages(0);
    showToast('ok', '已全部标记为已读');
  } catch (_) {
    showToast('err', '操作失败，请重试');
  }
}

async function removeOne(m) {
  if (!window.confirm(`删除这封「${m.title}」？`)) return;
  try {
    await http(`/api/messages/${m.id}`, { method: 'DELETE' });
    const wasUnread = !m.isRead;
    messages.value = messages.value.filter((x) => x.id !== m.id);
    if (selected.value && selected.value.id === m.id) selected.value = null;
    if (wasUnread) userStore.setUnreadMessages(unreadCount.value);
    showToast('ok', '已删除');
  } catch (_) {
    showToast('err', '删除失败，请重试');
  }
}

// ===== 写信（与反馈信箱共用） =====
const composerOpen = ref(false);

function onSent(payload) {
  showToast('ok', `已发给 ${payload.to}`);
  loadSent();
}

onMounted(load);
</script>

<template>
  <div class="inbox-view">
    <header class="ib-head">
      <div class="ib-head-tx">
        <span class="ib-head-ic"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-mail"/></svg></span>
        <div>
          <h2>收件箱</h2>
          <p>{{ isAdmin ? '重要的事写进信里，对方一进来就能看到' : '管理员给你写的信都放在这里' }}</p>
        </div>
      </div>
      <div class="ib-head-acts">
        <button v-if="isAdmin" class="ib-btn primary" @click="composerOpen = true">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-pen-to-square"/></svg> 写新信
        </button>
        <button v-if="unreadCount > 0" class="ib-btn" @click="readAll">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check-double"/></svg> 全部已读
        </button>
        <button class="ib-btn" @click="load"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-rotate"/></svg> 刷新</button>
      </div>
    </header>

    <div class="ib-stats" :class="{ admin: isAdmin }">
      <button class="ib-stat" :class="{ on: filter === 'all' }" @click="switchFilter('all')">
        <span class="ib-stat-n">{{ messages.length }}</span>
        <span class="ib-stat-tx"><b>收到的信</b><small>来自管理员</small></span>
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-mail"/></svg>
      </button>
      <button class="ib-stat" :class="{ on: filter === 'unread' }" @click="switchFilter('unread')">
        <span class="ib-stat-n alert">{{ unreadCount }}</span>
        <span class="ib-stat-tx"><b>未读</b><small>还没打开的信</small></span>
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-bell"/></svg>
      </button>
      <button v-if="isAdmin" class="ib-stat" :class="{ on: filter === 'sent' }" @click="switchFilter('sent')">
        <span class="ib-stat-n ok">{{ sent.length }}</span>
        <span class="ib-stat-tx"><b>已发出</b><small>含反馈回复</small></span>
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-send"/></svg>
      </button>
    </div>

    <div class="ib-layout">
      <div class="ib-list-wrap">
        <div v-if="loading" class="ib-empty">
          <svg class="ui-svg ui-spin" aria-hidden="true"><use href="/icons/nav-icons.svg#i-circle-notch"/></svg>
          <p>加载中…</p>
        </div>
        <div v-else-if="!shown.length" class="ib-empty">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-envelope-open"/></svg>
          <p>{{ filter === 'unread' ? '没有未读信件' : filter === 'sent' ? '还没有发出去的信' : '收件箱还是空的' }}</p>
          <p class="ib-empty-sub">
            {{ filter === 'sent' ? '在反馈信箱点「回复 TA」，或者直接写新信' : isAdmin ? '点右上角「写新信」给学习者发一封吧' : '管理员给你发的信会出现在这里' }}
          </p>
        </div>
        <ul v-else class="ib-list">
          <li
            v-for="m in shown"
            :key="m.id"
            class="ib-item"
            :class="{ unread: filter !== 'sent' && !m.isRead, active: selected && selected.id === m.id }"
            @click="openMessage(m)"
          >
            <span class="ib-item-avatar">
              <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(filter === 'sent' ? 'paper-plane' : 'user-tie')"/></svg>
            </span>
            <div class="ib-item-main">
              <div class="ib-item-head">
                <span class="ib-from">{{ filter === 'sent' ? `发给 ${m.toUser}` : m.fromUser }}</span>
                <span v-if="filter !== 'sent' && !m.isRead" class="ib-dot" title="未读"></span>
                <span class="ib-time">{{ fmtTime(m.createdAt) }}</span>
              </div>
              <div class="ib-item-title">{{ m.title }}</div>
              <p class="ib-item-preview">{{ m.content }}</p>
            </div>
            <span v-if="filter === 'sent'" class="ib-read-tag" :class="{ seen: m.isRead }">
              {{ m.isRead ? '对方已读' : '未读' }}
            </span>
          </li>
        </ul>
      </div>

      <aside class="ib-detail" :class="{ empty: !selected }">
        <template v-if="selected">
          <div class="ib-detail-head">
            <h3>{{ selected.title }}</h3>
            <button class="ib-detail-close" title="收起" @click="selected = null">
              <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg>
            </button>
          </div>
          <div class="ib-detail-meta">
            <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(filter === 'sent' ? 'paper-plane' : 'user-tie')"/></svg>
            {{ filter === 'sent' ? `发给 ${selected.toUser}` : `来自 ${selected.fromUser}` }}
            <span class="ib-detail-time">{{ fmtTime(selected.createdAt) }}</span>
          </div>
          <div class="ib-detail-body">{{ selected.content }}</div>
          <div class="ib-detail-acts">
            <span v-if="filter === 'sent'" class="ib-read-tag" :class="{ seen: selected.isRead }">
              {{ selected.isRead ? '对方已读' : '对方还没读' }}
            </span>
            <button v-else class="ib-btn sm danger" @click="removeOne(selected)">
              <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-trash-can"/></svg> 删除
            </button>
          </div>
        </template>
        <div v-else class="ib-detail-placeholder">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-envelope-open-text"/></svg>
          <p>选择左侧信件查看详情</p>
        </div>
      </aside>
    </div>

    <MessageComposer v-model:open="composerOpen" @sent="onSent" />

    <Transition name="ib-toast">
      <div v-if="toast" class="ib-toast" :class="toast.type">{{ toast.msg }}</div>
    </Transition>
  </div>
</template>

<style scoped>
.inbox-view { max-width: 1100px; margin: 0 auto; padding: 26px 22px 46px; }
.ib-head {
  display: flex; align-items: center; justify-content: space-between; gap: 14px;
  flex-wrap: wrap; padding: 20px 22px; margin-bottom: 16px;
  border: 1px solid var(--border); border-radius: 16px;
  background: linear-gradient(115deg, rgba(var(--accent-rgb, 67, 56, 202), 0.09), transparent 62%), var(--surface);
}
.ib-head-tx { display: flex; align-items: center; gap: 14px; min-width: 0; }
.ib-head-ic {
  flex-shrink: 0; width: 44px; height: 44px; display: grid; place-items: center;
  border-radius: 13px; background: var(--accent); color: #fff; font-size: 1.15rem;
  box-shadow: 0 6px 18px rgba(var(--accent-rgb, 67, 56, 202), 0.24);
}
.ib-head h2 { margin: 0; font-size: 1.22rem; font-weight: 700; color: var(--text); }
.ib-head p { margin: 5px 0 0; font-size: .78rem; color: var(--text-secondary); }
.ib-head-acts { display: flex; gap: 8px; flex-wrap: wrap; }
.ib-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  padding: 7px 14px; border-radius: 9px;
  border: 1px solid var(--border); background: var(--surface); color: var(--text);
  font-size: .8rem; cursor: pointer; font-family: inherit;
  transition: border-color .15s, color .15s, transform .15s;
}
.ib-btn:hover:not(:disabled) { border-color: var(--accent); color: var(--accent); }
.ib-btn:active { transform: translateY(1px); }
.ib-btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
.ib-btn.primary:hover { color: #fff; filter: brightness(1.06); }
.ib-btn:disabled { opacity: .6; cursor: not-allowed; }
.ib-btn.sm { padding: 5px 11px; font-size: .74rem; }
.ib-btn.danger:hover { border-color: #e04848; color: #e04848; }

.ib-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 16px; }
.ib-stats.admin { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.ib-stat {
  display: flex; align-items: center; gap: 13px; text-align: left;
  padding: 14px 18px; border: 1px solid var(--border); border-radius: 14px;
  background: var(--surface); color: var(--text); font-family: inherit; cursor: pointer;
  transition: border-color .15s, box-shadow .15s;
}
.ib-stat:hover { border-color: var(--accent); }
.ib-stat.on { border-color: var(--accent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 28%, transparent); }
.ib-stat-n { font-size: 1.6rem; font-weight: 800; line-height: 1; color: var(--accent); font-variant-numeric: tabular-nums; }
.ib-stat-n.alert { color: #e04848; }
.ib-stat-n.ok { color: #0c9d6c; }
.ib-stat-tx { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.ib-stat-tx b { font-size: .84rem; font-weight: 700; }
.ib-stat-tx small { font-size: .72rem; color: var(--muted); }.ib-stat > .ui-svg { margin-left: auto; font-size: 1.2rem; color: var(--accent); opacity: .3; }

.ib-layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 16px; align-items: start; }
.ib-list-wrap { min-width: 0; }
.ib-empty { text-align: center; padding: 58px 20px; color: var(--muted); border: 1px dashed var(--border); border-radius: 16px; }.ib-empty .ui-svg { font-size: 2.3rem; opacity: .4; margin-bottom: 12px; }
.ib-empty p { margin: 4px 0; font-size: .95rem; }
.ib-empty-sub { font-size: .78rem !important; opacity: .75; }
.ib-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; max-height: 68vh; overflow-y: auto; }
.ib-item {
  display: flex; align-items: flex-start; gap: 11px;
  border: 1px solid var(--border); border-radius: 14px;
  padding: 13px 15px; background: var(--surface);
  cursor: pointer; transition: border-color .15s, box-shadow .15s, transform .15s;
}
.ib-item:hover { box-shadow: 0 8px 24px rgba(120, 130, 200, .1); transform: translateY(-1px); }
.ib-item.unread { border-color: rgba(224, 72, 72, .35); }
.ib-item.active { border-color: var(--accent); }
.ib-item-avatar {
  flex-shrink: 0; width: 34px; height: 34px; border-radius: 11px;
  display: grid; place-items: center; color: var(--accent);
  background: color-mix(in srgb, var(--accent) 10%, transparent); font-size: .85rem;
}
.ib-item.unread .ib-item-avatar { background: rgba(224, 72, 72, .1); color: #e04848; }
.ib-item-main { flex: 1; min-width: 0; }
.ib-item-head { display: flex; align-items: center; gap: 8px; }
.ib-from { font-size: .78rem; font-weight: 700; color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ib-dot { width: 7px; height: 7px; border-radius: 50%; background: #e04848; flex-shrink: 0; }
.ib-time { margin-left: auto; font-size: .7rem; color: var(--muted); white-space: nowrap; }
.ib-item-title { margin-top: 6px; font-size: .9rem; font-weight: 700; color: var(--text); }
.ib-item-preview { margin: 4px 0 0; font-size: .78rem; line-height: 1.5; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ib-read-tag { flex-shrink: 0; align-self: center; font-size: .68rem; font-weight: 700; padding: 3px 8px; border-radius: 999px; background: #f2f4f7; color: #667085; }
.ib-read-tag.seen { background: rgba(16, 185, 129, .12); color: #0c9d6c; }
html.particle-dark .ib-read-tag { background: rgba(148, 163, 184, .2); color: #cbd5e1; }
html.particle-dark .ib-read-tag.seen { background: rgba(16, 185, 129, .2); color: #7ee2bb; }
.ib-detail {
  position: sticky; top: 20px; min-height: 340px;
  border: 1px solid var(--border); border-radius: 16px;
  background: var(--surface); padding: 20px;
}
.ib-detail.empty { display: flex; align-items: center; justify-content: center; }
.ib-detail-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.ib-detail-head h3 { margin: 0; font-size: 1.05rem; color: var(--text); word-break: break-word; }
.ib-detail-close { border: none; background: transparent; color: var(--muted); cursor: pointer; font-size: 1rem; padding: 2px 6px; }
.ib-detail-close:hover { color: var(--text); }
.ib-detail-meta { display: flex; align-items: center; gap: 6px; margin-top: 12px; padding-bottom: 12px; border-bottom: 1px solid var(--border); font-size: .76rem; color: var(--muted); }.ib-detail-meta .ui-svg { color: var(--accent); }
.ib-detail-time { margin-left: auto; }
.ib-detail-body {
  margin: 18px 0; padding: 14px 16px; border-radius: 11px;
  background: color-mix(in srgb, var(--accent) 4%, transparent);
  font-size: .88rem; line-height: 1.9; color: var(--text);
  white-space: pre-wrap; word-break: break-word;
}
.ib-detail-acts { display: flex; gap: 8px; justify-content: flex-end; }
.ib-detail-placeholder { text-align: center; color: var(--muted); }.ib-detail-placeholder .ui-svg { font-size: 2.2rem; opacity: .35; }
.ib-detail-placeholder p { font-size: .85rem; margin-top: 10px; }
.ib-toast { position: fixed; bottom: 28px; left: 50%; transform: translateX(-50%); padding: 10px 22px; border-radius: 999px; font-size: .82rem; font-weight: 600; color: #fff; box-shadow: 0 8px 24px rgba(0,0,0,.18); z-index: 1000; }
.ib-toast.ok { background: #10b981; }
.ib-toast.err { background: #e04848; }
.ib-toast-enter-active, .ib-toast-leave-active { transition: all .25s; }
.ib-toast-enter-from, .ib-toast-leave-to { opacity: 0; transform: translate(-50%, 8px); }
@media (max-width: 900px) {
  .ib-layout { grid-template-columns: 1fr; }
  .ib-list { max-height: none; }
  .ib-detail { position: static; min-height: 200px; }
}
@media (max-width: 640px) {
  .inbox-view { padding: 18px 14px 34px; }
  .ib-head { padding: 16px; }
  .ib-head-acts { width: 100%; }
  .ib-head-acts .ib-btn { flex: 1; }
  .ib-stats, .ib-stats.admin { gap: 8px; }
  .ib-stat { padding: 12px 13px; gap: 9px; }.ib-stat > .ui-svg { display: none; }
  .ib-stat-tx small { display: none; }
}
</style>
