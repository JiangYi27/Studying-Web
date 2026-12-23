<template>
  <div class="notices-view">
    <div class="page-head">
      <div>
        <span class="eyebrow">Notices</span>
        <h1>功能更新公告</h1>
        <p>
          发布后，公告会弹窗提示用户，并自动投递一封到公告可见站点用户的收件箱；「重新推送」会再投递一次。
        </p>
      </div>
      <div class="panel-tools">
        <button class="btn btn-primary" @click="openNew">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-pen-to-square"/></svg>写一条新的
        </button>
      </div>
    </div>

    <!-- 统计 + 筛选 -->
    <div class="nt-bar">
      <div class="nt-seg">
        <button
          v-for="t in TABS" :key="t.key"
          class="nt-seg-btn" :class="{ active: tab === t.key }"
          @click="tab = t.key"
        >
          {{ t.label }}<span class="nt-seg-num">{{ tabCount(t.key) }}</span>
        </button>
      </div>
      <div class="nt-search">
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-search"/></svg>
        <input v-model="keyword" class="input" placeholder="搜标题、说明或标签" />
        <button v-if="keyword" class="nt-search-clear" title="清空" @click="keyword = ''">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg>
        </button>
      </div>
    </div>

    <div v-if="loading" class="panel">
      <div class="panel-body">
        <div v-for="i in 3" :key="i" class="skeleton" style="height: 84px; margin-bottom: 12px"></div>
      </div>
    </div>

    <div v-else-if="filtered.length" class="nt-list">
      <article v-for="n in filtered" :key="n.id" class="panel nt-card" :class="{ draft: !n.published }">
        <div class="nt-card-main">
          <div class="nt-card-head">
            <span class="tag" :class="n.published ? 'tag-green' : 'tag-gray'">
              <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(n.published ? 'circle-check' : 'pencil')"/></svg>
              {{ n.published ? '已发布' : '草稿' }}
            </span>
            <h3 class="nt-card-title">{{ n.title || '（未命名）' }}</h3>
          </div>

          <p v-if="n.summary" class="nt-card-desc">{{ n.summary }}</p>
          <p v-else class="nt-card-desc muted">没有写一句话说明</p>

          <div class="nt-card-meta">
            <span><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-tag"/></svg>{{ n.tag || '功能更新' }}</span>
            <span><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-sitemap"/></svg>{{ scopeText(n) }}</span>
            <span><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-list-check"/></svg>{{ (n.items || []).length }} 条更新点</span>
            <span v-if="n.published"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-clock"/></svg>{{ fmtTime(n.publishedAt || n.updatedAt) }}</span>
            <span v-else><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-clock"/></svg>更新于 {{ fmtTime(n.updatedAt) }}</span>
            <span v-if="n.revision > 1" title="已重新推送过"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-rotate-right"/></svg>第 {{ n.revision }} 次推送</span>
          </div>
        </div>

        <div class="nt-card-actions">
          <button class="btn btn-secondary btn-sm" @click="openPreview(n)">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-eye"/></svg>预览
          </button>
          <button class="btn btn-secondary btn-sm" @click="openEdit(n)">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-pen"/></svg>编辑
          </button>
          <button class="btn btn-secondary btn-sm" @click="togglePublish(n)">
            <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(n.published ? 'eye-slash' : 'paper-plane')"/></svg>
            {{ n.published ? '转草稿' : '发布' }}
          </button>
          <button v-if="n.published" class="btn btn-secondary btn-sm" @click="repush(n)">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-rotate-right"/></svg>重新推送
          </button>
          <button class="btn btn-ghost btn-sm nt-del" title="删除公告" aria-label="删除公告" @click="remove(n)">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-trash"/></svg>
          </button>
        </div>
      </article>
    </div>

    <div v-else-if="notices.length" class="panel">
      <div class="empty-state">
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-search"/></svg>
        <p>没有符合条件的公告</p>
        <button class="btn btn-secondary btn-sm" style="margin-top: 8px" @click="resetFilter">
          清空筛选条件
        </button>
      </div>
    </div>

    <div v-else class="panel">
      <div class="empty-state">
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-bullhorn"/></svg>
        <p>还没有任何公告</p>
        <button class="btn btn-primary btn-sm" style="margin-top: 8px" @click="openNew">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-pen-to-square"/></svg>写第一条公告
        </button>
      </div>
    </div>

    <!-- ============ 编辑弹窗：左边写，右边实时看 ============ -->
    <div v-if="editor.show" class="modal-mask" @click.self="closeEditor">
      <div class="modal nt-editor" role="dialog" aria-modal="true">
        <div class="modal-head">
          <h3>{{ editor.isNew ? '新建公告' : '编辑公告' }}</h3>
          <button class="modal-close" @click="closeEditor"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
        </div>

        <div class="nt-editor-body">
          <!-- 表单 -->
          <div class="nt-form">
            <div class="field">
              <label>标题</label>
              <input v-model="editor.form.title" class="input" maxlength="200" placeholder="例如：背单词全面优化" />
            </div>

            <div class="nt-row-2">
              <div class="field">
                <label>小标签</label>
                <input v-model="editor.form.tag" class="input" maxlength="32" placeholder="功能更新" />
              </div>
              <div class="field">
                <label>可见站点</label>
                <div class="nt-sites">
                  <label v-for="s in siteStore.sites" :key="s.key" class="check">
                    <input
                      type="checkbox"
                      :checked="editor.form.sites.includes(s.key)"
                      @change="toggleSite(s.key)"
                    />
                    {{ s.name }}
                  </label>
                  <span class="nt-sites-hint">{{ editor.form.sites.length ? '' : '都不勾选 = 全部站点可见' }}</span>
                </div>
              </div>
            </div>

            <div class="field">
              <label>一句话说明</label>
              <textarea
                v-model="editor.form.summary"
                class="textarea"
                maxlength="500"
                rows="2"
                placeholder="这条公告想说什么，一两句就够"
              ></textarea>
            </div>

            <div class="field">
              <label>更新点（最多 12 条）</label>
              <div class="nt-items">
                <div v-for="(it, i) in editor.form.items" :key="i" class="nt-item-row">
                  <button
                    type="button"
                    class="nt-icon-btn"
                    :class="{ open: iconPicker === i }"
                    title="选图标"
                    @click="toggleIconPicker(i)"
                  >
                    <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(it.icon || 'check')"/></svg>
                  </button>
                  <input v-model="it.title" class="input" placeholder="小标题，例如：每轮词量自己定" maxlength="60" />
                  <input v-model="it.text" class="input" placeholder="补充说明，可留空" maxlength="200" />
                  <div class="nt-row-tools">
                    <button class="nt-mini" title="上移" :disabled="i === 0" @click="moveItem(i, -1)">
                      <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-up"/></svg>
                    </button>
                    <button class="nt-mini" title="下移" :disabled="i === editor.form.items.length - 1" @click="moveItem(i, 1)">
                      <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-down"/></svg>
                    </button>
                    <button class="nt-mini danger" title="删除这一条" @click="removeItem(i)">
                      <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg>
                    </button>
                  </div>

                  <!-- 图标选择器 -->
                  <div v-if="iconPicker === i" class="nt-picker" :class="{ up: i >= editor.form.items.length - 2 }">
                    <div class="nt-picker-grid">
                      <button
                        v-for="ic in PICKER_ICONS" :key="ic.icon"
                        class="nt-picker-cell" :class="{ active: it.icon === ic.icon }"
                        :title="ic.label"
                        @click="pickIcon(ic.icon)"
                      >
                        <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(ic.icon)"/></svg>
                      </button>
                    </div>
                    <div class="nt-picker-foot">
                      <span class="nt-picker-label">自定义</span>
                      <input
                        :value="it.icon"
                        class="input"
                        placeholder="check"
                        @input="(e) => (it.icon = e.target.value)"
                      />
                      <button class="btn btn-secondary btn-sm" @click="iconPicker = -1">完成</button>
                    </div>
                  </div>
                </div>
              </div>
              <div class="nt-items-foot">
                <button class="btn btn-secondary btn-sm" @click="addItem">
                  <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-plus"/></svg>加一条
                </button>
                <span class="hint">点左边的方块挑图标，不用记图标名</span>
              </div>
            </div>

            <div class="nt-row-2">
              <div class="field">
                <label>按钮跳转页面</label>
                <select v-model="routePick" class="input" @change="onRoutePick">
                  <option value="">不设置按钮</option>
                  <optgroup v-for="g in ROUTE_GROUPS" :key="g.label" :label="g.label">
                    <option v-for="r in g.items" :key="r.to" :value="r.to">
                      {{ r.label }}（{{ r.to }}）
                    </option>
                  </optgroup>
                  <option value="__custom">自定义路径…</option>
                </select>
              </div>
              <div class="field">
                <label>按钮文案</label>
                <input
                  v-model="editor.form.ctaLabel"
                  class="input"
                  maxlength="64"
                  :placeholder="routePick ? '例如：去看看' : '先选一个跳转页面'"
                />
              </div>
            </div>

            <div v-if="routePick === '__custom'" class="field">
              <label>自定义路径</label>
              <input v-model="editor.form.ctaTo" class="input" maxlength="255" placeholder="/vocabulary" />
              <span class="hint">只能填站内路径，以 / 开头；填网址会被忽略</span>
            </div>

            <div class="field">
              <label>底部小字提示（可留空）</label>
              <input v-model="editor.form.tip" class="input" maxlength="255" placeholder="相关选项在页面右上角的「设置」里" />
            </div>

            <label class="check nt-publish">
              <input type="checkbox" v-model="editor.form.published" />
              保存后立即发布（不勾选就存为草稿，用户看不到）
            </label>
          </div>

          <!-- 实时预览 -->
          <aside class="nt-preview">
            <div class="nt-preview-head">
              <span><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-eye"/></svg>用户看到的样子</span>
              <span class="nt-preview-hint">边写边变，不用另开预览</span>
            </div>
            <div class="nt-preview-canvas">
              <NoticeCard :notice="livePreview" :show-close="false" />
            </div>
            <p class="nt-preview-note">
              <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-info"/></svg>
              按钮颜色取自站点主题，这里用默认色示意
            </p>
          </aside>
        </div>

        <div class="modal-foot">
          <button class="btn btn-secondary" @click="previewForm">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-up-right-and-down-left-from-center"/></svg>弹窗预览
          </button>
          <span class="nt-foot-gap"></span>
          <button class="btn btn-secondary" @click="closeEditor">取消</button>
          <button class="btn btn-primary" :disabled="saving" @click="save">
            <svg class="ui-svg ui-spin" v-if="saving" aria-hidden="true"><use href="/icons/nav-icons.svg#i-circle-notch"/></svg>
            {{ saving ? '保存中…' : (editor.form.published ? '保存并发布' : '存为草稿') }}
          </button>
        </div>
      </div>
    </div>

    <!-- 单条预览（复用用户端弹窗组件） -->
    <NoticeModal
      :visible="previewOpen"
      :notice="previewNotice"
      @close="previewOpen = false"
      @go="previewOpen = false"
    />
  </div>
