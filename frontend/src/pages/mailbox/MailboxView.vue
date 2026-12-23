<script setup>
/**
 * 反馈信箱（管理员专属）：查看用户反馈，并可直接「回复 TA」给提交人发站内信。
 * 写信弹窗与 /inbox 共用 MessageComposer，发出去的信在对方收件箱里可见。
 */
import { computed, onMounted, ref } from 'vue';
import http from '@/api/http';
import MessageComposer from '@/components/MessageComposer.vue';
import { useUserStore } from '@/stores/userStore';

const userStore = useUserStore();

const loading = ref(true);
const feedbacks = ref([]);
const filter = ref('all'); // all | unread
const sent = ref([]);
const toast = ref(null);
let toastTimer = null;

const unreadCount = computed(() => feedbacks.value.filter((f) => !f.is_read).length);
const shown = computed(() =>
  filter.value === 'unread' ? feedbacks.value.filter((f) => !f.is_read) : feedbacks.value
);
const replyCountMap = computed(() => {
  const map = {};
  sent.value.forEach((m) => {
    const key = String(m.toUser || '').toLowerCase();
    if (key) map[key] = (map[key] || 0) + 1;
  });
  return map;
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

function replyCount(f) {
  return replyCountMap.value[String(f.username || '').toLowerCase()] || 0;
}

async function load() {
  loading.value = true;
  try {
    const r = await http('/api/admin/system/feedbacks');
    feedbacks.value = r.feedbacks || [];
    userStore.setUnreadFeedbacks(r.unread || 0);
  } catch (_) {
    feedbacks.value = [];
  } finally {
    loading.value = false;
  }
  loadSent();
}

async function loadSent() {
  try {
    const r = await http('/api/messages/sent');
    sent.value = r.sent || [];
  } catch (_) {
    sent.value = [];
  }
}

async function readOne(f) {
  try {
    await http(`/api/admin/system/feedbacks/${f.id}/read`, { method: 'POST' });
    f.is_read = 1;
    userStore.setUnreadFeedbacks(unreadCount.value);
  } catch (_) {
    showToast('err', '操作失败，请重试');
  }
}

async function readAll() {
  if (!unreadCount.value) return;
  try {
    await http('/api/admin/system/feedbacks/read-all', { method: 'POST' });
    feedbacks.value.forEach((f) => { f.is_read = 1; });
    userStore.setUnreadFeedbacks(0);
    showToast('ok', '已全部标记为已读');
  } catch (_) {
    showToast('err', '操作失败，请重试');
  }
}

async function removeOne(f) {
  if (!window.confirm(`删除来自 ${f.username} 的这条反馈？`)) return;
  try {
    await http(`/api/admin/system/feedbacks/${f.id}`, { method: 'DELETE' });
    const wasUnread = !f.is_read;
    feedbacks.value = feedbacks.value.filter((x) => x.id !== f.id);
    if (wasUnread) userStore.setUnreadFeedbacks(unreadCount.value);
    showToast('ok', '已删除');
  } catch (_) {
    showToast('err', '删除失败，请重试');
  }
}

// ===== 写信（与收件箱共用） =====
const composerOpen = ref(false);
const replyTarget = ref({ to: '', title: '', quote: '', sourceLabel: '' });

function openCompose() {
  replyTarget.value = { to: '', title: '', quote: '', sourceLabel: '' };
  composerOpen.value = true;
}

function replyTo(f) {
  replyTarget.value = {
    to: f.username || '',
    title: '回复你的反馈',
    quote: f.content || '',
    sourceLabel: `回复 ${f.username || '这位同学'} 的「${f.category || '反馈'}」`,
  };
  composerOpen.value = true;
  if (!f.is_read) readOne(f);
}

function onSent(payload) {
  showToast('ok', `已发给 ${payload.to}`);
  loadSent();
}

onMounted(load);
</script>

<template>
  <div class="mailbox-view">
    <header class="mb-head">
      <div class="mb-head-tx">
        <span class="mb-head-ic"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-comment-dots"/></svg></span>
        <div>
          <h2>反馈信箱</h2>
          <p>看完可以直接回复对方，信件会出现在对方的收件箱里</p>
        </div>
      </div>
      <div class="mb-head-acts">
        <button class="mb-btn primary" @click="openCompose">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-pen-to-square"/></svg> 写新信
        </button>
        <button v-if="unreadCount > 0" class="mb-btn" @click="readAll">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check-double"/></svg> 全部已读
        </button>
        <button class="mb-btn" @click="load"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-rotate"/></svg> 刷新</button>
      </div>
    </header>

    <div class="mb-stats">
      <button class="mb-stat" :class="{ on: filter === 'all' }" @click="filter = 'all'">
        <span class="mb-stat-n">{{ feedbacks.length }}</span>
        <span class="mb-stat-tx"><b>全部反馈</b><small>来自学习者</small></span>
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-comments"/></svg>
      </button>
      <button class="mb-stat" :class="{ on: filter === 'unread' }" @click="filter = 'unread'">
        <span class="mb-stat-n alert">{{ unreadCount }}</span>
        <span class="mb-stat-tx"><b>待处理</b><small>还没看过的反馈</small></span>
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-bell"/></svg>
      </button>
    </div>

    <div v-if="loading" class="mb-empty">
      <svg class="ui-svg ui-spin" aria-hidden="true"><use href="/icons/nav-icons.svg#i-circle-notch"/></svg>
      <p>加载中…</p>
    </div>

    <div v-else-if="!shown.length" class="mb-empty">
      <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-envelope-open"/></svg>
      <p>{{ filter === 'unread' ? '没有待处理的反馈' : '还没有收到反馈' }}</p>
      <p class="mb-empty-sub">用户在「设置 → 提交反馈」发送的内容会出现在这里</p>
    </div>

    <ul v-else class="mb-list">
      <li v-for="f in shown" :key="f.id" class="mb-item" :class="{ unread: !f.is_read }">
        <div class="mb-item-head">
          <span class="mb-user">
            <span class="mb-avatar">{{ (f.username || '?').slice(0, 1).toUpperCase() }}</span>
            <span class="mb-user-tx">
              <b>{{ f.username || '匿名' }}</b>
              <small>{{ fmtTime(f.created_at) }}</small>
            </span>
          </span>
          <span class="mb-head-right">
            <span class="mb-cat" :data-cat="f.category">{{ f.category }}</span>
            <span v-if="replyCount(f)" class="mb-replied"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-reply"/></svg> 已回复 {{ replyCount(f) }} 次</span>
            <span v-if="!f.is_read" class="mb-dot" title="未读"></span>
          </span>
        </div>
        <p class="mb-content">{{ f.content }}</p>
        <div class="mb-item-acts">
          <button class="mb-btn primary sm" @click="replyTo(f)">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-reply"/></svg> 回复 TA
          </button>
          <button v-if="!f.is_read" class="mb-btn sm" @click="readOne(f)">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check"/></svg> 标记已读
          </button>
          <button class="mb-btn sm danger" @click="removeOne(f)">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-trash-can"/></svg> 删除
          </button>
        </div>
      </li>
    </ul>

    <MessageComposer
      v-model:open="composerOpen"
      :to="replyTarget.to"
      :title="replyTarget.title"
      :quote="replyTarget.quote"
      :source-label="replyTarget.sourceLabel"
      @sent="onSent"
    />

    <Transition name="mb-toast">
      <div v-if="toast" class="mb-toast" :class="toast.type">{{ toast.msg }}</div>
    </Transition>
  </div>
</template>

<style scoped>
.mailbox-view { max-width: 900px; margin: 0 auto; padding: 26px 22px 46px; }
.mb-head {
  display: flex; align-items: center; justify-content: space-between; gap: 14px;
  flex-wrap: wrap; padding: 20px 22px; margin-bottom: 16px;
  border: 1px solid var(--border); border-radius: 16px;
  background: linear-gradient(115deg, rgba(var(--accent-rgb, 67, 56, 202), 0.09), transparent 62%), var(--surface);
}
.mb-head-tx { display: flex; align-items: center; gap: 14px; min-width: 0; }
.mb-head-ic {
  flex-shrink: 0; width: 44px; height: 44px; display: grid; place-items: center;
  border-radius: 13px; background: var(--accent); color: #fff; font-size: 1.15rem;
  box-shadow: 0 6px 18px rgba(var(--accent-rgb, 67, 56, 202), 0.24);
}
.mb-head h2 { margin: 0; font-size: 1.22rem; font-weight: 700; color: var(--text); }
.mb-head p { margin: 5px 0 0; font-size: .78rem; color: var(--text-secondary); }
.mb-head-acts { display: flex; gap: 8px; flex-wrap: wrap; }
.mb-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  padding: 7px 14px; border-radius: 9px;
  border: 1px solid var(--border); background: var(--surface); color: var(--text);
  font-size: .8rem; cursor: pointer; font-family: inherit;
  transition: border-color .15s, color .15s, background .15s, transform .15s;
}
.mb-btn:hover { border-color: var(--accent); color: var(--accent); }
.mb-btn:active { transform: translateY(1px); }
.mb-btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
.mb-btn.primary:hover { color: #fff; filter: brightness(1.06); }
.mb-btn.sm { padding: 6px 12px; font-size: .75rem; }
.mb-btn.danger:hover { border-color: #e04848; color: #e04848; }

.mb-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 16px; }
.mb-stat {
  display: flex; align-items: center; gap: 13px; text-align: left;
  padding: 15px 18px; border: 1px solid var(--border); border-radius: 14px;
  background: var(--surface); color: var(--text); font-family: inherit; cursor: pointer;
  transition: border-color .15s, box-shadow .15s;
}
.mb-stat:hover { border-color: var(--accent); }
.mb-stat.on { border-color: var(--accent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 28%, transparent); }
.mb-stat-n { font-size: 1.65rem; font-weight: 800; line-height: 1; color: var(--accent); font-variant-numeric: tabular-nums; }
.mb-stat-n.alert { color: #e04848; }
.mb-stat-tx { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.mb-stat-tx b { font-size: .84rem; font-weight: 700; }
.mb-stat-tx small { font-size: .72rem; color: var(--muted); }.mb-stat > .ui-svg { margin-left: auto; font-size: 1.2rem; color: var(--accent); opacity: .3; }

.mb-empty { text-align: center; padding: 62px 20px; color: var(--muted); border: 1px dashed var(--border); border-radius: 16px; }.mb-empty .ui-svg { font-size: 2.3rem; opacity: .4; margin-bottom: 12px; }
.mb-empty p { margin: 4px 0; font-size: .95rem; }
.mb-empty-sub { font-size: .78rem !important; opacity: .75; }
.mb-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
.mb-item {
  position: relative; overflow: hidden;
  border: 1px solid var(--border); border-radius: 15px;
  padding: 15px 18px 13px; background: var(--surface);
  transition: border-color .15s, box-shadow .15s, transform .15s;
}
.mb-item:hover { box-shadow: 0 8px 24px rgba(120, 130, 200, .1); transform: translateY(-1px); }
.mb-item.unread { border-color: rgba(224, 72, 72, .38); }
.mb-item.unread::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: #e04848; }
.mb-item-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.mb-user { display: inline-flex; align-items: center; gap: 9px; min-width: 0; }
.mb-avatar {
  flex-shrink: 0; width: 34px; height: 34px; border-radius: 11px;
  display: inline-grid; place-items: center;
  background: linear-gradient(135deg, color-mix(in srgb, var(--accent) 18%, #fff), color-mix(in srgb, var(--accent) 8%, #fff));
  color: var(--accent); font-size: .82rem; font-weight: 800;
}
html.particle-dark .mb-avatar { background: rgba(var(--accent-rgb, 67, 56, 202), .24); color: #d5d0ff; }
.mb-user-tx { display: flex; flex-direction: column; line-height: 1.35; min-width: 0; }
.mb-user-tx b { font-size: .84rem; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mb-user-tx small { font-size: .7rem; color: var(--muted); }
.mb-head-right { display: inline-flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.mb-cat {
  font-size: .68rem; font-weight: 700; padding: 3px 10px; border-radius: 999px;
  background: #eff6ff; color: #2563eb;
}
.mb-cat[data-cat='问题反馈'] { background: #fef2f2; color: #dc2626; }
.mb-cat[data-cat='内容纠错'] { background: #fffbeb; color: #b45309; }
.mb-cat[data-cat='其他'] { background: #f3f4f6; color: #6b7280; }
html.particle-dark .mb-cat { background: rgba(59, 130, 246, .2); color: #a9c9ff; }
html.particle-dark .mb-cat[data-cat='问题反馈'] { background: rgba(220, 38, 38, .2); color: #ffb0b0; }
html.particle-dark .mb-cat[data-cat='内容纠错'] { background: rgba(217, 119, 6, .2); color: #ffd28a; }
html.particle-dark .mb-cat[data-cat='其他'] { background: rgba(148, 163, 184, .2); color: #cbd5e1; }
.mb-replied { display: inline-flex; align-items: center; gap: 4px; font-size: .7rem; font-weight: 600; color: #0c9d6c; }.mb-replied .ui-svg { font-size: .66rem; }
.mb-dot { width: 7px; height: 7px; border-radius: 50%; background: #e04848; }
.mb-content {
  margin: 12px 0; padding: 11px 14px; border-radius: 10px;
  background: color-mix(in srgb, var(--accent) 4%, transparent);
  font-size: .86rem; line-height: 1.75; color: var(--text);
  white-space: pre-wrap; word-break: break-word;
}
.mb-item-acts { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
.mb-toast {
  position: fixed; bottom: 28px; left: 50%; transform: translateX(-50%);
  padding: 10px 22px; border-radius: 999px; font-size: .82rem; font-weight: 600;
  color: #fff; box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18); z-index: 300;
}
.mb-toast.ok { background: #10b981; }
.mb-toast.err { background: #e04848; }
.mb-toast-enter-active, .mb-toast-leave-active { transition: all .25s; }
.mb-toast-enter-from, .mb-toast-leave-to { opacity: 0; transform: translate(-50%, 8px); }
@media (max-width: 640px) {
  .mailbox-view { padding: 18px 14px 34px; }
  .mb-head { padding: 16px; }
  .mb-head-acts { width: 100%; }
  .mb-head-acts .mb-btn { flex: 1; }
  .mb-stats { gap: 8px; }
  .mb-stat { padding: 12px 13px; gap: 9px; }.mb-stat > .ui-svg { display: none; }
  .mb-item { padding: 14px; }
  .mb-item-acts .mb-btn { flex: 1; }
}
</style>
