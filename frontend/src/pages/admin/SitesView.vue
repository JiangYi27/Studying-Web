<template>
  <div class="sites-view">
    <div class="page-head">
      <div>
        <span class="eyebrow">Sites</span>
        <h1>站点管理</h1>
        <p>管理学习站点的注册信息，修改后立即对全站生效</p>
      </div>
      <button class="btn btn-primary" @click="openCreate">
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-plus"/></svg>新建站点
      </button>
    </div>

    <div v-if="loading" class="site-grid">
      <div v-for="i in 2" :key="i" class="panel"><div class="panel-body">
        <div class="skeleton" style="height: 150px"></div>
      </div></div>
    </div>

    <div v-else class="site-grid">
      <div v-for="s in sites" :key="s.key" class="panel site-card">
        <div class="site-card-top" :style="{ background: cardBg(s.theme) }">
          <span class="site-logo" :style="{ background: s.theme }">{{ s.name.slice(0, 1) }}</span>
          <div class="site-id">
            <h3>{{ s.name }}</h3>
            <span class="site-key">/ {{ s.key }}</span>
          </div>
          <button class="btn btn-secondary btn-sm site-edit" @click="openEdit(s)">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-pen"/></svg>编辑
          </button>
        </div>
        <div class="panel-body">
          <p class="site-subtitle">{{ s.subtitle || '暂无副标题' }}</p>
          <div class="site-meta">
            <div class="site-meta-item">
              <span class="site-meta-label">主题色</span>
              <span class="site-color"><i :style="{ background: s.theme }"></i>{{ s.theme }}</span>
            </div>
            <div class="site-meta-item">
              <span class="site-meta-label">功能模块</span>
              <div class="site-features">
                <span v-for="f in s.features" :key="f" class="tag tag-gray">{{ featureName(f) }}</span>
              </div>
            </div>
            <div class="site-meta-item">
              <span class="site-meta-label">授权用户</span>
              <button class="site-user-count" :title="'查看并管理已授权 ' + s.name + ' 站点的用户'" @click="goUsers(s)">
                <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-users"/></svg>{{ s.userCount ?? 0 }} 位用户可访问
                <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-up-right-from-square"/></svg>
              </button>
            </div>
          </div>
        </div>
        <div class="site-card-foot">
          <span class="site-count"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-cubes"/></svg>{{ s.features.length }} 个功能模块</span>
          <button class="btn btn-link danger" @click="removeSite(s)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-trash"/></svg>删除站点</button>
        </div>
      </div>
    </div>

    <!-- 新建/编辑弹窗 -->
    <div v-if="modal.show" class="modal-mask" @click.self="closeModal">
      <div class="modal">
        <div class="modal-head">
          <h3>{{ modal.mode === 'create' ? '新建站点' : '编辑站点 · ' + modal.origKey }}</h3>
          <button class="modal-close" @click="closeModal"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
        </div>
        <div class="modal-body">
          <div class="field" v-if="modal.mode === 'create'">
            <label>站点 Key（英文，唯一标识）</label>
            <input v-model.trim="modal.key" class="input" placeholder="如：python" />
            <span class="hint">将创建 knowledge/&lt;key&gt; 目录作为内容根</span>
          </div>
          <div class="field">
            <label>站点名称</label>
            <input v-model.trim="modal.name" class="input" placeholder="如：Python 语言" />
          </div>
          <div class="field">
            <label>副标题</label>
            <input v-model.trim="modal.subtitle" class="input" placeholder="显示在站点选择处的一句话说明" />
          </div>
          <div class="field">
            <label>主题色</label>
            <div class="color-row">
              <div class="color-pick" :style="{ background: modal.theme }"></div>
              <div class="color-presets">
                <button
                  v-for="c in PRESET_COLORS" :key="c"
                  class="color-dot" :class="{ on: modal.theme === c }"
                  :style="{ background: c }"
                  @click="modal.theme = c"
                ></button>
              </div>
              <input v-model="modal.theme" class="input color-input" type="text" />
            </div>
          </div>
          <div class="field" style="margin-bottom: 0">
            <label>功能模块 <span style="color: var(--muted); font-weight: 400">· 勾选后用户端将显示对应入口</span></label>
            <div class="chip-group">
              <label
                v-for="f in ALL_FEATURES" :key="f.key"
                class="chip"
                :class="{ active: modal.features.includes(f.key) }"
                @click.prevent="toggleFeature(f.key)"
              >
                <span class="chip-ico" :style="{ background: modal.theme + '22', color: modal.theme }">
                  <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(f.icon)"/></svg>
                </span>
                <span class="chip-name">{{ f.name }}</span>
                <svg class="ui-svg chip-check" v-if="modal.features.includes(f.key)" :style="{ color: modal.theme }" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check"/></svg>
              </label>
            </div>
            <span class="hint">建议至少勾选：首页 / 课程 / 数据看板</span>
          </div>
          <div class="field" style="margin-top: 18px; margin-bottom: 0">
            <label>侧边栏分组 <span style="color: var(--muted); font-weight: 400">· 分栏小标题，可新增 / 改名 / 排序 / 删除</span></label>
            <div class="group-manage">
              <div v-for="(g, gi) in modal.groupOrder" :key="g" class="group-manage-row">
                <div class="group-move">
                  <button class="btn-ico" :disabled="gi === 0" @click="moveGroup(gi, -1)" title="上移分组"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-up"/></svg></button>
                  <button class="btn-ico" :disabled="gi === modal.groupOrder.length - 1" @click="moveGroup(gi, 1)" title="下移分组"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-down"/></svg></button>
                </div>
                <input class="input group-name-input" :value="g" @change="renameGroup(g, $event.target.value)" @keyup.enter="$event.target.blur()" />
                <span class="group-count">{{ groupFeatureKeys(g).length }} 项</span>
                <button class="btn-link danger" @click="removeGroup(g)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-trash"/></svg></button>
              </div>
            </div>
            <button class="btn btn-soft btn-sm" @click="addGroup"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-plus"/></svg>新增分组</button>
          </div>
          <div class="field" style="margin-top: 18px; margin-bottom: 0">
            <label>功能排序 <span style="color: var(--muted); font-weight: 400">· 用上下按钮调整组内顺序，用下拉框切换分组</span></label>
            <div class="custom-table">
              <div class="custom-row custom-head">
                <span>操作</span><span style="flex: 1">功能</span><span style="width: 130px">所属分组</span>
              </div>
              <template v-for="g in modal.groupOrder" :key="'gsec-' + g">
                <div v-if="groupFeatureKeys(g).length" class="group-sec-label">{{ g }}</div>
                <div v-for="key in groupFeatureKeys(g)" :key="key" class="custom-row">
                  <span class="custom-ops">
                    <button class="btn-ico" :disabled="groupFeatureKeys(g).indexOf(key) === 0" @click="moveFeature(g, key, -1)" title="上移"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-up"/></svg></button>
                    <button class="btn-ico" :disabled="groupFeatureKeys(g).indexOf(key) === groupFeatureKeys(g).length - 1" @click="moveFeature(g, key, 1)" title="下移"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-down"/></svg></button>
                  </span>
                  <span class="custom-name">{{ featureName(key) }}</span>
                  <select class="input" style="width: 130px" :value="modal.featureCustom[key].group" @change="setFeatureGroup(key, $event.target.value)">
                    <option v-for="og in modal.groupOrder" :key="og" :value="og">{{ og }}</option>
                  </select>
                </div>
              </template>
            </div>
            <span class="hint">切换分组后该功能会落到新分组的末尾，可再上下调整</span>
          </div>
        </div>
        <div class="modal-foot">
          <button class="btn btn-secondary" @click="closeModal">取消</button>
          <button class="btn btn-primary" :disabled="modal.saving" @click="saveSite">
            <svg class="ui-svg ui-spin" v-if="modal.saving" aria-hidden="true"><use href="/icons/nav-icons.svg#i-circle-notch"/></svg>
            {{ modal.saving ? '保存中…' : '保存' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { iconHref } from '@/lib/uiIcon';
import { ref, reactive } from 'vue';
import http, { toast, confirmDialog } from './api.js';
import { ALL_FEATURES, featureName } from './features.js';
import { useSiteStore } from './stores/site.js';

// 站点增删会改变全局站点列表 → 必须同步 siteStore，否则顶栏站点下拉与其它视图停留在旧列表
const siteStore = useSiteStore();

// 默认分组显示顺序（新增分组追加在后；每站点可用 featureGroupOrder 覆盖）
const DEFAULT_GROUP_ORDER = ['学习知识', '专升本刷题', '日常工具', '成就与系统']; 
const FALLBACK_GROUP = '学习知识';

const PRESET_COLORS = ['#2563eb', '#1e51c9', '#b4812a', '#10b981', '#8b5cf6', '#475569', '#dc2626'];

const loading = ref(true);
const sites = ref([]);

async function load() {
  loading.value = true;
  try {
    const data = await http('/api/admin/sites');
    sites.value = data.sites || [];
  } catch (e) {
    if (e && e.status !== 401) toast(e.message || '加载站点列表失败', 'error');
  }
  loading.value = false;
}

function cardBg(color) {
  // 取色值的淡色平铺，替代渐变
  return `${color}14`;
}

// 跳到用户管理页并筛选该站点的授权用户
function goUsers(s) {
  try { sessionStorage.setItem('admin.users.siteFilter', s.key); } catch (_) {}
  location.hash = '#/users';
}

/* ---------- 编辑 ---------- */
const DEFAULT_FEATURES = ['home', 'course', 'dashboard', 'extension', 'ai_qa', 'badges'];

// 为每个启用功能生成 {order, group} 记录（已有优先，缺省用默认）
function seedCustom(features, existing) {
  const c = {};
  for (const key of features) {
    const meta = ALL_FEATURES.find((x) => x.key === key) || {};
    const ex = (existing || {})[key] || {};
    c[key] = {
      order: ex.order != null && ex.order !== '' ? Number(ex.order) : (meta.order ?? 0),
      group: ex.group || meta.group || FALLBACK_GROUP,
    };
  }
  return c;
}

// 分组显示顺序：站点已有优先，否则用默认顺序（并把已启用功能用到的分组都并入）
function seedGroupOrder(siteOrder, features, custom) {
  const used = [...new Set(features.map((k) => ((custom && custom[k]) || {}).group || FALLBACK_GROUP))];
  const base = (siteOrder && siteOrder.length) ? siteOrder : [...DEFAULT_GROUP_ORDER];
  const out = [...base];
  for (const g of used) if (!out.includes(g)) out.push(g);
  return out;
}

const modal = reactive({
  show: false, mode: 'create', origKey: '', key: '', name: '', subtitle: '',
  theme: '#2563eb', features: [], featureCustom: {}, groupOrder: [],
  saving: false,
});

function openCreate() {
  Object.assign(modal, {
    show: true, mode: 'create', origKey: '', key: '', name: '', subtitle: '',
    theme: '#2563eb', features: [...DEFAULT_FEATURES],
    featureCustom: seedCustom(DEFAULT_FEATURES, {}),
    groupOrder: seedGroupOrder([], DEFAULT_FEATURES, {}),
    saving: false,
  });
}
function openEdit(s) {
  Object.assign(modal, {
    show: true, mode: 'edit', origKey: s.key, key: s.key, name: s.name, subtitle: s.subtitle || '',
    theme: s.theme || '#2563eb',
    features: Array.isArray(s.features) && s.features.length ? [...s.features] : [...DEFAULT_FEATURES],
    saving: false,
  });
  modal.featureCustom = seedCustom(modal.features, s.featureCustom || {});
  modal.groupOrder = seedGroupOrder(s.featureGroupOrder, modal.features, modal.featureCustom);
}
function closeModal() { modal.show = false; }

function toggleFeature(key) {
  const idx = modal.features.indexOf(key);
  if (idx >= 0) {
    modal.features.splice(idx, 1);
    delete modal.featureCustom[key];
  } else {
    modal.features.push(key);
    const meta = ALL_FEATURES.find((x) => x.key === key) || {};
    modal.featureCustom[key] = { order: meta.order ?? 0, group: meta.group || FALLBACK_GROUP };
    // 归属分组若不在 groupOrder 中则追加
    const g = modal.featureCustom[key].group;
    if (!modal.groupOrder.includes(g)) modal.groupOrder.push(g);
  }
}

/* ---------- 分组管理 ---------- */
function addGroup() {
  let name = '';
  while (!name) {
    const input = prompt('请输入新分组名称（用于侧边栏分栏小标题）：');
    if (input === null) return;
    name = input.trim();
  }
  if (modal.groupOrder.includes(name)) { return; }
  modal.groupOrder.push(name);
}
function renameGroup(oldName, newName) {
  if (newName === oldName) return;
  if (!newName.trim()) return;
  if (modal.groupOrder.includes(newName.trim()) && newName.trim() !== oldName) return;
  const idx = modal.groupOrder.indexOf(oldName);
  if (idx >= 0) {
    modal.groupOrder.splice(idx, 1, newName.trim());
    // 联动重命名所有归属该组的功能
    for (const k of modal.features) {
      if (modal.featureCustom[k] && modal.featureCustom[k].group === oldName) modal.featureCustom[k].group = newName.trim();
    }
  }
}
function moveGroup(idx, dir) {
  const to = idx + dir;
  if (to < 0 || to >= modal.groupOrder.length) return;
  const arr = modal.groupOrder;
  [arr[idx], arr[to]] = [arr[to], arr[idx]];
}
function removeGroup(g) {
  const hasFeature = modal.features.some((k) => modal.featureCustom[k] && modal.featureCustom[k].group === g);
  let ok = true;
  if (hasFeature) {
    ok = confirm(`确定删除分组「${g}」吗？该分组下的功能将移动到「${FALLBACK_GROUP}」。`);
  }
  if (!ok) return;
  const idx = modal.groupOrder.indexOf(g);
  if (idx >= 0) modal.groupOrder.splice(idx, 1);
  for (const k of modal.features) {
    if (modal.featureCustom[k] && modal.featureCustom[k].group === g) modal.featureCustom[k].group = FALLBACK_GROUP;
  }
}

/* ---------- 组内功能排序 ---------- */
// 获取某分组下已启用功能 key（按当前 order 排序）
function groupFeatureKeys(g) {
  return modal.features
    .filter((k) => modal.featureCustom[k] && modal.featureCustom[k].group === g)
    .sort((a, b) => (modal.featureCustom[a].order || 0) - (modal.featureCustom[b].order || 0));
}
// 移动某分组内一个功能的位置；dir = -1 上移 / 1 下移
function moveFeature(g, key, dir) {
  const keys = groupFeatureKeys(g);
  const i = keys.indexOf(key);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= keys.length) return;
  [keys[i], keys[j]] = [keys[j], keys[i]];
  // 重排该组所有 order 为步长 10 递增
  keys.forEach((k, idx) => { modal.featureCustom[k].order = (idx + 1) * 10; });
}
// 修改功能归属分组；切换后落到目标分组末尾
function setFeatureGroup(key, g) {
  modal.featureCustom[key].group = g;
  reindexGroup(groupFeatureKeys(g));
}
function reindexGroup(keys) {
  keys.forEach((k, idx) => { modal.featureCustom[k].order = (idx + 1) * 10; });
}

async function saveSite() {
  if (!modal.name) return toast('请输入站点名称', 'error');
  if (modal.mode === 'create' && !modal.key) return toast('请输入站点 Key', 'error');
  if (!modal.features.length) return toast('请至少勾选一个功能模块', 'error');
  modal.saving = true;
  try {
    const payload = {
      name: modal.name,
      subtitle: modal.subtitle,
      theme: modal.theme,
      features: modal.features,
    };
    // 排序与分组：只随启用功能提交
    const featureCustom = {};
    for (const key of modal.features) {
      const c = modal.featureCustom[key];
      if (c) featureCustom[key] = { order: Number(c.order), group: c.group };
    }
    payload.featureCustom = Object.keys(featureCustom).length ? featureCustom : undefined;
    // 分组显示顺序
    payload.featureGroupOrder = [...modal.groupOrder];
    if (modal.mode === 'create') {
      await http('/api/admin/sites', { method: 'POST', body: { key: modal.key, ...payload } });
      toast('站点已创建');
    } else {
      await http(`/api/admin/sites/${encodeURIComponent(modal.origKey)}`, { method: 'PUT', body: payload });
      toast('站点信息已更新');
    }
    modal.show = false;
    load();
    siteStore.loadSites(); // 同步顶栏下拉/其它视图的站点列表（后端已热更新，无需重启）
  } catch (e) {
    toast(e.message, 'error');
  }
  modal.saving = false;
}

async function removeSite(s) {
  const ok = await confirmDialog({
    title: '删除站点',
    message: `确定删除站点「${s.name}」吗？该操作只移除注册信息，不会删除知识库文件，但学员将无法访问该站点。`,
    danger: true,
    requireText: s.key,
  });
  if (!ok) return;
  try {
    await http(`/api/admin/sites/${encodeURIComponent(s.key)}`, { method: 'DELETE' });
    toast('站点已删除');
    load();
    siteStore.loadSites(); // 删除的若是当前站点，store 会自动切到首个可用站点
  } catch (e) {
    toast(e.message, 'error');
  }
}

load();
defineExpose({ load });
</script>

<style scoped>
.sites-view { display: flex; flex-direction: column; }

.site-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(380px, 1fr));
  gap: 16px;
}