</template>

<script setup>
import { iconHref } from '@/lib/uiIcon';
import { ref, reactive, computed, onBeforeUnmount } from 'vue';
import http, { toast, confirmDialog, registerAdminLeave } from './api.js';
import { useSiteStore } from './stores/site.js';
import { ROUTE_GROUPS, PICKER_ICONS } from './features.js';
import NoticeCard from '@/components/NoticeCard.vue';
import NoticeModal from '@/components/NoticeModal.vue';

const siteStore = useSiteStore();

const TABS = [
  { key: 'all', label: '全部' },
  { key: 'published', label: '已发布' },
  { key: 'draft', label: '草稿' },
];

const loading = ref(false);
const saving = ref(false);
const notices = ref([]);
const tab = ref('all');
const keyword = ref('');

const previewOpen = ref(false);
const previewNotice = ref(null);

const filtered = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  return notices.value.filter((n) => {
    if (tab.value === 'published' && !n.published) return false;
    if (tab.value === 'draft' && n.published) return false;
    if (!kw) return true;
    return [n.title, n.summary, n.tag].some((v) => String(v || '').toLowerCase().includes(kw));
  });
});

function tabCount(key) {
  if (key === 'published') return notices.value.filter((n) => n.published).length;
  if (key === 'draft') return notices.value.filter((n) => !n.published).length;
  return notices.value.length;
}

function resetFilter() {
  tab.value = 'all';
  keyword.value = '';
}

const blankItem = () => ({ icon: 'check', title: '', text: '' });
const blankForm = () => ({
  title: '',
  tag: '功能更新',
  summary: '',
  items: [blankItem()],
  ctaLabel: '',
  ctaTo: '',
  tip: '',
  sites: [],
  published: false,
});

const editor = reactive({ show: false, isNew: true, id: '', form: blankForm() });
const iconPicker = ref(-1);
const routePick = ref('');

// 实时预览：直接复用用户端卡片，写什么就看什么
const livePreview = computed(() => {
  const f = editor.form;
  return {
    id: editor.id || 'preview',
    revision: 1,
    tag: f.tag || '功能更新',
    title: f.title || '（还没填标题）',
    desc: f.summary,
    items: f.items
      .filter((it) => it.title || it.text)
      .map((it) => ({ icon: it.icon, title: it.title, text: it.text })),
    cta: f.ctaLabel && f.ctaTo ? { label: f.ctaLabel, to: f.ctaTo } : null,
    tip: f.tip,
    date: '',
  };
});

async function load() {
  loading.value = true;
  try {
    const data = await http('/api/admin/notices');
    notices.value = (data && data.notices) || [];
  } catch (e) {
    toast(e.message, 'error');
  }
  loading.value = false;
}