.site-card { display: flex; flex-direction: column; }

.site-card-top {
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 18px 20px;
  border-bottom: 1px solid var(--line-soft);
}
.site-logo {
  width: 46px;
  height: 46px;
  border-radius: 13px;
  display: grid;
  place-items: center;
  font-family: var(--font-serif);
  font-size: 21px;
  font-weight: 700;
  color: #fff;
  box-shadow: 0 6px 16px rgba(21, 34, 56, 0.18);
  flex-shrink: 0;
}
.site-id { flex: 1; min-width: 0; }
.site-id h3 { font-family: var(--font-serif); font-size: 17px; margin: 0 0 1px; }
.site-key { font-size: 11.5px; color: var(--muted); font-family: ui-monospace, Consolas, monospace; }

.site-subtitle { font-size: 13px; color: var(--muted); margin: 0 0 14px; }

.site-meta { display: flex; flex-direction: column; gap: 11px; }
.site-meta-item { display: flex; flex-direction: column; gap: 6px; }
.site-meta-label { font-size: 11px; font-weight: 700; color: var(--muted); }
.site-color { display: inline-flex; align-items: center; gap: 7px; font-size: 12.5px; font-family: ui-monospace, Consolas, monospace; }
.site-color i { width: 14px; height: 14px; border-radius: 4px; display: inline-block; }
.site-features { display: flex; flex-wrap: wrap; gap: 5px; }
.site-user-count {
  display: inline-flex; align-items: center; gap: 6px; align-self: flex-start;
  padding: 3px 9px; border: 1px solid var(--border); border-radius: 999px;
  background: var(--surface); color: var(--text); font-size: 12px; cursor: pointer;
  transition: border-color .15s, color .15s;
}
.site-user-count:hover { border-color: var(--teal); color: var(--teal); }.site-user-count .ui-svg:first-child { color: var(--teal); }.site-user-count .ui-svg:last-child { font-size: 10px; opacity: .6; margin-left: 2px; }

/* ---- 功能模块多选 Chips ---- */
.chip-group { display: flex; gap: 8px; flex-wrap: wrap; }
.chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 10px 6px 6px;
  border: 1.5px solid var(--line-soft);
  border-radius: 999px;
  cursor: pointer;
  background: #fff;
  transition: all 150ms ease;
  user-select: none;
  margin-bottom: 4px;
}
.chip:hover { border-color: var(--teal); background: rgba(45, 183, 181, 0.04); }
.chip.active {
  border-color: var(--teal);
  background: rgba(45, 183, 181, 0.08);
  box-shadow: 0 0 0 2px rgba(45, 183, 181, 0.12);
}
.chip-ico {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
}
.chip-name { font-size: 12.5px; font-weight: 600; color: var(--ink); }
.chip-check {
  font-size: 11px;
  color: var(--teal);
  margin-left: 2px;
}

.site-card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: auto;
  padding: 12px 20px;
  border-top: 1px solid var(--line-soft);
  background: #fafbfb;
}
.site-count { font-size: 12px; color: var(--muted); display: inline-flex; align-items: center; gap: 6px; }.site-count .ui-svg { color: var(--teal); font-size: 11px; }
.site-card-foot .danger { color: var(--red); }
.site-card-foot .danger:hover { background: var(--red-light); }