function fmtTime(t) {
  if (!t) return '—';
  return String(t).slice(0, 16).replace(/-/g, '.').replace('T', ' ');
}

function scopeText(n) {
  const list = n.sites || [];
  if (!list.length) return '全部站点';
  return list.map((k) => (siteStore.sites.find((s) => s.key === k) || {}).name || k).join('、');
}

/** 已有公告的 ctaTo 反查下拉选中项；不在预设里就切到自定义 */
const KNOWN_ROUTES = new Set(ROUTE_GROUPS.flatMap((g) => g.items.map((r) => r.to)));
function syncRoutePick() {
  const to = editor.form.ctaTo;
  if (!to) routePick.value = '';
  else routePick.value = KNOWN_ROUTES.has(to) ? to : '__custom';
}

function onRoutePick() {
  if (routePick.value === '__custom') return;
  editor.form.ctaTo = routePick.value;
  if (routePick.value && !editor.form.ctaLabel) editor.form.ctaLabel = '去看看';
}

function openNew() {
  editor.isNew = true;
  editor.id = '';
  editor.form = blankForm();
  iconPicker.value = -1;
  syncRoutePick();
  editor.show = true;
}

function openEdit(n) {
  editor.isNew = false;
  editor.id = n.id;
  editor.form = {
    title: n.title || '',
    tag: n.tag || '功能更新',
    summary: n.summary || '',
    items: (n.items && n.items.length ? n.items : [blankItem()]).map((it) => ({
      icon: it.icon || 'check',
      title: it.title || '',
      text: it.text || '',
    })),
    ctaLabel: n.ctaLabel || '',
    ctaTo: n.ctaTo || '',
    tip: n.tip || '',
    sites: [...(n.sites || [])],
    published: !!n.published,
  };
  iconPicker.value = -1;
  syncRoutePick();
  editor.show = true;
}

function closeEditor() {
  editor.show = false;
  iconPicker.value = -1;
}

function toggleIconPicker(i) {
  iconPicker.value = iconPicker.value === i ? -1 : i;
}
function pickIcon(icon) {
  const i = iconPicker.value;
  if (i < 0) return;
  editor.form.items[i].icon = icon;
}