/* ---- 颜色选择 ---- */
.color-row { display: flex; align-items: center; gap: 10px; }
.color-pick {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  border: 3px solid #fff;
  box-shadow: 0 2px 8px rgba(21, 34, 56, 0.2);
  flex-shrink: 0;
}
.color-presets { display: flex; gap: 6px; }
.color-dot {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 2px solid #fff;
  box-shadow: 0 1px 4px rgba(21, 34, 56, 0.25);
  transition: transform 130ms;
}
.color-dot:hover { transform: scale(1.18); }
.color-dot.on { outline: 2.5px solid var(--ink); outline-offset: 1.5px; }
.color-input { width: 100px; font-family: ui-monospace, Consolas, monospace; font-size: 12.5px; }

/* ---- 排序与分组表格 ---- */
.custom-table {
  border: 1px solid var(--line-soft);
  border-radius: 10px;
  overflow: hidden;
  margin-top: 8px;
}
.custom-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 12px;
  border-bottom: 1px solid var(--line-soft);
}
.custom-row:last-child { border-bottom: none; }
.custom-row.custom-head {
  background: #fafbfb;
  font-size: 11px;
  font-weight: 700;
  color: var(--muted);
  letter-spacing: 0.04em;
}
.custom-row.custom-head span { display: block; }
.custom-name {
  flex: 1;
  font-size: 13px;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 分组管理 */
.group-manage {
  border: 1px solid var(--line-soft);
  border-radius: 10px;
  overflow: hidden;
  margin-top: 8px;
  margin-bottom: 8px;
}
.group-manage-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border-bottom: 1px solid var(--line-soft);
}
.group-manage-row:last-child { border-bottom: none; }
.group-move { display: flex; gap: 4px; }
.btn-ico {
  width: 24px;
  height: 24px;
  border: 1px solid var(--line-soft);
  border-radius: 6px;
  background: #fff;
  cursor: pointer;
  color: var(--ink);
  font-size: 11px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.btn-ico:hover:not(:disabled) { border-color: var(--teal); color: var(--teal); }
.btn-ico:disabled { opacity: .35; cursor: not-allowed; }
.group-name-input { flex: 1; padding: 5px 8px; font-size: 13px; }
.group-count { font-size: 11.5px; color: var(--muted); white-space: nowrap; }
.btn-link.danger { color: var(--red); font-size: 12px; padding: 2px 6px; }

/* 功能排序 */
.custom-ops { display: flex; gap: 4px; flex-shrink: 0; }
.group-sec-label {
  background: #fafbfb;
  font-size: 11px;
  font-weight: 700;
  color: var(--teal, #2db7b5);
  letter-spacing: 0.05em;
  padding: 6px 12px;
  border-bottom: 1px solid var(--line-soft);
}
</style>