function addItem() {
  if (editor.form.items.length >= 12) return toast('最多 12 条更新点', 'warning');
  editor.form.items.push(blankItem());
}
function removeItem(i) {
  if (editor.form.items.length <= 1) {
    editor.form.items.splice(0, 1, blankItem());
    iconPicker.value = -1;
    return;
  }
  editor.form.items.splice(i, 1);
  iconPicker.value = -1;
}
function moveItem(i, dir) {
  const j = i + dir;
  const list = editor.form.items;
  if (j < 0 || j >= list.length) return;
  const [row] = list.splice(i, 1);
  list.splice(j, 0, row);
  iconPicker.value = -1;
}
function toggleSite(key) {
  const arr = editor.form.sites;
  const i = arr.indexOf(key);
  if (i > -1) arr.splice(i, 1);
  else arr.push(key);
}

function payload() {
  const f = editor.form;
  return {
    title: (f.title || '').trim(),
    tag: (f.tag || '').trim(),
    summary: (f.summary || '').trim(),
    items: f.items
      .map((it) => ({
        icon: (it.icon || '').trim(),
        title: (it.title || '').trim(),
        text: (it.text || '').trim(),
      }))
      .filter((it) => it.title || it.text),
    ctaLabel: (f.ctaLabel || '').trim(),
    ctaTo: (f.ctaTo || '').trim(),
    tip: (f.tip || '').trim(),
    sites: [...f.sites],
    published: !!f.published,
  };
}

/** 不保存也能看：用当前表单内容打开真实弹窗 */
function previewForm() {
  previewNotice.value = livePreview.value;
  previewOpen.value = true;
}

function openPreview(n) {
  previewNotice.value = {
    id: n.id,
    revision: n.revision,
    tag: n.tag,
    title: n.title,
    desc: n.summary,
    items: n.items || [],
    cta: n.ctaLabel && n.ctaTo ? { label: n.ctaLabel, to: n.ctaTo } : null,
    tip: n.tip,
    date: (n.publishedAt || n.createdAt || '').slice(0, 10),
  };
  previewOpen.value = true;
}

async function save() {
  const body = payload();
  if (!body.title) return toast('请填写公告标题', 'error');
  if (body.ctaTo && !body.ctaLabel) return toast('选了跳转页面，还要填按钮文案', 'error');
  if (body.ctaLabel && !body.ctaTo) return toast('填了按钮文案，还要选一个跳转页面', 'error');

  saving.value = true;
  try {
    let res;
    if (editor.isNew) {
      res = await http('/api/admin/notices', { method: 'POST', body });
    } else {
      res = await http('/api/admin/notices/' + editor.id, { method: 'PUT', body });
    }
    const d = res && res.delivery;
    const inboxTip = d && d.delivered > 0 ? `，已投递 ${d.delivered} 封到收件箱` : '';
    toast((body.published ? '已保存并发布' : '已存为草稿') + inboxTip);
    editor.show = false;
    await load();
  } catch (e) {
    toast(e.message, 'error');
  }
  saving.value = false;
}

async function togglePublish(n) {
  try {
    const res = await http('/api/admin/notices/' + n.id, { method: 'PUT', body: { published: !n.published } });
    const d = res && res.delivery;
    const inboxTip = d && d.delivered > 0 ? `，已投递 ${d.delivered} 封到收件箱` : '';
    toast((n.published ? '已转为草稿，用户不再收到' : '已发布，用户下次进入站点会看到') + inboxTip);
    await load();
  } catch (e) {
    toast(e.message, 'error');
  }
}

async function repush(n) {
  const yes = await confirmDialog({
    title: '重新推送',
    message: `「${n.title}」会重新推送给用户，已经看过的人也会再看一次。确定吗？`,
  });
  if (!yes) return;
  try {
    const res = await http('/api/admin/notices/' + n.id, { method: 'PUT', body: { bump: true } });
    const d = res && res.delivery;
    const inboxTip = d && d.delivered > 0 ? `，已投递 ${d.delivered} 封到收件箱` : '';
    toast('已重新推送' + inboxTip);
    await load();
  } catch (e) {
    toast(e.message, 'error');
  }
}

async function remove(n) {
  const yes = await confirmDialog({
    title: '删除公告',
    message: `确定删除「${n.title}」吗？删除后用户端不会再收到这条公告。`,
    danger: true,
  });
  if (!yes) return;
  try {
    await http('/api/admin/notices/' + n.id, { method: 'DELETE' });
    toast('已删除');
    await load();
  } catch (e) {
    toast(e.message, 'error');
  }
}

// 编辑到一半切菜单时拦一下，避免辛苦写的更新点白写
const unregisterLeave = registerAdminLeave(async () => {
  if (!editor.show) return true;
  return confirmDialog({
    title: '放弃编辑',
    message: '公告还没保存，离开会丢掉正在编辑的内容。',
    danger: true,
  });
});
onBeforeUnmount(unregisterLeave);

load();
defineExpose({ load });
</script>

<style scoped>
/* ---------- 顶部筛选 ---------- */
.nt-bar {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}
.nt-seg {
  display: inline-flex;
  padding: 3px;
  background: var(--bg);
  border: 1px solid var(--line-soft);
  border-radius: 10px;
}
.nt-seg-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 13px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
  color: var(--muted);
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}
.nt-seg-btn:hover { color: var(--ink); }
.nt-seg-btn.active { background: #fff; color: var(--ink); box-shadow: 0 1px 3px rgba(16, 24, 40, 0.08); }
.nt-seg-num {
  padding: 0 6px;
  border-radius: 20px;
  background: rgba(0, 0, 0, 0.06);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.nt-seg-btn.active .nt-seg-num { background: var(--teal-light, rgba(13, 148, 136, 0.12)); color: var(--teal); }

.nt-search { position: relative; margin-left: auto; width: 260px; max-width: 100%; }.nt-search .ui-svg {
  position: absolute;
  left: 11px;
  top: 50%;
  transform: translateY(-50%);
  font-size: 12px;
  color: var(--muted);
  pointer-events: none;
}
.nt-search .input { padding-left: 30px; padding-right: 30px; }
.nt-search-clear {
  position: absolute;
  right: 7px;
  top: 50%;
  transform: translateY(-50%);
  width: 20px;
  height: 20px;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--muted);
  font-size: 11px;
  cursor: pointer;
}
.nt-search-clear:hover { background: var(--line-soft); color: var(--ink); }

/* ---------- 列表 ---------- */
.nt-list { display: grid; gap: 12px; }

.nt-card {
  display: flex;
  align-items: stretch;
  gap: 16px;
  padding: 16px 18px;
  border-left: 3px solid var(--green);
}
.nt-card.draft { border-left-color: var(--line); }

.nt-card-main { flex: 1; min-width: 0; }
.nt-card-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.nt-card-title { font-size: 15px; font-weight: 700; color: var(--ink); margin: 0; }
.nt-card-desc {
  margin: 8px 0 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.nt-card-desc.muted { color: #a8b0bd; }

.nt-card-meta {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  margin-top: 11px;
  font-size: 12px;
  color: var(--muted);
}.nt-card-meta .ui-svg { margin-right: 5px; font-size: 11px; opacity: 0.75; }

.nt-card-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  align-content: start;
  gap: 7px;
  flex-shrink: 0;
  width: 202px;
}
.nt-card-actions .btn { justify-content: center; }
.nt-del { color: var(--red); grid-column: 1 / -1; }
.nt-del:hover { color: var(--red); background: var(--red-light); }

/* ---------- 编辑弹窗 ---------- */
/* 注意：admin.css 里 .modal 有 max-width:480px，只写 width 会被它卡住，必须一起覆盖 */
.nt-editor {
  width: min(1120px, calc(100vw - 32px));
  max-width: min(1120px, calc(100vw - 32px));
  max-height: 88vh;
}
.nt-editor-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 380px;
  gap: 22px;
  padding: 18px 22px;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
.nt-form { min-width: 0; }
.nt-form .field { margin-bottom: 15px; }
.nt-row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }

.nt-sites { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; min-height: 38px; }
.nt-sites-hint { font-size: 11.5px; color: var(--muted); }

.nt-items { display: grid; gap: 8px; }
.nt-item-row {
  position: relative;
  display: grid;
  grid-template-columns: 38px minmax(0, 1fr) minmax(0, 1.15fr) auto;
  gap: 8px;
  align-items: center;
}
.nt-item-row .input { padding: 7px 10px; font-size: 13px; }

.nt-icon-btn {
  width: 38px;
  height: 34px;
  display: grid;
  place-items: center;
  border: 1px solid var(--line-soft);
  border-radius: var(--radius);
  background: var(--bg);
  color: var(--teal);
  font-size: 13px;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}
.nt-icon-btn:hover, .nt-icon-btn.open { border-color: var(--teal); background: #fff; }

.nt-row-tools { display: flex; align-items: center; gap: 3px; }
.nt-mini {
  width: 24px;
  height: 24px;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  font-size: 11px;
  cursor: pointer;
}
.nt-mini:hover:not(:disabled) { background: var(--line-soft); color: var(--ink); }
.nt-mini:disabled { opacity: 0.3; cursor: default; }
.nt-mini.danger:hover { background: var(--red-light); color: var(--red); }

/* 图标选择器 */
.nt-picker {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 40;
  width: 340px;
  padding: 12px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 12px;
  box-shadow: 0 14px 34px rgba(16, 24, 40, 0.14);
}
/* 末尾几行往上弹，避免被滚动容器裁掉 */
.nt-picker.up { top: auto; bottom: calc(100% + 6px); }
.nt-picker-grid {
  display: grid;
  grid-template-columns: repeat(9, 1fr);
  gap: 4px;
  max-height: 176px;
  overflow-y: auto;
}
.nt-picker-cell {
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  border: 1px solid transparent;
  border-radius: 7px;
  background: var(--bg);
  color: var(--ink);
  font-size: 12.5px;
  cursor: pointer;
  transition: background 0.12s, color 0.12s, border-color 0.12s;
}
.nt-picker-cell:hover { background: #fff; border-color: var(--line); color: var(--teal); }
.nt-picker-cell.active { background: var(--teal); border-color: var(--teal); color: #fff; }
.nt-picker-foot {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--line-soft);
}
.nt-picker-label { font-size: 12px; color: var(--muted); }
.nt-picker-foot .input { padding: 6px 9px; font-size: 12px; font-family: var(--font-mono); }

.nt-items-foot { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-top: 9px; }

.nt-publish {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 11px 13px;
  border: 1px solid var(--line-soft);
  border-radius: var(--radius);
  background: var(--bg);
  font-size: 13px;
}

/* 实时预览 */
.nt-preview {
  position: sticky;
  top: 0;
  align-self: start;
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.nt-preview-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ink);
}.nt-preview-head .ui-svg { margin-right: 5px; color: var(--teal); }
.nt-preview-hint { font-size: 11.5px; font-weight: 400; color: var(--muted); }
.nt-preview-canvas {
  padding: 18px 14px;
  border: 1px dashed var(--line);
  border-radius: 14px;
  background: #f4f5f7;
  overflow: hidden;
}
.nt-preview-canvas :deep(.ntc-card) {
  width: 100%;
  max-height: none;
  box-shadow: 0 8px 22px rgba(16, 24, 40, 0.1);
}
.nt-preview-note {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--muted);
}.nt-preview-note .ui-svg { margin-right: 5px; font-size: 11px; }

.modal-foot { align-items: center; }
.nt-foot-gap { flex: 1; }

@media (max-width: 1000px) {
  .nt-editor-body { grid-template-columns: minmax(0, 1fr); }
  /* 窄屏两栏放不下，把预览提到最上面，保证一打开就能看见 */
  .nt-preview { position: static; order: -1; }
  .nt-preview-canvas { display: flex; justify-content: center; }
  .nt-preview-canvas :deep(.ntc-card) { width: min(540px, 100%); }
}

@media (max-width: 900px) {
  .nt-card { flex-direction: column; }
  .nt-card-actions { grid-template-columns: repeat(auto-fit, minmax(96px, 1fr)); width: auto; }
  .nt-del { grid-column: auto; }
  .nt-row-2 { grid-template-columns: 1fr; }
  .nt-item-row { grid-template-columns: 38px minmax(0, 1fr) auto; }
  .nt-item-row .input:nth-of-type(2) { grid-column: 2 / 3; }
  .nt-search { margin-left: 0; width: 100%; }
}
</style>